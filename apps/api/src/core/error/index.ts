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

// Texts from Cloudflare's D1 debugging page (developers.cloudflare.com/d1/observability/debug-d1/).
const QUOTA_TEXT = /exceeded D1's free tier daily row (read|write) limit/i;
const OVERLOAD_TEXT = /D1 DB is overloaded/i;

const textOf = (error: unknown): string =>
  error instanceof Error ? `${error.message} ${String(error.cause ?? '')}` : '';

export type D1Failure = 'quota' | 'overloaded';

/**
 * Only the documented quota and overload texts count as unavailability. Every other D1 error (a bad
 * column, a missing table, a constraint failure) is a bug and stays a 500 logged at error level.
 */
export const classifyD1Failure = (error: unknown): D1Failure | null => {
  const text = textOf(error);
  if (QUOTA_TEXT.test(text)) return 'quota';
  if (OVERLOAD_TEXT.test(text)) return 'overloaded';
  return null;
};

export const secondsUntilUtcMidnight = (now: Date = new Date()): number => {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  return Math.ceil((next - now.getTime()) / 1000);
};

const TRANSIENT_RETRY_SECONDS = 60;

/** Receives only unexpected failures (the 500 branch): never AppError, 4xx or documented D1 unavailability. */
export type ErrorReporter = (error: unknown) => void;

export const createErrorHandler =
  (logger: Logger, report?: ErrorReporter): ErrorHandler<AppEnv> =>
  (error, c) => {
    if (error instanceof AppError) {
      return c.json(toErrorBody(error.code, error.message, error.details), error.statusCode as 400);
    }

    // Malformed JSON bodies surface as a 400 HTTPException from the validator
    if (error instanceof HTTPException && error.status === 400) {
      return c.json(toErrorBody('VALIDATION_ERROR', error.message), 400);
    }

    const d1Failure = classifyD1Failure(error);
    if (d1Failure) {
      const quota = d1Failure === 'quota';
      logger.warn({ err: error, requestId: c.get('requestId') }, 'D1 unavailable');
      c.header('Retry-After', String(quota ? secondsUntilUtcMidnight() : TRANSIENT_RETRY_SECONDS));
      return c.json(
        quota
          ? toErrorBody('D1_QUOTA_EXCEEDED', 'The daily usage limit was reached. Try again later.')
          : toErrorBody(
              'SERVICE_UNAVAILABLE',
              'The service is temporarily unavailable. Try again later.'
            ),
        503
      );
    }

    logger.error({ err: error, requestId: c.get('requestId') }, 'Unhandled error');
    report?.(error);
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
