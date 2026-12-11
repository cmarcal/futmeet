import { useRef } from 'react';
import type { PointerEvent } from 'react';
import styles from '../LeagueSignInSheet/LeagueSignInSheet.module.css';

/** Pulling the sheet down this far closes it. */
const CLOSE_DISTANCE = 120;
/** A quick flick closes it too, once it has moved at least `FLICK_DISTANCE`. */
const FLICK_SPEED = 0.6;
const FLICK_DISTANCE = 40;

export interface SheetHandleProps {
  onClose: () => void;
}

interface Drag {
  startY: number;
  startTime: number;
  distance: number;
  panel: HTMLElement;
}

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The grip at the top of a bottom sheet. Dragging it down moves the sheet with the finger; letting go past a short
 * distance, or with a quick flick, closes it, and anything less springs back. Escape and the close button keep
 * working, so this is a shortcut for touch screens and is hidden from screen readers.
 */
export const SheetHandle = ({ onClose }: SheetHandleProps) => {
  const drag = useRef<Drag | null>(null);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const panel = event.currentTarget.parentElement;
    if (!panel || (event.pointerType === 'mouse' && event.button !== 0)) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    panel.style.transition = 'none';
    drag.current = { startY: event.clientY, startTime: event.timeStamp, distance: 0, panel };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current) return;
    current.distance = Math.max(0, event.clientY - current.startY);
    current.panel.style.transform = `translateY(${current.distance}px)`;
  };

  const springBack = (panel: HTMLElement) => {
    panel.style.transition = prefersReducedMotion() ? 'none' : 'transform 200ms ease-out';
    panel.style.transform = '';
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    drag.current = null;
    if (!current) return;
    const elapsed = Math.max(event.timeStamp - current.startTime, 1);
    const flicked = current.distance >= FLICK_DISTANCE && current.distance / elapsed >= FLICK_SPEED;
    if (current.distance >= CLOSE_DISTANCE || flicked) {
      onClose();
      return;
    }
    springBack(current.panel);
  };

  const handlePointerCancel = () => {
    const current = drag.current;
    drag.current = null;
    if (current) springBack(current.panel);
  };

  return (
    <div
      className={styles.handle}
      aria-hidden="true"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    />
  );
};
