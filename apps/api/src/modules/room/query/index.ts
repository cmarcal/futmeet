import { toFlag, type D1PreparedStatement, type Db } from '@core/framework/d1/index.js';
import { PositionedPlayers, type PositionedScope } from '@core/framework/d1/positions.js';
import { detailsColumns, rowToDetails } from '@core/framework/d1/details.js';
import type { Player, Room, RoomDetails } from '@futmeet/shared/types';
import type { RoomRow, RoomPlayerRow } from '@modules/room/entity/index.js';

const PLAYER_COLUMNS = 'id, room_id, name, priority, notes, position, created_at';

/** Every player write runs only while the room exists and has no game yet. Binds: room id twice. */
const ROOM_OPEN =
  'EXISTS (SELECT 1 FROM rooms WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM games WHERE room_id = ?)';

const scope: PositionedScope = {
  table: 'room_players',
  owner: 'room_id',
  guard: { sql: ROOM_OPEN, binds: (roomId) => [roomId, roomId] },
};

/** Statement builders. The repository decides which ones run together in one `db.batch`. */
export class RoomQuery {
  readonly positions: PositionedPlayers;

  constructor(private readonly db: Db) {
    this.positions = new PositionedPlayers(db, scope);
  }

  insertRoom(id: string): D1PreparedStatement {
    return this.db.prepare('INSERT INTO rooms (id) VALUES (?) RETURNING id, created_at').bind(id);
  }

  selectRoom(roomId: string): D1PreparedStatement {
    return this.db
      .prepare(
        `SELECT id, created_at, ${detailsColumns()},
                (SELECT id FROM games WHERE room_id = rooms.id LIMIT 1) AS game_id
         FROM rooms WHERE id = ?`
      )
      .bind(roomId);
  }

  /**
   * Replaces all six detail columns in one statement, only while the room exists and has no game.
   * Returns no row otherwise. Cost amount and type are written together, so they stay paired.
   */
  updateDetails(roomId: string, details: RoomDetails): D1PreparedStatement {
    return this.db
      .prepare(
        `UPDATE rooms
         SET play_date = ?, play_time = ?, place_name = ?, map_url = ?, cost_cents = ?, cost_type = ?
         WHERE id = ? AND ${ROOM_OPEN}
         RETURNING id, ${detailsColumns()}`
      )
      .bind(
        details.date,
        details.time,
        details.placeName,
        details.mapUrl,
        details.cost?.amountCents ?? null,
        details.cost?.type ?? null,
        roomId,
        roomId,
        roomId
      );
  }

  selectPlayersByRoom(roomId: string): D1PreparedStatement {
    return this.db
      .prepare(`SELECT ${PLAYER_COLUMNS} FROM room_players WHERE room_id = ? ORDER BY position`)
      .bind(roomId);
  }

  selectRoomExists(roomId: string): D1PreparedStatement {
    return this.db.prepare('SELECT 1 AS found FROM rooms WHERE id = ?').bind(roomId);
  }

  selectRoomHasGame(roomId: string): D1PreparedStatement {
    return this.db.prepare('SELECT 1 AS found FROM games WHERE room_id = ? LIMIT 1').bind(roomId);
  }

  /**
   * One statement: the next position is computed where the row is written, so two requests cannot
   * read the same maximum. Returns no row when the room is missing or already has a game.
   */
  insertPlayerAtEnd(
    id: string,
    roomId: string,
    name: string,
    notes: string | null
  ): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO room_players (id, room_id, name, notes, priority, position)
         SELECT ?, ?, ?, ?, 0,
                (SELECT COALESCE(MAX(position), -1) + 1 FROM room_players WHERE room_id = ?)
         WHERE ${ROOM_OPEN}
         RETURNING ${PLAYER_COLUMNS}`
      )
      .bind(id, roomId, name, notes, roomId, roomId, roomId);
  }

  updatePlayerPriority(roomId: string, playerId: string, priority: boolean): D1PreparedStatement {
    return this.db
      .prepare(
        `UPDATE room_players SET priority = ?
         WHERE id = ? AND room_id = ? AND ${ROOM_OPEN}
         RETURNING ${PLAYER_COLUMNS}`
      )
      .bind(toFlag(priority), playerId, roomId, roomId, roomId);
  }

  deleteAllPlayers(roomId: string): D1PreparedStatement {
    return this.db
      .prepare(`DELETE FROM room_players WHERE room_id = ? AND ${ROOM_OPEN}`)
      .bind(roomId, roomId, roomId);
  }
}

export const rowToPlayer = (row: RoomPlayerRow): Player => ({
  id: row.id,
  name: row.name,
  priority: row.priority === 1,
  notes: row.notes ?? undefined,
  timestamp: new Date(row.created_at),
});

export const rowToRoom = (row: RoomRow, players: Player[]): Room => ({
  id: row.id,
  players,
  createdAt: new Date(row.created_at),
  gameId: row.game_id ?? null,
  details: rowToDetails(row),
});
