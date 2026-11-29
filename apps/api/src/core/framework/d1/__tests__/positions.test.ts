import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestD1, resetD1, type TestD1 } from '../../../../__tests__/helpers/d1.js';
import { PositionedPlayers, type PositionedScope } from '../positions.js';

const scopes: Record<string, { scope: PositionedScope; seedOwner: string[] }> = {
  room_players: {
    scope: {
      table: 'room_players',
      owner: 'room_id',
      guard: {
        sql: 'EXISTS (SELECT 1 FROM rooms WHERE id = ?) AND NOT EXISTS (SELECT 1 FROM games WHERE room_id = ?)',
        binds: (id) => [id, id],
      },
    },
    seedOwner: ["INSERT INTO rooms (id) VALUES ('owner')"],
  },
  game_players: {
    scope: { table: 'game_players', owner: 'game_id', guard: { sql: '1 = 1', binds: () => [] } },
    seedOwner: ["INSERT INTO games (id) VALUES ('owner')"],
  },
};

const pid = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

describe.each(Object.keys(scopes))('PositionedPlayers on %s', (table) => {
  const { scope, seedOwner } = scopes[table]!;
  let d1: TestD1;
  let positions: PositionedPlayers;

  beforeAll(async () => {
    d1 = await createTestD1();
    positions = new PositionedPlayers(d1.db, scope);
  });
  afterAll(async () => {
    await d1.dispose();
  });

  beforeEach(async () => {
    await resetD1(d1.db);
    for (const sql of seedOwner) await d1.db.prepare(sql).run();
    // Five players p1..p5 at positions 0..4.
    await d1.db.batch(
      [1, 2, 3, 4, 5].map((n) =>
        d1.db
          .prepare(
            `INSERT INTO ${table} (id, ${scope.owner}, name, position) VALUES (?, 'owner', ?, ?)`
          )
          .bind(pid(n), `p${n}`, n - 1)
      )
    );
  });

  const order = async (): Promise<string[]> =>
    (
      await d1.db
        .prepare(
          `SELECT name, position FROM ${table} WHERE ${scope.owner} = 'owner' ORDER BY position`
        )
        .all<{ name: string; position: number }>()
    ).results.map((row, i) => {
      expect(row.position).toBe(i);
      return row.name;
    });

  describe('removeStatements', () => {
    it.each([
      ['the first', 1, ['p2', 'p3', 'p4', 'p5']],
      ['a middle', 3, ['p1', 'p2', 'p4', 'p5']],
      ['the last', 5, ['p1', 'p2', 'p3', 'p4']],
    ])('removes %s player and keeps positions 0..n-1', async (_label, n, expected) => {
      const results = await d1.db.batch(positions.removeStatements('owner', pid(n)));
      expect(results[1]!.results).toEqual([{ position: n - 1 }]);
      expect(await order()).toEqual(expected);
    });

    it('changes nothing when the player is not in the owner', async () => {
      const results = await d1.db.batch(positions.removeStatements('owner', pid(99)));
      expect(results[1]!.results).toEqual([]);
      expect(await order()).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    });
  });

  describe('moveStatements', () => {
    it.each([
      [0, 4, ['p2', 'p3', 'p4', 'p5', 'p1']],
      [4, 0, ['p5', 'p1', 'p2', 'p3', 'p4']],
      [1, 3, ['p1', 'p3', 'p4', 'p2', 'p5']],
      [3, 1, ['p1', 'p4', 'p2', 'p3', 'p5']],
      [2, 3, ['p1', 'p2', 'p4', 'p3', 'p5']],
    ])('moves %i to %i', async (from, to, expected) => {
      const results = await d1.db.batch(positions.moveStatements('owner', from, to));
      expect(results[0]!.meta.changes).toBe(Math.abs(from - to) + 1);
      expect(await order()).toEqual(expected);
    });

    it('parks nothing when an index is past the last player', async () => {
      const results = await d1.db.batch(positions.moveStatements('owner', 1, 5));
      expect(results[0]!.meta.changes).toBe(0);
      expect(await order()).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    });
  });

  it('counts the players of the owner', async () => {
    expect(await positions.countStatement('owner').first()).toEqual({ n: 5 });
    expect(await positions.countStatement('nobody').first()).toEqual({ n: 0 });
  });
});
