import { describe, expect, it } from 'vitest';
import dockerfile from '../../Dockerfile?raw';
import nginx from '../../nginx.conf.template?raw';
import clientSource from '../api/client.ts?raw';

describe('web production hosting contract', () => {
  it('falls back to index.html so deep links load', () => {
    expect(nginx).toMatch(/location \/ \{[^}]*try_files \$uri \$uri\/ \/index\.html;/);
  });

  it('proxies the API prefix the client calls, same-origin', () => {
    expect(clientSource).toContain("const BASE_PATH = '/api/v1';");
    expect(nginx).toContain('location /api/ {');
    expect(nginx).toContain('proxy_pass ${API_UPSTREAM};');
  });

  it('injects the API key server-side only', () => {
    expect(nginx).toContain('proxy_set_header x-api-key ${API_KEY};');
    expect(dockerfile).not.toMatch(/API_KEY/);
  });

  it('overwrites X-Forwarded-For so rate limiting cannot be spoofed', () => {
    expect(nginx).toContain('proxy_set_header X-Forwarded-For $remote_addr;');
    expect(nginx).not.toContain('$proxy_add_x_forwarded_for');
  });

  it('caches hashed assets long and index.html never', () => {
    expect(nginx).toMatch(/location \/assets\/ \{[^}]*immutable/);
    expect(nginx).toMatch(/location \/ \{[^}]*Cache-Control "no-cache"/);
  });

  it('compresses text assets', () => {
    expect(nginx).toContain('gzip on;');
    expect(nginx).toMatch(/gzip_types [^;]*application\/javascript/);
  });

  it('builds the SPA and serves it from the nginx templates entrypoint', () => {
    expect(dockerfile).toContain('npm run build');
    expect(dockerfile).toContain('/etc/nginx/templates/default.conf.template');
    expect(dockerfile).toContain('/usr/share/nginx/html');
  });
});
