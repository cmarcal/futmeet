import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HIGHLIGHT_MS, highlightPlayer } from './highlightPlayer';

const mount = () => {
  document.body.innerHTML =
    '<ul><li data-player-id="p1"><button data-move-trigger="true">Ana</button></li></ul>';
  const item = document.querySelector('li') as HTMLElement;
  item.scrollIntoView = vi.fn();
  return item;
};

describe('highlightPlayer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('marks the card for a moment without moving the screen', () => {
    const item = mount();
    highlightPlayer('p1');
    vi.advanceTimersToNextFrame();
    expect(item).toHaveAttribute('data-moved', 'true');
    expect(item.scrollIntoView).not.toHaveBeenCalled();
    vi.advanceTimersByTime(HIGHLIGHT_MS);
    expect(item).not.toHaveAttribute('data-moved');
  });

  it('centers the card and focuses its move button when revealing', () => {
    const item = mount();
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never;
    highlightPlayer('p1', { reveal: true });
    vi.advanceTimersToNextFrame();
    expect(item.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'smooth' });
    expect(document.querySelector('button')).toHaveFocus();
  });

  it('scrolls without animation when the user prefers reduced motion', () => {
    const item = mount();
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never;
    highlightPlayer('p1', { reveal: true });
    vi.advanceTimersToNextFrame();
    expect(item.scrollIntoView).toHaveBeenCalledWith({ block: 'center', behavior: 'auto' });
  });

  it('does nothing when the card is gone', () => {
    document.body.innerHTML = '';
    expect(() => {
      highlightPlayer('missing', { reveal: true });
      vi.advanceTimersToNextFrame();
    }).not.toThrow();
  });
});
