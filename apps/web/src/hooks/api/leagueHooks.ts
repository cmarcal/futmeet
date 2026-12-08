import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createLeague, fetchLeagues } from '../../api/leagues';

export const leaguesKey = ['leagues'] as const;

export const useLeagues = (enabled: boolean) =>
  useQuery({ queryKey: leaguesKey, queryFn: fetchLeagues, enabled, retry: false });

export const useCreateLeague = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createLeague,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: leaguesKey }),
  });
};
