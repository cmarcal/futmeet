import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });

// The node:sqlite adapter is the one place that opens a transaction: it implements D1's `batch`.
const ADAPTER = 'src/core/framework/d1/nodeSqlite.ts';

const runtimeSources = (): { file: string; text: string }[] =>
  sources(resolve(apiRoot, 'src'))
    .map((path) => ({
      file: relative(apiRoot, path).replaceAll('\\', '/'),
      text: readFileSync(path, 'utf8'),
    }))
    .filter(({ file }) => file !== ADAPTER);

describe('no Postgres, Knex or transaction code left in the API', () => {
  it('has no BEGIN, COMMIT, ROLLBACK or FOR UPDATE outside the D1 adapter', () => {
    const offenders = runtimeSources().filter(({ text }) =>
      /\b(BEGIN|COMMIT|ROLLBACK)\b|FOR UPDATE|withTransaction/.test(text)
    );
    expect(offenders.map(({ file }) => file)).toEqual([]);
  });

  it('imports neither pg nor knex', () => {
    const offenders = runtimeSources().filter(({ text }) =>
      /from ['"](pg|knex)['"]|require\(['"](pg|knex)['"]\)/.test(text)
    );
    expect(offenders.map(({ file }) => file)).toEqual([]);
  });

  it('does not depend on pg, @types/pg or knex, and has no db:* scripts', () => {
    const pkg = JSON.parse(readFileSync(resolve(apiRoot, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    const dependencies = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(dependencies.filter((name) => ['pg', '@types/pg', 'knex'].includes(name))).toEqual([]);
    expect(Object.keys(pkg.scripts).filter((name) => name.startsWith('db:'))).toEqual([]);
  });

  it('has none of the Knex files', () => {
    for (const path of [
      'knexfile.ts',
      'src/scripts',
      'src/migrations',
      'src/seeds',
      'src/core/framework/postgres',
    ]) {
      expect(existsSync(resolve(apiRoot, path)), path).toBe(false);
    }
  });
});
