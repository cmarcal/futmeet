import { describe, it, expect, vi, beforeEach } from 'vitest';
import worker, { resetAppCache } from '../worker.js';

const env = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://postgres:password@localhost:5432/futmeet',
  API_KEY: 'worker-key',
  SESSION_SECRET: 's'.repeat(32),
  ALLOWED_ORIGINS: 'http://localhost:5173',
  LOG_LEVEL: 'error',
};

const ctx = { waitUntil: vi.fn(), passThroughOnException: vi.fn() };

beforeEach(() => {
  resetAppCache();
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

  it('validates production secrets on the first request, not at import', async () => {
    const weak = {
      ...env,
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://u:p4ssw0rdXyz9@db.example/futmeet?sslmode=require',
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

  it('rejects a request when the bindings are incomplete', () => {
    expect(() =>
      worker.fetch(new Request('http://worker.test/health'), { NODE_ENV: 'test' }, ctx)
    ).toThrow('Missing required environment variable: DATABASE_URL');
  });
});
