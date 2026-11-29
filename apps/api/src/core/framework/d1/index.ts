/**
 * The slice of the Cloudflare D1 API the repositories use. Declared here instead of pulling in
 * @cloudflare/workers-types, which would add Workers globals that clash with the Node and DOM libs.
 * A real `D1Database` (Worker binding, `getPlatformProxy`, Miniflare) satisfies `Db`.
 */
export interface D1Meta {
  /** Rows changed by the statement (INSERT, UPDATE or DELETE). */
  changes: number;
  rows_read?: number;
  /** Rows written including index entries; this is what D1 bills against the daily write limit. */
  rows_written?: number;
}

export interface D1Result<T = unknown> {
  success: boolean;
  results: T[];
  meta: D1Meta;
}

export interface D1PreparedStatement {
  bind: (...values: unknown[]) => D1PreparedStatement;
  first: <T = unknown>() => Promise<T | null>;
  all: <T = unknown>() => Promise<D1Result<T>>;
  run: () => Promise<D1Result>;
}

export interface Db {
  prepare: (sql: string) => D1PreparedStatement;
  /** Runs the statements in order as one transaction: all of them apply or none do. */
  batch: <T = unknown>(statements: D1PreparedStatement[]) => Promise<D1Result<T>[]>;
}

/** SQLite has no boolean type; priority is stored as 0 or 1. */
export const toFlag = (value: boolean): 0 | 1 => (value ? 1 : 0);

/** SQLite error text for a UNIQUE index violation, as D1 reports it. */
export const isUniqueViolation = (err: unknown): boolean =>
  err instanceof Error &&
  /UNIQUE constraint failed/i.test(`${err.message} ${String(err.cause ?? '')}`);
