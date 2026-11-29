import { describe, expect, it, vi } from 'vitest';
import {
  Db,
  isUniqueViolation,
  stmt,
  type D1Database,
  type D1PreparedStatement,
  type D1Result,
} from '../index.js';

const result = <T>(results: T[], changes = 0): D1Result<T> => ({
  results,
  success: true,
  meta: { changes },
});

const fakeD1 = (outcomes: D1Result[] = [result([])]) => {
  const prepared: { sql: string; bound: unknown[] | null }[] = [];
  const make = (sql: string): D1PreparedStatement => {
    const entry = { sql, bound: null as unknown[] | null };
    prepared.push(entry);
    const statement: D1PreparedStatement = {
      bind: (...values) => {
        entry.bound = values;
        return statement;
      },
      all: vi.fn().mockResolvedValue(outcomes[0]),
    };
    return statement;
  };
  const batch = vi.fn().mockResolvedValue(outcomes);
  const d1: D1Database = { prepare: make, batch };
  return { d1, prepared, batch };
};

describe('stmt', () => {
  it('pairs SQL with its positional parameters', () => {
    expect(stmt('SELECT ?1, ?2', 'a', 2)).toEqual({ sql: 'SELECT ?1, ?2', params: ['a', 2] });
    expect(stmt('SELECT 1')).toEqual({ sql: 'SELECT 1', params: [] });
  });
});

describe('isUniqueViolation', () => {
  it.each([
    [
      'D1_ERROR: UNIQUE constraint failed: room_players.room_id, room_players.position: SQLITE_CONSTRAINT',
      true,
    ],
    ['UNIQUE constraint failed: t.x', true],
    ['unique constraint failed', true],
    ['CHECK constraint failed: length(name) <= 50', false],
    ['FOREIGN KEY constraint failed', false],
  ])('%s -> %s', (message, expected) => {
    expect(isUniqueViolation(new Error(message))).toBe(expected);
  });

  it('is false for values that are not errors', () => {
    expect(isUniqueViolation('UNIQUE constraint failed')).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });
});

describe('Db', () => {
  it('binds parameters and returns the rows of all()', async () => {
    const { d1, prepared } = fakeD1([result([{ id: 'a' }, { id: 'b' }])]);
    const rows = await new Db(d1).all(stmt('SELECT id FROM t WHERE x = ?1', 5));
    expect(rows).toEqual([{ id: 'a' }, { id: 'b' }]);
    expect(prepared).toEqual([{ sql: 'SELECT id FROM t WHERE x = ?1', bound: [5] }]);
  });

  it('does not call bind for a statement without parameters', async () => {
    const { d1, prepared } = fakeD1();
    await new Db(d1).all(stmt('SELECT 1'));
    expect(prepared[0]!.bound).toBeNull();
  });

  it('first() returns the first row or null', async () => {
    expect(await new Db(fakeD1([result([{ n: 1 }, { n: 2 }])]).d1).first(stmt('x'))).toEqual({
      n: 1,
    });
    expect(await new Db(fakeD1([result([])]).d1).first(stmt('x'))).toBeNull();
  });

  it('run() returns the number of changed rows', async () => {
    expect(await new Db(fakeD1([result([], 3)]).d1).run(stmt('UPDATE t SET a = 1'))).toBe(3);
  });

  it('batch() prepares every statement and runs them in one call, in order', async () => {
    const outcomes = [result([{ a: 1 }]), result([], 2)];
    const { d1, prepared, batch } = fakeD1(outcomes);
    const results = await new Db(d1).batch([stmt('SELECT ?1', 1), stmt('UPDATE t SET a = 1')]);
    expect(results).toBe(outcomes);
    expect(batch).toHaveBeenCalledTimes(1);
    expect(batch.mock.calls[0]![0]).toHaveLength(2);
    expect(prepared.map((entry) => entry.sql)).toEqual(['SELECT ?1', 'UPDATE t SET a = 1']);
  });

  it('lets database errors through', async () => {
    const { d1 } = fakeD1();
    d1.batch = vi.fn().mockRejectedValue(new Error('D1_ERROR: boom'));
    await expect(new Db(d1).batch([stmt('x')])).rejects.toThrow('D1_ERROR: boom');
  });
});
