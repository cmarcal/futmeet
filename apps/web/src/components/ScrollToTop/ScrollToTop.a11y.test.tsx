import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { ScrollToTop } from './ScrollToTop';

describe('ScrollToTop accessibility', () => {
  it('adds nothing to the page, so it has no violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <ScrollToTop />
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
