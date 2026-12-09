import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { createErrorHandler } from '@core/error/index.js';
import { LeagueController } from '@modules/league/controller/index.js';
import { LeagueRoundController } from '../rounds.js';
import { leagueRoutes } from '@modules/league/route/index.js';
import { LEAGUE_FLAG, LeagueService } from '@modules/league/service/index.js';
import { LeagueRoundService } from '@modules/league/service/rounds.js';

const OWNER = '00000000-0000-0000-0000-000000000001';
const ROTATING = '00000000-0000-4000-8000-0000000000aa';
const ID = 'a'.repeat(21);
const details = {
  placeName: null,
  mapUrl: null,
  playTime: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};
const round = (n: number) => ({
  id: `round${n}`,
  number: n,
  roomId: `room${n}`,
  createdAt: '2026-12-08T10:00:00.000Z',
});

const build = () => {
  const repo = {
    findRoster: vi.fn(async (): Promise<unknown> => ({
      details,
      players: [{ id: 'p1', name: 'Ana', kind: 'regular', role: null }],
      averages: new Map(),
    })),
    record: vi.fn(async (): Promise<unknown> => ({ ok: true, data: round(1) })),
    listOwned: vi.fn(async (): Promise<unknown> => [round(2), round(1)]),
    findLeagueOfRoom: vi.fn(async (): Promise<string | null> => ID),
  };
  const rooms = {
    createRoomWithPlayers: vi.fn(async () => ({ roomId: 'room1', playerIds: ['rp0'] })),
  };
  const flags = {
    getFlags: vi.fn(async (): Promise<Record<string, boolean>> => ({ [LEAGUE_FLAG]: true })),
  };
  const sessions = {
    resolveSession: vi.fn(async (): Promise<{ userId: string } | null> => ({ userId: OWNER })),
  };
  const controller = new LeagueController(new LeagueService({} as never, flags as never), sessions);
  const rounds = new LeagueRoundController(
    new LeagueRoundService(repo as never, rooms as never, flags as never)
  );
  const createLimit = vi.fn(async (_c: unknown, next: () => Promise<void>) => next());
  const app = new Hono<AppEnv>();
  app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
  app.route('/leagues', leagueRoutes(controller, createLimit as never, rounds));
  return { app, repo, rooms, flags, sessions, createLimit };
};

const post = (app: Hono<AppEnv>, body: unknown, id = ID) =>
  app.request(`/leagues/${id}/rounds`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

let ctx: ReturnType<typeof build>;
beforeEach(() => {
  ctx = build();
});

describe('flag off', () => {
  it.each(['GET', 'POST'])('%s rounds is a 404 before any sign-in check', async (method) => {
    ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: false });
    const res = await ctx.app.request(`/leagues/${ID}/rounds`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: method === 'POST' ? '{}' : undefined,
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'NOT_FOUND' });
    expect(ctx.sessions.resolveSession).not.toHaveBeenCalled();
    expect(ctx.repo.findRoster).not.toHaveBeenCalled();
  });
});

describe('anonymous with the flag on', () => {
  it.each(['GET', 'POST'])('%s rounds is a 401', async (method) => {
    ctx.sessions.resolveSession.mockResolvedValue(null);
    const res = await ctx.app.request(`/leagues/${ID}/rounds`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: method === 'POST' ? '{}' : undefined,
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: 'UNAUTHORIZED' });
    expect(ctx.rooms.createRoomWithPlayers).not.toHaveBeenCalled();
  });
});

describe('POST /leagues/:leagueId/rounds with the balanced draw', () => {
  it('asks for the averages, gives them to the room and answers without any rating', async () => {
    ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: true, 'league-balanced-draw': true });
    ctx.repo.findRoster.mockResolvedValue({
      details,
      players: [
        { id: 'p1', name: 'Ana', kind: 'regular', role: null },
        { id: 'p2', name: 'Bia', kind: 'regular', role: null },
      ],
      averages: new Map([
        ['p1', 85],
        ['p2', 70],
      ]),
    });
    ctx.rooms.createRoomWithPlayers.mockResolvedValue({ roomId: 'room1', playerIds: ['a', 'b'] });
    const res = await post(ctx.app, { rotatingPlayerIds: [] });
    expect(res.status).toBe(201);
    expect(ctx.repo.findRoster).toHaveBeenCalledWith(ID, OWNER, [], true);
    expect(ctx.rooms.createRoomWithPlayers).toHaveBeenCalledWith(
      expect.objectContaining({
        players: [
          { name: 'Ana', role: null, ratingTenths: 85, priority: true },
          { name: 'Bia', role: null, ratingTenths: 70, priority: true },
        ],
      })
    );
    const text = JSON.stringify(await res.json());
    expect(text).not.toMatch(/rating|average|85|70/i);
  });
});

