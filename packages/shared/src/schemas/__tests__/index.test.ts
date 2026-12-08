import { describe, it, expect } from 'vitest';
import {
  addPlayerBodySchema,
  costPerPlayerCentsSchema,
  mapUrlSchema,
  maxPlayersSchema,
  placeNameSchema,
  timeSchema,
  gameParamsSchema,
  gamePlayerParamsSchema,
  idSchema,
  playerIdSchema,
  reorderBodySchema,
  roomDetailsBodySchema,
  roomParamsSchema,
  roomPlayerParamsSchema,
  setRoleBodySchema,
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

describe('roomDetailsBodySchema', () => {
  const valid = {
    date: '2026-12-05',
    time: '19:30',
    placeName: 'Quadra do Parque',
    mapUrl: 'https://maps.example.com/q?x=1',
    costPerPlayerCents: 12000,
    maxPlayers: 12,
  };
  const empty = {
    date: null,
    time: null,
    placeName: null,
    mapUrl: null,
    costPerPlayerCents: null,
    maxPlayers: null,
  };
  const withField = (field: string, value: unknown) => ({ ...valid, [field]: value });

  it('accepts a full set and a set where every field is null', () => {
    expect(ok(roomDetailsBodySchema, valid)).toBe(true);
    expect(ok(roomDetailsBodySchema, empty)).toBe(true);
  });

  it('accepts a partial set', () => {
    expect(ok(roomDetailsBodySchema, { ...empty, placeName: 'Quadra' })).toBe(true);
  });

  it('requires every key, since the body replaces the whole set', () => {
    expect(ok(roomDetailsBodySchema, { placeName: 'Quadra' })).toBe(false);
  });

  it('rejects dates that are not real calendar days', () => {
    expect(ok(roomDetailsBodySchema, withField('date', '2026-02-30'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('date', '2026-13-01'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('date', '05/12/2026'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('date', '2026-2-3'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('date', ''))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('date', '2028-02-29'))).toBe(true);
  });

  it('rejects bad times', () => {
    expect(ok(roomDetailsBodySchema, withField('time', '24:00'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('time', '19:60'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('time', '9:30'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('time', '19:30:00'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('time', ''))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('time', '00:00'))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('time', '23:59'))).toBe(true);
  });

  it('bounds the place name to 100 characters and rejects an empty one', () => {
    expect(ok(roomDetailsBodySchema, withField('placeName', 'a'.repeat(100)))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('placeName', 'a'.repeat(101)))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('placeName', ''))).toBe(false);
  });

  it('accepts https links and free-text addresses of at most 500 characters', () => {
    expect(ok(roomDetailsBodySchema, withField('mapUrl', 'https://maps.example.com/q'))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', 'Rua das Flores, 123'))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', 'Rua A, 12: fundos'))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', 'not a url'))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', ''))).toBe(false);
    const longText = 'a'.repeat(500);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', longText))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', longText + 'a'))).toBe(false);
  });

  it('rejects anything that looks like a link but is not https', () => {
    expect(ok(roomDetailsBodySchema, withField('mapUrl', 'http://maps.example.com'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', 'javascript:alert(1)'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', 'data:text/html,x'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', 'ftp://example.com'))).toBe(false);
  });

  it('keeps an https link at the 500 character limit', () => {
    const long = 'https://example.com/' + 'a'.repeat(480);
    expect(long).toHaveLength(500);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', long))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('mapUrl', long + 'a'))).toBe(false);
  });

  it('accepts a zero price per player and a whole number of cents', () => {
    expect(ok(roomDetailsBodySchema, withField('costPerPlayerCents', 0))).toBe(true);
    expect(ok(roomDetailsBodySchema, withField('costPerPlayerCents', 1250))).toBe(true);
  });

  it('rejects a negative, fractional or non-number price per player', () => {
    expect(ok(roomDetailsBodySchema, withField('costPerPlayerCents', -1))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('costPerPlayerCents', 10.5))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('costPerPlayerCents', '12'))).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('costPerPlayerCents', { amountCents: 100 }))).toBe(
      false
    );
  });

  it('accepts null and whole numbers from 2 to 100 for maxPlayers', () => {
    for (const value of [null, 2, 12, 100]) {
      expect(ok(roomDetailsBodySchema, withField('maxPlayers', value))).toBe(true);
    }
  });

  it('rejects maxPlayers below 2, above 100, fractional or not a number', () => {
    for (const value of [1, 0, -3, 101, 2.5, '12']) {
      expect(ok(roomDetailsBodySchema, withField('maxPlayers', value))).toBe(false);
    }
  });

  it('requires the maxPlayers key', () => {
    const { maxPlayers: _omit, ...withoutMax } = valid;
    expect(ok(roomDetailsBodySchema, withoutMax)).toBe(false);
  });

  it('requires the price key, null clears it', () => {
    const { costPerPlayerCents: _omit, ...withoutCost } = valid;
    expect(ok(roomDetailsBodySchema, withoutCost)).toBe(false);
    expect(ok(roomDetailsBodySchema, withField('costPerPlayerCents', null))).toBe(true);
  });
});

