import type { Hono } from 'hono';
import { createApp } from './app.js';
import { composeControllers } from './composition.js';
import { buildConfig, type EnvSource } from '@core/config/index.js';
import { createPool } from '@core/framework/postgres/index.js';
import type { AppEnv } from '@core/http/index.js';
import { createLogger } from '@core/logger/index.js';

// The Workers runtime forbids I/O in global scope, so the app is built on the first request and
// reused for the life of the isolate. Nothing here runs at import time.
let cached: Hono<AppEnv> | undefined;

const getApp = (env: EnvSource): Hono<AppEnv> => {
  if (cached) return cached;
  const config = buildConfig(env);
  const db = createPool(config.databaseUrl);
  cached = createApp({
    config,
    logger: createLogger(env['LOG_LEVEL']),
    ...composeControllers(db),
    checkReady: () => db.query('SELECT 1'),
  });
  return cached;
};

export const resetAppCache = (): void => {
  cached = undefined;
};

export default {
  fetch: (request: Request, env: EnvSource, ctx: unknown): Response | Promise<Response> =>
    getApp(env).fetch(request, env, ctx as never),
};
