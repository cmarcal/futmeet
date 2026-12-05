import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { FlagRepository } from '../index.js';

// Runs against a real local D1 (workerd SQLite) with the migrations applied.

let d1: TestD1;
let repo: FlagRepository;

beforeAll(async () => {
  d1 = await createTestD1();
  repo = new FlagRepository(d1.db);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await d1.db.prepare('DELETE FROM feature_flags').run();
});

const insert = (name: string, enabled: number) =>
  d1.db
    .prepare('INSERT INTO feature_flags (name, enabled) VALUES (?, ?)')
    .bind(name, enabled)
    .run();

describe('FlagRepository.findAll', () => {
  it('returns an empty record when the table is empty', async () => {
    expect(await repo.findAll()).toEqual({});
  });

  it('returns stored rows as booleans', async () => {
    await insert('waitlist', 1);
    await insert('chat', 0);
    expect(await repo.findAll()).toEqual({ waitlist: true, chat: false });
  });

  it('leaves out a flag that has no row', async () => {
    await insert('waitlist', 1);
    expect(await repo.findAll()).not.toHaveProperty('chat');
  });

  it('propagates a database failure', async () => {
    const failing = new FlagRepository(
      d1.db,
      () =>
        ({
          selectAll: () => {
            throw new Error('d1 down');
          },
        }) as never
    );
    await expect(failing.findAll()).rejects.toThrow('d1 down');
  });
});
