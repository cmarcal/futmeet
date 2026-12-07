import * as Sentry from '@sentry/cloudflare';
import type { Hono } from 'hono';
import { createApp } from './app.js';
import { composeControllers } from './composition.js';
import { ConfigError, parseConfig, type RawEnv } from '@core/config/index.js';
import type { AppEnv } from '@core/http/index.js';
import { createD1ReadinessCheck } from '@core/health/index.js';
import { createLogger } from '@core/logger/index.js';
import { buildSentryOptions } from '@core/sentry/index.js';

// The Workers runtime forbids I/O in global scope, so the app is built on the first request and
// reused for the life of the isolate. Nothing here runs at import time.
let cached: Hono<AppEnv> | undefined;

const getApp = (env: RawEnv): Hono<AppEnv> => {
  if (cached) return cached;
  const config = parseConfig(env);
  const db = env.DB;
  if (!db) throw new ConfigError([{ variable: 'DB', message: 'Missing D1 binding: DB' }]);
  cached = createApp({
    config,
    logger: createLogger(env.LOG_LEVEL),
    ...composeControllers(db, config),
    readiness: createD1ReadinessCheck(db),
    reportError: (error) => Sentry.captureException(error),
    rateLimits: {
      global: env.RL_GLOBAL,
      create: env.RL_CREATE,
      session: env.RL_SESSION,
      ready: env.RL_READY,
    },
  });
  return cached;
};

export const resetAppCache = (): void => {
  cached = undefined;
};

const MISCONFIGURED_BODY = JSON.stringify({
  code: 'INTERNAL_ERROR',
  message: 'Internal server error',
});

/** Invalid config is a deploy mistake: answer 500 and log the variable names and rules, never the values. */
const misconfigured = (err: ConfigError, env: RawEnv): Response => {
  createLogger(env.LOG_LEVEL).error(
    { variables: err.issues.map((issue) => issue.variable), issues: err.issues },
    'Invalid configuration'
  );
  return new Response(MISCONFIGURED_BODY, {
    status: 500,
    headers: { 'content-type': 'application/json' },
  });
};

const handler = {
  fetch: (request: Request, env: RawEnv, ctx: unknown): Response | Promise<Response> => {
    try {
      return getApp(env).fetch(request, env, ctx as never);
    } catch (err) {
      if (err instanceof ConfigError) return misconfigured(err, env);
      throw err;
    }
  },
};

export default Sentry.withSentry(
  (env: RawEnv) => buildSentryOptions(env),
  handler as never
) as typeof handler;
