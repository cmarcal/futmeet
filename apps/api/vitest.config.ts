import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

const alias = {
  '@': resolve(__dirname, 'src'),
  '@core': resolve(__dirname, 'src/core'),
  '@modules': resolve(__dirname, 'src/modules'),
  '@futmeet/shared/types': resolve(__dirname, '../../packages/shared/src/types/index.ts'),
  '@futmeet/shared/schemas': resolve(__dirname, '../../packages/shared/src/schemas/index.ts'),
  '@futmeet/shared/utils': resolve(__dirname, '../../packages/shared/src/utils/index.ts'),
};

// Tests that need the Workers runtime: real local D1 and the Worker itself run inside workerd.
const workersTests = [
  'src/core/framework/d1/**/*.test.ts',
  'src/core/health/**/*.test.ts',
  'src/modules/*/repository/**/*.test.ts',
  'src/modules/*/query/**/*.test.ts',
  'src/__tests__/workerd/**/*.test.ts',
];

export default defineConfig(async () => {
  const migrations = await readD1Migrations(resolve(__dirname, 'migrations'));
  return {
    resolve: { alias },
    test: {
      globals: false,
      // Repository tests start a local D1 (workerd) per file; allow for slow CI runners.
      testTimeout: 20_000,
      hookTimeout: 60_000,
      coverage: {
        provider: 'v8',
        reporter: ['text-summary'],
        thresholds: { statements: 78, lines: 78, branches: 90, functions: 90 },
      },
      projects: [
        {
          extends: true,
          plugins: [
            cloudflareTest({
              // Same compatibility date and flags as production: they come from wrangler.toml.
              wrangler: { configPath: resolve(__dirname, 'wrangler.toml') },
              miniflare: {
                bindings: {
                  TEST_MIGRATIONS: migrations,
                  ENVIRONMENT: 'test',
                  TRUST_PROXY: 'true',
                  API_KEY: 'workerd-test-api-key',
                  SESSION_SECRET: 'workerd-test-session-secret-0123456789',
                  LOG_LEVEL: 'error',
                },
              },
            }),
          ],
          test: {
            name: 'workers',
            include: workersTests,
            setupFiles: ['./src/__tests__/helpers/workersSetup.ts'],
          },
        },
        {
          extends: true,
          test: {
            name: 'node',
            environment: 'node',
            include: ['src/**/*.test.ts'],
            exclude: [...workersTests, 'dist/**', 'node_modules/**'],
          },
        },
      ],
    },
  };
});
