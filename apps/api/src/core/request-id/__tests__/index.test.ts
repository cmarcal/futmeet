import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import { REQUEST_ID_HEADER, requestContext, resolveRequestId } from '../index.js';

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

  it('logs one line per request with requestId, method, route, path, status and duration', async () => {
    const { app, logger } = build();
    const res = await app.request('/ok');
    expect(logger.info).toHaveBeenCalledTimes(1);
    const [fields, message] = logger.info.mock.calls[0]!;
    expect(message).toBe('request completed');
    expect(fields).toMatchObject({
      requestId: res.headers.get(REQUEST_ID_HEADER),
      method: 'GET',
      route: '/ok',
      path: '/ok',
      status: 200,
    });
    expect(fields.durationMs).toBeGreaterThanOrEqual(0);
  });

  it('logs 4xx at warn and 5xx at error', async () => {
    const { app, logger } = build();
    app.get('/bad', (c) => c.json({}, 400));
    app.get('/boom', (c) => c.json({}, 503));
    await app.request('/bad');
    await app.request('/boom');
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ status: 400 }),
      'request completed'
    );
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ status: 503 }),
      'request completed'
    );
  });

  it('logs the matched route pattern, not the concrete path', async () => {
    const { app, logger } = build();
    app.get('/rooms/:id', (c) => c.json({}));
    await app.request('/rooms/abc');
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ route: '/rooms/:id', path: '/rooms/abc' }),
      'request completed'
    );
  });

  it('never logs the read-only share token that is in the path', async () => {
    const { app, logger } = build();
    app.get('/api/v1/shared/leagues/:token', (c) => c.json({}));
    await app.request('/api/v1/shared/leagues/secretTokenValue');
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        route: '/api/v1/shared/leagues/:token',
        path: '/api/v1/shared/leagues/:token',
      }),
      'request completed'
    );
    expect(JSON.stringify(logger.info.mock.calls)).not.toContain('secretTokenValue');
  });

  it('reuses a valid inbound x-request-id', async () => {
    const { app } = build();
    const res = await app.request('/ok', { headers: { 'x-request-id': 'abc-123' } });
    expect(res.headers.get(REQUEST_ID_HEADER)).toBe('abc-123');
  });

  it('falls back to cf-ray when there is no x-request-id', async () => {
    const { app } = build();
    const res = await app.request('/ok', { headers: { 'cf-ray': '8a1b2c3d4e5f6a7b-AMS' } });
    expect(res.headers.get(REQUEST_ID_HEADER)).toBe('8a1b2c3d4e5f6a7b-AMS');
  });
});

describe('resolveRequestId', () => {
  it('prefers x-request-id over cf-ray', () => {
    const headers = new Headers({ 'x-request-id': 'a', 'cf-ray': 'b' });
    expect(resolveRequestId(headers)).toBe('a');
  });

  it.each(['has space', 'new\nline', 'x'.repeat(65), '<script>'])(
    'rejects the unsafe id %j and generates a UUID',
    (bad) => {
      const id = resolveRequestId({ get: (name) => (name === 'x-request-id' ? bad : null) });
      expect(id).toMatch(UUID);
    }
  );

  it('generates a UUID when no header is present', () => {
    expect(resolveRequestId(new Headers())).toMatch(UUID);
  });
});
