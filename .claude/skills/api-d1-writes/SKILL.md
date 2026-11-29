---
name: api-d1-writes
description: Use when implementing write operations in a repository on D1, preventing race conditions without transactions or row locks, composing statements in db.batch, or renumbering positions.
---

# D1 writes without transactions or locks

The decision is in ADR 20261129-021. The old Postgres pool, `BEGIN` and `SELECT ... FOR UPDATE` pattern no longer exists; do not reintroduce it.

## Overview
D1 has no interactive transaction and no `SELECT ... FOR UPDATE`. A write is either one statement or one `db.batch([...])`, which runs its statements in order as a single atomic transaction. Put the guard and the computation in SQL so no read sits between the check and the write.

## Rules
- The next position is computed where the row is written: `INSERT ... SELECT ..., (SELECT COALESCE(MAX(position), -1) + 1 FROM t WHERE owner = ?) WHERE <guard> RETURNING ...`. The aggregate goes in a subquery, because `SELECT MAX(...) ... WHERE` always returns one row.
- Guards (parent exists, no game yet) are `WHERE EXISTS (...) AND NOT EXISTS (...)` on the write. Zero rows returned or `meta.changes === 0` means the guard failed. Only then run a follow-up read to pick the `WriteResult` reason.
- A UNIQUE `(owner, position)` violation from two racing adds is caught with `isUniqueViolation` and retried up to three times, then rethrown.
- SQLite checks a unique index row by row during an UPDATE, so `position = position - 1` can collide. Park the affected rows on negative positions (`-position - 1`) in one statement and write the final values in the next, both in the same batch. `PositionedPlayers` in `core/framework/d1/positions.ts` does this for remove and reorder.
- A batch result array lines up with the statements. Read `results[i].results` for `RETURNING` rows and `results[i].meta.changes` for counts.
- Query classes only build `D1PreparedStatement`s. The repository decides what runs together in a batch. Do not run a read, compute in JS, then write: that is the TOCTOU gap the old lock closed.

## Example
```typescript
async removePlayer(roomId: string, playerId: string): Promise<WriteResult<void>> {
  const results = await this.db.batch(this.q.positions.removeStatements(roomId, playerId));
  if (results[1]!.results.length > 0) return { ok: true, data: undefined };
  return (await this.rejection(roomId)) ?? { ok: false, reason: 'player_not_found' };
}
```

## Common mistakes
- Reading `MAX(position)` in one call and inserting in another.
- A plain `UPDATE ... SET position = position - 1` on a unique index.
- Running the follow-up diagnosis read on the success path. It is only for rejected writes.
- Testing against a mock. Repository tests use a real local D1 (`createTestD1`) so guards, constraints and batch atomicity are real.
