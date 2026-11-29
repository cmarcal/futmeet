import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import type { Db } from '@core/framework/d1/index.js';

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const migrationsDir = resolve(apiRoot, 'migrations');

export interface TestD1 {
  db: Db;
  dispose: () => Promise<void>;
}

/** Splits a migration file into statements. The migrations contain no semicolons inside strings. */
const statementsOf = (sql: string): string[] =>
  sql
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);

/**
 * A real local D1 (workerd's SQLite, in memory) with every file in migrations/ applied. It comes from
 * Wrangler's `getPlatformProxy`, the same path the Node dev entry uses, so tests and `npm run dev` share it.
 */
export const createTestD1 = async (): Promise<TestD1> => {
  const proxy = await getPlatformProxy<{ DB: Db }>({
    configPath: resolve(apiRoot, 'wrangler.toml'),
    persist: false,
  });
  const db = proxy.env.DB;
  const files = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();
  for (const file of files) {
    const statements = statementsOf(readFileSync(resolve(migrationsDir, file), 'utf8'));
    await db.batch(statements.map((statement) => db.prepare(statement)));
  }
  return { db, dispose: () => proxy.dispose() };
};

/** Empties every table, children first, so one D1 can serve a whole test file. */
export const resetD1 = async (db: Db): Promise<void> => {
  const tables = ['team_players', 'teams', 'game_players', 'games', 'room_players', 'rooms'];
  await db.batch(tables.map((table) => db.prepare(`DELETE FROM ${table}`)));
};
