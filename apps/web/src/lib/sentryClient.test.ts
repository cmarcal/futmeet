import { describe, it, expect } from 'vitest';
import * as client from './sentryClient';

describe('sentryClient', () => {
  it('exposes only what the app uses from the SDK', () => {
    expect(Object.keys(client).sort()).toEqual(['captureException', 'init']);
  });

  it('exposes functions', () => {
    expect(typeof client.init).toBe('function');
    expect(typeof client.captureException).toBe('function');
  });
});
