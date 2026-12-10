import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as client from './client';
import {
  addLeaguePlayer,
  createLeague,
  createRound,
  deleteLeague,
  disableLeagueShare,
  enableLeagueShare,
  fetchLeague,
  fetchLeagueHistory,
  fetchLeagueOfRoom,
  fetchLeagueRounds,
  fetchLeagueShare,
  fetchLeagues,
  fetchSharedLeague,
  removeLeaguePlayer,
  saveRoundScores,
  updateLeague,
  updateLeaguePlayer,
} from './leagues';

describe('leagues api', () => {
  const requestMock = vi.spyOn(client, 'request');

  beforeEach(() => {
    requestMock.mockReset();
  });

  it('fetchLeagues returns the list from GET /leagues', async () => {
    const leagues = [
      { id: 'l1', name: 'Quinta', createdAt: '2026-12-01T10:00:00Z', playerCount: 3 },
    ];
    requestMock.mockResolvedValue({ leagues });
    await expect(fetchLeagues()).resolves.toEqual(leagues);
    expect(requestMock).toHaveBeenCalledWith('/leagues');
  });

  it('fetchLeagueOfRoom reads GET /leagues/by-room/:roomId', async () => {
    requestMock.mockResolvedValue({ leagueId: 'l1' });
    await expect(fetchLeagueOfRoom('room1')).resolves.toEqual({ leagueId: 'l1' });
    expect(requestMock).toHaveBeenCalledWith('/leagues/by-room/room1');
  });

  it('fetchLeagueOfRoom answers null on a 404 and rethrows other errors', async () => {
    requestMock.mockRejectedValueOnce(new client.ApiError(404, 'LEAGUE_NOT_FOUND', 'x'));
    await expect(fetchLeagueOfRoom('room1')).resolves.toBeNull();
    requestMock.mockRejectedValueOnce(new client.ApiError(500, 'INTERNAL', 'x'));
    await expect(fetchLeagueOfRoom('room1')).rejects.toMatchObject({ status: 500 });
  });

  it('createLeague posts the body and returns the league', async () => {
    const league = { id: 'l1', name: 'Quinta', createdAt: '2026-12-01T10:00:00Z', players: [] };
    requestMock.mockResolvedValue({ league });
    await expect(createLeague({ name: 'Quinta', players: ['Ana'] })).resolves.toEqual(league);
    expect(requestMock).toHaveBeenCalledWith('/leagues', {
      method: 'POST',
      body: { name: 'Quinta', players: ['Ana'] },
    });
  });

  it('maps a failed request to the ApiError it throws', async () => {
    requestMock.mockRejectedValue(new client.ApiError(409, 'LEAGUE_PLAYER_NAME_TAKEN', 'dup'));
    await expect(createLeague({ name: 'Quinta' })).rejects.toMatchObject({
      status: 409,
      code: 'LEAGUE_PLAYER_NAME_TAKEN',
    });
  });

  it('fetchLeague unwraps the league from GET /leagues/:id', async () => {
    const league = { id: 'l1', name: 'Quinta' };
    requestMock.mockResolvedValue({ league });
    await expect(fetchLeague('l1')).resolves.toEqual(league);
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1');
  });

  it('updateLeague patches the details and returns the league', async () => {
    const league = { id: 'l1' };
    requestMock.mockResolvedValue({ league });
    await expect(updateLeague('l1', { details: { placeName: null } })).resolves.toEqual(league);
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1', {
      method: 'PATCH',
      body: { details: { placeName: null } },
    });
  });

  it('addLeaguePlayer posts the player', async () => {
    const league = { id: 'l1' };
    requestMock.mockResolvedValue({ league });
    await expect(addLeaguePlayer('l1', { name: 'Ana', kind: 'rotating' })).resolves.toEqual(league);
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/players', {
      method: 'POST',
      body: { name: 'Ana', kind: 'rotating' },
    });
  });

  it('updateLeaguePlayer patches one player', async () => {
    const league = { id: 'l1' };
    requestMock.mockResolvedValue({ league });
    await expect(updateLeaguePlayer('l1', 'p1', { role: null })).resolves.toEqual(league);
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/players/p1', {
      method: 'PATCH',
      body: { role: null },
    });
  });

  it('removeLeaguePlayer sends DELETE and returns nothing', async () => {
    requestMock.mockResolvedValue(undefined);
    await expect(removeLeaguePlayer('l1', 'p1')).resolves.toBeUndefined();
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/players/p1', { method: 'DELETE' });
  });

  it('deleteLeague sends DELETE and returns nothing', async () => {
    requestMock.mockResolvedValue(undefined);
    await expect(deleteLeague('l1')).resolves.toBeUndefined();
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1', { method: 'DELETE' });
  });

  it('createRound posts the chosen rotating players and returns the round', async () => {
    const round = { id: 'r1', number: 1, roomId: 'room', createdAt: '2026-12-08T20:00:00Z' };
    requestMock.mockResolvedValue({ round });
    await expect(createRound('l1', { rotatingPlayerIds: ['p2'] })).resolves.toEqual(round);
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/rounds', {
      method: 'POST',
      body: { rotatingPlayerIds: ['p2'] },
    });
  });

  it('fetchLeagueRounds returns the rounds list', async () => {
    const rounds = [{ id: 'r1', number: 1, roomId: 'room', createdAt: '2026-12-08T20:00:00Z' }];
    requestMock.mockResolvedValue({ rounds });
    await expect(fetchLeagueRounds('l1')).resolves.toEqual(rounds);
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/rounds');
  });
});

