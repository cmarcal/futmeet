import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { LeagueRoundSheet } from './LeagueRoundSheet';

const noop = () => {};

describe('LeagueRoundSheet accessibility', () => {
  it('has no violations with rotating players and an error', async () => {
    const { baseElement } = render(
      <LeagueRoundSheet
        open
        rotatingPlayers={[{ id: 'p7', name: 'Fabio' }]}
        isPending={false}
        errorMessage="Ninguém na sala."
        onConfirm={noop}
        onClose={noop}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('has no violations without rotating players', async () => {
    const { baseElement } = render(
      <LeagueRoundSheet
        open
        rotatingPlayers={[]}
        isPending={false}
        errorMessage={null}
        onConfirm={noop}
        onClose={noop}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
