import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from '@core/http/index.js';
import {
  AppError,
  createErrorHandler,
  isD1Unavailable,
  notFoundHandler,
  secondsUntilUtcMidnight,
} from '../index.js';

describe('AppError', () => {
  it('carries code, message, statusCode and name', () => {
    const err = new AppError('NOT_FOUND', 'Resource not found', 404);
    expect(err).toMatchObject({
      code: 'NOT_FOUND',
      message: 'Resource not found',
      statusCode: 404,
      name: 'AppError',
    });
    expect(err.details).toBeUndefined();
    expect(err).toBeInstanceOf(Error);
  });

  it('stores details when provided', () => {
    const details = { field: 'email' };
    expect(new AppError('VALIDATION_ERROR', 'Invalid', 400, details).details).toEqual(details);
  });
});

describe('createErrorHandler', () => {
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

  const run = async (error: unknown) => {
    const app = new Hono<AppEnv>();
    app.onError(createErrorHandler(logger));
    app.get('/x', () => {
      throw error;
    });
    return app.request('/x');
  };

  it('maps an AppError to its status and { code, message }', async () => {
    const res = await run(new AppError('NOT_FOUND', 'Resource not found', 404));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: 'NOT_FOUND', message: 'Resource not found' });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('includes details when the AppError has them', async () => {
    const res = await run(new AppError('INVALID', 'Bad', 422, { field: 'x' }));
    expect(await res.json()).toEqual({ code: 'INVALID', message: 'Bad', details: { field: 'x' } });
  });

  it('maps a 400 HTTPException (malformed JSON) to VALIDATION_ERROR', async () => {
    const res = await run(new HTTPException(400, { message: 'Malformed JSON in request body' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      code: 'VALIDATION_ERROR',
      message: 'Malformed JSON in request body',
    });
  });

  it('logs and hides any other error behind a generic 500', async () => {
    const res = await run(new Error('secret db detail'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ code: 'INTERNAL_ERROR', message: 'Internal server error' });
    expect(logger.error).toHaveBeenCalledOnce();
  });

  it('never puts the error message or stack in the 500 body', async () => {
    const res = await run(new Error('postgres://u:p@h/db failed'));
    const text = await res.text();
    expect(text).not.toContain('postgres');
    expect(text).not.toContain('stack');
  });

  it('logs the request id with the unhandled error', async () => {
    logger.error.mockClear();
    const app = new Hono<AppEnv>();
    app.use('*', async (c, next) => {
      c.set('requestId', 'rid-1');
      await next();
    });
    app.onError(createErrorHandler(logger));
    app.get('/x', () => {
      throw new Error('boom');
    });
    await app.request('/x');
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: 'rid-1' }),
      'Unhandled error'
    );
  });
});

describe('D1 failures', () => {
  const logger = { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };

  const run = async (error: unknown) => {
    const app = new Hono<AppEnv>();
    app.onError(createErrorHandler(logger));
    app.get('/x', () => {
      throw error;
    });
    return app.request('/x');
  };

  it('maps a D1 quota error to 503 SERVICE_UNAVAILABLE with a Retry-After until 00:00 UTC', async () => {
    const res = await run(new Error('D1_ERROR: You have exceeded the free tier daily limit'));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      code: 'SERVICE_UNAVAILABLE',
      message: 'The service is temporarily unavailable. Try again later.',
    });
    const retry = Number(res.headers.get('retry-after'));
    expect(retry).toBeGreaterThanOrEqual(1);
    expect(retry).toBeLessThanOrEqual(86400);
  });

  it('maps another D1 failure to 503 with a short Retry-After', async () => {
    const res = await run(new Error('D1_ERROR: D1 DB is overloaded'));
    expect(res.status).toBe(503);
    expect(res.headers.get('retry-after')).toBe('60');
  });

  it('reads the D1 text from the error cause', async () => {
    const res = await run(
      new Error('Failed query', { cause: new Error('Exceeded daily row limit') })
    );
    expect(res.status).toBe(503);
  });

  it('logs D1 failures as warnings, not unhandled errors', async () => {
    logger.warn.mockClear();
    logger.error.mockClear();
    await run(new Error('D1_ERROR: quota exceeded'));
    expect(logger.warn).toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('keeps plain errors as 500 INTERNAL_ERROR', async () => {
    expect((await run(new Error('boom'))).status).toBe(500);
  });

  it('does not treat a constraint failure as unavailability', () => {
    expect(isD1Unavailable(new Error('D1_ERROR: UNIQUE constraint failed: x.y'))).toBe(false);
  });

  it('counts seconds to the next 00:00 UTC', () => {
    expect(secondsUntilUtcMidnight(new Date('2026-11-29T23:59:00Z'))).toBe(60);
    expect(secondsUntilUtcMidnight(new Date('2026-11-29T00:00:00Z'))).toBe(86400);
  });
});

describe('notFoundHandler', () => {
  it('answers with the body Fastify used for unknown routes', async () => {
    const app = new Hono<AppEnv>();
    app.notFound(notFoundHandler);
    const res = await app.request('/missing', { method: 'POST' });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      message: 'Route POST:/missing not found',
      error: 'Not Found',
      statusCode: 404,
    });
  });
});
