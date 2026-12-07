import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  SESSION_COOKIE,
  buildCookie,
  buildSetCookie,
  isSecureCookieEnv,
  createSessionCookieValue,
  parseCookies,
  safeEqual,
  sign,
  verifySessionCookie,
} from '../session.js';

const SECRET = 'a'.repeat(32);
const NOW = 1_700_000_000_000;

// Generated with the previous node:crypto implementation (createHmac('sha256', secret)
// .update(`${id}.${exp}`).digest('base64url')) before it was removed. They pin the cookie format so
// sessions issued by the old API keep validating on the Web Crypto one, and the reverse.
const VECTORS = [
  {
    id: 'AAAAAAAAAAAAAAAAAAAAAA',
    exp: 1700003600,
    secret: SECRET,
    value: 'AAAAAAAAAAAAAAAAAAAAAA.1700003600.wXTEQ11lxX_Lo9K8pFTx4DHpQGTtKmbfeG9cuaNcU0E',
  },
  {
    id: 'q1w2e3r4t5y6u7i8o9p0_-',
    exp: 4102444800,
    secret: '0123456789abcdef0123456789abcdef-Zz9',
    value: 'q1w2e3r4t5y6u7i8o9p0_-.4102444800._UdpxjLQ9NJcTXOWISDofkmeCG3HoHr0cBwMa_ZIj0A',
  },
  {
    id: 'x',
    exp: 1,
    secret: SECRET,
    value: 'x.1.5N248Ut6EJv_LuR8mE8hBSz9k34LIiCOhJGMrvO1pXU',
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('backward compatibility with the node:crypto implementation', () => {
  it.each(VECTORS)('verifies a cookie issued by the old API ($id)', async (v) => {
    expect(await verifySessionCookie(v.value, v.secret, (v.exp - 10) * 1000)).toEqual({
      id: v.id,
    });
    expect(await verifySessionCookie(v.value, v.secret, (v.exp + 1) * 1000)).toBeNull();
  });

  it.each(VECTORS)('signs the same bytes the old API would verify ($id)', async (v) => {
    const signature = await sign(`${v.id}.${v.exp}`, v.secret);
    expect(`${v.id}.${v.exp}.${signature}`).toBe(v.value);
  });

  it('produces the exact old cookie for a known id, timestamp and secret', async () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(((bytes: Uint8Array) =>
      bytes.fill(0)) as never);
    const value = await createSessionCookieValue(SECRET, 3600, 1_700_000_000_000);
    expect(value).toBe(VECTORS[0]!.value);
  });

  it('rejects a non-canonical base64url signature the old comparison would reject', async () => {
    const v = VECTORS[0]!;
    const mutated = `${v.value.slice(0, -1)}F`; // E and F decode to the same bytes
    expect(await verifySessionCookie(mutated, v.secret, (v.exp - 10) * 1000)).toBeNull();
  });
});

describe('createSessionCookieValue / verifySessionCookie', () => {
  it('round-trips and returns the session id', async () => {
    const value = await createSessionCookieValue(SECRET, 3600, NOW);
    const session = await verifySessionCookie(value, SECRET, NOW + 1000);
    expect(session?.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(value.split('.')[0]).toBe(session?.id);
  });

  it('issues a different id each time', async () => {
    expect(await createSessionCookieValue(SECRET, 60, NOW)).not.toBe(
      await createSessionCookieValue(SECRET, 60, NOW)
    );
  });

  it('rejects a tampered id', async () => {
    const [, exp, sig] = (await createSessionCookieValue(SECRET, 3600, NOW)).split('.');
    expect(await verifySessionCookie(`other.${exp}.${sig}`, SECRET, NOW)).toBeNull();
  });

  it('rejects a tampered expiry', async () => {
    const [id, exp, sig] = (await createSessionCookieValue(SECRET, 3600, NOW)).split('.');
    expect(
      await verifySessionCookie(`${id}.${Number(exp) + 99999}.${sig}`, SECRET, NOW)
    ).toBeNull();
  });

  it('rejects a tampered signature', async () => {
    const [id, exp] = (await createSessionCookieValue(SECRET, 3600, NOW)).split('.');
    expect(await verifySessionCookie(`${id}.${exp}.${'A'.repeat(43)}`, SECRET, NOW)).toBeNull();
  });

  it('rejects a signature of a different length without throwing', async () => {
    const [id, exp] = (await createSessionCookieValue(SECRET, 3600, NOW)).split('.');
    expect(await verifySessionCookie(`${id}.${exp}.short`, SECRET, NOW)).toBeNull();
  });

  it('rejects a value signed with another secret', async () => {
    const value = await createSessionCookieValue(SECRET, 3600, NOW);
    expect(await verifySessionCookie(value, 'b'.repeat(32), NOW)).toBeNull();
  });

  it('rejects an expired value', async () => {
    const value = await createSessionCookieValue(SECRET, 10, NOW);
    expect(await verifySessionCookie(value, SECRET, NOW + 9_000)).not.toBeNull();
    expect(await verifySessionCookie(value, SECRET, NOW + 10_000)).toBeNull();
  });

  it.each(['', 'nodot', 'a.b', 'a.b.c.d', '..', 'id.notanumber.sig'])(
    'rejects malformed value %j',
    async (value) => {
      expect(await verifySessionCookie(value, SECRET, NOW)).toBeNull();
    }
  );
});

describe('safeEqual', () => {
  it('compares equal and different strings, including different lengths', async () => {
    expect(await safeEqual('abc', 'abc')).toBe(true);
    expect(await safeEqual('abc', 'abd')).toBe(false);
    expect(await safeEqual('abc', 'abcd')).toBe(false);
    expect(await safeEqual('', '')).toBe(true);
    expect(await safeEqual('', 'a')).toBe(false);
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

describe('buildCookie', () => {
  it('builds an HttpOnly, SameSite=Lax cookie, Secure when asked', () => {
    expect(buildCookie('fm_auth', 'v', 60, true)).toBe(
      'fm_auth=v; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=60'
    );
    expect(buildCookie('fm_auth', 'v', 60, false)).toBe(
      'fm_auth=v; HttpOnly; SameSite=Lax; Path=/; Max-Age=60'
    );
  });

  it('is what buildSetCookie uses, so fm_session and fm_auth share their attributes', () => {
    expect(buildSetCookie('v', 60, true)).toBe(buildCookie('fm_session', 'v', 60, true));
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
