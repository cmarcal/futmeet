import { QueryClient, type Query } from '@tanstack/react-query';
import { ApiError } from '../api/client';

// How long a player added in another tab takes to show up: at most this while people are active.
export const POLL_INTERVAL_MS = 10_000;
// After a long quiet stretch the interval grows to this. A visible tab refetches at once anyway.
export const MAX_POLL_INTERVAL_MS = 30_000;

// Consecutive unchanged polls needed before each longer interval (10 s, 20 s, 30 s).
export const BACKOFF_STEPS = [0, 6, 18] as const;
const INTERVALS = [POLL_INTERVAL_MS, POLL_INTERVAL_MS * 2, MAX_POLL_INTERVAL_MS] as const;

export const isServiceUnavailable = (error: unknown): boolean =>
  error instanceof ApiError &&
  (error.code === 'SERVICE_UNAVAILABLE' || error.code === 'D1_QUOTA_EXCEEDED');

// A 404 or 400 answer is final: the same request cannot succeed, and retrying only delays the
// not-found page behind a skeleton.
export const isFinalClientError = (error: unknown): boolean =>
  error instanceof ApiError && (error.status === 404 || error.status === 400);

// One retry for network errors and 5xx. A SERVICE_UNAVAILABLE or D1_QUOTA_EXCEEDED answer means D1
// refuses queries (overload or the free daily limit), so a retry would only add load.
export const shouldRetry = (failureCount: number, error: unknown): boolean =>
  failureCount < 1 && !isServiceUnavailable(error) && !isFinalClientError(error);

interface PollState {
  updatedAt: number;
  data: unknown;
  unchanged: number;
}

const polls = new WeakMap<object, PollState>();

const intervalFor = (unchanged: number): number => {
  let interval: number = INTERVALS[0];
  BACKOFF_STEPS.forEach((from, index) => {
    if (unchanged >= from) interval = INTERVALS[index] ?? interval;
  });
  return interval;
};

/**
 * Polling rules for a server-state query: a steady interval that backs off while nothing changes,
 * no polling in hidden tabs, a refetch when the tab becomes visible, and no polling once `isDone`
 * says the data is final.
 */
export const pollingOptions = <TData>(isDone?: (data: TData) => boolean) => ({
  refetchInterval: (query: Query<TData>): number | false => {
    const { data, dataUpdatedAt, error } = query.state;
    if (data !== undefined && isDone?.(data)) return false;
    if (isServiceUnavailable(error)) return MAX_POLL_INTERVAL_MS;

    const known = polls.get(query);
    if (!known) {
      polls.set(query, { updatedAt: dataUpdatedAt, data, unchanged: 0 });
      return POLL_INTERVAL_MS;
    }
    if (known.updatedAt !== dataUpdatedAt) {
      known.unchanged = known.data === data ? known.unchanged + 1 : 0;
      known.updatedAt = dataUpdatedAt;
      known.data = data;
    }
    return intervalFor(known.unchanged);
  },
  refetchIntervalInBackground: false,
  refetchOnWindowFocus: 'always' as const,
});

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 1000 * 60 * 5, retry: shouldRetry, refetchOnWindowFocus: false },
  },
});
