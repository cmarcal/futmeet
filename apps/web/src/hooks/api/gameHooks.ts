import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addGamePlayer,
  createGame,
  getGame,
  removeGamePlayer,
  reorderGamePlayers,
  setTeamCount,
  sortTeams,
  toggleGamePriority,
} from '../../api/games';
import type { Game } from '../../types';

export const POLL_INTERVAL_MS = 5000;

export const gameKey = (gameId: string) => ['game', gameId] as const;

export const useGameQuery = (gameId: string) =>
  useQuery({
    queryKey: gameKey(gameId),
    queryFn: () => getGame(gameId),
    refetchInterval: POLL_INTERVAL_MS,
  });

export const useCreateGame = () => useMutation({ mutationFn: createGame });

const useInvalidateGame = (gameId: string) => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: gameKey(gameId) });
};

export const useAddGamePlayer = (gameId: string) =>
  useMutation({
    mutationFn: (name: string) => addGamePlayer(gameId, name),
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

export const useSetTeamCount = (gameId: string) =>
  useMutation({
    mutationFn: (teamCount: number) => setTeamCount(gameId, teamCount),
    onSuccess: useInvalidateGame(gameId),
  });

export const useSortTeams = (gameId: string) =>
  useMutation({
    mutationFn: () => sortTeams(gameId),
    onSuccess: useInvalidateGame(gameId),
  });

interface ReorderVariables {
  fromIndex: number;
  toIndex: number;
}

export const useReorderGamePlayers = (gameId: string) => {
  const queryClient = useQueryClient();
  const key = gameKey(gameId);

  return useMutation({
    mutationFn: ({ fromIndex, toIndex }: ReorderVariables) =>
      reorderGamePlayers(gameId, fromIndex, toIndex),
    onMutate: async ({ fromIndex, toIndex }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<Game>(key);
      if (previous) {
        const players = [...previous.players];
        const [moved] = players.splice(fromIndex, 1);
        if (moved) players.splice(toIndex, 0, moved);
        queryClient.setQueryData<Game>(key, { ...previous, players });
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
};
