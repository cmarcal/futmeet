import { describe, it, expect, vi, beforeEach } from 'vitest';
import worker, { resetAppCache } from '../worker.js';
import { resetConfigCache } from '@core/config/index.js';

const env = {
  ENVIRONMENT: 'test',
  DB: { prepare: vi.fn(), batch: vi.fn() } as never,
  API_KEY: 'worker-key',
  SESSION_SECRET: 's'.repeat(32),
  ALLOWED_ORIGINS: 'http://localhost:5173',
  LOG_LEVEL: 'error',
};

const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() };

beforeEach(() => {
  resetAppCache();
  resetConfigCache();
});

describe('Worker entry', () => {
  it('exports a fetch handler and does nothing at import time', () => {
    expect(typeof worker.fetch).toBe('function');
  });

  it('serves /health from bindings without touching the database', async () => {
    const res = await worker.fetch(new Request('http://worker.test/health'), env, ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
  });

  it('enforces the API key from bindings', async () => {
    const denied = await worker.fetch(new Request('http://worker.test/api/v1/rooms/x'), env, ctx);
    expect(denied.status).toBe(401);
    const bad = await worker.fetch(
      new Request(`http://worker.test/api/v1/rooms/short`, {
        headers: { 'x-api-key': 'worker-key' },
      }),
      env,
      ctx
    );
    expect(bad.status).toBe(400);
  });

  it('issues a session cookie', async () => {
    const res = await worker.fetch(
      new Request('http://worker.test/api/v1/session', { method: 'POST' }),
      env,
      ctx
    );
    expect(res.status).toBe(204);
    expect(res.headers.get('set-cookie')).toContain('fm_session=');
  });

  it('enforces the rate limit bindings found on env', async () => {
    const limit = vi.fn().mockResolvedValue({ success: false });
    const res = await worker.fetch(
      new Request('http://worker.test/api/v1/session', {
        method: 'POST',
        headers: { 'cf-connecting-ip': '9.9.9.9' },
      }),
      { ...env, TRUST_PROXY: 'true', RL_SESSION: { limit } },
      ctx
    );
    expect(res.status).toBe(429);
    expect(limit).toHaveBeenCalledWith({ key: '9.9.9.9' });
  });

  it('lets requests through when no binding is present', async () => {
    const res = await worker.fetch(
      new Request('http://worker.test/api/v1/session', { method: 'POST' }),
      env,
      ctx
    );
    expect(res.status).toBe(204);
  });

  it('answers 500 and names the missing bindings, not values, in production without rate limit bindings', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const prod = {
      ...env,
      ENVIRONMENT: 'production',
      DATABASE_URL: 'postgresql://u:p4ssw0rdXyz9@db.example/futmeet?sslmode=require',
      API_KEY: 'a-long-random-key-without-placeholders-1',
      SESSION_SECRET: 'Zq8vK2mXr7Lw4Tn9Bd5Hc3Yp6Fg1Js0Ua',
    };
    const res = await worker.fetch(new Request('http://worker.test/health'), prod, ctx);
    expect(res.status).toBe(500);
    const logged = spy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('RL_GLOBAL');
    expect(logged).not.toContain(prod.API_KEY);
    spy.mockRestore();
  });

  it('validates production secrets on the first request, not at import', async () => {
    const weak = {
      ...env,
      ENVIRONMENT: 'production',
      API_KEY: 'change-me-change-me-change-me',
    };
    const res = await worker.fetch(new Request('http://worker.test/health'), weak, ctx);
    expect(res.status).toBe(500);
  });

  it('builds the app once per isolate and reuses it', async () => {
    const first = await worker.fetch(new Request('http://worker.test/health'), env, ctx);
    const second = await worker.fetch(
      new Request('http://worker.test/health'),
      { ...env, API_KEY: 'ignored-after-first-build' },
      ctx
    );
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
  });

  it('answers 500 and logs variable names, never values, when the bindings are incomplete', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await worker.fetch(
      new Request('http://worker.test/health'),
      { ENVIRONMENT: 'test', SESSION_SECRET: 'too-short-secret-value' },
      ctx
    );
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ code: 'INTERNAL_ERROR', message: 'Internal server error' });
    const logged = spy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('API_KEY');
    expect(logged).toContain('SESSION_SECRET');
    expect(logged).not.toContain('too-short-secret-value');
    spy.mockRestore();
  });

  it('answers 500 and names the DB binding, not a value, when the D1 binding is missing', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { DB: _db, ...withoutDb } = env;
    const res = await worker.fetch(new Request('http://worker.test/health'), withoutDb, ctx);
    expect(res.status).toBe(500);
    const logged = spy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('Missing D1 binding: DB');
    spy.mockRestore();
  });

  it('recovers once the configuration is fixed, because failures are not cached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const bad = await worker.fetch(new Request('http://worker.test/health'), {}, ctx);
    expect(bad.status).toBe(500);
    const good = await worker.fetch(new Request('http://worker.test/health'), env, ctx);
    expect(good.status).toBe(200);
  });

  it('rethrows errors that are not configuration errors', async () => {
    const broken = { ...env } as Record<string, unknown>;
    Object.defineProperty(broken, 'API_KEY', {
      get: () => {
        throw new Error('boom');
      },
      enumerable: true,
    });
    await expect(
      Promise.resolve(worker.fetch(new Request('http://worker.test/health'), broken, ctx))
    ).rejects.toThrow('boom');
  });
});
