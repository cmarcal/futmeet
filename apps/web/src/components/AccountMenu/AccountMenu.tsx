import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { useAccount } from '../../hooks/useAccount';
import styles from './AccountMenu.module.css';

/** Home header control: a sign-in link, or the user's name opening a menu with "Sair". */
export const AccountMenu = () => {
  const { visible, user, signInHref, signOut, isSigningOut } = useAccount();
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

  if (!visible) return null;

  if (!user) {
    return (
      <a className={styles.signIn} href={signInHref} aria-label="Entrar com Google" tabIndex={0}>
        <LogIn size={18} aria-hidden="true" />
        <span>Entrar</span>
      </a>
    );
  }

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

  const handleSignOut = () => {
    setOpen(false);
    triggerRef.current?.focus();
    signOut();
  };

  return (
    <div ref={rootRef} className={styles.root} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-label={`Conta de ${user.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        tabIndex={0}
        onClick={handleToggle}
      >
        <span className={styles.initial} aria-hidden="true">
          {user.name.trim().charAt(0).toUpperCase() || '?'}
        </span>
        <span className={styles.name} aria-hidden="true">
          {user.name}
        </span>
      </button>
      {open && (
        <div role="menu" aria-label="Conta" className={styles.menu}>
          <p className={styles.caption}>Conectado como {user.name}</p>
          <button
            ref={itemRef}
            type="button"
            role="menuitem"
            className={styles.item}
            disabled={isSigningOut}
            tabIndex={0}
            onClick={handleSignOut}
          >
            <LogOut size={18} aria-hidden="true" />
            Sair
          </button>
        </div>
      )}
    </div>
  );
};
