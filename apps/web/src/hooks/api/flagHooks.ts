import { useQuery } from '@tanstack/react-query';
import { fetchFlags } from '../../api/flags';

export const flagsKey = ['flags'] as const;

// Flags change by a script, not by users, so one load per page visit is enough.
const FLAGS_STALE_MS = 1000 * 60 * 10;

export const useFlagsQuery = () =>
  useQuery({
    queryKey: flagsKey,
    queryFn: fetchFlags,
    staleTime: FLAGS_STALE_MS,
    retry: false,
    refetchOnWindowFocus: false,
  });
