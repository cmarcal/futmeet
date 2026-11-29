# D1 writes without transactions or row locks

* Status: accepted
* Date: 2026-11-29
* Branch/PR: refactor/fm-97 (issue #97, epic #93)

## Context and Problem Statement

The repositories used a `pg` transaction per write: `BEGIN`, `SELECT id FROM rooms WHERE id = $1 FOR UPDATE`, a few reads and writes in JavaScript, `COMMIT`. D1 has neither an interactive transaction nor `FOR UPDATE`. A literal port (read `MAX(position)`, add one, insert) lets two requests read the same maximum and write the same position. The same applies to the guards `room_not_found` and `room_already_started`, and to the renumbering after a delete or a reorder.

D1 offers `db.batch([...])`: the statements run in order as one transaction, all or nothing, in one round trip. Each statement is also atomic on its own, and a D1 database processes requests one at a time.

## Decision Drivers

* Same HTTP contract and the same `WriteResult` reasons; services and controllers do not change.
* No read between a check and the write it protects.
* The unique `(room_id, position)` and `(game_id, position)` indexes stay, as the last line of defense.
* Rows written per operation stay low: the free plan allows 100,000 rows written per day, and index entries count.
* Tests must exercise the real constraints, not a mock.

## Considered Options

* Keep read-then-write and add an application-level lock (a Durable Object per room).
* Drop the unique index and order by `(position, created_at)`.
* Fold the guard and the computation into SQL: one guarded statement or one batch per operation.

A Durable Object adds a service and a billing line for a problem SQL can solve. Dropping the unique index removes the check that catches mistakes in the other two options.

## Decision Outcome

Fold the guard and the computation into SQL. Queries only build prepared statements; the repository decides which ones share a batch.

* **Guards.** Every room write carries `WHERE EXISTS (room) AND NOT EXISTS (game for room)`. When a write returns no row (or `meta.changes` is 0 where that means failure), one follow-up read tells `room_not_found` from `room_already_started`. The follow-up runs only on the rejection path.
* **addPlayer.** One `INSERT ... SELECT` with the next position in a scalar subquery (`COALESCE(MAX(position), -1) + 1`) and the guard in `WHERE`. The aggregate is a subquery because `SELECT MAX(...) ... WHERE` returns one row even when the `WHERE` filters everything out. If two adds still pick the same position, the unique index rejects one; the repository retries up to three times and then rethrows. In practice D1 runs the statements one after the other, so the retry is a safety net.
* **removePlayer.** One batch of three statements: park the rows after the removed one on negative positions (`-position - 1`), delete the player with `RETURNING position`, move the parked rows to their final value (`-position - 2`). SQLite checks a unique index row by row during an UPDATE, so `position = position - 1` collides; the negative detour cannot. The batch is atomic, so nobody reads the parked rows.
* **reorder.** One batch of two statements with the same detour, limited to the rows between the two indexes. The first statement checks inside SQL that the owner has more players than the highest index, so a concurrent delete cannot leave a gap, and `meta.changes` tells whether the move applied (`|from - to| + 1` rows). Moving an index onto itself writes nothing and only checks that the index exists.
* **setPriority, clearPlayers.** One guarded statement each. An empty room clearing zero rows is a success; a missing or started room is not, and the follow-up read decides.
* **createFromRoom.** One batch: the game row guarded by "room exists and has no game", then one insert per player guarded by "the new game row exists". A rejected guard leaves nothing behind, and a failing insert rolls the batch back, so there is never a game without its players. `games.room_id` has no unique constraint, so the guard is what stops a second game for the room; batches do not interleave.
* **Game addPlayer, removePlayer, reorder.** Same statements as the room versions, without the room guard (the service checks the game exists). A missing game on `addPlayer` still fails on the foreign key, as before.
* **sort.** The game is read, teams are computed in memory, then one batch deletes the teams, inserts teams and team_players and sets the status. Two concurrent sorts each replace all teams, so the last one wins and the result is never a mix. A player added between the read and the write has no team until the next sort. A player removed in between makes the team_players insert fail its foreign key and the batch rolls back. No version column was added: the outcome is acceptable for a game organizer and a version guard would need a schema change.
* **Reads.** `findById` runs its selects in one batch (one round trip). `setTeamCount` updates and reads back in one batch.
* **Row mapping.** SQLite returns `priority` as 0 or 1 and timestamps as ISO text (ADR 20261129-020). The query modules map them to `boolean` and `Date`, so the shared types and the JSON output are unchanged. Booleans are bound as 0 or 1.
* **Types.** `core/framework/d1` declares the small slice of the D1 API the code uses instead of adding `@cloudflare/workers-types`, which would bring Workers globals into a project that also compiles for Node. A real `D1Database` satisfies it.
* **Local D1 in Node.** `npm run dev` gets the database from Wrangler's `getPlatformProxy`, which uses the same persisted SQLite files as `wrangler dev` and `npm run d1:migrate`.
* **Tests.** Repository, query and position tests run on a real local D1 (workerd's SQLite) from `getPlatformProxy` with `persist: false` and the migration files applied by `src/__tests__/helpers/d1.ts`. The plan named Miniflare directly; the installed Miniflare 5 beta has a different, unstable constructor, while `getPlatformProxy` is the documented entry point and is also what the Node entry uses. Moving the suite to the Workers pool stays with #102.

## Rows written per operation

Measured on the local D1 with `meta.rows_written` (table row plus index entries, as D1 bills). `n` is the number of players, `k` the players after the removed one, `m = |from - to| + 1`, `t` teams. The numbers are the engine's count for this schema; the free plan allows 100,000 rows written per day.

| Operation | Rows written | Example |
|---|---|---|
| create room | 2 | 2 |
| add player | 4 | 4 |
| set priority | 1 | 1 |
| remove player | 1 + 4k | 8 players, remove the 2nd: 25 |
| reorder | 4m | move 0 to 5: 24; adjacent: 8 |
| clear players | about 4n | |
| create game from room | 2 + 4n | 5 players: 22 |
| set team count | 1 | 1 |
| sort, first time | 1 + 3t + 2n | 5 players, 2 teams: 17 |
| sort, again | previous teams and assignments deleted (t + n), plus the sort cost | 5 players, 2 teams: 24 |

A typical game of 12 players (12 adds, 2 reorders, 1 game, 1 sort, a couple of removes) writes roughly 150 to 250 rows, so the plan allows a few hundred games per day. #105 carries the capacity table.

## Consequences

* No `BEGIN`, `COMMIT`, `FOR UPDATE` or `pg` import remains under `apps/api/src/modules`.
* Writes cost one round trip (two on a rejected guard), down from five or more.
* Removing and reordering rewrite every row between the two positions twice, which doubles their cost compared with a plain decrement. Rooms are small, so this is accepted; a gapped position scheme would avoid it at the price of a schema and API change.
* The Docker image has no working database until the cutover issues (#103, #104) remove it.
* `knex` and `pg` stay in `apps/api` because the Knex scripts (`db:*`, `docker:migrate`) still use them; `core/framework/postgres/databaseUrl.ts` stays for the same reason.

## Batch size and D1 limits

Checked against the [D1 limits page](https://developers.cloudflare.com/d1/platform/limits/) on 2026-11-29. `createFromRoom` sends 1 + n statements and `sort` sends 3 + t + n.

* A batch counts as one query against the per-invocation limit (50 on the free plan, 1,000 on paid), however many statements it holds. The docs set no maximum number of statements per batch.
* The bound parameter limit (100) and the statement length limit (100 KB) apply to each statement. Every statement here binds a fixed, small number of values, so neither grows with the room size.
* Other limits (30 seconds per query, 50 MB per result) are far from any room of casual size.

No batch limit is reachable, so no cap or chunking was added; chunking would also break the all-or-nothing guarantee this ADR relies on. The shared zod schemas do not cap players per room. What bounds a room in practice is the daily rows-written quota (about 4 rows per added player) and the rate limits on writes. If a hard cap is wanted later, it belongs in the request schema in `@futmeet/shared`.
