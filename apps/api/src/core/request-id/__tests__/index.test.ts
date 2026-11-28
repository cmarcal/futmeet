import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import { REQUEST_ID_HEADER, registerRequestId } from '../index.js';

const build = () => {
  const app = Fastify({ genReqId: () => 'req-123' });
  registerRequestId(app);
  app.get('/ok', async () => ({ ok: true }));
  app.get('/boom', async () => {
    throw new Error('boom');
  });
  return app;
};

describe('registerRequestId', () => {
  it('returns the request id header on success', async () => {
    const res = await build().inject({ method: 'GET', url: '/ok' });
    expect(res.headers[REQUEST_ID_HEADER]).toBe('req-123');
  });

  it('returns the request id header on errors', async () => {
    const res = await build().inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    expect(res.headers[REQUEST_ID_HEADER]).toBe('req-123');
  });

  it('returns it on unknown routes', async () => {
    const res = await build().inject({ method: 'GET', url: '/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.headers[REQUEST_ID_HEADER]).toBe('req-123');
  });
});
