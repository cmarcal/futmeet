import { memo } from 'react';
import type { Player } from '../../types';
import { GoalkeeperGloveIcon } from '../GoalkeeperGloveIcon';
import styles from './GoalkeeperList.module.css';

export interface GoalkeeperListProps {
  goalkeepers: Pick<Player, 'id' | 'name'>[];
}

/** The goalkeepers of a game. They are outside every team, so they get a block of their own. */
export const GoalkeeperList = memo(({ goalkeepers }: GoalkeeperListProps) => {
  if (goalkeepers.length === 0) return null;

  return (
    <section className={styles.card} aria-labelledby="goalkeepers-title">
      <header className={styles.header}>
        <GoalkeeperGloveIcon size={18} strokeWidth={1.75} />
        <h3 id="goalkeepers-title" className={styles.title}>
          Goleiros
        </h3>
        <span className={styles.count}>{goalkeepers.length}</span>
      </header>
      <ul className={styles.list}>
        {goalkeepers.map((player) => (
          <li key={player.id} className={styles.name} title={player.name}>
            {player.name}
          </li>
        ))}
      </ul>
    </section>
  );
});
