import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DraggableListItem, type DraggableListItemProps } from './DraggableListItem';

const buildProps = (overrides: Partial<DraggableListItemProps> = {}): DraggableListItemProps => ({
  player: { id: '1', name: 'Ana', priority: false, timestamp: new Date('2024-01-01') },
  index: 0,
  isDragging: false,
  isDragOver: false,
  isShifting: false,
  shiftAmount: 0,
  touchOffset: null,
  draggedIndex: null,
  dragOverIndex: null,
  showActions: true,
  draggable: true,
  onDragStart: vi.fn(),
  onDragEnd: vi.fn(),
  onDragOver: vi.fn(),
  onDragLeave: vi.fn(),
  onDrop: vi.fn(),
  onTouchStart: vi.fn(),
  onItemRef: vi.fn(),
  ...overrides,
});

describe('DraggableListItem', () => {
  it('should forward handle touch start and keyboard moves to the card', () => {
    const onTouchStart = vi.fn();
    const onMove = vi.fn();
    render(
      <ul>
        <DraggableListItem {...buildProps({ onTouchStart, onMove })} />
      </ul>
    );
    const handle = screen.getByLabelText('Arrastar para reordenar jogador');
    fireEvent.touchStart(handle, { touches: [{ clientY: 1 }] });
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(onTouchStart).toHaveBeenCalledTimes(1);
    expect(onMove).toHaveBeenCalledWith(1);
  });

  it('should translate the item while a touch drag is active', () => {
    const { container } = render(
      <ul>
        <DraggableListItem {...buildProps({ touchOffset: 24 })} />
      </ul>
    );
    expect(container.querySelector('li')).toHaveStyle({ transform: 'translateY(24px)' });
  });
});
