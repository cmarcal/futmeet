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
import { LeagueRoundRepository } from '@modules/league/repository/rounds.js';
import { LeagueRoundService } from '@modules/league/service/rounds.js';
import { LeagueRoundController } from '@modules/league/controller/rounds.js';
import { LeagueScoreRepository } from '@modules/league/repository/scores.js';
import { LeagueScoreService } from '@modules/league/service/scores.js';
import { LeagueScoreController } from '@modules/league/controller/scores.js';
import { LeagueShareRepository } from '@modules/league/repository/share.js';
import { LeagueShareService } from '@modules/league/service/share.js';
import { LeagueShareController } from '@modules/league/controller/share.js';
import type { RoomPort } from '@modules/league/entity/index.js';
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
  leagueRoundController: LeagueRoundController;
  leagueScoreController: LeagueScoreController;
  leagueShareController: LeagueShareController;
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

  // The league asks the room service for a round's room. The room never sees the league.
  const roomPort: RoomPort = {
    createRoomWithPlayers: ({ players, details }) =>
      roomService.createRoomWithPlayers({
        players,
        details: {
          time: details.playTime,
          placeName: details.placeName,
          mapUrl: details.mapUrl,
          costPerPlayerCents: details.costPerPlayerCents,
          maxPlayers: details.maxPlayers,
        },
      }),
  };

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
    leagueRoundController: new LeagueRoundController(
      new LeagueRoundService(new LeagueRoundRepository(db), roomPort, flagService)
    ),
    leagueScoreController: new LeagueScoreController(
      new LeagueScoreService(new LeagueScoreRepository(db), flagService)
    ),
    leagueShareController: new LeagueShareController(
      new LeagueShareService(new LeagueShareRepository(db), flagService)
    ),
  };
};
