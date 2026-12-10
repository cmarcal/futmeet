import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { createErrorHandler } from '@core/error/index.js';
import { LeagueController } from '@modules/league/controller/index.js';
import { LeagueShareController } from '@modules/league/controller/share.js';
import { leagueRoutes } from '@modules/league/route/index.js';
import { sharedLeagueRoutes } from '@modules/league/route/share.js';
import { LEAGUE_FLAG, LeagueService } from '@modules/league/service/index.js';
import { LEAGUE_SCORES_FLAG } from '@modules/league/service/scores.js';
import { LeagueShareService } from '@modules/league/service/share.js';

const OWNER = '00000000-0000-0000-0000-000000000001';
const LEAGUE = 'a'.repeat(21);
const stats = {
  league: { name: 'Racha' },
  roundsHeld: 2,
  averages: [{ name: 'Ana', averageTenths: 80, rounds: 2 }],
  stats: [],
  bestOfWeek: null,
};

const build = () => {
  const repo = {
    get: vi.fn(async (): Promise<unknown> => ({ ok: true, data: { token: null } })),
    enable: vi.fn(async (): Promise<unknown> => ({ ok: true, data: { token: 'tok' } })),
    disable: vi.fn(async (): Promise<unknown> => ({ ok: true, data: { token: null } })),
    readShared: vi.fn(async (): Promise<unknown> => stats),
  };
  const flags = {
    getFlags: vi.fn(async (): Promise<Record<string, boolean>> => ({
      [LEAGUE_FLAG]: true,
      [LEAGUE_SCORES_FLAG]: true,
    })),
  };
  const sessions = {
    resolveSession: vi.fn(async (): Promise<{ userId: string } | null> => ({ userId: OWNER })),
  };
  const leagues = new LeagueController(new LeagueService({} as never, flags as never), sessions);
  const share = new LeagueShareController(
    new LeagueShareService(repo as never, flags as never, () => 'fresh')
  );
  const createLimit = vi.fn(async (_c: unknown, next: () => Promise<void>) => next());
  const app = new Hono<AppEnv>();
  app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
  app.route('/leagues', leagueRoutes(leagues, createLimit as never, undefined, undefined, share));
  app.route('/shared', sharedLeagueRoutes(share));
  return { app, repo, flags, sessions };
};

let ctx: ReturnType<typeof build>;
beforeEach(() => {
  ctx = build();
});

const owner = {
  GET: () => ctx.app.request(`/leagues/${LEAGUE}/share`),
  POST: () => ctx.app.request(`/leagues/${LEAGUE}/share`, { method: 'POST' }),
  DELETE: () => ctx.app.request(`/leagues/${LEAGUE}/share`, { method: 'DELETE' }),
};
const shared = (token = 'tok') => ctx.app.request(`/shared/leagues/${token}`);

describe('owner routes', () => {
  it('GET answers the link state', async () => {
    const res = await owner.GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ token: null });
    expect(ctx.repo.get).toHaveBeenCalledWith(OWNER, LEAGUE);
  });

  it('POST turns sharing on and answers the token', async () => {
    const res = await owner.POST();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ token: 'tok' });
    expect(ctx.repo.enable).toHaveBeenCalledWith(OWNER, LEAGUE, 'fresh');
  });

  it('DELETE revokes with 204', async () => {
    const res = await owner.DELETE();
    expect(res.status).toBe(204);
    expect(ctx.repo.disable).toHaveBeenCalledWith(OWNER, LEAGUE);
  });

  it.each(['GET', 'POST', 'DELETE'] as const)(
    '%s is a 404 for a league that is not yours',
    async (method) => {
      const repoMethod = { GET: 'get', POST: 'enable', DELETE: 'disable' }[method] as
        'get' | 'enable' | 'disable';
      ctx.repo[repoMethod].mockResolvedValue({ ok: false, reason: 'league_not_found' });
      const res = await owner[method]();
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
    }
  );

  it.each(['GET', 'POST', 'DELETE'] as const)('%s needs a signed-in user', async (method) => {
    ctx.sessions.resolveSession.mockResolvedValue(null);
    const res = await owner[method]();
    expect(res.status).toBe(401);
  });

  it('rejects a malformed league id with 400', async () => {
    const res = await ctx.app.request('/leagues/short/share');
    expect(res.status).toBe(400);
  });

  it.each(['GET', 'POST', 'DELETE'] as const)(
    '%s is a 404 before any sign-in check while league-scores is off',
    async (method) => {
      ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: true, [LEAGUE_SCORES_FLAG]: false });
      const res = await owner[method]();
      expect(res.status).toBe(404);
      expect(ctx.sessions.resolveSession).not.toHaveBeenCalled();
    }
  );
});

describe('public stats route', () => {
  it('answers the stats for a token without any signed-in user', async () => {
    ctx.sessions.resolveSession.mockResolvedValue(null);
    const res = await shared();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(stats);
    expect(ctx.repo.readShared).toHaveBeenCalledWith('tok');
    expect(ctx.sessions.resolveSession).not.toHaveBeenCalled();
  });

  it('tells every cache not to keep the answer, so a revoked link stops at once', async () => {
    expect((await shared()).headers.get('cache-control')).toBe('no-store');
    ctx.repo.readShared.mockResolvedValue(null);
    expect((await shared('revoked')).headers.get('cache-control')).toBe('no-store');
  });

  it('answers the same 404 for an unknown or revoked token', async () => {
    ctx.repo.readShared.mockResolvedValue(null);
    const res = await shared('revoked');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'NOT_FOUND', message: 'Not found' });
  });

  it.each([
    ['league off', { [LEAGUE_FLAG]: false, [LEAGUE_SCORES_FLAG]: true }],
    ['league-scores off', { [LEAGUE_FLAG]: true, [LEAGUE_SCORES_FLAG]: false }],
  ])('is a 404 while %s, without reading the database', async (_name, flags) => {
    ctx.flags.getFlags.mockResolvedValue(flags);
    const res = await shared();
    expect(res.status).toBe(404);
    expect(ctx.repo.readShared).not.toHaveBeenCalled();
  });

  it('only answers GET', async () => {
    const res = await ctx.app.request('/shared/leagues/tok', { method: 'DELETE' });
    expect(res.status).toBe(404);
    expect(ctx.repo.disable).not.toHaveBeenCalled();
  });

  it('has no route that lists leagues or reaches the owner routes', async () => {
    const res = await ctx.app.request('/shared/leagues');
    expect(res.status).toBe(404);
    expect(ctx.repo.readShared).not.toHaveBeenCalled();
  });
});