describe('league scores api', () => {
  const requestMock = vi.spyOn(client, 'request');

  beforeEach(() => {
    requestMock.mockReset();
  });

  it('fetchLeagueHistory returns the body of GET /leagues/:id/history', async () => {
    const history = { rounds: [], averages: [] };
    requestMock.mockResolvedValue(history);
    await expect(fetchLeagueHistory('l1')).resolves.toEqual(history);
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/history');
  });

  it('saveRoundScores puts the changes and returns the round', async () => {
    const round = {
      id: 'r1',
      number: 1,
      roomId: 'room',
      createdAt: '2026-12-08T20:00:00Z',
      playerIds: ['p1', 'p2'],
      scores: [{ playerId: 'p1', valueTenths: 75, goals: null, assists: null }],
      bestOfWeek: { playerIds: ['p1'], valueTenths: 75, goals: null, assists: null },
    };
    requestMock.mockResolvedValue({ round });
    const scores = [
      { playerId: 'p1', valueTenths: 75, goals: null, assists: null },
      { playerId: 'p2', valueTenths: null, goals: null, assists: null },
    ];
    await expect(saveRoundScores('l1', 'r1', scores)).resolves.toEqual(round);
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/rounds/r1/scores', {
      method: 'PUT',
      body: { scores },
    });
  });

  it('fetchLeagueShare reads GET /leagues/:id/share', async () => {
    requestMock.mockResolvedValue({ token: null });
    await expect(fetchLeagueShare('l1')).resolves.toEqual({ token: null });
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/share');
  });

  it('enableLeagueShare posts to /leagues/:id/share', async () => {
    requestMock.mockResolvedValue({ token: 'tok' });
    await expect(enableLeagueShare('l1')).resolves.toEqual({ token: 'tok' });
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/share', { method: 'POST' });
  });

  it('disableLeagueShare deletes /leagues/:id/share', async () => {
    requestMock.mockResolvedValue(undefined);
    await expect(disableLeagueShare('l1')).resolves.toBeUndefined();
    expect(requestMock).toHaveBeenCalledWith('/leagues/l1/share', { method: 'DELETE' });
  });

  it('fetchSharedLeague reads the public route with the token escaped', async () => {
    const stats = {
      league: { name: 'Racha' },
      roundsHeld: 0,
      averages: [],
      stats: [],
      bestOfWeek: null,
    };
    requestMock.mockResolvedValue(stats);
    await expect(fetchSharedLeague('a/b c')).resolves.toEqual(stats);
    expect(requestMock).toHaveBeenCalledWith('/shared/leagues/a%2Fb%20c');
  });
});
