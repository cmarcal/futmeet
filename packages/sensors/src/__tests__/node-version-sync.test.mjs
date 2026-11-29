import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');

const MINOR = /^(\d+)\.(\d+)$/;
const pinned = read('.nvmrc').trim();
const [, major, minor] = pinned.match(/^(\d+)(?:\.(\d+))?/);

const workflowVersions = (path) =>
  [...read(path).matchAll(/node-version: '([^']+)'/g)].map(([, version]) => version);
const ciVersions = [
  ...workflowVersions('.github/workflows/ci.yml'),
  ...workflowVersions('.github/workflows/deploy.yml'),
];

describe('Node version pin', () => {
  it('uses an even-numbered (LTS) major', () => {
    expect(Number(major) % 2).toBe(0);
  });

  it('pins every CI and deploy setup-node step to one minor version', () => {
    expect(ciVersions.length).toBeGreaterThan(0);
    ciVersions.forEach((version) => expect(version).toMatch(MINOR));
    expect(new Set(ciVersions).size).toBe(1);
  });

  it('declares engines in the root package.json for the same major and minor', () => {
    const { engines } = JSON.parse(read('package.json'));
    expect(engines.node).toBe(`>=${ciVersions[0]}.0 <${Number(major) + 1}`);
  });

  it('keeps .nvmrc on the same major as CI', () => {
    expect(ciVersions[0].startsWith(`${major}.`)).toBe(true);
    if (minor !== undefined) expect(pinned).toBe(ciVersions[0]);
  });

  it('keeps no Dockerfile that could drift from the pin', () => {
    expect(() => read('apps/api/Dockerfile')).toThrow();
  });
});
