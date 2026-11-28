import { describe, expect, it } from 'vitest';
import {
  read,
  serviceBlock as findServiceBlock,
  servicesOnProfile as findServicesOnProfile,
} from './composeFixture';

const compose = read('docker-compose.yml');
const dockerfile = read('Dockerfile');
const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
const indexSource = read('src/index.ts');

const serviceBlock = (name: string): string => findServiceBlock(compose, name);

describe('docker deploy profile smoke contract', () => {
  it('has no web service, the front is deployed as static files (ADR 20260406-007)', () => {
    expect(compose).not.toMatch(/^ {2}web:/m);
    expect(compose).not.toContain('apps/web/Dockerfile');
    expect(compose).not.toContain('API_UPSTREAM');
    expect(compose).not.toContain('8080');
  });

  it('docker:deploy brings up the deploy profile detached', () => {
    expect(pkg.scripts['docker:deploy']).toBe('docker compose --profile deploy up -d');
  });

  it('docker:down tears down the deploy profile', () => {
    expect(pkg.scripts['docker:down']).toBe('docker compose --profile deploy down');
  });

  it('keeps the database out of the deploy profile (managed Postgres, no db dependency)', () => {
    expect(serviceBlock('migrate')).not.toContain('db:');
    expect(serviceBlock('migrate')).not.toContain('service_healthy');
    expect(serviceBlock('api')).not.toMatch(/depends_on:\s*\n\s*db:/);
    expect(findServicesOnProfile(compose, 'deploy')).not.toContain('db');
    expect(serviceBlock('db')).toContain('profiles: [dev]');
  });

  it('forces NODE_ENV=production on migrate and api so the database URL guard runs', () => {
    expect(serviceBlock('migrate')).toMatch(/environment:\s*\n\s*NODE_ENV: production/);
    expect(serviceBlock('api')).toMatch(/environment:\s*\n\s*NODE_ENV: production/);
  });

  it('starts api only after migrate exits successfully', () => {
    expect(serviceBlock('api')).toMatch(
      /depends_on:\s*\n\s*migrate:\s*\n\s*condition: service_completed_successfully/
    );
  });

  it('builds migrate and api from the matching Dockerfile stages', () => {
    expect(serviceBlock('migrate')).toContain('target: migrate');
    expect(serviceBlock('api')).toContain('target: runtime');
    expect(dockerfile).toMatch(/FROM .* AS migrate/);
    expect(dockerfile).toMatch(/FROM .* AS runtime/);
  });

  it('runs migrations automatically via the migrate stage command', () => {
    expect(dockerfile).toContain('"src/scripts/db.ts", "migrate:latest"');
  });

  it('publishes the API on port 3001 and reads env from .env', () => {
    expect(serviceBlock('api')).toContain('- "3001:3001"');
    expect(serviceBlock('api')).toContain('env_file: .env');
    expect(serviceBlock('migrate')).toContain('env_file: .env');
    expect(dockerfile).toContain('EXPOSE 3001');
  });

  it('serves /health returning status ok and listens on 0.0.0.0', () => {
    expect(indexSource).toContain("fastify.get('/health', async () => ({ status: 'ok' }))");
    expect(indexSource).toContain("host: '0.0.0.0'");
  });

  it('.env.example documents the managed production DATABASE_URL with TLS', () => {
    const env = read('.env.example');
    expect(env).toContain('sslmode=require');
    expect(env).toContain('GitHub Secrets');
    expect(env).toContain('@localhost:5432/futmeet');
  });
});
