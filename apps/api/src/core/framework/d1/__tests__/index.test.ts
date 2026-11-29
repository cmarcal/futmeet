import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { isUniqueViolation, toFlag } from '../index.js';

describe('toFlag', () => {
  it('maps booleans to the 0 and 1 SQLite stores', () => {
    expect(toFlag(true)).toBe(1);
    expect(toFlag(false)).toBe(0);
  });
});

describe('isUniqueViolation', () => {
  it('recognises the message D1 gives for a unique index', () => {
    expect(
      isUniqueViolation(
        new Error('D1_ERROR: UNIQUE constraint failed: room_players.room_id, position')
      )
    ).toBe(true);
  });

  it('looks at the cause too', () => {
    const err = new Error('D1_ERROR', { cause: new Error('UNIQUE constraint failed: rooms.id') });
    expect(isUniqueViolation(err)).toBe(true);
  });

  it('is false for other errors and for non-errors', () => {
    expect(isUniqueViolation(new Error('FOREIGN KEY constraint failed'))).toBe(false);
    expect(isUniqueViolation('UNIQUE constraint failed')).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
  });
});

describe('real D1 (test helper)', () => {
  let d1: TestD1;
  beforeAll(async () => {
    d1 = await createTestD1();
  });
  afterAll(async () => {
    await d1.dispose();
  });

  it('has the migrations applied and reports a unique violation the way isUniqueViolation expects', async () => {
    await d1.db.prepare('INSERT INTO rooms (id) VALUES (?)').bind('dup').run();
    const failure = await d1.db
      .prepare('INSERT INTO rooms (id) VALUES (?)')
      .bind('dup')
      .run()
      .catch((err: unknown) => err);
    expect(isUniqueViolation(failure)).toBe(true);
  });

  it('runs a batch atomically: a failing statement undoes the earlier ones', async () => {
    const { db } = d1;
    await expect(
      db.batch([
        db.prepare('INSERT INTO rooms (id) VALUES (?)').bind('batch-a'),
        db.prepare('INSERT INTO rooms (id) VALUES (?)').bind('dup'),
      ])
    ).rejects.toThrow();
    expect(
      await db.prepare('SELECT id FROM rooms WHERE id = ?').bind('batch-a').first()
    ).toBeNull();
  });
});
