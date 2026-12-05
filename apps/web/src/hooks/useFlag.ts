import { useFlagsQuery } from './api/flagHooks';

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
