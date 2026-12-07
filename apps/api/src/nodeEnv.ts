import type { RawEnv } from '@core/config/index.js';

/**
 * The only module in apps/api/src that reads `process.env`. The Node entry (src/server.ts) runs outside
 * Workers, so it builds an `Env`-shaped object here and passes it down; everything
 * else receives its configuration as an argument.
 *
 * Local values come from `.dev.vars` (the same file `wrangler dev` reads); variables already set in the
 * process win over the file.
 */
export type NodeEnv = RawEnv & { PORT?: string };

const DEV_VARS = '.dev.vars';

const loadDevVars = (): void => {
  try {
    process.loadEnvFile(DEV_VARS);
  } catch (err) {
    // No file is the normal case in CI; a malformed file must not be swallowed.
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
};

export const NAMES = [
  'SESSION_SECRET',
  'API_KEY',
  'ALLOWED_ORIGINS',
  'SESSION_TTL_SECONDS',
  'LOG_LEVEL',
  'SENTRY_DSN',
  'TRUST_PROXY',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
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
  // NODE_ENV is the legacy name some shells and tools still set; ENVIRONMENT wins when both exist.
  const environment = source['ENVIRONMENT'] ?? source['NODE_ENV'];
  if (environment !== undefined) env['ENVIRONMENT'] = environment;
  return env as NodeEnv;
};
