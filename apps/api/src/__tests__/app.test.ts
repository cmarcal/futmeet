import { describe, it, expect, vi } from 'vitest';
import type { Context } from 'hono';
import { buildConfig } from '@core/config/index.js';
import { createApp } from '../app.js';

const config = buildConfig({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://x',
  API_KEY: 'k',
  SESSION_SECRET: 's'.repeat(32),
});

const handler = () => vi.fn(async (c: Context) => c.json({ ok: true }));

const build = () => {
  const roomController = { createRoom: handler(), getRoom: handler() };
  const gameController = { createGame: handler(), getGame: handler() };
  const checkReady = vi.fn().mockResolvedValue(undefined);
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const app = createApp({
    config,
    logger,
    roomController: roomController as never,
    gameController: gameController as never,
    checkReady,
  });
  return { app, roomController, gameController, checkReady, logger };
};

const auth = { 'x-api-key': 'k' };

describe('createApp', () => {
  it('mounts the room routes under /api/v1/rooms', async () => {
    const { app, roomController } = build();
    const res = await app.request('/api/v1/rooms', { method: 'POST', headers: auth });
    expect(res.status).toBe(200);
    expect(roomController.createRoom).toHaveBeenCalledOnce();
  });

  it('mounts the game routes under /api/v1/games', async () => {
    const { app, gameController } = build();
    const res = await app.request(`/api/v1/games/${'g'.repeat(21)}`, { headers: auth });
    expect(res.status).toBe(200);
    expect(gameController.getGame).toHaveBeenCalledOnce();
  });

  it('does not serve the old unversioned paths', async () => {
    const { app } = build();
    expect((await app.request('/rooms', { method: 'POST', headers: auth })).status).toBe(404);
  });

  it('serves /health and /ready, with /ready backed by checkReady', async () => {
    const { app, checkReady } = build();
    expect((await app.request('/health')).status).toBe(200);
    expect((await app.request('/ready')).status).toBe(200);
    expect(checkReady).toHaveBeenCalledOnce();
  });

  it('is a plain fetch handler: no I/O until a request arrives', () => {
    const { app, checkReady, logger } = build();
    expect(typeof app.fetch).toBe('function');
    expect(checkReady).not.toHaveBeenCalled();
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('logs every request with its request id', async () => {
    const { app, logger } = build();
    const res = await app.request('/health');
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ reqId: res.headers.get('x-request-id'), statusCode: 200 }),
      'request completed'
    );
  });
});
