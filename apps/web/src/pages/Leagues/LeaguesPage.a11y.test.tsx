import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { MemoryRouter } from 'react-router-dom';
import { createQueryWrapper } from '../../test/queryWrapper';
import * as authApi from '../../api/auth';
import * as flagsApi from '../../api/flags';
import * as leaguesApi from '../../api/leagues';
import LeaguesPage from './LeaguesPage';

vi.mock('../../api/auth');
vi.mock('../../api/flags');
vi.mock('../../api/leagues');

describe('LeaguesPage accessibility', () => {
  it('has no violations with leagues listed', async () => {
    vi.mocked(flagsApi.fetchFlags).mockResolvedValue({ auth: true, league: true });
    vi.mocked(authApi.fetchMe).mockResolvedValue({ id: 'u1', name: 'Ana' });
    vi.mocked(leaguesApi.fetchLeagues).mockResolvedValue([
      {
        id: 'l1',
        name: 'Quinta',
        createdAt: '2026-12-01T10:00:00Z',
        playerCount: 6,
        placeName: 'Arena Sul',
      },
    ]);
    const Wrapper = createQueryWrapper();
    const { container } = render(
      <Wrapper>
        <MemoryRouter>
          <LeaguesPage />
        </MemoryRouter>
      </Wrapper>
    );
    await screen.findByRole('link', { name: /Quinta/ });
    expect(await axe(container)).toHaveNoViolations();
  });
});
