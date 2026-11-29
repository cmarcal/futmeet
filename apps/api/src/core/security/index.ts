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
import { assertProductionSecrets } from './apiKey.js';
import {
  SESSION_COOKIE,
  buildSetCookie,
  createSessionCookieValue,
  isSecureCookieEnv,
  parseCookies,
  safeEqual,
  verifySessionCookie,
} from './session.js';

// Configs whose production secrets already passed. Module scope means once per isolate (or process);
// only success is cached, so a bad secret keeps failing every request instead of serving traffic.
const validatedConfigs = new WeakSet<AppConfig>();

/** Runs the production secret rules on the first request, never at module load (Workers forbid global-scope work). */
const assertSecretsOnce = (config: AppConfig): void => {
  if (validatedConfigs.has(config)) return;
  assertProductionSecrets(config);
  validatedConfigs.add(config);
};

const WRITE_METHODS = new Set(['POST', 'PATCH', 'DELETE']);

const hasValidSession = async (c: AppContext, config: AppConfig): Promise<boolean> => {
  const value = parseCookies(c.req.header('cookie'))[SESSION_COOKIE];
  return value !== undefined && (await verifySessionCookie(value, config.sessionSecret)) !== null;
};

const hasValidApiKey = async (c: AppContext, config: AppConfig): Promise<boolean> => {
  const key = c.req.header('x-api-key');
  return typeof key === 'string' && (await safeEqual(key, config.apiKey));
};

/** Security headers, CORS, rate limits, origin check and session/API-key auth. Call before any route is registered. */
export const registerSecurity = (
  app: Hono<AppEnv>,
  config: AppConfig,
  limiters: RateLimiters
): void => {
  app.use('*', async (_c, next) => {
    assertSecretsOnce(config);
    return next();
  });

  // The CSP only describes API (JSON) responses. When one Worker also serves the SPA, the static
  // asset responses never pass through this app and carry their own, looser policy (see ADR 017).
  app.use(
    '*',
    secureHeaders(
      config.nodeEnv === 'production'
        ? { contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } }
        : {}
    )
  );
  // Same-origin browser calls ignore CORS, but they still send Origin on writes, so corsOrigins
  // doubles as the origin-check allow-list. Cross-origin access is only needed for local dev (:5173).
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
    if ((await hasValidSession(c, config)) || (await hasValidApiKey(c, config))) return next();
    return c.json({ code: 'UNAUTHORIZED', message: 'Invalid or missing session or API key' }, 401);
  });

  app.post(SESSION_PATH, limiters.session, async (c) => {
    const value = await createSessionCookieValue(config.sessionSecret, config.sessionTtlSeconds);
    c.header(
      'set-cookie',
      buildSetCookie(value, config.sessionTtlSeconds, isSecureCookieEnv(config.nodeEnv))
    );
    return c.body(null, 204);
  });
};
