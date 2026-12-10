import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import SharedLeaguePage from './SharedLeaguePage';

vi.mock('../../api/flags');
vi.mock('../../api/leagues');
vi.mock('../../api/auth');

describe('SharedLeaguePage accessibility', () => {
  it('has no violations with the stats', async () => {
    vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ league: true, 'league-scores': true });
    vi.mocked(leaguesApi.fetchSharedLeague).mockResolvedValue({
      league: { name: 'Pelada de quinta' },
      roundsHeld: 1,
      averages: [{ name: 'Ana', averageTenths: 90, rounds: 1 }],
      stats: [{ name: 'Ana', goals: 2, assists: 1, goalRounds: 1, assistRounds: 1, played: 1 }],
      bestOfWeek: { roundNumber: 1, names: ['Ana'], valueTenths: 90 },
    });
    const Wrapper = createQueryWrapper();
    const { container } = render(
      <Wrapper>
        <MemoryRouter initialEntries={['/shared/tok']}>
          <Routes>
            <Route path="/shared/:token" element={<SharedLeaguePage />} />
          </Routes>
        </MemoryRouter>
      </Wrapper>
    );
    await screen.findByRole('heading', { level: 1, name: 'Pelada de quinta' });
    expect(await axe(container)).toHaveNoViolations();
  });
});
