import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'fm_session';

const sign = (payload: string, secret: string): string =>
  createHmac('sha256', secret).update(payload).digest('base64url');

export const safeEqual = (a: string, b: string): boolean => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

/** Value is `<id>.<expSeconds>.<hmac>`; the expiry is signed, so no storage is needed. */
export const createSessionCookieValue = (
  secret: string,
  ttlSeconds: number,
  now: number = Date.now()
): string => {
  const id = randomBytes(16).toString('base64url');
  const payload = `${id}.${Math.floor(now / 1000) + ttlSeconds}`;
  return `${payload}.${sign(payload, secret)}`;
};

export const verifySessionCookie = (
  value: string,
  secret: string,
  now: number = Date.now()
): { id: string } | null => {
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [id, exp, signature] = parts as [string, string, string];
  if (!id || !/^\d+$/.test(exp)) return null;
  if (!safeEqual(signature, sign(`${id}.${exp}`, secret))) return null;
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

export const buildSetCookie = (value: string, ttlSeconds: number, secure: boolean): string =>
  `${SESSION_COOKIE}=${value}; HttpOnly; ${secure ? 'Secure; ' : ''}SameSite=Lax; Path=/; Max-Age=${ttlSeconds}`;