describe('player roles', () => {
  it('accepts a valid role when adding a player', () => {
    for (const role of ['goalkeeper', 'defender', 'midfielder', 'attacker']) {
      expect(ok(addPlayerBodySchema, { name: 'Ana', role })).toBe(true);
    }
    expect(ok(addPlayerBodySchema, { name: 'Ana' })).toBe(true);
  });

  it('rejects an unknown role when adding a player', () => {
    expect(ok(addPlayerBodySchema, { name: 'Ana', role: 'keeper' })).toBe(false);
    expect(ok(addPlayerBodySchema, { name: 'Ana', role: null })).toBe(false);
  });

  it('accepts the four roles and null in the set-role body', () => {
    for (const role of ['goalkeeper', 'defender', 'midfielder', 'attacker', null]) {
      expect(ok(setRoleBodySchema, { role })).toBe(true);
    }
  });

  it('rejects a missing, undefined or unknown role in the set-role body', () => {
    expect(ok(setRoleBodySchema, {})).toBe(false);
    expect(ok(setRoleBodySchema, { role: undefined })).toBe(false);
    expect(ok(setRoleBodySchema, { role: 'keeper' })).toBe(false);
    expect(ok(setRoleBodySchema, { role: '' })).toBe(false);
  });
});

describe('match detail field schemas', () => {
  it('accept the values the room details accept', () => {
    expect(ok(placeNameSchema, 'Quadra')).toBe(true);
    expect(ok(mapUrlSchema, 'https://maps.example.com/q')).toBe(true);
    expect(ok(mapUrlSchema, 'Rua A, 12: fundos')).toBe(true);
    expect(ok(timeSchema, '19:30')).toBe(true);
    expect(ok(costPerPlayerCentsSchema, 0)).toBe(true);
    expect(ok(maxPlayersSchema, 2)).toBe(true);
    expect(ok(maxPlayersSchema, 100)).toBe(true);
  });

  it('reject the values the room details reject', () => {
    expect(ok(placeNameSchema, '')).toBe(false);
    expect(ok(placeNameSchema, 'p'.repeat(101))).toBe(false);
    expect(ok(mapUrlSchema, 'http://maps.example.com')).toBe(false);
    expect(ok(mapUrlSchema, 'javascript:alert(1)')).toBe(false);
    expect(ok(timeSchema, '24:00')).toBe(false);
    expect(ok(costPerPlayerCentsSchema, -1)).toBe(false);
    expect(ok(costPerPlayerCentsSchema, 1.5)).toBe(false);
    expect(ok(maxPlayersSchema, 1)).toBe(false);
    expect(ok(maxPlayersSchema, 101)).toBe(false);
  });

  it('are not nullable until a schema asks for it', () => {
    expect(ok(placeNameSchema, null)).toBe(false);
    expect(ok(placeNameSchema.nullable(), null)).toBe(true);
  });
});
