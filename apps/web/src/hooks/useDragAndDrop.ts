import { useCallback, useEffect, useReducer, useRef } from 'react';
import {
  calculateInsertIndex,
  calculateItemShift,
  getItemHeightWithGap,
  type ItemBounds,
} from '../utils/dragAndDropUtils';

/** Touch: how long a finger must rest on a card before the drag starts. */
export const LONG_PRESS_MS = 260;
/** Touch: moving farther than this before the long press completes is a page scroll. */
export const TOUCH_SCROLL_CANCEL_PX = 8;
/** Mouse: moving farther than this with the button down starts the drag. */
export const MOUSE_DRAG_START_PX = 6;
/** Vibration played when a touch drag starts, where the device supports it. */
export const DRAG_HAPTIC_MS = 10;
/** The page scrolls while a drag is within this distance of the top or bottom of the screen. */
export const AUTOSCROLL_EDGE_PX = 80;
export const AUTOSCROLL_MAX_STEP_PX = 16;
/** A click right after a drag ends is the end of the gesture, not a tap. */
export const CLICK_SUPPRESS_MS = 300;

/** Presses that start on an element inside one of these never drag (star, remove, role picker). */
const NO_DRAG_SELECTOR = '[data-no-drag]';

export interface UseDragAndDropOptions {
  itemCount: number;
  onReorder: (fromIndex: number, toIndex: number) => void;
  enabled?: boolean;
}

interface DragState {
  draggedIndex: number | null;
  dragOverIndex: number | null;
  dragOffset: number;
}

type DragAction =
  | { type: 'START'; index: number }
  | { type: 'MOVE'; offset: number; over: number | null }
  | { type: 'END' };

const initialState: DragState = { draggedIndex: null, dragOverIndex: null, dragOffset: 0 };

const dragReducer = (state: DragState, action: DragAction): DragState => {
  switch (action.type) {
    case 'START':
      return { draggedIndex: action.index, dragOverIndex: null, dragOffset: 0 };
    case 'MOVE':
      return { ...state, dragOffset: action.offset, dragOverIndex: action.over };
    case 'END':
      return initialState;
    default:
      return state;
  }
};

interface Press {
  kind: 'mouse' | 'touch';
  index: number;
  startX: number;
  startY: number;
  startScrollY: number;
  pointerY: number;
  active: boolean;
  over: number | null;
  bounds: ItemBounds[];
  timer: ReturnType<typeof setTimeout> | null;
  frame: number | null;
}

export interface UseDragAndDropReturn {
  draggedIndex: number | null;
  dragOverIndex: number | null;
  /** Vertical distance the dragged card follows the pointer, in px. */
  dragOffset: number;
  getItemShift: (index: number) => number;
  getItemHeight: () => number;
  isDragging: (index: number) => boolean;
  isDragOver: (index: number) => boolean;
  /** True for a moment after a drag ends, so the click that ends it does not open the sheet. */
  isClickSuppressed: () => boolean;
  listRef: React.RefObject<HTMLUListElement | null>;
  itemRefs: React.RefObject<(HTMLLIElement | null)[]>;
}

const autoScrollStep = (pointerY: number): number => {
  const height = window.innerHeight;
  if (pointerY < AUTOSCROLL_EDGE_PX) {
    return -Math.ceil(
      AUTOSCROLL_MAX_STEP_PX * Math.min(1, (AUTOSCROLL_EDGE_PX - pointerY) / AUTOSCROLL_EDGE_PX)
    );
  }
  if (pointerY > height - AUTOSCROLL_EDGE_PX) {
    return Math.ceil(
      AUTOSCROLL_MAX_STEP_PX *
        Math.min(1, (pointerY - (height - AUTOSCROLL_EDGE_PX)) / AUTOSCROLL_EDGE_PX)
    );
  }
  return 0;
};

