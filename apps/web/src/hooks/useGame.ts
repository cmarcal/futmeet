import {
  useGameQuery,
  useAddGamePlayer,
  useRemoveGamePlayer,
  useToggleGamePriority,
  useSetGameRole,
  useReorderGamePlayers,
  useSetTeamCount,
  useSortTeams,
} from './api/gameHooks';
import { useUndoRemove } from './useUndoRemove';
import { clearOtherErrors, firstMutationError } from './api/mutationErrors';
import type {
  Player,
  PlayerRole,
  Team,
  GameStatus,
  PlayerListActions,
  RoomDetails,
} from '../types';

interface UseGameReturn extends PlayerListActions {
  teams: Team[];
  /** The room the game came from, or null when it was not opened from one. */
  roomId: string | null;
  /** Match details of the room the game came from; all null without any. */
  details: RoomDetails;
  teamCount: number;
  isSettingTeamCount: boolean;
  gameStatus: GameStatus;
  isLoading: boolean;
  error: Error | null;
  actionError: Error | null;
  setTeamCount: (count: number) => void;
  /** `playersPerTeam` makes the server fill teams of that size one after another. */
  sortTeams: (playersPerTeam?: number) => Promise<void>;
}

const EMPTY_PLAYERS: Player[] = [];
const EMPTY_TEAMS: Team[] = [];
const EMPTY_DETAILS: RoomDetails = {
  date: null,
  time: null,
  placeName: null,
  mapUrl: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};
const DEFAULT_TEAM_COUNT = 2;

export const useGame = (gameId: string): UseGameReturn => {
  const query = useGameQuery(gameId);
  const addPlayer = useAddGamePlayer(gameId);
  const removePlayer = useRemoveGamePlayer(gameId);
  const togglePriority = useToggleGamePriority(gameId);
  const setRole = useSetGameRole(gameId);
  const reorderPlayers = useReorderGamePlayers(gameId);
  const setTeamCount = useSetTeamCount(gameId);
  const sortTeams = useSortTeams(gameId);
  const announceRemoval = useUndoRemove({
    addPlayer: addPlayer.mutateAsync,
    togglePriority: togglePriority.mutateAsync,
  });

  const game = query.data;
  const gameStatus: GameStatus = sortTeams.isPending ? 'sorting' : (game?.gameStatus ?? 'setup');
  const actions = [
    addPlayer,
    removePlayer,
    togglePriority,
    setRole,
    reorderPlayers,
    setTeamCount,
    sortTeams,
  ];
  const actionError = firstMutationError(actions);
  // A failed background poll keeps the cached game on screen; surface it as a non-blocking error.
  const pollError = game ? query.error : null;

  return {
    players: game?.players ?? EMPTY_PLAYERS,
    teams: game?.teams ?? EMPTY_TEAMS,
    roomId: game?.roomId ?? null,
    details: game?.details ?? EMPTY_DETAILS,
    teamCount: game?.teamCount ?? DEFAULT_TEAM_COUNT,
    isSettingTeamCount: setTeamCount.isPending,
    gameStatus,
    isLoading: query.isPending,
    error: game ? null : query.error,
    actionError: actionError ?? pollError,
    addPlayer: (name: string, role?: PlayerRole) => {
      clearOtherErrors(actions, addPlayer);
      addPlayer.mutate({ name, role });
    },
    removePlayer: (playerId: string) => {
      clearOtherErrors(actions, removePlayer);
      const removed = game?.players?.find((player) => player.id === playerId);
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
    setTeamCount: (count: number) => {
      clearOtherErrors(actions, setTeamCount);
      setTeamCount.mutate(count);
    },
    sortTeams: async (playersPerTeam?: number) => {
      clearOtherErrors(actions, sortTeams);
      await sortTeams.mutateAsync(playersPerTeam);
    },
  };
};
