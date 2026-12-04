import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../test/queryWrapper';
import * as roomsApi from '../api/rooms';
import { useWaitingRoom } from './useWaitingRoom';
import { ApiError } from '../api/client';
import type { Player, Room } from '../types';

vi.mock('../api/rooms');

const ROOM_ID = 'V1StGXR8_Z5jdHi6B-myT';

const makePlayer = (id: string): Player => ({
  id,
  name: id,
  timestamp: new Date(0),
  priority: false,
});
const makeRoom = (ids: string[] = ['a', 'b']): Room => ({
  id: ROOM_ID,
  players: ids.map(makePlayer),
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  details: NO_DETAILS,
  gameId: null,
});

const renderUseWaitingRoom = async () => {
  vi.mocked(roomsApi.getRoom).mockResolvedValue(makeRoom());
  const hook = renderHook(() => useWaitingRoom(ROOM_ID), { wrapper: createQueryWrapper() });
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

describe('useWaitingRoom', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('starts loading with no players', () => {
    vi.mocked(roomsApi.getRoom).mockReturnValue(new Promise(() => undefined));
    const { result } = renderHook(() => useWaitingRoom(ROOM_ID), { wrapper: createQueryWrapper() });
    expect(result.current.isLoading).toBe(true);
    expect(result.current.players).toEqual([]);
  });

  it('returns players in server order and all actions', async () => {
    vi.mocked(roomsApi.getRoom).mockResolvedValue(makeRoom(['z', 'a']));
    const { result } = renderHook(() => useWaitingRoom(ROOM_ID), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.players.map((p) => p.id)).toEqual(['z', 'a']));
    for (const action of [
      'addPlayer',
      'removePlayer',
      'togglePriority',
      'setRole',
      'reorderPlayers',
      'startGame',
    ]) {
      expect(typeof result.current[action as keyof typeof result.current]).toBe('function');
    }
  });

  it('exposes the room details, all null when the room has none', async () => {
    const { result } = await renderUseWaitingRoom();
    expect(result.current.details).toEqual(NO_DETAILS);
    expect(result.current.isSavingDetails).toBe(false);
    expect(result.current.detailsError).toBeNull();

    const details = { ...NO_DETAILS, placeName: 'Quadra' };
    vi.mocked(roomsApi.getRoom).mockResolvedValue({ ...makeRoom(), details });
    const loaded = renderHook(() => useWaitingRoom(ROOM_ID), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(loaded.result.current.details).toEqual(details));
  });

  it('saves details and resolves true, then false with the error when the save fails', async () => {
    const { result } = await renderUseWaitingRoom();
    const body = { ...NO_DETAILS, placeName: 'Quadra' };
    vi.mocked(roomsApi.updateRoomDetails).mockResolvedValueOnce(body);
    let saved: boolean | undefined;
    await act(async () => {
      saved = await result.current.saveDetails(body);
    });
    expect(saved).toBe(true);
    expect(roomsApi.updateRoomDetails).toHaveBeenCalledWith(ROOM_ID, body);

    vi.mocked(roomsApi.updateRoomDetails).mockRejectedValueOnce(
      new ApiError(400, 'VALIDATION_ERROR', 'bad')
    );
    await act(async () => {
      saved = await result.current.saveDetails(body);
    });
    expect(saved).toBe(false);
    await waitFor(() => expect(result.current.detailsError).toBeInstanceOf(ApiError));
    expect(result.current.actionError).toBeNull();
  });

  it('marks the room started and reads it again after a details save is rejected as started', async () => {
    const { result } = await renderUseWaitingRoom();
    vi.mocked(roomsApi.updateRoomDetails).mockRejectedValue(
      new ApiError(409, 'ROOM_ALREADY_STARTED', 'started')
    );
    vi.mocked(roomsApi.getRoom).mockResolvedValue({ ...makeRoom(), gameId: 'game9' });
    await act(async () => {
      await result.current.saveDetails(NO_DETAILS);
    });
    await waitFor(() => expect(result.current.isRoomStarted).toBe(true));
    await waitFor(() => expect(result.current.startedGameId).toBe('game9'));
  });

  it('exposes the query error', async () => {
    vi.mocked(roomsApi.getRoom).mockRejectedValue(new Error('gone'));
    const { result } = renderHook(() => useWaitingRoom(ROOM_ID), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.error?.message).toBe('gone'));
  });

  it('keeps the cached room and reports a failed poll as a non-blocking error', async () => {
    vi.mocked(roomsApi.getRoom).mockResolvedValueOnce(makeRoom());
    const client = createTestQueryClient();
    const { result } = renderHook(() => useWaitingRoom(ROOM_ID), {
      wrapper: createQueryWrapper(client),
    });
    await waitFor(() => expect(result.current.players).toHaveLength(2));
    vi.mocked(roomsApi.getRoom).mockRejectedValue(new Error('blip'));
    await act(async () => {
      await client.refetchQueries();
    });
    await waitFor(() => expect(result.current.actionError?.message).toBe('blip'));
    expect(result.current.error).toBeNull();
    expect(result.current.players).toHaveLength(2);
  });

  it('reports the game id when the room read says it was started', async () => {
    vi.mocked(roomsApi.getRoom).mockResolvedValue({ ...makeRoom(), gameId: 'game1' });
    const { result } = renderHook(() => useWaitingRoom(ROOM_ID), { wrapper: createQueryWrapper() });
    await waitFor(() => expect(result.current.startedGameId).toBe('game1'));
    expect(result.current.isRoomStarted).toBe(true);
  });

  it('is not started for an open room', async () => {
    const { result } = await renderUseWaitingRoom();
    expect(result.current.startedGameId).toBeNull();
    expect(result.current.isRoomStarted).toBe(false);
  });

  const rejections: [
    string,
    (r: ReturnType<typeof useWaitingRoom>) => void,
    keyof typeof roomsApi,
  ][] = [
    ['add', (r) => r.addPlayer('Ana'), 'addRoomPlayer'],
    ['remove', (r) => r.removePlayer('a'), 'removeRoomPlayer'],
    ['priority', (r) => r.togglePriority('a'), 'toggleRoomPriority'],
    ['role', (r) => r.setRole('a', 'defender'), 'setRoomPlayerRole'],
    ['reorder', (r) => void r.reorderPlayers(0, 1), 'reorderRoomPlayers'],
  ];

  it.each(rejections)(
    'marks the room started and reads it again after a rejected %s',
    async (_name, run, api) => {
      const { result } = await renderUseWaitingRoom();
      vi.mocked(roomsApi[api] as (...args: unknown[]) => unknown).mockRejectedValue(
        new ApiError(409, 'ROOM_ALREADY_STARTED', 'started')
      );
      vi.mocked(roomsApi.getRoom).mockResolvedValue({ ...makeRoom(), gameId: 'game9' });
      act(() => run(result.current));
      await waitFor(() => expect(result.current.isRoomStarted).toBe(true));
      await waitFor(() => expect(result.current.startedGameId).toBe('game9'));
    }
  );

  it('does not mark the room started for other rejections', async () => {
    vi.mocked(roomsApi.addRoomPlayer).mockRejectedValue(new ApiError(500, 'INTERNAL', 'boom'));
    const { result } = await renderUseWaitingRoom();
    act(() => result.current.addPlayer('Ana'));
    await waitFor(() => expect(result.current.actionError).not.toBeNull());
    expect(result.current.isRoomStarted).toBe(false);
  });

  it('calls the API with the right ids', async () => {
    vi.mocked(roomsApi.addRoomPlayer).mockResolvedValue(makePlayer('c'));
    vi.mocked(roomsApi.removeRoomPlayer).mockResolvedValue(undefined);
    vi.mocked(roomsApi.toggleRoomPriority).mockResolvedValue(makePlayer('a'));
    vi.mocked(roomsApi.setRoomPlayerRole).mockResolvedValue(makePlayer('a'));
    vi.mocked(roomsApi.reorderRoomPlayers).mockResolvedValue(makeRoom());
    const { result } = await renderUseWaitingRoom();

    act(() => {
      result.current.addPlayer('Ana', 'attacker');
      result.current.setRole('a', 'midfielder');
      result.current.removePlayer('a');
      result.current.togglePriority('b');
      result.current.reorderPlayers(1, 0);
    });

    await waitFor(() =>
      expect(roomsApi.addRoomPlayer).toHaveBeenCalledWith(ROOM_ID, 'Ana', 'attacker')
    );
    expect(roomsApi.setRoomPlayerRole).toHaveBeenCalledWith(ROOM_ID, 'a', 'midfielder');
    expect(roomsApi.removeRoomPlayer).toHaveBeenCalledWith(ROOM_ID, 'a');
    expect(roomsApi.toggleRoomPriority).toHaveBeenCalledWith(ROOM_ID, 'b');
    expect(roomsApi.reorderRoomPlayers).toHaveBeenCalledWith(ROOM_ID, 1, 0);
  });

  it('startGame resolves with the new game id', async () => {
    vi.mocked(roomsApi.startGame).mockResolvedValue('new-game');
    const { result } = await renderUseWaitingRoom();
    let id = '';
    await act(async () => {
      id = await result.current.startGame();
    });
    expect(id).toBe('new-game');
    expect(roomsApi.startGame).toHaveBeenCalledWith(ROOM_ID);
  });

  it('exposes action errors', async () => {
    vi.mocked(roomsApi.startGame).mockRejectedValue(new Error('start failed'));
    const { result } = await renderUseWaitingRoom();
    await act(async () => {
      await expect(result.current.startGame()).rejects.toThrow('start failed');
    });
    await waitFor(() => expect(result.current.actionError?.message).toBe('start failed'));
  });

  it('clears a failed banner when a later action starts', async () => {
    vi.mocked(roomsApi.removeRoomPlayer).mockRejectedValue(new Error('remove failed'));
    vi.mocked(roomsApi.addRoomPlayer).mockResolvedValue(makePlayer('c'));
    vi.mocked(roomsApi.toggleRoomPriority).mockResolvedValue(undefined as never);
    vi.mocked(roomsApi.setRoomPlayerRole).mockResolvedValue(undefined as never);
    vi.mocked(roomsApi.reorderRoomPlayers).mockResolvedValue(undefined as never);
    const { result } = await renderUseWaitingRoom();
    const fail = async () => {
      act(() => result.current.removePlayer('a'));
      await waitFor(() => expect(result.current.actionError?.message).toBe('remove failed'));
    };
    const actions = [
      () => result.current.addPlayer('Carla'),
      () => result.current.togglePriority('a'),
      () => result.current.setRole('a', null),
      () => {
        void result.current.reorderPlayers(0, 1);
      },
    ];
    for (const action of actions) {
      await fail();
      act(action);
      await waitFor(() => expect(result.current.actionError).toBeNull());
    }
  });

  it('clears a failed banner when startGame is called', async () => {
    vi.mocked(roomsApi.removeRoomPlayer).mockRejectedValue(new Error('remove failed'));
    vi.mocked(roomsApi.startGame).mockResolvedValue('g1' as never);
    const { result } = await renderUseWaitingRoom();
    act(() => result.current.removePlayer('a'));
    await waitFor(() => expect(result.current.actionError?.message).toBe('remove failed'));
    await act(async () => {
      await result.current.startGame();
    });
    await waitFor(() => expect(result.current.actionError).toBeNull());
  });

  it('resolves reorderPlayers with true on success and false on failure', async () => {
    vi.mocked(roomsApi.reorderRoomPlayers).mockResolvedValueOnce(makeRoom());
    const { result } = await renderUseWaitingRoom();
    let ok: boolean | void = undefined;
    await act(async () => {
      ok = await result.current.reorderPlayers(0, 1);
    });
    expect(ok).toBe(true);

    vi.mocked(roomsApi.reorderRoomPlayers).mockRejectedValueOnce(new Error('reorder failed'));
    await act(async () => {
      ok = await result.current.reorderPlayers(0, 1);
    });
    expect(ok).toBe(false);
  });
});

