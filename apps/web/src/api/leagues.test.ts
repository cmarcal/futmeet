import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as client from './client';
import { createLeague, fetchLeagues } from './leagues';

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
});
