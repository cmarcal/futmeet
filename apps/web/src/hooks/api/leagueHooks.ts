import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LeagueDetail } from '@futmeet/shared/types';
import {
  addLeaguePlayer,
  createLeague,
  createRound,
  fetchLeague,
  fetchLeagueRounds,
  fetchLeagues,
  removeLeaguePlayer,
  updateLeague,
  updateLeaguePlayer,
  type AddLeaguePlayerBody,
  type CreateRoundBody,
  type UpdateLeagueBody,
  type UpdateLeaguePlayerBody,
} from '../../api/leagues';

export const leaguesKey = ['leagues'] as const;
export const leagueKey = (leagueId: string) => ['leagues', leagueId] as const;
export const leagueRoundsKey = (leagueId: string) => ['leagues', leagueId, 'rounds'] as const;

export const useLeagues = (enabled: boolean) =>
  useQuery({ queryKey: leaguesKey, queryFn: fetchLeagues, enabled, retry: false });

export const useCreateLeague = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createLeague,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: leaguesKey }),
  });
};

export const useLeague = (leagueId: string, enabled = true) =>
  useQuery({
    queryKey: leagueKey(leagueId),
    queryFn: () => fetchLeague(leagueId),
    enabled,
    retry: false,
  });

/** Stores the league a write returned and refreshes the list, whose counts and place may change. */
const useStoreLeague = (leagueId: string) => {
  const queryClient = useQueryClient();
  return (league: LeagueDetail) => {
    queryClient.setQueryData(leagueKey(leagueId), league);
    return queryClient.invalidateQueries({ queryKey: leaguesKey, exact: true });
  };
};

export const useUpdateLeague = (leagueId: string) => {
  const store = useStoreLeague(leagueId);
  return useMutation({
    mutationFn: (body: UpdateLeagueBody) => updateLeague(leagueId, body),
    onSuccess: store,
  });
};

export const useAddLeaguePlayer = (leagueId: string) => {
  const store = useStoreLeague(leagueId);
  return useMutation({
    mutationFn: (body: AddLeaguePlayerBody) => addLeaguePlayer(leagueId, body),
    onSuccess: store,
  });
};

export const useUpdateLeaguePlayer = (leagueId: string) => {
  const store = useStoreLeague(leagueId);
  return useMutation({
    mutationFn: ({ playerId, ...body }: UpdateLeaguePlayerBody & { playerId: string }) =>
      updateLeaguePlayer(leagueId, playerId, body),
    onSuccess: store,
  });
};

export const useRemoveLeaguePlayer = (leagueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (playerId: string) => removeLeaguePlayer(leagueId, playerId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: leagueKey(leagueId) }),
  });
};

export const useLeagueRounds = (leagueId: string, enabled = true) =>
  useQuery({
    queryKey: leagueRoundsKey(leagueId),
    queryFn: () => fetchLeagueRounds(leagueId),
    enabled,
    retry: false,
  });

export const useCreateRound = (leagueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateRoundBody) => createRound(leagueId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: leagueRoundsKey(leagueId) }),
  });
};
