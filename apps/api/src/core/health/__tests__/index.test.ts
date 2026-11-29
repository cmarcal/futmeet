import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { createPgReadinessCheck, registerHealthRoutes } from '../index.js';

const logger = () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() });

const build = (checkReady: () => Promise<unknown>, log = logger()) => {
  const app = new Hono<AppEnv>();
  registerHealthRoutes(app, { check: async () => void (await checkReady()) }, log);
  return app;
};

describe('GET /ready', () => {
  it('returns 200 when the database check resolves', async () => {
    const check = vi.fn().mockResolvedValue({ rows: [] });
    const res = await build(check).request('/ready');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ready' });
    expect(check).toHaveBeenCalledOnce();
  });

  it('returns 503 and logs when the database is unreachable', async () => {
    const log = logger();
    const down = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    const res = await build(down, log).request('/ready');
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: 'unavailable' });
    expect(log.error).toHaveBeenCalledOnce();
  });

  it('does not leak the database error message', async () => {
    const down = vi.fn().mockRejectedValue(new Error('password authentication failed'));
    const res = await build(down).request('/ready');
    expect(await res.text()).not.toContain('password');
  });
});

describe('GET /health', () => {
  it('stays ok without touching the database, even when it is down', async () => {
    const check = vi.fn().mockRejectedValue(new Error('down'));
    const res = await build(check).request('/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok' });
    expect(check).not.toHaveBeenCalled();
  });
});

describe('createPgReadinessCheck', () => {
  it('runs SELECT 1 on the pool', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [] });
    await createPgReadinessCheck({ query }).check();
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('rejects when the pool does', async () => {
    const query = vi.fn().mockRejectedValue(new Error('down'));
    await expect(createPgReadinessCheck({ query }).check()).rejects.toThrow('down');
  });
});
