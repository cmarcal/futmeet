import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { createErrorHandler } from '@core/error/index.js';
import { leagueRoutes } from '@modules/league/route/index.js';
import { LEAGUE_FLAG, LeagueService } from '@modules/league/service/index.js';
import { LeagueController } from '../index.js';

const OWNER = '00000000-0000-0000-0000-000000000001';
const ID = 'a'.repeat(21);
const noDetails = {
  placeName: null,
  mapUrl: null,
  playTime: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};
const detail = {
  id: ID,
  name: 'Racha',
  createdAt: '2026-12-07T12:00:00.000Z',
  details: noDetails,
  players: [{ id: 'p1', name: 'Ana', kind: 'regular', role: null, position: 0 }],
};

const build = () => {
  const repo = {
    create: vi.fn(async (): Promise<unknown> => ({ ok: true, data: detail })),
    listByOwner: vi.fn(async () => [
      { id: ID, name: 'Racha', placeName: null, createdAt: detail.createdAt, playerCount: 1 },
    ]),
    findOwned: vi.fn(async (): Promise<unknown> => detail),
    update: vi.fn(async (): Promise<unknown> => ({ ok: true, data: detail })),
    addPlayer: vi.fn(async (): Promise<unknown> => ({ ok: true, data: detail })),
    updatePlayer: vi.fn(async (): Promise<unknown> => ({ ok: true, data: detail })),
    delete: vi.fn(async (): Promise<unknown> => ({ ok: true, data: undefined })),
    removePlayer: vi.fn(async (): Promise<unknown> => ({ ok: true, data: undefined })),
  };
  const flags = {
    getFlags: vi.fn(async (): Promise<Record<string, boolean>> => ({ [LEAGUE_FLAG]: true })),
  };
  // The fake session stands in for a real Google login: it is what the auth module resolves from fm_auth.
  const sessions = {
    resolveSession: vi.fn(async (): Promise<{ userId: string } | null> => ({ userId: OWNER })),
  };
  const controller = new LeagueController(
    new LeagueService(repo as never, flags as never),
    sessions
  );
  const createLimit = vi.fn(async (_c: unknown, next: () => Promise<void>) => next());
  const app = new Hono<AppEnv>();
  app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
  app.route('/leagues', leagueRoutes(controller, createLimit as never));
  return { app, repo, flags, sessions, createLimit, controller };
};

const post = (app: Hono<AppEnv>, body: unknown) =>
  app.request('/leagues', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

let ctx: ReturnType<typeof build>;
beforeEach(() => {
  ctx = build();
});

describe('flag off', () => {
  it.each([
    ['GET', '/leagues'],
    ['GET', `/leagues/${ID}`],
    ['POST', '/leagues'],
  ])('%s %s is a 404, before any sign-in check', async (method, path) => {
    ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: false });
    const res = await ctx.app.request(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: method === 'POST' ? JSON.stringify({ name: 'Racha' }) : undefined,
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'NOT_FOUND' });
    expect(ctx.sessions.resolveSession).not.toHaveBeenCalled();
    expect(ctx.repo.create).not.toHaveBeenCalled();
  });

  it('reads the flags once per request', async () => {
    await ctx.app.request('/leagues');
    expect(ctx.flags.getFlags).toHaveBeenCalledTimes(1);
  });
});

describe('anonymous with the flag on', () => {
  it.each([
    ['GET', '/leagues'],
    ['GET', `/leagues/${ID}`],
    ['POST', '/leagues'],
  ])('%s %s is a 401 UNAUTHORIZED', async (method, path) => {
    ctx.sessions.resolveSession.mockResolvedValue(null);
    const res = await ctx.app.request(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: method === 'POST' ? JSON.stringify({ name: 'Racha' }) : undefined,
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: 'UNAUTHORIZED' });
    expect(ctx.repo.create).not.toHaveBeenCalled();
    expect(ctx.repo.listByOwner).not.toHaveBeenCalled();
    expect(ctx.repo.findOwned).not.toHaveBeenCalled();
  });
});

