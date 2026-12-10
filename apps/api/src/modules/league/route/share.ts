import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '@core/http/index.js';
import { validate } from '@core/validation/index.js';
import type { LeagueShareController } from '@modules/league/controller/share.js';

const leagueParams = z.object({ leagueId: z.string().regex(/^[A-Za-z0-9]{21}$/) });
// Not format-checked on purpose: a malformed token is just a token nobody has, so it is the same 404.
const tokenParams = z.object({ token: z.string().min(1).max(200) });

const SHARE_PATHS = ['/:leagueId/share'];

/** The flag check for the owner routes. Call it before the league sign-in middleware, so a disabled feature stays a 404. */
export const registerShareGate = (app: Hono<AppEnv>, controller: LeagueShareController): void => {
  for (const path of SHARE_PATHS) app.use(path, controller.requireEnabled);
};

/** Adds the owner's link routes to the league app, after its flag and sign-in middleware. */
export const registerShareRoutes = (app: Hono<AppEnv>, controller: LeagueShareController): void => {
  // GET /api/v1/leagues/:leagueId/share: { token } (null while off)
  app.get('/:leagueId/share', validate('param', leagueParams), (c) => controller.get(c));
  // POST /api/v1/leagues/:leagueId/share: turns it on, keeps an existing token -> { token }
  app.post('/:leagueId/share', validate('param', leagueParams), (c) => controller.enable(c));
  // DELETE /api/v1/leagues/:leagueId/share: revokes, 204; turning it on again gives a new token
  app.delete('/:leagueId/share', validate('param', leagueParams), (c) => controller.disable(c));
};

/**
 * The public stats read (ADR 20261210-046). Mounted at /api/v1/shared. It needs the anonymous session cookie like
 * every API call, not a signed-in user, and it answers 404 for an unknown or revoked token and while a flag is off.
 */
export const sharedLeagueRoutes = (controller: LeagueShareController): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();
  app.use('*', controller.requireEnabled);
  // A revoked link must stop at once, so no cache may keep an answer.
  app.use('*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
  });
  // GET /api/v1/shared/leagues/:token: SharedLeagueStats
  app.get('/leagues/:token', validate('param', tokenParams), (c) => controller.readShared(c));
  return app;
};