describe('POST /leagues/:leagueId/rounds', () => {
  it('opens the room and answers 201 with the round, behind the create rate limit', async () => {
    ctx.repo.findRoster.mockResolvedValue({
      details,
      players: [
        { id: 'p1', name: 'Ana', kind: 'regular', role: null },
        { id: ROTATING, name: 'Caio', kind: 'rotating', role: null },
      ],
      averages: new Map(),
    });
    ctx.rooms.createRoomWithPlayers.mockResolvedValue({ roomId: 'room1', playerIds: ['a', 'b'] });
    const res = await post(ctx.app, { rotatingPlayerIds: [ROTATING] });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ round: round(1) });
    expect(ctx.createLimit).toHaveBeenCalledOnce();
    expect(ctx.repo.findRoster).toHaveBeenCalledWith(ID, OWNER, [ROTATING], false);
  });

  it('defaults to no rotating players', async () => {
    expect((await post(ctx.app, {})).status).toBe(201);
    expect(ctx.repo.findRoster).toHaveBeenCalledWith(ID, OWNER, [], false);
  });

  it('is a 404 for a league that is not the caller', async () => {
    ctx.repo.findRoster.mockResolvedValue(null);
    const res = await post(ctx.app, {});
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
    expect(ctx.rooms.createRoomWithPlayers).not.toHaveBeenCalled();
  });

  it('is a 400 LEAGUE_PLAYER_NOT_ROTATING for an id outside the rotating players', async () => {
    const bad = await post(ctx.app, { rotatingPlayerIds: [ROTATING] });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ code: 'LEAGUE_PLAYER_NOT_ROTATING' });
  });

  it('is a 400 LEAGUE_EMPTY_ROUND for a league without players', async () => {
    ctx.repo.findRoster.mockResolvedValue({ details, players: [], averages: new Map() });
    const res = await post(ctx.app, {});
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_EMPTY_ROUND' });
  });

  it('is a 409 when the round number was taken', async () => {
    ctx.repo.record.mockResolvedValue({ ok: false, reason: 'round_number_taken' });
    const res = await post(ctx.app, {});
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_ROUND_CONFLICT' });
  });

  it.each([
    ['a league id that is not 21 characters', {}, 'short'],
    ['ids that are not uuids', { rotatingPlayerIds: ['nope'] }, ID],
    ['rotatingPlayerIds that is not a list', { rotatingPlayerIds: 'x' }, ID],
    [
      'more than 60 ids',
      {
        rotatingPlayerIds: Array.from(
          { length: 61 },
          (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
        ),
      },
      ID,
    ],
  ])('is a 400 VALIDATION_ERROR for %s', async (_name, body, id) => {
    const res = await post(ctx.app, body, id);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(ctx.repo.findRoster).not.toHaveBeenCalled();
  });
});

describe('GET /leagues/:leagueId/rounds', () => {
  it('lists the rounds as the repository returns them, newest first', async () => {
    const res = await ctx.app.request(`/leagues/${ID}/rounds`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ rounds: [round(2), round(1)] });
    expect(ctx.repo.listOwned).toHaveBeenCalledWith(ID, OWNER);
  });

  it('is a 404 for a league that is not the caller', async () => {
    ctx.repo.listOwned.mockResolvedValue(null);
    const res = await ctx.app.request(`/leagues/${ID}/rounds`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
  });

  it('is a 400 for a malformed league id', async () => {
    expect((await ctx.app.request('/leagues/short/rounds')).status).toBe(400);
  });
});

describe('without a signed-in user id on the context', () => {
  it('answers 401 when a handler runs without the middleware', async () => {
    const controller = new LeagueRoundController({} as never);
    const app = new Hono<AppEnv>();
    app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
    app.get('/x', (c) => controller.list(c));
    expect((await app.request('/x')).status).toBe(401);
  });
});

describe('GET /leagues/by-room/:roomId', () => {
  const ROOM = 'b'.repeat(21);
  const get = (id = ROOM) => ctx.app.request(`/leagues/by-room/${id}`);

  it('is a 404 while the flag is off, before any sign-in check', async () => {
    ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: false });
    expect((await get()).status).toBe(404);
    expect(ctx.sessions.resolveSession).not.toHaveBeenCalled();
    expect(ctx.repo.findLeagueOfRoom).not.toHaveBeenCalled();
  });

  it('is a 401 for an anonymous caller', async () => {
    ctx.sessions.resolveSession.mockResolvedValue(null);
    expect((await get()).status).toBe(401);
  });

  it('is a 404 when the room is no round of the owner', async () => {
    ctx.repo.findLeagueOfRoom.mockResolvedValue(null);
    const res = await get();
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
  });

  it('is a 400 for a malformed room id', async () => {
    expect((await get('short')).status).toBe(400);
  });

  it('answers 200 with the league id for the owner', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ leagueId: ID });
    expect(ctx.repo.findLeagueOfRoom).toHaveBeenCalledWith(ROOM, OWNER);
  });
});
