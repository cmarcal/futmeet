import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { NO_LEAGUE_DETAILS as NO_DETAILS } from '@modules/league/entity/index.js';
import { LeagueQuery, rowToDetail, rowToPlayer, rowToSummary } from '../index.js';

let d1: TestD1;
let q: LeagueQuery;

const UUID = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;
const LEAGUE = 'L'.repeat(21);
const OTHER = 'M'.repeat(21);
const NOW = '2026-12-07T12:00:00.000Z';

beforeAll(async () => {
  d1 = await createTestD1();
  q = new LeagueQuery(d1.db);
});
afterAll(async () => {
  await d1.dispose();
});
beforeEach(async () => {
  await d1.db.prepare('DELETE FROM users').run();
  await d1.db.batch([
    d1.db.prepare("INSERT INTO users (id, provider, subject) VALUES (?, 'idp', 'a')").bind(UUID(1)),
    d1.db.prepare("INSERT INTO users (id, provider, subject) VALUES (?, 'idp', 'b')").bind(UUID(2)),
  ]);
});

describe('LeagueQuery', () => {
  it('insertLeague and insertPlayer store a regular player at its position', async () => {
    await q.insertLeague(LEAGUE, UUID(1), 'Racha', NO_DETAILS, NOW).run();
    await q.insertPlayer(UUID(10), LEAGUE, 'Ana', 0, NOW).run();
    const rows = await d1.db.prepare('SELECT name, kind, position FROM league_players').all();
    expect(rows.results).toEqual([{ name: 'Ana', kind: 'regular', position: 0 }]);
  });

  it('insertLeague stores the optional details and selectOwnedLeague returns them', async () => {
    const details = {
      placeName: 'Quadra',
      mapUrl: 'https://maps.example.com/q',
      playTime: '19:30',
      costPerPlayerCents: 2500,
      maxPlayers: 14,
    };
    await q.insertLeague(LEAGUE, UUID(1), 'Racha', details, NOW).run();
    expect(await q.selectOwnedLeague(LEAGUE, UUID(1)).first()).toMatchObject({
      place_name: 'Quadra',
      map_url: 'https://maps.example.com/q',
      play_time: '19:30',
      cost_per_player_cents: 2500,
      max_players: 14,
    });
  });

  it('selectOwnedLeague returns nothing for another owner', async () => {
    await q.insertLeague(LEAGUE, UUID(1), 'Racha', NO_DETAILS, NOW).run();
    expect(await q.selectOwnedLeague(LEAGUE, UUID(1)).first()).toMatchObject({ name: 'Racha' });
    expect(await q.selectOwnedLeague(LEAGUE, UUID(2)).first()).toBeNull();
  });

  it('selectOwnedPlayers is ordered by position and empty for another owner', async () => {
    await q.insertLeague(LEAGUE, UUID(1), 'Racha', NO_DETAILS, NOW).run();
    await q.insertPlayer(UUID(10), LEAGUE, 'Bia', 1, NOW).run();
    await q.insertPlayer(UUID(11), LEAGUE, 'Ana', 0, NOW).run();
    const mine = await q.selectOwnedPlayers(LEAGUE, UUID(1)).all<{ name: string }>();
    expect(mine.results.map((row) => row.name)).toEqual(['Ana', 'Bia']);
    expect((await q.selectOwnedPlayers(LEAGUE, UUID(2)).all()).results).toEqual([]);
  });

  it('selectSummariesByOwner counts players, lists newest first and skips other owners', async () => {
    await q.insertLeague(LEAGUE, UUID(1), 'Antiga', NO_DETAILS, '2026-12-01T00:00:00.000Z').run();
    await q.insertLeague(OTHER, UUID(1), 'Nova', NO_DETAILS, '2026-12-05T00:00:00.000Z').run();
    await q.insertLeague('N'.repeat(21), UUID(2), 'De outro', NO_DETAILS, NOW).run();
    await q.insertPlayer(UUID(10), LEAGUE, 'Ana', 0, NOW).run();
    await q.insertPlayer(UUID(11), LEAGUE, 'Bia', 1, NOW).run();
    const rows = await q.selectSummariesByOwner(UUID(1)).all();
    expect(rows.results).toEqual([
      {
        id: OTHER,
        name: 'Nova',
        place_name: null,
        created_at: '2026-12-05T00:00:00.000Z',
        player_count: 0,
      },
      {
        id: LEAGUE,
        name: 'Antiga',
        place_name: null,
        created_at: '2026-12-01T00:00:00.000Z',
        player_count: 2,
      },
    ]);
  });
});

describe('row mappers', () => {
  const player = {
    id: 'p',
    league_id: 'l',
    name: 'Ana',
    kind: 'rotating',
    position: 3,
    created_at: NOW,
  } as const;

  it('maps a player row without the league id and timestamp', () => {
    expect(rowToPlayer(player)).toEqual({ id: 'p', name: 'Ana', kind: 'rotating', position: 3 });
  });

  it('maps a league row and its players', () => {
    expect(
      rowToDetail(
        {
          id: 'l',
          owner_user_id: 'u',
          name: 'Racha',
          place_name: 'Quadra',
          map_url: null,
          play_time: '19:30',
          cost_per_player_cents: 2000,
          max_players: 14,
          created_at: NOW,
        },
        [player]
      )
    ).toEqual({
      id: 'l',
      name: 'Racha',
      createdAt: NOW,
      details: {
        placeName: 'Quadra',
        mapUrl: null,
        playTime: '19:30',
        costPerPlayerCents: 2000,
        maxPlayers: 14,
      },
      players: [{ id: 'p', name: 'Ana', kind: 'rotating', position: 3 }],
    });
  });

  it('maps a summary row', () => {
    expect(
      rowToSummary({
        id: 'l',
        name: 'Racha',
        place_name: 'Quadra',
        created_at: NOW,
        player_count: 4,
      })
    ).toEqual({
      id: 'l',
      name: 'Racha',
      placeName: 'Quadra',
      createdAt: NOW,
      playerCount: 4,
    });
  });
});
