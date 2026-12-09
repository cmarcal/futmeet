import { describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import {
  addLeaguePlayerBodySchema,
  createLeagueBodySchema,
  leagueRoutes,
  updateLeagueBodySchema,
  updateLeaguePlayerBodySchema,
} from '../index.js';

const build = () => {
  const handler = () => vi.fn(async (c: Context) => c.json({ ok: true }));
  const pass = () => vi.fn(async (_c: Context, next: () => Promise<void>) => next());
  const controller = {
    requireEnabled: pass(),
    requireUser: pass(),
    create: handler(),
    list: handler(),
    get: handler(),
    update: handler(),
    addPlayer: handler(),
    updatePlayer: handler(),
    remove: handler(),
    removePlayer: handler(),
  };
  const createLimit = pass();
  const app = new Hono<AppEnv>();
  app.route('/leagues', leagueRoutes(controller as never, createLimit as never));
  return { app, controller, createLimit };
};

describe('league routes', () => {
  it.each([
    ['GET', '/leagues', 'list'],
    ['GET', `/leagues/${'a'.repeat(21)}`, 'get'],
  ] as const)(
    '%s %s runs the flag and sign-in checks, then the controller',
    async (method, path, name) => {
      const { app, controller } = build();
      expect((await app.request(path, { method })).status).toBe(200);
      expect(controller.requireEnabled).toHaveBeenCalledOnce();
      expect(controller.requireUser).toHaveBeenCalledOnce();
      expect(controller[name]).toHaveBeenCalledOnce();
    }
  );

  it('POST / is rate limited and validated before the controller', async () => {
    const { app, controller, createLimit } = build();
    const res = await app.request('/leagues', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Racha' }),
    });
    expect(res.status).toBe(200);
    expect(createLimit).toHaveBeenCalledOnce();
    expect(controller.create).toHaveBeenCalledOnce();
  });

  it.each([
    ['PUT', '/leagues'],
    ['PUT', `/leagues/${'a'.repeat(21)}/players`],
  ])('%s %s is not served', async (method, path) => {
    const { app } = build();
    expect([404, 405]).toContain((await app.request(path, { method })).status);
  });
});

