import type { Knex } from 'knex';
import { assertProductionDatabaseUrl } from '../core/framework/postgres/databaseUrl.js';
import { readNodeEnv } from '../nodeEnv.js';

const env = readNodeEnv();
const databaseUrl = env.DATABASE_URL;
if (databaseUrl) {
  assertProductionDatabaseUrl(databaseUrl, env.ENVIRONMENT ?? 'development');
}

export const knexConfig: Knex.Config = {
  client: 'pg',
  connection: databaseUrl,
  migrations: {
    directory: './src/migrations',
    extension: 'ts',
    loadExtensions: ['.ts'],
  },
  seeds: {
    directory: './src/seeds',
    extension: 'ts',
    loadExtensions: ['.ts'],
  },
};
