import type { Db } from '@core/framework/d1/index.js';
import type { FeatureFlagRow, FeatureFlags } from '@modules/flags/entity/index.js';
import { FlagQuery, rowsToFlags } from '@modules/flags/query/index.js';

type FlagQueryFactory = (db: Db) => FlagQuery;

export class FlagRepository {
  private readonly q: FlagQuery;

  constructor(db: Db, queryFactory: FlagQueryFactory = (d) => new FlagQuery(d)) {
    this.q = queryFactory(db);
  }

  async findAll(): Promise<FeatureFlags> {
    const { results } = await this.q.selectAll().all<FeatureFlagRow>();
    return rowsToFlags(results);
  }
}
