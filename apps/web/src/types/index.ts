import type { Player } from '@futmeet/shared/types';

export type {
  CostType,
  Game,
  GameStatus,
  Player,
  Room,
  RoomCost,
  RoomDetails,
  ServerGameStatus,
  Team,
} from '@futmeet/shared/types';

export interface PlayerListActions {
  players: Player[];
  addPlayer: (name: string) => void;
  removePlayer: (playerId: string) => void;
  togglePriority: (playerId: string) => void;
  reorderPlayers: (fromIndex: number, toIndex: number) => void;
}
