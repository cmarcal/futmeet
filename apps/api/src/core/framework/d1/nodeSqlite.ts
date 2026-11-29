import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import type { D1Database, D1PreparedStatement, D1Result } from './index.js';

/**
 * A `D1Database` over `node:sqlite`, for the Node entry (local dev, Docker) and for tests that need a real
 * SQLite engine without the Workers runtime. `node:sqlite` is built into the pinned Node, so nothing is
 * added to the dependency tree. Loaded with `createRequire` because bundlers and vitest do not resolve the
 * prefix-only `node:sqlite` module through `import`.
 *
 * Behaviour that matters is copied from D1: a statement is atomic on its own, `batch` runs its statements in
 * one transaction (all or nothing), and every call yields to the event loop first so that concurrent
 * requests interleave between round trips the way they do against a remote database.
 */

type Sqlite = typeof import('node:sqlite');

const loadSqlite = (): Sqlite => createRequire(import.meta.url)('node:sqlite') as Sqlite;

const yieldToEventLoop = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

export interface NodeD1 extends D1Database {
  close: () => void;
}

class SqliteStatement implements D1PreparedStatement {
  constructor(
    private readonly database: DatabaseSync,
    private readonly sql: string,
    private readonly values: readonly unknown[] = []
  ) {}

  bind(...values: unknown[]): D1PreparedStatement {
    return new SqliteStatement(this.database, this.sql, values);
  }

  /** Synchronous core, shared by `all` and `batch`. */
  execute<T>(): D1Result<T> {
    // D1 rejects undefined and booleans; so does node:sqlite. Fail the same way so bugs show up in tests.
    this.values.forEach((value, index) => {
      if (value === undefined || typeof value === 'boolean') {
        throw new TypeError(`D1_TYPE_ERROR: parameter ${index + 1} has unsupported type`);
      }
    });
    const before = totalChanges(this.database);
    const rows = this.database.prepare(this.sql).all(...(this.values as never[]));
    return {
      results: rows.map((row) => ({ ...row })) as T[],
      success: true,
      meta: { changes: totalChanges(this.database) - before },
    };
  }

  async all<T>(): Promise<D1Result<T>> {
    await yieldToEventLoop();
    return this.execute<T>();
  }
}

const totalChanges = (database: DatabaseSync): number =>
  (database.prepare('SELECT total_changes() AS n').get() as { n: number }).n;

export const createNodeD1 = (database: DatabaseSync): NodeD1 => ({
  prepare: (sql) => new SqliteStatement(database, sql),

  batch: async <T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> => {
    await yieldToEventLoop();
    database.exec('BEGIN IMMEDIATE');
    try {
      const results = statements.map((statement) => {
        if (!(statement instanceof SqliteStatement)) {
          throw new TypeError('batch only accepts statements prepared by this database');
        }
        return statement.execute<T>();
      });
      database.exec('COMMIT');
      return results;
    } catch (err) {
      database.exec('ROLLBACK');
      throw err;
    }
  },

  close: () => database.close(),
});

/** Same bookkeeping table as `wrangler d1 migrations apply`, so a file can move between the two tools. */
const MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS d1_migrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

/** Applies every `*.sql` file in `directory` that is not recorded yet, in name order. Returns the names run. */
export const applyMigrations = (database: DatabaseSync, directory: string): string[] => {
  database.exec(MIGRATIONS_TABLE);
  const done = new Set(
    (database.prepare('SELECT name FROM d1_migrations').all() as { name: string }[]).map(
      (row) => row.name
    )
  );
  const pending = readdirSync(directory)
    .filter((file) => file.endsWith('.sql') && !done.has(file))
    .sort();
  for (const file of pending) {
    database.exec('BEGIN');
    try {
      database.exec(readFileSync(join(directory, file), 'utf8'));
      database.prepare('INSERT INTO d1_migrations (name) VALUES (?)').run(file);
      database.exec('COMMIT');
    } catch (err) {
      database.exec('ROLLBACK');
      throw err;
    }
  }
  return pending;
};

export interface OpenOptions {
  /** File path, or `:memory:`. */
  path: string;
  /** Folder of `NNNN_name.sql` files (apps/api/migrations). */
  migrationsDir: string;
}

/** Opens (creating it if needed) a SQLite file, applies pending migrations and returns it as a D1 database. */
export const openNodeD1 = ({ path, migrationsDir }: OpenOptions): NodeD1 => {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const database = new (loadSqlite().DatabaseSync)(path);
  database.exec('PRAGMA foreign_keys = ON');
  if (path !== ':memory:') database.exec('PRAGMA journal_mode = WAL');
  applyMigrations(database, migrationsDir);
  return createNodeD1(database);
};
