import type {
  LeagueDetail,
  LeagueDetails,
  LeagueHistory,
  LeagueHistoryRound,
  LeagueOfRoom,
  LeaguePlayerKind,
  LeagueRound,
  LeagueShare,
  LeagueSummary,
  PlayerRole,
  SharedLeagueStats,
} from '@futmeet/shared/types';
import { ApiError, request } from './client';

export interface CreateLeagueBody {
  name: string;
  players?: string[];
}

/** The signed-in user's leagues. */
export const fetchLeagues = async (): Promise<LeagueSummary[]> => {
  const { leagues } = await request<{ leagues: LeagueSummary[] }>('/leagues');
  return leagues;
};

/** The league whose round opened the room, or null when the room is no round of the caller's leagues. */
export const fetchLeagueOfRoom = async (roomId: string): Promise<LeagueOfRoom | null> => {
  try {
    return await request<LeagueOfRoom>(`/leagues/by-room/${roomId}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
};

export const createLeague = async (body: CreateLeagueBody): Promise<LeagueDetail> => {
  const { league } = await request<{ league: LeagueDetail }>('/leagues', {
    method: 'POST',
    body,
  });
  return league;
};

export interface UpdateLeagueBody {
  name?: string;
  /** A field set to null clears it. */
  details?: Partial<LeagueDetails>;
}

export interface AddLeaguePlayerBody {
  name: string;
  kind?: LeaguePlayerKind;
  role?: PlayerRole | null;
}

export interface UpdateLeaguePlayerBody {
  name?: string;
  kind?: LeaguePlayerKind;
  role?: PlayerRole | null;
  position?: number;
}

export interface CreateRoundBody {
  rotatingPlayerIds?: string[];
}

export const fetchLeague = async (leagueId: string): Promise<LeagueDetail> => {
  const { league } = await request<{ league: LeagueDetail }>(`/leagues/${leagueId}`);
  return league;
};

export const updateLeague = async (
  leagueId: string,
  body: UpdateLeagueBody
): Promise<LeagueDetail> => {
  const { league } = await request<{ league: LeagueDetail }>(`/leagues/${leagueId}`, {
    method: 'PATCH',
    body,
  });
  return league;
};

export const addLeaguePlayer = async (
  leagueId: string,
  body: AddLeaguePlayerBody
): Promise<LeagueDetail> => {
  const { league } = await request<{ league: LeagueDetail }>(`/leagues/${leagueId}/players`, {
    method: 'POST',
    body,
  });
  return league;
};

export const updateLeaguePlayer = async (
  leagueId: string,
  playerId: string,
  body: UpdateLeaguePlayerBody
): Promise<LeagueDetail> => {
  const { league } = await request<{ league: LeagueDetail }>(
    `/leagues/${leagueId}/players/${playerId}`,
    { method: 'PATCH', body }
  );
  return league;
};

export const removeLeaguePlayer = async (leagueId: string, playerId: string): Promise<void> => {
  await request<void>(`/leagues/${leagueId}/players/${playerId}`, { method: 'DELETE' });
};

/** Deletes the league with its players, rounds and grades (204, no body). */
export const deleteLeague = async (leagueId: string): Promise<void> => {
  await request<void>(`/leagues/${leagueId}`, { method: 'DELETE' });
};

export const createRound = async (
  leagueId: string,
  body: CreateRoundBody
): Promise<LeagueRound> => {
  const { round } = await request<{ round: LeagueRound }>(`/leagues/${leagueId}/rounds`, {
    method: 'POST',
    body,
  });
  return round;
};

export const fetchLeagueRounds = async (leagueId: string): Promise<LeagueRound[]> => {
  const { rounds } = await request<{ rounds: LeagueRound[] }>(`/leagues/${leagueId}/rounds`);
  return rounds;
};

export interface ScoreChange {
  playerId: string;
  /** Null clears that player's grade, and with it their goals and assists. */
  valueTenths: number | null;
  /** The whole state of the row is sent: null means not recorded. */
  goals: number | null;
  assists: number | null;
}

export const fetchLeagueHistory = async (leagueId: string): Promise<LeagueHistory> =>
  request<LeagueHistory>(`/leagues/${leagueId}/history`);

export const saveRoundScores = async (
  leagueId: string,
  roundId: string,
  scores: ScoreChange[]
): Promise<LeagueHistoryRound> => {
  const { round } = await request<{ round: LeagueHistoryRound }>(
    `/leagues/${leagueId}/rounds/${roundId}/scores`,
    { method: 'PUT', body: { scores } }
  );
  return round;
};

/** The owner's read-only stats link: its token, or null while sharing is off. */
export const fetchLeagueShare = async (leagueId: string): Promise<LeagueShare> =>
  request<LeagueShare>(`/leagues/${leagueId}/share`);

/** Turns sharing on. Asking again returns the same token. */
export const enableLeagueShare = async (leagueId: string): Promise<LeagueShare> =>
  request<LeagueShare>(`/leagues/${leagueId}/share`, { method: 'POST' });

/** Turns sharing off: the old link stops working, and turning it on again makes a new one. */
export const disableLeagueShare = async (leagueId: string): Promise<void> =>
  request<void>(`/leagues/${leagueId}/share`, { method: 'DELETE' });

/** The public stats of the league that has this token. Needs no sign-in, only the anonymous session. */
export const fetchSharedLeague = async (token: string): Promise<SharedLeagueStats> =>
  request<SharedLeagueStats>(`/shared/leagues/${encodeURIComponent(token)}`);
