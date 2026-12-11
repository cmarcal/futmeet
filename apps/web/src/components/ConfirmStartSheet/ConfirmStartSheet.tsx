import { SheetHandle } from '../SheetHandle';
import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { CirclePlay } from 'lucide-react';
import { Button } from '../Button';
import styles from './ConfirmStartSheet.module.css';

export interface ConfirmStartSheetProps {
  open: boolean;
  playerCount: number;
  isStarting: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmStartSheet = ({
  open,
  playerCount,
  isStarting,
  onConfirm,
  onCancel,
}: ConfirmStartSheetProps) => {
  const confirmRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => opener?.focus();
  }, [open]);

  if (!open) return null;

  const handleCancel = () => {
    if (isStarting) return;
    onCancel();
  };

  const handleConfirm = () => {
    if (isStarting) return;
    onConfirm();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleCancel();
      return;
    }
    if (event.key !== 'Tab') return;
    const first = confirmRef.current;
    const last = cancelRef.current;
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
      return;
    }
    if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const playersLabel = `${playerCount} ${playerCount === 1 ? 'jogador' : 'jogadores'}`;

  return (
    <div className={styles.root} onKeyDown={handleKeyDown} role="presentation">
      <div className={styles.scrim} aria-hidden="true" onClick={handleCancel} />
      <div
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-start-title"
        aria-describedby="confirm-start-description"
      >
        <SheetHandle onClose={onCancel} />
        <div className={styles.icon} aria-hidden="true">
          <CirclePlay size={28} />
        </div>
        <h2 id="confirm-start-title" className={styles.title}>
          Começar nova partida?
        </h2>
        <p id="confirm-start-description" className={styles.description}>
          Você está prestes a começar uma nova partida com <strong>{playersLabel}</strong>. A sala
          de espera será fechada.
        </p>
        <div className={styles.actions}>
          <Button
            ref={confirmRef}
            variant="primary"
            size="medium"
            onClick={handleConfirm}
            disabled={isStarting}
            aria-label={isStarting ? 'Criando partida' : 'Criar partida'}
            className={styles.button}
          >
            {isStarting ? (
              <>
                <span className={styles.spinner} aria-hidden="true" />
                <span>Criando partida...</span>
              </>
            ) : (
              'Criar partida'
            )}
          </Button>
          <Button
            ref={cancelRef}
            variant="secondary"
            size="medium"
            onClick={handleCancel}
            disabled={isStarting}
            aria-label="Cancelar"
            className={styles.button}
          >
            Cancelar
          </Button>
        </div>
      </div>
    </div>
  );
};
