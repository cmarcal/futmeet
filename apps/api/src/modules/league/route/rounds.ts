import type { Hono, MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { roomParamsSchema } from '@futmeet/shared/schemas';
import type { AppEnv } from '@core/http/index.js';
import { validate } from '@core/validation/index.js';
import type { LeagueRoundController } from '@modules/league/controller/rounds.js';

export const MAX_ROTATING_PER_ROUND = 60;

export const createRoundBodySchema = z.object({
  rotatingPlayerIds: z.array(z.uuid()).max(MAX_ROTATING_PER_ROUND).default([]),
});

const roundLeagueParams = z.object({ leagueId: z.string().regex(/^[A-Za-z0-9]{21}$/) });

/** Registered before `/:leagueId`: asks which league, if any, opened a room. */
export const registerRoomLookupRoute = (
  app: Hono<AppEnv>,
  controller: LeagueRoundController
): void => {
  // GET /api/v1/leagues/by-room/:roomId: { leagueId }, 404 when the room is no round of the caller's leagues
  app.get('/by-room/:roomId', validate('param', roomParamsSchema), (c) =>
    controller.leagueOfRoom(c)
  );
};

/** Adds the round routes to the league app, after its flag and sign-in middleware. */
export const registerRoundRoutes = (
  app: Hono<AppEnv>,
  controller: LeagueRoundController,
  createLimit: MiddlewareHandler<AppEnv>
): void => {
  // POST /api/v1/leagues/:leagueId/rounds: { round }, 201. Opens an ordinary room.
  app.post(
    '/:leagueId/rounds',
    createLimit,
    validate('param', roundLeagueParams),
    validate('json', createRoundBodySchema),
    (c) => controller.create(c)
  );
  // GET /api/v1/leagues/:leagueId/rounds: { rounds }, newest first
  app.get('/:leagueId/rounds', validate('param', roundLeagueParams), (c) => controller.list(c));
};
