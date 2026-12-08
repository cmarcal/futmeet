import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../../test/queryWrapper';
import * as leaguesApi from '../../api/leagues';
import { ApiError } from '../../api/client';
import {
  leagueKey,
  leagueRoundsKey,
  leaguesKey,
  useAddLeaguePlayer,
  useCreateLeague,
  useCreateRound,
  useLeague,
  useLeagueRounds,
  useLeagues,
  useRemoveLeaguePlayer,
  useUpdateLeague,
  useUpdateLeaguePlayer,
} from './leagueHooks';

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

const league = {
  id: 'l1',
  name: 'Quinta',
  createdAt: '2026-12-01T10:00:00Z',
  players: [],
  details: {
    placeName: null,
    mapUrl: null,
    playTime: null,
    costPerPlayerCents: null,
    maxPlayers: null,
  },
};
const round = { id: 'r1', number: 1, roomId: 'room', createdAt: '2026-12-08T20:00:00Z' };

describe('useLeague', () => {
  it('loads one league under leagueKey', async () => {
    vi.mocked(leaguesApi.fetchLeague).mockResolvedValue(league);
    const client = createTestQueryClient();
    const { result } = renderHook(() => useLeague('l1'), { wrapper: createQueryWrapper(client) });
    await waitFor(() => expect(result.current.data).toEqual(league));
    expect(client.getQueryData(leagueKey('l1'))).toEqual(league);
  });

  it('does not call the API while disabled', () => {
    vi.mocked(leaguesApi.fetchLeague).mockReset();
    renderHook(() => useLeague('l1', false), { wrapper: createQueryWrapper() });
    expect(leaguesApi.fetchLeague).not.toHaveBeenCalled();
  });

  it('does not retry a 404', async () => {
    vi.mocked(leaguesApi.fetchLeague).mockReset();
    vi.mocked(leaguesApi.fetchLeague).mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'x'));
    const { result } = renderHook(() => useLeague('l1'), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(leaguesApi.fetchLeague).toHaveBeenCalledTimes(1);
  });
});

