import type { DetailsColumns } from '@core/framework/d1/details.js';

export type { Player, Team, Game, ServerGameStatus } from '@futmeet/shared/types';

/** Detail columns come from the game's room (LEFT JOIN); absent on rows that were not joined. */
export interface GameRow extends DetailsColumns {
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
  priority: number;
  notes: string | null;
  role: string | null;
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
