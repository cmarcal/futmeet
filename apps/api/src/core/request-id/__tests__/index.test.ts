import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { REQUEST_ID_HEADER, requestContext } from '../index.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const build = () => {
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const app = new Hono<AppEnv>();
  app.use('*', requestContext(logger));
  app.get('/ok', (c) => c.json({ id: c.get('requestId') }));
  return { app, logger };
};

describe('requestContext', () => {
  it('echoes a generated UUID in the x-request-id header and exposes it to handlers', async () => {
    const { app } = build();
    const res = await app.request('/ok');
    const id = res.headers.get(REQUEST_ID_HEADER);
    expect(id).toMatch(UUID);
    expect(await res.json()).toEqual({ id });
  });

  it('generates a different id per request', async () => {
    const { app } = build();
    const a = (await app.request('/ok')).headers.get(REQUEST_ID_HEADER);
    const b = (await app.request('/ok')).headers.get(REQUEST_ID_HEADER);
    expect(a).not.toBe(b);
  });

  it('logs one line per request with reqId, method, path and status', async () => {
    const { app, logger } = build();
    const res = await app.request('/ok');
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        reqId: res.headers.get(REQUEST_ID_HEADER),
        method: 'GET',
        path: '/ok',
        statusCode: 200,
      }),
      'request completed'
    );
  });
});
