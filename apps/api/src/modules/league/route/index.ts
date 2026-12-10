import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import {
  costPerPlayerCentsSchema,
  playerRoleSchema,
  mapUrlSchema,
  maxPlayersSchema,
  placeNameSchema,
  timeSchema,
} from '@futmeet/shared/schemas';
import type { AppEnv } from '@core/http/index.js';
import { validate } from '@core/validation/index.js';
import { NO_LEAGUE_DETAILS } from '@modules/league/entity/index.js';
import type { LeagueController } from '@modules/league/controller/index.js';
import type { LeagueRoundController } from '@modules/league/controller/rounds.js';
import type { LeagueScoreController } from '@modules/league/controller/scores.js';
import { registerRoomLookupRoute, registerRoundRoutes } from '@modules/league/route/rounds.js';
import { registerScoreGate, registerScoreRoutes } from '@modules/league/route/scores.js';
import type { LeagueShareController } from '@modules/league/controller/share.js';
import { registerShareGate, registerShareRoutes } from '@modules/league/route/share.js';

export const MAX_LEAGUE_PLAYERS = 30;

/** Blank lines go, the rest is trimmed; the limits apply to what is left. Duplicates are the database's call (409). */
const playersSchema = z
  .array(z.string().max(200))
  .transform((names) => names.map((name) => name.trim()).filter((name) => name !== ''))
  .pipe(z.array(z.string().min(1).max(50)).max(MAX_LEAGUE_PLAYERS));

/** Each field is optional and null means none; a missing field is stored as null. Same rules as the room details. */
const detailsSchema = z
  .object({
    placeName: placeNameSchema.nullable().optional(),
    mapUrl: mapUrlSchema.nullable().optional(),
    playTime: timeSchema.nullable().optional(),
    costPerPlayerCents: costPerPlayerCentsSchema.nullable().optional(),
    maxPlayers: maxPlayersSchema.nullable().optional(),
  })
  .transform((d) => ({
    placeName: d.placeName ?? null,
    mapUrl: d.mapUrl ?? null,
    playTime: d.playTime ?? null,
    costPerPlayerCents: d.costPerPlayerCents ?? null,
    maxPlayers: d.maxPlayers ?? null,
  }));

export const createLeagueBodySchema = z.object({
  name: z.string().trim().min(1).max(60),
  players: playersSchema.default([]),
  details: detailsSchema.default(NO_LEAGUE_DETAILS),
});

const leagueIdSchema = z.string().regex(/^[A-Za-z0-9]{21}$/);
const leagueParams = z.object({ leagueId: leagueIdSchema });
const leaguePlayerParams = z.object({ leagueId: leagueIdSchema, playerId: z.string().uuid() });

const playerNameSchema = z.string().trim().min(1).max(50);
const playerKindSchema = z.enum(['regular', 'rotating']);

/** Same field rules as the create; a key left out is not touched and null clears it. */
const detailsPatchSchema = z.object({
  placeName: placeNameSchema.nullable().optional(),
  mapUrl: mapUrlSchema.nullable().optional(),
  playTime: timeSchema.nullable().optional(),
  costPerPlayerCents: costPerPlayerCentsSchema.nullable().optional(),
  maxPlayers: maxPlayersSchema.nullable().optional(),
});

export const updateLeagueBodySchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    details: detailsPatchSchema.optional(),
  })
  .refine(
    (body) =>
      body.name !== undefined ||
      Object.values(body.details ?? {}).some((value) => value !== undefined),
    { message: 'needs a name or at least one detail' }
  );

export const addLeaguePlayerBodySchema = z.object({
  name: playerNameSchema,
  kind: playerKindSchema.default('regular'),
  role: playerRoleSchema.nullable().default(null),
});

export const updateLeaguePlayerBodySchema = z
  .object({
    name: playerNameSchema.optional(),
    kind: playerKindSchema.optional(),
    role: playerRoleSchema.nullable().optional(),
    position: z.number().int().min(0).optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'needs at least one field',
  });

/** Owner-only leagues (ADR 20261207-042). Every route answers 404 while the `league` flag is off and 401 without a signed-in user. */
export const leagueRoutes = (
  controller: LeagueController,
  createLimit: MiddlewareHandler<AppEnv>,
  rounds?: LeagueRoundController,
  scores?: LeagueScoreController,
  share?: LeagueShareController
): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();

  app.use('*', controller.requireEnabled);
  if (scores) registerScoreGate(app, scores);
  if (share) registerShareGate(app, share);
  app.use('*', controller.requireUser);

  // POST /api/v1/leagues: { league } with the regular players, 201
  app.post('/', createLimit, validate('json', createLeagueBodySchema), (c) => controller.create(c));
  // GET /api/v1/leagues: { leagues } of the caller, newest first
  app.get('/', (c) => controller.list(c));
  if (rounds) registerRoomLookupRoute(app, rounds);
  // GET /api/v1/leagues/:leagueId: { league }, 404 when it is not the caller's
  app.get('/:leagueId', validate('param', leagueParams), (c) => controller.get(c));
  // PATCH /api/v1/leagues/:leagueId: { name?, details? } -> { league }
  app.patch(
    '/:leagueId',
    validate('param', leagueParams),
    validate('json', updateLeagueBodySchema),
    (c) => controller.update(c)
  );
  // DELETE /api/v1/leagues/:leagueId: 204, the players, rounds and grades go with it; the rooms stay
  app.delete('/:leagueId', validate('param', leagueParams), (c) => controller.remove(c));
  // POST /api/v1/leagues/:leagueId/players: { name, kind?, role? } -> 201 { league }
  app.post(
    '/:leagueId/players',
    validate('param', leagueParams),
    validate('json', addLeaguePlayerBodySchema),
    (c) => controller.addPlayer(c)
  );
  // PATCH /api/v1/leagues/:leagueId/players/:playerId: { name?, kind?, role?, position? } -> { league }
  app.patch(
    '/:leagueId/players/:playerId',
    validate('param', leaguePlayerParams),
    validate('json', updateLeaguePlayerBodySchema),
    (c) => controller.updatePlayer(c)
  );
  // DELETE /api/v1/leagues/:leagueId/players/:playerId: 204, the others close the gap
  app.delete('/:leagueId/players/:playerId', validate('param', leaguePlayerParams), (c) =>
    controller.removePlayer(c)
  );

  if (rounds) registerRoundRoutes(app, rounds, createLimit);
  if (scores) registerScoreRoutes(app, scores);
  if (share) registerShareRoutes(app, share);

  return app;
};
