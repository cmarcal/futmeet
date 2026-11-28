import type { Knex } from 'knex';
import { assertProductionDatabaseUrl } from '../core/framework/postgres/databaseUrl.js';

const databaseUrl = process.env['DATABASE_URL'];
if (databaseUrl) {
  assertProductionDatabaseUrl(databaseUrl, process.env['NODE_ENV'] ?? 'development');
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
