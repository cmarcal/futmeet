import { describe, expect, it } from 'vitest';
import clientSource from '../api/client.ts?raw';
import rawHeaders from '../../public/_headers?raw';

// Checkouts with autocrlf turn the file into CRLF; the patterns below expect LF.
const headersFile = rawHeaders.replace(/\r\n/g, '\n');

const staticFiles = import.meta.glob('../../*', { query: '?raw', eager: true });
const hasFile = (name: string): boolean => Object.keys(staticFiles).some((k) => k.endsWith(name));

describe('web hosting contract', () => {
  it('ships no container or nginx files', () => {
    expect(hasFile('Dockerfile')).toBe(false);
    expect(hasFile('nginx.conf.template')).toBe(false);
  });

  it('reads the API origin from VITE_API_URL and sends credentials', () => {
    expect(clientSource).toContain('import.meta.env.VITE_API_URL');
    expect(clientSource).toContain("credentials: 'include'");
  });

  it('keeps the API key out of the client source', () => {
    expect(clientSource).not.toMatch(/x-api-key/i);
  });
});

describe('static asset cache headers', () => {
  it('does not cache the HTML shell for long', () => {
    expect(headersFile).toMatch(/^\/index\.html\r?\n\s+Cache-Control: no-cache\r?$/m);
    expect(headersFile).toMatch(/^\/\r?\n\s+Cache-Control: no-cache\r?$/m);
  });

  it('caches the hashed build output as immutable', () => {
    expect(headersFile).toMatch(
      /^\/assets\/\*\r?\n\s+Cache-Control: public, max-age=31536000, immutable\r?$/m
    );
  });
});