describe('GET /leagues', () => {
  it('lists the leagues of the signed-in user', async () => {
    const res = await ctx.app.request('/leagues');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      leagues: [
        { id: ID, name: 'Racha', placeName: null, createdAt: detail.createdAt, playerCount: 1 },
      ],
    });
    expect(ctx.repo.listByOwner).toHaveBeenCalledWith(OWNER);
  });
});

describe('GET /leagues/:leagueId', () => {
  it('returns the league with its players for the owner', async () => {
    const res = await ctx.app.request(`/leagues/${ID}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ league: detail });
    expect(ctx.repo.findOwned).toHaveBeenCalledWith(ID, OWNER);
  });

  it('is a 404 LEAGUE_NOT_FOUND when it is not the caller league', async () => {
    ctx.repo.findOwned.mockResolvedValue(null);
    const res = await ctx.app.request(`/leagues/${ID}`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
  });

  it('is a 400 for an id that is not 21 letters and digits', async () => {
    const res = await ctx.app.request('/leagues/short');
    expect(res.status).toBe(400);
    expect(ctx.repo.findOwned).not.toHaveBeenCalled();
  });
});

describe('POST /leagues', () => {
  it('creates the league for the signed-in user and answers 201 { league }', async () => {
    const res = await post(ctx.app, { name: '  Racha  ', players: [' Ana ', '', '  ', 'Bia'] });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ league: detail });
    expect(ctx.repo.create).toHaveBeenCalledWith(OWNER, 'Racha', ['Ana', 'Bia'], noDetails);
    expect(ctx.createLimit).toHaveBeenCalledOnce();
  });

  it('defaults the players to none', async () => {
    await post(ctx.app, { name: 'Racha' });
    expect(ctx.repo.create).toHaveBeenCalledWith(OWNER, 'Racha', [], noDetails);
  });

  it('passes the optional details, a missing field becoming null', async () => {
    await post(ctx.app, {
      name: 'Racha',
      details: { placeName: 'Quadra', playTime: '19:30', costPerPlayerCents: 2000, mapUrl: null },
    });
    expect(ctx.repo.create).toHaveBeenCalledWith(OWNER, 'Racha', [], {
      placeName: 'Quadra',
      mapUrl: null,
      playTime: '19:30',
      costPerPlayerCents: 2000,
      maxPlayers: null,
    });
  });

  it('is a 409 LEAGUE_PLAYER_NAME_TAKEN when the repository reports a duplicate', async () => {
    ctx.repo.create.mockResolvedValue({ ok: false, reason: 'player_name_taken' });
    const res = await post(ctx.app, { name: 'Racha', players: ['Ana', 'ana'] });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_PLAYER_NAME_TAKEN' });
  });

  it.each([
    ['an empty name', { name: '' }],
    ['a blank name', { name: '   ' }],
    ['a name of 61 characters', { name: 'n'.repeat(61) }],
    ['no name', {}],
    ['a player name of 51 characters', { name: 'Racha', players: ['n'.repeat(51)] }],
    ['31 players', { name: 'Racha', players: Array.from({ length: 31 }, (_, i) => `P${i}`) }],
    ['players that are not strings', { name: 'Racha', players: [1] }],
    ['an empty place name', { name: 'R', details: { placeName: '' } }],
    ['a place name over 100 characters', { name: 'R', details: { placeName: 'p'.repeat(101) } }],
    ['a map link over 500 characters', { name: 'R', details: { mapUrl: 'm'.repeat(501) } }],
    ['a map link that is not https', { name: 'R', details: { mapUrl: 'http://maps.example.com' } }],
    ['a script link', { name: 'R', details: { mapUrl: 'javascript:alert(1)' } }],
    ['a time that is not HH:MM', { name: 'R', details: { playTime: '7pm' } }],
    ['the time 24:00', { name: 'R', details: { playTime: '24:00' } }],
    ['a negative cost', { name: 'R', details: { costPerPlayerCents: -1 } }],
    ['a fractional cost', { name: 'R', details: { costPerPlayerCents: 10.5 } }],
    ['1 vaga', { name: 'R', details: { maxPlayers: 1 } }],
    ['101 vagas', { name: 'R', details: { maxPlayers: 101 } }],
    ['details that are not an object', { name: 'R', details: 'Quadra' }],
  ])('is a 400 VALIDATION_ERROR for %s', async (_label, body) => {
    const res = await post(ctx.app, body);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(ctx.repo.create).not.toHaveBeenCalled();
  });

  it('accepts 30 players and a 60 character name, and counts only non-blank lines', async () => {
    const players = [...Array.from({ length: 30 }, (_, i) => `P${i}`), '', '   '];
    const res = await post(ctx.app, { name: 'n'.repeat(60), players });
    expect(res.status).toBe(201);
  });
});

const send = (method: string, path: string, body?: unknown) =>
  ctx.app.request(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const PID = '3f0e1c2a-8b4d-4e6f-9a1b-2c3d4e5f6a7b';

describe.each([
  ['PATCH', `/leagues/${ID}`, { name: 'Novo' }],
  ['POST', `/leagues/${ID}/players`, { name: 'Bia' }],
  ['PATCH', `/leagues/${ID}/players/${PID}`, { role: null }],
  ['DELETE', `/leagues/${ID}/players/${PID}`, undefined],
])('%s %s', (method, path, body) => {
  it('is a 404 with the flag off, before any sign-in check, and writes nothing', async () => {
    ctx.flags.getFlags.mockResolvedValue({ [LEAGUE_FLAG]: false });
    const res = await send(method, path, body);
    expect(res.status).toBe(404);
    expect(ctx.sessions.resolveSession).not.toHaveBeenCalled();
    expect(ctx.repo.update).not.toHaveBeenCalled();
    expect(ctx.repo.addPlayer).not.toHaveBeenCalled();
    expect(ctx.repo.updatePlayer).not.toHaveBeenCalled();
    expect(ctx.repo.removePlayer).not.toHaveBeenCalled();
  });

  it('is a 401 when anonymous, and writes nothing', async () => {
    ctx.sessions.resolveSession.mockResolvedValue(null);
    const res = await send(method, path, body);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: 'UNAUTHORIZED' });
    expect(ctx.repo.update).not.toHaveBeenCalled();
    expect(ctx.repo.addPlayer).not.toHaveBeenCalled();
    expect(ctx.repo.updatePlayer).not.toHaveBeenCalled();
    expect(ctx.repo.removePlayer).not.toHaveBeenCalled();
  });

  it('is a 404 LEAGUE_NOT_FOUND when the league is not the caller', async () => {
    const rejected = { ok: false, reason: 'league_not_found' };
    ctx.repo.update.mockResolvedValue(rejected);
    ctx.repo.addPlayer.mockResolvedValue(rejected);
    ctx.repo.updatePlayer.mockResolvedValue(rejected);
    ctx.repo.removePlayer.mockResolvedValue(rejected);
    const res = await send(method, path, body);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
  });
});

describe('PATCH /leagues/:leagueId', () => {
  it('passes the trimmed patch for the signed-in user and answers { league }', async () => {
    const res = await send('PATCH', `/leagues/${ID}`, {
      name: ' Novo ',
      details: { placeName: null, maxPlayers: 12 },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ league: detail });
    expect(ctx.repo.update).toHaveBeenCalledWith(OWNER, ID, {
      name: 'Novo',
      details: { placeName: null, maxPlayers: 12 },
    });
  });

  it('is a 400 for an empty body', async () => {
    const res = await send('PATCH', `/leagues/${ID}`, {});
    expect(res.status).toBe(400);
    expect(ctx.repo.update).not.toHaveBeenCalled();
  });
});

describe('POST /leagues/:leagueId/players', () => {
  it('adds a regular player with no role by default and answers 201 { league }', async () => {
    const res = await send('POST', `/leagues/${ID}/players`, { name: ' Bia ' });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ league: detail });
    expect(ctx.repo.addPlayer).toHaveBeenCalledWith(OWNER, ID, 'Bia', 'regular', null);
  });

  it('passes the kind and the role', async () => {
    await send('POST', `/leagues/${ID}/players`, {
      name: 'Bia',
      kind: 'rotating',
      role: 'goalkeeper',
    });
    expect(ctx.repo.addPlayer).toHaveBeenCalledWith(OWNER, ID, 'Bia', 'rotating', 'goalkeeper');
  });

  it.each([
    ['LEAGUE_PLAYER_NAME_TAKEN', 'player_name_taken', 409],
    ['LEAGUE_FULL', 'league_full', 409],
  ])('is a %s', async (code, reason, status) => {
    ctx.repo.addPlayer.mockResolvedValue({ ok: false, reason });
    const res = await send('POST', `/leagues/${ID}/players`, { name: 'Bia' });
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ code });
  });

  it.each([
    ['no name', {}],
    ['a blank name', { name: '  ' }],
    ['an unknown role', { name: 'Bia', role: 'striker' }],
    ['an unknown kind', { name: 'Bia', kind: 'guest' }],
  ])('is a 400 for %s', async (_label, body) => {
    const res = await send('POST', `/leagues/${ID}/players`, body);
    expect(res.status).toBe(400);
    expect(ctx.repo.addPlayer).not.toHaveBeenCalled();
  });
});

describe('PATCH /leagues/:leagueId/players/:playerId', () => {
  it('passes the fields present, role null included, and answers { league }', async () => {
    const res = await send('PATCH', `/leagues/${ID}/players/${PID}`, {
      kind: 'rotating',
      role: null,
      position: 0,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ league: detail });
    expect(ctx.repo.updatePlayer).toHaveBeenCalledWith(OWNER, ID, PID, {
      kind: 'rotating',
      role: null,
      position: 0,
    });
  });

  it.each([
    ['LEAGUE_PLAYER_NOT_FOUND', 'player_not_found', 404],
    ['LEAGUE_PLAYER_NAME_TAKEN', 'player_name_taken', 409],
    ['INVALID_LEAGUE_PLAYER_POSITION', 'invalid_position', 400],
  ])('is a %s', async (code, reason, status) => {
    ctx.repo.updatePlayer.mockResolvedValue({ ok: false, reason });
    const res = await send('PATCH', `/leagues/${ID}/players/${PID}`, { position: 3 });
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ code });
  });

  it.each([
    ['an empty body', {}],
    ['a negative position', { position: -1 }],
    ['an unknown role', { role: 'striker' }],
  ])('is a 400 for %s', async (_label, body) => {
    const res = await send('PATCH', `/leagues/${ID}/players/${PID}`, body);
    expect(res.status).toBe(400);
    expect(ctx.repo.updatePlayer).not.toHaveBeenCalled();
  });

  it('is a 400 for a player id that is not a uuid', async () => {
    expect((await send('PATCH', `/leagues/${ID}/players/abc`, { position: 0 })).status).toBe(400);
  });
});

describe('DELETE /leagues/:leagueId', () => {
  it('answers 204 with no body', async () => {
    const res = await send('DELETE', `/leagues/${ID}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(ctx.repo.delete).toHaveBeenCalledWith(OWNER, ID);
  });

  it('is a 404 LEAGUE_NOT_FOUND for a missing or foreign league, and the second delete', async () => {
    ctx.repo.delete.mockResolvedValue({ ok: false, reason: 'league_not_found' });
    const res = await send('DELETE', `/leagues/${ID}`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_NOT_FOUND' });
  });
});

describe('DELETE /leagues/:leagueId/players/:playerId', () => {
  it('answers 204 with no body', async () => {
    const res = await send('DELETE', `/leagues/${ID}/players/${PID}`);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(ctx.repo.removePlayer).toHaveBeenCalledWith(OWNER, ID, PID);
  });

  it('is a 404 LEAGUE_PLAYER_NOT_FOUND for a player that does not exist', async () => {
    ctx.repo.removePlayer.mockResolvedValue({ ok: false, reason: 'player_not_found' });
    const res = await send('DELETE', `/leagues/${ID}/players/${PID}`);
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: 'LEAGUE_PLAYER_NOT_FOUND' });
  });
});

describe('handlers without the sign-in check', () => {
  it('answer 401 when no user was set on the request', async () => {
    const app = new Hono<AppEnv>();
    app.onError(createErrorHandler({ warn: vi.fn(), error: vi.fn() } as never));
    app.get('/', (c) => ctx.controller.list(c));
    expect((await app.request('/')).status).toBe(401);
  });
});
