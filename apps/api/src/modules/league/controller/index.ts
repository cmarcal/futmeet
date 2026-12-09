import type { AppContext } from '@core/http/index.js';
import type {
  LeagueDetails,
  LeaguePatch,
  LeaguePlayerKind,
  LeaguePlayerPatch,
} from '@modules/league/entity/index.js';
import type { PlayerRole } from '@futmeet/shared/types';
import { LeagueSignInRequired } from '@modules/league/error/index.js';
import type { LeagueService } from '@modules/league/service/index.js';

/** The part of the auth module the league routes use: who is signed in on this request. */
export interface SessionResolver {
  resolveSession(c: AppContext): Promise<{ userId: string } | null>;
}

interface ValidatedRequest<B = CreateLeagueBody> {
  valid(target: 'json'): B;
}

export interface CreateLeagueBody {
  name: string;
  players: string[];
  details: LeagueDetails;
}

export interface AddLeaguePlayerBody {
  name: string;
  kind: LeaguePlayerKind;
  role: PlayerRole | null;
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

  /** The route's param validator has already checked the value, so it is present here. */
  private paramOf = (c: AppContext, name: 'leagueId' | 'playerId'): string =>
    c.req.param(name) as string;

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

  update = async (c: AppContext): Promise<Response> => {
    const patch = (c.req as unknown as ValidatedRequest<LeaguePatch>).valid('json');
    const league = await this.service.update(this.userIdOf(c), this.paramOf(c, 'leagueId'), patch);
    return c.json({ league });
  };

  addPlayer = async (c: AppContext): Promise<Response> => {
    const { name, kind, role } = (c.req as unknown as ValidatedRequest<AddLeaguePlayerBody>).valid(
      'json'
    );
    const league = await this.service.addPlayer(
      this.userIdOf(c),
      this.paramOf(c, 'leagueId'),
      name,
      kind,
      role
    );
    return c.json({ league }, 201);
  };

  updatePlayer = async (c: AppContext): Promise<Response> => {
    const patch = (c.req as unknown as ValidatedRequest<LeaguePlayerPatch>).valid('json');
    const league = await this.service.updatePlayer(
      this.userIdOf(c),
      this.paramOf(c, 'leagueId'),
      this.paramOf(c, 'playerId'),
      patch
    );
    return c.json({ league });
  };

  remove = async (c: AppContext): Promise<Response> => {
    await this.service.delete(this.userIdOf(c), this.paramOf(c, 'leagueId'));
    return c.body(null, 204);
  };

  removePlayer = async (c: AppContext): Promise<Response> => {
    await this.service.removePlayer(
      this.userIdOf(c),
      this.paramOf(c, 'leagueId'),
      this.paramOf(c, 'playerId')
    );
    return c.body(null, 204);
  };
}
