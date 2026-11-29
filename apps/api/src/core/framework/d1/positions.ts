import type { D1PreparedStatement, Db } from './index.js';

/**
 * Position bookkeeping shared by room_players and game_players. Positions are contiguous (0..n-1) and a
 * UNIQUE (owner, position) index backs that up. D1 has no interactive transaction, and SQLite checks a
 * unique index row by row during an UPDATE, so a plain `position = position - 1` collides. Both moves
 * below use two phases inside one `db.batch`: park the affected rows on negative positions
 * (`-position - 1`), then write their final values. A batch is atomic, so nobody sees the parked rows.
 * Table and column names come from the constants in this file's callers, never from request data.
 */
export interface PositionedScope {
  table: 'room_players' | 'game_players';
  owner: 'room_id' | 'game_id';
  /** SQL condition every write is wrapped in (room exists and has no game), with its binds. */
  guard: { sql: string; binds: (ownerId: string) => unknown[] };
}

export class PositionedPlayers {
  constructor(
    private readonly db: Db,
    private readonly scope: PositionedScope
  ) {}

  /**
   * Statements that delete one player and close the gap. The DELETE is at index 1 and returns the
   * removed position; zero rows there means nothing was deleted (the other two then touch nothing too).
   */
  removeStatements(ownerId: string, playerId: string): D1PreparedStatement[] {
    const { table, owner, guard } = this.scope;
    return [
      this.db
        .prepare(
          `UPDATE ${table} SET position = -position - 1
           WHERE ${owner} = ? AND ${guard.sql}
             AND position > (SELECT position FROM ${table} WHERE id = ? AND ${owner} = ?)`
        )
        .bind(ownerId, ...guard.binds(ownerId), playerId, ownerId),
      this.db
        .prepare(
          `DELETE FROM ${table} WHERE id = ? AND ${owner} = ? AND ${guard.sql} RETURNING position`
        )
        .bind(playerId, ownerId, ...guard.binds(ownerId)),
      // -position - 1 was the parked value of position p; -(-p - 1) - 2 = p - 1.
      this.db
        .prepare(`UPDATE ${table} SET position = -position - 2 WHERE ${owner} = ? AND position < 0`)
        .bind(ownerId),
    ];
  }

  /**
   * Statements that move the player at `from` to `to` (from !== to). The first one reports, in
   * `meta.changes`, how many rows it parked: |from - to| + 1 when the move applied, 0 when the guard
   * failed or an index was out of range (the player count is checked inside the statement, so a
   * concurrent delete cannot leave a gap).
   */
  moveStatements(ownerId: string, from: number, to: number): D1PreparedStatement[] {
    const { table, owner, guard } = this.scope;
    const low = Math.min(from, to);
    const high = Math.max(from, to);
    const delta = from < to ? -1 : 1;
    return [
      this.db
        .prepare(
          `UPDATE ${table} SET position = -position - 1
           WHERE ${owner} = ? AND ${guard.sql} AND position BETWEEN ? AND ?
             AND (SELECT COUNT(*) FROM ${table} WHERE ${owner} = ?) > ?`
        )
        .bind(ownerId, ...guard.binds(ownerId), low, high, ownerId, high),
      this.db
        .prepare(
          `UPDATE ${table}
           SET position = CASE WHEN -position - 1 = ? THEN ? ELSE -position - 1 + ? END
           WHERE ${owner} = ? AND position < 0`
        )
        .bind(from, to, delta, ownerId),
    ];
  }

  countStatement(ownerId: string): D1PreparedStatement {
    const { table, owner } = this.scope;
    return this.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${owner} = ?`).bind(ownerId);
  }
}
