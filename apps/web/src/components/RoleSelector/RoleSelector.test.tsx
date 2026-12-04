import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RoleSelector } from './RoleSelector';
import css from './RoleSelector.module.css?raw';

describe('RoleSelector compact', () => {
  it('renders a radio group with the four roles', () => {
    render(<RoleSelector variant="compact" value={null} onChange={() => {}} ariaLabel="Posição" />);
    expect(screen.getByRole('radiogroup', { name: 'Posição' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Goleiro',
      'Defesa',
      'Meio',
      'Ataque',
    ]);
  });

  it('shows the three-letter tags in the row so four pills fit', () => {
    render(<RoleSelector variant="compact" value={null} onChange={() => {}} />);
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'GOL',
      'DEF',
      'MEI',
      'ATA',
    ]);
  });

  it('has no icons in the row, so four tags fit at 320px', () => {
    const { container } = render(
      <RoleSelector variant="compact" value={null} onChange={() => {}} />
    );
    expect(container.querySelector('svg')).toBeNull();
  });

  it('names the group from the element it points at', () => {
    render(
      <>
        <span id="lbl">Posição do jogador</span>
        <RoleSelector variant="compact" value={null} onChange={() => {}} labelledBy="lbl" />
      </>
    );
    expect(screen.getByRole('radiogroup', { name: 'Posição do jogador' })).toBeInTheDocument();
  });

  it('marks only the selected role as checked', () => {
    render(<RoleSelector variant="compact" value="midfielder" onChange={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Meio' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Defesa' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'Ataque' })).toHaveAttribute('aria-checked', 'false');
  });

  it('calls onChange with the tapped role', async () => {
    const onChange = vi.fn();
    render(<RoleSelector variant="compact" value={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Ataque' }));
    expect(onChange).toHaveBeenCalledWith('attacker');
  });

  it('selects a goalkeeper and clears it when tapped again', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <RoleSelector variant="compact" value={null} onChange={onChange} />
    );
    await userEvent.click(screen.getByRole('radio', { name: 'Goleiro' }));
    expect(onChange).toHaveBeenLastCalledWith('goalkeeper');
    rerender(<RoleSelector variant="compact" value="goalkeeper" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'Goleiro' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Goleiro' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('clears the role when the selected one is tapped again', async () => {
    const onChange = vi.fn();
    render(<RoleSelector variant="compact" value="defender" onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Defesa' }));
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it('keeps one tab stop: the selected role, or the first one', () => {
    const { rerender } = render(
      <RoleSelector variant="compact" value={null} onChange={() => {}} />
    );
    expect(screen.getAllByRole('radio').map((r) => r.tabIndex)).toEqual([0, -1, -1, -1]);
    rerender(<RoleSelector variant="compact" value="attacker" onChange={() => {}} />);
    expect(screen.getAllByRole('radio').map((r) => r.tabIndex)).toEqual([-1, -1, -1, 0]);
  });

  it('moves focus with the arrow keys and wraps around', async () => {
    const user = userEvent.setup();
    render(<RoleSelector variant="compact" value={null} onChange={() => {}} />);
    screen.getByRole('radio', { name: 'Defesa' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Meio' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Goleiro' })).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: 'Ataque' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('radio', { name: 'Goleiro' })).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('radio', { name: 'Ataque' })).toHaveFocus();
  });

  it('selects with Enter and Space', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<RoleSelector variant="compact" value={null} onChange={onChange} />);
    screen.getByRole('radio', { name: 'Meio' }).focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onChange).toHaveBeenNthCalledWith(1, 'midfielder');
    expect(onChange).toHaveBeenNthCalledWith(2, 'midfielder');
  });

  it('ignores other keys', async () => {
    const user = userEvent.setup();
    render(<RoleSelector variant="compact" value={null} onChange={() => {}} />);
    screen.getByRole('radio', { name: 'Defesa' }).focus();
    await user.keyboard('a');
    expect(screen.getByRole('radio', { name: 'Defesa' })).toHaveFocus();
  });

  it('does not call onChange when disabled', async () => {
    const onChange = vi.fn();
    render(<RoleSelector variant="compact" value={null} onChange={onChange} disabled />);
    await userEvent.click(screen.getByRole('radio', { name: 'Defesa' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('RoleSelector picker', () => {
  it('offers the four roles and Nenhuma', () => {
    render(<RoleSelector variant="picker" value={null} onChange={() => {}} ariaLabel="Posição" />);
    expect(screen.getAllByRole('radio').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Goleiro',
      'Defesa',
      'Meio',
      'Ataque',
      'Nenhuma',
    ]);
  });

  it('shows the full labels in the picker', () => {
    render(<RoleSelector variant="picker" value={null} onChange={() => {}} />);
    expect(screen.getAllByRole('radio').map((r) => r.textContent)).toEqual([
      'Goleiro',
      'Defesa',
      'Meio',
      'Ataque',
      'Nenhuma',
    ]);
  });

  it('shows an icon on every picker option', () => {
    const { container } = render(
      <RoleSelector variant="picker" value={null} onChange={() => {}} />
    );
    expect(container.querySelectorAll('svg')).toHaveLength(5);
  });

  it('checks Nenhuma when there is no role', () => {
    render(<RoleSelector variant="picker" value={null} onChange={() => {}} />);
    expect(screen.getByRole('radio', { name: 'Nenhuma' })).toHaveAttribute('aria-checked', 'true');
  });

  it('calls onChange with a role, and with null for Nenhuma', async () => {
    const onChange = vi.fn();
    render(<RoleSelector variant="picker" value="defender" onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Ataque' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Nenhuma' }));
    expect(onChange).toHaveBeenNthCalledWith(1, 'attacker');
    expect(onChange).toHaveBeenNthCalledWith(2, null);
  });

  it('selects the current role again without clearing it', async () => {
    const onChange = vi.fn();
    render(<RoleSelector variant="picker" value="defender" onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Defesa' }));
    expect(onChange).toHaveBeenCalledWith('defender');
  });

  it('calls onChange with goalkeeper from the picker', async () => {
    const onChange = vi.fn();
    render(<RoleSelector variant="picker" value={null} onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Goleiro' }));
    expect(onChange).toHaveBeenCalledWith('goalkeeper');
  });

  it('wraps focus from Nenhuma to the first role', async () => {
    const user = userEvent.setup();
    render(<RoleSelector variant="picker" value={null} onChange={() => {}} />);
    screen.getByRole('radio', { name: 'Nenhuma' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Goleiro' })).toHaveFocus();
  });
});

describe('RoleSelector styles', () => {
  it('does not use yellow, which is reserved for priority', () => {
    expect(css).not.toMatch(/priority|yellow/);
  });

  it('has no transition, so there is no motion to reduce', () => {
    expect(css).not.toMatch(/transition|animation/);
  });

  it('keeps the pill padding small so the labels fit at 320px', () => {
    expect(css).toMatch(/padding:\s*0 var\(--spacing-xs\)/);
  });
});
