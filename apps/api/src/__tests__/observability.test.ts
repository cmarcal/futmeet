import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const apiRoot = resolve(import.meta.dirname, '../..');
const read = (path: string): string => readFileSync(resolve(apiRoot, path), 'utf8');

describe('observability setup', () => {
  it('enables Workers Logs without the duplicate invocation log', () => {
    const toml = read('wrangler.toml');
    expect(toml).toMatch(/\[observability\]\s+enabled = true/);
    expect(toml).toMatch(/\[observability\.logs\]\s+invocation_logs = false/);
  });

  it('has no pino or swagger dependency left', () => {
    const pkg = JSON.parse(read('package.json')) as Record<string, Record<string, string>>;
    const names = [
      ...Object.keys(pkg['dependencies'] ?? {}),
      ...Object.keys(pkg['devDependencies'] ?? {}),
    ];
    expect(names.filter((name) => /pino|swagger/.test(name))).toEqual([]);
  });

  it('no longer has the Fastify decorator or documentation modules', () => {
    expect(existsSync(resolve(apiRoot, 'src/core/decorator'))).toBe(false);
    expect(existsSync(resolve(apiRoot, 'src/core/documentation'))).toBe(false);
  });
});
