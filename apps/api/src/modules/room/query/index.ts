import { stmt, type Db, type Statement } from '@core/framework/d1/index.js';
import { ROOM_PLAYERS, removeStatements, reorderStatements } from '@core/framework/d1/positions.js';
import type { Player, Room } from '@futmeet/shared/types';
import type { RoomRow, RoomPlayerRow } from '@modules/room/entity/index.js';

/** What a write saw when it ran, read inside the same batch (transaction) as the write itself. */
export interface RoomState {
  roomExists: boolean;
  /** A game was already started from the room, so its players are frozen. */
  started: boolean;
  playerExists: boolean;
  playerCount: number;
}

interface RoomStateRow {
  room_exists: number;
  started: number;
  player_exists: number;
  player_count: number;
}

const PLAYER_COLUMNS = 'id, room_id, name, priority, notes, position, created_at';

/**
 * Reads the guard facts. It runs as the first statement of a write batch, so it describes the state the
 * writes after it were evaluated against. `player_count` scans the room's players, so it is only asked for
 * by reorder.
 */
const stateStatement = (roomId: string, playerId: string | null, withCount: boolean): Statement =>
  stmt(
    `SELECT EXISTS (SELECT 1 FROM rooms WHERE id = ?1) AS room_exists,
            EXISTS (SELECT 1 FROM games WHERE room_id = ?1) AS started,
            EXISTS (SELECT 1 FROM room_players WHERE id = ?2 AND room_id = ?1) AS player_exists,
            ${withCount ? '(SELECT COUNT(*) FROM room_players WHERE room_id = ?1)' : '0'} AS player_count`,
    roomId,
    playerId
  );

const toState = (row: RoomStateRow | undefined): RoomState => ({
  roomExists: row?.room_exists === 1,
  started: row?.started === 1,
  playerExists: row?.player_exists === 1,
  playerCount: row?.player_count ?? 0,
});

export class RoomQuery {
  constructor(private readonly db: Db) {}

  async insertRoom(id: string): Promise<Room> {
    const row = await this.db.first<RoomRow>(
      stmt('INSERT INTO rooms (id) VALUES (?1) RETURNING id, created_at', id)
    );
    return rowToRoom(row!, []);
  }

  /** Room and players from one batch, so they come from the same snapshot. */
  async findById(roomId: string): Promise<Room | null> {
    const [roomResult, playersResult] = await this.db.batch<RoomRow | RoomPlayerRow>([
      stmt('SELECT id, created_at FROM rooms WHERE id = ?1', roomId),
      playersStatement(roomId),
    ]);
    const room = roomResult!.results[0] as RoomRow | undefined;
    if (!room) return null;
    return rowToRoom(room, (playersResult!.results as RoomPlayerRow[]).map(rowToPlayer));
  }

  async checkRoomHasGame(roomId: string): Promise<boolean> {
    const row = await this.db.first<{ found: number }>(
      stmt('SELECT 1 AS found FROM games WHERE room_id = ?1 LIMIT 1', roomId)
    );
    return row !== null;
  }

  async selectPlayersByRoom(roomId: string): Promise<Player[]> {
    const rows = await this.db.all<RoomPlayerRow>(playersStatement(roomId));
    return rows.map(rowToPlayer);
  }

