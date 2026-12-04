import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as client from './client';
import {
  createRoom,
  getRoom,
  addRoomPlayer,
  removeRoomPlayer,
  toggleRoomPriority,
  setRoomPlayerRole,
  reorderRoomPlayers,
  startGame,
  updateRoomDetails,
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

  it('updateRoomDetails puts the whole details body', async () => {
    const details = {
      date: '2026-12-05',
      time: null,
      placeName: 'Quadra',
      mapUrl: null,
      costPerPlayerCents: null,
      maxPlayers: null,
    };
    requestMock.mockResolvedValue(details);
    await expect(updateRoomDetails('r1', details)).resolves.toEqual(details);
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/details', {
      method: 'PUT',
      body: details,
    });
  });

  it('addRoomPlayer posts the name', async () => {
    await addRoomPlayer('r1', 'Ana');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/players', {
      method: 'POST',
      body: { name: 'Ana' },
    });
  });

  it('addRoomPlayer sends the role when given', async () => {
    await addRoomPlayer('r1', 'Ana', 'defender');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/players', {
      method: 'POST',
      body: { name: 'Ana', role: 'defender' },
    });
  });

  it('setRoomPlayerRole puts the role, and null to clear it', async () => {
    await setRoomPlayerRole('r1', 'p1', 'attacker');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/players/p1/role', {
      method: 'PUT',
      body: { role: 'attacker' },
    });
    await setRoomPlayerRole('r1', 'p1', null);
    expect(requestMock).toHaveBeenLastCalledWith('/rooms/r1/players/p1/role', {
      method: 'PUT',
      body: { role: null },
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

  it('startGame posts to start and returns the new game id', async () => {
    requestMock.mockResolvedValue({ id: 'g9' });
    await expect(startGame('r1')).resolves.toBe('g9');
    expect(requestMock).toHaveBeenCalledWith('/rooms/r1/start', { method: 'POST' });
  });
});
