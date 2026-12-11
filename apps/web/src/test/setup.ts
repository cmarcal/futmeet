import '@testing-library/jest-dom';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, expect, vi } from 'vitest';
import { toHaveNoViolations } from 'jest-axe';

expect.extend(toHaveNoViolations);

// findBy and waitFor give up after 1 s by default, which a loaded machine can miss.
configure({ asyncUtilTimeout: 5000 });

// jsdom does not implement scrolling: a spy lets pages scroll and tests check it.
window.scrollTo = vi.fn();

afterEach(() => {
  cleanup();
});
