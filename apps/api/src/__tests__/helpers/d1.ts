import { env } from 'cloudflare:workers';
import type { Db } from '@core/framework/d1/index.js';

export interface TestD1 {
  db: Db;
  dispose: () => Promise<void>;
}

/**
 * The local D1 of the Workers test runtime. Every file in migrations/ is already applied by
 * `workersSetup.ts` through `applyD1Migrations`, so the schema (CHECK constraints, cascades) is the real one.
 */
export const createTestD1 = (): Promise<TestD1> =>
  Promise.resolve({ db: env.DB, dispose: () => Promise.resolve() });

/** Empties every table, children first, so one D1 can serve a whole test file. */
export const resetD1 = async (db: Db): Promise<void> => {
  const tables = [
    'league_round_scores',
    'league_round_players',
    'league_rounds',
    'league_players',
    'leagues',
    'team_players',
    'teams',
    'game_players',
    'games',
    'room_players',
    'rooms',
  ];
  await db.batch(tables.map((table) => db.prepare(`DELETE FROM ${table}`)));
};
