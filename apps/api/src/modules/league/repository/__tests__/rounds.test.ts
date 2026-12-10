import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import type { Db } from '@core/framework/d1/index.js';
import { LeagueRepository } from '../index.js';
import { LeagueRoundRepository } from '../rounds.js';
import { LeagueScoreRepository } from '../scores.js';

let d1: TestD1;
let leagues: LeagueRepository;
let repo: LeagueRoundRepository;

const UUID = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const NOW = new Date('2026-12-08T12:00:00.000Z');
const ANA = UUID(1);
const BIA = UUID(2);

beforeAll(async () => {
  d1 = await createTestD1();
  leagues = new LeagueRepository(d1.db, () => NOW);
  repo = new LeagueRoundRepository(d1.db, () => NOW);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await resetD1(d1.db);
  await d1.db.prepare('DELETE FROM users').run();
  await d1.db.batch([
    d1.db.prepare("INSERT INTO users (id, provider, subject) VALUES (?, 'idp', 'a')").bind(ANA),
    d1.db.prepare("INSERT INTO users (id, provider, subject) VALUES (?, 'idp', 'b')").bind(BIA),
  ]);
});

const count = async (table: string): Promise<number> =>
  (await d1.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first<{ n: number }>())?.n ?? -1;

const makeLeague = async (names: string[], owner = ANA) => {
  const result = await leagues.create(owner, 'Racha', names, {
    placeName: 'Quadra',
    mapUrl: null,
    playTime: '20:00',
    costPerPlayerCents: 1500,
    maxPlayers: 12,
  });
  if (!result.ok) throw new Error('setup');
  return result.data;
};

const makeRoom = async (id: string, playerIds: string[] = []): Promise<void> => {
  await d1.db.prepare("INSERT INTO rooms (id, visibility) VALUES (?, 'public')").bind(id).run();
  for (const [i, pid] of playerIds.entries()) {
    await d1.db
      .prepare(
        'INSERT INTO room_players (id, room_id, name, priority, position) VALUES (?, ?, ?, 0, ?)'
      )
      .bind(pid, id, `n${i}`, i)
      .run();
  }
};

const setKind = (id: string, kind: 'regular' | 'rotating', role: string | null = null) =>
  d1.db
    .prepare('UPDATE league_players SET kind = ?, role = ? WHERE id = ?')
    .bind(kind, role, id)
    .run();

describe('findRoster', () => {
  it('returns the details and the regular players in roster order with their roles', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    await setKind(league.players[1]!.id, 'rotating');
    await setKind(league.players[2]!.id, 'regular', 'goalkeeper');
    const roster = await repo.findRoster(league.id, ANA, []);
    expect(roster!.details).toEqual({
      placeName: 'Quadra',
      mapUrl: null,
      playTime: '20:00',
      costPerPlayerCents: 1500,
      maxPlayers: 12,
    });
    expect(roster!.players.map((p) => [p.name, p.kind, p.role])).toEqual([
      ['Ana', 'regular', null],
      ['Caio', 'regular', 'goalkeeper'],
    ]);
  });

  it('adds a chosen rotating player at its roster position', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    await setKind(league.players[1]!.id, 'rotating');
    const roster = await repo.findRoster(league.id, ANA, [league.players[1]!.id]);
    expect(roster!.players.map((p) => p.name)).toEqual(['Ana', 'Bia', 'Caio']);
  });

  it('does not return a rotating player of another league', async () => {
    const mine = await makeLeague(['Ana']);
    const other = await makeLeague(['Zed'], BIA);
    await setKind(other.players[0]!.id, 'rotating');
    const roster = await repo.findRoster(mine.id, ANA, [other.players[0]!.id]);
    expect(roster!.players.map((p) => p.name)).toEqual(['Ana']);
  });

  it('returns null for a league that is not the owner or does not exist', async () => {
    const league = await makeLeague(['Ana']);
    expect(await repo.findRoster(league.id, BIA, [])).toBeNull();
    expect(await repo.findRoster('x'.repeat(21), ANA, [])).toBeNull();
  });
});

