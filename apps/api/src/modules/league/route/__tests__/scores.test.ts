import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { createErrorHandler } from '@core/error/index.js';
import { LeagueController } from '@modules/league/controller/index.js';
import { LeagueScoreController } from '@modules/league/controller/scores.js';
import { leagueRoutes } from '@modules/league/route/index.js';
import { LEAGUE_FLAG, LeagueService } from '@modules/league/service/index.js';
import { LEAGUE_SCORES_FLAG, LeagueScoreService } from '@modules/league/service/scores.js';
import { MAX_SCORES_PER_REQUEST, writeScoresBodySchema } from '../scores.js';

const OWNER = '00000000-0000-0000-0000-000000000001';
const P1 = '00000000-0000-4000-8000-000000000001';
const P2 = '00000000-0000-4000-8000-000000000002';
const LEAGUE = 'a'.repeat(21);
const ROUND = 'b'.repeat(21);
const round = {
  id: ROUND,
  number: 1,
  roomId: 'room1',
  createdAt: '2026-12-08T10:00:00.000Z',
  playerIds: [P1],
  scores: [{ playerId: P1, valueTenths: 70 }],
  bestOfWeek: { playerIds: [P1], valueTenths: 70 },
};

const build = () => {
  const repo = {
    write: vi.fn(async (): Promise<unknown> => ({ ok: true, data: round })),
    history: vi.fn(async (): Promise<unknown> => ({
      rounds: [round],
      averages: [{ playerId: P1, averageTenths: 70, rounds: 1 }],
    })),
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
  const controller = new LeagueController(new LeagueService({} as never, flags as never), sessions);
  const scores = new LeagueScoreController(new LeagueScoreService(repo as never, flags as never));
  const createLimit = vi.fn(async (_c: unknown, next: () => Promise<void>) => next());
  const app = new Hono<AppEnv>();
  app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
  app.route('/leagues', leagueRoutes(controller, createLimit as never, undefined, scores));
  return { app, repo, flags, sessions };
};

const put = (app: Hono<AppEnv>, body: unknown, league = LEAGUE, roundId = ROUND) =>
  app.request(`/leagues/${league}/rounds/${roundId}/scores`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const get = (app: Hono<AppEnv>) => app.request(`/leagues/${LEAGUE}/history`);
const valid = { scores: [{ playerId: P1, valueTenths: 70 }] };

let ctx: ReturnType<typeof build>;
beforeEach(() => {
  ctx = build();
});

describe('flag gates', () => {
  const requests = [
    ['PUT scores', (app: Hono<AppEnv>) => put(app, valid)],
    ['GET history', (app: Hono<AppEnv>) => get(app)],
  ] as const;

  it.each(requests)(
    '%s is a 404 while league is off, before any sign-in check',
    async (_n, send) => {
      ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: false, [LEAGUE_SCORES_FLAG]: true });
      const res = await send(ctx.app);
      expect(res.status).toBe(404);
      expect(ctx.sessions.resolveSession).not.toHaveBeenCalled();
    }
  );

  it.each(requests)(
    '%s is a 404 while league-scores is off, before any sign-in check',
    async (_n, send) => {
      ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: true, [LEAGUE_SCORES_FLAG]: false });
      const res = await send(ctx.app);
      expect(res.status).toBe(404);
      expect(await res.json()).toMatchObject({ code: 'NOT_FOUND' });
      expect(ctx.sessions.resolveSession).not.toHaveBeenCalled();
      expect(ctx.repo.write).not.toHaveBeenCalled();
      expect(ctx.repo.history).not.toHaveBeenCalled();
    }
  );

  it.each(requests)('%s is a 401 for an anonymous caller with both flags on', async (_n, send) => {
    ctx.sessions.resolveSession.mockResolvedValue(null);
    const res = await send(ctx.app);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('does not touch the other league routes when league-scores is off', async () => {
    ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: true, [LEAGUE_SCORES_FLAG]: false });
    ctx.sessions.resolveSession.mockResolvedValue(null);
    const res = await ctx.app.request('/leagues');
    expect(res.status).toBe(401);
  });
});

