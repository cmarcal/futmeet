import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from '@core/config/index.js';
import { AppError } from '@core/error/index.js';
import { clientIp, type AppContext, type AppEnv } from '@core/http/index.js';
import type { Logger } from '@core/logger/index.js';
import { SESSION_COOKIE, parseCookies, verifySessionCookie } from './session.js';

/** Every budget uses a 60 s window (the binding only offers 10 s or 60 s). */
export const RETRY_AFTER_SECONDS = 60;

export const SESSION_PATH = '/api/v1/session';

const trimmed = (path: string): string => (path.length > 1 ? path.replace(/\/+$/, '') : path);

export const isHealthPath = (path: string): boolean => trimmed(path) === '/health';

/** Readiness probe: keyless, but still rate limited because each call runs a DB query. */
export const isReadyPath = (path: string): boolean => trimmed(path) === '/ready';

export const isSessionPath = (path: string): boolean => trimmed(path) === SESSION_PATH;

/** The part of the Workers Rate Limiting binding this app uses. */
export interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** One binding per budget. A missing binding means the budget is not enforced (see `createRateLimiters`). */
export interface RateLimitBindings {
  global?: RateLimitBinding;
  create?: RateLimitBinding;
  session?: RateLimitBinding;
  ready?: RateLimitBinding;
}

interface LimiterOptions {
  /** Absent: the middleware lets every request through. */
  binding: RateLimitBinding | undefined;
  key: (c: AppContext) => string | Promise<string>;
  skip?: (c: AppContext) => boolean;
}

/**
 * Calls the binding with the request key and answers 429 RATE_LIMITED once it reports no success.
 * The binding reports neither remaining requests nor reset time, so only `retry-after` (the window) is sent.
 */
export const rateLimit = (options: LimiterOptions): MiddlewareHandler<AppEnv> => {
  const { binding } = options;
  return async (c, next) => {
    if (!binding || options.skip?.(c)) return next();

    const { success } = await binding.limit({ key: await options.key(c) });
    if (!success) {
      c.header('retry-after', String(RETRY_AFTER_SECONDS));
      throw new AppError(
        'RATE_LIMITED',
        `Rate limit exceeded, retry in ${RETRY_AFTER_SECONDS} seconds`,
        429
      );
    }
    return next();
  };
};

export interface RateLimiters {
  /** Per session (or per IP without a valid session) for every route except /health and /ready. */
  global: MiddlewareHandler<AppEnv>;
  /**
   * Tighter budget for routes that create rows (rooms, games). Keyed by IP, not by session:
   * a client can mint any number of sessions, so a session key would not bound creation.
   */
  create: MiddlewareHandler<AppEnv>;
  /** Per-IP budget for POST /session. Always IP keyed for the same reason. */
  session: MiddlewareHandler<AppEnv>;
  /** Per-IP budget for /ready, which runs a database query on every call. */
  ready: MiddlewareHandler<AppEnv>;
}

const BUDGETS = ['global', 'create', 'session', 'ready'] as const;

/** A budget without a binding fails open; the warning is logged once per budget, when the limiters are built. */
export const createRateLimiters = (
  config: AppConfig,
  bindings: RateLimitBindings,
  logger: Logger
): RateLimiters => {
  const ipKey = (c: AppContext): string => clientIp(c, config.trustProxy);
  const missing = BUDGETS.filter((name) => !bindings[name]);
  if (missing.length > 0) {
    logger.warn({ budgets: missing }, 'Rate limit binding missing, budget not enforced');
  }

  return {
    global: rateLimit({
      binding: bindings.global,
      skip: (c) => isHealthPath(c.req.path) || isReadyPath(c.req.path),
      key: async (c) => {
        const value = parseCookies(c.req.header('cookie'))[SESSION_COOKIE];
        const session = value ? await verifySessionCookie(value, config.sessionSecret) : null;
        return session ? `session:${session.id}` : ipKey(c);
      },
    }),
    create: rateLimit({ binding: bindings.create, key: ipKey }),
    session: rateLimit({ binding: bindings.session, key: ipKey }),
    ready: rateLimit({
      binding: bindings.ready,
      skip: (c) => !isReadyPath(c.req.path),
      key: ipKey,
    }),
  };
};
