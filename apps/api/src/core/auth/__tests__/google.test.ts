import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  constructor: vi.fn(),
  createAuthorizationURL: vi.fn(),
  validateAuthorizationCode: vi.fn(),
  decodeIdToken: vi.fn(),
}));

vi.mock('arctic', () => ({
  Google: class {
    constructor(...args: unknown[]) {
      mocks.constructor(...args);
    }
    createAuthorizationURL = mocks.createAuthorizationURL;
    validateAuthorizationCode = mocks.validateAuthorizationCode;
  },
  decodeIdToken: mocks.decodeIdToken,
}));

import { createGoogleProvider } from '../google.js';

const config = { clientId: 'id', clientSecret: 'secret', redirectUri: 'https://x/cb' };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.validateAuthorizationCode.mockResolvedValue({ idToken: () => 'jwt' });
});

describe('createGoogleProvider', () => {
  it('builds the provider from the configured credentials', () => {
    createGoogleProvider(config);
    expect(mocks.constructor).toHaveBeenCalledWith('id', 'secret', 'https://x/cb');
  });

  it('identifies itself as google, the key stored next to the subject', () => {
    expect(createGoogleProvider(config).id).toBe('google');
  });

  it('asks only for the openid and profile scopes', () => {
    const url = new URL('https://accounts.google.com/auth');
    mocks.createAuthorizationURL.mockReturnValue(url);
    expect(createGoogleProvider(config).createAuthorizationUrl('s', 'v')).toBe(url);
    expect(mocks.createAuthorizationURL).toHaveBeenCalledWith('s', 'v', ['openid', 'profile']);
  });

  it('reads the sub and the name from the ID token', async () => {
    mocks.decodeIdToken.mockReturnValue({ sub: '123', name: 'Ana', email: 'a@b.c' });
    expect(await createGoogleProvider(config).fetchProfile('code', 'verifier')).toEqual({
      subject: '123',
      name: 'Ana',
    });
    expect(mocks.validateAuthorizationCode).toHaveBeenCalledWith('code', 'verifier');
  });

  it('uses an empty name when the token has none and caps a long one', async () => {
    const client = createGoogleProvider(config);
    mocks.decodeIdToken.mockReturnValueOnce({ sub: '1' });
    expect((await client.fetchProfile('c', 'v')).name).toBe('');
    mocks.decodeIdToken.mockReturnValueOnce({ sub: '1', name: 'a'.repeat(300) });
    expect((await client.fetchProfile('c', 'v')).name).toHaveLength(100);
  });

  it('fails when the token has no sub or is not an object', async () => {
    const client = createGoogleProvider(config);
    mocks.decodeIdToken.mockReturnValueOnce({ name: 'Ana' });
    await expect(client.fetchProfile('c', 'v')).rejects.toMatchObject({
      code: 'AUTH_PROVIDER_FAILED',
    });
    mocks.decodeIdToken.mockReturnValueOnce(null);
    await expect(client.fetchProfile('c', 'v')).rejects.toMatchObject({
      code: 'AUTH_PROVIDER_FAILED',
    });
  });

  it('turns any Google failure into GoogleLoginFailed', async () => {
    mocks.validateAuthorizationCode.mockRejectedValue(new Error('invalid_grant'));
    await expect(createGoogleProvider(config).fetchProfile('c', 'v')).rejects.toMatchObject({
      code: 'AUTH_PROVIDER_FAILED',
      statusCode: 502,
    });
  });
});
