import type { AppContext } from '@core/http/index.js';
import { LeagueSignInRequired } from '@modules/league/error/index.js';
import type { LeagueShareService } from '@modules/league/service/share.js';

/** The owner routes run after the league middleware, which has already set `userId`; the public read needs none. */
export class LeagueShareController {
  constructor(private readonly service: LeagueShareService) {}

  /** Route middleware: 404 while `league` or `league-scores` is off. Registered before the sign-in check. */
  requireEnabled = async (_c: AppContext, next: () => Promise<void>): Promise<void> => {
    await this.service.requireEnabled();
    await next();
  };

  private userIdOf = (c: AppContext): string => {
    const userId = c.get('userId');
    if (!userId) throw new LeagueSignInRequired();
    return userId;
  };

  get = async (c: AppContext): Promise<Response> =>
    c.json(await this.service.get(this.userIdOf(c), c.req.param('leagueId') ?? ''));

  enable = async (c: AppContext): Promise<Response> =>
    c.json(await this.service.enable(this.userIdOf(c), c.req.param('leagueId') ?? ''));

  disable = async (c: AppContext): Promise<Response> => {
    await this.service.disable(this.userIdOf(c), c.req.param('leagueId') ?? '');
    return c.body(null, 204);
  };

  readShared = async (c: AppContext): Promise<Response> =>
    c.json(await this.service.readShared(c.req.param('token') ?? ''));
}
