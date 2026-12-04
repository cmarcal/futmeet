import { ArrowLeftRight, Shield, Target } from 'lucide-react';
import type { ComponentType, SVGAttributes } from 'react';
import { PLAYER_ROLES } from '@futmeet/shared/types';
import type { Player, PlayerRole } from '../types';
import { GoalkeeperGloveIcon } from '../components/GoalkeeperGloveIcon';

/** What a role icon accepts: the props shared by the Lucide icons and the custom glove. */
export type RoleIcon = ComponentType<{
  size?: number;
  strokeWidth?: number;
  className?: string;
  'aria-hidden'?: SVGAttributes<SVGSVGElement>['aria-hidden'];
}>;

export interface RoleMeta {
  label: string;
  /** Three-letter tag used on cards, results and in the shared text. */
  short: string;
  Icon: RoleIcon;
}

export const ROLE_META: Record<PlayerRole, RoleMeta> = {
  goalkeeper: { label: 'Goleiro', short: 'GOL', Icon: GoalkeeperGloveIcon },
  defender: { label: 'Defesa', short: 'DEF', Icon: Shield },
  midfielder: { label: 'Meio', short: 'MEI', Icon: ArrowLeftRight },
  attacker: { label: 'Ataque', short: 'ATA', Icon: Target },
};

export const NO_ROLE_LABEL = 'Sem posição';

export const ROLES: readonly PlayerRole[] = PLAYER_ROLES;

/** The roles a team can hold: every role except goalkeeper. */
export const OUTFIELD_ROLES: readonly PlayerRole[] = ROLES.filter((role) => role !== 'goalkeeper');

export type RoleCounts = Record<PlayerRole, number> & { none: number };

export const countByRole = (players: readonly Pick<Player, 'role'>[]): RoleCounts => {
  const counts: RoleCounts = { goalkeeper: 0, defender: 0, midfielder: 0, attacker: 0, none: 0 };
  for (const player of players) {
    counts[player.role ?? 'none'] += 1;
  }
  return counts;
};

/**
 * Goalkeepers are never shuffled into a team and do not count toward the teams, so every team size,
 * minimum and total works from `outfield`.
 */
export const splitGoalkeepers = <T extends Pick<Player, 'role'>>(
  players: readonly T[]
): { goalkeepers: T[]; outfield: T[] } => ({
  goalkeepers: players.filter((p) => p.role === 'goalkeeper'),
  outfield: players.filter((p) => p.role !== 'goalkeeper'),
});
