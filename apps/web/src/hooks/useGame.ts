import {
  useGameQuery,
  useAddGamePlayer,
  useRemoveGamePlayer,
  useToggleGamePriority,
  useReorderGamePlayers,
  useSetTeamCount,
  useSortTeams,
} from './api/gameHooks';
import type { Player, Team, GameStatus, PlayerListActions } from '../types';

interface UseGameReturn extends PlayerListActions {
  teams: Team[];
  teamCount: number;
  gameStatus: GameStatus;
  isLoading: boolean;
  error: Error | null;
  actionError: Error | null;
  setTeamCount: (count: number) => void;
  sortTeams: () => Promise<void>;
}

const EMPTY_PLAYERS: Player[] = [];
const EMPTY_TEAMS: Team[] = [];
const DEFAULT_TEAM_COUNT = 2;

export const useGame = (gameId: string): UseGameReturn => {
  const query = useGameQuery(gameId);
  const addPlayer = useAddGamePlayer(gameId);
  const removePlayer = useRemoveGamePlayer(gameId);
  const togglePriority = useToggleGamePriority(gameId);
  const reorderPlayers = useReorderGamePlayers(gameId);
  const setTeamCount = useSetTeamCount(gameId);
  const sortTeams = useSortTeams(gameId);

  const game = query.data;
  const gameStatus: GameStatus = sortTeams.isPending ? 'sorting' : (game?.gameStatus ?? 'setup');
  const actionError =
    [addPlayer, removePlayer, togglePriority, reorderPlayers, setTeamCount, sortTeams].find(
      (m) => m.error
    )?.error ?? null;
  // A failed background poll keeps the cached game on screen; surface it as a non-blocking error.
  const pollError = game ? query.error : null;

  return {
    players: game?.players ?? EMPTY_PLAYERS,
    teams: game?.teams ?? EMPTY_TEAMS,
    teamCount: game?.teamCount ?? DEFAULT_TEAM_COUNT,
    gameStatus,
    isLoading: query.isPending,
    error: game ? null : query.error,
    actionError: actionError ?? pollError,
    addPlayer: (name: string) => addPlayer.mutate(name),
    removePlayer: (playerId: string) => removePlayer.mutate(playerId),
    togglePriority: (playerId: string) => togglePriority.mutate(playerId),
    reorderPlayers: (fromIndex: number, toIndex: number) =>
      reorderPlayers.mutate({ fromIndex, toIndex }),
    setTeamCount: (count: number) => setTeamCount.mutate(count),
    sortTeams: async () => {
      await sortTeams.mutateAsync();
    },
  };
};
