import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stmt } from '../index.js';
import {
  GAME_PLAYERS,
  ROOM_PLAYERS,
  removeStatements,
  reorderStatements,
  type PositionTable,
} from '../positions.js';
import { createTestDatabase, rows, type TestDatabase } from './testDatabase.js';

let database: TestDatabase;

beforeEach(() => {
  database = createTestDatabase();
});

afterEach(() => database.d1.close());

const uuid = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

/** Inserts players with positions 0..n-1, in the given insertion order (so rowid order can differ). */
const seedGame = async (insertionOrder: number[]): Promise<void> => {
  await database.db.run(stmt('INSERT INTO games (id) VALUES (?1)', 'game'));
  for (const position of insertionOrder) {
    await database.db.run(
      stmt(
        'INSERT INTO game_players (id, game_id, name, position) VALUES (?1, ?2, ?3, ?4)',
        uuid(position),
        'game',
        `P${position}`,
        position
      )
    );
  }
};

const layout = async (): Promise<[string, number][]> =>
  (
    await rows<{ name: string; position: number }>(
      database,
      'SELECT name, position FROM game_players ORDER BY position'
    )
  ).map((row) => [row.name, row.position]);

const orders = [
  ['ascending', [0, 1, 2, 3, 4, 5]],
  ['descending', [5, 4, 3, 2, 1, 0]],
  ['shuffled', [3, 5, 0, 1, 4, 2]],
] as const;

describe('table descriptors', () => {
  it('name the room and game tables with their parent column and guard', () => {
    expect(ROOM_PLAYERS).toMatchObject({ table: 'room_players', parent: 'room_id' });
    expect(ROOM_PLAYERS.guard).toContain('games');
    expect(GAME_PLAYERS).toEqual({ table: 'game_players', parent: 'game_id', guard: '1' });
  });
});

describe('removeStatements', () => {
  it.each(orders)('closes the gap whatever the insertion order (%s)', async (_label, order) => {
    await seedGame([...order]);
    const [park, remove, settle] = removeStatements(GAME_PLAYERS, 'game', uuid(2));
    const results = await database.db.batch([park, remove, settle]);

    expect(results[1]!.results).toEqual([{ position: 2 }]);
    expect(await layout()).toEqual([
      ['P0', 0],
      ['P1', 1],
      ['P3', 2],
      ['P4', 3],
      ['P5', 4],
    ]);
  });

  it('touches nothing for an unknown player', async () => {
    await seedGame([0, 1, 2]);
    const results = await database.db.batch([...removeStatements(GAME_PLAYERS, 'game', 'nobody')]);
    expect(results[1]!.results).toEqual([]);
    expect(await layout()).toEqual([
      ['P0', 0],
      ['P1', 1],
      ['P2', 2],
    ]);
  });

  it('writes rows only for the players behind the removed one', async () => {
    await seedGame([0, 1, 2, 3, 4, 5]);
    const [park, remove, settle] = removeStatements(GAME_PLAYERS, 'game', uuid(4));
    const results = await database.db.batch([park, remove, settle]);
    expect(results.map((r) => r.meta.changes)).toEqual([1, 1, 1]);
  });

  it('is skipped entirely by a false guard', async () => {
    await seedGame([0, 1, 2]);
    const blocked: PositionTable = { ...GAME_PLAYERS, guard: '0' };
    const results = await database.db.batch([...removeStatements(blocked, 'game', uuid(0))]);
    expect(results.map((r) => r.meta.changes)).toEqual([0, 0, 0]);
    expect(await layout()).toHaveLength(3);
  });
});

describe('reorderStatements', () => {
  it.each(orders)('moves forward and back like Array#splice (%s)', async (_label, order) => {
    for (const [from, to] of [
      [1, 4],
      [4, 1],
      [0, 5],
      [5, 0],
      [2, 2],
    ] as const) {
      database.d1.close();
      database = createTestDatabase();
      await seedGame([...order]);
      const expected = ['P0', 'P1', 'P2', 'P3', 'P4', 'P5'];
      expected.splice(to, 0, expected.splice(from, 1)[0]!);

      await database.db.batch([...reorderStatements(GAME_PLAYERS, 'game', from, to)]);

      expect((await layout()).map(([name]) => name)).toEqual(expected);
      expect((await layout()).map(([, position]) => position)).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  it('changes nothing when an index is outside the list or negative', async () => {
    await seedGame([0, 1, 2]);
    for (const [from, to] of [
      [0, 3],
      [3, 0],
      [-1, 1],
      [1, -1],
    ] as const) {
      const results = await database.db.batch([
        ...reorderStatements(GAME_PLAYERS, 'game', from, to),
      ]);
      expect(results.map((r) => r.meta.changes)).toEqual([0, 0]);
    }
    expect(await layout()).toEqual([
      ['P0', 0],
      ['P1', 1],
      ['P2', 2],
    ]);
  });

  it('writes two rows per position in the moved range', async () => {
    await seedGame([0, 1, 2, 3, 4, 5]);
    const results = await database.db.batch([...reorderStatements(GAME_PLAYERS, 'game', 1, 3)]);
    expect(results.map((r) => r.meta.changes)).toEqual([3, 3]);
  });
});
