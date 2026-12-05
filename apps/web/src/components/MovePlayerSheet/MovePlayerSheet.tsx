import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { getPositions, getQuickMoves, isWaitlistPosition } from '../../utils/movePlayer';
import styles from './MovePlayerSheet.module.css';

export const ORDER_LEGEND = 'A posição define a ordem da lista antes do sorteio.';

export const waitlistLegend = (capacity: number): string =>
  `Posições tracejadas ficam na lista de espera (acima de ${capacity} vagas).`;

export interface MovePlayerSheetProps {
  open: boolean;
  name: string;
  /** Current position, 1-based. */
  position: number;
  total: number;
  /** Room vagas. Positions above it are drawn dashed. Null or omitted when there is no limit. */
  capacity?: number | null;
  /** Called with the zero-based index the player should move to. */
  onSelect: (toIndex: number) => void;
  onClose: () => void;
}

export const MovePlayerSheet = ({
  open,
  name,
  position,
  total,
  capacity = null,
  onSelect,
  onClose,
}: MovePlayerSheetProps) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => opener?.focus();
  }, [open]);

  if (!open) return null;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusable = Array.from(
      panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
      return;
    }
    if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const quickMoves = getQuickMoves(position - 1, total);
  const showWaitlistLegend = capacity !== null && total > capacity;
  const legend = showWaitlistLegend ? waitlistLegend(capacity) : ORDER_LEGEND;

  return (
    <div className={styles.root} onKeyDown={handleKeyDown} role="presentation">
      <div className={styles.scrim} aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-player-title"
        aria-describedby="move-player-position"
        tabIndex={-1}
      >
        <div className={styles.handle} aria-hidden="true" />
        <h2 id="move-player-title" className={styles.title}>
          Mover {name}
        </h2>
        <p id="move-player-position" className={styles.current}>
          Posição atual: {position} de {total}
        </p>
        <div className={styles.quickMoves}>
          {quickMoves.map((move) => (
            <button
              key={move.id}
              type="button"
              className={styles.quickMove}
              disabled={move.disabled}
              aria-label={move.label}
              onClick={() => onSelect(move.toIndex)}
            >
              {move.label}
            </button>
          ))}
        </div>
        <div className={styles.grid} role="group" aria-label="Escolher posição">
          {getPositions(total).map((value) => {
            const current = value === position;
            const waitlist = isWaitlistPosition(value, capacity);
            return (
              <button
                key={value}
                type="button"
                className={styles.cell}
                data-current={current}
                data-waitlist={waitlist}
                disabled={current}
                aria-current={current ? 'true' : undefined}
                aria-label={
                  current
                    ? `Posição atual, ${value}`
                    : `Mover para a posição ${value}${waitlist ? ', lista de espera' : ''}`
                }
                onClick={() => onSelect(value - 1)}
              >
                {value}
              </button>
            );
          })}
        </div>
        <p className={styles.legend}>{legend}</p>
        <button type="button" className={styles.close} aria-label="Fechar" onClick={onClose}>
          Fechar
        </button>
      </div>
    </div>
  );
};
