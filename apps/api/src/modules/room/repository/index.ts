import { isUniqueViolation, type Db } from '@core/framework/d1/index.js';
import { rowToDetails } from '@core/framework/d1/details.js';
import type { Player, PlayerRole, Room, RoomDetails } from '@futmeet/shared/types';
import { generateGameId, generatePlayerId } from '@futmeet/shared/utils';
import { RoomQuery, rowToPlayer, rowToRoom } from '@modules/room/query/index.js';
import type { CreatedRoom, NewRoom, RoomPlayerRow, RoomRow } from '@modules/room/entity/index.js';

type WriteError = {
  ok: false;
  reason: 'room_not_found' | 'room_already_started' | 'player_not_found' | 'invalid_indices';
};
type WriteOk<T> = { ok: true; data: T };
export type WriteResult<T> = WriteOk<T> | WriteError;

type RoomQueryFactory = (db: Db) => RoomQuery;

/** Two requests can pick the same next position; the unique index rejects one and it tries again. */
const ADD_PLAYER_ATTEMPTS = 3;

/**
 * D1 has no interactive transaction, so each write is one guarded statement or one `db.batch`
 * (atomic). When a guard rejects a write, a follow-up read tells the caller why. See ADR 20261129-021.
 */
export class RoomRepository {
  private readonly q: RoomQuery;

  constructor(
    private readonly db: Db,
    queryFactory: RoomQueryFactory = (d) => new RoomQuery(d)
  ) {
    this.q = queryFactory(db);
  }

  async create(): Promise<Room> {
    const row = await this.q.insertRoom(generateGameId()).first<RoomRow>();
    return rowToRoom(row!, []);
  }

  /** The room, its players in order and its details in one `db.batch`: all of it exists or none. */
  async createWithPlayers(input: NewRoom): Promise<CreatedRoom> {
    const roomId = generateGameId();
    const playerIds = input.players.map(() => generatePlayerId());
    await this.db.batch([
      this.q.insertRoomWithDetails(roomId, input.details),
      ...input.players.map((p, position) =>
        this.q.insertPlayerAt(
          playerIds[position]!,
          roomId,
          p.name,
          p.role,
          position,
          p.ratingTenths ?? null,
          p.priority ?? false
        )
      ),
    ]);
    return { roomId, playerIds };
  }

  async findById(roomId: string): Promise<Room | null> {
    const [room, players] = await this.db.batch<RoomRow | RoomPlayerRow>([
      this.q.selectRoom(roomId),
      this.q.selectPlayersByRoom(roomId),
    ]);
    const row = room!.results[0] as RoomRow | undefined;
    if (!row) return null;
    return rowToRoom(row, (players!.results as RoomPlayerRow[]).map(rowToPlayer));
  }

  async setDetails(roomId: string, details: RoomDetails): Promise<WriteResult<RoomDetails>> {
    const row = await this.q.updateDetails(roomId, details).first<RoomRow>();
    if (row) return { ok: true, data: rowToDetails(row) };
    return (await this.rejection(roomId)) ?? { ok: false, reason: 'room_not_found' };
  }

  async hasGame(roomId: string): Promise<boolean> {
    return (await this.q.selectRoomHasGame(roomId).first()) !== null;
  }

  async addPlayer(
    roomId: string,
    name: string,
    notes?: string,
    role?: PlayerRole
  ): Promise<WriteResult<Player>> {
    for (let attempt = 1; ; attempt++) {
      try {
        const row = await this.q
          .insertPlayerAtEnd(generatePlayerId(), roomId, name, notes ?? null, role ?? null)
          .first<RoomPlayerRow>();
        if (row) return { ok: true, data: rowToPlayer(row) };
        return (await this.rejection(roomId)) ?? { ok: false, reason: 'room_not_found' };
      } catch (err) {
        if (!isUniqueViolation(err) || attempt >= ADD_PLAYER_ATTEMPTS) throw err;
      }
    }
  }

  async removePlayer(roomId: string, playerId: string): Promise<WriteResult<void>> {
    const results = await this.db.batch(this.q.positions.removeStatements(roomId, playerId));
    if (results[1]!.results.length > 0) return { ok: true, data: undefined };
    return (await this.rejection(roomId)) ?? { ok: false, reason: 'player_not_found' };
  }

  async setPriority(
    roomId: string,
    playerId: string,
    priority: boolean
  ): Promise<WriteResult<Player>> {
    const row = await this.q
      .updatePlayerPriority(roomId, playerId, priority)
      .first<RoomPlayerRow>();
    if (row) return { ok: true, data: rowToPlayer(row) };
    return (await this.rejection(roomId)) ?? { ok: false, reason: 'player_not_found' };
  }

  async setRole(
    roomId: string,
    playerId: string,
    role: PlayerRole | null
  ): Promise<WriteResult<Player>> {
    const row = await this.q.updatePlayerRole(roomId, playerId, role).first<RoomPlayerRow>();
    if (row) return { ok: true, data: rowToPlayer(row) };
    return (await this.rejection(roomId)) ?? { ok: false, reason: 'player_not_found' };
  }

  async reorder(roomId: string, fromIndex: number, toIndex: number): Promise<WriteResult<void>> {
    const nonNegative = fromIndex >= 0 && toIndex >= 0;
    if (nonNegative && fromIndex !== toIndex) {
      const results = await this.db.batch(
        this.q.positions.moveStatements(roomId, fromIndex, toIndex)
      );
      if (results[0]!.meta.changes === Math.abs(fromIndex - toIndex) + 1) {
        return { ok: true, data: undefined };
      }
    } else if (nonNegative) {
      // Same index: nothing to write, but the index still has to exist in an open room.
      const count = await this.q.positions.countStatement(roomId).first<{ n: number }>();
      if (count!.n > fromIndex && (await this.rejection(roomId)) === null) {
        return { ok: true, data: undefined };
      }
    }
    return (await this.rejection(roomId)) ?? { ok: false, reason: 'invalid_indices' };
  }

  async clearPlayers(roomId: string): Promise<WriteResult<void>> {
    const result = await this.q.deleteAllPlayers(roomId).run();
    if (result.meta.changes > 0) return { ok: true, data: undefined };
    // Zero rows is fine for an empty room, but not for a missing or started one.
    return (await this.rejection(roomId)) ?? { ok: true, data: undefined };
  }

  /** Why a guarded write changed nothing: the room is missing or already has a game. null when neither. */
  private async rejection(roomId: string): Promise<WriteError | null> {
    const [room, game] = await this.db.batch([
      this.q.selectRoomExists(roomId),
      this.q.selectRoomHasGame(roomId),
    ]);
    if (room!.results.length === 0) return { ok: false, reason: 'room_not_found' };
    if (game!.results.length > 0) return { ok: false, reason: 'room_already_started' };
    return null;
  }
}
