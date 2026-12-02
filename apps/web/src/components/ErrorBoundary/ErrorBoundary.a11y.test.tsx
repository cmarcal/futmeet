import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { ErrorBoundary } from './ErrorBoundary';

vi.mock('../../lib/sentry', () => ({ reportError: vi.fn() }));

const ThrowError = () => {
  throw new Error('Test error');
};

describe('ErrorBoundary accessibility', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should have no violations while rendering children', async () => {
    const { container } = render(
      <MemoryRouter>
        <ErrorBoundary>
          <main>Safe content</main>
        </ErrorBoundary>
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should have no violations on the error fallback', async () => {
    const { container } = render(
      <MemoryRouter>
        <ErrorBoundary>
          <ThrowError />
        </ErrorBoundary>
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
