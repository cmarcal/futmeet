import type { AppContext } from '@core/http/index.js';
import type { LeagueScoreInput } from '@modules/league/entity/index.js';
import { LeagueSignInRequired } from '@modules/league/error/index.js';
import type { LeagueScoreService } from '@modules/league/service/scores.js';

interface ValidatedRequest {
  valid(target: 'json'): { scores: LeagueScoreInput[] };
}

/** Runs after the league middleware, which has already set `userId`. */
export class LeagueScoreController {
  constructor(private readonly service: LeagueScoreService) {}

  /** Route middleware: 404 while the `league-scores` flag is off. Registered before the sign-in check. */
  requireEnabled = async (_c: AppContext, next: () => Promise<void>): Promise<void> => {
    await this.service.requireEnabled();
    await next();
  };

  private userIdOf = (c: AppContext): string => {
    const userId = c.get('userId');
    if (!userId) throw new LeagueSignInRequired();
    return userId;
  };

  write = async (c: AppContext): Promise<Response> => {
    const { scores } = (c.req as unknown as ValidatedRequest).valid('json');
    const round = await this.service.writeScores(
      this.userIdOf(c),
      c.req.param('leagueId') ?? '',
      c.req.param('roundId') ?? '',
      scores
    );
    return c.json({ round });
  };

  history = async (c: AppContext): Promise<Response> => {
    const history = await this.service.history(this.userIdOf(c), c.req.param('leagueId') ?? '');
    return c.json(history);
  };
}
