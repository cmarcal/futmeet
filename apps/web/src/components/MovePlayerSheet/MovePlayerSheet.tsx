import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, KeyboardEvent } from 'react';
import { checkTypedPosition, getQuickMoves, isWaitlistPosition } from '../../utils/movePlayer';
// The shell (layer, scrim, panel, handle) is the one ConfirmStartSheet uses.
import shell from '../ConfirmStartSheet/ConfirmStartSheet.module.css';
import styles from './MovePlayerSheet.module.css';

export const ORDER_LEGEND = 'A posição define a ordem da lista antes do sorteio.';

export const waitlistLegend = (capacity: number): string =>
  `Posições acima de ${capacity} vagas ficam na lista de espera.`;

export interface MovePlayerSheetProps {
  open: boolean;
  name: string;
  /** Current position, 1-based. */
  position: number;
  total: number;
  /** Room vagas. Positions above it are in the waitlist. Null or omitted when there is no limit. */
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
  const fieldRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState('');

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    setTyped('');
    fieldRef.current?.focus();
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
      panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled), input')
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

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => setTyped(event.target.value);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (check.status !== 'ok') return;
    onSelect(check.position - 1);
  };

  const check = checkTypedPosition(typed, position, total);
  const invalid = check.status === 'not-integer' || check.status === 'out-of-range';
  const quickMoves = getQuickMoves(position - 1, total);
  const showWaitlistLegend = capacity !== null && total > capacity;
  const hint = (() => {
    switch (check.status) {
      case 'empty':
        return `Posição atual: ${position}. Máximo: ${total}.`;
      case 'not-integer':
        return `Digite só números inteiros, de 1 a ${total}.`;
      case 'out-of-range':
        return `Digite de 1 a ${total}.`;
      case 'same':
        return `${name} já está na posição ${position}.`;
      default:
        return isWaitlistPosition(check.position, capacity)
          ? `Posição ${check.position}: fica na lista de espera.`
          : `${name} vai para a posição ${check.position}.`;
    }
  })();
  const legend = showWaitlistLegend ? waitlistLegend(capacity) : ORDER_LEGEND;

  return (
    <div className={shell.root} onKeyDown={handleKeyDown} role="presentation">
      <div className={shell.scrim} aria-hidden="true" onClick={onClose} />
      <div
        ref={panelRef}
        className={shell.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-player-title"
        aria-describedby="move-player-position"
        tabIndex={-1}
      >
        <div className={shell.handle} aria-hidden="true" />
        <div className={styles.body}>
          <h2 id="move-player-title" className={shell.title}>
            Mover {name}
          </h2>
          <p id="move-player-position" className={shell.description}>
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
          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <label htmlFor="move-player-field" className={styles.label}>
              Ir para a posição
            </label>
            <div className={styles.row}>
              <input
                ref={fieldRef}
                id="move-player-field"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                className={styles.field}
                value={typed}
                onChange={handleChange}
                aria-invalid={invalid}
                aria-describedby="move-player-hint"
              />
              <span className={styles.max}>de {total}</span>
              <button type="submit" className={styles.submit} disabled={check.status !== 'ok'}>
                Mover
              </button>
            </div>
            <p
              id="move-player-hint"
              role="status"
              aria-live="polite"
              className={invalid ? styles.hintError : styles.hint}
            >
              {hint}
            </p>
          </form>
          <p className={shell.description}>{legend}</p>
          <button type="button" className={styles.close} aria-label="Fechar" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
