import { describe, it, expect } from 'vitest';
import { queryClient } from './queryClient';

describe('queryClient', () => {
  it('uses the default query options from the api-tanstack-query skill', () => {
    const options = queryClient.getDefaultOptions().queries;
    expect(options?.staleTime).toBe(1000 * 60 * 5);
    expect(options?.retry).toBe(1);
    expect(options?.refetchOnWindowFocus).toBe(false);
  });
});
