import type { Context } from 'hono';
import type { PlayerRole, RoomDetails } from '@futmeet/shared/types';
import type { RoomService } from '@modules/room/service/index.js';

interface AddPlayerBody {
  name: string;
  notes?: string;
  role?: PlayerRole;
}
interface ReorderBody {
  fromIndex: number;
  toIndex: number;
}

// Routes validate params and body (zod) before these run.
export class RoomController {
  constructor(private readonly service: RoomService) {}

  createRoom = async (c: Context): Promise<Response> => {
    const room = await this.service.createRoom();
    return c.json({ roomId: room.id }, 201);
  };

  getRoom = async (c: Context): Promise<Response> => {
    const room = await this.service.getRoom(c.req.param('roomId') ?? '');
    return c.json(room);
  };

  updateDetails = async (c: Context): Promise<Response> => {
    const body = await c.req.json<RoomDetails>();
    const details = await this.service.updateDetails(c.req.param('roomId') ?? '', body);
    return c.json(details);
  };

  addPlayer = async (c: Context): Promise<Response> => {
    const body = await c.req.json<AddPlayerBody>();
    const player = await this.service.addPlayer(
      c.req.param('roomId') ?? '',
      body.name,
      body.notes,
      body.role
    );
    return c.json(player, 201);
  };

  removePlayer = async (c: Context): Promise<Response> => {
    await this.service.removePlayer(c.req.param('roomId') ?? '', c.req.param('playerId') ?? '');
    return c.body(null, 204);
  };

  togglePriority = async (c: Context): Promise<Response> => {
    const player = await this.service.togglePriority(
      c.req.param('roomId') ?? '',
      c.req.param('playerId') ?? ''
    );
    return c.json(player);
  };

  setRole = async (c: Context): Promise<Response> => {
    const { role } = await c.req.json<{ role: PlayerRole | null }>();
    const player = await this.service.setRole(
      c.req.param('roomId') ?? '',
      c.req.param('playerId') ?? '',
      role
    );
    return c.json(player);
  };

  reorderPlayers = async (c: Context): Promise<Response> => {
    const body = await c.req.json<ReorderBody>();
    const room = await this.service.reorderPlayers(
      c.req.param('roomId') ?? '',
      body.fromIndex,
      body.toIndex
    );
    return c.json(room);
  };

  clearPlayers = async (c: Context): Promise<Response> => {
    await this.service.clearPlayers(c.req.param('roomId') ?? '');
    return c.body(null, 204);
  };

  startGame = async (c: Context): Promise<Response> => {
    const { game, created } = await this.service.startGame(c.req.param('roomId') ?? '');
    return c.json(game, created ? 201 : 200);
  };
}
