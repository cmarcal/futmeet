import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { AuthQuery } from '../index.js';

let d1: TestD1;
let q: AuthQuery;

const HASH = '1'.padStart(64, '0');
const UUID = '00000000-0000-0000-0000-000000000001';

beforeAll(async () => {
  d1 = await createTestD1();
  q = new AuthQuery(d1.db);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await d1.db.prepare('DELETE FROM sessions').run();
  await d1.db.prepare('DELETE FROM users').run();
});

describe('AuthQuery', () => {
  it('insertUserIfMissing ignores a second insert for the same provider and subject', async () => {
    await q.insertUserIfMissing(UUID, 'idp', 'sub-1').run();
    await q.insertUserIfMissing('00000000-0000-0000-0000-000000000002', 'idp', 'sub-1').run();
    const rows = await d1.db.prepare('SELECT id FROM users').all<{ id: string }>();
    expect(rows.results).toEqual([{ id: UUID }]);
  });

  it('insertUserIfMissing keeps the same subject of two providers apart', async () => {
    await q.insertUserIfMissing(UUID, 'idp-a', 'sub-1').run();
    await q.insertUserIfMissing('00000000-0000-0000-0000-000000000002', 'idp-b', 'sub-1').run();
    const rows = await d1.db.prepare('SELECT id FROM users').all<{ id: string }>();
    expect(rows.results).toHaveLength(2);
  });

  it('insertSessionForSubject adds nothing when the subject has no user', async () => {
    const result = await q
      .insertSessionForSubject(
        HASH,
        'idp',
        'unknown',
        '2027-01-01T00:00:00.000Z',
        '2026-12-07T00:00:00.000Z'
      )
      .run();
    expect(result.meta.changes).toBe(0);
  });

  it('rejects a session id that is not 64 characters', async () => {
    await q.insertUserIfMissing(UUID, 'idp', 'sub-1').run();
    await expect(
      q.insertSessionForSubject('short', 'idp', 'sub-1', '2027-01-01T00:00:00.000Z', 'x').run()
    ).rejects.toThrow();
  });

  it('deleteExpiredSessions removes only sessions expiring at or before now', async () => {
    await q.insertUserIfMissing(UUID, 'idp', 'sub-1').run();
    await q
      .insertSessionForSubject('a'.repeat(64), 'idp', 'sub-1', '2026-12-07T00:00:00.000Z', 'x')
      .run();
    await q
      .insertSessionForSubject('b'.repeat(64), 'idp', 'sub-1', '2026-12-08T00:00:00.000Z', 'x')
      .run();
    const result = await q.deleteExpiredSessions('2026-12-07T00:00:00.000Z').run();
    expect(result.meta.changes).toBe(1);
  });

  it('deleting a user removes their sessions', async () => {
    await q.insertUserIfMissing(UUID, 'idp', 'sub-1').run();
    await q.insertSessionForSubject(HASH, 'idp', 'sub-1', '2027-01-01T00:00:00.000Z', 'x').run();
    await d1.db.prepare('DELETE FROM users WHERE id = ?').bind(UUID).run();
    expect(await q.selectSession(HASH).first()).toBeNull();
  });
});
