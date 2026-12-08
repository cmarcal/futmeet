import type { PlayerRole } from '@futmeet/shared/types';

export type LeaguePlayerKind = 'regular' | 'rotating';

/** Rows as D1 returns them. */
export interface LeagueRow {
  id: string;
  owner_user_id: string;
  name: string;
  place_name: string | null;
  map_url: string | null;
  play_time: string | null;
  cost_per_player_cents: number | null;
  max_players: number | null;
  created_at: string;
}

export interface LeaguePlayerRow {
  id: string;
  league_id: string;
  name: string;
  kind: LeaguePlayerKind;
  role: PlayerRole | null;
  position: number;
  created_at: string;
}

export interface LeagueSummaryRow {
  id: string;
  name: string;
  place_name: string | null;
  created_at: string;
  player_count: number;
}

export interface LeaguePlayer {
  id: string;
  name: string;
  kind: LeaguePlayerKind;
  role: PlayerRole | null;
  position: number;
}

export interface LeagueSummary {
  id: string;
  name: string;
  placeName: string | null;
  createdAt: string;
  playerCount: number;
}

/** Optional match details of the league, like a room's. No date: it belongs to the room of each round. */
export interface LeagueDetails {
  placeName: string | null;
  mapUrl: string | null;
  playTime: string | null;
  costPerPlayerCents: number | null;
  maxPlayers: number | null;
}

export const NO_LEAGUE_DETAILS: LeagueDetails = {
  placeName: null,
  mapUrl: null,
  playTime: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

export interface LeagueDetail {
  id: string;
  name: string;
  createdAt: string;
  details: LeagueDetails;
  /** Ordered by position. */
  players: LeaguePlayer[];
}

/** A league holds at most this many players, counting rotating ones. */
export const MAX_LEAGUE_ROSTER = 60;

/** Fields of a league player a PATCH may change; an absent key stays as it is, role null clears it. */
export interface LeaguePlayerPatch {
  name?: string;
  kind?: LeaguePlayerKind;
  role?: PlayerRole | null;
  position?: number;
}

/** Fields of a league a PATCH may change; an absent key stays as it is, a details key set to null clears it. */
export interface LeaguePatch {
  name?: string;
  details?: Partial<LeagueDetails>;
}
