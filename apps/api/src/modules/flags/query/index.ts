import type { D1PreparedStatement, Db } from '@core/framework/d1/index.js';
import type { FeatureFlagRow, FeatureFlags } from '@modules/flags/entity/index.js';

/** Statement builders for feature_flags. Read only: flags are written by `npm run flag:set`. */
export class FlagQuery {
  constructor(private readonly db: Db) {}

  selectAll(): D1PreparedStatement {
    return this.db.prepare('SELECT name, enabled FROM feature_flags ORDER BY name');
  }
}

/** Only a stored 1 turns a flag on; a name with no row is absent, which callers read as off. */
export const rowsToFlags = (rows: FeatureFlagRow[]): FeatureFlags =>
  Object.fromEntries(rows.map((row) => [row.name, row.enabled === 1]));
