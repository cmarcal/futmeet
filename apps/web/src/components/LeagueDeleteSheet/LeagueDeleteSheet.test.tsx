import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeagueDeleteSheet, type LeagueDeleteSheetProps } from './LeagueDeleteSheet';
import css from './LeagueDeleteSheet.module.css?raw';

const setup = (props: Partial<LeagueDeleteSheetProps> = {}) => {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <LeagueDeleteSheet
      open
      leagueName="Quinta"
      playerCount={12}
      roundCount={3}
      isPending={false}
      errorMessage={null}
      onConfirm={onConfirm}
      onClose={onClose}
      {...props}
    />
  );
  return { onConfirm, onClose, ...view };
};

describe('LeagueDeleteSheet', () => {
  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('names the league and lists what goes and what stays', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Excluir "Quinta"?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Esta ação é permanente e não pode ser desfeita.');
    expect(screen.getByText('Some junto')).toBeVisible();
    expect(screen.getByText('Os 12 jogadores da liga')).toBeVisible();
    expect(screen.getByText('As 3 rodadas e o histórico')).toBeVisible();
    expect(screen.getByText('As notas e as médias')).toBeVisible();
    expect(screen.getByText('Continua existindo')).toBeVisible();
    expect(
      screen.getByText('As salas das rodadas passadas (quem tem o link ainda abre)')
    ).toBeVisible();
  });

  it('uses the singular for one player and one round', () => {
    setup({ playerCount: 1, roundCount: 1 });
    expect(screen.getByText('O jogador da liga')).toBeVisible();
    expect(screen.getByText('A rodada e o histórico')).toBeVisible();
  });

  it('omits the rounds line and the staying group without rounds', () => {
    setup({ roundCount: 0 });
    expect(screen.queryByText(/rodadas? e o histórico/)).not.toBeInTheDocument();
    expect(screen.queryByText('Continua existindo')).not.toBeInTheDocument();
    expect(screen.getByText('As notas e as médias')).toBeVisible();
  });

  it('is on the pitch surface and focuses Cancelar', () => {
    const { baseElement } = setup();
    expect(baseElement.querySelector('[data-surface="pitch"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
  });

  it('confirms and cancels from the buttons, the scrim and Escape', async () => {
    const user = userEvent.setup();
    const { onConfirm, onClose, baseElement } = setup();
    await user.click(screen.getByRole('button', { name: 'Excluir liga' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.keyboard('{Escape}');
    await user.click(baseElement.querySelector('[aria-hidden="true"][class*="scrim"]') as Element);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('traps Tab between the two buttons', async () => {
    const user = userEvent.setup();
    setup();
    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    const del = screen.getByRole('button', { name: 'Excluir liga' });
    await user.tab();
    expect(del).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(del).toHaveFocus();
  });

  it('shows the error in an alert', () => {
    setup({ errorMessage: 'Algo deu errado.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Algo deu errado.');
  });

  it('disables both buttons and ignores close while pending', async () => {
    const user = userEvent.setup();
    const { onConfirm, onClose } = setup({ isPending: true });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Excluir liga' })).toBeDisabled();
    expect(screen.getByText('Excluindo…')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('returns focus to the opener when it closes', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const props = {
      leagueName: 'Quinta',
      playerCount: 2,
      roundCount: 0,
      isPending: false,
      errorMessage: null,
      onConfirm: vi.fn(),
      onClose: vi.fn(),
    };
    const { rerender } = render(<LeagueDeleteSheet open {...props} />);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    rerender(<LeagueDeleteSheet open={false} {...props} />);
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('keeps its styles on design tokens', () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/font-size:\s*\d/);
  });
});
