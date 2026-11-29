import { memo } from 'react';
import { Star, Users } from 'lucide-react';
import type { Team } from '../../types';
import styles from './TeamCard.module.css';

export interface TeamCardProps {
  team: Team;
  /** Position of the team in the list; picks the header color and wraps after 8. */
  colorIndex?: number;
}

const teamColors = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--team-color-${n})`);

export const TeamCard = memo(({ team, colorIndex = 0 }: TeamCardProps) => {
  const cardColor = teamColors[colorIndex % teamColors.length];

  return (
    <article className={styles.card} style={{ '--team-color': cardColor } as React.CSSProperties}>
      <header className={styles.header}>
        <Users size={20} aria-hidden="true" />
        <h3 className={styles.title}>{team.name}</h3>
        <span className={styles.count}>
          {team.players.length} jogador{team.players.length !== 1 ? 'es' : ''}
        </span>
      </header>
      <section className={styles.players}>
        {team.players.length === 0 ? (
          <p className={styles.emptyMessage}>Nenhum jogador atribuído</p>
        ) : (
          <ol className={styles.playersList}>
            {team.players.map((player, index) => (
              <li key={player.id} className={styles.player} data-priority={player.priority}>
                <span className={styles.position} aria-hidden="true">
                  {index + 1}
                </span>
                <span className={styles.name} title={player.name}>
                  {player.name}
                </span>
                {player.priority && (
                  <span className={styles.priorityBadge}>
                    <Star size={14} aria-hidden="true" />
                    <span className={styles.srOnly}>Prioridade</span>
                  </span>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </article>
  );
});
