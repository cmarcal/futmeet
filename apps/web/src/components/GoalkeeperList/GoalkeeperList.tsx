import { memo } from 'react';
import type { Player } from '../../types';
import { TeamCard } from '../TeamCard';

export interface GoalkeeperListProps {
  goalkeepers: Player[];
}

/** Picks a card color apart from the first teams. */
const GOALKEEPER_COLOR_INDEX = 7;

/** The goalkeepers of a game. They are outside every team, so they get a card of their own. */
export const GoalkeeperList = memo(({ goalkeepers }: GoalkeeperListProps) => {
  if (goalkeepers.length === 0) return null;

  return (
    <TeamCard
      team={{ id: 'goalkeepers', name: 'Goleiros', players: goalkeepers }}
      colorIndex={GOALKEEPER_COLOR_INDEX}
    />
  );
});
