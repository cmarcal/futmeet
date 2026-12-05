import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  AUTOSCROLL_EDGE_PX,
  CLICK_SUPPRESS_MS,
  DRAG_HAPTIC_MS,
  LONG_PRESS_MS,
  MOUSE_DRAG_START_PX,
  TOUCH_SCROLL_CANCEL_PX,
  useDragAndDrop,
} from './useDragAndDrop';

const ITEM_HEIGHT = 50;
const TOP = 100;

const Harness = ({
  onReorder,
  onClick,
  enabled = true,
}: {
  onReorder: (from: number, to: number) => void;
  onClick?: () => void;
  enabled?: boolean;
}) => {
  const drag = useDragAndDrop({ itemCount: 3, onReorder, enabled });
  return (
    <ul ref={drag.listRef} aria-label="lista" data-dragged={drag.draggedIndex ?? ''}>
      {['a', 'b', 'c'].map((name, index) => (
        <li
          key={name}
          ref={(el) => {
            drag.itemRefs.current[index] = el;
          }}
          data-testid={`item-${index}`}
          data-over={drag.isDragOver(index)}
          data-shift={drag.getItemShift(index)}
          data-offset={drag.isDragging(index) ? drag.dragOffset : ''}
        >
          <button
            type="button"
            onClick={() => {
              if (drag.isClickSuppressed()) return;
              onClick?.();
            }}
          >
            main {name}
          </button>
          <div data-no-drag="true">
            <button type="button">star {name}</button>
          </div>
        </li>
      ))}
    </ul>
  );
};

const touch = (type: string, target: Element, x: number, y: number, cancelable = true) => {
  const event = new Event(type, { bubbles: true, cancelable });
  Object.defineProperty(event, 'touches', {
    value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }],
  });
  act(() => {
    target.dispatchEvent(event);
  });
  return event;
};

const mouse = (type: string, target: Element | Document, x: number, y: number) => {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    button: 0,
  });
  Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  act(() => {
    target.dispatchEvent(event);
  });
};

