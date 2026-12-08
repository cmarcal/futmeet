export type LeaguePlayerKind = 'regular' | 'rotating';

/** Rows as D1 returns them. */
export interface LeagueRow {
  id: string;
  owner_user_id: string;
  name: string;
  created_at: string;
}

export interface LeaguePlayerRow {
  id: string;
  league_id: string;
  name: string;
  kind: LeaguePlayerKind;
  position: number;
  created_at: string;
}

export interface LeagueSummaryRow {
  id: string;
  name: string;
  created_at: string;
  player_count: number;
}

export interface LeaguePlayer {
  id: string;
  name: string;
  kind: LeaguePlayerKind;
  position: number;
}

export interface LeagueSummary {
  id: string;
  name: string;
  createdAt: string;
  playerCount: number;
}

export interface LeagueDetail {
  id: string;
  name: string;
  createdAt: string;
  /** Ordered by position. */
  players: LeaguePlayer[];
}
