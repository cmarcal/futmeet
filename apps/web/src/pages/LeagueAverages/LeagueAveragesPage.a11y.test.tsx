import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import LeagueAveragesPage from './LeagueAveragesPage';

vi.mock('../../api/auth');
vi.mock('../../api/flags');
vi.mock('../../api/leagues');

const renderPage = async () => {
  vi.mocked(flagsApi.fetchFlags).mockResolvedValue({
    auth: true,
    league: true,
    'league-scores': true,
  });
  vi.mocked(authApi.fetchMe).mockResolvedValue({ id: 'u1', name: 'Ana' });
  vi.mocked(leaguesApi.fetchLeague).mockResolvedValue({
    id: 'l1',
    name: 'Pelada de quinta',
    createdAt: '2026-12-01T10:00:00Z',
    details: {
      placeName: null,
      mapUrl: null,
      playTime: null,
      costPerPlayerCents: null,
      maxPlayers: null,
    },
    players: [{ id: 'p1', name: 'Lucas S.', kind: 'regular', role: null, position: 0 }],
  });
  vi.mocked(leaguesApi.fetchLeagueHistory).mockResolvedValue({
    rounds: [],
    averages: [{ playerId: 'p1', averageTenths: 85, rounds: 1 }],
  });
  const Wrapper = createQueryWrapper();
  const view = render(
    <Wrapper>
      <MemoryRouter initialEntries={['/leagues/l1/averages']}>
        <Routes>
          <Route path="/leagues/:leagueId/averages" element={<LeagueAveragesPage />} />
        </Routes>
      </MemoryRouter>
    </Wrapper>
  );
  await screen.findByText('Lucas S.');
  return view;
};

describe('LeagueAveragesPage accessibility', () => {
  it('has no violations with the ranking', async () => {
    const { container } = await renderPage();
    expect(await axe(container)).toHaveNoViolations();
  });
});
