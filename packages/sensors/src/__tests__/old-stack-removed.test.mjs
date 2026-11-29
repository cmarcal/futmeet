import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const read = (path) => readFileSync(resolve(root, path), 'utf8').replace(/\r\n/g, '\n');
const exists = (path) => existsSync(resolve(root, path));

describe('the Docker, Postgres and Fastify stack is gone', () => {
  it.each([
    '.github/workflows/cd.yml',
    '.github/workflows/deploy-web.yml',
    'apps/api/Dockerfile',
    'apps/api/docker-compose.yml',
    '.dockerignore',
    'apps/api/knexfile.ts',
    'apps/api/.env.example',
    'apps/api/src/scripts',
    'apps/api/src/migrations',
    'apps/api/src/seeds',
    'apps/api/src/core/framework/postgres',
    'scripts/deploy-remote.sh',
    'scripts/deploy-web',
    'docs/runbooks/continuous-deployment.md',
    'docs/runbooks/web-static-deploy.md',
  ])('%s does not exist', (path) => {
    expect(exists(path)).toBe(false);
  });

  it('keeps the D1 migrations and the seed', () => {
    expect(exists('apps/api/migrations/0001_create_rooms.sql')).toBe(true);
    expect(exists('apps/api/seeds/01_initial_data.sql')).toBe(true);
  });

  it('has no Knex, pg, Fastify or Ajv dependency and no db: or docker: script', () => {
    const api = JSON.parse(read('apps/api/package.json'));
    const names = Object.keys({ ...api.dependencies, ...api.devDependencies });
    for (const name of ['knex', 'pg', '@types/pg', 'ajv']) expect(names).not.toContain(name);
    expect(names.filter((name) => name.includes('fastify'))).toEqual([]);
    expect(Object.keys(api.scripts).filter((name) => /^(db|docker):/.test(name))).toEqual([]);
    expect(Object.keys(JSON.parse(read('package.json')).scripts)).not.toContain('db:check');
  });

  it('has no Postgres or Docker job in CI', () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).not.toMatch(/postgres|docker|ghcr/i);
    expect(ci).toContain('d1-migrations:');
  });

  it('keeps deploy.yml as the only deploy workflow', () => {
    const workflows = readdirSync(resolve(root, '.github/workflows'));
    expect(workflows.filter((name) => /deploy|cd/.test(name))).toEqual(['deploy.yml']);
  });
});

describe('cutover runbook', () => {
  const runbook = read('docs/runbooks/cloudflare-cutover-and-rollback.md');

  it('has the ordered human checklist, the retirement window and the secrets to delete', () => {
    expect(runbook).toContain('Default window: **7 days**');
    const numbers = [...runbook.matchAll(/^- \[ \] (\d+)\./gm)].map((m) => Number(m[1]));
    expect(numbers.length).toBeGreaterThanOrEqual(15);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    for (const name of [
      'DEPLOY_SSH_KEY',
      'DATABASE_URL',
      'AWS_SECRET_ACCESS_KEY',
      'GCS_SERVICE_ACCOUNT_KEY',
    ]) {
      expect(runbook).toContain(name);
    }
  });

  it('documents each rollback path and the Time Travel retention with its source', () => {
    for (const term of [
      'wrangler rollback --env production',
      'wrangler d1 time-travel restore',
      'wrangler d1 export',
      '7 days on the Workers Free plan',
      'developers.cloudflare.com/d1/reference/time-travel',
      'Fallback: keep the Postgres data',
    ]) {
      expect(runbook).toContain(term);
    }
  });

  it('asks the owner to confirm the data is disposable', () => {
    expect(runbook).toMatch(/- \[ \] 1\. Confirm the data is disposable/);
  });
});

describe('ADR statuses', () => {
  const adrDir = resolve(root, 'src/docs/adr');
  const status = (prefix) => {
    const file = readdirSync(adrDir).find((name) => name.startsWith(prefix));
    return /^\* Status: (.*)$/m.exec(read(`src/docs/adr/${file}`))?.[1] ?? '';
  };

  it.each([
    '20260406-001',
    '20260406-004',
    '20260406-005',
    '20260406-007',
    '20260406-008',
    '20260406-010',
  ])('%s is superseded with a pointer', (prefix) => {
    expect(status(prefix)).toMatch(/^superseded by ADR-\d{3}/);
  });

  it('records the hosting target and the disposable data decisions', () => {
    expect(status('20261129-026')).toBe('accepted');
    expect(status('20261129-027')).toMatch(/^accepted, pending owner confirmation/);
  });
});

describe('AI guidance does not bring the old stack back', () => {
  it('renamed the Fastify and pg skills', () => {
    for (const name of ['api-hono-module', 'api-d1-writes']) {
      expect(exists('.claude/skills/' + name + '/SKILL.md')).toBe(true);
    }
    for (const name of ['api-fastify-module', 'api-pg-transaction-lock']) {
      expect(exists('.claude/skills/' + name)).toBe(false);
    }
  });

  it('CLAUDE.md names D1, not Postgres, Knex or the docker scripts', () => {
    const claude = read('CLAUDE.md');
    expect(claude).toContain('D1');
    expect(claude).not.toMatch(
      /db:up|docker compose|npm run docker|PostgreSQL|api-fastify-module|api-pg-transaction-lock/
    );
  });

  it('skills tell agents not to use row locks or a pg pool', () => {
    const writes = read('.claude/skills/api-d1-writes/SKILL.md');
    expect(writes).toContain('no `SELECT ... FOR UPDATE`');
    expect(read('.claude/skills/ci-cd-github-actions/SKILL.md')).toContain('do not add one');
  });
});