const LID = 'a'.repeat(21);
const PID = '3f0e1c2a-8b4d-4e6f-9a1b-2c3d4e5f6a7b';
const send = (app: Hono<AppEnv>, method: string, path: string, body?: unknown) =>
  app.request(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

describe('league write routes', () => {
  it.each([
    ['PATCH', `/leagues/${LID}`, { name: 'Novo' }, 'update'],
    ['POST', `/leagues/${LID}/players`, { name: 'Ana' }, 'addPlayer'],
    ['PATCH', `/leagues/${LID}/players/${PID}`, { position: 0 }, 'updatePlayer'],
    ['DELETE', `/leagues/${LID}`, undefined, 'remove'],
    ['DELETE', `/leagues/${LID}/players/${PID}`, undefined, 'removePlayer'],
  ] as const)(
    '%s %s runs the flag and sign-in checks, then the controller',
    async (method, path, body, name) => {
      const { app, controller } = build();
      expect((await send(app, method, path, body)).status).toBe(200);
      expect(controller.requireEnabled).toHaveBeenCalledOnce();
      expect(controller.requireUser).toHaveBeenCalledOnce();
      expect(controller[name]).toHaveBeenCalledOnce();
    }
  );

  it.each([
    ['PATCH', `/leagues/short`, { name: 'Novo' }],
    ['PATCH', `/leagues/${LID}`, {}],
    ['POST', `/leagues/short/players`, { name: 'Ana' }],
    ['POST', `/leagues/${LID}/players`, { name: '' }],
    ['PATCH', `/leagues/${LID}/players/not-a-uuid`, { position: 0 }],
    ['PATCH', `/leagues/${LID}/players/${PID}`, {}],
    ['DELETE', `/leagues/${LID}/players/not-a-uuid`, undefined],
    ['DELETE', `/leagues/short`, undefined],
  ])('%s %s with an invalid request is a 400 before the controller', async (method, path, body) => {
    const { app, controller } = build();
    expect((await send(app, method, path, body)).status).toBe(400);
    expect(controller.update).not.toHaveBeenCalled();
    expect(controller.addPlayer).not.toHaveBeenCalled();
    expect(controller.updatePlayer).not.toHaveBeenCalled();
    expect(controller.removePlayer).not.toHaveBeenCalled();
    expect(controller.remove).not.toHaveBeenCalled();
  });
});

describe('updateLeagueBodySchema', () => {
  it('trims the name and keeps only the details that were sent, null included', () => {
    expect(updateLeagueBodySchema.parse({ name: ' Novo ' })).toEqual({ name: 'Novo' });
    expect(updateLeagueBodySchema.parse({ details: { placeName: null, maxPlayers: 12 } })).toEqual({
      details: { placeName: null, maxPlayers: 12 },
    });
  });

  it.each([
    ['an empty body', {}],
    ['empty details', { details: {} }],
    ['a blank name', { name: '  ' }],
    ['a name of 61 characters', { name: 'n'.repeat(61) }],
    ['an invalid time', { details: { playTime: '25:00' } }],
    ['one vaga', { details: { maxPlayers: 1 } }],
  ])('rejects %s', (_label, body) => {
    expect(updateLeagueBodySchema.safeParse(body).success).toBe(false);
  });
});

describe('addLeaguePlayerBodySchema', () => {
  it('defaults the kind to regular and the role to null', () => {
    expect(addLeaguePlayerBodySchema.parse({ name: ' Ana ' })).toEqual({
      name: 'Ana',
      kind: 'regular',
      role: null,
    });
    expect(
      addLeaguePlayerBodySchema.parse({ name: 'Bia', kind: 'rotating', role: 'goalkeeper' })
    ).toEqual({ name: 'Bia', kind: 'rotating', role: 'goalkeeper' });
  });

  it.each([
    ['no name', {}],
    ['a name of 51 characters', { name: 'n'.repeat(51) }],
    ['a kind that does not exist', { name: 'A', kind: 'guest' }],
    ['a role that does not exist', { name: 'A', role: 'striker' }],
  ])('rejects %s', (_label, body) => {
    expect(addLeaguePlayerBodySchema.safeParse(body).success).toBe(false);
  });
});

describe('updateLeaguePlayerBodySchema', () => {
  it('accepts any one field, a null role and position 0', () => {
    expect(updateLeaguePlayerBodySchema.parse({ role: null })).toEqual({ role: null });
    expect(updateLeaguePlayerBodySchema.parse({ position: 0 })).toEqual({ position: 0 });
    expect(updateLeaguePlayerBodySchema.parse({ name: ' Ana ', kind: 'rotating' })).toEqual({
      name: 'Ana',
      kind: 'rotating',
    });
  });

  it.each([
    ['an empty body', {}],
    ['a negative position', { position: -1 }],
    ['a fractional position', { position: 1.5 }],
    ['a role that does not exist', { role: 'striker' }],
    ['a blank name', { name: ' ' }],
  ])('rejects %s', (_label, body) => {
    expect(updateLeaguePlayerBodySchema.safeParse(body).success).toBe(false);
  });
});

describe('createLeagueBodySchema', () => {
  it('trims the name and the players and drops blank lines', () => {
    expect(
      createLeagueBodySchema.parse({ name: ' Racha ', players: [' Ana', '\t', 'Bia ', ''] })
    ).toMatchObject({ name: 'Racha', players: ['Ana', 'Bia'] });
  });

  it('defaults every detail to null and keeps the ones given, accepting a plain address', () => {
    const none = {
      placeName: null,
      mapUrl: null,
      playTime: null,
      costPerPlayerCents: null,
      maxPlayers: null,
    };
    expect(createLeagueBodySchema.parse({ name: 'R' }).details).toEqual(none);
    expect(createLeagueBodySchema.parse({ name: 'R', details: {} }).details).toEqual(none);
    expect(
      createLeagueBodySchema.parse({
        name: 'R',
        details: { mapUrl: 'Rua A, 12: fundos', costPerPlayerCents: 0, maxPlayers: 2 },
      }).details
    ).toEqual({ ...none, mapUrl: 'Rua A, 12: fundos', costPerPlayerCents: 0, maxPlayers: 2 });
  });

  it('keeps duplicate names for the database to reject', () => {
    expect(createLeagueBodySchema.parse({ name: 'R', players: ['Ana', 'ana'] }).players).toEqual([
      'Ana',
      'ana',
    ]);
  });
});
