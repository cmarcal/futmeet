import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MatchCard } from './MatchCard';
import css from './MatchCard.module.css?raw';

describe('MatchCard', () => {
  it('renders every part inside one card', () => {
    const { container } = render(
      <MatchCard>
        <p>Detalhes</p>
        <p>Vagas</p>
      </MatchCard>
    );
    expect(container.children).toHaveLength(1);
    expect(container.firstElementChild).toContainElement(screen.getByText('Detalhes'));
    expect(container.firstElementChild).toContainElement(screen.getByText('Vagas'));
  });

  it('draws the card once and a thin divider between the parts, from tokens only', () => {
    expect(css).toMatch(/[.]card [{][^}]*background-color: var[(]--color-surface[)]/);
    expect(css).toMatch(/[.]card [{][^}]*border: 1px solid var[(]--color-border-subtle[)]/);
    expect(css).toMatch(
      /[&] > [*] \+ [*] [{][^}]*box-shadow: inset 0 1px 0 var[(]--color-border-subtle[)]/
    );
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
