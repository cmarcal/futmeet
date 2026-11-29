# D1 repositories: guarded statements, batches and a node:sqlite adapter

* Status: accepted
* Date: 2026-11-29
* Branch/PR: refactor/fm-97 (issue #97, epic #93)

## Context and Problem Statement

The repositories used a `pg` pool, `BEGIN ... COMMIT` and `SELECT ... FOR UPDATE` on the room row. D1 has neither interactive transactions nor row locks, so "lock, read, compute in JS, write" would let two requests both read `MAX(position) = 3` and both insert position 4. The runtime also has to keep working in plain Node (local dev, the Docker image, vitest) where there is no D1 binding.

## Decision Drivers

* Same `WriteResult<T>` reasons and public repository signatures, so services, controllers and the HTTP contract do not change.
* Correctness under concurrency without relying on timing.
* Free plan: 50 queries per invocation, 100 bound parameters per statement, 100,000 rows written and 5,000,000 rows read per day.
* Tests against a real SQLite engine, not mocks, in the existing vitest setup.

## Considered Options

* Port literally with a JS-side retry loop around read-then-write.
* Push guards and computations into SQL: one statement or one `db.batch()` per write.
* Optimistic version column on every table.
* For Node: wrangler/Miniflare local D1 in tests and dev, `better-sqlite3`, or a thin `D1Database` over `node:sqlite`.

## Decision Outcome

**Every write is one statement or one `db.batch([...])`.** Cloudflare documents batches as SQL transactions run sequentially and non-concurrently, rolled back as a whole on failure (checked 2026-11-29). A batch counts as one query against the 50 per invocation limit. Nothing reads, decides in JS and then writes.

* **`Db` wrapper** (`core/framework/d1`): `all`, `first`, `run`, `batch` over a structural `D1Database` type declared locally (no `@cloudflare/workers-types` dependency). Repositories keep their injectable `queryFactory(db)`. `withTransaction`, `BEGIN`, `COMMIT`, `FOR UPDATE` and `lockRoom` are gone (a test fails if they come back).
* **Guard facts in the same batch.** Statement 0 of each write batch reads `room exists`, `game started`, `player exists` (and a player count for reorder). Writes carry the same guards in their `WHERE`. If the write changed nothing, the repository picks the reason (`room_not_found`, `room_already_started`, `player_not_found`, `invalid_indices`) from statement 0, which describes exactly the state the write saw. One round trip, no second read.
* **addPlayer**: one `INSERT ... SELECT ... COALESCE(MAX(position), -1) + 1 ... FROM rooms WHERE id = ? AND NOT EXISTS (game)` with `RETURNING`. A statement is atomic and D1 serializes writes per database, so parallel calls get distinct positions. The `UNIQUE (room_id, position)` index is the backstop: a UNIQUE violation is retried up to 3 times, then thrown.
* **Contiguous positions.** Measured on SQLite 3.50: a plain `UPDATE ... SET position = position - 1 WHERE position > ?` fails with a UNIQUE violation depending on row order (it passed when rows were inserted in position order, failed when they were not), because the index is checked row by row. `removePlayer` and `reorder` therefore park the affected rows at `-(position + 1)` and then write the final value, all in one batch (`core/framework/d1/positions.ts`). Negative values cannot collide with real positions. Rejected: a `ROW_NUMBER()` rewrite (same row-by-row check), and dropping the unique index (it is the race backstop).
* **reorder** is a batch of 2 statements (park the range `[min, max]`, write it back shifted) instead of a read plus N updates; it assumes positions are contiguous from 0, which every write preserves (a data migration, #104, must preserve it too).
* **createFromRoom**: guard, `INSERT INTO games ... WHERE room exists AND no game`, and one `INSERT ... SELECT ... FROM json_each(?)` for all players, in one batch. The players travel as one JSON parameter, so the 100 bound parameter limit does not depend on the player count (tested with 150 players). A constraint failure rolls back the game too. Concurrent starts: exactly one wins, the others get `room_already_started`.
* **sort**: reads the game, computes teams in JS, then writes in one batch whose every statement carries a snapshot guard (team count plus the ordered `id:priority` list of the players). If the game changed between read and write, nothing is written and the sort is recomputed (up to 3 attempts, then an error that becomes a 500). Two concurrent sorts both succeed and the later write replaces the earlier teams completely (delete + insert are in the same batch).
* **Reads** of a whole room or game (`findById`, `setTeamCount`) are one batch, so players and teams come from one snapshot and cost one query.
* **Mapping** happens in the query classes: ISO `TEXT` to `Date` (JSON output is the same string as before), `0/1` to `boolean`. Team members are read in insertion order (`ORDER BY tp.rowid`) as they were from Postgres heap order.
* **Node adapter: `node:sqlite` behind the `D1Database` interface** (`core/framework/d1/nodeSqlite.ts`). It is built into the pinned Node 26 (22.13+ without flags), so it adds no dependency and no native build, unlike `better-sqlite3`. The adapter copies the D1 behaviour that matters: statements are atomic, `batch` is one transaction (`BEGIN IMMEDIATE`, rollback on error), `undefined` and booleans are rejected as parameters, and every call yields to the event loop so concurrent requests interleave between round trips. It applies `migrations/*.sql` itself (`d1_migrations` table, same as Wrangler). It is used by the Node entry (`npm run dev`, Docker) and by the repository tests. Rejected: Miniflare/wrangler in vitest (needs Node 22.12+, seconds of startup per file, and is the subject of #102), and a wrangler-backed dev server for the Node entry (the Worker path already uses `wrangler dev`). The real D1 engine is still exercised by `d1:check` in CI and by #102.
* **Config.** `DATABASE_URL` and its guards are gone. `DB` is a required binding: `parseConfig` fails naming `DB` (Worker: 500, Node: exit 1). The Node entry passes its adapter as `DB`; `SQLITE_PATH` (Node only, default `.wrangler/node/futmeet.sqlite`) picks the file. `/ready` runs `SELECT 1` through `Db`.
* **Removed:** `knex`, `pg`, `@types/pg`, `knexfile.ts`, `src/scripts`, `src/migrations`, `src/seeds`, `core/framework/postgres`, the `db:*` scripts, `db:check` and the Postgres CI job.

### Left for #103 and #104

The Docker/Postgres deploy path is obsolete but still builds, to keep `main` green. Kept: `apps/api/Dockerfile` (the `migrate` stage now runs `src/migrate.ts`, the runtime stage opens a SQLite file on `/data`), `docker-compose.yml` without the `db` service and with an `apidata` volume, the `docker:*` scripts, `cd.yml` (image build and SSH deploy, still gated on secrets that are not configured), `scripts/deploy-remote.sh`, and the Docker CI job. Not touched: `DATABASE_URL` in `cd.yml`, `deploy-remote.sh` and `docs/runbooks/{secrets,continuous-deployment,database-backup-restore}.md` (banner added; #104 rewrites them), `docs/database-model.html`, `docs/adr/0001-database-schema.md`, the older Postgres ADRs and `docs/ai-workflow/sensors.*`. A multi-container SQLite file is not a real deployment; it only keeps the old release order working until Cloudflare replaces it.

## Capacity: rows read and written per operation

D1 bills rows written including index entries (the docs say writes to indexes count; the exact weighting is not documented, so the numbers below are conservative estimates: insert or delete of a row = 1 + one entry per index, update of an indexed column = 1 + 2). Indexes: `room_players` has the TEXT primary key autoindex, `idx_room_players_room_id` and the unique `idx_room_players_position` (same shape for `game_players`); `rooms` and `games` have only the primary key autoindex; `teams` has the primary key and `idx_teams_game_id`; `team_players` has the composite primary key autoindex. Verify real numbers from `meta.rows_written` or `wrangler d1 insights` after the deploy (#103). `n` = players in the room or game, `k` = players behind the removed one, `d = |from - to| + 1`, `t` = teams.

| Operation | Queries (round trips) | Rows written (estimate) | Rows read (estimate) |
|---|---|---|---|
| Create room / game | 1 | 2 | 0 |
| Add player (room or game) | 1 | 4 | about 5 |
| Remove player | 1 | 4 + 6k | about 3 + 2k |
| Toggle priority | 1 | 1 | about 4 |
| Reorder | 1 | 6d | about 2d + n |
| Clear room | 1 | 4n | about n + 3 |
| Start game from room | 1 | 2 + 4n | about 4 |
| Set team count | 1 | 1 | about 1 + 2n + t |
| Sort (first time) | 1 read + 1 write | 1 + 3t + 2n | about 2 + 3n |
| Sort again | 1 read + 1 write | 1 + 6t + 4n | about 2 + 5n |
| Read room (poll) | 1 | 0 | 1 + n |
| Read game (poll) | 1 | 0 | about 1 + 2n + 2t |
| `/ready` | 1 | 0 | 0 |

Worked example: a 14-player game costs about 2 (room) + 14 x 4 (joins) + 36 (a few removals and reorders) + 58 (start) + 35 (sort) = about 190 rows written, so the 100,000 per day limit allows roughly 500 such games per day. A poll of a 14-player game reads about 35 rows, which is why polling (#105) rather than writes sets the daily budget: 5,000,000 reads allow about 140,000 polls, more than the 100,000 requests per day the Worker itself allows. Every request needs at most 3 queries (service read, write, optional re-read), far below 50 per invocation.

## Consequences

* A write is correct because its SQL is, not because of timing; each pattern has a real-SQLite test, including parallel `addPlayer` (40 at once, no retry needed), parallel removals and reorders, mixed workloads, parallel starts and stale sorts.
* The parked-negative technique doubles the row updates of `removePlayer` and `reorder`; at room sizes (tens of players) this is a few dozen rows.
* The adapter serializes everything in one thread, so the Node tests prove the SQL and the interleaving between round trips, not D1's own scheduling; #102 re-runs the suite on the Workers runtime.
* `GameRepository.addPlayer` throws `GameNotFound` if the game vanished after the service checked it (it used to surface a foreign-key error as a 500).
* `README` and CLAUDE.md conventions and the `api-pg-transaction-lock` skill (now `api-d1-batch-writes`) describe this pattern.
