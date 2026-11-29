import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) => readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8');

const MINOR = /^(\d+)\.(\d+)$/;
const pinned = read('.nvmrc').trim();
const [, major, minor] = pinned.match(/^(\d+)(?:\.(\d+))?/);

const dockerBases = ['apps/api/Dockerfile'].flatMap((path) =>
  [...read(path).matchAll(/^FROM node:(\S+?)-alpine/gm)].map(([, tag]) => ({ path, tag }))
);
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

  it('pins every Dockerfile stage to one minor version', () => {
    expect(dockerBases.length).toBeGreaterThan(0);
    dockerBases.forEach(({ tag }) => expect(tag).toMatch(MINOR));
    expect(new Set(dockerBases.map(({ tag }) => tag)).size).toBe(1);
  });

  it('pins every CI and deploy setup-node step to the Dockerfile version', () => {
    expect(ciVersions.length).toBeGreaterThan(0);
    expect(new Set(ciVersions)).toEqual(new Set([dockerBases[0].tag]));
  });

  it('declares engines in the root package.json for the same major and minor', () => {
    const { engines } = JSON.parse(read('package.json'));
    expect(engines.node).toBe(`>=${dockerBases[0].tag}.0 <${Number(major) + 1}`);
  });

  it('keeps .nvmrc on the same major as the Dockerfiles', () => {
    expect(dockerBases[0].tag.startsWith(`${major}.`)).toBe(true);
    if (minor !== undefined) expect(pinned).toBe(dockerBases[0].tag);
  });
});
