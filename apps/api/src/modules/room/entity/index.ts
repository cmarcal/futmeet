import type { DetailsColumns } from '@core/framework/d1/details.js';

import type { PlayerRole, RoomDetails } from '@futmeet/shared/types';

export type { Player, Room, RoomDetails } from '@futmeet/shared/types';

/** Row as D1 returns it: priority is 0 or 1, created_at is ISO 8601 text. */
export interface RoomPlayerRow {
  id: string;
  room_id: string;
  name: string;
  priority: number;
  notes: string | null;
  role: string | null;
  position: number;
  created_at: string;
}

export interface RoomRow extends DetailsColumns {
  id: string;
  created_at: string;
  /** Id of the game started from this room; absent on rows from INSERT RETURNING. */
  game_id?: string | null;
}

/** A room created together with its players and details in one batch. The date stays empty. */
export interface NewRoom {
  /** In list order; the first one gets position 0. */
  players: {
    name: string;
    role: PlayerRole | null;
    ratingTenths?: number | null;
    /** Starred from the start; the same star a person sets in the waiting room. Defaults to false. */
    priority?: boolean;
  }[];
  details: Omit<RoomDetails, 'date'>;
}

export interface CreatedRoom {
  roomId: string;
  /** Same order as `NewRoom.players`. */
  playerIds: string[];
}
