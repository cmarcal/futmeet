export type { Player, Team, Game, ServerGameStatus } from '@futmeet/shared/types';

export interface GameRow {
  id: string;
  room_id: string | null;
  team_count: number;
  game_status: 'setup' | 'complete';
  created_at: string;
}

export interface GamePlayerRow {
  id: string;
  game_id: string;
  name: string;
  /** 0 or 1, as stored in SQLite. */
  priority: number;
  notes: string | null;
  position: number;
  created_at: string;
}

export interface TeamRow {
  id: string;
  game_id: string;
  name: string;
  position: number;
}

export interface TeamPlayerRow {
  team_id: string;
  game_player_id: string;
}
