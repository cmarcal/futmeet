import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addGamePlayer,
  createGame,
  getGame,
  removeGamePlayer,
  reorderGamePlayers,
  setGamePlayerRole,
  setTeamCount,
  sortTeams,
  toggleGamePriority,
} from '../../api/games';
import { pollingOptions } from '../../lib/queryClient';
import type { Game, PlayerRole } from '../../types';
import type { NewPlayer } from './roomHooks';
import { useReorderMutation } from './reorderMutation';

export const gameKey = (gameId: string) => ['game', gameId] as const;

export const useGameQuery = (gameId: string) =>
  useQuery({
    queryKey: gameKey(gameId),
    queryFn: () => getGame(gameId),
    ...pollingOptions<Game>((game) => game.gameStatus === 'complete'),
  });

export const useCreateGame = () => useMutation({ mutationFn: createGame });

const useInvalidateGame = (gameId: string) => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: gameKey(gameId) });
};

export const useAddGamePlayer = (gameId: string) =>
  useMutation({
    mutationFn: ({ name, role }: NewPlayer) => addGamePlayer(gameId, name, role),
    onSuccess: useInvalidateGame(gameId),
  });

export const useRemoveGamePlayer = (gameId: string) =>
  useMutation({
    mutationFn: (playerId: string) => removeGamePlayer(gameId, playerId),
    onSuccess: useInvalidateGame(gameId),
  });

export const useToggleGamePriority = (gameId: string) =>
  useMutation({
    mutationFn: (playerId: string) => toggleGamePriority(gameId, playerId),
    onSuccess: useInvalidateGame(gameId),
  });

export const useSetGameRole = (gameId: string) =>
  useMutation({
    mutationFn: ({ playerId, role }: { playerId: string; role: PlayerRole | null }) =>
      setGamePlayerRole(gameId, playerId, role),
    onSuccess: useInvalidateGame(gameId),
  });

export const useSetTeamCount = (gameId: string) =>
  useMutation({
    mutationFn: (teamCount: number) => setTeamCount(gameId, teamCount),
    onSuccess: useInvalidateGame(gameId),
  });

export const useSortTeams = (gameId: string) =>
  useMutation({
    mutationFn: (playersPerTeam?: number) => sortTeams(gameId, playersPerTeam),
    onSuccess: useInvalidateGame(gameId),
  });

export const useReorderGamePlayers = (gameId: string) =>
  useReorderMutation<Game>({
    queryKey: gameKey(gameId),
    reorder: (fromIndex, toIndex) => reorderGamePlayers(gameId, fromIndex, toIndex),
  });
