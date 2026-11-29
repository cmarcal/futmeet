import type { ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from '@core/http/index.js';
import type { Logger } from '@core/logger/index.js';

export interface ErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}

const toErrorBody = (code: string, message: string, details?: unknown): ErrorBody => ({
  code,
  message,
  ...(details !== undefined ? { details } : {}),
});

const QUOTA_TEXT = /exceed|quota|daily|limit/i;
const D1_TEXT = /D1_ERROR|D1/;

const textOf = (error: unknown): string =>
  error instanceof Error ? `${error.message} ${String(error.cause ?? '')}` : '';

/**
 * D1 refuses queries with an error when the free plan's daily limit is spent (until 00:00 UTC) and
 * when the database is overloaded. Constraint failures are logic errors and stay a 500.
 */
export const isD1Unavailable = (error: unknown): boolean => {
  const text = textOf(error);
  if (/constraint failed/i.test(text)) return false;
  return D1_TEXT.test(text) || (QUOTA_TEXT.test(text) && /row|quota|free tier|daily/i.test(text));
};

export const secondsUntilUtcMidnight = (now: Date = new Date()): number => {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.ceil((next - now.getTime()) / 1000);
};

const TRANSIENT_RETRY_SECONDS = 60;

export const createErrorHandler =
  (logger: Logger): ErrorHandler<AppEnv> =>
  (error, c) => {
    if (error instanceof AppError) {
      return c.json(toErrorBody(error.code, error.message, error.details), error.statusCode as 400);
    }

    // Malformed JSON bodies surface as a 400 HTTPException from the validator
    if (error instanceof HTTPException && error.status === 400) {
      return c.json(toErrorBody('VALIDATION_ERROR', error.message), 400);
    }

    if (isD1Unavailable(error)) {
      const quota = QUOTA_TEXT.test(textOf(error));
      logger.warn({ err: error, requestId: c.get('requestId') }, 'D1 unavailable');
      c.header('Retry-After', String(quota ? secondsUntilUtcMidnight() : TRANSIENT_RETRY_SECONDS));
      return c.json(
        toErrorBody(
          'SERVICE_UNAVAILABLE',
          'The service is temporarily unavailable. Try again later.'
        ),
        503
      );
    }

    logger.error({ err: error, requestId: c.get('requestId') }, 'Unhandled error');
    return c.json(toErrorBody('INTERNAL_ERROR', 'Internal server error'), 500);
  };

/** Same body Fastify produced for unknown routes, so clients see no difference. */
export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  c.json(
    {
      message: `Route ${c.req.method}:${c.req.path} not found`,
      error: 'Not Found',
      statusCode: 404,
    },
    404
  );
