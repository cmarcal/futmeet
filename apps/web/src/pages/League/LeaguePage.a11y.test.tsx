import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import LeaguePage from './LeaguePage';

vi.mock('../../api/auth');
vi.mock('../../api/flags');
vi.mock('../../api/leagues');

const renderPage = async () => {
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: true, league: true });
  vi.mocked(authApi.fetchMe).mockResolvedValue({ id: 'u1', name: 'Ana' });
  vi.mocked(leaguesApi.fetchLeague).mockResolvedValue({
    id: 'l1',
    name: 'Pelada de quinta',
    createdAt: '2026-12-01T10:00:00Z',
    details: {
      placeName: 'Arena Sul',
      mapUrl: 'https://maps.example/arena',
      playTime: '20:00',
      costPerPlayerCents: 2500,
      maxPlayers: 14,
    },
    players: [
      { id: 'p1', name: 'Lucas S.', kind: 'regular', role: 'goalkeeper', position: 0 },
      { id: 'p3', name: 'Fabio', kind: 'rotating', role: null, position: 1 },
    ],
  });
  vi.mocked(leaguesApi.fetchLeagueRounds).mockResolvedValue([
    { id: 'r1', number: 1, roomId: 'roomone', createdAt: '2026-12-01T20:00:00Z' },
  ]);
  const Wrapper = createQueryWrapper();
  const view = render(
    <Wrapper>
      <MemoryRouter initialEntries={['/leagues/l1']}>
        <Routes>
          <Route path="/leagues/:leagueId" element={<LeaguePage />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>
  );
  await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' });
  await screen.findByText(/Rodada de/);
  return view;
};

describe('LeaguePage accessibility', () => {
  it('has no violations on the page', async () => {
    const { container } = await renderPage();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations with the players accordion open', async () => {
    const user = userEvent.setup();
    const { container } = await renderPage();
    await user.click(screen.getByRole('button', { name: /^Jogadores/ }));
    expect(screen.getByRole('button', { name: /^Jogadores/ })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations with the details form and a position picker open', async () => {
    const user = userEvent.setup();
    const { container } = await renderPage();
    await user.click(screen.getByRole('button', { name: /^Jogadores/ }));
    await user.click(screen.getByRole('button', { name: 'Editar detalhes' }));
    await user.click(screen.getByRole('button', { name: 'Definir posição de Fabio' }));
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations with the Nova rodada sheet open', async () => {
    const user = userEvent.setup();
    const { baseElement } = await renderPage();
    await user.click(screen.getByRole('button', { name: 'Nova rodada' }));
    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
