import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { useInRouterContext, useLocation } from 'react-router-dom';
import { Toast } from './Toast';
import type { ToastMessage } from './Toast';
import styles from './ToastProvider.module.css';

export const MAX_VISIBLE_TOASTS = 3;

export interface ShowToastOptions {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

interface ToastApi {
  showToast: (options: ShowToastOptions) => void;
}

// Without a provider (isolated component tests) showing a toast does nothing.
const ToastContext = createContext<ToastApi>({ showToast: () => undefined });

export const useToast = (): ToastApi => useContext(ToastContext);

// A toast belongs to the page it came from: its Undo acts on that page's room or game.
const DismissOnNavigate = ({ onNavigate }: { onNavigate: () => void }) => {
  const { pathname } = useLocation();
  useEffect(() => {
    onNavigate();
  }, [pathname, onNavigate]);
  return null;
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const clear = useCallback(() => {
    setToasts((current) => (current.length === 0 ? current : []));
  }, []);
  const inRouter = useInRouterContext();

  const showToast = useCallback((options: ShowToastOptions) => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, ...options }].slice(-MAX_VISIBLE_TOASTS));
  }, []);

  const api = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={api}>
      {inRouter && <DismissOnNavigate onNavigate={clear} />}
      {children}
      <div role="status" aria-live="polite" className={styles.region}>
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};
