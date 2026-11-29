import { describe, expect, it } from 'vitest';
import {
  DEFAULT_API_PORT,
  DEFAULT_WEB_PORT,
  TEST_API_KEY,
  buildApiEnv,
  buildApiServer,
  buildWebEnv,
  buildWebServer,
  readSettings,
} from './config';

describe('readSettings', () => {
  it('uses ports that avoid the usual dev servers', () => {
    const settings = readSettings({});
    expect(settings.apiPort).toBe(DEFAULT_API_PORT);
    expect(settings.webPort).toBe(DEFAULT_WEB_PORT);
    expect([3001, 5173, 5174, 8787]).not.toContain(settings.apiPort);
    expect([3001, 5173, 5174, 8787]).not.toContain(settings.webPort);
  });

  it('reads ports and the Chrome path from the environment', () => {
    const settings = readSettings({
      E2E_API_PORT: '4100',
      E2E_WEB_PORT: '4200',
      E2E_CHROME_PATH: 'C:/chrome.exe',
    });
    expect(settings).toEqual({
      apiPort: 4100,
      webPort: 4200,
      apiOrigin: 'http://127.0.0.1:4100',
      webOrigin: 'http://127.0.0.1:4200',
      chromePath: 'C:/chrome.exe',
    });
  });

  it('treats empty values as unset and omits the Chrome path', () => {
    const settings = readSettings({ E2E_API_PORT: '', E2E_CHROME_PATH: '' });
    expect(settings.apiPort).toBe(DEFAULT_API_PORT);
    expect('chromePath' in settings).toBe(false);
  });

  it.each(['abc', '0', '70000', '12.5'])('rejects the invalid port %s', (value) => {
    expect(() => readSettings({ E2E_API_PORT: value })).toThrow(/E2E_API_PORT/);
  });

  it('rejects equal ports', () => {
    expect(() => readSettings({ E2E_API_PORT: '4000', E2E_WEB_PORT: '4000' })).toThrow(/differ/);
  });
});

describe('server specs', () => {
  const settings = readSettings({ E2E_API_PORT: '4100', E2E_WEB_PORT: '4200' });

  it('allows the web origin on the API and keeps secrets out of a file', () => {
    const env = buildApiEnv(settings);
    expect(env['ALLOWED_ORIGINS']).toBe('http://127.0.0.1:4200');
    expect(env['PORT']).toBe('4100');
    expect(env['API_KEY']).toBe(TEST_API_KEY);
    expect(env['SESSION_SECRET']?.length).toBeGreaterThanOrEqual(32);
  });

  it('points the Vite proxy at the API and injects the same key', () => {
    expect(buildWebEnv(settings)).toEqual({
      API_KEY: TEST_API_KEY,
      API_PROXY_TARGET: 'http://127.0.0.1:4100',
    });
  });

  it('resets the local D1 before starting the API and waits on /health', () => {
    const spec = buildApiServer(settings, '/repo/apps/api');
    expect(spec.command).toMatch(/^npm run d1:reset && node .*src\/server\.ts$/);
    expect(spec.cwd).toBe('/repo/apps/api');
    expect(spec.url).toBe('http://127.0.0.1:4100/health');
  });

  it('starts Vite on the configured port and fails instead of picking another', () => {
    const spec = buildWebServer(settings, '/repo/apps/web');
    expect(spec.command).toContain('--port 4200');
    expect(spec.command).toContain('--strictPort');
    expect(spec.url).toBe('http://127.0.0.1:4200');
  });
});
