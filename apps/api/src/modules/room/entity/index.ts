export type { Player, Room } from '@futmeet/shared/types';

/** Row as D1 returns it: priority is 0 or 1, created_at is ISO 8601 text. */
export interface RoomPlayerRow {
  id: string;
  room_id: string;
  name: string;
  priority: number;
  notes: string | null;
  position: number;
  created_at: string;
}

export interface RoomRow {
  id: string;
  created_at: string;
  /** Id of the game started from this room; absent on rows from INSERT RETURNING. */
  game_id?: string | null;
}
