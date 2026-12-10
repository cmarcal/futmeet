import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { LeagueRepository } from '../index.js';
import { LeagueScoreRepository } from '../scores.js';
import { LeagueShareRepository } from '../share.js';

let d1: TestD1;
let leagues: LeagueRepository;
let scores: LeagueScoreRepository;
let share: LeagueShareRepository;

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
  scores = new LeagueScoreRepository(d1.db, () => NOW);
  share = new LeagueShareRepository(d1.db);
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

const makeLeague = async (names: string[], owner = ANA, name = 'Racha') => {
  const result = await leagues.create(owner, name, names, NO_DETAILS);
  if (!result.ok) throw new Error('setup');
  return result.data;
};

const makeRound = async (
  leagueId: string,
  number: number,
  playerIds: string[]
): Promise<string> => {
  const id = `r${number}${leagueId.slice(0, 10)}`.padEnd(21, 'x');
  const roomId = `room${number}${leagueId.slice(0, 5)}`;
  await d1.db.prepare("INSERT INTO rooms (id, visibility) VALUES (?, 'public')").bind(roomId).run();
  await d1.db
    .prepare(
      'INSERT INTO league_rounds (id, league_id, room_id, round_number, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    .bind(id, leagueId, roomId, number, `2026-12-0${number}T10:00:00.000Z`)
    .run();
  await d1.db.batch(
    playerIds.map((p) =>
      d1.db
        .prepare('INSERT INTO league_round_players (round_id, league_player_id) VALUES (?, ?)')
        .bind(id, p)
    )
  );
  return id;
};

describe('owner link state', () => {
  it('is off until the owner turns it on', async () => {
    const league = await makeLeague(['Ana']);
    expect(await share.get(ANA, league.id)).toEqual({ ok: true, data: { token: null } });
  });

  it('turns on with the given token and keeps it on a repeat call', async () => {
    const league = await makeLeague(['Ana']);
    expect(await share.enable(ANA, league.id, 'first')).toEqual({
      ok: true,
      data: { token: 'first' },
    });
    expect(await share.enable(ANA, league.id, 'second')).toEqual({
      ok: true,
      data: { token: 'first' },
    });
    expect(await share.get(ANA, league.id)).toEqual({ ok: true, data: { token: 'first' } });
  });

  it('turns off, and turning on again gives a different token', async () => {
    const league = await makeLeague(['Ana']);
    await share.enable(ANA, league.id, 'first');
    expect(await share.disable(ANA, league.id)).toEqual({ ok: true, data: { token: null } });
    expect(await share.get(ANA, league.id)).toEqual({ ok: true, data: { token: null } });
    expect(await share.enable(ANA, league.id, 'third')).toEqual({
      ok: true,
      data: { token: 'third' },
    });
  });

  it('is league_not_found for another owner or an unknown league, and changes nothing', async () => {
    const league = await makeLeague(['Ana']);
    const unknown = 'x'.repeat(21);
    for (const owner of [BIA]) {
      expect(await share.get(owner, league.id)).toEqual({ ok: false, reason: 'league_not_found' });
      expect(await share.enable(owner, league.id, 'stolen')).toEqual({
        ok: false,
        reason: 'league_not_found',
      });
      expect(await share.disable(owner, league.id)).toEqual({
        ok: false,
        reason: 'league_not_found',
      });
    }
    expect(await share.enable(ANA, unknown, 'x')).toEqual({
      ok: false,
      reason: 'league_not_found',
    });
    expect(await share.get(ANA, league.id)).toEqual({ ok: true, data: { token: null } });
    await share.enable(ANA, league.id, 'mine');
    await share.disable(BIA, league.id);
    expect(await share.get(ANA, league.id)).toEqual({ ok: true, data: { token: 'mine' } });
  });
});

describe('readShared', () => {
  it('is null for an unknown, empty or revoked token', async () => {
    const league = await makeLeague(['Ana']);
    expect(await share.readShared('nope')).toBeNull();
    expect(await share.readShared('')).toBeNull();
    await share.enable(ANA, league.id, 'tok');
    expect(await share.readShared('tok')).not.toBeNull();
    await share.disable(ANA, league.id);
    expect(await share.readShared('tok')).toBeNull();
  });

  it('answers a league with no rounds yet', async () => {
    const league = await makeLeague(['Ana']);
    await share.enable(ANA, league.id, 'tok');
    expect(await share.readShared('tok')).toEqual({
      league: { name: 'Racha' },
      roundsHeld: 0,
      averages: [],
      stats: [{ name: 'Ana', goals: 0, assists: 0, goalRounds: 0, assistRounds: 0, played: 0 }],
      bestOfWeek: null,
    });
  });

  it('answers averages, stats and the best of the newest graded round, by name only', async () => {
    const league = await makeLeague(['Ana', 'Bia', 'Caio']);
    const [a, b, c] = league.players.map((p) => p.id) as [string, string, string];
    const r1 = await makeRound(league.id, 1, [a, b, c]);
    await scores.write(ANA, league.id, r1, [
      { playerId: a, valueTenths: 90, goals: null, assists: null },
      { playerId: b, valueTenths: 60, goals: null, assists: null },
    ]);
    const r2 = await makeRound(league.id, 2, [a, b, c]);
    await scores.write(ANA, league.id, r2, [
      { playerId: a, valueTenths: 70, goals: 2, assists: 0 },
      { playerId: b, valueTenths: 80, goals: 1, assists: 3 },
      { playerId: c, valueTenths: 80, goals: 0, assists: 0 },
    ]);
    // Round 3 has no grades yet, so the best of the week is still round 2.
    await makeRound(league.id, 3, [a]);
    await share.enable(ANA, league.id, 'tok');

    const result = await share.readShared('tok');
    expect(result).toEqual({
      league: { name: 'Racha' },
      roundsHeld: 3,
      averages: [
        { name: 'Ana', averageTenths: 80, rounds: 2 },
        { name: 'Bia', averageTenths: 70, rounds: 2 },
        { name: 'Caio', averageTenths: 80, rounds: 1 },
      ].sort((x, y) => y.averageTenths - x.averageTenths || x.name.localeCompare(y.name)),
      stats: [
        { name: 'Ana', goals: 2, assists: 0, goalRounds: 1, assistRounds: 1, played: 3 },
        { name: 'Bia', goals: 1, assists: 3, goalRounds: 1, assistRounds: 1, played: 2 },
        { name: 'Caio', goals: 0, assists: 0, goalRounds: 1, assistRounds: 1, played: 2 },
      ],
      bestOfWeek: { roundNumber: 2, names: ['Bia', 'Caio'], valueTenths: 80 },
    });
    // Nothing that identifies a row, a room or the owner is in the answer.
    const text = JSON.stringify(result);
    expect(text).not.toContain(ANA);
    expect(text).not.toMatch(/room|owner|[0-9a-f]{8}-[0-9a-f]{4}/);
  });

  it('never names a rotating player as best of the week, even with the top grade', async () => {
    const mine = await makeLeague(['Ana', 'Bia']);
    const [a, b] = mine.players.map((p) => p.id) as [string, string];
    const round = await makeRound(mine.id, 1, [a, b]);
    await scores.write(ANA, mine.id, round, [
      { playerId: a, valueTenths: 60, goals: null, assists: null },
      { playerId: b, valueTenths: 90, goals: null, assists: null },
    ]);
    await d1.db.prepare("UPDATE league_players SET kind = 'rotating' WHERE id = ?").bind(b).run();
    await share.enable(ANA, mine.id, 'mine');
    const result = await share.readShared('mine');
    expect(result!.bestOfWeek).toEqual({ roundNumber: 1, names: ['Ana'], valueTenths: 60 });
  });

  it('never mixes another league in, and skips rotating players', async () => {
    const mine = await makeLeague(['Ana', 'Bia']);
    const other = await makeLeague(['Zed'], BIA, 'Outra');
    const [a, b] = mine.players.map((p) => p.id) as [string, string];
    const rMine = await makeRound(mine.id, 1, [a, b]);
    await scores.write(ANA, mine.id, rMine, [
      { playerId: a, valueTenths: 70, goals: 4, assists: 1 },
      { playerId: b, valueTenths: 60, goals: null, assists: null },
    ]);
    const rOther = await makeRound(other.id, 1, [other.players[0]!.id]);
    await scores.write(BIA, other.id, rOther, [
      { playerId: other.players[0]!.id, valueTenths: 100, goals: 9, assists: 9 },
    ]);
    await d1.db.prepare("UPDATE league_players SET kind = 'rotating' WHERE id = ?").bind(b).run();
    await share.enable(ANA, mine.id, 'mine');
    await share.enable(BIA, other.id, 'theirs');

    const result = await share.readShared('mine');
    expect(result!.league.name).toBe('Racha');
    expect(result!.roundsHeld).toBe(1);
    expect(result!.averages.map((x) => x.name)).toEqual(['Ana']);
    expect(result!.stats.map((x) => x.name)).toEqual(['Ana']);
    expect(result!.bestOfWeek).toEqual({ roundNumber: 1, names: ['Ana'], valueTenths: 70 });
    expect((await share.readShared('theirs'))!.league.name).toBe('Outra');
  });
});
