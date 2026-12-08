import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../../test/queryWrapper';
import * as leaguesApi from '../../api/leagues';
import { ApiError } from '../../api/client';
import { leaguesKey, useCreateLeague, useLeagues } from './leagueHooks';

vi.mock('../../api/leagues');

const fetchLeagues = vi.mocked(leaguesApi.fetchLeagues);
const createLeague = vi.mocked(leaguesApi.createLeague);

const quinta = {
  id: 'l1',
  name: 'Quinta',
  createdAt: '2026-12-01T10:00:00Z',
  playerCount: 2,
  placeName: null,
};

beforeEach(() => {
  fetchLeagues.mockReset();
  createLeague.mockReset();
});

describe('useLeagues', () => {
  it('loads the list under leaguesKey', async () => {
    fetchLeagues.mockResolvedValue([quinta]);
    const client = createTestQueryClient();
    const { result } = renderHook(() => useLeagues(true), { wrapper: createQueryWrapper(client) });
    await waitFor(() => expect(result.current.data).toEqual([quinta]));
    expect(client.getQueryData(leaguesKey)).toEqual([quinta]);
  });

  it('does not call the API while disabled', () => {
    renderHook(() => useLeagues(false), { wrapper: createQueryWrapper() });
    expect(fetchLeagues).not.toHaveBeenCalled();
  });

  it('does not retry a failed request', async () => {
    fetchLeagues.mockRejectedValue(new ApiError(500, 'X', 'down'));
    const { result } = renderHook(() => useLeagues(true), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(fetchLeagues).toHaveBeenCalledTimes(1);
  });
});

describe('useCreateLeague', () => {
  it('creates the league and refetches the list', async () => {
    fetchLeagues.mockResolvedValueOnce([]).mockResolvedValueOnce([quinta]);
    createLeague.mockResolvedValue({
      id: 'l1',
      name: 'Quinta',
      createdAt: quinta.createdAt,
      players: [],
      details: {
        placeName: null,
        mapUrl: null,
        playTime: null,
        costPerPlayerCents: null,
        maxPlayers: null,
      },
    });
    const wrapper = createQueryWrapper();
    const list = renderHook(() => useLeagues(true), { wrapper });
    await waitFor(() => expect(list.result.current.data).toEqual([]));

    const mutation = renderHook(() => useCreateLeague(), { wrapper });
    mutation.result.current.mutate({ name: 'Quinta' });
    await waitFor(() => expect(list.result.current.data).toEqual([quinta]));
    expect(createLeague.mock.calls[0]?.[0]).toEqual({ name: 'Quinta' });
  });

  it('surfaces the ApiError and leaves the list alone', async () => {
    createLeague.mockRejectedValue(new ApiError(409, 'LEAGUE_PLAYER_NAME_TAKEN', 'dup'));
    const { result } = renderHook(() => useCreateLeague(), { wrapper: createQueryWrapper() });
    result.current.mutate({ name: 'Quinta' });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ code: 'LEAGUE_PLAYER_NAME_TAKEN' });
  });
});
