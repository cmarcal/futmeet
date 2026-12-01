import { useNavigate } from 'react-router-dom';
import { CloudOff, House, RefreshCw, SearchX, TriangleAlert, WifiOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Layout } from '../Layout';
import { Button } from '../Button';
import { Skeleton } from '../Skeleton';
import {
  getApiErrorKind,
  getApiErrorMessage,
  getApiErrorTitle,
  isNotFoundError,
} from '../../utils/apiErrors';
import type { ApiErrorKind } from '../../utils/apiErrors';
import { ERROR_MESSAGES } from '../../utils/errorMessages';
import styles from './PageState.module.css';

export type PageStateSubject = 'game' | 'room' | 'page';

export interface PageStateProps {
  isLoading: boolean;
  error: Error | null;
  subject?: PageStateSubject;
  onRetry?: () => void;
}

const ERROR_ICONS: Record<ApiErrorKind, LucideIcon> = {
  quota: CloudOff,
  unavailable: CloudOff,
  network: WifiOff,
  generic: TriangleAlert,
};

const NOT_FOUND_COPY: Record<PageStateSubject, { title: string; message: string }> = {
  game: { title: 'Jogo não encontrado', message: ERROR_MESSAGES.GAME_NOT_FOUND },
  room: { title: 'Sala não encontrada', message: ERROR_MESSAGES.ROOM_NOT_FOUND },
  page: { title: 'Página não encontrada', message: ERROR_MESSAGES.PAGE_NOT_FOUND },
};

const reloadPage = () => globalThis.location.reload();

export const NotFoundState = ({ subject = 'game' }: { subject?: PageStateSubject }) => {
  const navigate = useNavigate();
  const { title, message } = NOT_FOUND_COPY[subject];

  const handleGoHome = () => {
    navigate('/');
  };

  return (
    <Layout>
      <div className={styles.state} role="alert">
        <span className={styles.icon} aria-hidden="true">
          <SearchX size={28} />
        </span>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.message}>{message}</p>
        <Button className={styles.action} onClick={handleGoHome}>
          <House size={18} aria-hidden="true" /> Voltar ao início
        </Button>
      </div>
    </Layout>
  );
};

export const PageSkeleton = () => (
  <Layout>
    <div className={styles.skeleton} role="status" aria-busy="true">
      <span className={styles.srOnly}>Carregando</span>
      <Skeleton className={styles.skeletonTitle} />
      <Skeleton className={styles.skeletonSubtitle} />
      <Skeleton variant="card" className={styles.skeletonInput} />
      <div className={styles.skeletonList}>
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} variant="card" />
        ))}
      </div>
    </div>
  </Layout>
);

export const PageState = ({ isLoading, error, subject = 'game', onRetry }: PageStateProps) => {
  if (error && isNotFoundError(error)) {
    return <NotFoundState subject={subject} />;
  }

  if (error) {
    const Icon = ERROR_ICONS[getApiErrorKind(error)];
    return (
      <Layout>
        <div className={styles.state} role="alert">
          <span className={styles.icon} aria-hidden="true">
            <Icon size={28} />
          </span>
          <h1 className={styles.title}>{getApiErrorTitle(error)}</h1>
          <p className={styles.message}>{getApiErrorMessage(error)}</p>
          <Button className={styles.action} onClick={onRetry ?? reloadPage}>
            <RefreshCw size={18} aria-hidden="true" /> Tentar novamente
          </Button>
        </div>
      </Layout>
    );
  }

  if (isLoading) {
    return <PageSkeleton />;
  }

  return null;
};
