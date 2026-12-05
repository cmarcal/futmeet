import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { flagRoutes } from '../index.js';

const build = () => {
  const controller = { getFlags: vi.fn(async (c: Context) => c.json({ waitlist: true })) };
  const app = new Hono<AppEnv>();
  app.route('/flags', flagRoutes(controller as never));
  return { app, controller };
};

describe('flag routes', () => {
  it('GET /flags reaches the controller', async () => {
    const { app, controller } = build();
    const res = await app.request('/flags');
    expect(res.status).toBe(200);
    expect(controller.getFlags).toHaveBeenCalledOnce();
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s /flags is not served', async (method) => {
    const { app, controller } = build();
    const res = await app.request('/flags', { method });
    expect([404, 405]).toContain(res.status);
    expect(controller.getFlags).not.toHaveBeenCalled();
  });

  it.each(['PUT', 'POST', 'PATCH'])('%s /flags/waitlist is not served', async (method) => {
    const { app } = build();
    const res = await app.request('/flags/waitlist', { method });
    expect([404, 405]).toContain(res.status);
  });
});
