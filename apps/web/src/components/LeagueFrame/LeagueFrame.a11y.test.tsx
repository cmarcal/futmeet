import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axe } from 'jest-axe';
import { LeagueFrame, BodySkeleton } from './LeagueFrame';

describe('LeagueFrame accessibility', () => {
  it('has no violations with a title, a custom back link and content', async () => {
    const { container } = render(
      <MemoryRouter>
        <LeagueFrame title="Pelada" subtitle="Sub" backTo="/leagues/l1" backText="Pelada">
          <p>conteúdo</p>
        </LeagueFrame>
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations while the title and body load', async () => {
    const { container } = render(
      <MemoryRouter>
        <LeagueFrame title={null} subtitle="">
          <BodySkeleton />
        </LeagueFrame>
      </MemoryRouter>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
