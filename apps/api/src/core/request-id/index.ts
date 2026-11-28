import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '@core/http/index.js';
import type { Logger } from '@core/logger/index.js';

export const REQUEST_ID_HEADER = 'x-request-id';

/**
 * Generates the request id, echoes it in the response (so a client report can be matched to a log
 * line) and logs one line per finished request with it as `reqId`.
 */
export const requestContext =
  (logger: Logger): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    c.set('requestId', requestId);
    await next();
    c.header(REQUEST_ID_HEADER, requestId);
    logger.info(
      {
        reqId: requestId,
        method: c.req.method,
        path: c.req.path,
        statusCode: c.res.status,
        responseTimeMs: Date.now() - startedAt,
      },
      'request completed'
    );
  };
