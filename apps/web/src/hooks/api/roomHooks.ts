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
import { useReorderMutation } from './reorderMutation';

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

export const useReorderRoomPlayers = (roomId: string) =>
  useReorderMutation<Room>({
    queryKey: roomKey(roomId),
    reorder: (fromIndex, toIndex) => reorderRoomPlayers(roomId, fromIndex, toIndex),
  });
