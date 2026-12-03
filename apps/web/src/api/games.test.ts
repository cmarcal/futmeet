import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as client from './client';
import {
  createGame,
  getGame,
  addGamePlayer,
  removeGamePlayer,
  toggleGamePriority,
  setGamePlayerRole,
  reorderGamePlayers,
  setTeamCount,
  sortTeams,
} from './games';

describe('games api', () => {
  const requestMock = vi.spyOn(client, 'request');

  beforeEach(() => {
    requestMock.mockReset();
    requestMock.mockResolvedValue(undefined);
  });

  it('createGame posts and returns the game id', async () => {
    requestMock.mockResolvedValue({ gameId: 'g1' });
    await expect(createGame()).resolves.toBe('g1');
    expect(requestMock).toHaveBeenCalledWith('/games', { method: 'POST' });
  });

  it('getGame fetches the game', async () => {
    await getGame('g1');
    expect(requestMock).toHaveBeenCalledWith('/games/g1');
  });

  it('addGamePlayer posts the name', async () => {
    await addGamePlayer('g1', 'Ana');
    expect(requestMock).toHaveBeenCalledWith('/games/g1/players', {
      method: 'POST',
      body: { name: 'Ana' },
    });
  });

  it('removeGamePlayer deletes the player', async () => {
    await removeGamePlayer('g1', 'p1');
    expect(requestMock).toHaveBeenCalledWith('/games/g1/players/p1', { method: 'DELETE' });
  });

  it('addGamePlayer sends the role when given', async () => {
    await addGamePlayer('g1', 'Ana', 'midfielder');
    expect(requestMock).toHaveBeenCalledWith('/games/g1/players', {
      method: 'POST',
      body: { name: 'Ana', role: 'midfielder' },
    });
  });

  it('setGamePlayerRole puts the role, and null to clear it', async () => {
    await setGamePlayerRole('g1', 'p1', 'defender');
    expect(requestMock).toHaveBeenCalledWith('/games/g1/players/p1/role', {
      method: 'PUT',
      body: { role: 'defender' },
    });
    await setGamePlayerRole('g1', 'p1', null);
    expect(requestMock).toHaveBeenLastCalledWith('/games/g1/players/p1/role', {
      method: 'PUT',
      body: { role: null },
    });
  });

  it('toggleGamePriority patches the player', async () => {
    await toggleGamePriority('g1', 'p1');
    expect(requestMock).toHaveBeenCalledWith('/games/g1/players/p1', { method: 'PATCH' });
  });

  it('reorderGamePlayers posts the indexes', async () => {
    await reorderGamePlayers('g1', 0, 2);
    expect(requestMock).toHaveBeenCalledWith('/games/g1/players/reorder', {
      method: 'POST',
      body: { fromIndex: 0, toIndex: 2 },
    });
  });

  it('setTeamCount patches the game', async () => {
    await setTeamCount('g1', 3);
    expect(requestMock).toHaveBeenCalledWith('/games/g1', {
      method: 'PATCH',
      body: { teamCount: 3 },
    });
  });

  it('sortTeams posts to sort', async () => {
    await sortTeams('g1');
    expect(requestMock).toHaveBeenCalledWith('/games/g1/sort', { method: 'POST' });
  });

  it('sortTeams sends the players per team as a query', async () => {
    await sortTeams('g1', 6);
    expect(requestMock).toHaveBeenCalledWith('/games/g1/sort?playersPerTeam=6', { method: 'POST' });
  });
});
