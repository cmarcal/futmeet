import { memo, type ReactNode } from 'react';
import { TeamCard } from '../TeamCard';
import { Alert } from '../Alert';
import type { Team } from '../../types';
import styles from './TeamList.module.css';

export interface TeamListProps {
  teams: Team[];
  emptyMessage?: string;
  /** Extra card shown after the teams, in the same grid. */
  children?: ReactNode;
}

export const TeamList = memo(
  ({
    teams,
    emptyMessage = 'Nenhum time disponível. Sorteie os jogadores para gerar os times.',
    children,
  }: TeamListProps) => {
    if (teams.length === 0) {
      return (
        <div className={styles.empty}>
          <Alert variant="info">{emptyMessage}</Alert>
        </div>
      );
    }

    return (
      <div className={styles.list} role="list">
        {teams.map((team, index) => (
          <div key={team.id} role="listitem" className={styles.item}>
            <TeamCard team={team} colorIndex={index} />
          </div>
        ))}
        {children && <div className={styles.item}>{children}</div>}
      </div>
    );
  }
);
