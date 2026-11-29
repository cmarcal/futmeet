import type { MiddlewareHandler } from 'hono';
import type { AppConfig } from '@core/config/index.js';
import { AppError } from '@core/error/index.js';
import { clientIp, type AppContext, type AppEnv } from '@core/http/index.js';
import { SESSION_COOKIE, parseCookies, verifySessionCookie } from './session.js';

const WINDOW_MS = 60_000;
const SWEEP_AT = 10_000;

export const SESSION_PATH = '/api/v1/session';

const trimmed = (path: string): string => (path.length > 1 ? path.replace(/\/+$/, '') : path);

export const isHealthPath = (path: string): boolean => trimmed(path) === '/health';

/** Readiness probe: keyless, but still rate limited because each call runs a DB query. */
export const isReadyPath = (path: string): boolean => trimmed(path) === '/ready';

export const isSessionPath = (path: string): boolean => trimmed(path) === SESSION_PATH;

interface LimiterOptions {
  max: number;
  windowMs: number;
  key: (c: AppContext) => string | Promise<string>;
  skip?: (c: AppContext) => boolean;
  /** Entry count that triggers a sweep of expired windows. */
  sweepAt?: number;
}

interface Window {
  count: number;
  resetAt: number;
}

/**
 * Fixed-window limiter with an in-memory store, per process (and per isolate on Workers, so the
 * limit is approximate there). Replaced by the Workers Rate Limiting binding in a later issue.
 */
export const rateLimit = (options: LimiterOptions): MiddlewareHandler<AppEnv> => {
  const windows = new Map<string, Window>();
  const sweepAt = options.sweepAt ?? SWEEP_AT;
  let nextSweepAt = 0;

  return async (c, next) => {
    if (options.skip?.(c)) return next();

    const now = Date.now();
    if (windows.size >= sweepAt && now >= nextSweepAt) {
      nextSweepAt = now + options.windowMs;
      for (const [key, entry] of windows) if (entry.resetAt <= now) windows.delete(key);
    }

    const key = await options.key(c);
    const current = windows.get(key);
    const entry =
      current && current.resetAt > now ? current : { count: 0, resetAt: now + options.windowMs };
    entry.count += 1;
    windows.set(key, entry);

    const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
    c.header('x-ratelimit-limit', String(options.max));
    c.header('x-ratelimit-remaining', String(Math.max(0, options.max - entry.count)));
    c.header('x-ratelimit-reset', String(retryAfter));

    if (entry.count > options.max) {
      c.header('retry-after', String(retryAfter));
      throw new AppError(
        'RATE_LIMITED',
        `Rate limit exceeded, retry in ${retryAfter} seconds`,
        429
      );
    }
    return next();
  };
};

export interface RateLimiters {
  /** Per session (or per IP without a valid session) for every route except /health. */
  global: MiddlewareHandler<AppEnv>;
  /**
   * Tighter budget for routes that create rows (rooms, games). Keyed by IP, not by session:
   * a client can mint any number of sessions, so a session key would not bound creation.
   */
  create: MiddlewareHandler<AppEnv>;
  /** Per-IP budget for POST /session. Always IP keyed for the same reason. */
  session: MiddlewareHandler<AppEnv>;
}

export const createRateLimiters = (config: AppConfig): RateLimiters => {
  const ipKey = (c: AppContext): string => clientIp(c, config.trustProxy);

  return {
    global: rateLimit({
      max: config.rateLimitMax,
      windowMs: WINDOW_MS,
      skip: (c) => isHealthPath(c.req.path),
      key: async (c) => {
        const value = parseCookies(c.req.header('cookie'))[SESSION_COOKIE];
        const session = value ? await verifySessionCookie(value, config.sessionSecret) : null;
        return session ? `session:${session.id}` : ipKey(c);
      },
    }),
    create: rateLimit({ max: config.rateLimitCreateMax, windowMs: WINDOW_MS, key: ipKey }),
    session: rateLimit({ max: config.rateLimitSessionMax, windowMs: WINDOW_MS, key: ipKey }),
  };
};
