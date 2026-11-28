import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import type { AppConfig } from '@core/config/index.js';
import type { AppContext, AppEnv } from '@core/http/index.js';
import {
  SESSION_PATH,
  isHealthPath,
  isReadyPath,
  isSessionPath,
  type RateLimiters,
} from './rate-limit.js';
import {
  SESSION_COOKIE,
  buildSetCookie,
  createSessionCookieValue,
  isSecureCookieEnv,
  parseCookies,
  safeEqual,
  verifySessionCookie,
} from './session.js';

const WRITE_METHODS = new Set(['POST', 'PATCH', 'DELETE']);

const hasValidSession = (c: AppContext, config: AppConfig): boolean => {
  const value = parseCookies(c.req.header('cookie'))[SESSION_COOKIE];
  return value !== undefined && verifySessionCookie(value, config.sessionSecret) !== null;
};

const hasValidApiKey = (c: AppContext, config: AppConfig): boolean => {
  const key = c.req.header('x-api-key');
  return typeof key === 'string' && safeEqual(key, config.apiKey);
};

/** Security headers, CORS, rate limits, origin check and session/API-key auth. Call before any route is registered. */
export const registerSecurity = (
  app: Hono<AppEnv>,
  config: AppConfig,
  limiters: RateLimiters
): void => {
  app.use(
    '*',
    secureHeaders(
      config.nodeEnv === 'production'
        ? { contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }
        : {}
    )
  );
  app.use(
    '*',
    cors({
      origin: config.corsOrigins,
      allowMethods: ['GET', 'POST', 'PATCH', 'DELETE'],
      credentials: true,
      maxAge: 600,
    })
  );
  // Before the auth check so unauthenticated floods are throttled too.
  app.use('*', limiters.global);

  // Defense in depth next to SameSite=Lax. Requests without Origin (curl, server-to-server) pass.
  app.use('*', async (c, next) => {
    const origin = c.req.header('origin');
    if (!origin || !WRITE_METHODS.has(c.req.method) || config.corsOrigins.includes(origin)) {
      return next();
    }
    return c.json({ code: 'FORBIDDEN_ORIGIN', message: 'Origin not allowed' }, 403);
  });

  app.use('*', async (c, next) => {
    const { path } = c.req;
    if (isHealthPath(path) || isReadyPath(path) || isSessionPath(path)) return next();
    if (hasValidSession(c, config) || hasValidApiKey(c, config)) return next();
    return c.json({ code: 'UNAUTHORIZED', message: 'Invalid or missing session or API key' }, 401);
  });

  app.post(SESSION_PATH, limiters.session, (c) => {
    const value = createSessionCookieValue(config.sessionSecret, config.sessionTtlSeconds);
    c.header(
      'set-cookie',
      buildSetCookie(value, config.sessionTtlSeconds, isSecureCookieEnv(config.nodeEnv))
    );
    return c.body(null, 204);
  });
};