export const useDragAndDrop = ({
  itemCount,
  onReorder,
  enabled = true,
}: UseDragAndDropOptions): UseDragAndDropReturn => {
  const [state, dispatch] = useReducer(dragReducer, initialState);
  const listRef = useRef<HTMLUListElement>(null);
  const itemRefs = useRef<(HTMLLIElement | null)[]>([]);
  const onReorderRef = useRef(onReorder);
  const suppressUntil = useRef(0);

  useEffect(() => {
    onReorderRef.current = onReorder;
  }, [onReorder]);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !enabled) return;

    let press: Press | null = null;
    let removeMouseListeners: (() => void) | null = null;

    const findIndex = (target: EventTarget | null): number => {
      if (!(target instanceof Element)) return -1;
      if (target.closest(NO_DRAG_SELECTOR)) return -1;
      return itemRefs.current.findIndex((el) => el?.contains(target));
    };

    const snapshotBounds = (): ItemBounds[] =>
      itemRefs.current.slice(0, itemCount).map((el) => {
        const rect = el?.getBoundingClientRect();
        return {
          top: (rect?.top ?? 0) + window.scrollY,
          bottom: (rect?.bottom ?? 0) + window.scrollY,
          height: rect?.height ?? 0,
        };
      });

    const update = (current: Press) => {
      const scrolled = window.scrollY - current.startScrollY;
      const offset = current.pointerY - current.startY + scrolled;
      const target = calculateInsertIndex(
        current.pointerY + window.scrollY,
        current.bounds,
        current.index
      );
      current.over =
        target !== null && target !== current.index && target >= 0 && target < itemCount
          ? target
          : null;
      dispatch({ type: 'MOVE', offset, over: current.over });
    };

    const stopFrame = (current: Press) => {
      if (current.frame !== null) cancelAnimationFrame(current.frame);
      current.frame = null;
    };

    const tick = (current: Press) => {
      const step = autoScrollStep(current.pointerY);
      if (step !== 0) {
        window.scrollBy(0, step);
        update(current);
      }
      current.frame = requestAnimationFrame(() => tick(current));
    };

    const startDrag = (current: Press) => {
      current.active = true;
      current.bounds = snapshotBounds();
      dispatch({ type: 'START', index: current.index });
      if (current.kind === 'touch' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(DRAG_HAPTIC_MS);
      }
      current.frame = requestAnimationFrame(() => tick(current));
    };

    const finish = (commit: boolean) => {
      const current = press;
      if (!current) return;
      press = null;
      if (current.timer !== null) clearTimeout(current.timer);
      stopFrame(current);
      removeMouseListeners?.();
      removeMouseListeners = null;
      if (!current.active) return;
      suppressUntil.current = Date.now() + CLICK_SUPPRESS_MS;
      dispatch({ type: 'END' });
      if (commit && current.over !== null) onReorderRef.current(current.index, current.over);
    };

    const createPress = (kind: Press['kind'], index: number, x: number, y: number): Press => ({
      kind,
      index,
      startX: x,
      startY: y,
      startScrollY: window.scrollY,
      pointerY: y,
      active: false,
      over: null,
      bounds: [],
      timer: null,
      frame: null,
    });

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0 || press) return;
      const index = findIndex(event.target);
      if (index === -1) return;
      const current = createPress('mouse', index, event.clientX, event.clientY);
      press = current;

      const handleMove = (move: PointerEvent) => {
        current.pointerY = move.clientY;
        if (!current.active) {
          const distance = Math.hypot(move.clientX - current.startX, move.clientY - current.startY);
          if (distance <= MOUSE_DRAG_START_PX) return;
          startDrag(current);
        }
        update(current);
      };
      const handleUp = () => finish(true);
      const handleCancel = () => finish(false);
      document.addEventListener('pointermove', handleMove);
      document.addEventListener('pointerup', handleUp);
      document.addEventListener('pointercancel', handleCancel);
      removeMouseListeners = () => {
        document.removeEventListener('pointermove', handleMove);
        document.removeEventListener('pointerup', handleUp);
        document.removeEventListener('pointercancel', handleCancel);
      };
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (press || event.touches.length !== 1) return;
      const index = findIndex(event.target);
      if (index === -1) return;
      const touch = event.touches[0];
      const current = createPress('touch', index, touch.clientX, touch.clientY);
      current.timer = setTimeout(() => {
        current.timer = null;
        startDrag(current);
      }, LONG_PRESS_MS);
      press = current;
    };

    const handleTouchMove = (event: TouchEvent) => {
      const current = press;
      if (!current || current.kind !== 'touch') return;
      const touch = event.touches[0];
      if (!current.active) {
        const distance = Math.hypot(touch.clientX - current.startX, touch.clientY - current.startY);
        // A swipe before the long press completes is a page scroll.
        if (distance > TOUCH_SCROLL_CANCEL_PX) finish(false);
        return;
      }
      if (event.cancelable) event.preventDefault();
      current.pointerY = touch.clientY;
      update(current);
    };

    const handleTouchEnd = (event: TouchEvent) => {
      const current = press;
      if (!current || current.kind !== 'touch') return;
      // Keeps the browser from turning the end of a drag into a click.
      if (current.active && event.cancelable) event.preventDefault();
      finish(true);
    };

    const handleTouchCancel = () => {
      if (press?.kind === 'touch') finish(false);
    };

    const handleContextMenu = (event: Event) => {
      if (press?.kind === 'touch') event.preventDefault();
    };

    list.addEventListener('pointerdown', handlePointerDown);
    list.addEventListener('touchstart', handleTouchStart, { passive: true });
    list.addEventListener('touchmove', handleTouchMove, { passive: false });
    list.addEventListener('touchend', handleTouchEnd, { passive: false });
    list.addEventListener('touchcancel', handleTouchCancel);
    list.addEventListener('contextmenu', handleContextMenu);

    return () => {
      list.removeEventListener('pointerdown', handlePointerDown);
      list.removeEventListener('touchstart', handleTouchStart);
      list.removeEventListener('touchmove', handleTouchMove);
      list.removeEventListener('touchend', handleTouchEnd);
      list.removeEventListener('touchcancel', handleTouchCancel);
      list.removeEventListener('contextmenu', handleContextMenu);
      finish(false);
    };
  }, [enabled, itemCount]);

  const { draggedIndex, dragOverIndex, dragOffset } = state;

  const getItemShift = useCallback(
    (index: number): number => calculateItemShift(index, draggedIndex ?? -1, dragOverIndex ?? -1),
    [draggedIndex, dragOverIndex]
  );

  const getItemHeight = useCallback((): number => {
    const firstItem = itemRefs.current.find((el): el is HTMLLIElement => el !== null);
    return getItemHeightWithGap(firstItem ?? null);
  }, []);

  const isDragging = useCallback(
    (index: number): boolean => draggedIndex === index,
    [draggedIndex]
  );
  const isDragOver = useCallback(
    (index: number): boolean => dragOverIndex === index,
    [dragOverIndex]
  );
  const isClickSuppressed = useCallback((): boolean => Date.now() < suppressUntil.current, []);

  return {
    draggedIndex,
    dragOverIndex,
    dragOffset,
    getItemShift,
    getItemHeight,
    isDragging,
    isDragOver,
    isClickSuppressed,
    listRef,
    itemRefs,
  };
};
