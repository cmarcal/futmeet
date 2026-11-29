import { Star } from 'lucide-react';
import type { Player } from '../../types';
import styles from './PlayerStatistics.module.css';

export interface PlayerStatisticsProps {
  players: Player[];
}

export const PlayerStatistics = ({ players }: PlayerStatisticsProps) => {
  const total = players.length;
  const priority = players.filter((p) => p.priority).length;

  const totalLabel =
    total === 0 ? 'Nenhum jogador ainda' : `${total} ${total === 1 ? 'jogador' : 'jogadores'}`;
  const priorityLabel = `${priority} ${priority === 1 ? 'prioridade' : 'prioridades'}`;

  return (
    <p className={styles.summary}>
      <span>{priority > 0 ? `${totalLabel}, ${priorityLabel}` : totalLabel}</span>
      {priority > 0 && <Star size={14} className={styles.star} aria-hidden="true" />}
    </p>
  );
};
