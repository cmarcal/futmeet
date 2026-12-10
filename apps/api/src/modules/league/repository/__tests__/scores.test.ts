import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { LeagueRepository } from '../index.js';
import { LeagueScoreRepository, bestOfWeek } from '../scores.js';

let d1: TestD1;
let leagues: LeagueRepository;
let repo: LeagueScoreRepository;

const UUID = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const NOW = new Date('2026-12-08T12:00:00.000Z');
const ANA = UUID(1);
const BIA = UUID(2);
const NO_DETAILS = {
  placeName: null,
  mapUrl: null,
  playTime: null,
  costPerPlayerCents: null,
  maxPlayers: null,
};

beforeAll(async () => {
  d1 = await createTestD1();
  leagues = new LeagueRepository(d1.db, () => NOW);
  repo = new LeagueScoreRepository(d1.db, () => NOW);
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

const makeLeague = async (names: string[], owner = ANA) => {
  const result = await leagues.create(owner, 'Racha', names, NO_DETAILS);
  if (!result.ok) throw new Error('setup');
  return result.data;
};

/** A round of the league that holds the given league players. */
const makeRound = async (
  leagueId: string,
  roomId: string,
  number: number,
  playerIds: string[]
): Promise<string> => {
  const id = `round${String(number).padStart(16, '0')}`.slice(0, 21).padEnd(21, 'x');
  await d1.db.prepare("INSERT INTO rooms (id, visibility) VALUES (?, 'public')").bind(roomId).run();
  await d1.db
    .prepare(
      'INSERT INTO league_rounds (id, league_id, room_id, round_number, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .bind(id, leagueId, roomId, number, `2026-12-0${number}T10:00:00.000Z`)
    .run();
  if (playerIds.length === 0) return id;
  await d1.db.batch(
    playerIds.map((p) =>
      d1.db
        .prepare('INSERT INTO league_round_players (round_id, league_player_id) VALUES (?, ?)')
        .bind(id, p)
    )
  );
  return id;
};

const stored = async () =>
  (
    await d1.db
      .prepare(
        'SELECT league_player_id AS p, value_tenths AS v, updated_at AS u FROM league_round_scores ORDER BY value_tenths'
      )
      .all<{ p: string; v: number; u: string }>()
  ).results;

describe('write', () => {
  it('inserts the given values and answers with the round, scores in roster order', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    const [a, b, c] = league.players.map((p) => p.id) as [string, string, string];
    const round = await makeRound(league.id, 'room1', 1, [a, b, c]);
    const result = await repo.write(ANA, league.id, round, [
      { playerId: b, valueTenths: 85, goals: null, assists: null },
      { playerId: a, valueTenths: 70, goals: null, assists: null },
    ]);
    expect(result).toEqual({
      ok: true,
      data: {
        id: round,
        number: 1,
        roomId: 'room1',
        createdAt: '2026-12-01T10:00:00.000Z',
        playerIds: [a, b, c],
        scores: [
          { playerId: a, valueTenths: 70, goals: null, assists: null },
          { playerId: b, valueTenths: 85, goals: null, assists: null },
        ],
        bestOfWeek: { playerIds: [b], valueTenths: 85 },
      },
    });
    expect((await stored()).map((r) => r.u)).toEqual([NOW.toISOString(), NOW.toISOString()]);
  });

  it('updates an existing value, deletes on null and leaves players not listed alone', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    const [a, b, c] = league.players.map((p) => p.id) as [string, string, string];
    const round = await makeRound(league.id, 'room1', 1, [a, b, c]);
    await repo.write(ANA, league.id, round, [
      { playerId: a, valueTenths: 70, goals: null, assists: null },
      { playerId: b, valueTenths: 60, goals: null, assists: null },
      { playerId: c, valueTenths: 50, goals: null, assists: null },
    ]);
    const result = await repo.write(ANA, league.id, round, [
      { playerId: a, valueTenths: 95, goals: null, assists: null },
      { playerId: b, valueTenths: null, goals: null, assists: null },
    ]);
    expect(result.ok && result.data.scores).toEqual([
      { playerId: a, valueTenths: 95, goals: null, assists: null },
      { playerId: c, valueTenths: 50, goals: null, assists: null },
    ]);
    expect(await stored()).toHaveLength(2);
  });

  it('stores goals and assists, overwrites them, and drops them with the grade', async () => {
    const league = await makeLeague(['Ana', 'Bia']);
    const [a, b] = league.players.map((p) => p.id) as [string, string];
    const round = await makeRound(league.id, 'room1', 1, [a, b]);
    const first = await repo.write(ANA, league.id, round, [
      { playerId: a, valueTenths: 90, goals: 3, assists: 0 },
      { playerId: b, valueTenths: 70, goals: null, assists: 2 },
    ]);
    expect(first.ok && first.data.scores).toEqual([
      { playerId: a, valueTenths: 90, goals: 3, assists: 0 },
      { playerId: b, valueTenths: 70, goals: null, assists: 2 },
    ]);
    const second = await repo.write(ANA, league.id, round, [
      { playerId: a, valueTenths: 90, goals: 1, assists: null },
      { playerId: b, valueTenths: null, goals: null, assists: null },
    ]);
    expect(second.ok && second.data.scores).toEqual([
      { playerId: a, valueTenths: 90, goals: 1, assists: null },
    ]);
  });

  it('accepts a null for a player that has no value yet', async () => {
    const league = await makeLeague(['Ana']);
    const a = league.players[0]!.id;
    const round = await makeRound(league.id, 'room1', 1, [a]);
    const result = await repo.write(ANA, league.id, round, [
      { playerId: a, valueTenths: null, goals: null, assists: null },
    ]);
    expect(result.ok && result.data.scores).toEqual([]);
    expect(result.ok && result.data.bestOfWeek).toBeNull();
  });

  it('accepts 0 and 100 and keeps the limits from the table', async () => {
    const league = await makeLeague(['Ana', 'Bia']);
    const [a, b] = league.players.map((p) => p.id) as [string, string];
    const round = await makeRound(league.id, 'room1', 1, [a, b]);
    const result = await repo.write(ANA, league.id, round, [
      { playerId: a, valueTenths: 0, goals: null, assists: null },
      { playerId: b, valueTenths: 100, goals: null, assists: null },
    ]);
    expect(result.ok && result.data.bestOfWeek).toEqual({ playerIds: [b], valueTenths: 100 });
    await expect(
      repo.write(ANA, league.id, round, [
        { playerId: a, valueTenths: 101, goals: null, assists: null },
      ])
    ).rejects.toThrow();
    expect(await stored()).toHaveLength(2);
  });

  it('writes nothing when one entry is a regular player outside the round', async () => {
    const league = await makeLeague(['Ana', 'Bia']);
    const [a, b] = league.players.map((p) => p.id) as [string, string];
    const round = await makeRound(league.id, 'room1', 1, [a]);
    expect(
      await repo.write(ANA, league.id, round, [
        { playerId: a, valueTenths: 70, goals: null, assists: null },
        { playerId: b, valueTenths: 80, goals: null, assists: null },
      ])
    ).toEqual({ ok: false, reason: 'player_not_eligible' });
    expect(await stored()).toEqual([]);
  });

  it('writes nothing, and deletes nothing, when a null entry is not eligible', async () => {
    const league = await makeLeague(['Ana', 'Bia']);
    const [a, b] = league.players.map((p) => p.id) as [string, string];
    const round = await makeRound(league.id, 'room1', 1, [a]);
    await repo.write(ANA, league.id, round, [
      { playerId: a, valueTenths: 70, goals: null, assists: null },
    ]);
    expect(
      await repo.write(ANA, league.id, round, [
        { playerId: a, valueTenths: null, goals: null, assists: null },
        { playerId: b, valueTenths: 80, goals: null, assists: null },
      ])
    ).toEqual({ ok: false, reason: 'player_not_eligible' });
    expect(await stored()).toHaveLength(1);
  });

  it('rejects a rotating player even when they played the round', async () => {
    const league = await makeLeague(['Ana', 'Bia']);
    const [a, b] = league.players.map((p) => p.id) as [string, string];
    await d1.db.prepare("UPDATE league_players SET kind = 'rotating' WHERE id = ?").bind(b).run();
    const round = await makeRound(league.id, 'room1', 1, [a, b]);
    expect(
      await repo.write(ANA, league.id, round, [
        { playerId: b, valueTenths: 80, goals: null, assists: null },
      ])
    ).toEqual({
      ok: false,
      reason: 'player_not_eligible',
    });
    expect(await stored()).toEqual([]);
  });

  it('rejects a player of another league', async () => {
    const league = await makeLeague(['Ana']);
    const other = await makeLeague(['Zed']);
    const round = await makeRound(league.id, 'room1', 1, [league.players[0]!.id]);
    expect(
      await repo.write(ANA, league.id, round, [
        { playerId: other.players[0]!.id, valueTenths: 80, goals: null, assists: null },
      ])
    ).toEqual({ ok: false, reason: 'player_not_eligible' });
  });

  it('refuses a round that is not the newest, writing and deleting nothing; the newest still saves', async () => {
    const league = await makeLeague(['Ana']);
    const a = league.players[0]!.id;
    const old = await makeRound(league.id, 'room1', 1, [a]);
    await repo.write(ANA, league.id, old, [
      { playerId: a, valueTenths: 70, goals: null, assists: null },
    ]);
    const newest = await makeRound(league.id, 'room2', 2, [a]);
    expect(
      await repo.write(ANA, league.id, old, [
        { playerId: a, valueTenths: 90, goals: null, assists: null },
      ])
    ).toEqual({
      ok: false,
      reason: 'round_locked',
    });
    expect(
      await repo.write(ANA, league.id, old, [
        { playerId: a, valueTenths: null, goals: null, assists: null },
      ])
    ).toEqual({
      ok: false,
      reason: 'round_locked',
    });
    expect((await stored()).map((r) => r.v)).toEqual([70]);
    const saved = await repo.write(ANA, league.id, newest, [
      { playerId: a, valueTenths: 80, goals: null, assists: null },
    ]);
    expect(saved.ok && saved.data.scores).toEqual([
      { playerId: a, valueTenths: 80, goals: null, assists: null },
    ]);
  });

  it('keeps answering not found for an older round of a league that is not the owner', async () => {
    const league = await makeLeague(['Ana']);
    const a = league.players[0]!.id;
    const old = await makeRound(league.id, 'room1', 1, [a]);
    await makeRound(league.id, 'room2', 2, [a]);
    expect(
      await repo.write(BIA, league.id, old, [
        { playerId: a, valueTenths: 90, goals: null, assists: null },
      ])
    ).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect(await stored()).toEqual([]);
  });

  it('is league_not_found for a league that is not the owner, writing nothing', async () => {
    const league = await makeLeague(['Ana']);
    const a = league.players[0]!.id;
    const round = await makeRound(league.id, 'room1', 1, [a]);
    expect(
      await repo.write(BIA, league.id, round, [
        { playerId: a, valueTenths: 80, goals: null, assists: null },
      ])
    ).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect(await repo.write(ANA, 'nope'.padEnd(21, 'x'), round, [])).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect(await stored()).toEqual([]);
  });

  it('is round_not_found for a round of another league or one that does not exist', async () => {
    const league = await makeLeague(['Ana']);
    const other = await makeLeague(['Zed']);
    const a = league.players[0]!.id;
    const otherRound = await makeRound(other.id, 'room2', 2, [other.players[0]!.id]);
    const scores = [{ playerId: a, valueTenths: 80, goals: null, assists: null }];
    expect(await repo.write(ANA, league.id, otherRound, scores)).toEqual({
      ok: false,
      reason: 'round_not_found',
    });
    expect(await repo.write(ANA, league.id, 'z'.repeat(21), scores)).toEqual({
      ok: false,
      reason: 'round_not_found',
    });
    expect(await stored()).toEqual([]);
  });

  it('goes with the round, the player or the league', async () => {
    const league = await makeLeague(['Ana', 'Bia']);
    const [a, b] = league.players.map((p) => p.id) as [string, string];
    const round = await makeRound(league.id, 'room1', 1, [a, b]);
    const grade = () =>
      repo.write(ANA, league.id, round, [
        { playerId: a, valueTenths: 70, goals: null, assists: null },
        { playerId: b, valueTenths: 60, goals: null, assists: null },
      ]);
    await grade();
    await d1.db.prepare('DELETE FROM league_players WHERE id = ?').bind(b).run();
    expect((await stored()).map((r) => r.p)).toEqual([a]);
    await d1.db.prepare('DELETE FROM league_rounds WHERE id = ?').bind(round).run();
    expect(await stored()).toEqual([]);
    const round2 = await makeRound(league.id, 'room2', 2, [a]);
    await repo.write(ANA, league.id, round2, [
      { playerId: a, valueTenths: 70, goals: null, assists: null },
    ]);
    await d1.db.prepare('DELETE FROM leagues WHERE id = ?').bind(league.id).run();
    expect(await stored()).toEqual([]);
  });
});

describe('history', () => {
  it('is null for a league that is not the owner or does not exist', async () => {
    const league = await makeLeague(['Ana']);
    expect(await repo.history(BIA, league.id)).toBeNull();
    expect(await repo.history(ANA, 'x'.repeat(21))).toBeNull();
  });

  it('is empty for a league without rounds', async () => {
    const league = await makeLeague(['Ana']);
    const history = await repo.history(ANA, league.id);
    expect(history).toEqual({
      rounds: [],
      averages: [],
      stats: [
        {
          playerId: league.players[0]!.id,
          goals: 0,
          assists: 0,
          goalRounds: 0,
          assistRounds: 0,
          played: 0,
        },
      ],
    });
  });

  it('lists rounds newest first with best of the week, ties and a round without grades', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    const [a, b, c] = league.players.map((p) => p.id) as [string, string, string];
    const r1 = await makeRound(league.id, 'room1', 1, [a, b, c]);
    await repo.write(ANA, league.id, r1, [
      { playerId: c, valueTenths: 90, goals: null, assists: null },
      { playerId: a, valueTenths: 90, goals: null, assists: null },
      { playerId: b, valueTenths: 40, goals: null, assists: null },
    ]);
    const r2 = await makeRound(league.id, 'room2', 2, [a, b, c]);
    await repo.write(ANA, league.id, r2, [
      { playerId: b, valueTenths: 55, goals: null, assists: null },
    ]);
    const r3 = await makeRound(league.id, 'room3', 3, [a, b, c]);
    const history = await repo.history(ANA, league.id);
    expect(history!.rounds.map((r) => r.id)).toEqual([r3, r2, r1]);
    expect(history!.rounds[0]).toMatchObject({ scores: [], bestOfWeek: null });
    expect(history!.rounds[1]).toMatchObject({
      scores: [{ playerId: b, valueTenths: 55, goals: null, assists: null }],
      bestOfWeek: { playerIds: [b], valueTenths: 55 },
    });
    expect(history!.rounds[2]).toMatchObject({
      scores: [
        { playerId: a, valueTenths: 90, goals: null, assists: null },
        { playerId: b, valueTenths: 40, goals: null, assists: null },
        { playerId: c, valueTenths: 90, goals: null, assists: null },
      ],
      bestOfWeek: { playerIds: [a, c], valueTenths: 90 },
    });
  });

  it('lists who played each round, regular and rotating, in roster order, and [] for an empty round', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    const [a, b, c] = league.players.map((p) => p.id) as [string, string, string];
    await d1.db.prepare("UPDATE league_players SET kind = 'rotating' WHERE id = ?").bind(c).run();
    const r1 = await makeRound(league.id, 'room1', 1, [c, a]);
    const r2 = await makeRound(league.id, 'room2', 2, [b]);
    const r3 = await makeRound(league.id, 'room3', 3, []);
    const history = await repo.history(ANA, league.id);
    const byId = Object.fromEntries(history!.rounds.map((r) => [r.id, r.playerIds]));
    expect(byId).toEqual({ [r1]: [a, c], [r2]: [b], [r3]: [] });
    expect(Object.keys(history!.rounds[0]!).sort()).toEqual([
      'bestOfWeek',
      'createdAt',
      'id',
      'number',
      'playerIds',
      'roomId',
      'scores',
    ]);
  });

  it('does not mix the participants of another league into the history', async () => {
    const league = await makeLeague(['Ana']);
    const other = await makeLeague(['Zed'], BIA);
    const r1 = await makeRound(league.id, 'room1', 1, [league.players[0]!.id]);
    await makeRound(other.id, 'room2', 2, [other.players[0]!.id]);
    const history = await repo.history(ANA, league.id);
    expect(history!.rounds.map((r) => [r.id, r.playerIds])).toEqual([
      [r1, [league.players[0]!.id]],
    ]);
  });

  it('averages only graded rounds, rounds half up, orders by average then name, and skips rotating players', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio', 'Dani', 'Eva']);
    const [a, b, c, d, e] = league.players.map((p) => p.id) as string[] as [
      string,
      string,
      string,
      string,
      string,
    ];
    // Ana 70, 71 -> 70.5 -> 71 (half up); Bia 70 once, round 2 and 3 have no row (not zero);
    // Caio 70 once ties with Bia, name decides; Dani 10, 11, 11 -> 10.67 -> 11; Eva rotating, no average.
    const all = [a, b, c, d, e];
    const r1 = await makeRound(league.id, 'room1', 1, all);
    await repo.write(ANA, league.id, r1, [
      { playerId: a, valueTenths: 70, goals: null, assists: null },
      { playerId: b, valueTenths: 70, goals: null, assists: null },
      { playerId: c, valueTenths: 70, goals: null, assists: null },
      { playerId: d, valueTenths: 10, goals: null, assists: null },
      { playerId: e, valueTenths: 99, goals: null, assists: null },
    ]);
    const r2 = await makeRound(league.id, 'room2', 2, all);
    await repo.write(ANA, league.id, r2, [
      { playerId: a, valueTenths: 71, goals: null, assists: null },
      { playerId: d, valueTenths: 11, goals: null, assists: null },
    ]);
    const r3 = await makeRound(league.id, 'room3', 3, all);
    await repo.write(ANA, league.id, r3, [
      { playerId: d, valueTenths: 11, goals: null, assists: null },
    ]);
    await d1.db.prepare("UPDATE league_players SET kind = 'rotating' WHERE id = ?").bind(e).run();
    const history = await repo.history(ANA, league.id);
    expect(history!.averages).toEqual([
      { playerId: a, averageTenths: 71, rounds: 2 },
      { playerId: b, averageTenths: 70, rounds: 1 },
      { playerId: c, averageTenths: 70, rounds: 1 },
      { playerId: d, averageTenths: 11, rounds: 3 },
    ]);
  });
});

