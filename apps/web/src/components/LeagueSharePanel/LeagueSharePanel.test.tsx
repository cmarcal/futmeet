import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createQueryWrapper } from '../../test/queryWrapper';
import { ApiError } from '../../api/client';
import * as leaguesApi from '../../api/leagues';
import * as clipboard from '../../utils/clipboard';
import { LeagueSharePanel, sharedLeagueUrl } from './LeagueSharePanel';

vi.mock('../../api/leagues');
vi.mock('../../utils/clipboard');

const api = vi.mocked(leaguesApi);
const copyText = vi.mocked(clipboard.copyText);

const renderPanel = () => {
  const Wrapper = createQueryWrapper();
  return render(
    <Wrapper>
      <LeagueSharePanel leagueId="l1" />
    </Wrapper>
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchLeagueShare.mockResolvedValue({ token: null });
  copyText.mockResolvedValue(true);
});

describe('sharedLeagueUrl', () => {
  it('points at the public page on the same origin', () => {
    expect(sharedLeagueUrl('tok')).toBe(`${window.location.origin}/shared/tok`);
  });
});

describe('LeagueSharePanel', () => {
  it('explains the link and offers to create one while sharing is off', async () => {
    renderPanel();
    expect(await screen.findByRole('heading', { name: 'Link para os jogadores' })).toBeVisible();
    expect(screen.getByText(/Quem tiver o link vê só as notas e as estatísticas/)).toBeVisible();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar link' })).toBeEnabled());
    expect(screen.queryByRole('textbox', { name: 'Link somente leitura' })).not.toBeInTheDocument();
  });

  it('keeps the explanation and the action in one spaced block, so the button never touches the text', async () => {
    renderPanel();
    const hint = await screen.findByText(/Quem tiver o link vê só as notas/);
    const button = screen.getByRole('button', { name: 'Criar link' });
    expect(button.parentElement).toBe(hint.parentElement);
    expect(button.parentElement?.className).toContain('list');
  });

  it('uses the compact buttons, the only size that puts a gap between the icon and the label', async () => {
    renderPanel();
    const button = await screen.findByRole('button', { name: 'Criar link' });
    expect(button.className).toContain('compact');
    expect(button.querySelector('svg')).not.toBeNull();
  });

  it('creates the link and shows it read-only', async () => {
    const user = userEvent.setup();
    api.enableLeagueShare.mockResolvedValue({ token: 'tok' });
    renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Criar link' }));
    const field = await screen.findByRole('textbox', { name: 'Link somente leitura' });
    expect(field).toHaveValue(sharedLeagueUrl('tok'));
    expect(field).toHaveAttribute('readonly');
    expect(api.enableLeagueShare).toHaveBeenCalledWith('l1');
    expect(screen.queryByRole('button', { name: 'Criar link' })).not.toBeInTheDocument();
  });

  it('shows an existing link on load', async () => {
    api.fetchLeagueShare.mockResolvedValue({ token: 'abc' });
    renderPanel();
    expect(await screen.findByRole('textbox', { name: 'Link somente leitura' })).toHaveValue(
      sharedLeagueUrl('abc')
    );
    expect(screen.getByRole('button', { name: 'Desativar link' })).toBeEnabled();
  });

  it('copies the link and says so, or says it could not', async () => {
    const user = userEvent.setup();
    api.fetchLeagueShare.mockResolvedValue({ token: 'abc' });
    renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Copiar link' }));
    expect(copyText).toHaveBeenCalledWith(sharedLeagueUrl('abc'));
    expect(await screen.findByText('Link copiado.')).toBeVisible();
    copyText.mockResolvedValue(false);
    await user.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(
      await screen.findByText('Não foi possível copiar. Selecione o link e copie.')
    ).toBeVisible();
  });

  it('warns that turning it off stops the link, then turns it off', async () => {
    const user = userEvent.setup();
    api.fetchLeagueShare.mockResolvedValue({ token: 'abc' });
    api.disableLeagueShare.mockResolvedValue(undefined);
    renderPanel();
    expect(
      await screen.findByText(
        'Ao desativar, este link para de funcionar. Ativar de novo cria outro.'
      )
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Desativar link' }));
    expect(await screen.findByRole('button', { name: 'Criar link' })).toBeVisible();
    expect(api.disableLeagueShare).toHaveBeenCalledWith('l1');
    expect(screen.queryByRole('textbox', { name: 'Link somente leitura' })).not.toBeInTheDocument();
  });

  it('selects the whole link when the field is focused', async () => {
    const user = userEvent.setup();
    api.fetchLeagueShare.mockResolvedValue({ token: 'abc' });
    renderPanel();
    const field = (await screen.findByRole('textbox', {
      name: 'Link somente leitura',
    })) as HTMLInputElement;
    await user.click(field);
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe(field.value.length);
  });

  it('shows the pending text and blocks a second click while creating', async () => {
    const user = userEvent.setup();
    api.enableLeagueShare.mockReturnValue(new Promise(() => {}));
    renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Criar link' }));
    expect(await screen.findByRole('button', { name: 'Criar link' })).toBeDisabled();
    expect(screen.getByText('Criando...')).toBeVisible();
  });

  it('shows an error from the server', async () => {
    const user = userEvent.setup();
    api.enableLeagueShare.mockRejectedValue(new ApiError(500, 'X', 'down'));
    renderPanel();
    await user.click(await screen.findByRole('button', { name: 'Criar link' }));
    expect(await screen.findByRole('alert')).toBeVisible();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar link' })).toBeEnabled());
  });
});