describe('findRoster with averages', () => {
  const graded = async (grades: number[][]) => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    const ids = league.players.map((p) => p.id);
    await setKind(ids[2]!, 'rotating');
    const scores = new LeagueScoreRepository(d1.db, () => NOW);
    for (const [n, round] of grades.entries()) {
      const links = ids.map((id, i) => ({
        leaguePlayerId: id,
        roomPlayerId: ('r' + n + 'p' + i).padEnd(36, '0'),
      }));
      await makeRoom(
        'room-' + n,
        links.map((l) => l.roomPlayerId)
      );
      const rec = await repo.record(league.id, 'room-' + n, links);
      if (!rec.ok) throw new Error('record');
      await scores.write(
        ANA,
        league.id,
        rec.data.id,
        round.slice(0, 2).map((value, i) => ({
          playerId: ids[i]!,
          valueTenths: value,
          goals: null,
          assists: null,
        }))
      );
    }
    return { league, ids, scores };
  };

  it('returns the averages of the regular players, the same as the history route', async () => {
    const { league, ids, scores } = await graded([
      [85, 70, 90],
      [80, 71, 60],
    ]);
    const roster = await repo.findRoster(league.id, ANA, [], true);
    expect(roster!.averages).toEqual(
      new Map([
        [ids[0], 83],
        [ids[1], 71],
      ])
    );
    const history = await scores.history(ANA, league.id);
    expect(new Map(history!.averages.map((a) => [a.playerId, a.averageTenths]))).toEqual(
      roster!.averages
    );
  });

  it('adds one statement to the batch only when asked', async () => {
    const sizes: number[] = [];
    const spy: Db = {
      prepare: (sql) => d1.db.prepare(sql),
      batch: (statements) => {
        sizes.push(statements.length);
        return d1.db.batch(statements);
      },
    };
    const league = await makeLeague(['Ana']);
    const counting = new LeagueRoundRepository(spy, () => NOW);
    const off = await counting.findRoster(league.id, ANA, []);
    await counting.findRoster(league.id, ANA, [], true);
    expect(sizes).toEqual([2, 3]);
    expect(off!.averages.size).toBe(0);
  });

  it('is empty for a league without grades and null for a league that is not the owner', async () => {
    const league = await makeLeague(['Ana']);
    expect((await repo.findRoster(league.id, ANA, [], true))!.averages.size).toBe(0);
    expect(await repo.findRoster(league.id, BIA, [], true)).toBeNull();
  });
});

describe('record', () => {
  it('numbers the rounds 1, 2, 3 and links each league player to its room player', async () => {
    const league = await makeLeague(['Ana', 'Bia']);
    const links = (suffix: string) =>
      league.players.map((p, i) => ({
        leaguePlayerId: p.id,
        roomPlayerId: `${suffix}${i}`.padEnd(36, '0'),
      }));
    const numbers: number[] = [];
    for (const suffix of ['a', 'b', 'c']) {
      const l = links(suffix);
      await makeRoom(
        `room-${suffix}`,
        l.map((x) => x.roomPlayerId)
      );
      const result = await repo.record(league.id, `room-${suffix}`, l);
      if (!result.ok) throw new Error('record');
      numbers.push(result.data.number);
      expect(result.data).toMatchObject({
        roomId: `room-${suffix}`,
        createdAt: NOW.toISOString(),
      });
      expect(result.data.id).toHaveLength(21);
    }
    expect(numbers).toEqual([1, 2, 3]);
    expect(await count('league_round_players')).toBe(6);
    const link = await d1.db
      .prepare(
        'SELECT room_player_id FROM league_round_players WHERE league_player_id = ? ORDER BY room_player_id LIMIT 1'
      )
      .bind(league.players[0]!.id)
      .first<{ room_player_id: string }>();
    expect(link!.room_player_id).toBe('a0'.padEnd(36, '0'));
  });

  it('numbers each league on its own', async () => {
    const a = await makeLeague(['Ana']);
    const b = await makeLeague(['Bia'], BIA);
    await makeRoom('ra');
    await makeRoom('rb');
    const first = await repo.record(a.id, 'ra', []);
    const second = await repo.record(b.id, 'rb', []);
    expect([first, second].map((r) => r.ok && r.data.number)).toEqual([1, 1]);
  });

  it('rejects a taken round number with a typed result and writes nothing', async () => {
    const league = await makeLeague(['Ana']);
    await makeRoom('r1');
    await makeRoom('r2');
    expect((await repo.record(league.id, 'r1', [])).ok).toBe(true);
    // A request that read the maximum before the first insert landed computes the same number 1.
    const stale: Db = {
      prepare: (sql) =>
        d1.db.prepare(
          sql.replace(
            /\(SELECT COALESCE\(MAX\(round_number\), 0\) \+ 1[^)]*\)/,
            '(SELECT 1 WHERE ? IS NOT NULL)'
          )
        ),
      batch: (statements) => d1.db.batch(statements),
    };
    const result = await new LeagueRoundRepository(stale, () => NOW).record(league.id, 'r2', []);
    expect(result).toEqual({ ok: false, reason: 'round_number_taken' });
    expect(await count('league_rounds')).toBe(1);
    expect(await count('league_round_players')).toBe(0);
  });

  it('rethrows an error that is not a round number conflict', async () => {
    const league = await makeLeague(['Ana']);
    await makeRoom('r1');
    await repo.record(league.id, 'r1', []);
    // The same room twice trips the room unique index, not the number one.
    await expect(repo.record(league.id, 'r1', [])).rejects.toThrow();
  });

  it('rolls back the round when a link fails', async () => {
    const league = await makeLeague(['Ana']);
    await makeRoom('r1');
    await expect(
      repo.record(league.id, 'r1', [
        { leaguePlayerId: 'not-a-league-player', roomPlayerId: 'nope' },
      ])
    ).rejects.toThrow();
    expect(await count('league_rounds')).toBe(0);
  });
});

