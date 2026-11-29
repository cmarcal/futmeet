import { defineConfig } from 'vitest/config';

// Only the config unit tests; the Playwright specs in tests/ run with `npm run e2e`.
export default defineConfig({ test: { include: ['support/**/*.test.ts'] } });
