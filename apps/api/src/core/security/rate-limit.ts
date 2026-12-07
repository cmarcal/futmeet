import type { MiddlewareHandler } from 'hono';
import { ConfigError, type AppConfig, type RateLimitBinding } from '@core/config/index.js';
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

export const FLAGS_PATH = '/api/v1/flags';

/** Feature flags are public data: reading them needs no session, so a page can ask on load. */
export const isFlagsPath = (path: string): boolean => trimmed(path) === FLAGS_PATH;

/** One binding per budget. A missing binding fails open only in development and test (see `createRateLimiters`). */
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

/** Env binding behind each budget, for error messages. wrangler does not inherit `[[ratelimits]]` into `[env.*]`. */
const BINDING_NAMES = {
  global: 'RL_GLOBAL',
  create: 'RL_CREATE',
  session: 'RL_SESSION',
  ready: 'RL_READY',
} as const;

const HARD_FAIL_ENVIRONMENTS = ['production', 'preview'];

/**
 * In production and preview a missing binding throws a `ConfigError` (the Worker answers 500, like a bad secret).
 * Elsewhere (development, test, the Node entry) the budget fails open and one warning is logged when the limiters are built.
 */
export const createRateLimiters = (
  config: AppConfig,
  bindings: RateLimitBindings,
  logger: Logger
): RateLimiters => {
  const ipKey = (c: AppContext): string => clientIp(c, config.trustProxy);
  const missing = BUDGETS.filter((name) => !bindings[name]);
  if (missing.length > 0 && HARD_FAIL_ENVIRONMENTS.includes(config.environment)) {
    throw new ConfigError(
      missing.map((name) => ({
        variable: BINDING_NAMES[name],
        message: `Missing rate limit binding: ${BINDING_NAMES[name]}`,
      }))
    );
  }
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
