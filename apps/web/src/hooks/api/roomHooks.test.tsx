import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { createQueryWrapper, createTestQueryClient } from '../../test/queryWrapper';
import * as roomsApi from '../../api/rooms';
import { POLL_INTERVAL_MS } from '../../lib/queryClient';
import {
  roomKey,
  useRoomQuery,
  useCreateRoom,
  useAddRoomPlayer,
  useRemoveRoomPlayer,
  useToggleRoomPriority,
  useSetRoomRole,
  useStartGame,
  useReorderRoomPlayers,
  useUpdateRoomDetails,
} from './roomHooks';
import type { Player, Room } from '../../types';

vi.mock('../../api/rooms');

const makePlayer = (id: string): Player => ({
  id,
  name: id,
  timestamp: new Date(0),
  priority: false,
});
const makeRoom = (ids: string[]): Room => ({
  id: 'r1',
  players: ids.map(makePlayer),
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  gameId: null,
  details: {
    date: null,
    time: null,
    placeName: null,
    mapUrl: null,
    costPerPlayerCents: null,
    maxPlayers: null,
  },
});

describe('room hooks', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  describe('useRoomQuery', () => {
    it('fetches the room under the room key and keeps server order', async () => {
      const room = makeRoom(['c', 'a', 'b']);
      vi.mocked(roomsApi.getRoom).mockResolvedValue(room);
      const client = createTestQueryClient();
      const { result } = renderHook(() => useRoomQuery('r1'), {
        wrapper: createQueryWrapper(client),
      });
      await waitFor(() => expect(result.current.data).toEqual(room));
      expect(client.getQueryData(roomKey('r1'))).toEqual(room);
      expect(roomsApi.getRoom).toHaveBeenCalledWith('r1');
    });

    describe('polling', () => {
      beforeEach(() => {
        vi.useFakeTimers();
        Object.defineProperty(document, 'visibilityState', {
          value: 'visible',
          configurable: true,
        });
      });
      afterEach(() => {
        vi.useRealTimers();
      });

      it('refetches every poll interval and pauses in a hidden tab', async () => {
        vi.mocked(roomsApi.getRoom).mockResolvedValue(makeRoom([]));
        renderHook(() => useRoomQuery('r1'), { wrapper: createQueryWrapper() });
        await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS));
        expect(roomsApi.getRoom).toHaveBeenCalledTimes(2);
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        await act(() => vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 5));
        expect(roomsApi.getRoom).toHaveBeenCalledTimes(2);
      });
    });

    it('surfaces errors', async () => {
      vi.mocked(roomsApi.getRoom).mockRejectedValue(new Error('boom'));
      const { result } = renderHook(() => useRoomQuery('r1'), { wrapper: createQueryWrapper() });
      await waitFor(() => expect(result.current.isError).toBe(true));
    });
  });

  describe('useCreateRoom', () => {
    it('returns the new room id', async () => {
      vi.mocked(roomsApi.createRoom).mockResolvedValue('new-room');
      const { result } = renderHook(() => useCreateRoom(), { wrapper: createQueryWrapper() });
      await expect(result.current.mutateAsync()).resolves.toBe('new-room');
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

  it('useAddRoomPlayer calls the API and invalidates the room key', async () => {
    vi.mocked(roomsApi.addRoomPlayer).mockResolvedValue(makePlayer('p'));
    const invalidate = await runMutation(() => useAddRoomPlayer('r1'), {
      name: 'Ana',
      role: 'defender',
    });
    expect(roomsApi.addRoomPlayer).toHaveBeenCalledWith('r1', 'Ana', 'defender');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: roomKey('r1') });
  });

  it('useRemoveRoomPlayer calls the API and invalidates the room key', async () => {
    vi.mocked(roomsApi.removeRoomPlayer).mockResolvedValue(undefined);
    const invalidate = await runMutation(() => useRemoveRoomPlayer('r1'), 'p1');
    expect(roomsApi.removeRoomPlayer).toHaveBeenCalledWith('r1', 'p1');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: roomKey('r1') });
  });

  it('useToggleRoomPriority calls the API and invalidates the room key', async () => {
    vi.mocked(roomsApi.toggleRoomPriority).mockResolvedValue(makePlayer('p1'));
    const invalidate = await runMutation(() => useToggleRoomPriority('r1'), 'p1');
    expect(roomsApi.toggleRoomPriority).toHaveBeenCalledWith('r1', 'p1');
    expect(invalidate).toHaveBeenCalledWith({ queryKey: roomKey('r1') });
  });

  it('useSetRoomRole calls the API and invalidates the room key', async () => {
    vi.mocked(roomsApi.setRoomPlayerRole).mockResolvedValue(makePlayer('p1'));
    const invalidate = await runMutation(() => useSetRoomRole('r1'), {
      playerId: 'p1',
      role: null,
    });
    expect(roomsApi.setRoomPlayerRole).toHaveBeenCalledWith('r1', 'p1', null);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: roomKey('r1') });
  });

  it('useUpdateRoomDetails sends the details and invalidates the room key', async () => {
    const details = {
      date: null,
      time: null,
      placeName: 'Quadra',
      mapUrl: null,
      costPerPlayerCents: null,
      maxPlayers: null,
    };
    vi.mocked(roomsApi.updateRoomDetails).mockResolvedValue(details);
    const invalidate = await runMutation(() => useUpdateRoomDetails('r1'), details);
    expect(roomsApi.updateRoomDetails).toHaveBeenCalledWith('r1', details);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: roomKey('r1') });
  });

  it('useStartGame returns the new game id', async () => {
    vi.mocked(roomsApi.startGame).mockResolvedValue('game-9');
    const { result } = renderHook(() => useStartGame('r1'), { wrapper: createQueryWrapper() });
    await expect(result.current.mutateAsync()).resolves.toBe('game-9');
    expect(roomsApi.startGame).toHaveBeenCalledWith('r1');
  });

  describe('useReorderRoomPlayers', () => {
    it('updates the cache optimistically', async () => {
      let resolve: (room: Room) => void = () => undefined;
      vi.mocked(roomsApi.reorderRoomPlayers).mockReturnValue(
        new Promise<Room>((r) => (resolve = r))
      );
      const client = createTestQueryClient();
      client.setQueryData(roomKey('r1'), makeRoom(['a', 'b', 'c']));
      const { result } = renderHook(() => useReorderRoomPlayers('r1'), {
        wrapper: createQueryWrapper(client),
      });
      act(() => {
        result.current.mutate({ fromIndex: 2, toIndex: 0 });
      });
      await waitFor(() =>
        expect(client.getQueryData<Room>(roomKey('r1'))?.players.map((p) => p.id)).toEqual([
          'c',
          'a',
          'b',
        ])
      );
      expect(roomsApi.reorderRoomPlayers).toHaveBeenCalledWith('r1', 2, 0);
      await act(async () => {
        resolve(makeRoom(['c', 'a', 'b']));
      });
    });

    it('rolls back when the request fails', async () => {
      vi.mocked(roomsApi.reorderRoomPlayers).mockRejectedValue(new Error('fail'));
      const client = createTestQueryClient();
      client.setQueryData(roomKey('r1'), makeRoom(['a', 'b', 'c']));
      const { result } = renderHook(() => useReorderRoomPlayers('r1'), {
        wrapper: createQueryWrapper(client),
      });
      await act(async () => {
        await result.current.mutateAsync({ fromIndex: 2, toIndex: 0 }).catch(() => undefined);
      });
      expect(client.getQueryData<Room>(roomKey('r1'))?.players.map((p) => p.id)).toEqual([
        'a',
        'b',
        'c',
      ]);
    });

    it('leaves the cache empty when the room is not loaded', async () => {
      vi.mocked(roomsApi.reorderRoomPlayers).mockResolvedValue(makeRoom([]));
      const client = createTestQueryClient();
      const { result } = renderHook(() => useReorderRoomPlayers('r1'), {
        wrapper: createQueryWrapper(client),
      });
      await act(async () => {
        await result.current.mutateAsync({ fromIndex: 0, toIndex: 1 });
      });
      expect(client.getQueryData(roomKey('r1'))).toBeUndefined();
    });
  });
});
