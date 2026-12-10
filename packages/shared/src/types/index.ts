// GameStatus: 'sorting' is frontend-only transient state; backend only stores 'setup' | 'complete'
export type GameStatus = 'setup' | 'sorting' | 'complete';
export type ServerGameStatus = 'setup' | 'complete';

/** Optional position of a player. A player without one has no `role`. */
export type PlayerRole = 'goalkeeper' | 'defender' | 'midfielder' | 'attacker';

/** The roles in display order. Goalkeepers come first and are never balanced into a team. */
export const PLAYER_ROLES: readonly PlayerRole[] = [
  'goalkeeper',
  'defender',
  'midfielder',
  'attacker',
];

export interface Player {
  id: string; // UUID (crypto.randomUUID())
  name: string;
  timestamp: Date;
  priority: boolean;
  notes?: string;
  role?: PlayerRole;
}

export interface Team {
  id: string; // UUID
  name: string;
  players: Player[];
}

/** Optional match details. Every field is null when the host left it empty. */
export interface RoomDetails {
  date: string | null; // YYYY-MM-DD, the local date the host typed
  time: string | null; // HH:mm, the local time the host typed
  placeName: string | null;
  mapUrl: string | null; // address as free text, or an https map link
  costPerPlayerCents: number | null; // BRL cents, price per player; informational only
  maxPlayers: number | null; // vagas: spots in the game, 2 to 100; null means no limit
}

export interface Room {
  id: string; // nanoid 21-char alphanumeric
  players: Player[];
  createdAt: Date;
  gameId: string | null; // set once the room was started
  details: RoomDetails;
}

export interface Game {
  id: string; // nanoid 21-char alphanumeric
  roomId: string | null;
  players: Player[];
  teamCount: number;
  gameStatus: ServerGameStatus;
  teams: Team[];
  createdAt: Date;
  details: RoomDetails; // read from the room the game came from; all null without a room
}

/** Flag states by name, as GET /api/v1/flags returns them. A name that is absent is off. */
export type FeatureFlags = Record<string, boolean>;

/**
 * The flags the app knows. To add one, list its name here and set it with `npm run flag:set`
 * (see the README). Names are lowercase with hyphens, and public: never put a secret in one.
 */
export const FLAG_NAMES: readonly string[] = [
  'auth',
  'league',
  'league-scores',
  'league-balanced-draw',
];

export type LeaguePlayerKind = 'regular' | 'rotating';

export interface LeaguePlayer {
  id: string;
  name: string;
  kind: LeaguePlayerKind;
  role: PlayerRole | null;
  position: number;
}

/** Optional match details a league hands to every room it opens. Null when not set. */
export interface LeagueDetails {
  placeName: string | null;
  mapUrl: string | null;
  playTime: string | null; // HH:MM, the local time
  costPerPlayerCents: number | null; // BRL cents, informational only
  maxPlayers: number | null;
}

/** One row of GET /api/v1/leagues. */
export interface LeagueSummary {
  id: string;
  name: string;
  createdAt: string; // ISO 8601 UTC
  playerCount: number;
  placeName: string | null;
}

export interface LeagueDetail {
  id: string;
  name: string;
  createdAt: string; // ISO 8601 UTC
  players: LeaguePlayer[];
  details: LeagueDetails;
}

/** One round of a league: the waiting room it opened. */
export interface LeagueRound {
  id: string;
  number: number;
  roomId: string;
  createdAt: string; // ISO 8601 UTC
}

/** The league whose round opened a room, as the owner sees it. */
export interface LeagueOfRoom {
  leagueId: string;
}

/** One grade a round gave a regular player. valueTenths is an integer from 0 to 100 (7.5 is 75). */
export interface LeagueScore {
  playerId: string;
  valueTenths: number;
  /** Goals the owner recorded for the round; null means not recorded, which is not zero. */
  goals: number | null;
  /** Assists the owner recorded for the round; null means not recorded. */
  assists: number | null;
}

/** The best grade of a round and every player who got it. */
export interface LeagueBestOfWeek {
  playerIds: string[];
  valueTenths: number;
}

/** One round of GET /api/v1/leagues/:id/history, with its grades. */
export interface LeagueHistoryRound extends LeagueRound {
  /** League players (regular and rotating) who played the round, in roster order. */
  playerIds: string[];
  scores: LeagueScore[];
  bestOfWeek: LeagueBestOfWeek | null;
}

/** A regular player's average over the rounds that graded them. */
export interface LeaguePlayerAverage {
  playerId: string;
  averageTenths: number;
  rounds: number;
}

/**
 * A regular player's totals. goalRounds and assistRounds count only the rounds where the number was recorded,
 * so goals per game is goals / goalRounds; played counts every round the player was in.
 */
export interface LeaguePlayerStats {
  playerId: string;
  goals: number;
  assists: number;
  goalRounds: number;
  assistRounds: number;
  played: number;
}

/** GET /api/v1/leagues/:id/history: rounds newest first, averages best first, stats in roster order. */
export interface LeagueHistory {
  rounds: LeagueHistoryRound[];
  averages: LeaguePlayerAverage[];
  stats: LeaguePlayerStats[];
}
