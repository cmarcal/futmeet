import { fileURLToPath } from 'node:url';
import { openNodeD1, type NodeD1 } from '@core/framework/d1/nodeSqlite.js';
import type { NodeEnv } from './nodeEnv.js';

/** Default file for local dev; `.wrangler/` is already git-ignored. */
export const DEFAULT_SQLITE_PATH = '.wrangler/node/futmeet.sqlite';

// apps/api/migrations from both src/ (tsx) and dist/ (compiled): one level up in either case.
const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations', import.meta.url));

/**
 * Database for the Node entry: a SQLite file (`SQLITE_PATH`) behind the same `D1Database` interface the
 * Worker gets from its binding, with the files in `migrations/` applied. The Worker never calls this.
 */
export const openNodeDatabase = (env: NodeEnv): NodeD1 =>
  openNodeD1({ path: env.SQLITE_PATH ?? DEFAULT_SQLITE_PATH, migrationsDir: MIGRATIONS_DIR });
