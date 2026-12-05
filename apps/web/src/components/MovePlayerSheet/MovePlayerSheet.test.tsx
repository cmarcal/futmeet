import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MovePlayerSheet, ORDER_LEGEND, waitlistLegend } from './MovePlayerSheet';

const setup = (props: Partial<React.ComponentProps<typeof MovePlayerSheet>> = {}) => {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  const view = render(
    <MovePlayerSheet
      open
      name="Ana"
      position={3}
      total={9}
      onSelect={onSelect}
      onClose={onClose}
      {...props}
    />
  );
  return { onSelect, onClose, ...view };
};

describe('MovePlayerSheet', () => {
  it('renders nothing when closed', () => {
    setup({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is a modal dialog titled with the player and the current position', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: 'Mover Ana' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Posição atual: 3 de 9');
  });

  it('moves the focus into the dialog and returns it to the opener on close', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    opener.focus();
    const { rerender } = render(
      <MovePlayerSheet
        open
        name="Ana"
        position={3}
        total={9}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByRole('dialog')).toHaveFocus();
    rerender(
      <MovePlayerSheet
        open={false}
        name="Ana"
        position={3}
        total={9}
        onSelect={vi.fn()}
        onClose={vi.fn()}
      />
    );
    expect(opener).toHaveFocus();
    opener.remove();
  });

  it('closes on Escape, on the scrim and on the close button', async () => {
    const user = userEvent.setup();
    const { onClose, container } = setup();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(container.querySelector('[aria-hidden="true"][class*="scrim"]') as Element);
    expect(onClose).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('traps Tab inside the dialog in both directions', async () => {
    const user = userEvent.setup();
    setup();
    const close = screen.getByRole('button', { name: 'Fechar' });
    close.focus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Primeiro' })).toHaveFocus();
    await user.tab({ shift: true });
    expect(close).toHaveFocus();
  });

  it('wraps Shift+Tab from the dialog itself to the last button', async () => {
    const user = userEvent.setup();
    setup();
    expect(screen.getByRole('dialog')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
  });

  it('offers four quick moves with their targets', async () => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.click(screen.getByRole('button', { name: 'Primeiro' }));
    await user.click(screen.getByRole('button', { name: 'Subir 1' }));
    await user.click(screen.getByRole('button', { name: 'Descer 1' }));
    await user.click(screen.getByRole('button', { name: 'Último' }));
    expect(onSelect.mock.calls.map(([index]) => index)).toEqual([0, 1, 3, 8]);
  });

  it('disables the quick moves that change nothing', () => {
    setup({ position: 1 });
    expect(screen.getByRole('button', { name: 'Primeiro' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Subir 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descer 1' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Último' })).toBeEnabled();
  });

  it('shows a grid of positions with the current one disabled and marked', () => {
    setup();
    const grid = screen.getByRole('group', { name: 'Escolher posição' });
    expect(within(grid).getAllByRole('button')).toHaveLength(9);
    const current = within(grid).getByRole('button', { name: 'Posição atual, 3' });
    expect(current).toBeDisabled();
    expect(current).toHaveAttribute('aria-current', 'true');
  });

  it('selects the zero-based index of the chosen position', async () => {
    const user = userEvent.setup();
    const { onSelect } = setup();
    await user.click(screen.getByRole('button', { name: 'Mover para a posição 9' }));
    expect(onSelect).toHaveBeenCalledWith(8);
  });

  it('marks positions above the vagas as waitlist and explains it', () => {
    setup({ capacity: 6 });
    expect(screen.getByRole('button', { name: 'Mover para a posição 6' })).toHaveAttribute(
      'data-waitlist',
      'false'
    );
    expect(
      screen.getByRole('button', { name: 'Mover para a posição 7, lista de espera' })
    ).toHaveAttribute('data-waitlist', 'true');
    expect(screen.getByText(waitlistLegend(6))).toBeInTheDocument();
    expect(waitlistLegend(6)).toBe(
      'Posições tracejadas ficam na lista de espera (acima de 6 vagas).'
    );
  });

  it('shows the order legend without a limit', () => {
    setup();
    expect(screen.getByText(ORDER_LEGEND)).toBeInTheDocument();
    expect(ORDER_LEGEND).toBe('A posição define a ordem da lista antes do sorteio.');
  });

  it('shows the order legend when every position fits in the vagas', () => {
    setup({ capacity: 12 });
    expect(screen.getByText(ORDER_LEGEND)).toBeInTheDocument();
  });
});
