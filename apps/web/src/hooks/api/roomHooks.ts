import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addRoomPlayer,
  createRoom,
  getRoom,
  removeRoomPlayer,
  reorderRoomPlayers,
  setRoomPlayerRole,
  startGame,
  toggleRoomPriority,
  updateRoomDetails,
} from '../../api/rooms';
import type { RoomDetailsBody } from '@futmeet/shared/schemas';
import type { PlayerRole, Room } from '../../types';
import { pollingOptions } from '../../lib/queryClient';
import { useReorderMutation } from './reorderMutation';

export const roomKey = (roomId: string) => ['room', roomId] as const;

export const useRoomQuery = (roomId: string) =>
  useQuery({
    queryKey: roomKey(roomId),
    queryFn: () => getRoom(roomId),
    ...pollingOptions<Room>(),
  });

export const useCreateRoom = () => useMutation({ mutationFn: createRoom });

const useInvalidateRoom = (roomId: string) => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: roomKey(roomId) });
};

export interface NewPlayer {
  name: string;
  role?: PlayerRole;
}

export const useAddRoomPlayer = (roomId: string) =>
  useMutation({
    mutationFn: ({ name, role }: NewPlayer) => addRoomPlayer(roomId, name, role),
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

export const useSetRoomRole = (roomId: string) =>
  useMutation({
    mutationFn: ({ playerId, role }: { playerId: string; role: PlayerRole | null }) =>
      setRoomPlayerRole(roomId, playerId, role),
    onSuccess: useInvalidateRoom(roomId),
  });

/** Saves the details, then refetches the room so the summary shows what the server stored. */
export const useUpdateRoomDetails = (roomId: string) =>
  useMutation({
    mutationFn: (details: RoomDetailsBody) => updateRoomDetails(roomId, details),
    onSuccess: useInvalidateRoom(roomId),
  });

export const useStartGame = (roomId: string) =>
  useMutation({ mutationFn: () => startGame(roomId) });

export const useReorderRoomPlayers = (roomId: string) =>
  useReorderMutation<Room>({
    queryKey: roomKey(roomId),
    reorder: (fromIndex, toIndex) => reorderRoomPlayers(roomId, fromIndex, toIndex),
  });