describe('league writes', () => {
  const renamed = { ...league, name: 'Sábado' };

  it.each([
    ['useUpdateLeague', 'updateLeague', () => useUpdateLeague('l1'), { name: 'Sábado' }, ['l1']],
    [
      'useAddLeaguePlayer',
      'addLeaguePlayer',
      () => useAddLeaguePlayer('l1'),
      { name: 'Ana' },
      ['l1'],
    ],
    [
      'useUpdateLeaguePlayer',
      'updateLeaguePlayer',
      () => useUpdateLeaguePlayer('l1'),
      { playerId: 'p1', role: null },
      ['l1', 'p1'],
    ],
  ] as const)('%s stores the returned league', async (_name, apiName, useHook, vars, ids) => {
    const hook = useHook as () => { mutate: (vars: never) => void };
    const apiFn = vi.mocked(leaguesApi[apiName]) as unknown as ReturnType<typeof vi.fn>;
    apiFn.mockReset();
    apiFn.mockResolvedValue(renamed);
    const client = createTestQueryClient();
    const { result } = renderHook(hook, { wrapper: createQueryWrapper(client) });
    result.current.mutate(vars as never);
    await waitFor(() => expect(client.getQueryData(leagueKey('l1'))).toEqual(renamed));
    expect(apiFn.mock.calls[0]?.slice(0, ids.length)).toEqual(ids);
  });

  it('keeps the player id out of the PATCH body', async () => {
    vi.mocked(leaguesApi.updateLeaguePlayer).mockResolvedValue(renamed);
    const { result } = renderHook(() => useUpdateLeaguePlayer('l1'), {
      wrapper: createQueryWrapper(),
    });
    result.current.mutate({ playerId: 'p1', kind: 'rotating' });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(leaguesApi.updateLeaguePlayer).toHaveBeenLastCalledWith('l1', 'p1', {
      kind: 'rotating',
    });
  });

  it('refreshes the list after a write', async () => {
    fetchLeagues.mockReset();
    fetchLeagues.mockResolvedValueOnce([]).mockResolvedValueOnce([quinta]);
    vi.mocked(leaguesApi.addLeaguePlayer).mockResolvedValue(league);
    const wrapper = createQueryWrapper();
    const list = renderHook(() => useLeagues(true), { wrapper });
    await waitFor(() => expect(list.result.current.data).toEqual([]));
    const add = renderHook(() => useAddLeaguePlayer('l1'), { wrapper });
    add.result.current.mutate({ name: 'Ana' });
    await waitFor(() => expect(list.result.current.data).toEqual([quinta]));
  });

  it('surfaces the ApiError of a duplicate name', async () => {
    vi.mocked(leaguesApi.addLeaguePlayer).mockRejectedValue(
      new ApiError(409, 'LEAGUE_PLAYER_NAME_TAKEN', 'dup')
    );
    const { result } = renderHook(() => useAddLeaguePlayer('l1'), {
      wrapper: createQueryWrapper(),
    });
    result.current.mutate({ name: 'Ana' });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ code: 'LEAGUE_PLAYER_NAME_TAKEN' });
  });

  it('useRemoveLeaguePlayer deletes and refetches the league', async () => {
    vi.mocked(leaguesApi.fetchLeague).mockReset();
    vi.mocked(leaguesApi.fetchLeague).mockResolvedValueOnce(league).mockResolvedValueOnce(renamed);
    vi.mocked(leaguesApi.removeLeaguePlayer).mockResolvedValue(undefined);
    const wrapper = createQueryWrapper();
    const read = renderHook(() => useLeague('l1'), { wrapper });
    await waitFor(() => expect(read.result.current.data).toEqual(league));
    const remove = renderHook(() => useRemoveLeaguePlayer('l1'), { wrapper });
    remove.result.current.mutate('p1');
    await waitFor(() => expect(read.result.current.data).toEqual(renamed));
    expect(leaguesApi.removeLeaguePlayer).toHaveBeenCalledWith('l1', 'p1');
  });
});

describe('rounds', () => {
  it('useLeagueRounds loads under leagueRoundsKey', async () => {
    vi.mocked(leaguesApi.fetchLeagueRounds).mockResolvedValue([round]);
    const client = createTestQueryClient();
    const { result } = renderHook(() => useLeagueRounds('l1'), {
      wrapper: createQueryWrapper(client),
    });
    await waitFor(() => expect(result.current.data).toEqual([round]));
    expect(client.getQueryData(leagueRoundsKey('l1'))).toEqual([round]);
  });

  it('useCreateRound returns the round and refetches the rounds', async () => {
    vi.mocked(leaguesApi.fetchLeagueRounds).mockReset();
    vi.mocked(leaguesApi.fetchLeagueRounds)
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([round]);
    vi.mocked(leaguesApi.createRound).mockResolvedValue(round);
    const wrapper = createQueryWrapper();
    const list = renderHook(() => useLeagueRounds('l1'), { wrapper });
    await waitFor(() => expect(list.result.current.data).toEqual([]));
    const create = renderHook(() => useCreateRound('l1'), { wrapper });
    create.result.current.mutate({ rotatingPlayerIds: ['p2'] });
    await waitFor(() => expect(list.result.current.data).toEqual([round]));
    expect(leaguesApi.createRound).toHaveBeenCalledWith('l1', { rotatingPlayerIds: ['p2'] });
  });

  it('useCreateRound surfaces LEAGUE_EMPTY_ROUND', async () => {
    vi.mocked(leaguesApi.createRound).mockRejectedValue(
      new ApiError(400, 'LEAGUE_EMPTY_ROUND', 'empty')
    );
    const { result } = renderHook(() => useCreateRound('l1'), { wrapper: createQueryWrapper() });
    result.current.mutate({});
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ code: 'LEAGUE_EMPTY_ROUND' });
  });
});
