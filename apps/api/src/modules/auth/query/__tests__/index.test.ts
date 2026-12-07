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
  it('insertUserIfMissing ignores a second insert for the same sub', async () => {
    await q.insertUserIfMissing(UUID, 'sub-1').run();
    await q.insertUserIfMissing('00000000-0000-0000-0000-000000000002', 'sub-1').run();
    const rows = await d1.db.prepare('SELECT id FROM users').all<{ id: string }>();
    expect(rows.results).toEqual([{ id: UUID }]);
  });

  it('insertSessionForSub adds nothing when the sub has no user', async () => {
    const result = await q
      .insertSessionForSub(HASH, 'unknown', '2027-01-01T00:00:00.000Z', '2026-12-07T00:00:00.000Z')
      .run();
    expect(result.meta.changes).toBe(0);
  });

  it('rejects a session id that is not 64 characters', async () => {
    await q.insertUserIfMissing(UUID, 'sub-1').run();
    await expect(
      q.insertSessionForSub('short', 'sub-1', '2027-01-01T00:00:00.000Z', 'x').run()
    ).rejects.toThrow();
  });

  it('deleteExpiredSessions removes only sessions expiring at or before now', async () => {
    await q.insertUserIfMissing(UUID, 'sub-1').run();
    await q.insertSessionForSub('a'.repeat(64), 'sub-1', '2026-12-07T00:00:00.000Z', 'x').run();
    await q.insertSessionForSub('b'.repeat(64), 'sub-1', '2026-12-08T00:00:00.000Z', 'x').run();
    const result = await q.deleteExpiredSessions('2026-12-07T00:00:00.000Z').run();
    expect(result.meta.changes).toBe(1);
  });

  it('deleting a user removes their sessions', async () => {
    await q.insertUserIfMissing(UUID, 'sub-1').run();
    await q.insertSessionForSub(HASH, 'sub-1', '2027-01-01T00:00:00.000Z', 'x').run();
    await d1.db.prepare('DELETE FROM users WHERE id = ?').bind(UUID).run();
    expect(await q.selectSession(HASH).first()).toBeNull();
  });
});
