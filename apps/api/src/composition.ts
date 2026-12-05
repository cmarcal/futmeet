import type { Db } from '@core/framework/d1/index.js';
import { RoomRepository } from '@modules/room/repository/index.js';
import { RoomService } from '@modules/room/service/index.js';
import { RoomController } from '@modules/room/controller/index.js';
import { GameRepository } from '@modules/game/repository/index.js';
import { GameService } from '@modules/game/service/index.js';
import { GameController } from '@modules/game/controller/index.js';
import { FlagRepository } from '@modules/flags/repository/index.js';
import { FlagService } from '@modules/flags/service/index.js';
import { FlagController } from '@modules/flags/controller/index.js';

/** Composition root: repositories → services → controllers, wired by hand. Shared by the Node and Worker entries. */
export const composeControllers = (
  db: Db
): {
  roomController: RoomController;
  gameController: GameController;
  flagController: FlagController;
} => {
  const roomRepository = new RoomRepository(db);
  const gameRepository = new GameRepository(db);
  const roomService = new RoomService(roomRepository, gameRepository);
  const gameService = new GameService(gameRepository);

  return {
    roomController: new RoomController(roomService),
    gameController: new GameController(gameService),
    flagController: new FlagController(new FlagService(new FlagRepository(db))),
  };
};
