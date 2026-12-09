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
  await d1.db.prepare('DELETE FROM rooms').run();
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
    expect(result.data.players.map((p) => [p.name, p.kind, p.role, p.position])).toEqual([
      ['Ana', 'regular', null, 0],
      ['Bia', 'regular', null, 1],
      ['Caio', 'regular', null, 2],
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

const seed = async (owner: string, names: string[]) => {
  const result = await repo.create(owner, 'Racha', names);
  if (!result.ok) throw new Error('setup');
  return result.data;
};
const order = (league: { players: { name: string }[] } | null | undefined): string[] =>
  league?.players.map((p) => p.name) ?? [];
const positions = async (leagueId: string): Promise<number[]> =>
  (
    await d1.db
      .prepare('SELECT position FROM league_players WHERE league_id = ? ORDER BY position')
      .bind(leagueId)
      .all<{ position: number }>()
  ).results.map((r) => r.position);
const MISSING = UUID(999);

describe('LeagueRepository.update', () => {
  it('changes the name and keeps the details', async () => {
    const league = await seed(ANA, ['Ana']);
    const result = await repo.update(ANA, league.id, { name: 'Novo' });
    expect(result.ok && result.data.name).toBe('Novo');
    expect(result.ok && order(result.data)).toEqual(['Ana']);
  });

  it('sets some details, leaves the others and clears one with null', async () => {
    const league = await seed(ANA, []);
    await repo.update(ANA, league.id, { details: { placeName: 'Quadra', maxPlayers: 14 } });
    const result = await repo.update(ANA, league.id, {
      name: 'Dois',
      details: { placeName: null, playTime: '19:30' },
    });
    expect(result.ok && result.data.details).toEqual({
      placeName: null,
      mapUrl: null,
      playTime: '19:30',
      costPerPlayerCents: null,
      maxPlayers: 14,
    });
    expect((await repo.findOwned(league.id, ANA))?.name).toBe('Dois');
  });

  it('is league_not_found for another owner or a missing league, and writes nothing', async () => {
    const league = await seed(ANA, []);
    expect(await repo.update(BIA, league.id, { name: 'Roubado' })).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect(await repo.update(ANA, 'x'.repeat(21), { name: 'Nada' })).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect((await repo.findOwned(league.id, ANA))?.name).toBe('Racha');
  });
});

describe('LeagueRepository.addPlayer', () => {
  it('appends at the next position with the kind and role given', async () => {
    const league = await seed(ANA, ['Ana', 'Bia']);
    const result = await repo.addPlayer(ANA, league.id, 'Caio', 'rotating', 'goalkeeper');
    if (!result.ok) throw new Error('rejected');
    expect(result.data.players.map((p) => [p.name, p.kind, p.role, p.position])).toEqual([
      ['Ana', 'regular', null, 0],
      ['Bia', 'regular', null, 1],
      ['Caio', 'rotating', 'goalkeeper', 2],
    ]);
    expect(result.data.players[2]!.id).toHaveLength(36);
  });

  it('starts at position 0 in an empty league', async () => {
    const league = await seed(ANA, []);
    const result = await repo.addPlayer(ANA, league.id, 'Ana', 'regular', null);
    expect(result.ok && result.data.players[0]).toMatchObject({ name: 'Ana', position: 0 });
  });

  it('is player_name_taken for the same name in another case, and adds nothing', async () => {
    const league = await seed(ANA, ['Ana']);
    expect(await repo.addPlayer(ANA, league.id, 'ANA', 'regular', null)).toEqual({
      ok: false,
      reason: 'player_name_taken',
    });
    expect(await count('league_players')).toBe(1);
  });

  it('is league_not_found for another owner or a missing league', async () => {
    const league = await seed(ANA, []);
    for (const [owner, id] of [
      [BIA, league.id],
      [ANA, 'x'.repeat(21)],
    ] as const) {
      expect(await repo.addPlayer(owner, id, 'Ana', 'regular', null)).toEqual({
        ok: false,
        reason: 'league_not_found',
      });
    }
    expect(await count('league_players')).toBe(0);
  });

  it('accepts the 60th player and rejects the 61st with league_full', async () => {
    const league = await seed(
      ANA,
      Array.from({ length: 59 }, (_, i) => `P${i}`)
    );
    expect((await repo.addPlayer(ANA, league.id, 'P59', 'regular', null)).ok).toBe(true);
    expect(await repo.addPlayer(ANA, league.id, 'P60', 'regular', null)).toEqual({
      ok: false,
      reason: 'league_full',
    });
    expect(await count('league_players')).toBe(60);
  });

  it('retries when a racing add took the position, and gives up after three tries', async () => {
    const league = await seed(ANA, ['Ana']);
    const real = d1.db.prepare.bind(d1.db);
    let clash = 0;
    const racing = {
      ...d1.db,
      prepare: (sql: string) => {
        const stmt = real(sql);
        if (!sql.includes('INSERT INTO league_players')) return stmt;
        const bind = stmt.bind.bind(stmt);
        stmt.bind = (...values: unknown[]) => {
          const bound = bind(...values);
          const first = bound.first.bind(bound);
          bound.first = (async () => {
            if (clash > 0) {
              clash--;
              throw new Error(
                'D1_ERROR: UNIQUE constraint failed: league_players.league_id, league_players.position'
              );
            }
            return first();
          }) as typeof bound.first;
          return bound;
        };
        return stmt;
      },
      batch: d1.db.batch.bind(d1.db),
    } as unknown as typeof d1.db;
    const racer = new LeagueRepository(racing, () => NOW);
    clash = 2;
    expect((await racer.addPlayer(ANA, league.id, 'Bia', 'regular', null)).ok).toBe(true);
    clash = 3;
    await expect(racer.addPlayer(ANA, league.id, 'Caio', 'regular', null)).rejects.toThrow(
      /UNIQUE constraint failed/
    );
  });
});

describe('LeagueRepository.updatePlayer', () => {
  const idOf = (league: { players: { id: string; name: string }[] }, name: string): string =>
    league.players.find((p) => p.name === name)!.id;

  it('changes name, kind and role and keeps the position', async () => {
    const league = await seed(ANA, ['Ana', 'Bia']);
    const result = await repo.updatePlayer(ANA, league.id, idOf(league, 'Bia'), {
      name: 'Beatriz',
      kind: 'rotating',
      role: 'defender',
    });
    if (!result.ok) throw new Error('rejected');
    expect(result.data.players[1]).toMatchObject({
      name: 'Beatriz',
      kind: 'rotating',
      role: 'defender',
      position: 1,
    });
  });

  it('clears the role with null and leaves absent fields alone', async () => {
    const league = await seed(ANA, ['Ana']);
    const id = idOf(league, 'Ana');
    await repo.updatePlayer(ANA, league.id, id, { role: 'attacker', kind: 'rotating' });
    const result = await repo.updatePlayer(ANA, league.id, id, { role: null });
    expect(result.ok && result.data.players[0]).toMatchObject({
      name: 'Ana',
      kind: 'rotating',
      role: null,
    });
  });

  it('keeps the past rounds of a player whose kind changes', async () => {
    const league = await seed(ANA, ['Ana']);
    const id = idOf(league, 'Ana');
    await d1.db.prepare("INSERT INTO rooms (id) VALUES ('room1')").run();
    await d1.db
      .prepare(
        "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('r1', ?, 'room1', 1)"
      )
      .bind(league.id)
      .run();
    await d1.db
      .prepare("INSERT INTO league_round_players (round_id, league_player_id) VALUES ('r1', ?)")
      .bind(id)
      .run();
    await repo.updatePlayer(ANA, league.id, id, { kind: 'rotating' });
    expect(await count('league_round_players')).toBe(1);
  });

  it('is player_name_taken for a name another player has, ignoring case', async () => {
    const league = await seed(ANA, ['Ana', 'Bia']);
    expect(await repo.updatePlayer(ANA, league.id, idOf(league, 'Bia'), { name: 'ana' })).toEqual({
      ok: false,
      reason: 'player_name_taken',
    });
  });

  it('rolls the move back when the name in the same patch is taken', async () => {
    const league = await seed(ANA, ['Ana', 'Bia', 'Caio']);
    const result = await repo.updatePlayer(ANA, league.id, idOf(league, 'Caio'), {
      name: 'ana',
      position: 0,
    });
    expect(result).toEqual({ ok: false, reason: 'player_name_taken' });
    expect(order(await repo.findOwned(league.id, ANA))).toEqual(['Ana', 'Bia', 'Caio']);
  });

  it('rethrows an error that is not a duplicate name', async () => {
    const league = await seed(ANA, ['Ana']);
    await expect(
      repo.updatePlayer(ANA, league.id, idOf(league, 'Ana'), { name: 'n'.repeat(51) })
    ).rejects.toThrow(/CHECK constraint failed/);
  });

  describe('position', () => {
    const roster = ['A', 'B', 'C', 'D', 'E'];
    const move = async (name: string, position: number) => {
      const league = await seed(ANA, roster);
      const result = await repo.updatePlayer(ANA, league.id, idOf(league, name), { position });
      return { league, result };
    };

    it.each([
      ['moves down', 'B', 3, ['A', 'C', 'D', 'B', 'E']],
      ['moves up', 'D', 1, ['A', 'D', 'B', 'C', 'E']],
      ['moves to the end', 'A', 4, ['B', 'C', 'D', 'E', 'A']],
      ['moves to the start', 'E', 0, ['E', 'A', 'B', 'C', 'D']],
      ['moves one step', 'C', 3, ['A', 'B', 'D', 'C', 'E']],
      ['stays put at its own position', 'C', 2, roster],
    ])('%s: %s to %i', async (_label, name, position, expected) => {
      const { league, result } = await move(name, position);
      expect(result.ok && order(result.data)).toEqual(expected);
      expect(result.ok && result.data.players.map((p) => p.position)).toEqual([0, 1, 2, 3, 4]);
      expect(await positions(league.id)).toEqual([0, 1, 2, 3, 4]);
    });

    it('is invalid_position past the last index, and changes nothing', async () => {
      const { league, result } = await move('B', 5);
      expect(result).toEqual({ ok: false, reason: 'invalid_position' });
      expect(order(await repo.findOwned(league.id, ANA))).toEqual(roster);
      expect(await positions(league.id)).toEqual([0, 1, 2, 3, 4]);
    });

    it('moves and edits in one patch', async () => {
      const league = await seed(ANA, roster);
      const result = await repo.updatePlayer(ANA, league.id, idOf(league, 'E'), {
        position: 0,
        role: 'goalkeeper',
      });
      expect(result.ok && result.data.players[0]).toMatchObject({ name: 'E', role: 'goalkeeper' });
    });

    it('is invalid_position and writes no field when the index is out of range in a combined patch', async () => {
      const league = await seed(ANA, roster);
      const result = await repo.updatePlayer(ANA, league.id, idOf(league, 'A'), {
        position: 9,
        role: 'defender',
      });
      expect(result).toEqual({ ok: false, reason: 'invalid_position' });
      expect((await repo.findOwned(league.id, ANA))?.players[0]?.role).toBeNull();
    });

    it('does not renumber another league', async () => {
      const other = await seed(ANA, ['X', 'Y', 'Z']);
      await move('B', 3);
      expect(order(await repo.findOwned(other.id, ANA))).toEqual(['X', 'Y', 'Z']);
    });
  });

  it('is league_not_found for another owner, player_not_found for an unknown player', async () => {
    const league = await seed(ANA, ['Ana']);
    const id = idOf(league, 'Ana');
    expect(await repo.updatePlayer(BIA, league.id, id, { role: 'attacker' })).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect(await repo.updatePlayer(BIA, league.id, id, { position: 0 })).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect(await repo.updatePlayer(ANA, league.id, MISSING, { role: 'attacker' })).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
    expect(await repo.updatePlayer(ANA, league.id, MISSING, { position: 0 })).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
    expect((await repo.findOwned(league.id, ANA))?.players[0]?.role).toBeNull();
  });

  it('is player_not_found for a player of another league of the same owner', async () => {
    const one = await seed(ANA, ['Ana']);
    const two = await seed(ANA, ['Bia']);
    expect(await repo.updatePlayer(ANA, one.id, idOf(two, 'Bia'), { name: 'Roubo' })).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
  });
});

describe('LeagueRepository.delete', () => {
  it('removes the league and every child row, and keeps the room of the round', async () => {
    const league = await seed(ANA, ['A', 'B']);
    const [a, b] = league.players.map((p) => p.id);
    await d1.db.prepare("INSERT INTO rooms (id) VALUES ('room1')").run();
    await d1.db
      .prepare(
        "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('r1', ?, 'room1', 1)"
      )
      .bind(league.id)
      .run();
    await d1.db
      .prepare(
        "INSERT INTO league_round_players (round_id, league_player_id) VALUES ('r1', ?), ('r1', ?)"
      )
      .bind(a, b)
      .run();
    await d1.db
      .prepare(
        "INSERT INTO league_round_scores (round_id, league_player_id, value_tenths, updated_at) VALUES ('r1', ?, 75, 'x')"
      )
      .bind(a)
      .run();

    expect(await repo.delete(ANA, league.id)).toEqual({ ok: true, data: undefined });

    for (const table of [
      'leagues',
      'league_players',
      'league_rounds',
      'league_round_players',
      'league_round_scores',
    ]) {
      expect(await count(table)).toBe(0);
    }
    expect(await count('rooms')).toBe(1);
    expect(await repo.findOwned(league.id, ANA)).toBeNull();
  });

  it('is league_not_found for another owner and deletes nothing', async () => {
    const league = await seed(ANA, ['A']);
    expect(await repo.delete(BIA, league.id)).toEqual({ ok: false, reason: 'league_not_found' });
    expect(await count('leagues')).toBe(1);
    expect(await count('league_players')).toBe(1);
  });

  it('is league_not_found for a missing league and for a second delete', async () => {
    expect(await repo.delete(ANA, 'M'.repeat(21))).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    const league = await seed(ANA, ['A']);
    await repo.delete(ANA, league.id);
    expect(await repo.delete(ANA, league.id)).toEqual({ ok: false, reason: 'league_not_found' });
  });
});

describe('LeagueRepository.removePlayer', () => {
  const idOf = (league: { players: { id: string; name: string }[] }, name: string): string =>
    league.players.find((p) => p.name === name)!.id;

  it.each([
    ['the first', 'A', ['B', 'C', 'D']],
    ['a middle one', 'B', ['A', 'C', 'D']],
    ['the last', 'D', ['A', 'B', 'C']],
  ])('deletes %s player and renumbers the others from 0', async (_label, name, expected) => {
    const league = await seed(ANA, ['A', 'B', 'C', 'D']);
    expect(await repo.removePlayer(ANA, league.id, idOf(league, name))).toEqual({
      ok: true,
      data: undefined,
    });
    expect(order(await repo.findOwned(league.id, ANA))).toEqual(expected);
    expect(await positions(league.id)).toEqual([0, 1, 2]);
  });

  it('deletes the only player', async () => {
    const league = await seed(ANA, ['A']);
    expect((await repo.removePlayer(ANA, league.id, idOf(league, 'A'))).ok).toBe(true);
    expect(await count('league_players')).toBe(0);
  });

  it('is player_not_found for an unknown player and for one that is already gone', async () => {
    const league = await seed(ANA, ['A', 'B']);
    expect(await repo.removePlayer(ANA, league.id, MISSING)).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
    const id = idOf(league, 'A');
    await repo.removePlayer(ANA, league.id, id);
    expect(await repo.removePlayer(ANA, league.id, id)).toEqual({
      ok: false,
      reason: 'player_not_found',
    });
    expect(await positions(league.id)).toEqual([0]);
  });

  it('is league_not_found for another owner and deletes nothing', async () => {
    const league = await seed(ANA, ['A', 'B']);
    expect(await repo.removePlayer(BIA, league.id, idOf(league, 'A'))).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect(await count('league_players')).toBe(2);
    expect(await positions(league.id)).toEqual([0, 1]);
  });

  it('removes the player from the rounds it was in', async () => {
    const league = await seed(ANA, ['A', 'B']);
    const id = idOf(league, 'A');
    await d1.db.prepare("INSERT INTO rooms (id) VALUES ('room1')").run();
    await d1.db
      .prepare(
        "INSERT INTO league_rounds (id, league_id, room_id, round_number) VALUES ('r1', ?, 'room1', 1)"
      )
      .bind(league.id)
      .run();
    await d1.db
      .prepare("INSERT INTO league_round_players (round_id, league_player_id) VALUES ('r1', ?)")
      .bind(id)
      .run();
    await repo.removePlayer(ANA, league.id, id);
    expect(await count('league_round_players')).toBe(0);
    expect(await count('league_rounds')).toBe(1);
  });
});
