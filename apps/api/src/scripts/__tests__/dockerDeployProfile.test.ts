import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const apiRoot = resolve(import.meta.dirname, '../../..');
const read = (file: string): string => readFileSync(resolve(apiRoot, file), 'utf8');

const compose = read('docker-compose.yml');
const dockerfile = read('Dockerfile');
const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
const indexSource = read('src/index.ts');

const serviceBlock = (name: string): string => {
  const servicesBlock = compose.split(/^services:\s*$/m)[1]?.split(/^volumes:/m)[0] ?? '';
  const blocks = servicesBlock.split(/^ {2}(?=[a-z]+:\s*$)/m);
  return blocks.find((block) => block.startsWith(`${name}:`)) ?? '';
};

describe('docker deploy profile smoke contract', () => {
  it('docker:deploy brings up the deploy profile detached', () => {
    expect(pkg.scripts['docker:deploy']).toBe('docker compose --profile deploy up -d');
  });

  it('docker:down tears down the deploy profile', () => {
    expect(pkg.scripts['docker:down']).toBe('docker compose --profile deploy down');
  });

  it('starts migrate only after db is healthy', () => {
    const migrate = serviceBlock('migrate');
    expect(migrate).toMatch(/depends_on:\s*\n\s*db:\s*\n\s*condition: service_healthy/);
    expect(serviceBlock('db')).toContain('healthcheck:');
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

  it('.env.example documents switching DATABASE_URL to the db host for deploy', () => {
    const env = read('.env.example');
    expect(env).toContain('Docker deploy (API in container): change to "db"');
    expect(env).toContain('@localhost:5432/futmeet');
  });
});
