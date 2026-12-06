import '@testing-library/jest-dom';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, expect } from 'vitest';
import { toHaveNoViolations } from 'jest-axe';

expect.extend(toHaveNoViolations);

// findBy and waitFor give up after 1 s by default, which a loaded machine can miss.
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
});
