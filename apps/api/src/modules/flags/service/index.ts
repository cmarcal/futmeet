import type { FeatureFlags } from '@modules/flags/entity/index.js';
import type { FlagRepository } from '@modules/flags/repository/index.js';

export class FlagService {
  constructor(private readonly flagRepo: FlagRepository) {}

  async getFlags(): Promise<FeatureFlags> {
    return this.flagRepo.findAll();
  }
}
