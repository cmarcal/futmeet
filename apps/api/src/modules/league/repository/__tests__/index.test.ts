import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { LeagueRepository } from '../index.js';

let d1: TestD1;
let repo: LeagueRepository;

const UUID = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const NOW = new Date('2026-12-07T12:00:00.000Z');
const ANA = UUID(1);
const BIA = UUID(2);

beforeAll(async () => {
  d1 = await createTestD1();
  repo = new LeagueRepository(d1.db, () => NOW);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await d1.db.prepare('DELETE FROM users').run();
  await d1.db.batch([
    d1.db.prepare("INSERT INTO users (id, provider, subject) VALUES (?, 'idp', 'a')").bind(ANA),
    d1.db.prepare("INSERT INTO users (id, provider, subject) VALUES (?, 'idp', 'b')").bind(BIA),
  ]);
});

const count = async (table: string): Promise<number> =>
  (await d1.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())?.n ?? -1;

describe('LeagueRepository.create', () => {
  it('inserts the league and its regular players at positions 0..n-1', async () => {
    const result = await repo.create(ANA, 'Racha', ['Ana', 'Bia', 'Caio']);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.id).toMatch(/^[A-Za-z0-9]{21}$/);
    expect(result.data.createdAt).toBe(NOW.toISOString());
    expect(result.data.players.map((p) => [p.name, p.kind, p.position])).toEqual([
      ['Ana', 'regular', 0],
      ['Bia', 'regular', 1],
      ['Caio', 'regular', 2],
    ]);
    expect(result.data.players[0]!.id).toHaveLength(36);
    expect(await repo.findOwned(result.data.id, ANA)).toEqual(result.data);
  });

  it('stores the details with the league and returns them', async () => {
    const details = {
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com/q',
      playTime: '19:30',
      costPerPlayerCents: 2500,
      maxPlayers: 14,
    };
    const result = await repo.create(ANA, 'Racha', ['Ana'], details);
    if (!result.ok) throw new Error('setup');
    expect(result.data.details).toEqual(details);
    expect((await repo.findOwned(result.data.id, ANA))?.details).toEqual(details);
    expect((await repo.listByOwner(ANA))[0]?.placeName).toBe('Quadra');
  });

  it('stores no details when none are given', async () => {
    const result = await repo.create(ANA, 'Racha', []);
    if (!result.ok) throw new Error('setup');
    expect(result.data.details).toEqual({
      placeName: null,
      mapUrl: null,
      playTime: null,
      costPerPlayerCents: null,
      maxPlayers: null,
    });
    expect((await repo.findOwned(result.data.id, ANA))?.details.maxPlayers).toBeNull();
  });

  it('creates a league without players', async () => {
    const result = await repo.create(ANA, 'Vazia', []);
    expect(result.ok && result.data.players).toEqual([]);
    expect(await count('leagues')).toBe(1);
  });

  it('rolls the whole batch back when a name repeats ignoring case', async () => {
    expect(await repo.create(ANA, 'Racha', ['Ana', 'Bia', 'ana'])).toEqual({
      ok: false,
      reason: 'player_name_taken',
    });
    expect(await count('leagues')).toBe(0);
    expect(await count('league_players')).toBe(0);
  });

  it('lets two leagues use the same player names', async () => {
    expect((await repo.create(ANA, 'Um', ['Ana'])).ok).toBe(true);
    expect((await repo.create(BIA, 'Dois', ['Ana'])).ok).toBe(true);
  });

  it('rethrows an error that is not a duplicate name', async () => {
    await expect(repo.create(UUID(99), 'Racha', [])).rejects.toThrow(/FOREIGN KEY/);
  });
});

describe('LeagueRepository.findOwned', () => {
  it('returns null for another owner and for a missing league', async () => {
    const created = await repo.create(ANA, 'Racha', ['Ana']);
    if (!created.ok) throw new Error('setup');
    expect(await repo.findOwned(created.data.id, BIA)).toBeNull();
    expect(await repo.findOwned('x'.repeat(21), ANA)).toBeNull();
  });
});

describe('LeagueRepository.listByOwner', () => {
  it('lists only the owner leagues, newest first, with the player count', async () => {
    let tick = 0;
    const clocked = new LeagueRepository(d1.db, () => new Date(NOW.getTime() + tick++ * 1000));
    await clocked.create(ANA, 'Primeira', ['Ana', 'Bia']);
    await clocked.create(ANA, 'Segunda', []);
    await clocked.create(BIA, 'De outro', ['Ana']);
    const list = await repo.listByOwner(ANA);
    expect(list.map((l) => [l.name, l.playerCount])).toEqual([
      ['Segunda', 0],
      ['Primeira', 2],
    ]);
    expect(list[0]).toEqual({
      id: expect.any(String),
      name: 'Segunda',
      placeName: null,
      createdAt: new Date(NOW.getTime() + 1000).toISOString(),
      playerCount: 0,
    });
  });
});
