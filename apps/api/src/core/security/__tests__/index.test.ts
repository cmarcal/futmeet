import { describe, it, expect, vi, beforeEach } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';

const mockConfig = vi.hoisted(() => ({
  nodeEnv: 'development',
  corsOrigins: ['http://localhost:5173'],
  apiKey: 'test-api-key',
  sessionSecret: 's'.repeat(32),
  sessionTtlSeconds: 3600,
  rateLimitMax: 120,
  rateLimitCreateMax: 10,
  rateLimitSessionMax: 10,
}));
vi.mock('@/config.js', () => ({ config: mockConfig }));

import { registerSecurity } from '../index.js';
import { createSessionCookieValue } from '../session.js';

const ORIGIN = 'http://localhost:5173';

const build = async (): Promise<FastifyInstance> => {
  const app = Fastify({ logger: false });
  await registerSecurity(app);
  app.get('/health', async () => ({ status: 'ok' }));
  app.get('/ready', async () => ({ status: 'ready' }));
  app.get('/api/v1/rooms/abc', async () => ({ ok: true }));
  app.post('/api/v1/rooms', async () => ({ created: true }));
  await app.ready();
  return app;
};

const sessionCookie = async (app: FastifyInstance): Promise<string> => {
  const res = await app.inject({ method: 'POST', url: '/api/v1/session' });
  return String(res.headers['set-cookie']).split(';')[0]!;
};

