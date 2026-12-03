import { ArrowLeftRight, Shield, Target, type LucideIcon } from 'lucide-react';
import { PLAYER_ROLES } from '@futmeet/shared/types';
import type { Player, PlayerRole } from '../types';

export interface RoleMeta {
  label: string;
  /** Three-letter tag used on cards, results and in the shared text. */
  short: string;
  Icon: LucideIcon;
}

export const ROLE_META: Record<PlayerRole, RoleMeta> = {
  defender: { label: 'Defesa', short: 'DEF', Icon: Shield },
  midfielder: { label: 'Meio', short: 'MEI', Icon: ArrowLeftRight },
  attacker: { label: 'Ataque', short: 'ATA', Icon: Target },
};

export const NO_ROLE_LABEL = 'Sem posição';

export const ROLES: readonly PlayerRole[] = PLAYER_ROLES;

export type RoleCounts = Record<PlayerRole, number> & { none: number };

export const countByRole = (players: readonly Pick<Player, 'role'>[]): RoleCounts => {
  const counts: RoleCounts = { defender: 0, midfielder: 0, attacker: 0, none: 0 };
  for (const player of players) {
    counts[player.role ?? 'none'] += 1;
  }
  return counts;
};
