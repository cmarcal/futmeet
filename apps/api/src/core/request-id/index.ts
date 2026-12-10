import type { MiddlewareHandler } from 'hono';
import { routePath } from 'hono/route';
import type { AppEnv } from '@core/http/index.js';
import { redactShareToken } from '@core/http/redact.js';
import type { Logger } from '@core/logger/index.js';

export const REQUEST_ID_HEADER = 'x-request-id';
const CF_RAY_HEADER = 'cf-ray';

/** Inbound ids are echoed into logs and headers, so only short, plain tokens are accepted. */
const SAFE_ID = /^[A-Za-z0-9._-]{1,64}$/;

/** x-request-id from the caller, else Cloudflare's cf-ray, else a fresh UUID. */
export const resolveRequestId = (headers: { get: (name: string) => string | null }): string => {
  for (const name of [REQUEST_ID_HEADER, CF_RAY_HEADER]) {
    const value = headers.get(name)?.trim();
    if (value && SAFE_ID.test(value)) return value;
  }
  return crypto.randomUUID();
};

/**
 * Resolves the request id, echoes it in the response (so a client report can be matched to a log
 * line) and logs one line per finished request: `requestId`, `method`, `route`, `path`, `status`
 * and `durationMs`. Level follows the status (5xx error, 4xx warn, otherwise info).
 */
export const requestContext =
  (logger: Logger): MiddlewareHandler<AppEnv> =>
  async (c, next) => {
    const requestId = resolveRequestId(c.req.raw.headers);
    const startedAt = Date.now();
    c.set('requestId', requestId);
    await next();
    c.header(REQUEST_ID_HEADER, requestId);
    const status = c.res.status;
    const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
    logger[level](
      {
        requestId,
        method: c.req.method,
        route: routePath(c, -1),
        path: redactShareToken(c.req.path),
        status,
        durationMs: Date.now() - startedAt,
      },
      'request completed'
    );
  };
