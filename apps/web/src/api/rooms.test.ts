import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as client from './client';
import {
  createRoom,
  getRoom,
  addRoomPlayer,
  removeRoomPlayer,
  toggleRoomPriority,
  reorderRoomPlayers,
  clearRoomPlayers,
  startGame,
} from './rooms';

describe('rooms api', () => {
  const requestMock = vi.spyOn(client, 'request');

  beforeEach(() => {
    requestMock.mockReset();
    requestMock.mockResolvedValue(undefined);
  });

  it('createRoom posts and returns the room id', async () => {
    requestMock.mockResolvedValue({ roomId: 'r1' });
    await expect(createRoom()).resolves.toBe('r1');
    expect(requestMock).toHaveBeenCalledWith('/rooms', { method: 'POST' });
  });

  it('getRoom fetches the room', async () => {
    await getRoom('r1');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1');
  });

  it('addRoomPlayer posts the name', async () => {
    await addRoomPlayer('r1', 'Ana');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/players', {
      method: 'POST',
      body: { name: 'Ana' },
    });
  });

  it('removeRoomPlayer deletes the player', async () => {
    await removeRoomPlayer('r1', 'p1');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/players/p1', { method: 'DELETE' });
  });

  it('toggleRoomPriority patches the player', async () => {
    await toggleRoomPriority('r1', 'p1');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/players/p1', { method: 'PATCH' });
  });

  it('reorderRoomPlayers posts the indexes', async () => {
    await reorderRoomPlayers('r1', 1, 0);
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/players/reorder', {
      method: 'POST',
      body: { fromIndex: 1, toIndex: 0 },
    });
  });

  it('clearRoomPlayers deletes all players', async () => {
    await clearRoomPlayers('r1');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/players', { method: 'DELETE' });
  });

  it('startGame posts to start and returns the new game id', async () => {
    requestMock.mockResolvedValue({ id: 'g9' });
    await expect(startGame('r1')).resolves.toBe('g9');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/start', { method: 'POST' });
  });
});
