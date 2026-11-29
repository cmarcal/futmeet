export type { Player, Room } from '@futmeet/shared/types';

export interface RoomPlayerRow {
  id: string;
  room_id: string;
  name: string;
  /** 0 or 1, as stored in SQLite. */
  priority: number;
  notes: string | null;
  position: number;
  created_at: string;
}

export interface RoomRow {
  id: string;
  created_at: string;
}
