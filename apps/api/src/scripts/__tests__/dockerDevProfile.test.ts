import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const apiRoot = resolve(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(resolve(apiRoot, file), 'utf8');

const compose = read('docker-compose.yml');
const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };

const servicesOnProfile = (profile: string): string[] => {
  const servicesBlock = compose.split(/^services:\s*$/m)[1]?.split(/^volumes:/m)[0] ?? '';
  return servicesBlock
    .split(/^ {2}(?=[a-z]+:\s*$)/m)
    .filter((block) => new RegExp(`profiles:\\s*\\[[^\\]]*\\b${profile}\\b`).test(block))
    .map((block) => block.split(':')[0] as string);
};

describe('docker dev profile smoke contract', () => {
  it('starts only the db service on the dev profile', () => {
    expect(servicesOnProfile('dev')).toEqual(['db']);
  });

  it('keeps migrate and api on the deploy profile only', () => {
    expect(servicesOnProfile('deploy')).toEqual(['db', 'migrate', 'api']);
  });

  it('publishes Postgres on localhost:5432', () => {
    expect(compose).toMatch(/ports:\s*\n\s*- "5432:5432"/);
  });

  it('defines a healthcheck on db', () => {
    expect(compose).toContain('pg_isready');
  });

  it('docker:dev brings up the dev profile', () => {
    expect(pkg.scripts['docker:dev']).toBe('docker compose --profile dev up -d');
  });

  it('docker:down stops the db container', () => {
    expect(pkg.scripts['docker:down']).toMatch(/docker compose --profile (dev|deploy) down/);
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
    expect(compose).toContain('POSTGRES_PASSWORD: password');
    expect(compose).toContain('POSTGRES_DB: futmeet');
  });
});
