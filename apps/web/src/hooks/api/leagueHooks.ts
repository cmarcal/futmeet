import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LeagueDetail, LeagueHistory } from '@futmeet/shared/types';
import {
  addLeaguePlayer,
  createLeague,
  createRound,
  deleteLeague,
  disableLeagueShare,
  enableLeagueShare,
  fetchLeague,
  fetchLeagueHistory,
  fetchLeagueOfRoom,
  fetchLeagueRounds,
  fetchLeagueShare,
  fetchLeagues,
  fetchSharedLeague,
  removeLeaguePlayer,
  saveRoundScores,
  updateLeague,
  updateLeaguePlayer,
  type AddLeaguePlayerBody,
  type CreateRoundBody,
  type ScoreChange,
  type UpdateLeagueBody,
  type UpdateLeaguePlayerBody,
} from '../../api/leagues';
import { ApiError } from '../../api/client';

export const leaguesKey = ['leagues'] as const;
export const leagueKey = (leagueId: string) => ['leagues', leagueId] as const;
export const leagueRoundsKey = (leagueId: string) => ['leagues', leagueId, 'rounds'] as const;
export const leagueHistoryKey = (leagueId: string) => ['leagues', leagueId, 'history'] as const;

export const leagueShareKey = (leagueId: string) => ['leagues', leagueId, 'share'] as const;
export const sharedLeagueKey = (token: string) => ['shared-league', token] as const;

export const leagueOfRoomKey = (roomId: string) => ['leagues', 'of-room', roomId] as const;

/** The league that opened a room: `{ leagueId }`, or null when there is none (a 404 is not an error). */
export const useLeagueOfRoom = (roomId: string | null, enabled: boolean) =>
  useQuery({
    queryKey: leagueOfRoomKey(roomId ?? ''),
    queryFn: () => fetchLeagueOfRoom(roomId ?? ''),
    enabled: enabled && roomId !== null,
    retry: false,
    refetchOnWindowFocus: false,
  });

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

/**
 * Deletes the league. A 404 means it is already gone, so it counts as deleted: the league's queries
 * leave the cache and the list refetches, and the mutation succeeds either way.
 */
export const useDeleteLeague = (leagueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await deleteLeague(leagueId);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: leagueKey(leagueId) });
      return queryClient.invalidateQueries({ queryKey: leaguesKey, exact: true });
    },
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

export const useLeagueHistory = (leagueId: string, enabled = true) =>
  useQuery({
    queryKey: leagueHistoryKey(leagueId),
    queryFn: () => fetchLeagueHistory(leagueId),
    enabled,
    retry: false,
  });

/** Puts the saved round into the cached history, then refetches it for the averages. */
export const useSaveRoundScores = (leagueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ roundId, scores }: { roundId: string; scores: ScoreChange[] }) =>
      saveRoundScores(leagueId, roundId, scores),
    onSuccess: (round) => {
      queryClient.setQueryData<LeagueHistory>(
        leagueHistoryKey(leagueId),
        (history) =>
          history && {
            ...history,
            rounds: history.rounds.map((item) => (item.id === round.id ? round : item)),
          }
      );
      return queryClient.invalidateQueries({ queryKey: leagueHistoryKey(leagueId) });
    },
  });
};

/** The owner's stats link state: `{ token }`, null token while sharing is off. */
export const useLeagueShare = (leagueId: string, enabled = true) =>
  useQuery({
    queryKey: leagueShareKey(leagueId),
    queryFn: () => fetchLeagueShare(leagueId),
    enabled,
    retry: false,
  });

export const useEnableLeagueShare = (leagueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => enableLeagueShare(leagueId),
    onSuccess: (share) => queryClient.setQueryData(leagueShareKey(leagueId), share),
  });
};

export const useDisableLeagueShare = (leagueId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => disableLeagueShare(leagueId),
    onSuccess: () => queryClient.setQueryData(leagueShareKey(leagueId), { token: null }),
  });
};

/** The public stats behind a share token. A revoked or unknown token is a 404, which is not retried. */
export const useSharedLeague = (token: string, enabled = true) =>
  useQuery({
    queryKey: sharedLeagueKey(token),
    queryFn: () => fetchSharedLeague(token),
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });
