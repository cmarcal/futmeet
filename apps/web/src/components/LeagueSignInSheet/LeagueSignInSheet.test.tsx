import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeagueSignInSheet } from './LeagueSignInSheet';
import css from './LeagueSignInSheet.module.css?raw';

const setup = (open = true) => {
  const onClose = vi.fn();
  const view = render(
    <LeagueSignInSheet open={open} signInHref="/api/v1/auth/start" onClose={onClose} />
  );
  return { onClose, ...view };
};

describe('LeagueSignInSheet', () => {
  it('renders nothing when closed', () => {
    setup(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the title, the description and the three points', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Crie a liga do seu grupo' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(
      'Uma liga guarda os jogadores fixos da sua pelada e o histórico das partidas, semana após semana. Cada rodada abre uma sala de espera comum.'
    );
    const items = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(items).toEqual([
      'Fixos e rotativos, só com nomes. Sem convites.',
      'Histórico das rodadas e, em breve, notas e médias dos jogadores.',
      'Quem só joga continua entrando pelo link, sem conta.',
    ]);
  });

  it('links "Entrar com Google" to the sign-in URL and focuses it', () => {
    setup();
    const link = screen.getByRole('link', { name: 'Entrar com Google' });
    expect(link).toHaveAttribute('href', '/api/v1/auth/start');
    expect(link).toHaveFocus();
  });

  it('closes from "Agora não"', async () => {
    const { onClose } = setup();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Agora não' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on Escape', async () => {
    const { onClose } = setup();
    await userEvent.setup().keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when the scrim is clicked', async () => {
    const { onClose, container } = setup();
    await userEvent.setup().click(container.querySelector('[aria-hidden="true"]') as Element);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab inside the dialog in both directions', async () => {
    setup();
    const user = userEvent.setup();
    const link = screen.getByRole('link', { name: 'Entrar com Google' });
    const close = screen.getByRole('button', { name: 'Agora não' });
    await user.tab();
    expect(close).toHaveFocus();
    await user.tab();
    expect(link).toHaveFocus();
    await user.tab({ shift: true });
    expect(close).toHaveFocus();
  });

  it('ignores other keys', async () => {
    const { onClose } = setup();
    await userEvent.setup().keyboard('a');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('returns focus to the opener when it closes', () => {
    const onClose = vi.fn();
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const view = render(<LeagueSignInSheet open signInHref="/x" onClose={onClose} />);
    view.rerender(<LeagueSignInSheet open={false} signInHref="/x" onClose={onClose} />);
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('uses the pitch surface so the sheet matches the dark Home page', () => {
    // Home is dark through its own tokens, so the sheet re-themes itself instead of reading the light ones.
    render(<LeagueSignInSheet open signInHref="/api/v1/auth/start" onClose={vi.fn()} />);
    expect(screen.getByRole('dialog').closest('[data-surface]')).toHaveAttribute(
      'data-surface',
      'pitch'
    );
  });

  it('slides up on the raised surface with a scrim', () => {
    expect(css).toMatch(/[.]panel [{][^}]*background-color: var[(]--color-surface-raised[)]/);
    expect(css).toMatch(/[.]scrim [{][^}]*background-color: var[(]--color-scrim[)]/);
  });
});
