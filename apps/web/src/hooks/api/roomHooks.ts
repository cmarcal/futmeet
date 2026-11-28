import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addRoomPlayer,
  clearRoomPlayers,
  createRoom,
  getRoom,
  removeRoomPlayer,
  reorderRoomPlayers,
  startGame,
  toggleRoomPriority,
} from '../../api/rooms';
import type { Room } from '../../types';
import { POLL_INTERVAL_MS } from './gameHooks';

export const roomKey = (roomId: string) => ['room', roomId] as const;

export const useRoomQuery = (roomId: string) =>
  useQuery({
    queryKey: roomKey(roomId),
    queryFn: () => getRoom(roomId),
    refetchInterval: POLL_INTERVAL_MS,
  });

export const useCreateRoom = () => useMutation({ mutationFn: createRoom });

const useInvalidateRoom = (roomId: string) => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: roomKey(roomId) });
};

export const useAddRoomPlayer = (roomId: string) =>
  useMutation({
    mutationFn: (name: string) => addRoomPlayer(roomId, name),
    onSuccess: useInvalidateRoom(roomId),
  });

export const useRemoveRoomPlayer = (roomId: string) =>
  useMutation({
    mutationFn: (playerId: string) => removeRoomPlayer(roomId, playerId),
    onSuccess: useInvalidateRoom(roomId),
  });

export const useToggleRoomPriority = (roomId: string) =>
  useMutation({
    mutationFn: (playerId: string) => toggleRoomPriority(roomId, playerId),
    onSuccess: useInvalidateRoom(roomId),
  });

export const useClearRoomPlayers = (roomId: string) =>
  useMutation({
    mutationFn: () => clearRoomPlayers(roomId),
    onSuccess: useInvalidateRoom(roomId),
  });

export const useStartGame = (roomId: string) =>
  useMutation({ mutationFn: () => startGame(roomId) });

interface ReorderVariables {
  fromIndex: number;
  toIndex: number;
}

export const useReorderRoomPlayers = (roomId: string) => {
  const queryClient = useQueryClient();
  const key = roomKey(roomId);

  return useMutation({
    mutationFn: ({ fromIndex, toIndex }: ReorderVariables) =>
      reorderRoomPlayers(roomId, fromIndex, toIndex),
    onMutate: async ({ fromIndex, toIndex }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Room>(key);
      if (previous) {
        const players = [...previous.players];
        const [moved] = players.splice(fromIndex, 1);
        if (moved) players.splice(toIndex, 0, moved);
        queryClient.setQueryData<Room>(key, { ...previous, players });
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
};
