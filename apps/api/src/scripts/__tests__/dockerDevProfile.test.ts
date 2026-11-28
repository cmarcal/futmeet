import { describe, expect, it } from 'vitest';
import { read, servicesOnProfile as findServicesOnProfile } from './composeFixture';

const compose = read('docker-compose.yml');
const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };

const servicesOnProfile = (profile: string): string[] => findServicesOnProfile(compose, profile);

describe('docker dev profile smoke contract', () => {
  it('starts only the db service on the dev profile', () => {
    expect(servicesOnProfile('dev')).toEqual(['db']);
  });

  it('keeps db off the deploy profile; migrate, api and web run there only', () => {
    expect(servicesOnProfile('deploy')).toEqual(['migrate', 'api', 'web']);
  });

  it('publishes Postgres on the loopback interface only', () => {
    expect(compose).toMatch(/ports:\s*\n\s*- "127\.0\.0\.1:5432:5432"/);
    expect(compose).not.toMatch(/- "5432:5432"/);
  });

  it('defines a healthcheck on db', () => {
    expect(compose).toContain('pg_isready');
  });

  it('does not hard-require API_KEY, so dev commands run without it', () => {
    expect(compose).toContain('API_KEY: ${API_KEY:-}');
    expect(compose).not.toContain('${API_KEY:?');
  });

  it('docker:dev brings up the dev profile', () => {
    expect(pkg.scripts['docker:dev']).toBe('docker compose --profile dev up -d');
  });

  it('docker:down stops the db container', () => {
    expect(pkg.scripts['docker:down']).toBe('docker compose --profile deploy down');
  });

  it('db:status and db:migrate use the db script with the env file', () => {
    expect(pkg.scripts['db:status']).toContain('src/scripts/db.ts migrate:status');
    expect(pkg.scripts['db:migrate']).toContain('src/scripts/db.ts migrate:latest');
    expect(pkg.scripts['db:migrate']).toContain('--env-file=.env');
  });

  it('.env.example points DATABASE_URL at localhost:5432 matching compose credentials', () => {
    expect(read('.env.example')).toContain(
      'DATABASE_URL=postgresql://postgres:password@localhost:5432/futmeet'
    );
    expect(compose).toContain('POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:-password}');
    expect(compose).toContain('POSTGRES_DB: futmeet');
  });
});
