export type { FeatureFlags } from '@futmeet/shared/types';

/** Row as D1 returns it: enabled is 0 or 1. */
export interface FeatureFlagRow {
  name: string;
  enabled: number;
}
