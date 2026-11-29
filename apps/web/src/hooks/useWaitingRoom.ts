import {
  useRoomQuery,
  useAddRoomPlayer,
  useRemoveRoomPlayer,
  useToggleRoomPriority,
  useReorderRoomPlayers,
  useClearRoomPlayers,
  useStartGame,
} from './api/roomHooks';
import { clearOtherErrors, firstMutationError } from './api/mutationErrors';
import type { Player, PlayerListActions } from '../types';

const EMPTY_PLAYERS: Player[] = [];

interface UseWaitingRoomReturn extends PlayerListActions {
  isLoading: boolean;
  error: Error | null;
  actionError: Error | null;
  isStarting: boolean;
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

  const actions = [addPlayer, removePlayer, togglePriority, reorderPlayers, clearPlayers, start];
  const actionError = firstMutationError(actions);
  // A failed background poll keeps the cached room on screen; surface it as a non-blocking error.
  const pollError = query.data ? query.error : null;

  return {
    players: query.data?.players ?? EMPTY_PLAYERS,
    isLoading: query.isPending,
    error: query.data ? null : query.error,
    actionError: actionError ?? pollError,
    isStarting: start.isPending,
    addPlayer: (name: string) => {
      clearOtherErrors(actions, addPlayer);
      addPlayer.mutate(name);
    },
    removePlayer: (playerId: string) => {
      clearOtherErrors(actions, removePlayer);
      removePlayer.mutate(playerId);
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
