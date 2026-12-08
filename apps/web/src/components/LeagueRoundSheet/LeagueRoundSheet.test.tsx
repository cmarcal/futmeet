import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeagueRoundSheet, type LeagueRoundSheetProps } from './LeagueRoundSheet';
import css from './LeagueRoundSheet.module.css?raw';

const rotating = [
  { id: 'p7', name: 'Fabio' },
  { id: 'p8', name: 'Gui' },
];

const setup = (props: Partial<LeagueRoundSheetProps> = {}) => {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <LeagueRoundSheet
      open
      rotatingPlayers={rotating}
      isPending={false}
      errorMessage={null}
      onConfirm={onConfirm}
      onClose={onClose}
      {...props}
    />
  );
  return { onConfirm, onClose, ...view };
};

describe('LeagueRoundSheet', () => {
  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the title, the text, the note and one checkbox per rotating player', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Nova rodada' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription(
      'Os fixos entram sozinhos. Marque quem do rotativo joga hoje.'
    );
    expect(screen.getAllByRole('checkbox').map((box) => box.parentElement?.textContent)).toEqual([
      'Fabio',
      'Gui',
    ]);
    expect(
      screen.getByText('Abre uma sala de espera comum. Quem recebe o link entra como sempre.')
    ).toBeInTheDocument();
  });

  it('says only the regulars join when there are no rotating players', () => {
    setup({ rotatingPlayers: [] });
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.getByText('Sem rotativos: só os fixos entram.')).toBeInTheDocument();
  });

  it('sends the ids of the checked players in list order', async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup();
    await user.click(screen.getByRole('checkbox', { name: 'Gui' }));
    await user.click(screen.getByRole('checkbox', { name: 'Fabio' }));
    await user.click(screen.getByRole('checkbox', { name: 'Fabio' }));
    await user.click(screen.getByRole('checkbox', { name: 'Fabio' }));
    await user.click(screen.getByRole('button', { name: 'Abrir sala da rodada' }));
    expect(onConfirm).toHaveBeenCalledWith(['p7', 'p8']);
  });

  it('sends an empty list when nobody is checked', async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup();
    await user.click(screen.getByRole('button', { name: 'Abrir sala da rodada' }));
    expect(onConfirm).toHaveBeenCalledWith([]);
  });

  it('shows a pending state and blocks every action', async () => {
    const user = userEvent.setup();
    const { onConfirm, onClose } = setup({ isPending: true });
    const confirm = screen.getByRole('button', { name: 'Abrir sala da rodada' });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveTextContent('Abrindo...');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Gui' })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows the error inside the sheet as an alert', () => {
    setup({ errorMessage: 'Ninguém na sala.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Ninguém na sala.');
  });

  it('closes with Cancelar, Escape and the scrim', async () => {
    const user = userEvent.setup();
    const { onClose, container } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.keyboard('{Escape}');
    await user.click(container.querySelector('[aria-hidden="true"]') as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('focuses Cancelar on open and keeps Tab inside the sheet', async () => {
    const user = userEvent.setup();
    setup();
    const cancel = screen.getByRole('button', { name: 'Cancelar' });
    expect(cancel).toHaveFocus();
    await user.tab();
    expect(screen.getAllByRole('checkbox')[0]).toHaveFocus();
    await user.tab({ shift: true });
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Abrir sala da rodada' })).toHaveFocus();
  });

  it('returns focus to the opener when it closes', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { rerender } = setup();
    rerender(
      <LeagueRoundSheet
        open={false}
        rotatingPlayers={rotating}
        isPending={false}
        errorMessage={null}
        onConfirm={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('adds only its own classes and uses tokens only', () => {
    expect(css).not.toContain('composes:');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/font-size:\s*\d/);
  });
});
