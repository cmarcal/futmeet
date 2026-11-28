import { describe, expect, it } from 'vitest';
import clientSource from '../api/client.ts?raw';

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