describe('registerSecurity', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    mockConfig.nodeEnv = 'development';
    app = await build();
  });

  describe('POST /api/v1/session', () => {
    it('answers 204 with an HttpOnly SameSite=Lax cookie and no auth', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/v1/session' });
      expect(res.statusCode).toBe(204);
      expect(String(res.headers['set-cookie'])).toMatch(
        /^fm_session=[^;]+\.[^;]+\.[^;]+; HttpOnly; SameSite=Lax; Path=\/; Max-Age=3600$/
      );
    });

    it.each(['production', 'staging'])('marks the cookie Secure in %s', async (env) => {
      mockConfig.nodeEnv = env;
      const secured = await build();
      const res = await secured.inject({ method: 'POST', url: '/api/v1/session' });
      expect(String(res.headers['set-cookie'])).toContain('; Secure;');
    });

    it.each(['development', 'test'])('leaves the cookie without Secure in %s', async (env) => {
      mockConfig.nodeEnv = env;
      const relaxed = await build();
      const res = await relaxed.inject({ method: 'POST', url: '/api/v1/session' });
      expect(String(res.headers['set-cookie'])).not.toContain('Secure');
    });

    it('is limited to the configured budget per IP', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 11; i++) {
        statuses.push((await app.inject({ method: 'POST', url: '/api/v1/session' })).statusCode);
      }
      expect(statuses.slice(0, 10).every((s) => s === 204)).toBe(true);
      expect(statuses[10]).toBe(429);
    });
  });

  describe('auth', () => {
    it('serves /health without credentials', async () => {
      expect((await app.inject({ url: '/health' })).statusCode).toBe(200);
    });

    it('serves /ready without credentials', async () => {
      expect((await app.inject({ url: '/ready' })).statusCode).toBe(200);
    });

    it('passes with a valid session cookie and no api key', async () => {
      const cookie = await sessionCookie(app);
      const res = await app.inject({ url: '/api/v1/rooms/abc', headers: { cookie } });
      expect(res.statusCode).toBe(200);
    });

    it('passes with a valid api key', async () => {
      const res = await app.inject({
        url: '/api/v1/rooms/abc',
        headers: { 'x-api-key': 'test-api-key' },
      });
      expect(res.statusCode).toBe(200);
    });

    it('returns 401 with neither, and with a wrong key', async () => {
      const none = await app.inject({ url: '/api/v1/rooms/abc' });
      expect(none.statusCode).toBe(401);
      expect(none.json()).toMatchObject({ code: 'UNAUTHORIZED' });
      const wrong = await app.inject({
        url: '/api/v1/rooms/abc',
        headers: { 'x-api-key': 'nope' },
      });
      expect(wrong.statusCode).toBe(401);
    });

    it('returns 401 for a tampered cookie', async () => {
      const cookie = `${await sessionCookie(app)}x`;
      const res = await app.inject({ url: '/api/v1/rooms/abc', headers: { cookie } });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 for an expired cookie', async () => {
      const value = createSessionCookieValue(mockConfig.sessionSecret, 10, Date.now() - 60_000);
      const res = await app.inject({
        url: '/api/v1/rooms/abc',
        headers: { cookie: `fm_session=${value}` },
      });
      expect(res.statusCode).toBe(401);
    });

    it('gives two sessions behind one IP separate global budgets', async () => {
      mockConfig.rateLimitMax = 2;
      vi.resetModules();
      const { registerSecurity: register } = await import('../index.js');
      const limited = Fastify({ logger: false });
      await register(limited);
      limited.get('/api/v1/rooms/abc', async () => ({ ok: true }));
      await limited.ready();
      mockConfig.rateLimitMax = 120;

      const a = await sessionCookie(limited);
      const b = await sessionCookie(limited);
      const get = (cookie: string) =>
        limited.inject({ url: '/api/v1/rooms/abc', headers: { cookie } });
      expect((await get(a)).statusCode).toBe(200);
      expect((await get(a)).statusCode).toBe(200);
      expect((await get(a)).statusCode).toBe(429);
      expect((await get(b)).statusCode).toBe(200);
    });
  });

  describe('creation budget', () => {
    it('is shared by two sessions behind one IP while the global limit stays per session', async () => {
      mockConfig.rateLimitCreateMax = 2;
      vi.resetModules();
      const { registerSecurity: register } = await import('../index.js');
      const { createRateLimit } = await import('../rate-limit.js');
      const limited = Fastify({ logger: false });
      await register(limited);
      limited.post('/api/v1/rooms', { config: { rateLimit: createRateLimit } }, async () => ({
        created: true,
      }));
      limited.get('/api/v1/rooms/abc', async () => ({ ok: true }));
      await limited.ready();
      mockConfig.rateLimitCreateMax = 10;

      const a = await sessionCookie(limited);
      const b = await sessionCookie(limited);
      const create = (cookie: string) =>
        limited.inject({ method: 'POST', url: '/api/v1/rooms', headers: { cookie } });
      expect((await create(a)).statusCode).toBe(200);
      expect((await create(b)).statusCode).toBe(200);
      expect((await create(a)).statusCode).toBe(429);
      expect((await create(b)).statusCode).toBe(429);
      const read = await limited.inject({ url: '/api/v1/rooms/abc', headers: { cookie: a } });
      expect(read.statusCode).toBe(200);
    });
  });

  describe('CORS', () => {
    const preflight = (origin: string) =>
      app.inject({
        method: 'OPTIONS',
        url: '/api/v1/rooms',
        headers: { origin, 'access-control-request-method': 'POST' },
      });

    it('allows credentials for an allowed origin', async () => {
      const res = await preflight(ORIGIN);
      expect(res.headers['access-control-allow-origin']).toBe(ORIGIN);
      expect(res.headers['access-control-allow-credentials']).toBe('true');
    });

    it('caches the preflight for ten minutes', async () => {
      const res = await preflight(ORIGIN);
      expect(res.headers['access-control-max-age']).toBe('600');
    });

    it('sends no allow-origin for a foreign origin', async () => {
      const res = await preflight('https://evil.example');
      expect(res.headers['access-control-allow-origin']).toBeUndefined();
    });
  });

  describe('Origin check on writes', () => {
    const headers = (origin?: string) => ({
      'x-api-key': 'test-api-key',
      ...(origin ? { origin } : {}),
    });

    it('rejects a write from a foreign origin with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/rooms',
        headers: headers('https://evil.example'),
      });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ code: 'FORBIDDEN_ORIGIN' });
    });

    it('allows a write from an allowed origin', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/rooms',
        headers: headers(ORIGIN),
      });
      expect(res.statusCode).toBe(200);
    });

    it('allows a write without an Origin header', async () => {
      const res = await app.inject({ method: 'POST', url: '/api/v1/rooms', headers: headers() });
      expect(res.statusCode).toBe(200);
    });

    it('does not apply to reads', async () => {
      const res = await app.inject({
        url: '/api/v1/rooms/abc',
        headers: headers('https://evil.example'),
      });
      expect(res.statusCode).toBe(200);
    });

    it('also guards session creation', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/session',
        headers: { origin: 'https://evil.example' },
      });
      expect(res.statusCode).toBe(403);
    });
  });
});
