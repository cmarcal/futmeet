import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlayerCard } from './PlayerCard';
import type { Player } from '../../types';
import styles from './PlayerCard.module.css';
import css from './PlayerCard.module.css?raw';

const createPlayer = (id: string, name: string, priority = false): Player => ({
  id,
  name,
  timestamp: new Date(),
  priority,
});

describe('PlayerCard', () => {
  it('should render player name', () => {
    const player = createPlayer('1', 'John Doe');
    render(<PlayerCard player={player} index={0} />);
    expect(screen.getByText('John Doe')).toBeInTheDocument();
  });

  it('should display order number', () => {
    const player = createPlayer('1', 'Player 1');
    render(<PlayerCard player={player} index={2} />);
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('should show priority button with active state when player has priority', () => {
    const player = createPlayer('1', 'Priority Player', true);
    render(<PlayerCard player={player} index={0} onTogglePriority={() => {}} />);
    const priorityButton = screen.getByLabelText('Remover prioridade');
    expect(priorityButton).toBeInTheDocument();
    expect(priorityButton).toHaveAttribute('aria-pressed', 'true');
  });

  it('should show priority button with inactive state when player does not have priority', () => {
    const player = createPlayer('1', 'Regular Player', false);
    render(<PlayerCard player={player} index={0} onTogglePriority={() => {}} />);
    const priorityButton = screen.getByLabelText('Marcar como prioridade');
    expect(priorityButton).toBeInTheDocument();
    expect(priorityButton).toHaveAttribute('aria-pressed', 'false');
  });

  it('should call onTogglePriority when priority button is clicked', async () => {
    const player = createPlayer('1', 'Player 1');
    const handleTogglePriority = vi.fn();
    const user = userEvent.setup();

    render(<PlayerCard player={player} index={0} onTogglePriority={handleTogglePriority} />);
    await user.click(screen.getByLabelText('Marcar como prioridade'));

    expect(handleTogglePriority).toHaveBeenCalledWith('1');
  });

  it('should call onRemove when remove button is clicked', async () => {
    const player = createPlayer('1', 'Player 1');
    const handleRemove = vi.fn();
    const user = userEvent.setup();

    render(<PlayerCard player={player} index={0} onRemove={handleRemove} />);
    await user.click(screen.getByLabelText('Remover Player 1'));

    expect(handleRemove).toHaveBeenCalledWith('1');
  });

  it('should not show actions when showActions is false', () => {
    const player = createPlayer('1', 'Player 1');
    render(<PlayerCard player={player} index={0} showActions={false} />);
    expect(screen.queryByLabelText('Marcar como prioridade')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Remover Player 1')).not.toBeInTheDocument();
  });

  it('should show notes as secondary text when provided', () => {
    const player: Player = { ...createPlayer('1', 'Player 1'), notes: 'Goleiro' };
    render(<PlayerCard player={player} index={0} />);
    expect(screen.getByText('Goleiro')).toHaveClass(styles.notes);
  });

  it('should not render a notes element without notes', () => {
    const { container } = render(<PlayerCard player={createPlayer('1', 'Player 1')} index={0} />);
    expect(container.querySelector(`.${styles.notes}`)).toBeNull();
  });

  describe('priority treatment', () => {
    it('should mark the row and show a badge with hidden text for priority players', () => {
      const { container } = render(
        <PlayerCard player={createPlayer('1', 'Ana', true)} index={0} />
      );
      expect(container.firstElementChild).toHaveAttribute('data-priority', 'true');
      const label = screen.getByText('Prioridade');
      expect(label).toHaveClass(styles.srOnly);
      expect(container.querySelector(`.${styles.priorityBadge}`)).toContainElement(label);
    });

    it('should render a calm row without badge for regular players', () => {
      const { container } = render(<PlayerCard player={createPlayer('1', 'Ana')} index={0} />);
      expect(container.firstElementChild).toHaveAttribute('data-priority', 'false');
      expect(screen.queryByText('Prioridade')).not.toBeInTheDocument();
      expect(container.querySelector(`.${styles.priorityBadge}`)).toBeNull();
    });

    it('should keep the toggle pressed state and active class in sync', () => {
      render(
        <PlayerCard player={createPlayer('1', 'Ana', true)} index={0} onTogglePriority={() => {}} />
      );
      const toggle = screen.getByLabelText('Remover prioridade');
      expect(toggle).toHaveAttribute('aria-pressed', 'true');
      expect(toggle).toHaveClass(styles.priorityButtonActive);
    });
  });

  describe('pitch surface', () => {
    it('keeps priority rows aligned with the others on the pitch surface', () => {
      expect(css).toContain(":global([data-surface='pitch']) .priorityBadge");
      expect(css).toMatch(
        /:global\(\[data-surface='pitch'\]\) \.card\[data-priority='true'\] \{[^}]*border-left-width: 1px/
      );
    });
  });

  describe('soft priority styling', () => {
    it('should use a light tint and amber ink, never the solid yellow, on the toggle', () => {
      const block = css.slice(
        css.indexOf('.priorityButtonActive'),
        css.indexOf('@media (prefers-reduced-motion')
      );
      expect(block).toContain('var(--color-priority-tint)');
      expect(block).toContain('var(--color-priority-ink)');
      expect(block).not.toMatch(/var\(--color-priority\)/);
    });

    it('should fill the star of an active toggle and outline an inactive one', () => {
      const { rerender } = render(
        <PlayerCard player={createPlayer('1', 'Ana', true)} index={0} onTogglePriority={() => {}} />
      );
      expect(screen.getByLabelText('Remover prioridade').querySelector('svg')).toHaveAttribute(
        'fill',
        'currentColor'
      );
      rerender(
        <PlayerCard player={createPlayer('1', 'Ana')} index={0} onTogglePriority={() => {}} />
      );
      expect(screen.getByLabelText('Marcar como prioridade').querySelector('svg')).toHaveAttribute(
        'fill',
        'none'
      );
    });

    it('should keep a 44px tap area on compact buttons through a pseudo element', () => {
      expect(css).toMatch(/\.priorityButton,\s*\.removeButton \{[^}]*width: 36px;/);
      expect(css).toMatch(/&::before \{[^}]*inset: -4px;/);
    });
  });

  describe('long names', () => {
    it('should clamp the name to two lines and wrap unbroken strings', () => {
      const block = css.slice(css.indexOf('.name {'), css.indexOf('.notes {'));
      expect(block).toContain('-webkit-line-clamp: 2');
      expect(block).toContain('overflow-wrap: anywhere');
      expect(block).toContain('word-break: break-word');
    });

    it('should keep the name column shrinkable and the actions fixed', () => {
      expect(css).toMatch(/\.content \{[^}]*flex: 1 1 auto;[^}]*min-width: 0;/);
      expect(css).toMatch(/\.actions \{[^}]*flex: 0 0 auto;/);
    });

    it('should expose a 50 character unbroken name and emoji names in title', () => {
      const unbroken = 'a'.repeat(50);
      const emoji = 'Joao ⚽😀 Silva';
      render(<PlayerCard player={createPlayer('1', unbroken)} index={0} />);
      render(<PlayerCard player={createPlayer('2', emoji)} index={1} />);
      expect(screen.getByText(unbroken)).toHaveAttribute('title', unbroken);
      expect(screen.getByText(emoji)).toHaveAttribute('title', emoji);
    });

    it('should clamp long notes to one line', () => {
      const notes = 'nota '.repeat(100);
      render(<PlayerCard player={{ ...createPlayer('1', 'Ana'), notes }} index={0} />);
      expect(screen.getByText(notes.trim())).toHaveClass(styles.notes);
      expect(css.slice(css.indexOf('.notes {'), css.indexOf('.priorityBadge'))).toContain(
        'white-space: nowrap'
      );
    });

    it('should truncate with ellipsis and expose the full name in title', () => {
      const long = 'Alexandre Nascimento de Albuquerque Cavalcanti Filho';
      render(<PlayerCard player={createPlayer('1', long)} index={0} />);
      const name = screen.getByText(long);
      expect(name).toHaveAttribute('title', long);
      expect(name).toHaveClass(styles.name);
    });
  });

  describe('motion', () => {
    it('should disable the enter animation and drag lift under reduced motion', () => {
      const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
      expect(block).toContain('animation: none');
      expect(block).toContain('.cardDragging');
      expect(block).toContain('transform: none');
    });

    it('should not let the enter animation keep overriding transform after it ends', () => {
      const rule = /animation:\s*cardEnter[^;]*;/.exec(css)?.[0] ?? '';
      expect(rule).toMatch(/\bbackwards\b/);
      expect(rule).not.toMatch(/\b(both|forwards)\b/);
    });

    it('should use the drag shadow token for the lift', () => {
      expect(css).toContain('var(--shadow-drag)');
    });
  });

  it('should have correct aria-label for priority button when player has priority', () => {
    const player = createPlayer('1', 'Player 1', true);
    render(<PlayerCard player={player} index={0} onTogglePriority={() => {}} />);
    expect(screen.getByLabelText('Remover prioridade')).toBeInTheDocument();
  });

  describe('move area', () => {
    const renderCard = (props: Partial<React.ComponentProps<typeof PlayerCard>> = {}) =>
      render(
        <PlayerCard
          player={createPlayer('1', 'Ana')}
          index={2}
          total={9}
          onOpenMove={() => {}}
          {...props}
        />
      );

    it('should render no drag handle icon', () => {
      renderCard({ onMove: () => {} });
      expect(screen.queryByLabelText('Arrastar para reordenar jogador')).not.toBeInTheDocument();
    });

    it('should label the tappable area with the name and the position', () => {
      renderCard();
      const main = screen.getByRole('button', { name: 'Mover Ana, posição 3 de 9' });
      expect(main).toHaveAttribute('tabindex', '0');
      expect(main).toHaveAttribute('aria-haspopup', 'dialog');
      expect(main).toContainElement(screen.getByText('Ana'));
      expect(main).toContainElement(screen.getByText('3'));
    });

    it('should leave the total out of the label when it is unknown', () => {
      renderCard({ total: undefined });
      expect(screen.getByRole('button', { name: 'Mover Ana, posição 3' })).toBeInTheDocument();
    });

    it('should call onOpenMove on click, Enter and Space', async () => {
      const onOpenMove = vi.fn();
      const user = userEvent.setup();
      renderCard({ onOpenMove });
      const main = screen.getByRole('button', { name: /Mover Ana/ });
      await user.click(main);
      main.focus();
      await user.keyboard('{Enter}');
      await user.keyboard(' ');
      expect(onOpenMove).toHaveBeenCalledTimes(3);
    });

    it('should keep the star, the remove and the position buttons from opening the move sheet', async () => {
      const onOpenMove = vi.fn();
      const onTogglePriority = vi.fn();
      const onRemove = vi.fn();
      const user = userEvent.setup();
      renderCard({ onOpenMove, onTogglePriority, onRemove, onSetRole: () => {} });
      await user.click(screen.getByLabelText('Marcar como prioridade'));
      await user.click(screen.getByLabelText('Remover Ana'));
      await user.click(screen.getByLabelText('Definir posição de Ana'));
      expect(onTogglePriority).toHaveBeenCalledWith('1');
      expect(onRemove).toHaveBeenCalledWith('1');
      expect(onOpenMove).not.toHaveBeenCalled();
    });

    it('should mark the actions and the position picker as no-drag areas', () => {
      const { container } = renderCard({ onRemove: () => {}, onSetRole: () => {} });
      expect(
        container.querySelector('[data-no-drag]:has([aria-label="Remover Ana"])')
      ).not.toBeNull();
      expect(container.querySelector('[id^="role-picker-"]')).toHaveAttribute(
        'data-no-drag',
        'true'
      );
    });

    it('should call onMove with -1 on ArrowUp and 1 on ArrowDown', () => {
      const onMove = vi.fn();
      renderCard({ onMove });
      const main = screen.getByRole('button', { name: /Mover Ana/ });
      fireEvent.keyDown(main, { key: 'ArrowUp' });
      fireEvent.keyDown(main, { key: 'ArrowDown' });
      fireEvent.keyDown(main, { key: 'Enter' });
      expect(onMove).toHaveBeenNthCalledWith(1, -1);
      expect(onMove).toHaveBeenNthCalledWith(2, 1);
      expect(onMove).toHaveBeenCalledTimes(2);
    });

    it('should render a plain area, not a button, without onOpenMove', () => {
      renderCard({ onOpenMove: undefined });
      expect(screen.queryByRole('button', { name: /Mover Ana/ })).not.toBeInTheDocument();
      expect(screen.getByText('Ana')).toBeInTheDocument();
    });

    it('should render a plain area when the actions are hidden', () => {
      renderCard({ showActions: false });
      expect(screen.queryByRole('button', { name: /Mover Ana/ })).not.toBeInTheDocument();
    });

    it('should make the card text unselectable and the move area at least 44px tall', () => {
      expect(css).toMatch(/\.card \{[^}]*user-select: none;/);
      expect(css).toMatch(/\.main \{[^}]*min-height: var\(--size-touch\);/);
    });
  });
});

describe('PlayerCard position', () => {
  const withRole = (role?: Player['role']): Player => ({ ...createPlayer('1', 'Ana'), role });

  it('should not render the position button without onSetRole', () => {
    render(<PlayerCard player={withRole()} index={0} />);
    expect(screen.queryByRole('button', { name: /posição/i })).not.toBeInTheDocument();
  });

  it('should not render the position button when actions are hidden', () => {
    render(<PlayerCard player={withRole()} index={0} onSetRole={() => {}} showActions={false} />);
    expect(screen.queryByRole('button', { name: /posição/i })).not.toBeInTheDocument();
  });

  it('should offer to set a position when there is none', () => {
    render(<PlayerCard player={withRole()} index={0} onSetRole={() => {}} />);
    const button = screen.getByRole('button', { name: 'Definir posição de Ana' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button.className).toContain('roleButtonEmpty');
    expect(button).not.toHaveTextContent('DEF');
  });

  it.each([
    ['goalkeeper', 'GOL', 'Goleiro'],
    ['defender', 'DEF', 'Defesa'],
    ['midfielder', 'MEI', 'Meio'],
    ['attacker', 'ATA', 'Ataque'],
  ] as const)('should show the %s tag and name the position', (role, tag, label) => {
    render(<PlayerCard player={withRole(role)} index={0} onSetRole={() => {}} />);
    const button = screen.getByRole('button', { name: `Posição de Ana: ${label}. Alterar` });
    expect(button).toHaveTextContent(tag);
    expect(button.className).toContain('roleButtonSet');
  });

  it('should open the picker, point the button at it and close it with a second tap', async () => {
    const user = userEvent.setup();
    render(<PlayerCard player={withRole()} index={0} onSetRole={() => {}} />);
    const button = screen.getByRole('button', { name: 'Definir posição de Ana' });
    const picker = document.getElementById(button.getAttribute('aria-controls') as string)!;
    expect(picker).toHaveAttribute('data-open', 'false');
    expect(picker).toHaveAttribute('inert');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(picker).toHaveAttribute('data-open', 'true');
    expect(picker).not.toHaveAttribute('inert');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(picker).toHaveAttribute('data-open', 'false');
  });

  it('should close the picker with Escape', async () => {
    const user = userEvent.setup();
    render(<PlayerCard player={withRole()} index={0} onSetRole={() => {}} />);
    const button = screen.getByRole('button', { name: 'Definir posição de Ana' });
    await user.keyboard('{Escape}');
    await user.click(button);
    button.focus();
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{Escape}');
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('should call onSetRole with the chosen role and close the picker', async () => {
    const user = userEvent.setup();
    const onSetRole = vi.fn();
    render(<PlayerCard player={withRole()} index={0} onSetRole={onSetRole} />);
    const button = screen.getByRole('button', { name: 'Definir posição de Ana' });
    await user.click(button);
    await user.click(screen.getByRole('radio', { name: 'Meio' }));
    expect(onSetRole).toHaveBeenCalledWith('1', 'midfielder');
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('should call onSetRole with null for Nenhuma and check the current role in the picker', async () => {
    const user = userEvent.setup();
    const onSetRole = vi.fn();
    render(<PlayerCard player={withRole('attacker')} index={0} onSetRole={onSetRole} />);
    await user.click(screen.getByRole('button', { name: /Posição de Ana: Ataque/ }));
    expect(screen.getByRole('radio', { name: 'Ataque' })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('radio', { name: 'Nenhuma' }));
    expect(onSetRole).toHaveBeenCalledWith('1', null);
  });

  it('should follow rolePickerOpen when the parent controls it and report changes', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <PlayerCard
        player={withRole()}
        index={0}
        onSetRole={() => {}}
        rolePickerOpen={false}
        onRolePickerOpenChange={onOpenChange}
      />
    );
    const button = screen.getByRole('button', { name: 'Definir posição de Ana' });
    await user.click(button);
    expect(onOpenChange).toHaveBeenCalledWith('1', true);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    rerender(
      <PlayerCard
        player={withRole()}
        index={0}
        onSetRole={() => {}}
        rolePickerOpen
        onRolePickerOpenChange={onOpenChange}
      />
    );
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('should render again when only the role changes', () => {
    const onSetRole = () => {};
    const { rerender } = render(<PlayerCard player={withRole()} index={0} onSetRole={onSetRole} />);
    expect(screen.getByRole('button', { name: 'Definir posição de Ana' })).toBeInTheDocument();
    rerender(<PlayerCard player={withRole('defender')} index={0} onSetRole={onSetRole} />);
    expect(screen.getByRole('button', { name: /Posição de Ana: Defesa/ })).toBeInTheDocument();
  });

  it('should render again when onSetRole or the open state changes', () => {
    const { rerender } = render(<PlayerCard player={withRole()} index={0} onSetRole={() => {}} />);
    const first = screen.getByRole('button', { name: 'Definir posição de Ana' });
    rerender(<PlayerCard player={withRole()} index={0} onSetRole={() => {}} rolePickerOpen />);
    expect(first).toHaveAttribute('aria-expanded', 'true');
  });

  it('should keep a long name on one line next to the position button', () => {
    const long = 'A'.repeat(50);
    render(
      <PlayerCard
        player={{ ...createPlayer('1', long), role: 'defender' }}
        index={0}
        onSetRole={() => {}}
        onTogglePriority={() => {}}
        onRemove={() => {}}
      />
    );
    expect(screen.getByText(long)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: new RegExp(`Posição de ${long}`) })
    ).toBeInTheDocument();
  });

  describe('styles', () => {
    it('should animate the picker with grid rows and the base transition', () => {
      expect(css).toMatch(/grid-template-rows:\s*0fr/);
      expect(css).toMatch(/grid-template-rows:\s*1fr/);
      expect(css).toContain('var(--transition-base)');
    });

    it('should hide the closed picker after the transition and turn motion off for reduced motion', () => {
      expect(css).toMatch(/visibility:\s*hidden/);
      expect(css).toMatch(/visibility var\(--transition-base\)/);
      expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.picker[\s\S]*transition: none/);
    });

    it('should use a dashed outline for the empty position button', () => {
      expect(css).toMatch(/\.roleButtonEmpty\s*\{[^}]*dashed/);
    });

    it('should not use the priority colors on the position button', () => {
      const rule = css.match(/\.roleButtonSet\s*\{[^}]*\}/)?.[0] ?? '';
      expect(rule).not.toMatch(/priority/);
    });
  });
});
