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

/** A round: the ordinary room it opened and its number in the league, counted from 1. */
export interface LeagueRound {
  id: string;
  number: number;
  roomId: string;
  createdAt: string;
}

export interface LeagueRoundRow {
  id: string;
  round_number: number;
  room_id: string;
  created_at: string;
}

export type LeaguePlayerRole = 'goalkeeper' | 'defender' | 'midfielder' | 'attacker';

/** A roster player that a new round copies into its room. */
export interface RosterPlayerRow {
  id: string;
  name: string;
  kind: LeaguePlayerKind;
  role: LeaguePlayerRole | null;
}

/** The league details and the players a new round copies, in roster order. */
export interface RoundRoster {
  details: LeagueDetails;
  players: RosterPlayerRow[];
  /** Average in tenths per regular player that has one. Empty unless the caller asked for the averages. */
  averages: Map<string, number>;
}

/** What the league module needs from the room module. `composition.ts` implements it. */
export interface RoomPort {
  /** Creates a public room with these players in this order and these details. `playerIds` follows `players`. */
  createRoomWithPlayers(input: {
    players: {
      name: string;
      role: LeaguePlayerRole | null;
      ratingTenths: number | null;
      /** True for a regular player: the room starts them with the priority star. */
      priority: boolean;
    }[];
    details: LeagueDetails;
  }): Promise<{ roomId: string; playerIds: string[] }>;
}

/** One grade: tenths of a point, an integer from 0 to 100. A player without a row has no grade. */
export interface LeagueScore {
  playerId: string;
  valueTenths: number;
  /** Goals the owner recorded for the round; null when not recorded (ADR 20261210-045). */
  goals: number | null;
  /** Assists the owner recorded for the round; null when not recorded. */
  assists: number | null;
}

/** One entry of a score write: a null value deletes the player's grade for the round. */
export interface LeagueScoreInput {
  playerId: string;
  valueTenths: number | null;
  goals: number | null;
  assists: number | null;
}

export interface LeagueBestOfWeek {
  playerIds: string[];
  valueTenths: number;
}

/** A round with its grades; `scores` follows the roster order and `bestOfWeek` is null without grades. */
export interface HistoryRound extends LeagueRound {
  /** League players (regular and rotating) who played the round, in roster order. */
  playerIds: string[];
  scores: LeagueScore[];
  bestOfWeek: LeagueBestOfWeek | null;
}

/** Mean of a regular player's grades over the rounds that have one, in tenths rounded half up. */
export interface PlayerAverage {
  playerId: string;
  averageTenths: number;
  rounds: number;
}

/**
 * Totals of a regular player, computed on read. `goalRounds` and `assistRounds` count only the rounds where
 * the number was recorded (not NULL), so a goals-per-game average ignores rounds nobody typed (ADR 20261210-045).
 * `played` counts the rounds the player was in, graded or not.
 */
export interface PlayerStats {
  playerId: string;
  goals: number;
  assists: number;
  goalRounds: number;
  assistRounds: number;
  played: number;
}

export interface LeagueHistory {
  rounds: HistoryRound[];
  averages: PlayerAverage[];
  stats: PlayerStats[];
}

export interface LeagueScoreRow {
  round_id: string;
  player_id: string;
  value_tenths: number;
  goals: number | null;
  assists: number | null;
}

export interface LeagueRoundPlayerRow {
  round_id: string;
  player_id: string;
}

export interface PlayerStatsRow {
  player_id: string;
  goals: number;
  assists: number;
  goal_rounds: number;
  assist_rounds: number;
  played: number;
}

export interface PlayerAverageRow {
  player_id: string;
  average_tenths: number;
  rounds: number;
}
