import { describe, expect, it } from 'vitest';
import { assertProductionDatabaseUrl } from '../databaseUrl.js';

const good = 'postgresql://app:s3cr3t-Xk29@db.example.neon.tech/futmeet?sslmode=require';

describe('assertProductionDatabaseUrl', () => {
  it('accepts a real credential with TLS in production', () => {
    expect(() => assertProductionDatabaseUrl(good, 'production')).not.toThrow();
  });

  it('accepts verify-full and verify-ca', () => {
    expect(() =>
      assertProductionDatabaseUrl(good.replace('require', 'verify-full'), 'production')
    ).not.toThrow();
    expect(() =>
      assertProductionDatabaseUrl(good.replace('require', 'verify-ca'), 'production')
    ).not.toThrow();
  });

  it('skips every check outside production', () => {
    expect(() =>
      assertProductionDatabaseUrl(
        'postgresql://postgres:password@localhost:5432/futmeet',
        'development'
      )
    ).not.toThrow();
  });

  it.each(['password', 'postgres', 'Password', 'change-me'])(
    'rejects the default password %s in production',
    (pw) => {
      expect(() =>
        assertProductionDatabaseUrl(`postgresql://u:${pw}@h/db?sslmode=require`, 'production')
      ).toThrow('default password');
    }
  );

  it('rejects a URL with no password in production', () => {
    expect(() =>
      assertProductionDatabaseUrl('postgresql://app@h/db?sslmode=require', 'production')
    ).toThrow('no password');
  });

  it('rejects a missing or weak sslmode in production', () => {
    expect(() => assertProductionDatabaseUrl('postgresql://u:x9y8z7@h/db', 'production')).toThrow(
      'sslmode'
    );
    expect(() =>
      assertProductionDatabaseUrl('postgresql://u:x9y8z7@h/db?sslmode=disable', 'production')
    ).toThrow('sslmode');
  });

  it('rejects an unparseable URL without echoing it', () => {
    expect(() => assertProductionDatabaseUrl('not a url', 'production')).toThrow(
      'DATABASE_URL is not a valid URL'
    );
  });
});
