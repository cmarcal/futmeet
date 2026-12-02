import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { GameNotFound } from './GameNotFound';

describe('GameNotFound accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <MemoryRouter>
        <GameNotFound />
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
