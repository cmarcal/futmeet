import type { Player, PlayerRole } from '@futmeet/shared/types';

export type {
  Game,
  GameStatus,
  Player,
  PlayerRole,
  Room,
  RoomDetails,
  ServerGameStatus,
  Team,
} from '@futmeet/shared/types';

export interface PlayerListActions {
  players: Player[];
  addPlayer: (name: string, role?: PlayerRole) => void;
  removePlayer: (playerId: string) => void;
  togglePriority: (playerId: string) => void;
  setRole: (playerId: string, role: PlayerRole | null) => void;
  reorderPlayers: (fromIndex: number, toIndex: number) => void;
}
