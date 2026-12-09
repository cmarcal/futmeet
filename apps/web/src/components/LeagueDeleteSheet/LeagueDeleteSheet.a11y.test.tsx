import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { LeagueDeleteSheet } from './LeagueDeleteSheet';

const noop = () => {};

describe('LeagueDeleteSheet accessibility', () => {
  it('has no violations with rounds and an error', async () => {
    const { baseElement } = render(
      <LeagueDeleteSheet
        open
        leagueName="Quinta"
        playerCount={12}
        roundCount={3}
        isPending={false}
        errorMessage="Algo deu errado."
        onConfirm={noop}
        onClose={noop}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('has no violations while pending without rounds', async () => {
    const { baseElement } = render(
      <LeagueDeleteSheet
        open
        leagueName="Quinta"
        playerCount={1}
        roundCount={0}
        isPending
        errorMessage={null}
        onConfirm={noop}
        onClose={noop}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
