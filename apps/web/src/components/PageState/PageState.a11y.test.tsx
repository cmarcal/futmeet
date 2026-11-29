import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { PageState } from './PageState';
import type { PageStateProps } from './PageState';
import { ApiError } from '../../api/client';

const check = async (props: PageStateProps) => {
  const { container } = render(
    <MemoryRouter>
      <PageState {...props} />
    </MemoryRouter>
  );
  expect(await axe(container)).toHaveNoViolations();
};

describe('PageState accessibility', () => {
  it('has no violations while loading', () => check({ isLoading: true, error: null }));

  it('has no violations on a generic error', () =>
    check({ isLoading: false, error: new ApiError(500, 'INTERNAL', 'boom') }));

  it('has no violations on a connection error', () =>
    check({ isLoading: false, error: new ApiError(0, 'NETWORK_ERROR', 'x') }));

  it('has no violations on not found', () =>
    check({ isLoading: false, error: new ApiError(404, 'GAME_NOT_FOUND', 'x'), subject: 'room' }));
});
