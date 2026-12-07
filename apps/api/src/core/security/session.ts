export const SESSION_COOKIE = 'fm_session';

const encoder = new TextEncoder();
// A 32-byte HMAC-SHA256 digest is 43 base64url characters; the last one carries 4 bits, so only
// these 16 characters are canonical. Rejecting the rest keeps the format identical to the one the
// previous node:crypto implementation produced and accepted.
const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/;

export const toBase64Url = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const fromBase64Url = (value: string): Uint8Array<ArrayBuffer> => {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const importHmacKey = (
  secret: string | Uint8Array<ArrayBuffer>,
  usage: 'sign' | 'verify'
): Promise<CryptoKey> =>
  crypto.subtle.importKey(
    'raw',
    typeof secret === 'string' ? encoder.encode(secret) : secret,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage]
  );

/** Base64url HMAC-SHA256 of the payload. Exported for the backward-compatibility tests. */
export const sign = async (payload: string, secret: string): Promise<string> => {
  const key = await importHmacKey(secret, 'sign');
  return toBase64Url(
    new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payload)))
  );
};

/**
 * Constant-time string comparison that tolerates different lengths: both values are MACed with a
 * random per-call key and the MACs are compared by `subtle.verify`, which is constant time.
 */
export const safeEqual = async (a: string, b: string): Promise<boolean> => {
  const keyBytes = crypto.getRandomValues(new Uint8Array(32));
  const signKey = await importHmacKey(keyBytes, 'sign');
  const verifyKey = await importHmacKey(keyBytes, 'verify');
  const mac = await crypto.subtle.sign('HMAC', signKey, encoder.encode(a));
  return crypto.subtle.verify('HMAC', verifyKey, mac, encoder.encode(b));
};

/** Value is `<id>.<expSeconds>.<hmac>`; the expiry is signed, so no storage is needed. */
export const createSessionCookieValue = async (
  secret: string,
  ttlSeconds: number,
  now: number = Date.now()
): Promise<string> => {
  const id = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const payload = `${id}.${Math.floor(now / 1000) + ttlSeconds}`;
  return `${payload}.${await sign(payload, secret)}`;
};

export const verifySessionCookie = async (
  value: string,
  secret: string,
  now: number = Date.now()
): Promise<{ id: string } | null> => {
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [id, exp, signature] = parts as [string, string, string];
  if (!id || !/^\d+$/.test(exp) || !SIGNATURE_PATTERN.test(signature)) return null;
  const key = await importHmacKey(secret, 'verify');
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    fromBase64Url(signature),
    encoder.encode(`${id}.${exp}`)
  );
  if (!valid) return null;
  if (Number(exp) * 1000 <= now) return null;
  return { id };
};

export const parseCookies = (header: string | undefined): Record<string, string> => {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const segment of header.split(';')) {
    const index = segment.indexOf('=');
    if (index <= 0) continue;
    const name = segment.slice(0, index).trim();
    if (!name || name in cookies) continue;
    const raw = segment.slice(index + 1).trim();
    try {
      cookies[name] = decodeURIComponent(raw);
    } catch {
      cookies[name] = raw;
    }
  }
  return cookies;
};

/** Secure everywhere except local development and test (plain http on localhost). */
export const isSecureCookieEnv = (nodeEnv: string): boolean =>
  nodeEnv !== 'development' && nodeEnv !== 'test';

/** The one place that defines the attributes of every cookie this API sets. */
export const buildCookie = (
  name: string,
  value: string,
  maxAgeSeconds: number,
  secure: boolean
): string =>
  `${name}=${value}; HttpOnly; ${secure ? 'Secure; ' : ''}SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;

export const buildSetCookie = (value: string, ttlSeconds: number, secure: boolean): string =>
  buildCookie(SESSION_COOKIE, value, ttlSeconds, secure);
