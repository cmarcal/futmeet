import { describe, it, expect, vi, afterEach } from 'vitest';
import { Hono } from 'hono';
import type { AppConfig } from '@core/config/index.js';
import { createErrorHandler } from '@core/error/index.js';
import type { AppEnv } from '@core/http/index.js';
import { createLogger } from '@core/logger/index.js';
import {
  createRateLimiters,
  isHealthPath,
  isReadyPath,
  isSessionPath,
  rateLimit,
} from '../rate-limit.js';
import { createSessionCookieValue } from '../session.js';

const silent = createLogger('error', { error: () => undefined } as unknown as Console);

const config = {
  rateLimitMax: 7,
  rateLimitCreateMax: 3,
  rateLimitSessionMax: 5,
  sessionSecret: 's'.repeat(32),
  trustProxy: true,
} as unknown as AppConfig;

const appWith = (middleware: ReturnType<typeof rateLimit>): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();
  app.onError(createErrorHandler(silent));
  app.use('*', middleware);
  app.get('/x', (c) => c.text('ok'));
  return app;
};

afterEach(() => {
  vi.useRealTimers();
});

describe('rateLimit', () => {
  it('allows max requests, then answers 429 RATE_LIMITED with retry-after', async () => {
    const app = appWith(rateLimit({ max: 2, windowMs: 60_000, key: () => 'k' }));
    expect((await app.request('/x')).status).toBe(200);
    const second = await app.request('/x');
    expect(second.status).toBe(200);
    expect(second.headers.get('x-ratelimit-remaining')).toBe('0');
    const blocked = await app.request('/x');
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
    expect(blocked.headers.get('x-ratelimit-limit')).toBe('2');
    expect(await blocked.json()).toEqual({
      code: 'RATE_LIMITED',
      message: 'Rate limit exceeded, retry in 60 seconds',
    });
  });

  it('starts a new window once the previous one expired', async () => {
    vi.useFakeTimers();
    const app = appWith(rateLimit({ max: 1, windowMs: 1_000, key: () => 'k' }));
    expect((await app.request('/x')).status).toBe(200);
    expect((await app.request('/x')).status).toBe(429);
    vi.advanceTimersByTime(1_001);
    expect((await app.request('/x')).status).toBe(200);
  });

  it('keeps separate counters per key', async () => {
    const app = appWith(
      rateLimit({ max: 1, windowMs: 60_000, key: (c) => c.req.header('x-id') ?? '' })
    );
    expect((await app.request('/x', { headers: { 'x-id': 'a' } })).status).toBe(200);
    expect((await app.request('/x', { headers: { 'x-id': 'b' } })).status).toBe(200);
    expect((await app.request('/x', { headers: { 'x-id': 'a' } })).status).toBe(429);
  });

  it('does not count requests the skip predicate matches', async () => {
    const app = appWith(rateLimit({ max: 1, windowMs: 60_000, key: () => 'k', skip: () => true }));
    for (let i = 0; i < 3; i++) expect((await app.request('/x')).status).toBe(200);
  });

  it('sweeps expired windows once the store reaches the sweep size', async () => {
    vi.useFakeTimers();
    const app = appWith(
      rateLimit({ max: 1, windowMs: 1_000, sweepAt: 2, key: (c) => c.req.header('x-id') ?? '' })
    );
    await app.request('/x', { headers: { 'x-id': 'a' } });
    await app.request('/x', { headers: { 'x-id': 'b' } });
    vi.advanceTimersByTime(1_001);
    expect((await app.request('/x', { headers: { 'x-id': 'a' } })).status).toBe(200);
    expect((await app.request('/x', { headers: { 'x-id': 'a' } })).status).toBe(429);
  });
});

describe('rateLimit sweep throttling', () => {
  const iterationsDuring = async (sweepAt: number): Promise<number> => {
    const app = appWith(
      rateLimit({ max: 5, windowMs: 60_000, sweepAt, key: (c) => c.req.header('x-id') ?? '' })
    );
    const hit = (id: string) => app.request('/x', { headers: { 'x-id': id } });
    await hit('a');
    await hit('b');
    const iterate = vi.spyOn(Map.prototype, Symbol.iterator as never);
    await hit('c');
    await hit('d');
    await hit('e');
    const calls = iterate.mock.calls.length;
    iterate.mockRestore();
    return calls;
  };

  it('does not rescan the store on later requests inside the same window', async () => {
    const withoutSweeps = await iterationsDuring(1_000_000);
    const throttled = await iterationsDuring(1);
    expect(throttled).toBe(withoutSweeps);
  });
});

describe('createRateLimiters', () => {
  const hit = (limiter: ReturnType<typeof rateLimit>, headers: Record<string, string> = {}) =>
    appWith(limiter).request('/x', { headers });

  it('takes the global budget from config and skips /health', async () => {
    const { global } = createRateLimiters(config);
    const app = new Hono<AppEnv>();
    app.use('*', global);
    app.get('/health', (c) => c.text('ok'));
    const res = await app.request('/health');
    expect(res.headers.get('x-ratelimit-limit')).toBeNull();
    const other = await appWith(global).request('/x');
    expect(other.headers.get('x-ratelimit-limit')).toBe('7');
  });

  it('keys the global budget on the session id when the cookie is valid, otherwise the IP', async () => {
    const { global } = createRateLimiters({ ...config, rateLimitMax: 1 } as AppConfig);
    const app = appWith(global);
    const cookie = `fm_session=${await createSessionCookieValue(config.sessionSecret, 60)}`;
    expect((await app.request('/x', { headers: { cookie } })).status).toBe(200);
    expect((await app.request('/x', { headers: { cookie } })).status).toBe(429);
    expect((await app.request('/x', { headers: { 'x-forwarded-for': '1.1.1.1' } })).status).toBe(
      200
    );
    expect((await app.request('/x', { headers: { cookie: 'fm_session=bad.1.x' } })).status).toBe(
      200
    );
  });

  it('takes the creation budget from config and keys on the IP, not the session', async () => {
    const { create } = createRateLimiters(config);
    const first = await hit(create, { 'x-forwarded-for': '8.8.8.8', cookie: 'fm_session=a' });
    expect(first.headers.get('x-ratelimit-limit')).toBe('3');
    const app = appWith(create);
    await app.request('/x', { headers: { 'x-forwarded-for': '8.8.8.8' } });
    await app.request('/x', { headers: { 'x-forwarded-for': '8.8.8.8' } });
    expect((await app.request('/x', { headers: { 'x-forwarded-for': '8.8.8.8' } })).status).toBe(
      429
    );
  });

  it('takes the session budget from config', async () => {
    const { session } = createRateLimiters(config);
    expect((await hit(session)).headers.get('x-ratelimit-limit')).toBe('5');
  });
});

describe('path helpers', () => {
  it('matches /health with and without a trailing slash', () => {
    expect(isHealthPath('/health')).toBe(true);
    expect(isHealthPath('/health/')).toBe(true);
    expect(isHealthPath('/health/x')).toBe(false);
    expect(isHealthPath('/')).toBe(false);
  });

  it('matches /ready with and without a trailing slash', () => {
    expect(isReadyPath('/ready')).toBe(true);
    expect(isReadyPath('/ready/')).toBe(true);
    expect(isReadyPath('/ready/x')).toBe(false);
  });

  it('matches the session path with and without a trailing slash', () => {
    expect(isSessionPath('/api/v1/session')).toBe(true);
    expect(isSessionPath('/api/v1/session/')).toBe(true);
    expect(isSessionPath('/api/v1/session/x')).toBe(false);
  });
});
