import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { POLL_INTERVAL_MS } from '../../lib/queryClient';
import { createQueryWrapper, createTestQueryClient } from '../../test/queryWrapper';
import * as gamesApi from '../../api/games';
import {
  gameKey,
  useGameQuery,
  useCreateGame,
  useAddGamePlayer,
  useRemoveGamePlayer,
  useToggleGamePriority,
  useSetGameRole,
  useSetTeamCount,
  useSortTeams,
  useReorderGamePlayers,
} from './gameHooks';
import type { Game, Player } from '../../types';

vi.mock('../../api/games');

const makePlayer = (id: string): Player => ({
  id,
  name: id,
  timestamp: new Date(0),
  priority: false,
});
const makeGame = (ids: string[]): Game => ({
  id: 'g1',
  roomId: null,
  players: ids.map(makePlayer),
  teamCount: 2,
  gameStatus: 'setup',
  teams: [],
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  details: NO_DETAILS,
});

const NO_DETAILS = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

describe('game hooks', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('useGameQuery', () => {
    it('fetches the game under the game key and keeps server order', async () => {
      const game = makeGame(['c', 'a', 'b']);
      vi.mocked(gamesApi.getGame).mockResolvedValue(game);
      const client = createTestQueryClient();
      const { result } = renderHook(() => useGameQuery('g1'), {
        wrapper: createQueryWrapper(client),
      });
      await waitFor(() => expect(result.current.data).toEqual(game));
      expect(result.current.data?.players.map((p) => p.id)).toEqual(['c', 'a', 'b']);
      expect(client.getQueryData(gameKey('g1'))).toEqual(game);
      expect(gamesApi.getGame).toHaveBeenCalledWith('g1');
    });

    describe('polling', () => {
      const setVisibility = (state: 'visible' | 'hidden') => {
        Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
      };
      const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
      const mount = async (game: Game) => {
        vi.mocked(gamesApi.getGame).mockResolvedValue(game);
        const view = renderHook(() => useGameQuery('g1'), { wrapper: createQueryWrapper() });
        await tick(0);
        return view;
      };

      beforeEach(() => {
        vi.useFakeTimers();
        setVisibility('visible');
      });
      afterEach(() => {
        vi.useRealTimers();
        setVisibility('visible');
      });

      it('refetches every poll interval while the tab is visible', async () => {
        await mount(makeGame([]));
        expect(gamesApi.getGame).toHaveBeenCalledTimes(1);
        await tick(POLL_INTERVAL_MS);
        expect(gamesApi.getGame).toHaveBeenCalledTimes(2);
      });

      it('does not poll while the tab is hidden', async () => {
        await mount(makeGame([]));
        setVisibility('hidden');
        await tick(POLL_INTERVAL_MS * 5);
        expect(gamesApi.getGame).toHaveBeenCalledTimes(1);
      });

      it('refetches when the tab becomes visible again', async () => {
        await mount(makeGame([]));
        setVisibility('hidden');
        await tick(POLL_INTERVAL_MS * 2);
        setVisibility('visible');
        await act(async () => {
          document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
          await vi.advanceTimersByTimeAsync(0);
        });
        expect(gamesApi.getGame).toHaveBeenCalledTimes(2);
      });

      it('stops polling once the game is complete', async () => {
        await mount({ ...makeGame([]), gameStatus: 'complete' });
        await tick(POLL_INTERVAL_MS * 5);
        expect(gamesApi.getGame).toHaveBeenCalledTimes(1);
      });
    });

    it('surfaces errors', async () => {
      vi.mocked(gamesApi.getGame).mockRejectedValue(new Error('boom'));
      const { result } = renderHook(() => useGameQuery('g1'), { wrapper: createQueryWrapper() });
      await waitFor(() => expect(result.current.isError).toBe(true));
      expect(result.current.error?.message).toBe('boom');
    });

    it('shares one request between two consumers', async () => {
      vi.mocked(gamesApi.getGame).mockResolvedValue(makeGame([]));
      const wrapper = createQueryWrapper();
      const { result } = renderHook(() => [useGameQuery('g1'), useGameQuery('g1')], { wrapper });
      await waitFor(() => expect(result.current[0].data).toBeDefined());
      expect(gamesApi.getGame).toHaveBeenCalledTimes(1);
    });
  });

  describe('useCreateGame', () => {
    it('returns the new game id', async () => {
      vi.mocked(gamesApi.createGame).mockResolvedValue('new-id');
      const { result } = renderHook(() => useCreateGame(), { wrapper: createQueryWrapper() });
      await expect(result.current.mutateAsync()).resolves.toBe('new-id');
    });
  });

  const runMutation = async (
    hook: () => { mutateAsync: (variables: never) => Promise<unknown> },
    variable: unknown
  ) => {
    const client = createTestQueryClient();
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const { result } = renderHook(hook, { wrapper: createQueryWrapper(client) });
    await act(async () => {
      await result.current.mutateAsync(variable as never);
    });
    return invalidate;
  };

  it('useAddGamePlayer calls the API and invalidates the game key', async () => {
    vi.mocked(gamesApi.addGamePlayer).mockResolvedValue(makePlayer('p'));
    const invalidate = await runMutation(() => useAddGamePlayer('g1'), {
      name: 'Ana',
      role: 'attacker',
    });
    expect(gamesApi.addGamePlayer).toHaveBeenCalledWith('g1', 'Ana', 'attacker');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: gameKey('g1') });
  });

  it('useRemoveGamePlayer calls the API and invalidates the game key', async () => {
    vi.mocked(gamesApi.removeGamePlayer).mockResolvedValue(undefined);
    const invalidate = await runMutation(() => useRemoveGamePlayer('g1'), 'p1');
    expect(gamesApi.removeGamePlayer).toHaveBeenCalledWith('g1', 'p1');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: gameKey('g1') });
  });

  it('useToggleGamePriority calls the API and invalidates the game key', async () => {
    vi.mocked(gamesApi.toggleGamePriority).mockResolvedValue(makePlayer('p1'));
    const invalidate = await runMutation(() => useToggleGamePriority('g1'), 'p1');
    expect(gamesApi.toggleGamePriority).toHaveBeenCalledWith('g1', 'p1');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: gameKey('g1') });
  });

  it('useSetGameRole calls the API and invalidates the game key', async () => {
    vi.mocked(gamesApi.setGamePlayerRole).mockResolvedValue(makePlayer('p1'));
    const invalidate = await runMutation(() => useSetGameRole('g1'), {
      playerId: 'p1',
      role: 'midfielder',
    });
    expect(gamesApi.setGamePlayerRole).toHaveBeenCalledWith('g1', 'p1', 'midfielder');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: gameKey('g1') });
  });

  it('useSetTeamCount calls the API and invalidates the game key', async () => {
    vi.mocked(gamesApi.setTeamCount).mockResolvedValue(makeGame([]));
    const invalidate = await runMutation(() => useSetTeamCount('g1'), 3);
    expect(gamesApi.setTeamCount).toHaveBeenCalledWith('g1', 3);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: gameKey('g1') });
  });

  describe('useSortTeams', () => {
    it('calls sort and invalidates the game key', async () => {
      vi.mocked(gamesApi.sortTeams).mockResolvedValue(makeGame([]));
      const invalidate = await runMutation(() => useSortTeams('g1'), undefined);
      expect(gamesApi.sortTeams).toHaveBeenCalledWith('g1', undefined);
      expect(invalidate).toHaveBeenCalledWith({ queryKey: gameKey('g1') });
    });

    it('passes the players per team to the API', async () => {
      vi.mocked(gamesApi.sortTeams).mockResolvedValue(makeGame([]));
      await runMutation(() => useSortTeams('g1'), 6);
      expect(gamesApi.sortTeams).toHaveBeenCalledWith('g1', 6);
    });

    it('surfaces errors', async () => {
      vi.mocked(gamesApi.sortTeams).mockRejectedValue(new Error('nope'));
      const { result } = renderHook(() => useSortTeams('g1'), { wrapper: createQueryWrapper() });
      await act(async () => {
        await result.current.mutateAsync().catch(() => undefined);
      });
      await waitFor(() => expect(result.current.error?.message).toBe('nope'));
    });
  });

  describe('useReorderGamePlayers', () => {
    it('updates the cache optimistically', async () => {
      let resolve: (game: Game) => void = () => undefined;
      vi.mocked(gamesApi.reorderGamePlayers).mockReturnValue(
        new Promise<Game>((r) => (resolve = r))
      );
      const client = createTestQueryClient();
      client.setQueryData(gameKey('g1'), makeGame(['a', 'b', 'c']));
      const { result } = renderHook(() => useReorderGamePlayers('g1'), {
        wrapper: createQueryWrapper(client),
      });
      act(() => {
        result.current.mutate({ fromIndex: 0, toIndex: 2 });
      });
      await waitFor(() =>
        expect(client.getQueryData<Game>(gameKey('g1'))?.players.map((p) => p.id)).toEqual([
          'b',
          'c',
          'a',
        ])
      );
      expect(gamesApi.reorderGamePlayers).toHaveBeenCalledWith('g1', 0, 2);
      await act(async () => {
        resolve(makeGame(['b', 'c', 'a']));
      });
    });

    it('rolls back when the request fails', async () => {
      vi.mocked(gamesApi.reorderGamePlayers).mockRejectedValue(new Error('fail'));
      const client = createTestQueryClient();
      client.setQueryData(gameKey('g1'), makeGame(['a', 'b', 'c']));
      const { result } = renderHook(() => useReorderGamePlayers('g1'), {
        wrapper: createQueryWrapper(client),
      });
      await act(async () => {
        await result.current.mutateAsync({ fromIndex: 0, toIndex: 2 }).catch(() => undefined);
      });
      expect(client.getQueryData<Game>(gameKey('g1'))?.players.map((p) => p.id)).toEqual([
        'a',
        'b',
        'c',
      ]);
    });

    it('leaves the cache empty when the game is not loaded', async () => {
      vi.mocked(gamesApi.reorderGamePlayers).mockResolvedValue(makeGame([]));
      const client = createTestQueryClient();
      const { result } = renderHook(() => useReorderGamePlayers('g1'), {
        wrapper: createQueryWrapper(client),
      });
      await act(async () => {
        await result.current.mutateAsync({ fromIndex: 0, toIndex: 1 });
      });
      expect(client.getQueryData(gameKey('g1'))).toBeUndefined();
    });
  });
});
