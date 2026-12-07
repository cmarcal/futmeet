import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import type { AppConfig } from '@core/config/index.js';
import { createErrorHandler } from '@core/error/index.js';
import type { AppEnv } from '@core/http/index.js';
import { createLogger } from '@core/logger/index.js';
import { registerSecurity } from '../index.js';
import { createRateLimiters } from '../rate-limit.js';
import { createMemoryRateLimit } from '../memory-rate-limit.js';
import { createSessionCookieValue } from '../session.js';

const ORIGIN = 'http://localhost:5173';

const baseConfig = {
  environment: 'development',
  corsOrigins: [ORIGIN],
  apiKey: 'test-api-key',
  sessionSecret: 's'.repeat(32),
  sessionTtlSeconds: 3600,
  trustProxy: false,
} as unknown as AppConfig;

const silent = createLogger('error', { error: () => undefined } as unknown as Console);

interface Budgets {
  global: number;
  create: number;
  session: number;
  ready: number;
}

const build = (
  overrides: Partial<Record<keyof AppConfig, unknown>> = {},
  budgets: Partial<Budgets> = {}
): Hono<AppEnv> => {
  const max: Budgets = { global: 120, create: 10, session: 10, ready: 30, ...budgets };
  const config = { ...baseConfig, ...overrides } as AppConfig;
  const limiters = createRateLimiters(
    config,
    {
      global: createMemoryRateLimit(max.global),
      create: createMemoryRateLimit(max.create),
      session: createMemoryRateLimit(max.session),
      ready: createMemoryRateLimit(max.ready),
    },
    silent
  );
  const app = new Hono<AppEnv>();
  app.onError(createErrorHandler(silent));
  registerSecurity(app, config, limiters);
  app.get('/health', (c) => c.json({ status: 'ok' }));
  app.get('/ready', (c) => c.json({ status: 'ready' }));
  app.get('/api/v1/flags', (c) => c.json({ auth: false }));
  app.post('/api/v1/flags', (c) => c.json({ changed: true }));
  app.get('/api/v1/rooms/abc', (c) => c.json({ ok: true }));
  app.post('/api/v1/rooms', limiters.create, (c) => c.json({ created: true }));
  return app;
};

const sessionCookie = async (app: Hono<AppEnv>): Promise<string> => {
  const res = await app.request('/api/v1/session', { method: 'POST' });
  return (res.headers.get('set-cookie') ?? '').split(';')[0]!;
};

