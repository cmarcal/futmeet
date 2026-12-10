import { describe, it, expect, vi } from 'vitest';
import type { Context } from 'hono';
import { buildConfig } from '@core/config/index.js';
import { createApp } from '../app.js';
import { createMemoryRateLimit } from '@core/security/memory-rate-limit.js';

const config = buildConfig({
  ENVIRONMENT: 'test',
  API_KEY: 'k',
  SESSION_SECRET: 's'.repeat(32),
});

const handler = () => vi.fn(async (c: Context) => c.json({ ok: true }));

const build = () => {
  const roomController = { createRoom: handler(), getRoom: handler() };
  const gameController = { createGame: handler(), getGame: handler() };
  const flagController = { getFlags: handler() };
  const pass = async (_c: Context, next: () => Promise<void>) => next();
  const leagueController = { requireEnabled: pass, requireUser: pass, list: handler() };
  const checkReady = vi.fn().mockResolvedValue(undefined);
  const readiness = { check: checkReady };
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const app = createApp({
    config,
    logger,
    roomController: roomController as never,
    gameController: gameController as never,
    flagController: flagController as never,
    authController: {} as never,
    leagueController: leagueController as never,
    leagueRoundController: {} as never,
    leagueScoreController: {} as never,
    leagueShareController: { requireEnabled: async () => undefined } as never,
    readiness,
    rateLimits: {},
  });
  return {
    app,
    roomController,
    gameController,
    flagController,
    leagueController,
    checkReady,
    logger,
  };
};

const auth = { 'x-api-key': 'k' };

const postBytes = (app: ReturnType<typeof build>['app'], bytes: number) =>
  app.request('/api/v1/rooms', {
    method: 'POST',
    headers: { ...auth, 'content-type': 'application/json', 'content-length': String(bytes) },
    body: 'x'.repeat(bytes),
  });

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

  it('mounts the league routes under /api/v1/leagues', async () => {
    const { app, leagueController } = build();
    const res = await app.request('/api/v1/leagues', { headers: auth });
    expect(res.status).toBe(200);
    expect(leagueController.list).toHaveBeenCalledOnce();
  });

  it('mounts the flags route under /api/v1/flags, read only', async () => {
    const { app, flagController } = build();
    const res = await app.request('/api/v1/flags', { headers: auth });
    expect(res.status).toBe(200);
    expect(flagController.getFlags).toHaveBeenCalledOnce();
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const write = await app.request('/api/v1/flags', { method, headers: auth });
      expect([404, 405]).toContain(write.status);
    }
    expect(flagController.getFlags).toHaveBeenCalledOnce();
  });

  it('passes unexpected route errors to reportError and keeps the generic 500', async () => {
    const reportError = vi.fn();
    const boom = new Error('boom');
    const app = createApp({
      config,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      roomController: {
        createRoom: vi.fn(async () => {
          throw boom;
        }),
      } as never,
      gameController: {} as never,
      flagController: {} as never,
      authController: {} as never,
      leagueController: {} as never,
      leagueRoundController: {} as never,
      leagueScoreController: {} as never,
      leagueShareController: { requireEnabled: async () => undefined } as never,
      readiness: { check: vi.fn() },
      rateLimits: {},
      reportError,
    });
    const res = await app.request('/api/v1/rooms', { method: 'POST', headers: auth });
    expect(res.status).toBe(500);
    expect(reportError).toHaveBeenCalledWith(boom);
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

  it('rejects a body over 1 MiB with 413 before it reaches the controller', async () => {
    const { app, roomController } = build();
    const res = await postBytes(app, 1024 * 1024 + 1);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request body too large',
    });
    expect(roomController.createRoom).not.toHaveBeenCalled();
  });

  it('accepts a body of exactly 1 MiB', async () => {
    const { app, roomController } = build();
    const res = await postBytes(app, 1024 * 1024);
    expect(res.status).toBe(200);
    expect(roomController.createRoom).toHaveBeenCalledOnce();
  });

  it('rate limits /ready because each call runs a database query', async () => {
    const limited = buildConfig({
      ENVIRONMENT: 'test',
      API_KEY: 'k',
      SESSION_SECRET: 's'.repeat(32),
    });
    const check = vi.fn().mockResolvedValue(undefined);
    const app = createApp({
      config: limited,
      logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      roomController: {} as never,
      gameController: {} as never,
      flagController: {} as never,
      authController: {} as never,
      leagueController: {} as never,
      leagueRoundController: {} as never,
      leagueScoreController: {} as never,
      leagueShareController: { requireEnabled: async () => undefined } as never,
      readiness: { check },
      rateLimits: { ready: createMemoryRateLimit(2) },
    });
    const statuses: number[] = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await app.request('/ready')).status);
    expect(statuses).toEqual([200, 200, 429]);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it('logs every request with its request id', async () => {
    const { app, logger } = build();
    const res = await app.request('/health');
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: res.headers.get('x-request-id'), status: 200 }),
      'request completed'
    );
  });
});
