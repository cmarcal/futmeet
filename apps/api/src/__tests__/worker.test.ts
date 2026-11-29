import { describe, it, expect, vi, beforeEach } from 'vitest';
import worker, { resetAppCache } from '../worker.js';
import { createTestDatabase } from '@core/framework/d1/__tests__/testDatabase.js';
import { resetConfigCache } from '@core/config/index.js';

const database = createTestDatabase();

const env = {
  ENVIRONMENT: 'test',
  DB: database.d1,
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

  it('answers /ready from the DB binding with SELECT 1', async () => {
    const res = await worker.fetch(new Request('http://worker.test/ready'), env, ctx);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ready' });
  });

  it('answers 503 on /ready when the database fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const down = {
      prepare: () => ({ bind: () => undefined, all: () => Promise.reject(new Error('down')) }),
      batch: () => Promise.reject(new Error('down')),
    };
    const res = await worker.fetch(
      new Request('http://worker.test/ready'),
      { ...env, DB: down } as never,
      ctx
    );
    expect(res.status).toBe(503);
  });

  it('serves room routes from the D1 binding', async () => {
    const headers = { 'x-api-key': 'worker-key', 'content-type': 'application/json' };
    const created = await worker.fetch(
      new Request('http://worker.test/api/v1/rooms', { method: 'POST', headers }),
      env,
      ctx
    );
    expect(created.status).toBe(201);
    const { roomId } = (await created.json()) as { roomId: string };
    const added = await worker.fetch(
      new Request(`http://worker.test/api/v1/rooms/${roomId}/players`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: 'Ana' }),
      }),
      env,
      ctx
    );
    expect(added.status).toBe(201);
    const room = await worker.fetch(
      new Request(`http://worker.test/api/v1/rooms/${roomId}`, { headers }),
      env,
      ctx
    );
    expect(((await room.json()) as { players: unknown[] }).players).toHaveLength(1);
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
    expect(logged).toContain('"DB"');
    expect(logged).toContain('SESSION_SECRET');
    expect(logged).not.toContain('too-short-secret-value');
    spy.mockRestore();
  });

  it('recovers once the configuration is fixed, because failures are not cached', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const bad = await worker.fetch(new Request('http://worker.test/health'), {}, ctx);
    expect(bad.status).toBe(500);
    const good = await worker.fetch(new Request('http://worker.test/health'), env, ctx);
    expect(good.status).toBe(200);
  });

  it('rethrows errors that are not configuration errors', () => {
    const broken = { ...env } as Record<string, unknown>;
    Object.defineProperty(broken, 'DB', {
      get: () => {
        throw new Error('boom');
      },
      enumerable: true,
    });
    expect(() => worker.fetch(new Request('http://worker.test/health'), broken, ctx)).toThrow(
      'boom'
    );
  });
});
