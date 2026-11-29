import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { unstable_dev, unstable_readConfig } from 'wrangler';
import type { Unstable_DevWorker } from 'wrangler';

// Routing contract of the combined Worker (ADR 20261129-025): API paths run the Worker, every other path is
// answered by the assets layer, and an unknown path outside the API falls back to index.html.
// Local workerd serves the real `assets` settings of wrangler.toml, with a stub Worker in place of the app
// (it answers every request with a JSON 404) and a temporary assets directory in place of the web build.
// That keeps the test independent of a web build and shows which requests reach the Worker.

const wranglerToml = resolve(fileURLToPath(new URL('../..', import.meta.url)), 'wrangler.toml');
const INDEX_HTML = '<!doctype html><title>futmeet spa</title>';

let worker: Unstable_DevWorker;
let dir: string;

beforeAll(async () => {
  const real = unstable_readConfig({ config: wranglerToml });
  dir = mkdtempSync(join(tmpdir(), 'futmeet-assets-'));
  mkdirSync(join(dir, 'dist', 'assets'), { recursive: true });
  writeFileSync(join(dir, 'dist', 'index.html'), INDEX_HTML);
  writeFileSync(join(dir, 'dist', 'assets', 'app-abc123.js'), 'console.log("app");');
  writeFileSync(
    join(dir, 'stub.mjs'),
    'export default { fetch: () => new Response(JSON.stringify({ code: "NOT_FOUND" }), { status: 404, headers: { "content-type": "application/json" } }) };'
  );
  writeFileSync(
    join(dir, 'wrangler.json'),
    JSON.stringify({
      name: 'futmeet-assets-routing',
      main: 'stub.mjs',
      compatibility_date: real.compatibility_date,
      assets: { ...real.assets, directory: 'dist' },
    })
  );
  worker = await unstable_dev(join(dir, 'stub.mjs'), {
    config: join(dir, 'wrangler.json'),
    local: true,
    ip: '127.0.0.1',
    port: 0,
    logLevel: 'error',
    experimental: { disableExperimentalWarning: true, disableDevRegistry: true },
  });
}, 120_000);

afterAll(async () => {
  await worker?.stop();
  if (dir) rmSync(dir, { recursive: true, force: true });
});

const getText = async (path: string) => {
  const res = await worker.fetch(path);
  return { res, text: await res.text() };
};

describe('assets routing of the combined Worker', () => {
  it('serves index.html at the root', async () => {
    const { res, text } = await getText('/');
    expect(res.status).toBe(200);
    expect(text).toBe(INDEX_HTML);
  });

  it('falls back to index.html for a client route', async () => {
    const { res, text } = await getText('/rooms/xyz');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    expect(text).toBe(INDEX_HTML);
  });

  it('serves a built asset as is', async () => {
    const { res, text } = await getText('/assets/app-abc123.js');
    expect(res.status).toBe(200);
    expect(text).toContain('console.log');
  });

  it.each(['/api/v1/nope', '/api/nope', '/api/v1/rooms/xyz/unknown', '/api'])(
    'never answers %s with index.html',
    async (path) => {
      const { res, text } = await getText(path);
      expect(text).not.toContain('futmeet spa');
      expect(res.status).toBe(404);
      expect(res.headers.get('content-type')).toContain('application/json');
    }
  );

  it.each(['/health', '/ready'])('sends %s to the Worker', async (path) => {
    const { res, text } = await getText(path);
    expect(text).not.toContain('futmeet spa');
    expect(res.headers.get('content-type')).toContain('application/json');
  });
});