describe('useWaitingRoom roles', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('adds a player without a role by default', async () => {
    vi.mocked(roomsApi.addRoomPlayer).mockResolvedValue(makePlayer('c'));
    const { result } = await renderUseWaitingRoom();
    act(() => result.current.addPlayer('Ana'));
    await waitFor(() =>
      expect(roomsApi.addRoomPlayer).toHaveBeenCalledWith(ROOM_ID, 'Ana', undefined)
    );
  });

  it('surfaces a failed role change', async () => {
    vi.mocked(roomsApi.setRoomPlayerRole).mockRejectedValue(new Error('role failed'));
    const { result } = await renderUseWaitingRoom();
    act(() => result.current.setRole('a', 'defender'));
    await waitFor(() => expect(result.current.actionError?.message).toBe('role failed'));
  });

  it('clears another failed banner when a role change starts', async () => {
    vi.mocked(roomsApi.removeRoomPlayer).mockRejectedValue(new Error('remove failed'));
    vi.mocked(roomsApi.setRoomPlayerRole).mockResolvedValue(makePlayer('a'));
    const { result } = await renderUseWaitingRoom();
    act(() => result.current.removePlayer('a'));
    await waitFor(() => expect(result.current.actionError?.message).toBe('remove failed'));
    act(() => result.current.setRole('a', 'defender'));
    await waitFor(() => expect(result.current.actionError).toBeNull());
  });
});
