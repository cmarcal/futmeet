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
