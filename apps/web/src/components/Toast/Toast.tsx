import { useEffect, useRef, useState } from 'react';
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
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed, setPressed] = useState(false);
  const paused = hovered || focused || pressed;
  const remaining = useRef(TOAST_DURATION_MS);
  const { id, message, actionLabel, onAction } = toast;

  // The timer runs only while the toast is untouched. Pausing keeps the time that is left, so
  // letting go resumes from there instead of starting over.
  useEffect(() => {
    if (paused) return;
    const startedAt = Date.now();
    const timer = setTimeout(() => onDismiss(id), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (Date.now() - startedAt));
    };
  }, [paused, id, onDismiss]);

  // A press ends wherever the pointer is released, also outside the toast after a drag, so the
  // release is listened for on the document while pressed.
  useEffect(() => {
    if (!pressed) return;
    const handlePressEnd = () => setPressed(false);
    document.addEventListener('pointerup', handlePressEnd);
    document.addEventListener('pointercancel', handlePressEnd);
    return () => {
      document.removeEventListener('pointerup', handlePressEnd);
      document.removeEventListener('pointercancel', handlePressEnd);
    };
  }, [pressed]);

  // Touch browsers emulate mouse hover after a tap and keep it until the next tap elsewhere, which
  // would leave the toast paused after the finger lifts. A touch press is handled as a press.
  const handleHoverStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'touch') return;
    setHovered(true);
  };
  const handleHoverEnd = () => setHovered(false);
  const handleFocus = () => setFocused(true);
  const handleBlur = (event: React.FocusEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setFocused(false);
  };
  const handlePressStart = () => setPressed(true);

  const handleAction = () => {
    onAction?.();
    onDismiss(id);
  };

  const handleClose = () => onDismiss(id);

  return (
    <div
      className={styles.toast}
      onPointerEnter={handleHoverStart}
      onPointerLeave={handleHoverEnd}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onPointerDown={handlePressStart}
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
