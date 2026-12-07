import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { ConfigError, type AppConfig, type RateLimitBinding } from '@core/config/index.js';
import { createErrorHandler } from '@core/error/index.js';
import type { AppEnv } from '@core/http/index.js';
import { createLogger } from '@core/logger/index.js';
import {
  createRateLimiters,
  isFlagsPath,
  isHealthPath,
  isReadyPath,
  isSessionPath,
  rateLimit,
} from '../rate-limit.js';
import { createSessionCookieValue } from '../session.js';

const silent = createLogger('error', { error: () => undefined } as unknown as Console);

const config = {
  sessionSecret: 's'.repeat(32),
  trustProxy: true,
} as unknown as AppConfig;

/** Succeeds until `max` calls per key, like the real binding; records every key it saw. */
const fakeBinding = (max: number): RateLimitBinding & { keys: string[] } => {
  const counts = new Map<string, number>();
  const keys: string[] = [];
  return {
    keys,
    limit: async ({ key }) => {
      keys.push(key);
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { success: count <= max };
    },
  };
};

const appWith = (middleware: ReturnType<typeof rateLimit>): Hono<AppEnv> => {
  const app = new Hono<AppEnv>();
  app.onError(createErrorHandler(silent));
  app.use('*', middleware);
  app.get('/x', (c) => c.text('ok'));
  return app;
};

describe('rateLimit', () => {
  it('lets requests through until the binding reports no success, then answers 429 with retry-after', async () => {
    const app = appWith(rateLimit({ binding: fakeBinding(2), key: () => 'k' }));
    expect((await app.request('/x')).status).toBe(200);
    expect((await app.request('/x')).status).toBe(200);
    const blocked = await app.request('/x');
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('retry-after')).toBe('60');
    expect(await blocked.json()).toEqual({
      code: 'RATE_LIMITED',
      message: 'Rate limit exceeded, retry in 60 seconds',
    });
  });

  it('passes the key to the binding and keeps separate counters per key', async () => {
    const binding = fakeBinding(1);
    const app = appWith(rateLimit({ binding, key: (c) => c.req.header('x-id') ?? '' }));
    expect((await app.request('/x', { headers: { 'x-id': 'a' } })).status).toBe(200);
    expect((await app.request('/x', { headers: { 'x-id': 'b' } })).status).toBe(200);
    expect((await app.request('/x', { headers: { 'x-id': 'a' } })).status).toBe(429);
    expect(binding.keys).toEqual(['a', 'b', 'a']);
  });

  it('does not call the binding for requests the skip predicate matches', async () => {
    const binding = fakeBinding(0);
    const app = appWith(rateLimit({ binding, key: () => 'k', skip: () => true }));
    for (let i = 0; i < 3; i++) expect((await app.request('/x')).status).toBe(200);
    expect(binding.keys).toEqual([]);
  });

  it('lets every request through when there is no binding', async () => {
    const app = appWith(rateLimit({ binding: undefined, key: () => 'k' }));
    for (let i = 0; i < 3; i++) expect((await app.request('/x')).status).toBe(200);
  });

  it('sends no x-ratelimit headers', async () => {
    const res = await appWith(rateLimit({ binding: fakeBinding(5), key: () => 'k' })).request('/x');
    expect(res.headers.get('x-ratelimit-limit')).toBeNull();
    expect(res.headers.get('x-ratelimit-remaining')).toBeNull();
  });
});

