import { describe, it, expect, vi } from 'vitest';
import Fastify from 'fastify';
import type { DbPool } from '@core/framework/postgres/index.js';
import { registerHealthRoutes } from '../index.js';

const build = (query: ReturnType<typeof vi.fn>) => {
  const app = Fastify();
  registerHealthRoutes(app, { query } as unknown as DbPool);
  return app;
};

describe('GET /ready', () => {
  it('returns 200 and runs SELECT 1 when the database answers', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] });
    const res = await build(query).inject({ method: 'GET', url: '/ready' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ready' });
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('returns 503 when the database is unreachable', async () => {
    const query = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    const res = await build(query).inject({ method: 'GET', url: '/ready' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toEqual({ status: 'unavailable' });
  });

  it('does not leak the database error message', async () => {
    const query = vi.fn().mockRejectedValue(new Error('password authentication failed'));
    const res = await build(query).inject({ method: 'GET', url: '/ready' });
    expect(res.body).not.toContain('password');
  });
});

describe('GET /health', () => {
  it('stays ok without touching the database, even when it is down', async () => {
    const query = vi.fn().mockRejectedValue(new Error('down'));
    const res = await build(query).inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    expect(query).not.toHaveBeenCalled();
  });
});
