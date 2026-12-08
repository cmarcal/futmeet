import type { LeagueDetail, LeagueSummary } from '@futmeet/shared/types';
import { request } from './client';

export interface CreateLeagueBody {
  name: string;
  players?: string[];
}

/** The signed-in user's leagues. */
export const fetchLeagues = async (): Promise<LeagueSummary[]> => {
  const { leagues } = await request<{ leagues: LeagueSummary[] }>('/leagues');
  return leagues;
};

export const createLeague = async (body: CreateLeagueBody): Promise<LeagueDetail> => {
  const { league } = await request<{ league: LeagueDetail }>('/leagues', {
    method: 'POST',
    body,
  });
  return league;
};
