import { isUniqueViolation, type Db } from '@core/framework/d1/index.js';
import type { Player, Room } from '@futmeet/shared/types';
import { generateGameId, generatePlayerId } from '@futmeet/shared/utils';
import { RoomQuery, type RoomState } from '@modules/room/query/index.js';

type WriteError = {
  ok: false;
  reason: 'room_not_found' | 'room_already_started' | 'player_not_found' | 'invalid_indices';
};
type WriteOk<T> = { ok: true; data: T };
export type WriteResult<T> = WriteOk<T> | WriteError;

type RoomQueryFactory = (db: Db) => RoomQuery;

/** Position allocation is one statement, so a clash needs a bug or a manual write; retry a few times anyway. */
const MAX_POSITION_ATTEMPTS = 3;

/**
 * D1 has no interactive transactions, so no method here reads, decides in JS and then writes. Each write is
 * one statement or one `db.batch()` (atomic) whose SQL carries the guards (room exists, no game started),
 * and the guard facts are read in the same batch to choose the `WriteResult` reason.
 */
export class RoomRepository {
  constructor(
    private readonly db: Db,
    private readonly queryFactory: RoomQueryFactory = (db) => new RoomQuery(db)
  ) {}

  async create(): Promise<Room> {
    const id = generateGameId();
    return this.queryFactory(this.db).insertRoom(id);
  }

  async findById(roomId: string): Promise<Room | null> {
    return this.queryFactory(this.db).findById(roomId);
  }

  async hasGame(roomId: string): Promise<boolean> {
    return this.queryFactory(this.db).checkRoomHasGame(roomId);
  }

  async addPlayer(roomId: string, name: string, notes?: string): Promise<WriteResult<Player>> {
    const q = this.queryFactory(this.db);
    for (let attempt = 1; ; attempt++) {
      try {
        const { state, player } = await q.insertPlayer(
          generatePlayerId(),
          roomId,
          name,
          notes ?? null
        );
        if (player) return { ok: true, data: player };
        const guard = guardFailure(state);
        if (guard) return guard;
        throw new Error('Room player insert returned no row');
      } catch (err) {
        if (!isUniqueViolation(err) || attempt >= MAX_POSITION_ATTEMPTS) throw err;
      }
    }
  }

  async removePlayer(roomId: string, playerId: string): Promise<WriteResult<void>> {
    const { state, deleted } = await this.queryFactory(this.db).deletePlayer(roomId, playerId);
    if (deleted) return { ok: true, data: undefined };
    return guardFailure(state) ?? { ok: false, reason: 'player_not_found' };
  }

  async setPriority(
    roomId: string,
    playerId: string,
    priority: boolean
  ): Promise<WriteResult<Player>> {
    const { state, player } = await this.queryFactory(this.db).updatePlayerPriority(
      roomId,
      playerId,
      priority
    );
    if (player) return { ok: true, data: player };
    return guardFailure(state) ?? { ok: false, reason: 'player_not_found' };
  }

  async reorder(roomId: string, fromIndex: number, toIndex: number): Promise<WriteResult<void>> {
    const { state, moved } = await this.queryFactory(this.db).reorderPlayers(
      roomId,
      fromIndex,
      toIndex
    );
    if (moved) return { ok: true, data: undefined };
    return guardFailure(state) ?? { ok: false, reason: 'invalid_indices' };
  }

  async clearPlayers(roomId: string): Promise<WriteResult<void>> {
    const state = await this.queryFactory(this.db).deleteAllPlayers(roomId);
    return guardFailure(state) ?? { ok: true, data: undefined };
  }
}

const guardFailure = (state: RoomState): WriteError | null => {
  if (!state.roomExists) return { ok: false, reason: 'room_not_found' };
  if (state.started) return { ok: false, reason: 'room_already_started' };
  return null;
};
