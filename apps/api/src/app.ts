import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { AppConfig } from '@core/config/index.js';
import { createErrorHandler, notFoundHandler, type ErrorReporter } from '@core/error/index.js';
import { registerHealthRoutes, type ReadinessCheck } from '@core/health/index.js';
import type { AppEnv } from '@core/http/index.js';
import type { Logger } from '@core/logger/index.js';
import { requestContext } from '@core/request-id/index.js';
import { registerSecurity } from '@core/security/index.js';
import { createRateLimiters, type RateLimitBindings } from '@core/security/rate-limit.js';
import { roomRoutes } from '@modules/room/route/index.js';
import { gameRoutes } from '@modules/game/route/index.js';
import type { RoomController } from '@modules/room/controller/index.js';
import { flagRoutes } from '@modules/flags/route/index.js';
import { authRoutes } from '@modules/auth/route/index.js';
import { leagueRoutes } from '@modules/league/route/index.js';
import type { LeagueController } from '@modules/league/controller/index.js';
import type { LeagueRoundController } from '@modules/league/controller/rounds.js';
import type { LeagueScoreController } from '@modules/league/controller/scores.js';
import type { LeagueShareController } from '@modules/league/controller/share.js';
import { sharedLeagueRoutes } from '@modules/league/route/share.js';
import type { AuthController } from '@modules/auth/controller/index.js';
import type { GameController } from '@modules/game/controller/index.js';
import type { FlagController } from '@modules/flags/controller/index.js';

const MAX_BODY_BYTES = 1024 * 1024;

export interface AppDeps {
  config: AppConfig;
  logger: Logger;
  roomController: RoomController;
  gameController: GameController;
  flagController: FlagController;
  authController: AuthController;
  leagueController: LeagueController;
  leagueRoundController: LeagueRoundController;
  leagueScoreController: LeagueScoreController;
  leagueShareController: LeagueShareController;
  /** Resolves when the database answers; backs GET /ready. */
  readiness: ReadinessCheck;
  /** Workers Rate Limiting bindings (or the Node in-memory fake). A missing one fails open with a warning, except in production and preview where it is a config error. */
  rateLimits: RateLimitBindings;
  /** Called for unexpected 500s only. The Worker passes Sentry's captureException; the Node entry passes nothing. */
  reportError?: ErrorReporter;
}

/** Builds the HTTP app. No I/O, no listening, no process signals: the Node and Worker entries own those. */
export const createApp = (deps: AppDeps): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();
  const limiters = createRateLimiters(deps.config, deps.rateLimits, deps.logger);

  app.use('*', requestContext(deps.logger));
  app.onError(createErrorHandler(deps.logger, deps.reportError));
  app.notFound(notFoundHandler);
  registerSecurity(app, deps.config, limiters);
  // The API has always capped bodies at 1 MiB (the old Fastify default); keep that cap so oversized JSON is rejected before it is buffered.
  app.use(
    '*',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) => c.json({ code: 'PAYLOAD_TOO_LARGE', message: 'Request body too large' }, 413),
    })
  );

  // /health liveness, /ready readiness
  registerHealthRoutes(app, deps.readiness, deps.logger);

  app.route('/api/v1/rooms', roomRoutes(deps.roomController, limiters.create));
  app.route('/api/v1/games', gameRoutes(deps.gameController));
  app.route('/api/v1/flags', flagRoutes(deps.flagController));
  app.route('/api/v1/auth', authRoutes(deps.authController));
  app.route(
    '/api/v1/leagues',
    leagueRoutes(
      deps.leagueController,
      limiters.create,
      deps.leagueRoundController,
      deps.leagueScoreController,
      deps.leagueShareController
    )
  );
  app.route('/api/v1/shared', sharedLeagueRoutes(deps.leagueShareController));

  return app;
};
