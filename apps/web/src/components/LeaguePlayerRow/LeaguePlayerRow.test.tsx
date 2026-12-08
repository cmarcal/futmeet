import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { LeaguePlayer } from '@futmeet/shared/types';
import { LeaguePlayerRow, type LeaguePlayerRowProps } from './LeaguePlayerRow';

const ana: LeaguePlayer = { id: 'p1', name: 'Ana', kind: 'regular', role: 'defender', position: 0 };

const setup = (props: Partial<LeaguePlayerRowProps> = {}) => {
  const handlers = {
    onPickerOpenChange: vi.fn(),
    onSetRole: vi.fn(),
    onToggleKind: vi.fn(),
    onRemove: vi.fn(),
  };
  render(
    <ul>
      <LeaguePlayerRow player={ana} pickerOpen={false} {...handlers} {...props} />
    </ul>
  );
  return handlers;
};

describe('LeaguePlayerRow', () => {
  it('shows the name, the fixo tag and the position chip', () => {
    setup();
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Fixo')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Posição de Ana: Defesa. Alterar' })
    ).toHaveTextContent('DEFDefesa');
  });

  it('shows a dashed "Sem posição" chip when there is no role', () => {
    setup({ player: { ...ana, role: null } });
    expect(screen.getByRole('button', { name: 'Definir posição de Ana' })).toHaveTextContent(
      'Sem posição'
    );
  });

  it('labels a rotating player and offers to make them fixo', async () => {
    const user = userEvent.setup();
    const { onToggleKind } = setup({ player: { ...ana, kind: 'rotating' } });
    expect(screen.getByText('Rotativo')).toBeInTheDocument();
    const swap = screen.getByRole('button', { name: 'Tornar Ana fixo' });
    expect(swap).toHaveAttribute('title', 'Tornar Ana fixo');
    await user.click(swap);
    expect(onToggleKind).toHaveBeenCalledWith({ ...ana, kind: 'rotating' });
  });

  it('offers to make a fixo rotativo', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Tornar Ana rotativo' })).toBeInTheDocument();
  });

  it('removes the player', async () => {
    const user = userEvent.setup();
    const { onRemove } = setup();
    await user.click(screen.getByRole('button', { name: 'Remover Ana' }));
    expect(onRemove).toHaveBeenCalledWith('p1');
  });

  it('asks to open the picker from the chip', async () => {
    const user = userEvent.setup();
    const { onPickerOpenChange } = setup();
    const chip = screen.getByRole('button', { name: /Posição de Ana/ });
    expect(chip).toHaveAttribute('aria-expanded', 'false');
    await user.click(chip);
    expect(onPickerOpenChange).toHaveBeenCalledWith('p1', true);
  });

  it('sets the chosen role and closes the picker', async () => {
    const user = userEvent.setup();
    const { onSetRole, onPickerOpenChange } = setup({ pickerOpen: true });
    expect(screen.getByRole('button', { name: /Posição de Ana/ })).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    await user.click(screen.getByRole('radio', { name: 'Ataque' }));
    expect(onSetRole).toHaveBeenCalledWith('p1', 'attacker');
    expect(onPickerOpenChange).toHaveBeenCalledWith('p1', false);
  });

  it('sends null for "Nenhuma"', async () => {
    const user = userEvent.setup();
    const { onSetRole } = setup({ pickerOpen: true });
    await user.click(screen.getByRole('radio', { name: 'Nenhuma' }));
    expect(onSetRole).toHaveBeenCalledWith('p1', null);
  });

  it('closes the picker with Escape on the chip', async () => {
    const user = userEvent.setup();
    const { onPickerOpenChange } = setup({ pickerOpen: true });
    screen.getByRole('button', { name: /Posição de Ana/ }).focus();
    await user.keyboard('{Escape}');
    expect(onPickerOpenChange).toHaveBeenCalledWith('p1', false);
  });

  it('does not render the picker while closed', () => {
    setup();
    expect(screen.queryByRole('radiogroup')).not.toBeInTheDocument();
  });
});
