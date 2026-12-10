import { describe, it, expect } from 'vitest';
import { RoomController } from '@modules/room/controller/index.js';
import { GameController } from '@modules/game/controller/index.js';
import { FlagController } from '@modules/flags/controller/index.js';
import { AuthController } from '@modules/auth/controller/index.js';
import { LeagueController } from '@modules/league/controller/index.js';
import { LeagueScoreController } from '@modules/league/controller/scores.js';
import { LeagueShareController } from '@modules/league/controller/share.js';
import { LeagueRoundController } from '@modules/league/controller/rounds.js';
import type { AppConfig } from '@core/config/index.js';
import { composeControllers } from '../composition.js';

describe('composeControllers', () => {
  const config = {
    environment: 'test',
    sessionSecret: 'a'.repeat(32),
    google: undefined,
  } as unknown as AppConfig;

  it('wires room, game, flag, auth and league controllers from one database', () => {
    const db = { prepare: () => undefined, batch: () => undefined } as never;
    const {
      roomController,
      gameController,
      flagController,
      authController,
      leagueController,
      leagueRoundController,
      leagueScoreController,
      leagueShareController,
    } = composeControllers(db, config);
    expect(authController).toBeInstanceOf(AuthController);
    expect(roomController).toBeInstanceOf(RoomController);
    expect(gameController).toBeInstanceOf(GameController);
    expect(flagController).toBeInstanceOf(FlagController);
    expect(leagueController).toBeInstanceOf(LeagueController);
    expect(leagueRoundController).toBeInstanceOf(LeagueRoundController);
    expect(leagueScoreController).toBeInstanceOf(LeagueScoreController);
    expect(leagueShareController).toBeInstanceOf(LeagueShareController);
  });

  it('builds the auth controller when the Google client is configured', () => {
    const db = { prepare: () => undefined, batch: () => undefined } as never;
    const withGoogle = {
      ...config,
      google: { clientId: 'id', clientSecret: 'secret', redirectUri: 'https://x.test/cb' },
    } as unknown as AppConfig;
    expect(composeControllers(db, withGoogle).authController).toBeInstanceOf(AuthController);
  });
});
