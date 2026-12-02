// GameStatus: 'sorting' is frontend-only transient state; backend only stores 'setup' | 'complete'
export type GameStatus = 'setup' | 'sorting' | 'complete';
export type ServerGameStatus = 'setup' | 'complete';

export interface Player {
  id: string; // UUID (crypto.randomUUID())
  name: string;
  timestamp: Date;
  priority: boolean;
  notes?: string;
}

export interface Team {
  id: string; // UUID
  name: string;
  players: Player[];
}

export type CostType = 'total' | 'per_player';

/** Cost the host typed, in BRL cents. `type` says whether `amountCents` is the total or the price per player. */
export interface RoomCost {
  amountCents: number;
  type: CostType;
}

/** Optional match details. Every field is null when the host left it empty. */
export interface RoomDetails {
  date: string | null; // YYYY-MM-DD, the local date the host typed
  time: string | null; // HH:mm, the local time the host typed
  placeName: string | null;
  mapUrl: string | null; // address as free text, or an https map link
  cost: RoomCost | null;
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
