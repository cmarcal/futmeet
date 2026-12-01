import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');

describe('shared package build before consumers', () => {
  it('exposes shared through dist files that only exist after a build', () => {
    const { exports } = JSON.parse(read('packages/shared/package.json'));
    Object.values(exports).forEach(({ import: target }) => expect(target).toMatch(/^\.\/dist\//));
  });

  it('builds workspace dependencies before turbo runs the tests', () => {
    const { tasks } = JSON.parse(read('turbo.json'));
    expect(tasks.test.dependsOn).toContain('^build');
  });

  it('builds workspace dependencies before turbo starts the dev servers', () => {
    const { tasks } = JSON.parse(read('turbo.json'));
    expect(tasks.dev.dependsOn).toContain('^build');
    expect(tasks.dev.persistent).toBe(true);
  });

  it('builds shared before booting the Worker in the smoke job', () => {
    const ci = read('.github/workflows/ci.yml');
    const job = ci.slice(ci.indexOf('  worker-smoke:'), ci.indexOf('  build:'));
    const build = job.indexOf('turbo run build --filter=@futmeet/shared');
    expect(build).toBeGreaterThan(-1);
    expect(build).toBeLessThan(job.indexOf('wrangler dev'));
  });
});
