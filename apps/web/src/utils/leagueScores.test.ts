import { describe, it, expect } from 'vitest';
import { formatTenths, isScoreInProgress, joinNames, parseCount, parseScore } from './leagueScores';

describe('formatTenths', () => {
  it.each([
    [75, '7,5'],
    [90, '9,0'],
    [0, '0,0'],
    [5, '0,5'],
    [100, '10,0'],
  ])('formats %i as %s', (tenths, text) => {
    expect(formatTenths(tenths)).toBe(text);
  });
});

describe('parseScore', () => {
  it.each([
    ['7,5', 75],
    ['7.5', 75],
    ['8', 80],
    [' 9 ', 90],
    ['0', 0],
    ['10', 100],
    ['10,0', 100],
    ['07,5', 75],
  ])('reads %j as %i tenths', (text, tenths) => {
    expect(parseScore(text)).toEqual({ ok: true, tenths });
  });

  it.each(['', '   '])('reads blank %j as no grade', (text) => {
    expect(parseScore(text)).toEqual({ ok: true, tenths: null });
  });

  it.each(['10,1', '11', '7,55', '-1', 'abc', '7,', ',5', '7,5,1', '1e1', '100'])(
    'rejects %j',
    (text) => {
      expect(parseScore(text)).toEqual({ ok: false });
    }
  );
});

describe('parseCount', () => {
  it('reads blank as not recorded', () => {
    expect(parseCount('')).toEqual({ ok: true, count: null });
    expect(parseCount('  ')).toEqual({ ok: true, count: null });
  });

  it.each([
    ['0', 0],
    ['3', 3],
    [' 12 ', 12],
    ['99', 99],
  ])('reads %j as %i', (text, count) => {
    expect(parseCount(text)).toEqual({ ok: true, count });
  });

  it.each(['-1', '1,5', '1.5', '100', 'x', '1e1', '007'])('rejects %j', (text) => {
    expect(parseCount(text)).toEqual({ ok: false });
  });
});

describe('isScoreInProgress', () => {
  it.each(['7,', '7.', ' 10, ', '0,'])('treats %j as still being typed', (text) => {
    expect(isScoreInProgress(text)).toBe(true);
  });

  it.each(['', '7', '7,5', ',', 'x', '7,,', '123,', '7,55'])(
    'does not treat %j as in progress',
    (text) => {
      expect(isScoreInProgress(text)).toBe(false);
    }
  );
});

describe('joinNames', () => {
  it('joins with commas and a final "e"', () => {
    expect(joinNames([])).toBe('');
    expect(joinNames(['Ana'])).toBe('Ana');
    expect(joinNames(['Ana', 'Bruno'])).toBe('Ana e Bruno');
    expect(joinNames(['Ana', 'Bruno', 'Carla'])).toBe('Ana, Bruno e Carla');
  });
});
