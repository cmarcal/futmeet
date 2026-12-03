import type { Context } from 'hono';
import type { PlayerRole } from '@futmeet/shared/types';
import type { GameService } from '@modules/game/service/index.js';

interface AddPlayerBody {
  name: string;
  notes?: string;
  role?: PlayerRole;
}
interface ReorderBody {
  fromIndex: number;
  toIndex: number;
}
interface SetTeamCountBody {
  teamCount: number;
}

// Routes validate params, query and body (zod) before these run.
export class GameController {
  constructor(private readonly service: GameService) {}

  createGame = async (c: Context): Promise<Response> => {
    const game = await this.service.createGame();
    return c.json({ gameId: game.id }, 201);
  };

  getGame = async (c: Context): Promise<Response> => {
    const game = await this.service.getGame(c.req.param('gameId') ?? '');
    return c.json(game);
  };

  addPlayer = async (c: Context): Promise<Response> => {
    const body = await c.req.json<AddPlayerBody>();
    const player = await this.service.addPlayer(
      c.req.param('gameId') ?? '',
      body.name,
      body.notes,
      body.role
    );
    return c.json(player, 201);
  };

  removePlayer = async (c: Context): Promise<Response> => {
    await this.service.removePlayer(c.req.param('gameId') ?? '', c.req.param('playerId') ?? '');
    return c.body(null, 204);
  };

  togglePriority = async (c: Context): Promise<Response> => {
    const player = await this.service.togglePriority(
      c.req.param('gameId') ?? '',
      c.req.param('playerId') ?? ''
    );
    return c.json(player);
  };

  setRole = async (c: Context): Promise<Response> => {
    const { role } = await c.req.json<{ role: PlayerRole | null }>();
    const player = await this.service.setRole(
      c.req.param('gameId') ?? '',
      c.req.param('playerId') ?? '',
      role
    );
    return c.json(player);
  };

  reorderPlayers = async (c: Context): Promise<Response> => {
    const body = await c.req.json<ReorderBody>();
    const game = await this.service.reorderPlayers(
      c.req.param('gameId') ?? '',
      body.fromIndex,
      body.toIndex
    );
    return c.json(game);
  };

  setTeamCount = async (c: Context): Promise<Response> => {
    const body = await c.req.json<SetTeamCountBody>();
    const game = await this.service.setTeamCount(c.req.param('gameId') ?? '', body.teamCount);
    return c.json(game);
  };

  sortTeams = async (c: Context): Promise<Response> => {
    const perTeam = c.req.query('playersPerTeam');
    const game = await this.service.sortTeams(
      c.req.param('gameId') ?? '',
      perTeam === undefined ? undefined : Number(perTeam)
    );
    return c.json(game);
  };
}
