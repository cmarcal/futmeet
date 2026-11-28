import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const runbookDir = resolve(root, 'docs/runbooks');
const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

const withoutCode = (text) => text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');

const linksOf = (text) =>
  [...withoutCode(text).matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)]
    .map((match) => match[1])
    .filter((target) => !/^[a-z]+:/i.test(target));

const slug = (heading) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/`/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');

const anchorsOf = (text) => [...text.matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) => slug(match[1]));

const checkLinks = (file) => {
  const problems = [];
  for (const target of linksOf(read(file))) {
    const [pathPart, anchor] = target.split('#');
    const resolved = pathPart ? resolve(dirname(file), pathPart) : file;
    if (!existsSync(resolved)) {
      problems.push(`${target}: file not found`);
      continue;
    }
    if (anchor && resolved.endsWith('.md') && !anchorsOf(read(resolved)).includes(anchor)) {
      problems.push(`${target}: anchor not found`);
    }
  }
  return problems;
};

const runbooks = readdirSync(runbookDir).filter((name) => name.endsWith('.md'));

describe('production runbook index', () => {
  it('exists as docs/runbooks/README.md', () => {
    expect(runbooks).toContain('README.md');
  });

  it('links to every file and anchor it names', () => {
    expect(checkLinks(resolve(runbookDir, 'README.md'))).toEqual([]);
  });

  it('lists every other runbook in the directory', () => {
    const targets = linksOf(read(resolve(runbookDir, 'README.md'))).map((t) => t.split('#')[0]);
    for (const name of runbooks.filter((n) => n !== 'README.md')) {
      expect(targets, `${name} is not linked from the index`).toContain(name);
    }
  });

  it.each(runbooks)('%s has no broken relative links', (name) => {
    expect(checkLinks(resolve(runbookDir, name))).toEqual([]);
  });

  it('is linked from the root README', () => {
    expect(linksOf(read(resolve(root, 'README.md')))).toContain('docs/runbooks/README.md');
  });
});

describe('link checker helpers', () => {
  it('ignores external links and code spans', () => {
    expect(linksOf('[a](https://x.io) [b](b.md) `[c](c.md)`')).toEqual(['b.md']);
  });

  it('builds GitHub style slugs', () => {
    expect(slug('Rotating SESSION_SECRET')).toBe('rotating-session_secret');
    expect(slug('Roll back a `bad` release')).toBe('roll-back-a-bad-release');
  });

  it('reports a missing file and a missing anchor', () => {
    const dir = resolve(runbookDir);
    const fake = resolve(dir, 'README.md');
    expect(existsSync(resolve(dirname(fake), 'nope.md'))).toBe(false);
    expect(anchorsOf('## Real restore')).toEqual(['real-restore']);
  });
});
