import { afterEach, describe, expect, it, vi } from 'vitest';
import { readNodeEnv } from '../nodeEnv.js';

const loadEnvFile = vi.fn();

const enoent = (): Error => Object.assign(new Error('no file'), { code: 'ENOENT' });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  loadEnvFile.mockReset();
});

const stubLoader = (impl: () => void = () => undefined): void => {
  loadEnvFile.mockImplementation(impl);
  vi.spyOn(process, 'loadEnvFile').mockImplementation(loadEnvFile);
};

describe('readNodeEnv', () => {
  it('loads .dev.vars and copies only known variables', () => {
    stubLoader();
    vi.stubEnv('API_KEY', 'a');
    vi.stubEnv('PORT', '4000');
    vi.stubEnv('UNRELATED_SECRET_TOKEN', 'nope');
    const env = readNodeEnv();
    expect(loadEnvFile).toHaveBeenCalledWith('.dev.vars');
    expect(env.API_KEY).toBe('a');
    expect(env.PORT).toBe('4000');
    expect(env).not.toHaveProperty('UNRELATED_SECRET_TOKEN');
  });

  it('omits variables that are not set', () => {
    stubLoader();
    vi.stubEnv('TRUST_PROXY', undefined);
    expect(readNodeEnv()).not.toHaveProperty('TRUST_PROXY');
  });

  it('tolerates a missing .dev.vars', () => {
    stubLoader(() => {
      throw enoent();
    });
    expect(() => readNodeEnv()).not.toThrow();
  });

  it('does not swallow other file errors', () => {
    stubLoader(() => {
      throw new Error('EACCES');
    });
    expect(() => readNodeEnv()).toThrow('EACCES');
  });

  it('maps the legacy NODE_ENV to ENVIRONMENT, and ENVIRONMENT wins', () => {
    stubLoader();
    vi.stubEnv('ENVIRONMENT', undefined);
    vi.stubEnv('NODE_ENV', 'production');
    expect(readNodeEnv().ENVIRONMENT).toBe('production');
    vi.stubEnv('ENVIRONMENT', 'preview');
    expect(readNodeEnv().ENVIRONMENT).toBe('preview');
  });
});
