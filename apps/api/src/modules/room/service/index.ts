import { splitByCapacity } from '@futmeet/shared/utils';
import type { Room, RoomDetails, Player, PlayerRole, Game } from '@futmeet/shared/types';
import type { CreatedRoom, NewRoom } from '@modules/room/entity/index.js';
import type { RoomRepository, WriteResult } from '@modules/room/repository/index.js';
import type { GameRepository } from '@modules/game/repository/index.js';
import {
  RoomNotFound,
  RoomPlayerNotFound,
  RoomAlreadyStarted,
  InvalidReorderIndices,
} from '@modules/room/error/index.js';

export class RoomService {
  constructor(
    private readonly roomRepo: RoomRepository,
    private readonly gameRepo: GameRepository
  ) {}

  async createRoom(): Promise<Room> {
    return this.roomRepo.create();
  }

  /** A public room that already holds its players and details, for callers that seed a room (a league round). */
  createRoomWithPlayers(input: NewRoom): Promise<CreatedRoom> {
    return this.roomRepo.createWithPlayers(input);
  }

  async getRoom(roomId: string): Promise<Room> {
    const room = await this.roomRepo.findById(roomId);
    if (!room) throw new RoomNotFound(roomId);
    return room;
  }

  async updateDetails(roomId: string, details: RoomDetails): Promise<RoomDetails> {
    const result = await this.roomRepo.setDetails(roomId, details);
    return this.unwrapRoomResult(result, roomId);
  }

  async addPlayer(
    roomId: string,
    name: string,
    notes?: string,
    role?: PlayerRole
  ): Promise<Player> {
    const result = await this.roomRepo.addPlayer(roomId, name, notes, role);
    return this.unwrapRoomResult(result, roomId);
  }

  async removePlayer(roomId: string, playerId: string): Promise<void> {
    const result = await this.roomRepo.removePlayer(roomId, playerId);
    this.unwrapRoomResult(result, roomId, playerId);
  }

  async togglePriority(roomId: string, playerId: string): Promise<Player> {
    const room = await this.roomRepo.findById(roomId);
    if (!room) throw new RoomNotFound(roomId);
    const current = room.players.find((p) => p.id === playerId);
    if (!current) throw new RoomPlayerNotFound(playerId);
    const result = await this.roomRepo.setPriority(roomId, playerId, !current.priority);
    return this.unwrapRoomResult(result, roomId, playerId);
  }

  async setRole(roomId: string, playerId: string, role: PlayerRole | null): Promise<Player> {
    const result = await this.roomRepo.setRole(roomId, playerId, role);
    return this.unwrapRoomResult(result, roomId, playerId);
  }

  async reorderPlayers(roomId: string, fromIndex: number, toIndex: number): Promise<Room> {
    const result = await this.roomRepo.reorder(roomId, fromIndex, toIndex);
    this.unwrapRoomResult(result, roomId);
    return this.roomRepo.findById(roomId) as Promise<Room>;
  }

  async clearPlayers(roomId: string): Promise<void> {
    const result = await this.roomRepo.clearPlayers(roomId);
    this.unwrapRoomResult(result, roomId);
  }

  /** Starting an already started room is idempotent: it returns the game the room already has. */
  async startGame(roomId: string): Promise<{ game: Game; created: boolean }> {
    const room = await this.roomRepo.findById(roomId);
    if (!room) throw new RoomNotFound(roomId);
    // Players past the limit stay in the room as the waitlist.
    const { confirmed } = splitByCapacity(room.players, room.details.maxPlayers);
    const result = await this.gameRepo.createFromRoom(roomId, confirmed);
    if (!result.ok) {
      if (result.reason === 'room_not_found') throw new RoomNotFound(roomId);
      const existing = await this.gameRepo.findByRoomId(roomId);
      if (!existing) throw new RoomAlreadyStarted(roomId);
      return { game: existing, created: false };
    }
    return { game: result.data, created: true };
  }

  private unwrapRoomResult<T>(result: WriteResult<T>, roomId: string, playerId?: string): T {
    if (!result.ok) {
      if (result.reason === 'room_not_found') throw new RoomNotFound(roomId);
      if (result.reason === 'room_already_started') throw new RoomAlreadyStarted(roomId);
      if (result.reason === 'invalid_indices') throw new InvalidReorderIndices();
      throw new RoomPlayerNotFound(playerId ?? '');
    }
    return result.data;
  }
}
