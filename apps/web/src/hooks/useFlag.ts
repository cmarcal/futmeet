import { useQuery } from '@tanstack/react-query';
import { fetchFlags } from '../api/flags';

export const flagsKey = ['flags'] as const;

// Flags change by a script, not by users, so one load per page visit is enough.
const FLAGS_STALE_MS = 1000 * 60 * 10;

const useFlagsQuery = () =>
  useQuery({
    queryKey: flagsKey,
    queryFn: fetchFlags,
    staleTime: FLAGS_STALE_MS,
    retry: false,
    refetchOnWindowFocus: false,
  });

/**
 * State of one flag. `enabled` is true only when the flag came back true: a missing flag, a
 * request still loading and a failed request all give false, so the feature stays hidden.
 * Flag names are case sensitive.
 */
export const useFlagState = (name: string): { enabled: boolean; isLoading: boolean } => {
  const { data, isLoading } = useFlagsQuery();
  return { enabled: data?.[name] === true, isLoading };
};

export const useFlag = (name: string): boolean => useFlagState(name).enabled;