describe('history stats', () => {
  it('sums goals and assists, counts only recorded rounds and counts every round played', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    const [a, b, c] = league.players.map((p) => p.id) as [string, string, string];
    // Round 1 is graded before goals existed (NULL); Bia misses round 2; Caio is never graded.
    const r1 = await makeRound(league.id, 'room1', 1, [a, b, c]);
    await repo.write(ANA, league.id, r1, [
      { playerId: a, valueTenths: 70, goals: null, assists: null },
      { playerId: b, valueTenths: 60, goals: null, assists: null },
    ]);
    const r2 = await makeRound(league.id, 'room2', 2, [a, c]);
    await repo.write(ANA, league.id, r2, [{ playerId: a, valueTenths: 80, goals: 2, assists: 0 }]);
    const r3 = await makeRound(league.id, 'room3', 3, [a, b, c]);
    await repo.write(ANA, league.id, r3, [
      { playerId: a, valueTenths: 90, goals: 3, assists: null },
      { playerId: b, valueTenths: 75, goals: 0, assists: 2 },
    ]);
    const history = await repo.history(ANA, league.id);
    expect(history!.stats).toEqual([
      { playerId: a, goals: 5, assists: 0, goalRounds: 2, assistRounds: 1, played: 3 },
      { playerId: b, goals: 0, assists: 2, goalRounds: 1, assistRounds: 1, played: 2 },
      { playerId: c, goals: 0, assists: 0, goalRounds: 0, assistRounds: 0, played: 3 },
    ]);
  });

  it('lists regular players only, in roster order, and keeps leagues apart', async () => {
    const league = await makeLeague(['Ana', 'Bia']);
    const other = await makeLeague(['Zed']);
    const [a, b] = league.players.map((p) => p.id) as [string, string];
    const round = await makeRound(league.id, 'room1', 1, [a, b]);
    await repo.write(ANA, league.id, round, [
      { playerId: a, valueTenths: 70, goals: 4, assists: 1 },
    ]);
    const otherRound = await makeRound(other.id, 'room2', 2, [other.players[0]!.id]);
    await repo.write(ANA, other.id, otherRound, [
      { playerId: other.players[0]!.id, valueTenths: 50, goals: 9, assists: 9 },
    ]);
    await d1.db.prepare("UPDATE league_players SET kind = 'rotating' WHERE id = ?").bind(b).run();
    const history = await repo.history(ANA, league.id);
    expect(history!.stats.map((s) => [s.playerId, s.goals, s.played])).toEqual([[a, 4, 1]]);
  });
});

describe('bestOfWeek', () => {
  it('is null without scores and lists every player at the top value', () => {
    expect(bestOfWeek([])).toBeNull();
    expect(
      bestOfWeek([
        { playerId: 'a', valueTenths: 5, goals: null, assists: null },
        { playerId: 'b', valueTenths: 8, goals: null, assists: null },
        { playerId: 'c', valueTenths: 8, goals: null, assists: null },
      ])
    ).toEqual({ playerIds: ['b', 'c'], valueTenths: 8 });
  });
});
