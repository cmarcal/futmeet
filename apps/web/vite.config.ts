/// <reference types="vitest" />
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import postcssNesting from 'postcss-nesting';
import postcssCustomMedia from 'postcss-custom-media';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig(({ mode }) => {
  // API_KEY has no VITE_ prefix on purpose: it stays in the dev server and never reaches the bundle.
  const apiKey = loadEnv(mode, process.cwd(), '').API_KEY;

  return {
    plugins: [
      react(),
      process.env.ANALYZE === 'true' &&
        visualizer({
          filename: 'dist/stats.html',
          gzipSize: true,
          brotliSize: true,
        }),
    ],
    css: {
      modules: {
        localsConvention: 'camelCase',
      },
      postcss: {
        plugins: [postcssNesting(), postcssCustomMedia()],
      },
    },
    server: {
      proxy: {
        '/api': {
          target: process.env.API_PROXY_TARGET ?? 'http://localhost:3001',
          changeOrigin: true,
          headers: apiKey ? { 'x-api-key': apiKey } : {},
        },
      },
    },
    test: {
      // Tests read shared source so they do not need a prior `@futmeet/shared` build.
      alias: {
        '@futmeet/shared/types': fileURLToPath(
          new URL('../../packages/shared/src/types/index.ts', import.meta.url)
        ),
        '@futmeet/shared/utils': fileURLToPath(
          new URL('../../packages/shared/src/utils/index.ts', import.meta.url)
        ),
      },
      // Heavy page tests take 3 to 6 s on a loaded machine, so the 5 s default made them flaky.
      testTimeout: 15_000,
      hookTimeout: 15_000,
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: true,
      execArgv: process.allowedNodeEnvironmentFlags.has('--no-experimental-webstorage')
        ? ['--no-experimental-webstorage']
        : [],
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
      coverage: {
        provider: 'v8',
        reporter: ['text-summary', 'html'],
        exclude: ['node_modules/', 'src/test/'],
        thresholds: { statements: 75, lines: 75, branches: 58, functions: 78 },
      },
    },
  };
});