describe('useDragAndDrop', () => {
  let scrollBy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    scrollBy = vi.fn();
    Object.defineProperty(window, 'scrollBy', { value: scrollBy, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    HTMLElement.prototype.getBoundingClientRect = function getRect() {
      const index = Number(this.getAttribute('data-testid')?.replace('item-', ''));
      if (Number.isNaN(index)) return { top: 0, bottom: 0, height: 0 } as DOMRect;
      const top = TOP + index * (ITEM_HEIGHT + 8);
      return {
        top,
        bottom: top + ITEM_HEIGHT,
        height: ITEM_HEIGHT,
        left: 0,
        right: 300,
        width: 300,
      } as DOMRect;
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const itemCenter = (index: number) => TOP + index * (ITEM_HEIGHT + 8) + ITEM_HEIGHT / 2;

  describe('mouse', () => {
    it('does not drag for a movement within the threshold', () => {
      const onReorder = vi.fn();
      render(<Harness onReorder={onReorder} />);
      const card = screen.getByRole('button', { name: 'main c' });
      mouse('pointerdown', card, 20, itemCenter(2));
      mouse('pointermove', document, 20, itemCenter(2) - MOUSE_DRAG_START_PX);
      mouse('pointerup', document, 20, itemCenter(2) - MOUSE_DRAG_START_PX);
      expect(onReorder).not.toHaveBeenCalled();
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('starts a drag after moving past the threshold and reorders on release', () => {
      const onReorder = vi.fn();
      render(<Harness onReorder={onReorder} />);
      const card = screen.getByRole('button', { name: 'main c' });
      mouse('pointerdown', card, 20, itemCenter(2));
      mouse('pointermove', document, 20, itemCenter(2) - MOUSE_DRAG_START_PX - 1);
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('2');
      mouse('pointermove', document, 20, itemCenter(0) - 10);
      expect(screen.getByTestId('item-0').getAttribute('data-over')).toBe('true');
      expect(screen.getByTestId('item-0').getAttribute('data-shift')).toBe('1');
      mouse('pointerup', document, 20, itemCenter(0) - 10);
      expect(onReorder).toHaveBeenCalledWith(2, 0);
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('follows the pointer with the dragged card', () => {
      render(<Harness onReorder={vi.fn()} />);
      const card = screen.getByRole('button', { name: 'main a' });
      mouse('pointerdown', card, 20, 125);
      mouse('pointermove', document, 20, 175);
      expect(screen.getByTestId('item-0').getAttribute('data-offset')).toBe('50');
    });

    it('does not fire the click that ends a drag, only a later one', () => {
      const onClick = vi.fn();
      render(<Harness onReorder={vi.fn()} onClick={onClick} />);
      const card = screen.getByRole('button', { name: 'main a' });
      mouse('pointerdown', card, 20, itemCenter(0));
      mouse('pointermove', document, 20, itemCenter(0) + 40);
      mouse('pointerup', document, 20, itemCenter(0) + 40);
      fireEvent.click(card);
      expect(onClick).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(CLICK_SUPPRESS_MS + 1);
      });
      fireEvent.click(card);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('lets a plain click through', () => {
      const onClick = vi.fn();
      render(<Harness onReorder={vi.fn()} onClick={onClick} />);
      const card = screen.getByRole('button', { name: 'main a' });
      mouse('pointerdown', card, 20, itemCenter(0));
      mouse('pointerup', document, 20, itemCenter(0));
      fireEvent.click(card);
      expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('does not start a drag from inside a no-drag area', () => {
      render(<Harness onReorder={vi.fn()} />);
      const star = screen.getByRole('button', { name: 'star c' });
      mouse('pointerdown', star, 20, itemCenter(2));
      mouse('pointermove', document, 20, itemCenter(2) - 60);
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('ignores a pointerdown that is not the primary mouse button', () => {
      render(<Harness onReorder={vi.fn()} />);
      const card = screen.getByRole('button', { name: 'main a' });
      const event = new MouseEvent('pointerdown', { bubbles: true, clientY: 100, button: 2 });
      Object.defineProperty(event, 'pointerType', { value: 'mouse' });
      act(() => {
        card.dispatchEvent(event);
      });
      mouse('pointermove', document, 20, 300);
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('cancels without reordering on pointercancel', () => {
      const onReorder = vi.fn();
      render(<Harness onReorder={onReorder} />);
      const card = screen.getByRole('button', { name: 'main c' });
      mouse('pointerdown', card, 20, itemCenter(2));
      mouse('pointermove', document, 20, itemCenter(0));
      mouse('pointercancel', document, 20, itemCenter(0));
      expect(onReorder).not.toHaveBeenCalled();
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('does not reorder when released on the original spot', () => {
      const onReorder = vi.fn();
      render(<Harness onReorder={onReorder} />);
      const card = screen.getByRole('button', { name: 'main b' });
      mouse('pointerdown', card, 20, itemCenter(1));
      mouse('pointermove', document, 20, itemCenter(1) + 12);
      mouse('pointerup', document, 20, itemCenter(1) + 12);
      expect(onReorder).not.toHaveBeenCalled();
    });
  });

  describe('touch', () => {
    it('starts the drag only after the long press and vibrates', () => {
      const vibrate = vi.fn();
      Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true });
      render(<Harness onReorder={vi.fn()} />);
      const card = screen.getByRole('button', { name: 'main c' });
      touch('touchstart', card, 20, itemCenter(2));
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS - 1);
      });
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('2');
      expect(vibrate).toHaveBeenCalledWith(DRAG_HAPTIC_MS);
    });

    it('works on devices without vibration', () => {
      Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true });
      render(<Harness onReorder={vi.fn()} />);
      touch('touchstart', screen.getByRole('button', { name: 'main c' }), 20, itemCenter(2));
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS);
      });
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('2');
    });

    it('drags after the long press, blocks scrolling and reorders on release', () => {
      const onReorder = vi.fn();
      render(<Harness onReorder={onReorder} />);
      const card = screen.getByRole('button', { name: 'main c' });
      touch('touchstart', card, 20, itemCenter(2));
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS);
      });
      const move = touch('touchmove', card, 20, itemCenter(0) - 10);
      expect(move.defaultPrevented).toBe(true);
      expect(screen.getByTestId('item-0').getAttribute('data-over')).toBe('true');
      const end = touch('touchend', card, 20, itemCenter(0) - 10);
      expect(end.defaultPrevented).toBe(true);
      expect(onReorder).toHaveBeenCalledWith(2, 0);
    });

    it('treats a swipe before the long press as a scroll', () => {
      const onReorder = vi.fn();
      render(<Harness onReorder={onReorder} />);
      const card = screen.getByRole('button', { name: 'main c' });
      touch('touchstart', card, 20, itemCenter(2));
      const move = touch('touchmove', card, 20, itemCenter(2) - TOUCH_SCROLL_CANCEL_PX - 1);
      expect(move.defaultPrevented).toBe(false);
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS * 2);
      });
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
      touch('touchend', card, 20, itemCenter(2));
      expect(onReorder).not.toHaveBeenCalled();
    });

    it('keeps waiting through a small tremor within the scroll threshold', () => {
      render(<Harness onReorder={vi.fn()} />);
      const card = screen.getByRole('button', { name: 'main c' });
      touch('touchstart', card, 20, itemCenter(2));
      touch('touchmove', card, 20, itemCenter(2) + TOUCH_SCROLL_CANCEL_PX);
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS);
      });
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('2');
    });

    it('a tap shorter than the long press neither drags nor blocks the click', () => {
      const onClick = vi.fn();
      const onReorder = vi.fn();
      render(<Harness onReorder={onReorder} onClick={onClick} />);
      const card = screen.getByRole('button', { name: 'main a' });
      touch('touchstart', card, 20, itemCenter(0));
      act(() => {
        vi.advanceTimersByTime(100);
      });
      const end = touch('touchend', card, 20, itemCenter(0));
      expect(end.defaultPrevented).toBe(false);
      fireEvent.click(card);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onReorder).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS * 2);
      });
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('does not start from the star or remove area', () => {
      render(<Harness onReorder={vi.fn()} />);
      touch('touchstart', screen.getByRole('button', { name: 'star a' }), 20, itemCenter(0));
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS * 2);
      });
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('does not start from the gutter outside the cards', () => {
      render(<Harness onReorder={vi.fn()} />);
      touch('touchstart', screen.getByRole('list'), 2, itemCenter(0));
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS * 2);
      });
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('cancels on touchcancel without reordering', () => {
      const onReorder = vi.fn();
      render(<Harness onReorder={onReorder} />);
      const card = screen.getByRole('button', { name: 'main c' });
      touch('touchstart', card, 20, itemCenter(2));
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS);
      });
      touch('touchmove', card, 20, itemCenter(0));
      touch('touchcancel', card, 20, itemCenter(0));
      expect(onReorder).not.toHaveBeenCalled();
      expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
    });

    it('prevents the context menu while a touch press is in progress', () => {
      render(<Harness onReorder={vi.fn()} />);
      const card = screen.getByRole('button', { name: 'main c' });
      touch('touchstart', card, 20, itemCenter(2));
      const menu = new Event('contextmenu', { bubbles: true, cancelable: true });
      act(() => {
        card.dispatchEvent(menu);
      });
      expect(menu.defaultPrevented).toBe(true);
    });

    it('scrolls the page while the finger is near the bottom edge', () => {
      render(<Harness onReorder={vi.fn()} />);
      const card = screen.getByRole('button', { name: 'main a' });
      touch('touchstart', card, 20, itemCenter(0));
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS);
      });
      touch('touchmove', card, 20, 800 - AUTOSCROLL_EDGE_PX / 2);
      act(() => {
        vi.advanceTimersToNextFrame();
        vi.advanceTimersToNextFrame();
      });
      expect(scrollBy).toHaveBeenCalled();
      expect(scrollBy.mock.calls[0][1]).toBeGreaterThan(0);
    });

    it('scrolls up near the top edge and not in the middle', () => {
      render(<Harness onReorder={vi.fn()} />);
      const card = screen.getByRole('button', { name: 'main a' });
      touch('touchstart', card, 20, itemCenter(0));
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS);
      });
      touch('touchmove', card, 20, 400);
      act(() => {
        vi.advanceTimersToNextFrame();
        vi.advanceTimersToNextFrame();
      });
      expect(scrollBy).not.toHaveBeenCalled();
      touch('touchmove', card, 20, AUTOSCROLL_EDGE_PX / 2);
      act(() => {
        vi.advanceTimersToNextFrame();
      });
      expect(scrollBy.mock.calls[0][1]).toBeLessThan(0);
    });
  });

  it('does nothing when disabled', () => {
    render(<Harness onReorder={vi.fn()} enabled={false} />);
    touch('touchstart', screen.getByRole('button', { name: 'main c' }), 20, itemCenter(2));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS * 2);
    });
    expect(screen.getByRole('list').getAttribute('data-dragged')).toBe('');
  });
});
