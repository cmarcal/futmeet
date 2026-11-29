import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import styles from './Toast.module.css';

export const TOAST_DURATION_MS = 4000;

export interface ToastMessage {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ToastProps {
  toast: ToastMessage;
  onDismiss: (id: number) => void;
}

export const Toast = ({ toast, onDismiss }: ToastProps) => {
  const [paused, setPaused] = useState(false);
  const { id, message, actionLabel, onAction } = toast;

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onDismiss(id), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [paused, id, onDismiss]);

  const handlePause = () => setPaused(true);
  const handleResume = () => setPaused(false);

  const handleAction = () => {
    onAction?.();
    onDismiss(id);
  };

  const handleClose = () => onDismiss(id);

  return (
    <div
      className={styles.toast}
      onMouseEnter={handlePause}
      onMouseLeave={handleResume}
      onFocus={handlePause}
      onBlur={handleResume}
    >
      <p className={styles.message}>{message}</p>
      {actionLabel && (
        <button type="button" className={styles.action} onClick={handleAction}>
          {actionLabel}
        </button>
      )}
      <button
        type="button"
        className={styles.close}
        onClick={handleClose}
        aria-label="Fechar aviso"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  );
};
