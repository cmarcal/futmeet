import { describe, it, expect } from 'vitest';
import {
  SESSION_COOKIE,
  buildSetCookie,
  isSecureCookieEnv,
  createSessionCookieValue,
  parseCookies,
  safeEqual,
  verifySessionCookie,
} from '../session.js';

const SECRET = 'a'.repeat(32);
const NOW = 1_700_000_000_000;

describe('createSessionCookieValue / verifySessionCookie', () => {
  it('round-trips and returns the session id', () => {
    const value = createSessionCookieValue(SECRET, 3600, NOW);
    const session = verifySessionCookie(value, SECRET, NOW + 1000);
    expect(session?.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(value.split('.')[0]).toBe(session?.id);
  });

  it('issues a different id each time', () => {
    expect(createSessionCookieValue(SECRET, 60, NOW)).not.toBe(
      createSessionCookieValue(SECRET, 60, NOW)
    );
  });

  it('rejects a tampered id', () => {
    const [, exp, sig] = createSessionCookieValue(SECRET, 3600, NOW).split('.');
    expect(verifySessionCookie(`other.${exp}.${sig}`, SECRET, NOW)).toBeNull();
  });

  it('rejects a tampered expiry', () => {
    const [id, exp, sig] = createSessionCookieValue(SECRET, 3600, NOW).split('.');
    expect(verifySessionCookie(`${id}.${Number(exp) + 99999}.${sig}`, SECRET, NOW)).toBeNull();
  });

  it('rejects a tampered signature', () => {
    const [id, exp] = createSessionCookieValue(SECRET, 3600, NOW).split('.');
    expect(verifySessionCookie(`${id}.${exp}.${'A'.repeat(43)}`, SECRET, NOW)).toBeNull();
  });

  it('rejects a signature of a different length without throwing', () => {
    const [id, exp] = createSessionCookieValue(SECRET, 3600, NOW).split('.');
    expect(verifySessionCookie(`${id}.${exp}.short`, SECRET, NOW)).toBeNull();
  });

  it('rejects a value signed with another secret', () => {
    const value = createSessionCookieValue(SECRET, 3600, NOW);
    expect(verifySessionCookie(value, 'b'.repeat(32), NOW)).toBeNull();
  });

  it('rejects an expired value', () => {
    const value = createSessionCookieValue(SECRET, 10, NOW);
    expect(verifySessionCookie(value, SECRET, NOW + 9_000)).not.toBeNull();
    expect(verifySessionCookie(value, SECRET, NOW + 10_000)).toBeNull();
  });

  it.each(['', 'nodot', 'a.b', 'a.b.c.d', '..', 'id.notanumber.sig'])(
    'rejects malformed value %j',
    (value) => {
      expect(verifySessionCookie(value, SECRET, NOW)).toBeNull();
    }
  );
});

describe('safeEqual', () => {
  it('compares equal and different strings, including different lengths', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('parseCookies', () => {
  it('returns an empty object without a header', () => {
    expect(parseCookies(undefined)).toEqual({});
    expect(parseCookies('')).toEqual({});
  });

  it('parses multiple cookies with spaces', () => {
    expect(parseCookies('a=1; b=2;  c=3')).toEqual({ a: '1', b: '2', c: '3' });
  });

  it('keeps = inside a value', () => {
    expect(parseCookies('t=abc==; x=y')).toEqual({ t: 'abc==', x: 'y' });
  });

  it('skips segments without a name or an equals sign', () => {
    expect(parseCookies('junk; =v; ok=1')).toEqual({ ok: '1' });
  });

  it('decodes percent-encoded values and tolerates bad encoding', () => {
    expect(parseCookies('a=x%20y; b=%E0%A4%A')).toEqual({ a: 'x y', b: '%E0%A4%A' });
  });

  it('keeps the first occurrence of a repeated name', () => {
    expect(parseCookies('a=1; a=2')).toEqual({ a: '1' });
  });
});

describe('isSecureCookieEnv', () => {
  it.each(['production', 'staging', 'preview'])('is Secure in %s', (env) => {
    expect(isSecureCookieEnv(env)).toBe(true);
  });

  it.each(['development', 'test'])('is relaxed in %s', (env) => {
    expect(isSecureCookieEnv(env)).toBe(false);
  });
});

describe('buildSetCookie', () => {
  it('sets HttpOnly, SameSite=Lax, Path and Max-Age', () => {
    const header = buildSetCookie('v', 3600, false);
    expect(header).toBe(`${SESSION_COOKIE}=v; HttpOnly; SameSite=Lax; Path=/; Max-Age=3600`);
  });

  it('adds Secure only when requested', () => {
    expect(buildSetCookie('v', 60, true)).toContain('; Secure');
    expect(buildSetCookie('v', 60, false)).not.toContain('Secure');
  });
});
