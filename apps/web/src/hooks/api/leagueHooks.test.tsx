import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../../test/queryWrapper';
import * as leaguesApi from '../../api/leagues';
import { ApiError } from '../../api/client';
import {
  leagueKey,
  leagueOfRoomKey,
  useLeagueOfRoom,
  leagueHistoryKey,
  leagueRoundsKey,
  leagueShareKey,
  leaguesKey,
  sharedLeagueKey,
  useAddLeaguePlayer,
  useCreateLeague,
  useCreateRound,
  useDeleteLeague,
  useDisableLeagueShare,
  useEnableLeagueShare,
  useLeague,
  useLeagueHistory,
  useLeagueRounds,
  useLeagueShare,
  useLeagues,
  useSharedLeague,
  useRemoveLeaguePlayer,
  useSaveRoundScores,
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

describe('league scores hooks', () => {
  const scored = {
    ...round,
    playerIds: ['p1'],
    scores: [{ playerId: 'p1', valueTenths: 90, goals: null, assists: null }],
    bestOfWeek: { playerIds: ['p1'], valueTenths: 90, goals: null, assists: null },
  };
  const history = {
    rounds: [{ ...round, playerIds: ['p1'], scores: [], bestOfWeek: null }],
    averages: [],
    stats: [],
  };

  it('useLeagueHistory loads under leagueHistoryKey and stays idle while disabled', async () => {
    vi.mocked(leaguesApi.fetchLeagueHistory).mockReset();
    vi.mocked(leaguesApi.fetchLeagueHistory).mockResolvedValue(history);
    const client = createTestQueryClient();
    const { result } = renderHook(() => useLeagueHistory('l1'), {
      wrapper: createQueryWrapper(client),
    });
    await waitFor(() => expect(result.current.data).toEqual(history));
    expect(client.getQueryData(leagueHistoryKey('l1'))).toEqual(history);

    vi.mocked(leaguesApi.fetchLeagueHistory).mockClear();
    renderHook(() => useLeagueHistory('l2', false), { wrapper: createQueryWrapper() });
    expect(leaguesApi.fetchLeagueHistory).not.toHaveBeenCalled();
  });

  it('useSaveRoundScores stores the returned round and refetches the history', async () => {
    vi.mocked(leaguesApi.fetchLeagueHistory).mockReset();
    vi.mocked(leaguesApi.saveRoundScores).mockResolvedValue(scored);
    const refreshed = {
      rounds: [scored],
      averages: [{ playerId: 'p1', averageTenths: 90, rounds: 1 }],
      stats: [],
    };
    vi.mocked(leaguesApi.fetchLeagueHistory).mockResolvedValue(refreshed);
    const client = createTestQueryClient();
    client.setQueryData(leagueHistoryKey('l1'), history);
    const { result } = renderHook(() => useSaveRoundScores('l1'), {
      wrapper: createQueryWrapper(client),
    });
    const scores = [{ playerId: 'p1', valueTenths: 90, goals: null, assists: null }];
    result.current.mutate({ roundId: 'r1', scores });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(leaguesApi.saveRoundScores).toHaveBeenCalledWith('l1', 'r1', scores);
    expect((client.getQueryData(leagueHistoryKey('l1')) as typeof history).rounds[0]).toEqual(
      scored
    );
  });

  it('useSaveRoundScores leaves a missing history alone and exposes the error', async () => {
    vi.mocked(leaguesApi.saveRoundScores).mockReset();
    vi.mocked(leaguesApi.saveRoundScores).mockResolvedValueOnce(scored);
    const client = createTestQueryClient();
    const { result } = renderHook(() => useSaveRoundScores('l1'), {
      wrapper: createQueryWrapper(client),
    });
    result.current.mutate({ roundId: 'r1', scores: [] });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(leagueHistoryKey('l1'))).toBeUndefined();

    vi.mocked(leaguesApi.saveRoundScores).mockRejectedValueOnce(
      new ApiError(400, 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE', 'x')
    );
    result.current.mutate({ roundId: 'r1', scores: [] });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ code: 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE' });
  });
});

describe('useLeagueOfRoom', () => {
  const fetchLeagueOfRoom = vi.mocked(leaguesApi.fetchLeagueOfRoom);

  beforeEach(() => fetchLeagueOfRoom.mockReset());

  it('loads the league of the room under its key', async () => {
    fetchLeagueOfRoom.mockResolvedValue({ leagueId: 'l1' });
    const client = createTestQueryClient();
    const { result } = renderHook(() => useLeagueOfRoom('room1', true), {
      wrapper: createQueryWrapper(client),
    });
    await waitFor(() => expect(result.current.data).toEqual({ leagueId: 'l1' }));
    expect(fetchLeagueOfRoom).toHaveBeenCalledWith('room1');
    expect(client.getQueryData(leagueOfRoomKey('room1'))).toEqual({ leagueId: 'l1' });
  });

  it('gives null when the room has no league', async () => {
    fetchLeagueOfRoom.mockResolvedValue(null);
    const { result } = renderHook(() => useLeagueOfRoom('room1', true), {
      wrapper: createQueryWrapper(),
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('does not call the API while disabled or without a room', () => {
    renderHook(() => useLeagueOfRoom('room1', false), { wrapper: createQueryWrapper() });
    renderHook(() => useLeagueOfRoom(null, true), { wrapper: createQueryWrapper() });
    expect(fetchLeagueOfRoom).not.toHaveBeenCalled();
  });
});

describe('useDeleteLeague', () => {
  const deleteLeague = vi.mocked(leaguesApi.deleteLeague);

  const setup = () => {
    const client = createTestQueryClient();
    client.setQueryData(leaguesKey, [quinta]);
    client.setQueryData(leagueKey('l1'), { id: 'l1' });
    client.setQueryData(leagueRoundsKey('l1'), []);
    client.setQueryData(leagueKey('l2'), { id: 'l2' });
    const hook = renderHook(() => useDeleteLeague('l1'), { wrapper: createQueryWrapper(client) });
    return { client, ...hook };
  };

  beforeEach(() => {
    deleteLeague.mockReset();
  });

  it('deletes, drops the league queries and invalidates the list', async () => {
    deleteLeague.mockResolvedValue(undefined);
    const { client, result } = setup();
    result.current.mutate();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(deleteLeague).toHaveBeenCalledWith('l1');
    expect(client.getQueryData(leagueKey('l1'))).toBeUndefined();
    expect(client.getQueryData(leagueRoundsKey('l1'))).toBeUndefined();
    expect(client.getQueryData(leagueKey('l2'))).toBeDefined();
    expect(client.getQueryState(leaguesKey)?.isInvalidated).toBe(true);
  });

  it('treats a 404 as already deleted', async () => {
    deleteLeague.mockRejectedValue(new ApiError(404, 'LEAGUE_NOT_FOUND', 'gone'));
    const { client, result } = setup();
    result.current.mutate();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(leagueKey('l1'))).toBeUndefined();
    expect(client.getQueryState(leaguesKey)?.isInvalidated).toBe(true);
  });

  it('keeps the cache and exposes any other error', async () => {
    deleteLeague.mockRejectedValue(new ApiError(500, 'X', 'down'));
    const { client, result } = setup();
    result.current.mutate();
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(client.getQueryData(leagueKey('l1'))).toBeDefined();
    expect(client.getQueryState(leaguesKey)?.isInvalidated).toBe(false);
  });
});

describe('league share hooks', () => {
  it('useLeagueShare loads the link state under leagueShareKey and stays idle while disabled', async () => {
    vi.mocked(leaguesApi.fetchLeagueShare).mockReset();
    vi.mocked(leaguesApi.fetchLeagueShare).mockResolvedValue({ token: 'tok' });
    const client = createTestQueryClient();
    const { result } = renderHook(() => useLeagueShare('l1'), {
      wrapper: createQueryWrapper(client),
    });
    await waitFor(() => expect(result.current.data).toEqual({ token: 'tok' }));
    expect(client.getQueryData(leagueShareKey('l1'))).toEqual({ token: 'tok' });

    vi.mocked(leaguesApi.fetchLeagueShare).mockClear();
    renderHook(() => useLeagueShare('l2', false), { wrapper: createQueryWrapper() });
    expect(leaguesApi.fetchLeagueShare).not.toHaveBeenCalled();
  });

  it('useEnableLeagueShare stores the returned token without a refetch', async () => {
    vi.mocked(leaguesApi.fetchLeagueShare).mockReset();
    vi.mocked(leaguesApi.enableLeagueShare).mockResolvedValue({ token: 'fresh' });
    const client = createTestQueryClient();
    client.setQueryData(leagueShareKey('l1'), { token: null });
    const { result } = renderHook(() => useEnableLeagueShare('l1'), {
      wrapper: createQueryWrapper(client),
    });
    result.current.mutate();
    await waitFor(() =>
      expect(client.getQueryData(leagueShareKey('l1'))).toEqual({ token: 'fresh' })
    );
    expect(leaguesApi.enableLeagueShare).toHaveBeenCalledWith('l1');
    expect(leaguesApi.fetchLeagueShare).not.toHaveBeenCalled();
  });

  it('useDisableLeagueShare clears the token in the cache', async () => {
    vi.mocked(leaguesApi.disableLeagueShare).mockResolvedValue(undefined);
    const client = createTestQueryClient();
    client.setQueryData(leagueShareKey('l1'), { token: 'tok' });
    const { result } = renderHook(() => useDisableLeagueShare('l1'), {
      wrapper: createQueryWrapper(client),
    });
    result.current.mutate();
    await waitFor(() => expect(client.getQueryData(leagueShareKey('l1'))).toEqual({ token: null }));
    expect(leaguesApi.disableLeagueShare).toHaveBeenCalledWith('l1');
  });

  it('useSharedLeague loads the public stats under sharedLeagueKey, without retrying a 404', async () => {
    const stats = {
      league: { name: 'Racha' },
      roundsHeld: 0,
      averages: [],
      stats: [],
      bestOfWeek: null,
    };
    vi.mocked(leaguesApi.fetchSharedLeague).mockReset();
    vi.mocked(leaguesApi.fetchSharedLeague).mockResolvedValueOnce(stats);
    const client = createTestQueryClient();
    const { result } = renderHook(() => useSharedLeague('tok'), {
      wrapper: createQueryWrapper(client),
    });
    await waitFor(() => expect(result.current.data).toEqual(stats));
    expect(client.getQueryData(sharedLeagueKey('tok'))).toEqual(stats);

    vi.mocked(leaguesApi.fetchSharedLeague).mockReset();
    vi.mocked(leaguesApi.fetchSharedLeague).mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'x'));
    const missing = renderHook(() => useSharedLeague('gone'), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(missing.result.current.isError).toBe(true));
    expect(leaguesApi.fetchSharedLeague).toHaveBeenCalledTimes(1);
  });
});
