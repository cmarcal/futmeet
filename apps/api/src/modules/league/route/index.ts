import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '@core/http/index.js';
import { validate } from '@core/validation/index.js';
import type { LeagueController } from '@modules/league/controller/index.js';

export const MAX_LEAGUE_PLAYERS = 30;

/** Blank lines go, the rest is trimmed; the limits apply to what is left. Duplicates are the database's call (409). */
const playersSchema = z
  .array(z.string().max(200))
  .transform((names) => names.map((name) => name.trim()).filter((name) => name !== ''))
  .pipe(z.array(z.string().min(1).max(50)).max(MAX_LEAGUE_PLAYERS));

export const createLeagueBodySchema = z.object({
  name: z.string().trim().min(1).max(60),
  players: playersSchema.default([]),
});

const leagueParams = z.object({ leagueId: z.string().regex(/^[A-Za-z0-9]{21}$/) });

/** Owner-only leagues (ADR 20261207-042). Every route answers 404 while the `league` flag is off and 401 without a signed-in user. */
export const leagueRoutes = (
  controller: LeagueController,
  createLimit: MiddlewareHandler<AppEnv>
): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();

  app.use('*', controller.requireEnabled);
  app.use('*', controller.requireUser);

  // POST /api/v1/leagues: { league } with the regular players, 201
  app.post('/', createLimit, validate('json', createLeagueBodySchema), (c) => controller.create(c));
  // GET /api/v1/leagues: { leagues } of the caller, newest first
  app.get('/', (c) => controller.list(c));
  // GET /api/v1/leagues/:leagueId: { league }, 404 when it is not the caller's
  app.get('/:leagueId', validate('param', leagueParams), (c) => controller.get(c));

  return app;
};
