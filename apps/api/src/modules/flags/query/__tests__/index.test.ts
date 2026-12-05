import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { FlagQuery, rowsToFlags } from '../index.js';

let d1: TestD1;

beforeAll(async () => {
  d1 = await createTestD1();
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await d1.db.prepare('DELETE FROM feature_flags').run();
});

describe('rowsToFlags', () => {
  it('maps 1 to true and 0 to false', () => {
    expect(
      rowsToFlags([
        { name: 'waitlist', enabled: 1 },
        { name: 'chat', enabled: 0 },
      ])
    ).toEqual({ waitlist: true, chat: false });
  });

  it('returns an empty record for no rows', () => {
    expect(rowsToFlags([])).toEqual({});
  });

  it('keeps names that differ in case as separate flags', () => {
    expect(
      rowsToFlags([
        { name: 'waitlist', enabled: 1 },
        { name: 'Waitlist', enabled: 0 },
      ])
    ).toEqual({ waitlist: true, Waitlist: false });
  });
});

describe('FlagQuery.selectAll', () => {
  it('returns every row ordered by name', async () => {
    await d1.db.batch([
      d1.db.prepare("INSERT INTO feature_flags (name, enabled) VALUES ('b', 1)"),
      d1.db.prepare("INSERT INTO feature_flags (name, enabled) VALUES ('a', 0)"),
    ]);
    const { results } = await new FlagQuery(d1.db).selectAll().all();
    expect(results).toEqual([
      { name: 'a', enabled: 0 },
      { name: 'b', enabled: 1 },
    ]);
  });
});
