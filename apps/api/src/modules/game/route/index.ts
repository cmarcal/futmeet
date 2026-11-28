import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '@core/http/index.js';
import {
  addPlayerBodySchema,
  idSchema,
  playerIdSchema,
  reorderBodySchema,
  validate,
} from '@core/validation/index.js';
import type { GameController } from '@modules/game/controller/index.js';

const gameIdParam = validate('param', z.object({ gameId: idSchema }));
const playerIdParam = validate('param', z.object({ gameId: idSchema, playerId: playerIdSchema }));
const teamCountBody = validate('json', z.object({ teamCount: z.number().int().min(2).max(10) }));

export const gameRoutes = (controller: GameController): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();

  // POST /api/v1/games — create empty game
  app.post('/', (c) => controller.createGame(c));

  // GET /api/v1/games/:gameId
  app.get('/:gameId', gameIdParam, (c) => controller.getGame(c));

  // POST /api/v1/games/:gameId/players — add player
  app.post('/:gameId/players', gameIdParam, validate('json', addPlayerBodySchema), (c) =>
    controller.addPlayer(c)
  );

  // PATCH /api/v1/games/:gameId/players/:playerId — toggle priority only
  app.patch('/:gameId/players/:playerId', playerIdParam, (c) => controller.togglePriority(c));

  // DELETE /api/v1/games/:gameId/players/:playerId — remove player
  app.delete('/:gameId/players/:playerId', playerIdParam, (c) => controller.removePlayer(c));

  // POST /api/v1/games/:gameId/players/reorder — reorder
  app.post('/:gameId/players/reorder', gameIdParam, validate('json', reorderBodySchema), (c) =>
    controller.reorderPlayers(c)
  );

  // PATCH /api/v1/games/:gameId — set teamCount only
  app.patch('/:gameId', gameIdParam, teamCountBody, (c) => controller.setTeamCount(c));

  // POST /api/v1/games/:gameId/sort — run sort (setup → complete, re-sort safe)
  app.post('/:gameId/sort', gameIdParam, (c) => controller.sortTeams(c));

  return app;
};
