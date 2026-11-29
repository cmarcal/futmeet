// The slice of a TanStack mutation result that the action error banner needs.
export interface ErrorSource {
  error: Error | null;
  isError: boolean;
  reset: () => void;
}

export const firstMutationError = (mutations: readonly ErrorSource[]): Error | null =>
  mutations.find((mutation) => mutation.error)?.error ?? null;

/**
 * Starting an action must clear the banner left by an earlier failed action. The mutation that is
 * about to run resets itself; the others are reset here, and only when they hold an error.
 */
export const clearOtherErrors = (mutations: readonly ErrorSource[], current: ErrorSource): void => {
  for (const mutation of mutations) {
    if (mutation !== current && mutation.isError) mutation.reset();
  }
};
