import type { AppContext } from '@core/http/index.js';
import type { LeagueDetails } from '@modules/league/entity/index.js';
import { LeagueSignInRequired } from '@modules/league/error/index.js';
import type { LeagueService } from '@modules/league/service/index.js';

/** The part of the auth module the league routes use: who is signed in on this request. */
export interface SessionResolver {
  resolveSession(c: AppContext): Promise<{ userId: string } | null>;
}

interface ValidatedRequest {
  valid(target: 'json'): CreateLeagueBody;
}

export interface CreateLeagueBody {
  name: string;
  players: string[];
  details: LeagueDetails;
}

export class LeagueController {
  constructor(
    private readonly service: LeagueService,
    private readonly sessions: SessionResolver
  ) {}

  /** Route middleware: every league route is a 404 while the flag is off. The only flag read of the request. */
  requireEnabled = async (_c: AppContext, next: () => Promise<void>): Promise<void> => {
    await this.service.requireEnabled();
    await next();
  };

  /** Route middleware: a signed-in user, or 401. Runs after the flag check, so a disabled feature stays a 404. */
  requireUser = async (c: AppContext, next: () => Promise<void>): Promise<void> => {
    const session = await this.sessions.resolveSession(c);
    if (!session) throw new LeagueSignInRequired();
    c.set('userId', session.userId);
    await next();
  };

  private userIdOf = (c: AppContext): string => {
    const userId = c.get('userId');
    if (!userId) throw new LeagueSignInRequired();
    return userId;
  };

  create = async (c: AppContext): Promise<Response> => {
    // The route's validator trims the strings and drops blank lines; the parsed body is read, not the raw one.
    const { name, players, details } = (c.req as unknown as ValidatedRequest).valid('json');
    const league = await this.service.create(this.userIdOf(c), name, players, details);
    return c.json({ league }, 201);
  };

  list = async (c: AppContext): Promise<Response> => {
    return c.json({ leagues: await this.service.list(this.userIdOf(c)) });
  };

  get = async (c: AppContext): Promise<Response> => {
    const league = await this.service.get(this.userIdOf(c), c.req.param('leagueId') ?? '');
    return c.json({ league });
  };
}
