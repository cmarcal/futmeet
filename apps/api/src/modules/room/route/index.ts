import { Hono, type MiddlewareHandler } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import {
  addPlayerBodySchema,
  roomDetailsBodySchema,
  roomParamsSchema,
  roomPlayerParamsSchema,
  reorderBodySchema,
  setRoleBodySchema,
} from '@futmeet/shared/schemas';
import { validate } from '@core/validation/index.js';
import type { RoomController } from '@modules/room/controller/index.js';

const roomIdParam = validate('param', roomParamsSchema);
const playerIdParam = validate('param', roomPlayerParamsSchema);

export const roomRoutes = (
  controller: RoomController,
  createLimit: MiddlewareHandler<AppEnv>
): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();

  // POST /api/v1/rooms — create room
  app.post('/', createLimit, (c) => controller.createRoom(c));

  // GET /api/v1/rooms/:roomId — get room
  app.get('/:roomId', roomIdParam, (c) => controller.getRoom(c));

  // PUT /api/v1/rooms/:roomId/details — replace the match details (rejected once a game exists)
  app.put('/:roomId/details', roomIdParam, validate('json', roomDetailsBodySchema), (c) =>
    controller.updateDetails(c)
  );

  // POST /api/v1/rooms/:roomId/players — add player
  app.post('/:roomId/players', roomIdParam, validate('json', addPlayerBodySchema), (c) =>
    controller.addPlayer(c)
  );

  // PATCH /api/v1/rooms/:roomId/players/:playerId — toggle priority
  app.patch('/:roomId/players/:playerId', playerIdParam, (c) => controller.togglePriority(c));

  // PUT /api/v1/rooms/:roomId/players/:playerId/role - set or clear the player's role
  app.put(
    '/:roomId/players/:playerId/role',
    playerIdParam,
    validate('json', setRoleBodySchema),
    (c) => controller.setRole(c)
  );

  // DELETE /api/v1/rooms/:roomId/players/:playerId — remove player
  app.delete('/:roomId/players/:playerId', playerIdParam, (c) => controller.removePlayer(c));

  // POST /api/v1/rooms/:roomId/players/reorder — reorder players
  app.post('/:roomId/players/reorder', roomIdParam, validate('json', reorderBodySchema), (c) =>
    controller.reorderPlayers(c)
  );

  // DELETE /api/v1/rooms/:roomId/players — clear all players (room stays)
  app.delete('/:roomId/players', roomIdParam, (c) => controller.clearPlayers(c));

  // POST /api/v1/rooms/:roomId/start — create game from room
  app.post('/:roomId/start', createLimit, roomIdParam, (c) => controller.startGame(c));

  return app;
};
