import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { PageNotFound } from './PageNotFound';

describe('PageNotFound accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <PageNotFound />
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
