import { describe, it, expect } from 'vitest';
import { QueryClient, type Query } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import {
  BACKOFF_STEPS,
  MAX_POLL_INTERVAL_MS,
  POLL_INTERVAL_MS,
  pollingOptions,
  queryClient,
  shouldRetry,
} from './queryClient';

describe('queryClient', () => {
  it('uses the default query options from the api-tanstack-query skill', () => {
    const options = queryClient.getDefaultOptions().queries;
    expect(options?.staleTime).toBe(1000 * 60 * 5);
    expect(options?.refetchOnWindowFocus).toBe(false);
    expect(options?.retry).toBe(shouldRetry);
  });
});

describe('shouldRetry', () => {
  it('retries an ordinary failure once', () => {
    expect(shouldRetry(0, new ApiError(500, 'INTERNAL_ERROR', 'x'))).toBe(true);
    expect(shouldRetry(1, new ApiError(500, 'INTERNAL_ERROR', 'x'))).toBe(false);
  });

  it('retries a network error once', () => {
    expect(shouldRetry(0, new ApiError(0, 'NETWORK_ERROR', 'x'))).toBe(true);
    expect(shouldRetry(0, new Error('boom'))).toBe(true);
  });

  it('never retries a 404 or 400 answer', () => {
    expect(shouldRetry(0, new ApiError(404, 'GAME_NOT_FOUND', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(404, 'ROOM_NOT_FOUND', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(400, 'VALIDATION_ERROR', 'x'))).toBe(false);
  });

  it('never retries a SERVICE_UNAVAILABLE answer', () => {
    expect(shouldRetry(0, new ApiError(503, 'SERVICE_UNAVAILABLE', 'x'))).toBe(false);
    expect(shouldRetry(0, new ApiError(503, 'D1_QUOTA_EXCEEDED', 'x'))).toBe(false);
  });
});

describe('pollingOptions', () => {
  const client = new QueryClient();
  const makeQuery = (key: string) =>
    client.getQueryCache().build(client, { queryKey: [key], queryFn: () => null as unknown });
  const setData = (query: ReturnType<typeof makeQuery>, data: unknown, at: number) => {
    query.setData(data, { updatedAt: at, manual: true });
  };
  const intervalOf = (options: ReturnType<typeof pollingOptions>, query: unknown) =>
    (options.refetchInterval as (q: Query) => number | false)(query as Query);

  it('defaults to 10 seconds and pauses in background tabs', () => {
    const options = pollingOptions();
    expect(POLL_INTERVAL_MS).toBe(10_000);
    expect(options.refetchIntervalInBackground).toBe(false);
    expect(options.refetchOnWindowFocus).toBe('always');
  });

  it('polls at the base interval until the data stops changing, then backs off', () => {
    const options = pollingOptions();
    const query = makeQuery('backoff');
    const data = { n: 1 };
    setData(query, data, 1);
    expect(intervalOf(options, query)).toBe(POLL_INTERVAL_MS);
    let at = 1;
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) {
      at += 1;
      setData(query, data, at);
      seen.push(intervalOf(options, query) as number);
    }
    expect(seen[0]).toBe(POLL_INTERVAL_MS);
    expect(seen[seen.length - 1]).toBe(MAX_POLL_INTERVAL_MS);
    expect(Math.max(...seen)).toBe(MAX_POLL_INTERVAL_MS);
    expect(BACKOFF_STEPS.length).toBeGreaterThan(1);
  });

  it('does not count the same fetch twice', () => {
    const options = pollingOptions();
    const query = makeQuery('same');
    setData(query, { n: 1 }, 5);
    for (let i = 0; i < 50; i++) expect(intervalOf(options, query)).toBe(POLL_INTERVAL_MS);
  });

  it('returns to the base interval when the data changes', () => {
    const options = pollingOptions();
    const query = makeQuery('reset');
    const data = { n: 1 };
    setData(query, data, 1);
    intervalOf(options, query);
    for (let at = 2; at < 40; at++) {
      setData(query, data, at);
      intervalOf(options, query);
    }
    setData(query, { n: 2 }, 100);
    expect(intervalOf(options, query)).toBe(POLL_INTERVAL_MS);
  });

  it('stops polling once the data is done', () => {
    const options = pollingOptions((data) => (data as { done: boolean }).done);
    const query = makeQuery('done');
    setData(query, { done: false }, 1);
    expect(intervalOf(options, query)).toBe(POLL_INTERVAL_MS);
    setData(query, { done: true }, 2);
    expect(intervalOf(options, query)).toBe(false);
  });

  it('waits the longest interval while the API answers SERVICE_UNAVAILABLE', () => {
    const options = pollingOptions();
    const query = makeQuery('quota');
    setData(query, { n: 1 }, 1);
    query.setState({ error: new ApiError(503, 'SERVICE_UNAVAILABLE', 'x'), status: 'error' });
    expect(intervalOf(options, query)).toBe(MAX_POLL_INTERVAL_MS);
  });

  it('waits the longest interval while the API answers D1_QUOTA_EXCEEDED', () => {
    const options = pollingOptions();
    const query = makeQuery('quota-code');
    setData(query, { n: 1 }, 1);
    query.setState({ error: new ApiError(503, 'D1_QUOTA_EXCEEDED', 'x'), status: 'error' });
    expect(intervalOf(options, query)).toBe(MAX_POLL_INTERVAL_MS);
  });
});
