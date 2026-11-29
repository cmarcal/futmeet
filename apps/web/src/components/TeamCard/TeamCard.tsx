import { memo } from 'react';
import { Users } from 'lucide-react';
import { PlayerCard } from '../PlayerCard';
import type { Team } from '../../types';
import styles from './TeamCard.module.css';

export interface TeamCardProps {
  team: Team;
  showPlayerActions?: boolean;
  teamColor?: string;
}

const teamColors = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--team-color-${n})`);

export const TeamCard = memo(({ team, showPlayerActions = false, teamColor }: TeamCardProps) => {
  const colorIndex = parseInt(team.id.replace(/\D/g, '')) || 0;
  const cardColor = teamColor || teamColors[colorIndex % teamColors.length];

  return (
    <article className={styles.card} style={{ '--team-color': cardColor } as React.CSSProperties}>
      <header className={styles.header}>
        <div className={styles.titleRow}>
          <div className={styles.iconWrapper}>
            <Users size={24} aria-hidden="true" />
          </div>
          <div className={styles.titleInfo}>
            <h3 className={styles.title}>{team.name}</h3>
            <span className={styles.count}>
              {team.players.length} jogador{team.players.length !== 1 ? 'es' : ''}
            </span>
          </div>
        </div>
      </header>
      <section className={styles.players}>
        {team.players.length === 0 ? (
          <p className={styles.emptyMessage}>Nenhum jogador atribuído</p>
        ) : (
          <ul className={styles.playersList}>
            {team.players.map((player, index) => (
              <li key={player.id}>
                <PlayerCard player={player} index={index} showActions={showPlayerActions} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </article>
  );
});
