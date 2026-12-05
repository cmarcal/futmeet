import { describe, expect, it } from 'vitest';
import {
  buildMovedMessage,
  checkTypedPosition,
  getQuickMoves,
  isWaitlistPosition,
} from './movePlayer';

describe('getQuickMoves', () => {
  it('returns first, up, down and last with their target indices', () => {
    expect(getQuickMoves(3, 9)).toEqual([
      { id: 'first', label: 'Primeiro', toIndex: 0, disabled: false },
      { id: 'up', label: 'Subir 1', toIndex: 2, disabled: false },
      { id: 'down', label: 'Descer 1', toIndex: 4, disabled: false },
      { id: 'last', label: 'Último', toIndex: 8, disabled: false },
    ]);
  });

  it('disables first and up for the first player', () => {
    const disabled = getQuickMoves(0, 5).map((move) => move.disabled);
    expect(disabled).toEqual([true, true, false, false]);
  });

  it('disables down and last for the last player', () => {
    const disabled = getQuickMoves(4, 5).map((move) => move.disabled);
    expect(disabled).toEqual([false, false, true, true]);
  });

  it('disables every move for a single player', () => {
    expect(getQuickMoves(0, 1).every((move) => move.disabled)).toBe(true);
  });

  it('keeps first enabled and points up at the first index for the second player', () => {
    const [first, up] = getQuickMoves(1, 5);
    expect(first.disabled).toBe(false);
    expect(up.toIndex).toBe(0);
  });
});

describe('checkTypedPosition', () => {
  const check = (raw: string) => checkTypedPosition(raw, 3, 9);

  it('accepts whole numbers from 1 to the total', () => {
    expect(check('1')).toEqual({ status: 'ok', position: 1 });
    expect(check('9')).toEqual({ status: 'ok', position: 9 });
    expect(check(' 5 ')).toEqual({ status: 'ok', position: 5 });
    expect(check('007')).toEqual({ status: 'ok', position: 7 });
  });

  it('treats blank input as empty', () => {
    expect(check('')).toEqual({ status: 'empty' });
    expect(check('   ')).toEqual({ status: 'empty' });
  });

  it('refuses numbers outside the range instead of clamping', () => {
    expect(check('0')).toEqual({ status: 'out-of-range' });
    expect(check('10')).toEqual({ status: 'out-of-range' });
    expect(check('-2')).toEqual({ status: 'out-of-range' });
    expect(check('99999999999999999999')).toEqual({ status: 'out-of-range' });
  });

  it('refuses letters and decimals', () => {
    expect(check('abc')).toEqual({ status: 'not-integer' });
    expect(check('2.5')).toEqual({ status: 'not-integer' });
    expect(check('2,5')).toEqual({ status: 'not-integer' });
    expect(check('1e1')).toEqual({ status: 'not-integer' });
  });

  it('flags the current place', () => {
    expect(check('3')).toEqual({ status: 'same' });
  });
});

describe('isWaitlistPosition', () => {
  it('is false without a limit', () => {
    expect(isWaitlistPosition(20, null)).toBe(false);
    expect(isWaitlistPosition(20, undefined)).toBe(false);
  });

  it('is true only above the limit', () => {
    expect(isWaitlistPosition(6, 6)).toBe(false);
    expect(isWaitlistPosition(7, 6)).toBe(true);
  });
});

describe('buildMovedMessage', () => {
  it('states the new position', () => {
    expect(buildMovedMessage('Ana', 1, null)).toBe('Ana agora é a 1ª');
  });

  it('adds the waitlist note above the limit', () => {
    expect(buildMovedMessage('Ana', 7, 6)).toBe('Ana agora é a 7ª (lista de espera)');
  });

  it('adds no note within the limit', () => {
    expect(buildMovedMessage('Ana', 6, 6)).toBe('Ana agora é a 6ª');
  });
});
