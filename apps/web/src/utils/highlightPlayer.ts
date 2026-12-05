export const HIGHLIGHT_MS = 1600;

export interface HighlightOptions {
  /** Scroll the card to the middle of the screen and move the focus to it. */
  reveal?: boolean;
}

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Marks a player's card as just moved for a moment. The card can sit in another list after the
 * move, so it is found by its id in the document once the list has rendered the new order.
 */
export const highlightPlayer = (playerId: string, { reveal = false }: HighlightOptions = {}) => {
  requestAnimationFrame(() => {
    const item = document.querySelector<HTMLElement>(`[data-player-id="${CSS.escape(playerId)}"]`);
    if (!item) return;
    if (reveal) {
      item.scrollIntoView?.({
        block: 'center',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      item.querySelector<HTMLElement>('[data-move-trigger]')?.focus({ preventScroll: true });
    }
    item.setAttribute('data-moved', 'true');
    setTimeout(() => item.removeAttribute('data-moved'), HIGHLIGHT_MS);
  });
};
