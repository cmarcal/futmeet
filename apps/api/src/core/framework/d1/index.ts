/**
 * Minimal structural types for the part of Cloudflare's D1 API the repositories use, plus `Db`, the
 * small wrapper they talk to. The real `D1Database` binding satisfies `D1Database` below, and so does the
 * `node:sqlite` adapter in `nodeSqlite.ts`, so one set of repositories runs on the Worker and in Node.
 * Declared here instead of importing `@cloudflare/workers-types` to keep that package out of the build.
 */

export interface D1Meta {
  /** Rows changed by the statement (INSERT, UPDATE and DELETE, including RETURNING). */
  changes: number;
}

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind: (...values: unknown[]) => D1PreparedStatement;
  all: <T = Record<string, unknown>>() => Promise<D1Result<T>>;
}

export interface D1Database {
  prepare: (sql: string) => D1PreparedStatement;
  /** Runs the statements in order as one transaction: all of them apply or none do. */
  batch: <T = unknown>(statements: D1PreparedStatement[]) => Promise<D1Result<T>[]>;
}

/** A statement the repositories build: SQL plus positional parameters (`?` or `?NNN`). */
export interface Statement {
  sql: string;
  params: readonly unknown[];
}

export const stmt = (sql: string, ...params: unknown[]): Statement => ({ sql, params });

/** True when `err` is a SQLite UNIQUE constraint violation as D1 and `node:sqlite` report it. */
export const isUniqueViolation = (err: unknown): boolean =>
  err instanceof Error && /UNIQUE constraint failed/i.test(err.message);

/**
 * Thin wrapper over a `D1Database`. It never opens a transaction: D1 has no interactive transactions,
 * so a write that needs several statements goes through `batch`, which D1 runs atomically in one round trip.
 */
export class Db {
  constructor(private readonly d1: D1Database) {}

  private prepare({ sql, params }: Statement): D1PreparedStatement {
    const prepared = this.d1.prepare(sql);
    return params.length > 0 ? prepared.bind(...params) : prepared;
  }

  /** All rows of one statement. Also the way to read `RETURNING` rows. */
  async all<T>(statement: Statement): Promise<T[]> {
    const result = await this.prepare(statement).all<T>();
    return result.results;
  }

  async first<T>(statement: Statement): Promise<T | null> {
    const rows = await this.all<T>(statement);
    return rows[0] ?? null;
  }

  /** Rows changed by a statement without `RETURNING`. */
  async run(statement: Statement): Promise<number> {
    const result = await this.prepare(statement).all();
    return result.meta.changes;
  }

  /** One round trip, one transaction. Result `i` belongs to statement `i`. */
  async batch<T = unknown>(statements: readonly Statement[]): Promise<D1Result<T>[]> {
    return this.d1.batch<T>(statements.map((statement) => this.prepare(statement)));
  }
}
