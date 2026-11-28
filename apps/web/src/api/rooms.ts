import { request } from './client';
import type { Game, Player, Room } from '../types';

const base = (roomId: string) => `/rooms/${roomId}`;

export const createRoom = async (): Promise<string> => {
  const { roomId } = await request<{ roomId: string }>('/rooms', { method: 'POST' });
  return roomId;
};

export const getRoom = (roomId: string): Promise<Room> => request<Room>(base(roomId));

export const addRoomPlayer = (roomId: string, name: string): Promise<Player> =>
  request<Player>(`${base(roomId)}/players`, { method: 'POST', body: { name } });

export const removeRoomPlayer = (roomId: string, playerId: string): Promise<void> =>
  request<void>(`${base(roomId)}/players/${playerId}`, { method: 'DELETE' });

export const toggleRoomPriority = (roomId: string, playerId: string): Promise<Player> =>
  request<Player>(`${base(roomId)}/players/${playerId}`, { method: 'PATCH' });

export const reorderRoomPlayers = (
  roomId: string,
  fromIndex: number,
  toIndex: number
): Promise<Room> =>
  request<Room>(`${base(roomId)}/players/reorder`, {
    method: 'POST',
    body: { fromIndex, toIndex },
  });

export const clearRoomPlayers = (roomId: string): Promise<void> =>
  request<void>(`${base(roomId)}/players`, { method: 'DELETE' });

export const startGame = async (roomId: string): Promise<string> => {
  const game = await request<Game>(`${base(roomId)}/start`, { method: 'POST' });
  return game.id;
};