describe('createRateLimiters', () => {
  const all = () => ({
    global: fakeBinding(1),
    create: fakeBinding(1),
    session: fakeBinding(1),
    ready: fakeBinding(1),
  });
  const ip = (address: string) => ({ 'cf-connecting-ip': address });

  it('keys the global budget on the session id when the cookie is valid, otherwise the IP', async () => {
    const bindings = all();
    const app = appWith(createRateLimiters(config, bindings, silent).global);
    const value = await createSessionCookieValue(config.sessionSecret, 60);
    const cookie = `fm_session=${value}`;
    expect((await app.request('/x', { headers: { cookie } })).status).toBe(200);
    expect((await app.request('/x', { headers: { cookie } })).status).toBe(429);
    expect((await app.request('/x', { headers: ip('1.1.1.1') })).status).toBe(200);
    expect(
      (await app.request('/x', { headers: { ...ip('2.2.2.2'), cookie: 'fm_session=bad.1.x' } }))
        .status
    ).toBe(200);
    const [first, second, third, fourth] = bindings.global.keys;
    expect(first).toMatch(/^session:/);
    expect(second).toBe(first);
    expect([third, fourth]).toEqual(['1.1.1.1', '2.2.2.2']);
  });

  it('skips /health and /ready in the global budget', async () => {
    const bindings = all();
    const { global } = createRateLimiters(config, bindings, silent);
    const app = new Hono<AppEnv>();
    app.use('*', global);
    app.get('/health', (c) => c.text('ok'));
    app.get('/ready', (c) => c.text('ok'));
    for (let i = 0; i < 3; i++) {
      expect((await app.request('/health')).status).toBe(200);
      expect((await app.request('/ready')).status).toBe(200);
    }
    expect(bindings.global.keys).toEqual([]);
  });

  it('keys the create and session budgets on the IP even with a valid session', async () => {
    const bindings = all();
    const limiters = createRateLimiters(config, bindings, silent);
    const cookie = `fm_session=${await createSessionCookieValue(config.sessionSecret, 60)}`;
    const headers = { ...ip('8.8.8.8'), cookie };
    for (const name of ['create', 'session'] as const) {
      const app = appWith(limiters[name]);
      expect((await app.request('/x', { headers })).status).toBe(200);
      expect((await app.request('/x', { headers: { ...headers, cookie: 'other' } })).status).toBe(
        429
      );
      expect(bindings[name].keys).toEqual(['8.8.8.8', '8.8.8.8']);
    }
  });

  it('applies the ready budget to /ready only, keyed by IP', async () => {
    const bindings = all();
    const app = new Hono<AppEnv>();
    app.onError(createErrorHandler(silent));
    app.use('*', createRateLimiters(config, bindings, silent).ready);
    app.get('/ready', (c) => c.text('ok'));
    app.get('/x', (c) => c.text('ok'));
    expect((await app.request('/ready', { headers: ip('3.3.3.3') })).status).toBe(200);
    expect((await app.request('/ready', { headers: ip('3.3.3.3') })).status).toBe(429);
    for (let i = 0; i < 3; i++) expect((await app.request('/x')).status).toBe(200);
    expect(bindings.ready.keys).toEqual(['3.3.3.3', '3.3.3.3']);
  });

  it('warns once, naming the budgets, when bindings are missing', () => {
    const warn = vi.fn();
    createRateLimiters(config, { global: fakeBinding(1) }, { ...silent, warn });
    expect(warn).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(
      { budgets: ['create', 'session', 'ready'] },
      'Rate limit binding missing, budget not enforced'
    );
  });

  it('does not warn when every binding is present', () => {
    const warn = vi.fn();
    createRateLimiters(config, all(), { ...silent, warn });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('createRateLimiters in production and preview', () => {
  const partial = { global: fakeBinding(1), create: fakeBinding(1) };

  it.each(['production', 'preview'])(
    'throws a ConfigError naming the missing bindings in %s',
    (environment) => {
      const error = vi.fn();
      const build = () =>
        createRateLimiters({ ...config, environment } as AppConfig, partial, { ...silent, error });
      expect(build).toThrow(ConfigError);
      try {
        build();
      } catch (err) {
        expect((err as ConfigError).issues.map((issue) => issue.variable)).toEqual([
          'RL_SESSION',
          'RL_READY',
        ]);
        expect((err as ConfigError).message).toContain('RL_SESSION');
      }
    }
  );

  it.each(['production', 'preview'])(
    'builds in %s when every binding is present',
    (environment) => {
      const all = {
        global: fakeBinding(1),
        create: fakeBinding(1),
        session: fakeBinding(1),
        ready: fakeBinding(1),
      };
      expect(() =>
        createRateLimiters({ ...config, environment } as AppConfig, all, silent)
      ).not.toThrow();
    }
  );

  it.each(['development', 'test'])('keeps failing open with a warning in %s', (environment) => {
    const warn = vi.fn();
    expect(() =>
      createRateLimiters({ ...config, environment } as AppConfig, partial, { ...silent, warn })
    ).not.toThrow();
    expect(warn).toHaveBeenCalledOnce();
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

  it('matches the flags path with and without a trailing slash', () => {
    expect(isFlagsPath('/api/v1/flags')).toBe(true);
    expect(isFlagsPath('/api/v1/flags/')).toBe(true);
    expect(isFlagsPath('/api/v1/flags/x')).toBe(false);
    expect(isFlagsPath('/api/v1/rooms')).toBe(false);
  });

  it('matches the session path with and without a trailing slash', () => {
    expect(isSessionPath('/api/v1/session')).toBe(true);
    expect(isSessionPath('/api/v1/session/')).toBe(true);
    expect(isSessionPath('/api/v1/session/x')).toBe(false);
  });
});
