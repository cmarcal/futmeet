import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';

export interface ReorderVariables {
  fromIndex: number;
  toIndex: number;
}

interface WithPlayers<P> {
  players: P[];
}

interface UseReorderMutationOptions {
  queryKey: QueryKey;
  reorder: (fromIndex: number, toIndex: number) => Promise<unknown>;
}

export const useReorderMutation = <T extends WithPlayers<unknown>>({
  queryKey,
  reorder,
}: UseReorderMutationOptions) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ fromIndex, toIndex }: ReorderVariables) => reorder(fromIndex, toIndex),
    onMutate: async ({ fromIndex, toIndex }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<T>(queryKey);
      if (previous) {
        const players = [...previous.players];
        const [moved] = players.splice(fromIndex, 1);
        if (moved) players.splice(toIndex, 0, moved);
        queryClient.setQueryData<T>(queryKey, { ...previous, players });
      }
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey }),
  });
};
