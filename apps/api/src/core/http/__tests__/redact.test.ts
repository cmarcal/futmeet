import { describe, it, expect } from 'vitest';
import { redactShareToken } from '@core/http/redact.js';

const TOKEN = 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0U1v';

describe('redactShareToken', () => {
  it('replaces the token of the API route and of the page', () => {
    expect(redactShareToken(`/api/v1/shared/leagues/${TOKEN}`)).toBe(
      '/api/v1/shared/leagues/:token'
    );
    expect(redactShareToken(`https://futmeet.test/shared/${TOKEN}`)).toBe(
      'https://futmeet.test/shared/:token'
    );
  });

  it('keeps what follows the token and leaves other paths alone', () => {
    expect(redactShareToken(`/shared/${TOKEN}/extra`)).toBe('/shared/:token/extra');
    expect(redactShareToken('/api/v1/leagues/abc/share')).toBe('/api/v1/leagues/abc/share');
    expect(redactShareToken('/api/v1/shared')).toBe('/api/v1/shared');
  });
});
