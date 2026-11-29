import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Workers refuse code generation from strings (eval, new Function) at runtime. The bundle is built the way a
// deploy builds it (`wrangler deploy --dry-run`), then scanned, so a dependency that starts using it fails here
// instead of in production. `--assets` points at the output directory so the test does not need a built web app.

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const wranglerBin = resolve(apiRoot, '..', '..', 'node_modules', 'wrangler', 'bin', 'wrangler.js');

const CODEGEN = /(^|[^\w$.])eval\s*\(|\bnew\s+Function\s*\(|(^|[^\w$.])Function\s*\(\s*["'`]/;
const INDIRECT_EVAL = /\(\s*0\s*,\s*eval\s*\)\s*\(/;

/** Source lines that generate code from a string. Ignores comment-only lines. */
export const findCodegen = (source: string): string[] =>
  source
    .split('\n')
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .filter((line) => CODEGEN.test(line) || INDIRECT_EVAL.test(line))
    .map((line) => line.trim().slice(0, 160));

describe('findCodegen', () => {
  it('flags eval, indirect eval, new Function and Function()', () => {
    expect(findCodegen('const a = eval("1");')).toHaveLength(1);
    expect(findCodegen('const a = (0, eval)("1");')).toHaveLength(1);
    expect(findCodegen('const f = new Function("a", "return a");')).toHaveLength(1);
    expect(findCodegen('const f = Function("return this")();')).toHaveLength(1);
  });

  it('ignores comments and look-alike names', () => {
    expect(findCodegen('// uses eval( here')).toEqual([]);
    expect(findCodegen(' * new Function( in a doc comment')).toEqual([]);
    expect(findCodegen('const x = medieval(1); obj.eval(2); const y = isFunction(3);')).toEqual([]);
  });
});

describe('Worker bundle', () => {
  let outDir: string;
  let bundle: string;

  beforeAll(() => {
    outDir = mkdtempSync(join(tmpdir(), 'futmeet-bundle-'));
    execFileSync(
      process.execPath,
      [wranglerBin, 'deploy', '--dry-run', '--outdir', outDir, '--assets', outDir],
      {
        cwd: apiRoot,
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: 'true' },
        stdio: 'pipe',
      }
    );
    bundle = readFileSync(join(outDir, 'worker.js'), 'utf8');
  }, 180_000);

  afterAll(() => {
    rmSync(outDir, { recursive: true, force: true });
  });

  it('contains the app', () => {
    expect(bundle).toContain('/api/v1/rooms');
  });

  it('contains no eval or new Function code generation', () => {
    expect(findCodegen(bundle)).toEqual([]);
  });
});
