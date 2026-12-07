import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { AuthRepository } from '../index.js';

let d1: TestD1;
let repo: AuthRepository;

const HASH = (n: number): string => String(n).padStart(64, '0');
const UUID = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const NOW = '2026-12-07T12:00:00.000Z';
const FUTURE = '2027-01-06T12:00:00.000Z';

beforeAll(async () => {
  d1 = await createTestD1();
  repo = new AuthRepository(d1.db);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await d1.db.prepare('DELETE FROM sessions').run();
  await d1.db.prepare('DELETE FROM users').run();
});

const count = async (table: string): Promise<number> =>
  (await d1.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())?.n ?? -1;

const login = (subject: string, n: number, expiresAt = FUTURE, provider = 'idp') =>
  repo.createSession({
    provider,
    subject,
    userId: UUID(n),
    tokenHash: HASH(n),
    expiresAt,
    now: NOW,
  });

describe('AuthRepository.createSession', () => {
  it('creates the user and the session in one go', async () => {
    await login('sub-1', 1);
    expect(await count('users')).toBe(1);
    expect(await repo.findSession(HASH(1))).toEqual({
      userId: UUID(1),
      expiresAt: FUTURE,
      refreshedAt: NOW,
    });
  });

  it('stores nothing about the person but the provider and its subject', async () => {
    await login('sub-1', 1);
    const columns = await d1.db.prepare('PRAGMA table_info(users)').all<{ name: string }>();
    expect(columns.results.map((column) => column.name).sort()).toEqual([
      'created_at',
      'id',
      'provider',
      'subject',
    ]);
  });

  it('reuses the user when the same provider account signs in again', async () => {
    await login('sub-1', 1);
    await login('sub-1', 2);
    expect(await count('users')).toBe(1);
    expect(await count('sessions')).toBe(2);
    expect((await repo.findSession(HASH(2)))?.userId).toBe(UUID(1));
  });

  it('gives different accounts different users', async () => {
    await login('sub-1', 1);
    await login('sub-2', 2);
    expect(await count('users')).toBe(2);
  });

  it('keeps the same subject of two providers as two users', async () => {
    await login('sub-1', 1, FUTURE, 'idp-a');
    await login('sub-1', 2, FUTURE, 'idp-b');
    expect(await count('users')).toBe(2);
    expect((await repo.findSession(HASH(2)))?.userId).toBe(UUID(2));
  });

  it('drops expired sessions and keeps live ones', async () => {
    await login('sub-1', 1, '2026-12-01T00:00:00.000Z');
    await login('sub-1', 2);
    expect(await repo.findSession(HASH(1))).toBeNull();
    expect(await repo.findSession(HASH(2))).not.toBeNull();
  });
});

describe('AuthRepository.findSession', () => {
  it('is null for an unknown hash', async () => {
    expect(await repo.findSession(HASH(9))).toBeNull();
  });
});

describe('AuthRepository.refreshSession', () => {
  it('moves the expiry and the refresh time of that session only', async () => {
    await login('sub-1', 1);
    await login('sub-1', 2);
    await repo.refreshSession(HASH(1), '2027-02-01T00:00:00.000Z', '2026-12-08T00:00:00.000Z');
    expect(await repo.findSession(HASH(1))).toMatchObject({
      expiresAt: '2027-02-01T00:00:00.000Z',
      refreshedAt: '2026-12-08T00:00:00.000Z',
    });
    expect(await repo.findSession(HASH(2))).toMatchObject({ expiresAt: FUTURE, refreshedAt: NOW });
  });
});

describe('AuthRepository.deleteSession', () => {
  it('removes one session and keeps the user', async () => {
    await login('sub-1', 1);
    await login('sub-1', 2);
    await repo.deleteSession(HASH(1));
    expect(await repo.findSession(HASH(1))).toBeNull();
    expect(await repo.findSession(HASH(2))).not.toBeNull();
    expect(await count('users')).toBe(1);
  });

  it('does nothing for an unknown hash', async () => {
    await expect(repo.deleteSession(HASH(9))).resolves.toBeUndefined();
  });
});