describe('PUT /leagues/:leagueId/rounds/:roundId/scores', () => {
  it('answers 200 with the round', async () => {
    const res = await put(ctx.app, {
      scores: [
        { playerId: P1, valueTenths: 70 },
        { playerId: P2, valueTenths: null },
      ],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ round });
    expect(ctx.repo.write).toHaveBeenCalledWith(OWNER, LEAGUE, ROUND, [
      { playerId: P1, valueTenths: 70, goals: null, assists: null },
      { playerId: P2, valueTenths: null, goals: null, assists: null },
    ]);
  });

  it('passes goals and assists through and defaults them to null', async () => {
    ctx.repo.write.mockResolvedValue({ ok: true, data: round });
    const res = await put(ctx.app, {
      scores: [
        { playerId: P1, valueTenths: 70, goals: 2, assists: 0 },
        { playerId: P2, valueTenths: 60 },
      ],
    });
    expect(res.status).toBe(200);
    expect(ctx.repo.write).toHaveBeenCalledWith(OWNER, LEAGUE, ROUND, [
      { playerId: P1, valueTenths: 70, goals: 2, assists: 0 },
      { playerId: P2, valueTenths: 60, goals: null, assists: null },
    ]);
  });

  it.each([
    ['negative goals', { valueTenths: 70, goals: -1 }],
    ['fractional assists', { valueTenths: 70, assists: 1.5 }],
    ['too many goals', { valueTenths: 70, goals: 100 }],
    ['goals without a grade', { valueTenths: null, goals: 1 }],
    ['assists without a grade', { valueTenths: null, assists: 1 }],
  ])('rejects %s with 400 and writes nothing', async (_name, entry) => {
    const res = await put(ctx.app, { scores: [{ playerId: P1, ...entry }] });
    expect(res.status).toBe(400);
    expect(ctx.repo.write).not.toHaveBeenCalled();
  });

  it.each([
    ['league_not_found', 404, 'LEAGUE_NOT_FOUND'],
    ['round_not_found', 404, 'LEAGUE_ROUND_NOT_FOUND'],
    ['round_locked', 409, 'ROUND_LOCKED'],
    ['player_not_eligible', 400, 'LEAGUE_SCORE_PLAYER_NOT_ELIGIBLE'],
  ])('maps %s to %i %s', async (reason, status, code) => {
    ctx.repo.write.mockResolvedValue({ ok: false, reason });
    const res = await put(ctx.app, valid);
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ code });
  });

  it.each([
    ['an empty list', { scores: [] }],
    ['no scores key', {}],
    ['a repeated player', { scores: [valid.scores[0], valid.scores[0]] }],
    ['a value above 100', { scores: [{ playerId: P1, valueTenths: 101 }] }],
    ['a negative value', { scores: [{ playerId: P1, valueTenths: -1 }] }],
    ['a fractional value', { scores: [{ playerId: P1, valueTenths: 7.5 }] }],
    ['a missing value', { scores: [{ playerId: P1 }] }],
    ['a player id that is not a uuid', { scores: [{ playerId: 'x', valueTenths: 5 }] }],
  ])('is a 400 VALIDATION_ERROR for %s', async (_name, body) => {
    const res = await put(ctx.app, body);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(ctx.repo.write).not.toHaveBeenCalled();
  });

  it('is a 400 for malformed league or round ids', async () => {
    expect((await put(ctx.app, valid, 'short')).status).toBe(400);
    expect((await put(ctx.app, valid, LEAGUE, 'short')).status).toBe(400);
  });
});

describe('GET /leagues/:leagueId/history', () => {
  it('answers 200 with rounds and averages', async () => {
    const res = await get(ctx.app);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      rounds: [round],
      averages: [{ playerId: P1, averageTenths: 70, rounds: 1 }],
    });
    expect(ctx.repo.history).toHaveBeenCalledWith(OWNER, LEAGUE);
  });

  it('is a 404 for a league that is not the caller', async () => {
    ctx.repo.history.mockResolvedValue(null);
    const res = await get(ctx.app);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
  });

  it('is a 400 for a malformed league id', async () => {
    expect((await ctx.app.request('/leagues/short/history')).status).toBe(400);
  });
});

describe('without a signed-in user id on the context', () => {
  it('answers 401 when a handler runs without the middleware', async () => {
    const controller = new LeagueScoreController({} as never);
    const app = new Hono<AppEnv>();
    app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
    app.get('/x', (c) => controller.history(c));
    expect((await app.request('/x')).status).toBe(401);
  });
});

describe('writeScoresBodySchema', () => {
  const entry = (n: number) => ({
    playerId: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    valueTenths: 50,
  });
  const many = (n: number) => ({ scores: Array.from({ length: n }, (_, i) => entry(i)) });

  it('accepts up to the maximum and rejects one more', () => {
    expect(writeScoresBodySchema.safeParse(many(MAX_SCORES_PER_REQUEST)).success).toBe(true);
    expect(writeScoresBodySchema.safeParse(many(MAX_SCORES_PER_REQUEST + 1)).success).toBe(false);
  });

  it('accepts the limits 0 and 100 and null', () => {
    const body = {
      scores: [
        { ...entry(1), valueTenths: 0 },
        { ...entry(2), valueTenths: 100 },
        { ...entry(3), valueTenths: null },
      ],
    };
    expect(writeScoresBodySchema.safeParse(body).success).toBe(true);
  });
});