describe('listOwned', () => {
  it('lists the rounds newest first', async () => {
    const league = await makeLeague(['Ana']);
    for (const id of ['r1', 'r2', 'r3']) {
      await makeRoom(id);
      await repo.record(league.id, id, []);
    }
    const rounds = await repo.listOwned(league.id, ANA);
    expect(rounds!.map((r) => [r.number, r.roomId])).toEqual([
      [3, 'r3'],
      [2, 'r2'],
      [1, 'r1'],
    ]);
  });

  it('returns an empty list for a league without rounds and null for a non-owner', async () => {
    const league = await makeLeague(['Ana']);
    expect(await repo.listOwned(league.id, ANA)).toEqual([]);
    expect(await repo.listOwned(league.id, BIA)).toBeNull();
    expect(await repo.listOwned('x'.repeat(21), ANA)).toBeNull();
  });
});

describe('deleting', () => {
  it('removes rounds and links with the league but never the rooms', async () => {
    const league = await makeLeague(['Ana']);
    await makeRoom('r1', ['11111111-1111-1111-1111-111111111111']);
    await repo.record(league.id, 'r1', [
      {
        leaguePlayerId: league.players[0]!.id,
        roomPlayerId: '11111111-1111-1111-1111-111111111111',
      },
    ]);
    expect(await count('league_round_players')).toBe(1);
    await d1.db.prepare('DELETE FROM leagues WHERE id = ?').bind(league.id).run();
    expect(await count('league_rounds')).toBe(0);
    expect(await count('league_round_players')).toBe(0);
    expect(await count('rooms')).toBe(1);
    expect(await count('room_players')).toBe(1);
  });

  it('sets the link to null when the room player is removed', async () => {
    const league = await makeLeague(['Ana']);
    const rp = '11111111-1111-1111-1111-111111111111';
    await makeRoom('r1', [rp]);
    await repo.record(league.id, 'r1', [
      { leaguePlayerId: league.players[0]!.id, roomPlayerId: rp },
    ]);
    await d1.db.prepare('DELETE FROM room_players WHERE id = ?').bind(rp).run();
    const row = await d1.db
      .prepare('SELECT room_player_id FROM league_round_players')
      .first<{ room_player_id: string | null }>();
    expect(row!.room_player_id).toBeNull();
  });
});

describe('findLeagueOfRoom', () => {
  it('returns the league id of the round that opened the room', async () => {
    const league = await makeLeague(['Ana']);
    await makeRoom('r'.repeat(21));
    await repo.record(league.id, 'r'.repeat(21), []);
    await expect(repo.findLeagueOfRoom('r'.repeat(21), ANA)).resolves.toBe(league.id);
  });

  it('is null when the league belongs to someone else', async () => {
    const league = await makeLeague(['Ana']);
    await makeRoom('r'.repeat(21));
    await repo.record(league.id, 'r'.repeat(21), []);
    await expect(repo.findLeagueOfRoom('r'.repeat(21), BIA)).resolves.toBeNull();
  });

  it('is null for a room that is no round', async () => {
    await makeRoom('s'.repeat(21));
    await expect(repo.findLeagueOfRoom('s'.repeat(21), ANA)).resolves.toBeNull();
  });
});
