import {
  roomKey,
  useRoomQuery,
  useAddRoomPlayer,
  useRemoveRoomPlayer,
  useToggleRoomPriority,
  useSetRoomRole,
  useReorderRoomPlayers,
  useStartGame,
  useUpdateRoomDetails,
} from './api/roomHooks';
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isRoomStartedError } from '../utils/apiErrors';
import { useUndoRemove } from './useUndoRemove';
import { clearOtherErrors, firstMutationError } from './api/mutationErrors';
import type { RoomDetailsBody } from '@futmeet/shared/schemas';
import type { Player, PlayerListActions, PlayerRole, RoomDetails } from '../types';

const EMPTY_PLAYERS: Player[] = [];
const EMPTY_DETAILS: RoomDetails = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

interface UseWaitingRoomReturn extends PlayerListActions {
  isLoading: boolean;
  error: Error | null;
  actionError: Error | null;
  isStarting: boolean;
  details: RoomDetails;
  isSavingDetails: boolean;
  /** Error of the last details save; shown by the form, not by the action banner. */
  detailsError: Error | null;
  /** Resolves true when the details were saved. */
  saveDetails: (details: RoomDetailsBody) => Promise<boolean>;
  /** True once the room has a game, from the read or from a rejected action. */
  isRoomStarted: boolean;
  /** Id of the game the room started; null until the room read reports it. */
  startedGameId: string | null;
  startGame: () => Promise<string>;
}

export const useWaitingRoom = (roomId: string): UseWaitingRoomReturn => {
  const query = useRoomQuery(roomId);
  const addPlayer = useAddRoomPlayer(roomId);
  const removePlayer = useRemoveRoomPlayer(roomId);
  const togglePriority = useToggleRoomPriority(roomId);
  const setRole = useSetRoomRole(roomId);
  const reorderPlayers = useReorderRoomPlayers(roomId);
  const start = useStartGame(roomId);
  const updateDetails = useUpdateRoomDetails(roomId);
  const announceRemoval = useUndoRemove({
    addPlayer: addPlayer.mutateAsync,
    togglePriority: togglePriority.mutateAsync,
  });

  const actions = [addPlayer, removePlayer, togglePriority, setRole, reorderPlayers, start];
  const actionError = firstMutationError(actions);
  const rejectedAsStarted = [
    addPlayer,
    removePlayer,
    togglePriority,
    setRole,
    reorderPlayers,
    updateDetails,
  ].some((mutation) => isRoomStartedError(mutation.error));
  const queryClient = useQueryClient();
  // The rejection does not carry the game id: read the room again to get it.
  useEffect(() => {
    if (rejectedAsStarted) void queryClient.invalidateQueries({ queryKey: roomKey(roomId) });
  }, [rejectedAsStarted, queryClient, roomId]);
  const startedGameId = query.data?.gameId ?? null;
  // A failed background poll keeps the cached room on screen; surface it as a non-blocking error.
  const pollError = query.data ? query.error : null;

  return {
    players: query.data?.players ?? EMPTY_PLAYERS,
    isLoading: query.isPending,
    error: query.data ? null : query.error,
    actionError: actionError ?? pollError,
    isStarting: start.isPending,
    details: query.data?.details ?? EMPTY_DETAILS,
    isSavingDetails: updateDetails.isPending,
    detailsError: updateDetails.error,
    saveDetails: (details: RoomDetailsBody): Promise<boolean> => {
      clearOtherErrors(actions, updateDetails);
      return updateDetails.mutateAsync(details).then(
        () => true,
        () => false
      );
    },
    isRoomStarted: startedGameId !== null || rejectedAsStarted,
    startedGameId,
    addPlayer: (name: string, role?: PlayerRole) => {
      clearOtherErrors(actions, addPlayer);
      addPlayer.mutate({ name, role });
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
    setRole: (playerId: string, role: PlayerRole | null) => {
      clearOtherErrors(actions, setRole);
      setRole.mutate({ playerId, role });
    },
    reorderPlayers: (fromIndex: number, toIndex: number): Promise<boolean> => {
      clearOtherErrors(actions, reorderPlayers);
      return reorderPlayers.mutateAsync({ fromIndex, toIndex }).then(
        () => true,
        () => false
      );
    },
    startGame: () => {
      clearOtherErrors(actions, start);
      return start.mutateAsync();
    },
  };
};
