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

  describe('long names', () => {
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

    it('should use the drag shadow token for the lift', () => {
      expect(css).toContain('var(--shadow-drag)');
    });
  });

  it('should have correct aria-label for priority button when player has priority', () => {
    const player = createPlayer('1', 'Player 1', true);
    render(<PlayerCard player={player} index={0} onTogglePriority={() => {}} />);
    expect(screen.getByLabelText('Remover prioridade')).toBeInTheDocument();
  });

  describe('reorder handle', () => {
    const handleLabel = 'Arrastar para reordenar jogador';

    it('should mark the handle as the drag handle and make it focusable', () => {
      render(<PlayerCard player={createPlayer('1', 'Ana')} index={1} />);
      const handle = screen.getByLabelText(handleLabel);
      expect(handle).toHaveAttribute('data-drag-handle', 'true');
      expect(handle).toHaveAttribute('tabindex', '0');
    });

    it('should forward touch start from the handle only', () => {
      const onTouchStart = vi.fn();
      const { container } = render(
        <PlayerCard
          player={createPlayer('1', 'Ana')}
          index={0}
          onTouchStart={onTouchStart}
          onTogglePriority={() => {}}
        />
      );
      fireEvent.touchStart(screen.getByLabelText(handleLabel), { touches: [{ clientY: 5 }] });
      expect(onTouchStart).toHaveBeenCalledTimes(1);
      fireEvent.touchStart(screen.getByText('Ana'), { touches: [{ clientY: 5 }] });
      fireEvent.touchStart(container.firstElementChild as Element, { touches: [{ clientY: 5 }] });
      expect(onTouchStart).toHaveBeenCalledTimes(1);
    });

    it('should call onMove with -1 on ArrowUp and 1 on ArrowDown', () => {
      const onMove = vi.fn();
      render(<PlayerCard player={createPlayer('1', 'Ana')} index={1} onMove={onMove} />);
      const handle = screen.getByLabelText(handleLabel);
      fireEvent.keyDown(handle, { key: 'ArrowUp' });
      fireEvent.keyDown(handle, { key: 'ArrowDown' });
      fireEvent.keyDown(handle, { key: 'Enter' });
      expect(onMove).toHaveBeenNthCalledWith(1, -1);
      expect(onMove).toHaveBeenNthCalledWith(2, 1);
      expect(onMove).toHaveBeenCalledTimes(2);
    });

    it('should not throw on arrow keys without onMove', () => {
      render(<PlayerCard player={createPlayer('1', 'Ana')} index={1} />);
      fireEvent.keyDown(screen.getByLabelText(handleLabel), { key: 'ArrowUp' });
    });
  });
});
