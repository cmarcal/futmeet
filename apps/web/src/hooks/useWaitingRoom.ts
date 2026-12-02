import {
  roomKey,
  useRoomQuery,
  useAddRoomPlayer,
  useRemoveRoomPlayer,
  useToggleRoomPriority,
  useReorderRoomPlayers,
  useClearRoomPlayers,
  useStartGame,
} from './api/roomHooks';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isRoomStartedError } from '../utils/apiErrors';
import { useUndoRemove } from './useUndoRemove';
import { clearOtherErrors, firstMutationError } from './api/mutationErrors';
import type { Player, PlayerListActions } from '../types';

const EMPTY_PLAYERS: Player[] = [];

interface UseWaitingRoomReturn extends PlayerListActions {
  isLoading: boolean;
  error: Error | null;
  actionError: Error | null;
  isStarting: boolean;
  /** True once the room has a game, from the read or from a rejected action. */
  isRoomStarted: boolean;
  /** Id of the game the room started; null until the room read reports it. */
  startedGameId: string | null;
  clearWaitingRoom: () => void;
  startGame: () => Promise<string>;
}

export const useWaitingRoom = (roomId: string): UseWaitingRoomReturn => {
  const query = useRoomQuery(roomId);
  const addPlayer = useAddRoomPlayer(roomId);
  const removePlayer = useRemoveRoomPlayer(roomId);
  const togglePriority = useToggleRoomPriority(roomId);
  const reorderPlayers = useReorderRoomPlayers(roomId);
  const clearPlayers = useClearRoomPlayers(roomId);
  const start = useStartGame(roomId);
  const announceRemoval = useUndoRemove({
    addPlayer: addPlayer.mutateAsync,
    togglePriority: togglePriority.mutateAsync,
  });

  const actions = [addPlayer, removePlayer, togglePriority, reorderPlayers, clearPlayers, start];
  const actionError = firstMutationError(actions);
  // A failed background poll keeps the cached room on screen; surface it as a non-blocking error.
  const rejectedAsStarted = [
    addPlayer,
    removePlayer,
    togglePriority,
    reorderPlayers,
    clearPlayers,
  ].some((mutation) => isRoomStartedError(mutation.error));
  const queryClient = useQueryClient();
  // The rejection does not carry the game id: read the room again to get it.
  useEffect(() => {
    if (rejectedAsStarted) void queryClient.invalidateQueries({ queryKey: roomKey(roomId) });
  }, [rejectedAsStarted, queryClient, roomId]);
  const startedGameId = query.data?.gameId ?? null;
  const pollError = query.data ? query.error : null;

  return {
    players: query.data?.players ?? EMPTY_PLAYERS,
    isLoading: query.isPending,
    error: query.data ? null : query.error,
    actionError: actionError ?? pollError,
    isStarting: start.isPending,
    isRoomStarted: startedGameId !== null || rejectedAsStarted,
    startedGameId,
    addPlayer: (name: string) => {
      clearOtherErrors(actions, addPlayer);
      addPlayer.mutate(name);
    },
    removePlayer: (playerId: string) => {
      clearOtherErrors(actions, removePlayer);
      const removed = query.data?.players?.find((player) => player.id === playerId);
      removePlayer.mutate(playerId, {
        onSuccess: () => {
          if (removed) announceRemoval(removed);
        },
      });
    },
    togglePriority: (playerId: string) => {
      clearOtherErrors(actions, togglePriority);
      togglePriority.mutate(playerId);
    },
    reorderPlayers: (fromIndex: number, toIndex: number): Promise<boolean> => {
      clearOtherErrors(actions, reorderPlayers);
      return reorderPlayers.mutateAsync({ fromIndex, toIndex }).then(
        () => true,
        () => false
      );
    },
    clearWaitingRoom: () => {
      clearOtherErrors(actions, clearPlayers);
      clearPlayers.mutate();
    },
    startGame: () => {
      clearOtherErrors(actions, start);
      return start.mutateAsync();
    },
  };
};
