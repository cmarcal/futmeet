import { describe, expect, it } from 'vitest';
import { AuthProviderError } from '../index.js';

describe('AuthProviderError', () => {
  it('is a 502 with a stable code that names no provider', () => {
    const error = new AuthProviderError();
    expect([error.statusCode, error.code]).toEqual([502, 'AUTH_PROVIDER_FAILED']);
    expect(error.message).not.toMatch(/google/i);
  });
});
