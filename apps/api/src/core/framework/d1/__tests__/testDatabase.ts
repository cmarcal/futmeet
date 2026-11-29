import { fileURLToPath } from 'node:url';
import { Db } from '../index.js';
import { openNodeD1, type NodeD1 } from '../nodeSqlite.js';

export const MIGRATIONS_DIR = fileURLToPath(new URL('../../../../../migrations', import.meta.url));

export interface TestDatabase {
  d1: NodeD1;
  db: Db;
}

/** A fresh in-memory SQLite database with every migration applied, behind the D1 interface. */
export const createTestDatabase = (): TestDatabase => {
  const d1 = openNodeD1({ path: ':memory:', migrationsDir: MIGRATIONS_DIR });
  return { d1, db: new Db(d1) };
};

/** Rows of `SELECT`, for assertions that go around the repositories. */
export const rows = async <T>(
  { db }: TestDatabase,
  sql: string,
  ...params: unknown[]
): Promise<T[]> => db.all<T>({ sql, params });

/** Positions of a parent's players, in position order. */
export const positionsOf = async (
  database: TestDatabase,
  table: 'room_players' | 'game_players',
  parent: 'room_id' | 'game_id',
  parentId: string
): Promise<number[]> =>
  (
    await rows<{ position: number }>(
      database,
      `SELECT position FROM ${table} WHERE ${parent} = ?1 ORDER BY position`,
      parentId
    )
  ).map((row) => row.position);