  /**
   * One statement picks the next position and inserts: no read-then-write gap. SQLite runs a statement
   * atomically and D1 serializes writes per database, so concurrent calls get distinct positions. The
   * UNIQUE (room_id, position) index is the backstop; the repository retries if it ever fires.
   * `player` is null when the room is missing or already started.
   */
  async insertPlayer(
    id: string,
    roomId: string,
    name: string,
    notes: string | null
  ): Promise<{ state: RoomState; player: Player | null }> {
    const [state, inserted] = await this.db.batch<RoomStateRow | RoomPlayerRow>([
      stateStatement(roomId, null, false),
      stmt(
        `INSERT INTO room_players (id, room_id, name, notes, priority, position)
         SELECT ?1, r.id, ?3, ?4, 0,
                COALESCE((SELECT MAX(position) FROM room_players WHERE room_id = r.id), -1) + 1
         FROM rooms r
         WHERE r.id = ?2 AND NOT EXISTS (SELECT 1 FROM games WHERE room_id = r.id)
         RETURNING ${PLAYER_COLUMNS}`,
        id,
        roomId,
        name,
        notes
      ),
    ]);
    const row = inserted!.results[0] as RoomPlayerRow | undefined;
    return {
      state: toState(state!.results[0] as RoomStateRow | undefined),
      player: row ? rowToPlayer(row) : null,
    };
  }

  /** Deletes the player and closes the gap in one batch. `deleted` is false when nothing was removed. */
  async deletePlayer(
    roomId: string,
    playerId: string
  ): Promise<{ state: RoomState; deleted: boolean }> {
    const results = await this.db.batch<RoomStateRow | { position: number }>([
      stateStatement(roomId, playerId, false),
      ...removeStatements(ROOM_PLAYERS, roomId, playerId),
    ]);
    return {
      state: toState(results[0]!.results[0] as RoomStateRow | undefined),
      deleted: results[2]!.results.length > 0,
    };
  }

  async updatePlayerPriority(
    roomId: string,
    playerId: string,
    priority: boolean
  ): Promise<{ state: RoomState; player: Player | null }> {
    const [state, updated] = await this.db.batch<RoomStateRow | RoomPlayerRow>([
      stateStatement(roomId, playerId, false),
      stmt(
        `UPDATE room_players SET priority = ?3
         WHERE id = ?2 AND room_id = ?1 AND ${ROOM_PLAYERS.guard}
         RETURNING ${PLAYER_COLUMNS}`,
        roomId,
        playerId,
        priority ? 1 : 0
      ),
    ]);
    const row = updated!.results[0] as RoomPlayerRow | undefined;
    return {
      state: toState(state!.results[0] as RoomStateRow | undefined),
      player: row ? rowToPlayer(row) : null,
    };
  }

  /**
   * Moves the player at `fromIndex` to `toIndex`. `moved` is false when the room is missing or started or
   * an index is outside the list; the state says which.
   */
  async reorderPlayers(
    roomId: string,
    fromIndex: number,
    toIndex: number
  ): Promise<{ state: RoomState; moved: boolean }> {
    const [state] = await this.db.batch<RoomStateRow>([
      stateStatement(roomId, null, true),
      ...reorderStatements(ROOM_PLAYERS, roomId, fromIndex, toIndex),
    ]);
    const seen = toState(state!.results[0]);
    const inRange =
      Math.min(fromIndex, toIndex) >= 0 && Math.max(fromIndex, toIndex) < seen.playerCount;
    return { state: seen, moved: seen.roomExists && !seen.started && inRange };
  }

  async deleteAllPlayers(roomId: string): Promise<RoomState> {
    const [state] = await this.db.batch<RoomStateRow>([
      stateStatement(roomId, null, false),
      stmt(`DELETE FROM room_players WHERE room_id = ?1 AND ${ROOM_PLAYERS.guard}`, roomId),
    ]);
    return toState(state!.results[0]);
  }
}

const playersStatement = (roomId: string): Statement =>
  stmt(`SELECT ${PLAYER_COLUMNS} FROM room_players WHERE room_id = ?1 ORDER BY position`, roomId);

const rowToPlayer = (row: RoomPlayerRow): Player => ({
  id: row.id,
  name: row.name,
  priority: row.priority === 1,
  notes: row.notes ?? undefined,
  timestamp: new Date(row.created_at),
});

const rowToRoom = (row: RoomRow, players: Player[]): Room => ({
  id: row.id,
  players,
  createdAt: new Date(row.created_at),
});
