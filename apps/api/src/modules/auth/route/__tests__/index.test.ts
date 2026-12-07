import { describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { authRoutes } from '../index.js';

const build = () => {
  const handler = () => vi.fn(async (c: Context) => c.json({ ok: true }));
  const controller = {
    requireEnabled: vi.fn(async (_c: Context, next: () => Promise<void>) => next()),
    start: handler(),
    callback: handler(),
    me: handler(),
    logout: handler(),
  };
  const app = new Hono<AppEnv>();
  app.route('/auth', authRoutes(controller as never));
  return { app, controller };
};

describe('auth routes', () => {
  it.each([
    ['GET', '/auth/google/start', 'start'],
    ['GET', '/auth/google/callback?code=c&state=s', 'callback'],
    ['GET', '/auth/me', 'me'],
    ['POST', '/auth/logout', 'logout'],
  ] as const)('%s %s reaches the controller behind the flag check', async (method, path, name) => {
    const { app, controller } = build();
    const res = await app.request(path, { method });
    expect(res.status).toBe(200);
    expect(controller.requireEnabled).toHaveBeenCalledOnce();
    expect(controller[name]).toHaveBeenCalledOnce();
  });

  it('answers 400 on an oversized state', async () => {
    const { app, controller } = build();
    const res = await app.request(`/auth/google/callback?state=${'a'.repeat(300)}`);
    expect(res.status).toBe(400);
    expect(controller.callback).not.toHaveBeenCalled();
  });

  it.each([
    ['POST', '/auth/me'],
    ['GET', '/auth/logout'],
    ['POST', '/auth/google/start'],
  ])('%s %s is not served', async (method, path) => {
    const { app } = build();
    const res = await app.request(path, { method });
    expect([404, 405]).toContain(res.status);
  });
});
