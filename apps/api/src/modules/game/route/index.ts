import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import {
  addPlayerBodySchema,
  gameParamsSchema,
  gamePlayerParamsSchema,
  reorderBodySchema,
  setRoleBodySchema,
  sortQuerySchema,
  teamCountBodySchema,
} from '@futmeet/shared/schemas';
import { validate } from '@core/validation/index.js';
import type { GameController } from '@modules/game/controller/index.js';

const gameIdParam = validate('param', gameParamsSchema);
const playerIdParam = validate('param', gamePlayerParamsSchema);
const teamCountBody = validate('json', teamCountBodySchema);
const sortQuery = validate('query', sortQuerySchema);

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

  // PUT /api/v1/games/:gameId/players/:playerId/role - set or clear the player's role
  app.put(
    '/:gameId/players/:playerId/role',
    playerIdParam,
    validate('json', setRoleBodySchema),
    (c) => controller.setRole(c)
  );

  // DELETE /api/v1/games/:gameId/players/:playerId — remove player
  app.delete('/:gameId/players/:playerId', playerIdParam, (c) => controller.removePlayer(c));

  // POST /api/v1/games/:gameId/players/reorder — reorder
  app.post('/:gameId/players/reorder', gameIdParam, validate('json', reorderBodySchema), (c) =>
    controller.reorderPlayers(c)
  );

  // PATCH /api/v1/games/:gameId — set teamCount only
  app.patch('/:gameId', gameIdParam, teamCountBody, (c) => controller.setTeamCount(c));

  // POST /api/v1/games/:gameId/sort[?playersPerTeam=N] — run sort (setup → complete, re-sort safe)
  app.post('/:gameId/sort', gameIdParam, sortQuery, (c) => controller.sortTeams(c));

  return app;
};
