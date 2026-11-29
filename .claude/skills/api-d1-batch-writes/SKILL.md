---
name: api-d1-batch-writes
description: Use when implementing write operations in a repository or query class, preventing race conditions on D1 (SQLite) without transactions or row locks, or keeping player positions contiguous.
---

# D1 Writes: One Statement or One Batch

## Overview
D1 has no interactive transactions: no `BEGIN` held across round trips, no `SELECT ... FOR UPDATE`. A write that reads, decides in JS, then writes is a race. Push the guard and the computation into SQL, so every write is **one statement** or **one `db.batch([...])`** (atomic, one round trip, one query against the 50 per invocation limit).

## Rules
- Never read, then decide in JS, then write. The condition (`room exists`, `no game started`, `position = max + 1`) lives in the statement's `WHERE` / `SELECT`.
- Repositories take `Db` (`@core/framework/d1`), never the raw binding. `queryFactory(db)` stays injectable.
- No `BEGIN`, `COMMIT`, `FOR UPDATE` or `withTransaction` anywhere. Tests assert it.
- Bind with `?1`, `?2`: numbered parameters can repeat. At most 100 bound parameters per statement: pass lists as one JSON parameter and expand with `json_each(?)`.
- Map storage to domain in the query class: ISO `TEXT` to `Date`, `0/1` to `boolean`.

## Pattern: guard facts in the same batch
Statement 0 reads the facts, the writes follow, and the repository picks the `WriteResult` reason from statement 0:
```typescript
const [state, inserted] = await this.db.batch([
  stateStatement(roomId),                       // SELECT EXISTS(room) AS room_exists, EXISTS(game) AS started
  stmt(`INSERT INTO room_players (id, room_id, name, position)
        SELECT ?1, r.id, ?3, COALESCE((SELECT MAX(position) FROM room_players WHERE room_id = r.id), -1) + 1
        FROM rooms r WHERE r.id = ?2 AND NOT EXISTS (SELECT 1 FROM games WHERE room_id = r.id)
        RETURNING id, room_id, name, position`, id, roomId, name),
]);
```
No row returned means a guard failed: `!room_exists` is `room_not_found`, `started` is `room_already_started`.

## Contiguous positions
`UNIQUE (parent, position)` is checked row by row, so `SET position = position - 1` can collide depending on row order. Use `src/core/framework/d1/positions.ts` (`removeStatements`, `reorderStatements`): park the affected rows at `-(position + 1)`, then write the final value, all in one batch. Never write a plain decrement or increment.

## Retries and stale data
- `addPlayer` retries up to 3 times on a UNIQUE violation (`isUniqueViolation`); one statement makes this near impossible.
- Read-compute-write flows (`GameRepository.sort`) carry a snapshot of what they read in the `WHERE` of every write; if it no longer matches, nothing is written and the repository recomputes (bounded, then throws).

## Cost
Every row written counts against 100,000 per day on the free plan, and each index entry changed counts too. Add a row to the cost table in ADR 20261129-021 when you add a write.

## Common Mistakes
- A pre-read in the service or repository "to check first": it is a gap, fold it into the write.
- `INSERT` per player in a loop of `await`s: use one batch or `json_each`.
- Testing with mocks only: write the test against real SQLite (`createTestDatabase`) and add a parallel-call test.
