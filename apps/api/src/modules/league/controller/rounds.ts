import type { AppContext } from '@core/http/index.js';
import { LeagueSignInRequired } from '@modules/league/error/index.js';
import type { LeagueRoundService } from '@modules/league/service/rounds.js';

interface ValidatedRequest {
  valid(target: 'json'): CreateRoundBody;
}

interface CreateRoundBody {
  rotatingPlayerIds: string[];
}

/** Runs after the league middleware, which has already set `userId`. */
export class LeagueRoundController {
  constructor(private readonly service: LeagueRoundService) {}

  private userIdOf = (c: AppContext): string => {
    const userId = c.get('userId');
    if (!userId) throw new LeagueSignInRequired();
    return userId;
  };

  create = async (c: AppContext): Promise<Response> => {
    const { rotatingPlayerIds } = (c.req as unknown as ValidatedRequest).valid('json');
    const round = await this.service.createRound(
      this.userIdOf(c),
      c.req.param('leagueId') ?? '',
      rotatingPlayerIds
    );
    return c.json({ round }, 201);
  };

  leagueOfRoom = async (c: AppContext): Promise<Response> =>
    c.json(await this.service.findLeagueOfRoom(this.userIdOf(c), c.req.param('roomId') ?? ''));

  list = async (c: AppContext): Promise<Response> => {
    const rounds = await this.service.listRounds(this.userIdOf(c), c.req.param('leagueId') ?? '');
    return c.json({ rounds });
  };
}
