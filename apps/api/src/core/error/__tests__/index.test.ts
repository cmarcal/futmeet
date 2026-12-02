import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from '@core/http/index.js';
import {
  AppError,
  createErrorHandler,
  classifyD1Failure,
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

  const run = async (error: unknown, report?: (error: unknown) => void) => {
    const app = new Hono<AppEnv>();
    app.onError(createErrorHandler(logger, report));
    app.get('/x', () => {
      throw error;
    });
    return app.request('/x');
  };

  it('reports an unexpected error to the reporter', async () => {
    const report = vi.fn();
    const error = new Error('boom');
    await run(error, report);
    logger.error.mockClear();
    expect(report).toHaveBeenCalledWith(error);
  });

  it('never reports AppError, 400 validation errors or D1 unavailability', async () => {
    const report = vi.fn();
    await run(new AppError('NOT_FOUND', 'Resource not found', 404), report);
    await run(new HTTPException(400, { message: 'Malformed JSON' }), report);
    await run(new Error("D1_ERROR: exceeded D1's free tier daily row read limit"), report);
    await run(new Error('D1 DB is overloaded'), report);
    expect(report).not.toHaveBeenCalled();
  });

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

  it('maps the documented daily row limit errors to 503 D1_QUOTA_EXCEEDED with a Retry-After until 00:00 UTC', async () => {
    for (const kind of ['read', 'write']) {
      const res = await run(
        new Error(`D1_ERROR: Your account has exceeded D1's free tier daily row ${kind} limit.`)
      );
      expect(res.status).toBe(503);
      expect(await res.json()).toEqual({
        code: 'D1_QUOTA_EXCEEDED',
        message: 'The daily usage limit was reached. Try again later.',
      });
      const retry = Number(res.headers.get('retry-after'));
      expect(retry).toBeGreaterThanOrEqual(1);
      expect(retry).toBeLessThanOrEqual(86400);
    }
  });

  it.each([
    'D1 DB is overloaded. Requests queued for too long.',
    'D1 DB is overloaded. Too many requests queued.',
    'D1 DB is overloaded. Too many resources consumed within a 10 second window',
  ])(
    'maps the documented overload error %j to 503 SERVICE_UNAVAILABLE with a 60 s Retry-After',
    async (text) => {
      const res = await run(new Error(`D1_ERROR: ${text}`));
      expect(res.status).toBe(503);
      expect(((await res.json()) as { code: string }).code).toBe('SERVICE_UNAVAILABLE');
      expect(res.headers.get('retry-after')).toBe('60');
    }
  );

  it('reads the D1 text from the error cause', async () => {
    const res = await run(
      new Error('Failed query', {
        cause: new Error("Your account has exceeded D1's free tier daily row read limit."),
      })
    );
    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe('D1_QUOTA_EXCEEDED');
  });

  it('logs quota and overload failures as warnings, not unhandled errors', async () => {
    logger.warn.mockClear();
    logger.error.mockClear();
    await run(
      new Error("D1_ERROR: Your account has exceeded D1's free tier daily row write limit.")
    );
    expect(logger.warn).toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it.each([
    'D1_ERROR: no such table: rooms',
    'D1_ERROR: no such column: priorty at offset 12',
    'D1_ERROR: near "SELEC": syntax error',
    'D1_ERROR: too many SQL variables',
  ])('lets the other D1 error %j fall through to a 500 logged at error level', async (text) => {
    logger.warn.mockClear();
    logger.error.mockClear();
    const res = await run(new Error(text));
    expect(res.status).toBe(500);
    expect(((await res.json()) as { code: string }).code).toBe('INTERNAL_ERROR');
    expect(logger.error).toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('keeps plain errors as 500 INTERNAL_ERROR', async () => {
    expect((await run(new Error('boom'))).status).toBe(500);
  });

  it('does not treat a constraint failure as unavailability', () => {
    expect(classifyD1Failure(new Error('D1_ERROR: UNIQUE constraint failed: x.y'))).toBeNull();
    expect(classifyD1Failure(new Error('D1_ERROR: no such table: x'))).toBeNull();
    expect(classifyD1Failure(new Error("exceeded D1's free tier daily row read limit"))).toBe(
      'quota'
    );
    expect(classifyD1Failure(new Error('D1 DB is overloaded.'))).toBe('overloaded');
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
