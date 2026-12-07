import { describe, expect, it } from 'vitest';
import {
  AUTH_COOKIE,
  buildCookie,
  clearCookie,
  createAuthCookieValue,
  createOauthCookieValue,
  randomToken,
  readCookie,
  verifyAuthCookie,
  verifyOauthCookie,
} from '../authCookie.js';

const SECRET = 'test-secret-with-at-least-32-characters';

describe('randomToken', () => {
  it('is 43 base64url characters and different every time', () => {
    const first = randomToken();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(first);
  });
});

describe('auth cookie', () => {
  it('round-trips the token and a non-ASCII name', async () => {
    const token = randomToken();
    const value = await createAuthCookieValue(token, 'José Müller', SECRET);
    expect(await verifyAuthCookie(value, SECRET)).toEqual({ token, name: 'José Müller' });
  });

  it('round-trips an empty name', async () => {
    const token = randomToken();
    const value = await createAuthCookieValue(token, '', SECRET);
    expect(await verifyAuthCookie(value, SECRET)).toEqual({ token, name: '' });
  });

  it('rejects a missing value', async () => {
    expect(await verifyAuthCookie(undefined, SECRET)).toBeNull();
  });

  it('rejects a value signed with another secret', async () => {
    const value = await createAuthCookieValue(randomToken(), 'Ana', SECRET);
    expect(await verifyAuthCookie(value, 'another-secret-with-32-characters!!')).toBeNull();
  });

  it('rejects a tampered name', async () => {
    const [token, , signature] = (await createAuthCookieValue(randomToken(), 'Ana', SECRET)).split(
      '.'
    );
    expect(await verifyAuthCookie(`${token}.Qm9i.${signature}`, SECRET)).toBeNull();
  });

  it('rejects the wrong number of parts', async () => {
    expect(await verifyAuthCookie('a.b', SECRET)).toBeNull();
    expect(await verifyAuthCookie('a.b.c.d', SECRET)).toBeNull();
  });

  it('rejects a signed value whose token is not 43 characters', async () => {
    const value = await createAuthCookieValue('short', 'Ana', SECRET);
    expect(await verifyAuthCookie(value, SECRET)).toBeNull();
  });

  it('rejects a signed value whose name is not base64url', async () => {
    const forged = await createOauthCookieValue(randomToken(), 'not base64!', SECRET);
    expect(await verifyAuthCookie(forged, SECRET)).toBeNull();
  });

  it('rejects a signed name that is not valid UTF-8', async () => {
    const forged = await createOauthCookieValue(randomToken(), '_w', SECRET);
    expect(await verifyAuthCookie(forged, SECRET)).toBeNull();
  });
});

describe('oauth cookie', () => {
  it('round-trips state and verifier', async () => {
    const state = randomToken();
    const verifier = randomToken();
    const value = await createOauthCookieValue(state, verifier, SECRET);
    expect(await verifyOauthCookie(value, SECRET)).toEqual({ state, verifier });
  });

  it('rejects a missing, forged or malformed value', async () => {
    expect(await verifyOauthCookie(undefined, SECRET)).toBeNull();
    expect(await verifyOauthCookie('a.b.c', SECRET)).toBeNull();
    const short = await createOauthCookieValue('short', 'short', SECRET);
    expect(await verifyOauthCookie(short, SECRET)).toBeNull();
  });
});

describe('cookie headers', () => {
  it('reads one cookie from a header', () => {
    expect(readCookie('a=1; fm_auth=xyz', AUTH_COOKIE)).toBe('xyz');
    expect(readCookie(undefined, AUTH_COOKIE)).toBeUndefined();
  });

  it('builds an HttpOnly, SameSite=Lax cookie, Secure when asked', () => {
    expect(buildCookie('fm_auth', 'v', 60, true)).toBe(
      'fm_auth=v; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=60'
    );
    expect(buildCookie('fm_auth', 'v', 60, false)).toBe(
      'fm_auth=v; HttpOnly; SameSite=Lax; Path=/; Max-Age=60'
    );
  });

  it('clears a cookie with Max-Age=0', () => {
    expect(clearCookie('fm_auth', true)).toBe(
      'fm_auth=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
    );
  });
});
