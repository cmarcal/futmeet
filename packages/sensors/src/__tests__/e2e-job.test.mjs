import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');
const ci = read('.github/workflows/ci.yml').replaceAll('\r\n', '\n');
const job = ci.slice(ci.indexOf('  e2e-mobile:'), ci.indexOf('  build:'));

describe('e2e-mobile CI job', () => {
  it('exists as its own job, apart from the unit test jobs', () => {
    expect(job.length).toBeGreaterThan(0);
    expect(job).not.toMatch(/needs:/);
    expect(job).toContain('run: npm run e2e');
  });

  it('runs on a runner image that Playwright supports', () => {
    expect(job).toContain('runs-on: ubuntu-24.04');
  });

  it('may fail for now and says why', () => {
    expect(job).toMatch(/# Not blocking yet/);
    expect(job).toContain('continue-on-error: true');
  });

  it('installs Chromium with its system dependencies before the run', () => {
    const install = job.indexOf('npx playwright install --with-deps chromium');
    expect(install).toBeGreaterThan(-1);
    expect(install).toBeLessThan(job.indexOf('npm run e2e'));
  });

  it('uploads screenshots and the report even when the tests fail, with read-only permissions', () => {
    expect(job).toMatch(/if: always\(\)\n\s+uses: actions\/upload-artifact@v4/);
    expect(job).toContain('packages/e2e/test-results');
    expect(job).toContain('packages/e2e/playwright-report');
    expect(job).toMatch(/permissions:\n\s+contents: read/);
  });
});

describe('e2e stays out of the sensors', () => {
  it('is a root script but not part of turbo tasks or verify', () => {
    const { scripts } = JSON.parse(read('package.json'));
    expect(scripts.e2e).toContain('@futmeet/e2e');
    const { tasks } = JSON.parse(read('turbo.json'));
    expect(Object.keys(tasks)).not.toContain('e2e');
    expect(read('packages/sensors/src/verify.mjs')).not.toMatch(/'e2e'/);
    const { scripts: pkg } = JSON.parse(read('packages/e2e/package.json'));
    expect(pkg.test).toBe('vitest run --passWithNoTests');
  });
});
