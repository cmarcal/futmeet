import { describe, expect, it } from 'vitest';
import { assertProductionApiKey } from '../apiKey.js';

const good = 'k3Jx9vQ2mT8wLp0RzY4nBc7HdFa1UeSg';

describe('assertProductionApiKey', () => {
  it('accepts a long random key in production', () => {
    expect(() => assertProductionApiKey(good, 'production')).not.toThrow();
  });

  it.each([
    'change-me-in-production',
    'CHANGE-ME-in-production-xxxxxxxx',
    'my-secret-key-for-prod-1234',
  ])('rejects the placeholder %s in production', (key) => {
    expect(() => assertProductionApiKey(key, 'production')).toThrow('placeholder');
  });

  it('rejects a short key in production', () => {
    expect(() => assertProductionApiKey('k3Jx9vQ2', 'production')).toThrow('too short');
  });

  it('does not print the key in the error', () => {
    expect(() => assertProductionApiKey('abc', 'production')).toThrow(/^(?!.*abc)/);
  });

  it.each(['development', 'test'])('does not check %s', (env) => {
    expect(() => assertProductionApiKey('change-me-in-production', env)).not.toThrow();
  });
});
