import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { axe } from 'jest-axe';
import { LeagueScoresForm } from './LeagueScoresForm';

const noop = () => {};
const rows = [
  { playerId: 'p1', name: 'Lucas S.', valueTenths: 80, goals: null, assists: null, editable: true },
  { playerId: 'p2', name: 'Ana', valueTenths: null, goals: null, assists: null, editable: true },
  { playerId: 'p4', name: 'Fabio', valueTenths: 60, goals: null, assists: null, editable: false },
];

// The page frame supplies the landmark, so the form is rendered inside one here.
const renderForm = (props: {
  isPending: boolean;
  errorMessage: string | null;
  readOnly?: boolean;
}) =>
  render(
    <main>
      <LeagueScoresForm rows={rows} onSave={noop} onClose={noop} {...props} />
    </main>
  );

describe('LeagueScoresForm accessibility', () => {
  it('has no violations with a server error', async () => {
    const { baseElement } = renderForm({ isPending: false, errorMessage: 'Algo deu errado.' });
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('has no violations while pending', async () => {
    const { baseElement } = renderForm({ isPending: true, errorMessage: null });
    expect(await axe(baseElement)).toHaveNoViolations();
  });

  it('has no violations when read-only', async () => {
    const { baseElement } = renderForm({ isPending: false, errorMessage: null, readOnly: true });
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
