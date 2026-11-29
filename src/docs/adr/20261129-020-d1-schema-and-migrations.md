# D1 schema and Wrangler migrations

* Status: accepted
* Date: 2026-11-29
* Branch/PR: refactor/fm-96 (issue #96, epic #93)

## Context and Problem Statement

The API moves from PostgreSQL to Cloudflare D1 (SQLite). The five Knex migrations contain PostgreSQL constructs SQLite does not take as is: `ALTER TABLE ... ADD CONSTRAINT ... CHECK`, `uuid`, `timestamptz`, `boolean` and `varchar(n)`. This issue ports the schema; the repositories (#97) switch the runtime to D1 afterwards, so the Postgres runtime (`pg`, Knex, the Node entry, Docker) must keep working on `main` until then.

## Decision Drivers

* The API output must not change: `createdAt` and `priority` keep their JSON shape.
* Keep the schema as strict as Postgres was, even though SQLite ignores `varchar(n)` and `uuid`.
* No heavy new dependency, and a test that runs in the existing vitest setup on the pinned Node.
* The Postgres runtime must keep working until #97.

## Considered Options

* Timestamps as TEXT ISO 8601 UTC, or as INTEGER epoch milliseconds.
* Proving CHECKs and cascades with `node:sqlite`, with Miniflare/`wrangler` in vitest, or with `better-sqlite3`.
* Down migrations, or forward only with Time Travel as the recovery path.

Epoch milliseconds would convert on every read. Miniflare needs Node 22.12+ and slows the suite, and `better-sqlite3` is a native dependency. D1 has no down migrations.

## Decision Outcome

* **Wrangler format, forward only.** `apps/api/migrations/0001_create_rooms.sql` ... `0005_create_teams.sql`, one file per Knex migration (teams and team_players stay together, as in `20260315_05`). They are applied with `wrangler d1 migrations apply DB --local` (or without `--local` once #103 deploys). D1 has no down migrations, so none are written. Recovery is D1 Time Travel (below), not a rollback file.
* **Timestamps are TEXT, ISO 8601 UTC with milliseconds** (`strftime('%Y-%m-%dT%H:%M:%fZ','now')`, for example `2026-03-15T12:00:00.000Z`). That is exactly what `Date#toISOString()` returns and what `JSON.stringify(Date)` produced for the `pg` driver's `Date` values, so `createdAt` in API responses is byte for byte the same with no conversion; the string also sorts correctly. Epoch milliseconds would need a conversion on every read. Decided once for every table.
* **Booleans are `INTEGER` 0/1** with `CHECK (priority IN (0, 1))`; the repository maps them to `boolean` (#97).
* **IDs are TEXT** (nanoid for rooms and games, `crypto.randomUUID()` for the rest, no DB default). Postgres enforced `varchar(n)` and the `uuid` format; SQLite ignores `n`, so lengths become CHECKs: `length(id) BETWEEN 1 AND 21` for room and game ids, `length(id) = 36` for UUIDs, `name <= 50`, `notes <= 500`. This keeps the database as strict as before.
* **CHECKs inside `CREATE TABLE`.** `games_team_count_check` (2..10) and `games_game_status_check` (`setup`, `complete`) keep their Postgres names.
* **Foreign keys and indexes unchanged:** `ON DELETE CASCADE` on `room_players.room_id`, `game_players.game_id`, `teams.game_id` and `team_players.team_id`; none on `games.room_id` and `team_players.game_player_id`. The same index names are kept, including the unique `(room_id, position)` and `(game_id, position)` indexes the repositories rely on for race protection.
* **Binding.** `wrangler.toml` declares `[[d1_databases]]` as `DB` for the default, preview and production environments (bindings are not inherited). The ids are all-zero placeholders; `--local` ignores them and #103 supplies the real ones.
* **Seed.** `apps/api/seeds/01_initial_data.sql` ports the Knex seed for local development (`npm run d1:seed`).
* **Scripts.** `d1:migrate`, `d1:seed`, `d1:reset` and `d1:check` in `apps/api`. `d1:check` applies every migration and the seed to a fresh local D1 in `.wrangler/d1-check`. CI has a `D1 migrations` job running it, and `VERIFY_DB=1 npm run verify` includes it. The Postgres `db:check` and its CI job stay until #97 removes Knex.
* **How CHECKs and cascades are proven.** `src/__tests__/d1Schema.test.ts` applies the migration files to an empty in-memory database with `node:sqlite` (built into the pinned Node 26, so no new dependency, nothing for knip or the audit to flag) and asserts the CHECKs, unique indexes, FK enforcement and each cascade. D1 is SQLite with foreign keys on, which `node:sqlite` also enables by default. Running the tests through Miniflare/`wrangler` was rejected for this layer: it needs Node 22.12+, adds seconds of startup per test file and is the subject of #102 (tests on the Workers runtime). The real D1 engine is still exercised in CI by `d1:check`, which fails if any migration or the seed does not apply.
* **No Postgres removal here.** `knex`, `pg`, `@types/pg`, `knexfile.ts`, `src/scripts`, `src/migrations`, `src/seeds` and the Docker deploy stay, because the repositories still query Postgres. #97 removes them together with the runtime switch.

## D1 limits that apply (Cloudflare docs, checked 2026-11-29)

* **Bound parameters per query: 100.** A multi-row `INSERT` of players (6 columns each) must therefore be chunked at 16 rows (96 parameters) or, better, use one statement per row inside `db.batch()`. #97 must respect this. Maximum SQL statement length is 100 KB.
* **Queries per Worker invocation on the free plan: 50.** `db.batch()` counts as one query.
* Maximum database size 500 MB, 10 databases and 5 GB per account, 2 MB per row or string, 100 columns per table.
* **Daily free-plan row limits** are 5 million rows read and 100,000 rows written. Since 2026-09-01 queries over the limit fail until 00:00 UTC instead of degrading, so the polling work (#105) matters for capacity.
* **Time Travel** retains 7 days on Workers Free (30 days on Paid): `wrangler d1 time-travel restore <database> --timestamp=<unix>` restores the database in place and is destructive. This is the rollback story for a bad migration or a bad data change; take a note of the timestamp before applying anything risky.

## Consequences

* A bad migration cannot be rolled back with a down file; restore with Time Travel (within 7 days) or ship a new forward migration.
* Existing Postgres data is not moved by this change; #104 owns the data migration and must convert `boolean` and `timestamptz` to the encodings above.
* `database-model.html` documents the Postgres types, which are still the runtime, so it only gains a short D1 mapping section.
