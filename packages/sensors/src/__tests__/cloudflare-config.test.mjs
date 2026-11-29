import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) =>
  readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const wrangler = read('apps/api/wrangler.toml');
const assets = wrangler.slice(
  wrangler.indexOf('\n[assets]'),
  wrangler.indexOf('\n[observability]')
);

describe('wrangler.toml assets binding', () => {
  it('serves the web build with a single-page-app fallback', () => {
    expect(assets).toContain('directory = "../web/dist"');
    expect(assets).toContain('binding = "ASSETS"');
    expect(assets).toContain('not_found_handling = "single-page-application"');
  });

  it('runs the Worker first only for the API, health and readiness paths', () => {
    expect(assets).toContain('run_worker_first = ["/api", "/api/*", "/health", "/ready"]');
  });

  it('declares assets once, at the top level, so every environment inherits them', () => {
    expect(wrangler.match(/^\[assets\]/gm)).toHaveLength(1);
    expect(wrangler).not.toMatch(/\[env\.[a-z]+\.assets\]/);
  });

  it('keeps preview and production environments with their own D1 database', () => {
    expect(wrangler).toContain('[[env.preview.d1_databases]]');
    expect(wrangler).toContain('[[env.production.d1_databases]]');
    expect(wrangler).toContain('database_name = "futmeet-preview"');
    expect(wrangler).toContain('database_name = "futmeet-production"');
  });
});

describe('web build for Cloudflare', () => {
  it('uses a same-origin API base in production builds', () => {
    const env = read('apps/web/.env.production');
    expect(env).toMatch(/^VITE_API_URL=$/m);
    expect(env).not.toMatch(/^VITE_API_URL=\S/m);
  });

  it('copies the cache header rules into the build through the public directory', () => {
    const headers = read('apps/web/public/_headers');
    expect(headers).toContain('Cache-Control: no-cache');
    expect(headers).toContain('/assets/*');
    expect(headers).toContain('immutable');
  });
});
