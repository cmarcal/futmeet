import { stmt, type Statement } from './index.js';

/**
 * SQL for keeping `position` contiguous (0..n-1) in `room_players` and `game_players`.
 *
 * Both tables have a UNIQUE index on (parent, position). SQLite checks uniqueness row by row while an
 * UPDATE runs, so `SET position = position - 1` can collide with a row that has not been moved yet, and
 * which row goes first is up to the query planner. Every renumbering here therefore goes through negative
 * positions, which never collide with the real ones: rows are first parked at `-(position + 1)` and then
 * written to their final value. The parked rows are the only negative ones, and the statements run in one
 * `db.batch()` (one transaction), so no other request ever sees the parked state.
 *
 * `table` and `parent` come from the two constants below, never from input.
 */

export interface PositionTable {
  table: 'room_players' | 'game_players';
  parent: 'room_id' | 'game_id';
  /** SQL condition, true when writes are allowed. `?1` is the parent id. */
  guard: string;
}

export const ROOM_PLAYERS: PositionTable = {
  table: 'room_players',
  parent: 'room_id',
  guard: 'NOT EXISTS (SELECT 1 FROM games WHERE room_id = ?1)',
};

export const GAME_PLAYERS: PositionTable = {
  table: 'game_players',
  parent: 'game_id',
  guard: '1',
};

/**
 * Deletes a player and closes the gap. Statements 0 and 1 of the returned pair park the rows after the
 * player, delete it (`RETURNING position`), and statement 2 shifts the parked rows down by one.
 * Parameters: `?1` parent id, `?2` player id. Rows touched with k players behind the removed one:
 * 1 delete + 2k updates.
 */
export const removeStatements = (
  { table, parent, guard }: PositionTable,
  parentId: string,
  playerId: string
): [Statement, Statement, Statement] => [
  stmt(
    `UPDATE ${table} SET position = -(position + 1)
     WHERE ${parent} = ?1 AND ${guard}
       AND position > (SELECT position FROM ${table} WHERE id = ?2 AND ${parent} = ?1)`,
    parentId,
    playerId
  ),
  stmt(
    `DELETE FROM ${table} WHERE id = ?2 AND ${parent} = ?1 AND ${guard} RETURNING position`,
    parentId,
    playerId
  ),
  // Parked value s = -(p + 1) belongs to old position p = -s - 1; its new position is p - 1 = -s - 2.
  stmt(
    `UPDATE ${table} SET position = -position - 2 WHERE ${parent} = ?1 AND position < 0`,
    parentId
  ),
];

/**
 * Moves the player at index `from` to index `to`, shifting the players in between by one. Statement 0
 * parks the affected range (only when the indices are inside the list), statement 1 writes the final
 * positions. Rows touched: 2 * (|from - to| + 1) updates. Needs positions to be contiguous from 0.
 */
export const reorderStatements = (
  { table, parent, guard }: PositionTable,
  parentId: string,
  from: number,
  to: number
): [Statement, Statement] => {
  const low = Math.min(from, to);
  const high = Math.max(from, to);
  return [
    stmt(
      `UPDATE ${table} SET position = -(position + 1)
       WHERE ${parent} = ?1 AND ${guard} AND position BETWEEN ?2 AND ?3 AND ?2 >= 0
         AND ?3 < (SELECT COUNT(*) FROM ${table} WHERE ${parent} = ?1)`,
      parentId,
      low,
      high
    ),
    // Moved row: parked as -(from + 1), goes to `to`. Others: old q = -s - 1 moves to q - 1 when the
    // player moves forward (from < to) and to q + 1 when it moves back.
    stmt(
      `UPDATE ${table} SET position = CASE
         WHEN position = -(?2 + 1) THEN ?3
         WHEN ?2 < ?3 THEN -position - 2
         ELSE -position
       END
       WHERE ${parent} = ?1 AND position < 0`,
      parentId,
      from,
      to
    ),
  ];
};
