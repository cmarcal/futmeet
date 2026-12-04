import { Star, User } from 'lucide-react';
import type { Player } from '../../types';
import { NO_ROLE_LABEL, ROLES, ROLE_META, countByRole } from '../../utils/roles';
import styles from './PlayerStatistics.module.css';

export interface PlayerStatisticsProps {
  players: Player[];
}

export const PlayerStatistics = ({ players }: PlayerStatisticsProps) => {
  // Goalkeepers are not part of the teams, so the total leaves them out and their chip counts them.
  const total = players.filter((p) => p.role !== 'goalkeeper').length;
  const priority = players.filter((p) => p.priority).length;
  const counts = countByRole(players);

  return (
    <div className={styles.summary}>
      <p className={styles.total}>{`${total} ${total === 1 ? 'jogador' : 'jogadores'}`}</p>
      <div className={styles.chips}>
        <span
          role="img"
          aria-label={`Prioridade: ${priority}`}
          className={`${styles.chip} ${styles.chipPriority}`}
        >
          <Star size={14} strokeWidth={1.75} fill="currentColor" aria-hidden="true" />
          <span aria-hidden="true">{priority}</span>
        </span>
        {ROLES.map((role) => {
          const { Icon, label } = ROLE_META[role];
          return (
            <span
              key={role}
              role="img"
              aria-label={`${label}: ${counts[role]}`}
              className={styles.chip}
              data-empty={counts[role] === 0}
            >
              <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
              <span aria-hidden="true">{counts[role]}</span>
            </span>
          );
        })}
        <span
          role="img"
          aria-label={`${NO_ROLE_LABEL}: ${counts.none}`}
          className={styles.chip}
          data-empty={counts.none === 0}
        >
          <User size={14} strokeWidth={1.75} aria-hidden="true" />
          <span aria-hidden="true">{counts.none}</span>
        </span>
      </div>
    </div>
  );
};
