import { describe, expect, it } from 'vitest';
import { AuthNotAvailable, InvalidLoginState } from '../index.js';

describe('auth errors', () => {
  it('maps to the documented status and code', () => {
    expect([new AuthNotAvailable().statusCode, new AuthNotAvailable().code]).toEqual([
      404,
      'NOT_FOUND',
    ]);
    expect([new InvalidLoginState().statusCode, new InvalidLoginState().code]).toEqual([
      400,
      'INVALID_LOGIN_STATE',
    ]);
  });
});
