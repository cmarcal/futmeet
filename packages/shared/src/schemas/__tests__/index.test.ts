import { describe, it, expect } from 'vitest';
import {
  addPlayerBodySchema,
  gameParamsSchema,
  gamePlayerParamsSchema,
  idSchema,
  playerIdSchema,
  reorderBodySchema,
  roomParamsSchema,
  roomPlayerParamsSchema,
  teamCountBodySchema,
} from '../index.js';
import { generateGameId } from '../../utils/gameId.js';
import { generatePlayerId } from '../../utils/playerId.js';

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, value: unknown) =>
  schema.safeParse(value).success;

describe('ids', () => {
  it('accepts ids from the generators', () => {
    expect(ok(idSchema, generateGameId())).toBe(true);
    expect(ok(playerIdSchema, generatePlayerId())).toBe(true);
  });

  it('bounds the nanoid to exactly 21 alphanumeric characters', () => {
    expect(ok(idSchema, 'a'.repeat(21))).toBe(true);
    expect(ok(idSchema, 'a'.repeat(20))).toBe(false);
    expect(ok(idSchema, 'a'.repeat(22))).toBe(false);
    expect(ok(idSchema, `${'a'.repeat(20)}-`)).toBe(false);
    expect(ok(idSchema, `${'a'.repeat(20)}_`)).toBe(false);
    expect(ok(idSchema, '')).toBe(false);
  });

  it('rejects non-UUID player ids', () => {
    expect(ok(playerIdSchema, '550e8400-e29b-41d4-a716-446655440000')).toBe(true);
    expect(ok(playerIdSchema, 'not-a-uuid')).toBe(false);
    expect(ok(playerIdSchema, '')).toBe(false);
    expect(ok(playerIdSchema, '550e8400e29b41d4a716446655440000')).toBe(false);
  });
});

describe('params', () => {
  const id = 'a'.repeat(21);
  const uuid = '550e8400-e29b-41d4-a716-446655440000';

  it('validates room and game params', () => {
    expect(ok(roomParamsSchema, { roomId: id })).toBe(true);
    expect(ok(roomParamsSchema, { roomId: 'x' })).toBe(false);
    expect(ok(gameParamsSchema, { gameId: id })).toBe(true);
    expect(ok(gameParamsSchema, {})).toBe(false);
  });

  it('validates player params', () => {
    expect(ok(roomPlayerParamsSchema, { roomId: id, playerId: uuid })).toBe(true);
    expect(ok(roomPlayerParamsSchema, { roomId: id, playerId: 'nope' })).toBe(false);
    expect(ok(gamePlayerParamsSchema, { gameId: id, playerId: uuid })).toBe(true);
    expect(ok(gamePlayerParamsSchema, { gameId: 'x', playerId: uuid })).toBe(false);
  });
});

describe('addPlayerBodySchema', () => {
  it('bounds name to 1..50 characters', () => {
    expect(ok(addPlayerBodySchema, { name: '' })).toBe(false);
    expect(ok(addPlayerBodySchema, { name: 'a' })).toBe(true);
    expect(ok(addPlayerBodySchema, { name: 'a'.repeat(50) })).toBe(true);
    expect(ok(addPlayerBodySchema, { name: 'a'.repeat(51) })).toBe(false);
  });

  it('bounds notes to 500 characters and keeps them optional', () => {
    expect(ok(addPlayerBodySchema, { name: 'a' })).toBe(true);
    expect(ok(addPlayerBodySchema, { name: 'a', notes: '' })).toBe(true);
    expect(ok(addPlayerBodySchema, { name: 'a', notes: 'n'.repeat(500) })).toBe(true);
    expect(ok(addPlayerBodySchema, { name: 'a', notes: 'n'.repeat(501) })).toBe(false);
  });

  it('rejects a missing or non-string name', () => {
    expect(ok(addPlayerBodySchema, {})).toBe(false);
    expect(ok(addPlayerBodySchema, { name: 5 })).toBe(false);
  });
});

describe('reorderBodySchema', () => {
  it('requires non-negative integer indices', () => {
    expect(ok(reorderBodySchema, { fromIndex: 0, toIndex: 0 })).toBe(true);
    expect(ok(reorderBodySchema, { fromIndex: -1, toIndex: 0 })).toBe(false);
    expect(ok(reorderBodySchema, { fromIndex: 0, toIndex: 1.5 })).toBe(false);
    expect(ok(reorderBodySchema, { fromIndex: 1 })).toBe(false);
  });
});

describe('teamCountBodySchema', () => {
  it('bounds team count to 2..10', () => {
    expect(ok(teamCountBodySchema, { teamCount: 1 })).toBe(false);
    expect(ok(teamCountBodySchema, { teamCount: 2 })).toBe(true);
    expect(ok(teamCountBodySchema, { teamCount: 10 })).toBe(true);
    expect(ok(teamCountBodySchema, { teamCount: 11 })).toBe(false);
    expect(ok(teamCountBodySchema, { teamCount: 2.5 })).toBe(false);
    expect(ok(teamCountBodySchema, { teamCount: '3' })).toBe(false);
  });
});
