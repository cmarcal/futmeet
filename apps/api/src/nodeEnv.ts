import type { RawEnv } from '@core/config/index.js';

/**
 * The only module in apps/api/src that reads `process.env`. The Node entry (src/server.ts) and the Knex
 * scripts run outside Workers, so they build an `Env`-shaped object here and pass it down; everything
 * else receives its configuration as an argument. Remove with the Node entry once D1 replaces Postgres.
 *
 * Local values come from `.dev.vars` (the same file `wrangler dev` reads); variables already set in the
 * process, for example by Docker, win over the file.
 */
// DATABASE_URL is read by the Knex scripts only (src/scripts/knexConfig.ts), not by the app.
export type NodeEnv = RawEnv & { PORT?: string; DATABASE_URL?: string };

const DEV_VARS = '.dev.vars';

const loadDevVars = (): void => {
  try {
    process.loadEnvFile(DEV_VARS);
  } catch (err) {
    // No file is the normal case in Docker and CI; a malformed file must not be swallowed.
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
};

export const NAMES = [
  'SESSION_SECRET',
  'API_KEY',
  'DATABASE_URL',
  'ALLOWED_ORIGINS',
  'SESSION_TTL_SECONDS',
  'LOG_LEVEL',
  'RATE_LIMIT_MAX',
  'RATE_LIMIT_CREATE_MAX',
  'RATE_LIMIT_SESSION_MAX',
  'TRUST_PROXY',
  'PORT',
] as const;

export const readNodeEnv = (): NodeEnv => {
  loadDevVars();
  const source = process.env;
  const env: Record<string, string> = {};
  for (const name of NAMES) {
    const value = source[name];
    if (value !== undefined) env[name] = value;
  }
  // NODE_ENV is the legacy name still set by docker-compose; ENVIRONMENT wins when both exist.
  const environment = source['ENVIRONMENT'] ?? source['NODE_ENV'];
  if (environment !== undefined) env['ENVIRONMENT'] = environment;
  return env as NodeEnv;
};
