import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MatchCard } from './MatchCard';

describe('MatchCard accessibility', () => {
  it('has no violations', async () => {
    const { container } = render(
      <MatchCard>
        <p>Detalhes</p>
        <p>Vagas</p>
      </MatchCard>
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
