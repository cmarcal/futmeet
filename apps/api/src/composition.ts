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
import { AuthRepository } from '@modules/auth/repository/index.js';
import { AuthService } from '@modules/auth/service/index.js';
import { AuthController } from '@modules/auth/controller/index.js';
import { LeagueRepository } from '@modules/league/repository/index.js';
import { LeagueService } from '@modules/league/service/index.js';
import { LeagueController } from '@modules/league/controller/index.js';
import { createGoogleProvider } from '@core/auth/google.js';
import type { AppConfig } from '@core/config/index.js';
import { isSecureCookieEnv } from '@core/security/session.js';

/** Composition root: repositories → services → controllers, wired by hand. Shared by the Node and Worker entries. */
export const composeControllers = (
  db: Db,
  config: AppConfig
): {
  roomController: RoomController;
  gameController: GameController;
  flagController: FlagController;
  authController: AuthController;
  leagueController: LeagueController;
} => {
  const roomRepository = new RoomRepository(db);
  const gameRepository = new GameRepository(db);
  const roomService = new RoomService(roomRepository, gameRepository);
  const gameService = new GameService(gameRepository);
  const flagService = new FlagService(new FlagRepository(db));
  const authService = new AuthService(
    new AuthRepository(db),
    flagService,
    config.google ? createGoogleProvider(config.google) : undefined
  );

  const authController = new AuthController(authService, {
    sessionSecret: config.sessionSecret,
    secure: isSecureCookieEnv(config.environment),
  });

  return {
    roomController: new RoomController(roomService),
    gameController: new GameController(gameService),
    flagController: new FlagController(flagService),
    authController,
    leagueController: new LeagueController(
      new LeagueService(new LeagueRepository(db), flagService),
      authController
    ),
  };
};
