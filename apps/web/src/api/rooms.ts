import { request } from './client';
import type { RoomDetailsBody } from '@futmeet/shared/schemas';
import type { Game, Player, PlayerRole, Room, RoomDetails } from '../types';

const base = (roomId: string) => `/rooms/${roomId}`;

export const createRoom = async (): Promise<string> => {
  const { roomId } = await request<{ roomId: string }>('/rooms', { method: 'POST' });
  return roomId;
};

export const getRoom = (roomId: string): Promise<Room> => request<Room>(base(roomId));

/** Replaces the whole details set; a null field clears it. Rejected once the room has a game. */
export const updateRoomDetails = (roomId: string, details: RoomDetailsBody): Promise<RoomDetails> =>
  request<RoomDetails>(`${base(roomId)}/details`, { method: 'PUT', body: details });

export const addRoomPlayer = (roomId: string, name: string, role?: PlayerRole): Promise<Player> =>
  request<Player>(`${base(roomId)}/players`, {
    method: 'POST',
    body: role === undefined ? { name } : { name, role },
  });

export const removeRoomPlayer = (roomId: string, playerId: string): Promise<void> =>
  request<void>(`${base(roomId)}/players/${playerId}`, { method: 'DELETE' });

export const toggleRoomPriority = (roomId: string, playerId: string): Promise<Player> =>
  request<Player>(`${base(roomId)}/players/${playerId}`, { method: 'PATCH' });

/** Sets the player's position; null clears it. */
export const setRoomPlayerRole = (
  roomId: string,
  playerId: string,
  role: PlayerRole | null
): Promise<Player> =>
  request<Player>(`${base(roomId)}/players/${playerId}/role`, { method: 'PUT', body: { role } });

export const reorderRoomPlayers = (
  roomId: string,
  fromIndex: number,
  toIndex: number
): Promise<Room> =>
  request<Room>(`${base(roomId)}/players/reorder`, {
    method: 'POST',
    body: { fromIndex, toIndex },
  });

export const startGame = async (roomId: string): Promise<string> => {
  const game = await request<Game>(`${base(roomId)}/start`, { method: 'POST' });
  return game.id;
};
