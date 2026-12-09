import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../test/queryWrapper';
import * as gamesApi from '../api/games';
import { useGame } from './useGame';
import type { Game, Player } from '../types';

vi.mock('../api/games');

const GAME_ID = 'V1StGXR8_Z5jdHi6B-myT';

const makePlayer = (id: string): Player => ({
  id,
  name: id,
  timestamp: new Date(0),
  priority: false,
});
const makeGame = (overrides: Partial<Game> = {}): Game => ({
  id: GAME_ID,
  roomId: null,
  players: [makePlayer('a'), makePlayer('b')],
  teamCount: 3,
  gameStatus: 'setup',
  teams: [],
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  details: NO_DETAILS,
  ...overrides,
});

const renderUseGame = async (game: Game = makeGame()) => {
  vi.mocked(gamesApi.getGame).mockResolvedValue(game);
  const hook = renderHook(() => useGame(GAME_ID), { wrapper: createQueryWrapper() });
  await waitFor(() => expect(hook.result.current.isLoading).toBe(false));
  return hook;
};

const NO_DETAILS = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

describe('useGame', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('starts loading with defaults', () => {
    vi.mocked(gamesApi.getGame).mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useGame(GAME_ID), { wrapper: createQueryWrapper() });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.players).toEqual([]);
    expect(result.current.teams).toEqual([]);
    expect(result.current.teamCount).toBe(2);
    expect(result.current.gameStatus).toBe('setup');
  });

  it('returns the game data in the existing shape', async () => {
    const { result } = await renderUseGame();
    expect(result.current.players.map((p) => p.id)).toEqual(['a', 'b']);
    expect(result.current.teamCount).toBe(3);
    expect(result.current.gameStatus).toBe('setup');
    for (const action of [
      'addPlayer',
      'removePlayer',
      'togglePriority',
      'setRole',
      'reorderPlayers',
      'setTeamCount',
      'sortTeams',
    ]) {
      expect(typeof result.current[action as keyof typeof result.current]).toBe('function');
    }
  });

  it('exposes the room the game came from', async () => {
    const { result } = await renderUseGame(makeGame({ roomId: 'room1' }));
    expect(result.current.roomId).toBe('room1');
  });

  it('exposes the details of the game, all null while loading', async () => {
    vi.mocked(gamesApi.getGame).mockReturnValueOnce(new Promise(() => undefined));
    const loading = renderHook(() => useGame(GAME_ID), { wrapper: createQueryWrapper() });
    expect(loading.result.current.details).toEqual(NO_DETAILS);

    const details = { ...NO_DETAILS, date: '2026-12-05', placeName: 'Quadra' };
    vi.mocked(gamesApi.getGame).mockResolvedValue(makeGame({ details }));
    const loaded = renderHook(() => useGame(GAME_ID), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(loaded.result.current.details).toEqual(details));
  });

  it('exposes the query error', async () => {
    vi.mocked(gamesApi.getGame).mockRejectedValue(new Error('gone'));
    const { result } = renderHook(() => useGame(GAME_ID), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.error?.message).toBe('gone'));
  });

  it('keeps the cached game and reports a failed poll as a non-blocking error', async () => {
    vi.mocked(gamesApi.getGame).mockResolvedValueOnce(makeGame());
    const client = createTestQueryClient();
    const { result } = renderHook(() => useGame(GAME_ID), { wrapper: createQueryWrapper(client) });
    await waitFor(() => expect(result.current.players).toHaveLength(2));
    vi.mocked(gamesApi.getGame).mockRejectedValue(new Error('blip'));
    await act(async () => {
      await client.refetchQueries();
    });
    await waitFor(() => expect(result.current.actionError?.message).toBe('blip'));
    expect(result.current.error).toBeNull();
    expect(result.current.players).toHaveLength(2);
  });

  it('reports a pending team count update', async () => {
    vi.mocked(gamesApi.setTeamCount).mockReturnValue(new Promise(() => undefined));
    const { result } = await renderUseGame();
    expect(result.current.isSettingTeamCount).toBe(false);

    act(() => result.current.setTeamCount(4));

    await waitFor(() => expect(result.current.isSettingTeamCount).toBe(true));
  });

  it('calls the API with the right ids', async () => {
    vi.mocked(gamesApi.addGamePlayer).mockResolvedValue(makePlayer('c'));
    vi.mocked(gamesApi.removeGamePlayer).mockResolvedValue(undefined);
    vi.mocked(gamesApi.toggleGamePriority).mockResolvedValue(makePlayer('a'));
    vi.mocked(gamesApi.setGamePlayerRole).mockResolvedValue(makePlayer('a'));
    vi.mocked(gamesApi.reorderGamePlayers).mockResolvedValue(makeGame());
    vi.mocked(gamesApi.setTeamCount).mockResolvedValue(makeGame());
    const { result } = await renderUseGame();

    act(() => {
      result.current.addPlayer('Ana', 'defender');
      result.current.setRole('a', 'attacker');
      result.current.removePlayer('a');
      result.current.togglePriority('b');
      result.current.reorderPlayers(0, 1);
      result.current.setTeamCount(4);
    });

    await waitFor(() => expect(gamesApi.setTeamCount).toHaveBeenCalledWith(GAME_ID, 4));
    expect(gamesApi.addGamePlayer).toHaveBeenCalledWith(GAME_ID, 'Ana', 'defender');
    expect(gamesApi.setGamePlayerRole).toHaveBeenCalledWith(GAME_ID, 'a', 'attacker');
    expect(gamesApi.removeGamePlayer).toHaveBeenCalledWith(GAME_ID, 'a');
    expect(gamesApi.toggleGamePriority).toHaveBeenCalledWith(GAME_ID, 'b');
    expect(gamesApi.reorderGamePlayers).toHaveBeenCalledWith(GAME_ID, 0, 1);
  });

  it('reports sorting while the sort is pending and complete afterwards', async () => {
    let resolveSort: (game: Game) => void = () => undefined;
    vi.mocked(gamesApi.sortTeams).mockReturnValue(new Promise<Game>((r) => (resolveSort = r)));
    const { result } = await renderUseGame();
    expect(result.current.gameStatus).toBe('setup');

    let sortPromise: Promise<void> = Promise.resolve();
    act(() => {
      sortPromise = result.current.sortTeams();
    });
    await waitFor(() => expect(result.current.gameStatus).toBe('sorting'));

    vi.mocked(gamesApi.getGame).mockResolvedValue(makeGame({ gameStatus: 'complete' }));
    await act(async () => {
      resolveSort(makeGame({ gameStatus: 'complete' }));
      await sortPromise;
    });
    await waitFor(() => expect(result.current.gameStatus).toBe('complete'));
    expect(gamesApi.sortTeams).toHaveBeenCalledWith(GAME_ID, undefined);
  });

  it('passes the players per team to the sort', async () => {
    vi.mocked(gamesApi.sortTeams).mockResolvedValue(makeGame({ gameStatus: 'complete' }));
    const { result } = await renderUseGame();

    await act(async () => {
      await result.current.sortTeams(6);
    });

    expect(gamesApi.sortTeams).toHaveBeenCalledWith(GAME_ID, 6);
  });

  it('exposes action errors and rejects sortTeams on failure', async () => {
    vi.mocked(gamesApi.sortTeams).mockRejectedValue(new Error('sort failed'));
    const { result } = await renderUseGame();
    await act(async () => {
      await expect(result.current.sortTeams()).rejects.toThrow('sort failed');
    });
    await waitFor(() => expect(result.current.actionError?.message).toBe('sort failed'));
  });

  it('clears a failed action banner when a later action starts and succeeds', async () => {
    vi.mocked(gamesApi.sortTeams).mockRejectedValue(new Error('sort failed'));
    vi.mocked(gamesApi.addGamePlayer).mockResolvedValue(makePlayer('c'));
    const { result } = await renderUseGame();
    await act(async () => {
      await expect(result.current.sortTeams()).rejects.toThrow('sort failed');
    });
    await waitFor(() => expect(result.current.actionError?.message).toBe('sort failed'));
    act(() => result.current.addPlayer('Carla'));
    await waitFor(() => expect(result.current.actionError).toBeNull());
    expect(gamesApi.addGamePlayer).toHaveBeenCalledWith(GAME_ID, 'Carla', undefined);
  });

  it('clears a failed banner for every other action kind', async () => {
    vi.mocked(gamesApi.removeGamePlayer).mockRejectedValue(new Error('remove failed'));
    vi.mocked(gamesApi.toggleGamePriority).mockResolvedValue(undefined as never);
    vi.mocked(gamesApi.setGamePlayerRole).mockResolvedValue(undefined as never);
    vi.mocked(gamesApi.setTeamCount).mockResolvedValue(undefined as never);
    vi.mocked(gamesApi.reorderGamePlayers).mockResolvedValue(undefined as never);
    const { result } = await renderUseGame();
    act(() => result.current.removePlayer('a'));
    await waitFor(() => expect(result.current.actionError?.message).toBe('remove failed'));
    act(() => result.current.togglePriority('a'));
    await waitFor(() => expect(result.current.actionError).toBeNull());
    act(() => result.current.removePlayer('a'));
    await waitFor(() => expect(result.current.actionError?.message).toBe('remove failed'));
    act(() => result.current.setRole('a', 'midfielder'));
    await waitFor(() => expect(result.current.actionError).toBeNull());
    act(() => result.current.removePlayer('a'));
    await waitFor(() => expect(result.current.actionError?.message).toBe('remove failed'));
    act(() => result.current.setTeamCount(3));
    await waitFor(() => expect(result.current.actionError).toBeNull());
    act(() => result.current.removePlayer('a'));
    await waitFor(() => expect(result.current.actionError?.message).toBe('remove failed'));
    act(() => {
      void result.current.reorderPlayers(0, 1);
    });
    await waitFor(() => expect(result.current.actionError).toBeNull());
  });

  it('resolves reorderPlayers with true on success and false on failure', async () => {
    vi.mocked(gamesApi.reorderGamePlayers).mockResolvedValueOnce(makeGame());
    const { result } = await renderUseGame();
    let ok: boolean | void = undefined;
    await act(async () => {
      ok = await result.current.reorderPlayers(0, 1);
    });
    expect(ok).toBe(true);

    vi.mocked(gamesApi.reorderGamePlayers).mockRejectedValueOnce(new Error('reorder failed'));
    await act(async () => {
      ok = await result.current.reorderPlayers(0, 1);
    });
    expect(ok).toBe(false);
  });
});

describe('useGame roles', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('surfaces a failed role change', async () => {
    vi.mocked(gamesApi.setGamePlayerRole).mockRejectedValue(new Error('role failed'));
    const { result } = await renderUseGame();
    act(() => result.current.setRole('a', null));
    await waitFor(() => expect(result.current.actionError?.message).toBe('role failed'));
    expect(gamesApi.setGamePlayerRole).toHaveBeenCalledWith(GAME_ID, 'a', null);
  });
});
