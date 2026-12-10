import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { LeagueScoresSheet } from './LeagueScoresSheet';

const noop = () => {};
const rows = [
  { playerId: 'p1', name: 'Lucas S.', valueTenths: 80, goals: null, assists: null, editable: true },
  { playerId: 'p2', name: 'Ana', valueTenths: null, goals: null, assists: null, editable: true },
  { playerId: 'p4', name: 'Fabio', valueTenths: 60, goals: null, assists: null, editable: false },
];

describe('LeagueScoresSheet accessibility', () => {
  it('has no violations with a server error', async () => {
    const { baseElement } = render(
      <LeagueScoresSheet
        open
        roundNumber={2}
        rows={rows}
        isPending={false}
        errorMessage="Algo deu errado."
        onSave={noop}
        onClose={noop}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('has no violations while pending', async () => {
    const { baseElement } = render(
      <LeagueScoresSheet
        open
        roundNumber={2}
        rows={rows}
        isPending
        errorMessage={null}
        onSave={noop}
        onClose={noop}
      />
    );
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
