import { request } from './client';
import type { FeatureFlags } from '@futmeet/shared/types';

/** Every stored flag as { name: boolean }. A flag that is not in the answer is off. Needs no session. */
export const fetchFlags = (): Promise<FeatureFlags> =>
  request<FeatureFlags>('/flags', { anonymous: true });
