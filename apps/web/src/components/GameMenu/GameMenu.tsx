import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { EllipsisVertical, House, Plus } from 'lucide-react';
import styles from './GameMenu.module.css';

export interface GameMenuProps {
  onNewGame: () => void;
  onGoHome: () => void;
  pending?: boolean;
}

export const GameMenu = ({ onNewGame, onGoHome, pending = false }: GameMenuProps) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    itemRef.current?.focus();
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [open]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (event.key !== 'Escape') return;
    event.preventDefault();
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleToggle = () => setOpen((current) => !current);

  const handleNewGame = () => {
    setOpen(false);
    triggerRef.current?.focus();
    onNewGame();
  };

  const handleGoHome = () => {
    setOpen(false);
    triggerRef.current?.focus();
    onGoHome();
  };

  return (
    <div ref={rootRef} className={styles.root} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-label="Mais opções"
        aria-haspopup="menu"
        aria-expanded={open}
        tabIndex={0}
        onClick={handleToggle}
      >
        <EllipsisVertical size={22} aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" aria-label="Opções da partida" className={styles.menu}>
          <button
            ref={itemRef}
            type="button"
            role="menuitem"
            className={styles.item}
            disabled={pending}
            tabIndex={0}
            onClick={handleNewGame}
          >
            <Plus size={18} aria-hidden="true" />
            Nova Partida
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.item}
            tabIndex={0}
            onClick={handleGoHome}
          >
            <House size={18} aria-hidden="true" />
            Voltar ao início
          </button>
        </div>
      )}
    </div>
  );
};
