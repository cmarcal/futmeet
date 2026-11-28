import type { DbPool } from '@core/framework/postgres/index.js';
import { RoomRepository } from '@modules/room/repository/index.js';
import { RoomService } from '@modules/room/service/index.js';
import { RoomController } from '@modules/room/controller/index.js';
import { GameRepository } from '@modules/game/repository/index.js';
import { GameService } from '@modules/game/service/index.js';
import { GameController } from '@modules/game/controller/index.js';

/** Composition root: repositories → services → controllers, wired by hand. Shared by the Node and Worker entries. */
export const composeControllers = (
  db: DbPool
): { roomController: RoomController; gameController: GameController } => {
  const roomRepository = new RoomRepository(db);
  const gameRepository = new GameRepository(db);
  const roomService = new RoomService(roomRepository, gameRepository);
  const gameService = new GameService(gameRepository);

  return {
    roomController: new RoomController(roomService),
    gameController: new GameController(gameService),
  };
};
