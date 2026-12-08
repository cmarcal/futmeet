import { describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { createLeagueBodySchema, leagueRoutes } from '../index.js';

const build = () => {
  const handler = () => vi.fn(async (c: Context) => c.json({ ok: true }));
  const pass = () => vi.fn(async (_c: Context, next: () => Promise<void>) => next());
  const controller = {
    requireEnabled: pass(),
    requireUser: pass(),
    create: handler(),
    list: handler(),
    get: handler(),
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
    ['DELETE', `/leagues/${'a'.repeat(21)}`],
    ['PATCH', `/leagues/${'a'.repeat(21)}`],
  ])('%s %s is not served', async (method, path) => {
    const { app } = build();
    expect([404, 405]).toContain((await app.request(path, { method })).status);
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
