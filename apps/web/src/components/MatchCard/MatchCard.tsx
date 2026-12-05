import type { ReactNode } from 'react';
import styles from './MatchCard.module.css';

export interface MatchCardProps {
  children: ReactNode;
}

/** One card for several parts. A thin divider separates the parts; each part drops its own card chrome. */
export const MatchCard = ({ children }: MatchCardProps) => (
  <div className={styles.card}>{children}</div>
);
