import { memo } from 'react';
import { Star } from 'lucide-react';
import type { Player, Team } from '../../types';
import { NO_ROLE_LABEL, OUTFIELD_ROLES, ROLE_META, countByRole } from '../../utils/roles';
import styles from './TeamCard.module.css';

export interface TeamCardProps {
  team: Team;
  /** Position of the team in the list; picks the header color and wraps after 8. */
  colorIndex?: number;
}

const RoleTag = ({ role }: { role: Player['role'] }) => {
  if (!role) return <span className="sr-only">{NO_ROLE_LABEL}</span>;
  const { Icon, short, label } = ROLE_META[role];
  return (
    <span className={styles.roleTag} role="img" aria-label={label}>
      <Icon size={12} strokeWidth={1.75} aria-hidden="true" />
      <span aria-hidden="true">{short}</span>
    </span>
  );
};

const teamColors = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--results-team-${n})`);

export const TeamCard = memo(({ team, colorIndex = 0 }: TeamCardProps) => {
  const cardColor = teamColors[colorIndex % teamColors.length];
  const counts = countByRole(team.players);
  // Goalkeepers are not in the mix, so a card of only goalkeepers has no mix.
  const hasRoles = OUTFIELD_ROLES.some((role) => counts[role] > 0);

  return (
    <article className={styles.card} style={{ '--team-color': cardColor } as React.CSSProperties}>
      <header className={styles.header}>
        <span className={styles.dot} aria-hidden="true" />
        <h3 className={styles.title}>{team.name}</h3>
        <span className={styles.count}>
          {team.players.length} jogador{team.players.length !== 1 ? 'es' : ''}
        </span>
      </header>
      {hasRoles && (
        <ul className={styles.mix} aria-label="Posições do time">
          {OUTFIELD_ROLES.map((role) => {
            const { Icon, short, label } = ROLE_META[role];
            return (
              <li
                key={role}
                className={styles.mixItem}
                data-empty={counts[role] === 0}
                aria-label={`${label}: ${counts[role]}`}
              >
                <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                <span aria-hidden="true">{`${short} ${counts[role]}`}</span>
              </li>
            );
          })}
        </ul>
      )}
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
                <RoleTag role={player.role} />
                {player.priority && (
                  <span className={styles.priorityBadge}>
                    <Star size={14} aria-hidden="true" />
                    <span>Prioridade</span>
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