describe('registerSecurity', () => {
  let app: Hono<AppEnv>;

  beforeEach(() => {
    app = build();
  });

  describe('POST /api/v1/session', () => {
    it('answers 204 with an HttpOnly SameSite=Lax cookie and no auth', async () => {
      const res = await app.request('/api/v1/session', { method: 'POST' });
      expect(res.status).toBe(204);
      expect(res.headers.get('set-cookie')).toMatch(
        /^fm_session=[^;]+\.[^;]+\.[^;]+; HttpOnly; SameSite=Lax; Path=\/; Max-Age=3600$/
      );
    });

    it.each(['production', 'staging'])('marks the cookie Secure in %s', async (env) => {
      const res = await build({
        environment: env,
        apiKey: 'k3Jx9vQ2mT8wLp0RzY4nBc7HdFa1UeSg',
        sessionSecret: 'Zq8Lm2Vx7Rt4Nw9Bc6Hd3Fa1UeSgK5Jy',
      }).request('/api/v1/session', { method: 'POST' });
      expect(res.headers.get('set-cookie')).toContain('; Secure;');
    });

    it.each(['development', 'test'])('leaves the cookie without Secure in %s', async (env) => {
      const res = await build({ environment: env }).request('/api/v1/session', { method: 'POST' });
      expect(res.headers.get('set-cookie')).not.toContain('Secure');
    });

    it('is limited to the configured budget per IP', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 11; i++) {
        statuses.push((await app.request('/api/v1/session', { method: 'POST' })).status);
      }
      expect(statuses.slice(0, 10).every((s) => s === 204)).toBe(true);
      expect(statuses[10]).toBe(429);
    });
  });

  describe('auth', () => {
    it('serves /health without credentials', async () => {
      expect((await app.request('/health')).status).toBe(200);
    });

    it('serves /ready without credentials', async () => {
      expect((await app.request('/ready')).status).toBe(200);
    });

    it('serves GET /api/v1/flags without a session or key', async () => {
      const res = await app.request('/api/v1/flags');
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ auth: false });
    });

    it('still requires a session for anything else on the flags path', async () => {
      expect((await app.request('/api/v1/flags', { method: 'POST' })).status).toBe(401);
      expect((await app.request('/api/v1/flags/other')).status).toBe(401);
    });

    it('passes with a valid session cookie and no api key', async () => {
      const cookie = await sessionCookie(app);
      const res = await app.request('/api/v1/rooms/abc', { headers: { cookie } });
      expect(res.status).toBe(200);
    });

    it('passes with a valid api key', async () => {
      const res = await app.request('/api/v1/rooms/abc', {
        headers: { 'x-api-key': 'test-api-key' },
      });
      expect(res.status).toBe(200);
    });

    it('returns 401 with neither, and with a wrong key', async () => {
      const none = await app.request('/api/v1/rooms/abc');
      expect(none.status).toBe(401);
      expect(await none.json()).toEqual({
        code: 'UNAUTHORIZED',
        message: 'Invalid or missing session or API key',
      });
      const wrong = await app.request('/api/v1/rooms/abc', { headers: { 'x-api-key': 'nope' } });
      expect(wrong.status).toBe(401);
    });

    it('returns 401 for a tampered cookie', async () => {
      const cookie = `${await sessionCookie(app)}x`;
      const res = await app.request('/api/v1/rooms/abc', { headers: { cookie } });
      expect(res.status).toBe(401);
    });

    it('returns 401 for an expired cookie', async () => {
      const value = await createSessionCookieValue(
        baseConfig.sessionSecret,
        10,
        Date.now() - 60_000
      );
      const res = await app.request('/api/v1/rooms/abc', {
        headers: { cookie: `fm_session=${value}` },
      });
      expect(res.status).toBe(401);
    });

    it('gives two sessions behind one IP separate global budgets', async () => {
      const limited = build({}, { global: 2 });
      const a = await sessionCookie(limited);
      const b = await sessionCookie(limited);
      const get = (cookie: string) => limited.request('/api/v1/rooms/abc', { headers: { cookie } });
      expect((await get(a)).status).toBe(200);
      expect((await get(a)).status).toBe(200);
      expect((await get(a)).status).toBe(429);
      expect((await get(b)).status).toBe(200);
    });

    it('does not count /health against the global budget', async () => {
      const limited = build({}, { global: 1 });
      for (let i = 0; i < 3; i++) expect((await limited.request('/health')).status).toBe(200);
    });
  });

  describe('creation budget', () => {
    it('is shared by two sessions behind one IP while the global limit stays per session', async () => {
      const limited = build({}, { create: 2 });
      const a = await sessionCookie(limited);
      const b = await sessionCookie(limited);
      const create = (cookie: string) =>
        limited.request('/api/v1/rooms', { method: 'POST', headers: { cookie } });
      expect((await create(a)).status).toBe(200);
      expect((await create(b)).status).toBe(200);
      const blocked = await create(a);
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
      expect((await create(b)).status).toBe(429);
      const read = await limited.request('/api/v1/rooms/abc', { headers: { cookie: a } });
      expect(read.status).toBe(200);
    });
  });

  describe('session budget', () => {
    it('limits POST /session per IP and answers 429 RATE_LIMITED', async () => {
      const limited = build({}, { session: 1 });
      expect((await limited.request('/api/v1/session', { method: 'POST' })).status).toBe(204);
      const blocked = await limited.request('/api/v1/session', { method: 'POST' });
      expect(blocked.status).toBe(429);
      expect(await blocked.json()).toMatchObject({ code: 'RATE_LIMITED' });
    });
  });

  describe('ready budget', () => {
    it('limits /ready with its own budget, separate from the global one', async () => {
      const limited = build({}, { global: 1, ready: 2 });
      const statuses: number[] = [];
      for (let i = 0; i < 3; i++) statuses.push((await limited.request('/ready')).status);
      expect(statuses).toEqual([200, 200, 429]);
      expect(
        (await limited.request('/api/v1/rooms/abc', { headers: { 'x-api-key': 'test-api-key' } }))
          .status
      ).toBe(200);
    });

    it('does not limit /health', async () => {
      const limited = build({}, { ready: 1, global: 1 });
      for (let i = 0; i < 3; i++) expect((await limited.request('/health')).status).toBe(200);
    });
  });

  describe('CORS', () => {
    const preflight = (origin: string) =>
      app.request('/api/v1/rooms', {
        method: 'OPTIONS',
        headers: { origin, 'access-control-request-method': 'POST' },
      });

    it('allows credentials for an allowed origin', async () => {
      const res = await preflight(ORIGIN);
      expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
      expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    });

    it('caches the preflight for ten minutes', async () => {
      const res = await preflight(ORIGIN);
      expect(res.headers.get('access-control-max-age')).toBe('600');
    });

    it('sends no allow-origin for a foreign origin', async () => {
      const res = await preflight('https://evil.example');
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
    });
  });

  describe('security headers', () => {
    it('sets nosniff and, only in production, a content security policy', async () => {
      const dev = await app.request('/health');
      expect(dev.headers.get('x-content-type-options')).toBe('nosniff');
      expect(dev.headers.get('content-security-policy')).toBeNull();
      const prod = await build({
        environment: 'production',
        apiKey: 'k3Jx9vQ2mT8wLp0RzY4nBc7HdFa1UeSg',
        sessionSecret: 'Zq8Lm2Vx7Rt4Nw9Bc6Hd3Fa1UeSgK5Jy',
      }).request('/health');
      expect(prod.headers.get('content-security-policy')).toContain("default-src 'none'");
    });
  });

  describe('Origin check on writes', () => {
    const headers = (origin?: string) => ({
      'x-api-key': 'test-api-key',
      ...(origin ? { origin } : {}),
    });

    it('rejects a write from a foreign origin with 403', async () => {
      const res = await app.request('/api/v1/rooms', {
        method: 'POST',
        headers: headers('https://evil.example'),
      });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ code: 'FORBIDDEN_ORIGIN', message: 'Origin not allowed' });
    });

    it('allows a write from an allowed origin', async () => {
      const res = await app.request('/api/v1/rooms', { method: 'POST', headers: headers(ORIGIN) });
      expect(res.status).toBe(200);
    });

    it('allows a write without an Origin header', async () => {
      const res = await app.request('/api/v1/rooms', { method: 'POST', headers: headers() });
      expect(res.status).toBe(200);
    });

    it('does not apply to reads', async () => {
      const res = await app.request('/api/v1/rooms/abc', {
        headers: headers('https://evil.example'),
      });
      expect(res.status).toBe(200);
    });

    it('also guards session creation', async () => {
      const res = await app.request('/api/v1/session', {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
      });
      expect(res.status).toBe(403);
    });
  });
});
