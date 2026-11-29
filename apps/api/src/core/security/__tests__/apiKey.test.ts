import { describe, expect, it } from 'vitest';
import {
  assertProductionApiKey,
  assertProductionSecret,
  assertProductionSecrets,
} from '../apiKey.js';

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

describe('assertProductionSecret', () => {
  it('names the variable in the error', () => {
    expect(() => assertProductionSecret('SESSION_SECRET', 'short', 'production', 32)).toThrow(
      'SESSION_SECRET is too short'
    );
  });

  it('rejects the SESSION_SECRET placeholder in production', () => {
    expect(() =>
      assertProductionSecret(
        'SESSION_SECRET',
        'change-me-to-at-least-32-random-characters',
        'production',
        32
      )
    ).toThrow('SESSION_SECRET is still a placeholder');
  });

  it('accepts a long random value and skips other environments', () => {
    expect(() =>
      assertProductionSecret('SESSION_SECRET', good + good, 'production', 32)
    ).not.toThrow();
    expect(() => assertProductionSecret('SESSION_SECRET', 'x', 'development', 32)).not.toThrow();
  });
});

describe('assertProductionSecrets', () => {
  const ok = { nodeEnv: 'production', sessionSecret: good + 'x'.repeat(8), apiKey: good };

  it('accepts real secrets in production', () => {
    expect(() => assertProductionSecrets(ok)).not.toThrow();
  });

  it('rejects a placeholder or short session secret in production', () => {
    expect(() => assertProductionSecrets({ ...ok, sessionSecret: 'change-me'.repeat(5) })).toThrow(
      'SESSION_SECRET'
    );
    expect(() => assertProductionSecrets({ ...ok, sessionSecret: 'k3Jx9vQ2mT8wLp0RzY4n' })).toThrow(
      'too short'
    );
  });

  it('rejects a bad API key in production', () => {
    expect(() => assertProductionSecrets({ ...ok, apiKey: 'short' })).toThrow('API_KEY');
  });

  it('checks nothing outside production', () => {
    expect(() =>
      assertProductionSecrets({ nodeEnv: 'test', sessionSecret: 'a', apiKey: 'b' })
    ).not.toThrow();
  });
});
