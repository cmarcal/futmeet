import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const modulesDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'modules');

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return entry === '__tests__' ? [] : sourceFiles(path);
    return path.endsWith('.ts') ? [path] : [];
  });

/** A room never knows about leagues (ADR 20261207-042): the dependency points from league to room only. */
describe('module boundaries', () => {
  it('finds the room sources it checks', () => {
    expect(sourceFiles(join(modulesDir, 'room')).length).toBeGreaterThan(5);
  });

  it.each(['room', 'game', 'flags', 'auth'])(
    'modules/%s does not import modules/league',
    (name) => {
      const offenders = sourceFiles(join(modulesDir, name)).filter((file) =>
        /modules\/league|\.\.\/league/.test(readFileSync(file, 'utf8'))
      );
      expect(offenders).toEqual([]);
    }
  );
});
