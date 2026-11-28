import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '@core/http/index.js';
import {
  addPlayerBodySchema,
  idSchema,
  playerIdSchema,
  reorderBodySchema,
  validate,
} from '@core/validation/index.js';
import type { RoomController } from '@modules/room/controller/index.js';

const roomIdParam = validate('param', z.object({ roomId: idSchema }));
const playerIdParam = validate('param', z.object({ roomId: idSchema, playerId: playerIdSchema }));

export const roomRoutes = (
  controller: RoomController,
  createLimit: MiddlewareHandler<AppEnv>
): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();

  // POST /api/v1/rooms — create room
  app.post('/', createLimit, (c) => controller.createRoom(c));

  // GET /api/v1/rooms/:roomId — get room
  app.get('/:roomId', roomIdParam, (c) => controller.getRoom(c));

  // POST /api/v1/rooms/:roomId/players — add player
  app.post('/:roomId/players', roomIdParam, validate('json', addPlayerBodySchema), (c) =>
    controller.addPlayer(c)
  );

  // PATCH /api/v1/rooms/:roomId/players/:playerId — toggle priority
  app.patch('/:roomId/players/:playerId', playerIdParam, (c) => controller.togglePriority(c));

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
