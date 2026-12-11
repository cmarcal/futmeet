import { getConfig } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import viteConfig from '../../vite.config.ts?raw';

describe('web test setup', () => {
  it('waits up to 5 s for async queries before giving up', () => {
    expect(getConfig().asyncUtilTimeout).toBe(5000);
  });

  it('stubs scrolling, which jsdom does not implement', () => {
    expect(vi.isMockFunction(window.scrollTo)).toBe(true);
  });

  it('gives each test and hook 15 s', () => {
    expect(viteConfig).toContain('testTimeout: 15_000');
    expect(viteConfig).toContain('hookTimeout: 15_000');
  });
});
