import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SheetHandle } from './SheetHandle';

const renderHandle = (onClose = vi.fn()) => {
  render(
    <div data-testid="panel">
      <SheetHandle onClose={onClose} />
    </div>
  );
  const panel = screen.getByTestId('panel');
  return { onClose, panel, handle: panel.firstElementChild as HTMLElement };
};

/** jsdom's pointer events carry no coordinates, pointer type or time, so they are set by hand. Times start at 1000: React replaces a zero time stamp with the clock. */
const pointer = (
  handle: HTMLElement,
  type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
  clientY: number,
  timeStamp: number
) => {
  const event = createEvent[type](handle);
  Object.defineProperties(event, {
    clientY: { value: clientY },
    timeStamp: { value: timeStamp },
    pointerType: { value: 'touch' },
    pointerId: { value: 1 },
    button: { value: 0 },
  });
  fireEvent(handle, event);
};

afterEach(() => vi.unstubAllGlobals());

describe('SheetHandle', () => {
  it('is decoration for screen readers', () => {
    const { handle } = renderHandle();
    expect(handle).toHaveAttribute('aria-hidden', 'true');
  });

  it('moves the sheet with the finger while dragging down', () => {
    const { handle, panel } = renderHandle();
    pointer(handle, 'pointerDown', 100, 1000);
    pointer(handle, 'pointerMove', 160, 1100);
    expect(panel.style.transform).toBe('translateY(60px)');
    expect(panel.style.transition).toBe('none');
  });

  it('does not move the sheet up', () => {
    const { handle, panel } = renderHandle();
    pointer(handle, 'pointerDown', 100, 1000);
    pointer(handle, 'pointerMove', 40, 1100);
    expect(panel.style.transform).toBe('translateY(0px)');
  });

  it('closes when it is dragged past the distance', () => {
    const { handle, onClose } = renderHandle();
    pointer(handle, 'pointerDown', 100, 1000);
    pointer(handle, 'pointerMove', 240, 2000);
    pointer(handle, 'pointerUp', 240, 2000);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes on a quick flick, even over a short distance', () => {
    const { handle, onClose } = renderHandle();
    pointer(handle, 'pointerDown', 100, 1000);
    pointer(handle, 'pointerMove', 160, 1060);
    pointer(handle, 'pointerUp', 160, 1060);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('springs back when it is dragged only a little and slowly', () => {
    const { handle, panel, onClose } = renderHandle();
    pointer(handle, 'pointerDown', 100, 1000);
    pointer(handle, 'pointerMove', 150, 3000);
    pointer(handle, 'pointerUp', 150, 3000);
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
    expect(panel.style.transition).toBe('transform 200ms ease-out');
  });

  it('springs back without animation when the user prefers reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { handle, panel } = renderHandle();
    pointer(handle, 'pointerDown', 100, 1000);
    pointer(handle, 'pointerMove', 130, 3000);
    pointer(handle, 'pointerUp', 130, 3000);
    expect(panel.style.transition).toBe('none');
  });

  it('springs back when the gesture is cancelled', () => {
    const { handle, panel, onClose } = renderHandle();
    pointer(handle, 'pointerDown', 100, 1000);
    pointer(handle, 'pointerMove', 300, 1100);
    pointer(handle, 'pointerCancel', 300, 1100);
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });

  it('ignores moves and releases that did not start on it', () => {
    const { handle, panel, onClose } = renderHandle();
    pointer(handle, 'pointerMove', 300, 1100);
    pointer(handle, 'pointerUp', 300, 1100);
    pointer(handle, 'pointerCancel', 300, 1100);
    expect(onClose).not.toHaveBeenCalled();
    expect(panel.style.transform).toBe('');
  });

  it('ignores a mouse press that is not the main button', () => {
    const { handle, panel } = renderHandle();
    const event = createEvent.pointerDown(handle);
    Object.defineProperties(event, {
      clientY: { value: 100 },
      timeStamp: { value: 1000 },
      pointerType: { value: 'mouse' },
      button: { value: 2 },
    });
    fireEvent(handle, event);
    pointer(handle, 'pointerMove', 200, 1100);
    expect(panel.style.transform).toBe('');
  });
});
