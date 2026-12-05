import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import css from './PlayerList.module.css?raw';
import { DraggableListItem, type DraggableListItemProps } from './DraggableListItem';

const buildProps = (overrides: Partial<DraggableListItemProps> = {}): DraggableListItemProps => ({
  player: { id: '1', name: 'Ana', priority: false, timestamp: new Date('2024-01-01') },
  index: 0,
  isDragging: false,
  isDragOver: false,
  isShifting: false,
  shiftAmount: 0,
  dragOffset: null,
  draggedIndex: null,
  dragOverIndex: null,
  showActions: true,
  onItemRef: vi.fn(),
  ...overrides,
});

describe('DraggableListItem', () => {
  it('should forward the open and keyboard move callbacks to the card', () => {
    const onOpenMove = vi.fn();
    const onMove = vi.fn();
    render(
      <ul>
        <DraggableListItem {...buildProps({ onOpenMove, onMove, total: 4 })} />
      </ul>
    );
    const main = screen.getByRole('button', { name: 'Mover Ana, posição 1 de 4' });
    fireEvent.click(main);
    fireEvent.keyDown(main, { key: 'ArrowDown' });
    expect(onOpenMove).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledWith(1);
  });

  it('should expose the player id so the moved card can be found', () => {
    const { container } = render(
      <ul>
        <DraggableListItem {...buildProps()} />
      </ul>
    );
    expect(container.querySelector('li')).toHaveAttribute('data-player-id', '1');
  });

  it('should translate the item while a drag is active', () => {
    const { container } = render(
      <ul>
        <DraggableListItem {...buildProps({ dragOffset: 24 })} />
      </ul>
    );
    expect(container.querySelector('li')).toHaveStyle({ transform: 'translateY(24px)' });
  });

  it('should leave the transform transition to the stylesheet so reduced motion can disable it', () => {
    const { container } = render(
      <ul>
        <DraggableListItem {...buildProps()} />
      </ul>
    );
    expect((container.querySelector('li') as HTMLElement).style.transition).toBe('');
  });

  it('should turn the transition off while the card is dragged', () => {
    const { container } = render(
      <ul>
        <DraggableListItem {...buildProps({ dragOffset: 4 })} />
      </ul>
    );
    expect(container.querySelector('li')).toHaveStyle({ transition: 'none' });
  });

  it('should disable list motion under reduced motion', () => {
    const block = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(block).toContain('.listItem');
    expect(block).toContain('.dropPlaceholder');
    expect(block).toContain('animation: none');
  });

  it('should forward the position props to the card', () => {
    const onSetRole = vi.fn();
    const onRolePickerOpenChange = vi.fn();
    render(
      <ul>
        <DraggableListItem
          {...buildProps({ onSetRole, rolePickerOpen: true, onRolePickerOpenChange })}
        />
      </ul>
    );
    const button = screen.getByRole('button', { name: 'Definir posição de Ana' });
    expect(button).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Ataque' }));
    expect(onSetRole).toHaveBeenCalledWith('1', 'attacker');
    expect(onRolePickerOpenChange).toHaveBeenCalledWith('1', false);
  });
});
