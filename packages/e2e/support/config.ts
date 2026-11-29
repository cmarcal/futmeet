/**
 * Pure builders for the Playwright config, so the port, origin and environment rules are unit tested
 * without starting a browser or a server.
 */
export const DEFAULT_API_PORT = 3101;
export const DEFAULT_WEB_PORT = 5273;

export interface E2eSettings {
  apiPort: number;
  webPort: number;
  apiOrigin: string;
  webOrigin: string;
  chromePath?: string;
}

const parsePort = (name: string, raw: string | undefined, fallback: number): number => {
  if (raw === undefined || raw === '') return fallback;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be a port between 1 and 65535, got "${raw}"`);
  }
  return port;
};

export const readSettings = (env: Record<string, string | undefined>): E2eSettings => {
  const apiPort = parsePort('E2E_API_PORT', env['E2E_API_PORT'], DEFAULT_API_PORT);
  const webPort = parsePort('E2E_WEB_PORT', env['E2E_WEB_PORT'], DEFAULT_WEB_PORT);
  if (apiPort === webPort) throw new Error('E2E_API_PORT and E2E_WEB_PORT must differ');
  const chromePath = env['E2E_CHROME_PATH'];
  return {
    apiPort,
    webPort,
    apiOrigin: `http://127.0.0.1:${apiPort}`,
    webOrigin: `http://127.0.0.1:${webPort}`,
    ...(chromePath ? { chromePath } : {}),
  };
};

/** Test-only secrets. They are placeholders for a throwaway local server and never leave the machine. */
export const TEST_API_KEY = 'e2e-api-key';
export const TEST_SESSION_SECRET = 'e2e-session-secret-at-least-32-characters-long';

/** Environment for the API Node entry (apps/api/src/server.ts), which would otherwise read .dev.vars. */
export const buildApiEnv = (settings: E2eSettings): Record<string, string> => ({
  ENVIRONMENT: 'development',
  PORT: String(settings.apiPort),
  ALLOWED_ORIGINS: settings.webOrigin,
  API_KEY: TEST_API_KEY,
  SESSION_SECRET: TEST_SESSION_SECRET,
  LOG_LEVEL: 'warn',
  TRUST_PROXY: 'false',
});

/** Environment for the Vite dev server: the proxy target and the key it injects. */
export const buildWebEnv = (settings: E2eSettings): Record<string, string> => ({
  API_KEY: TEST_API_KEY,
  API_PROXY_TARGET: settings.apiOrigin,
});

export interface ServerSpec {
  command: string;
  cwd: string;
  url: string;
  env: Record<string, string>;
}

/** Fresh local D1 on every run, then the Node entry on the local D1 through getPlatformProxy. */
export const buildApiServer = (settings: E2eSettings, apiDir: string): ServerSpec => ({
  command: 'npm run d1:reset && node --import tsx/esm src/server.ts',
  cwd: apiDir,
  url: `${settings.apiOrigin}/health`,
  env: buildApiEnv(settings),
});

export const buildWebServer = (settings: E2eSettings, webDir: string): ServerSpec => ({
  command: `npx vite --host 127.0.0.1 --port ${settings.webPort} --strictPort`,
  cwd: webDir,
  url: settings.webOrigin,
  env: buildWebEnv(settings),
});
