import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { createQueryWrapper } from '../../test/queryWrapper';
import * as leaguesApi from '../../api/leagues';
import { LeagueSharePanel } from './LeagueSharePanel';

vi.mock('../../api/leagues');

const renderPanel = async (token: string | null) => {
  vi.mocked(leaguesApi.fetchLeagueShare).mockResolvedValue({ token });
  const Wrapper = createQueryWrapper();
  const view = render(
    <Wrapper>
      <LeagueSharePanel leagueId="l1" />
    </Wrapper>
  );
  await screen.findByRole('heading', { name: 'Link para os jogadores' });
  await screen.findByRole('button', { name: token ? 'Copiar link' : 'Criar link' });
  return view;
};

describe('LeagueSharePanel accessibility', () => {
  it('has no violations while sharing is off', async () => {
    const { container } = await renderPanel(null);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no violations with a link', async () => {
    const { container } = await renderPanel('tok');
    expect(await axe(container)).toHaveNoViolations();
  });
});
