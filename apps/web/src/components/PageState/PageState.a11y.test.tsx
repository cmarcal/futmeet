import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { PageState } from './PageState';
import { ApiError } from '../../api/client';

describe('PageState accessibility', () => {
  it('should have no violations while loading', async () => {
    const { container } = render(
      <MemoryRouter>
        <PageState isLoading error={null} />
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('should have no violations on error', async () => {
    const { container } = render(
      <MemoryRouter>
        <PageState isLoading={false} error={new ApiError(500, 'INTERNAL', 'boom')} />
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
