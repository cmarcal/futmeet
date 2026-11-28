import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (relative: string): string => readFileSync(resolve(apiRoot, relative), 'utf8');

const exampleVars = (): string[] =>
  read('.env.example')
    .split(/\r?\n/)
    .map((line) => /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1])
    .filter((name): name is string => name !== undefined);

const documentedVars = (): string[] =>
  [...read('README.md').matchAll(/^\| `([A-Z][A-Z0-9_]*)` \|/gm)].map(
    (match) => match[1] as string
  );

describe('environment variable docs', () => {
  it('documents every variable in .env.example in the README table', () => {
    expect(documentedVars().sort()).toEqual(exampleVars().sort());
  });

  it('lists each variable once', () => {
    const names = documentedVars();
    expect(new Set(names).size).toBe(names.length);
  });

  it('keeps the placeholder API_KEY out of the README', () => {
    expect(read('README.md')).not.toContain('change-me-in-production');
  });
});
