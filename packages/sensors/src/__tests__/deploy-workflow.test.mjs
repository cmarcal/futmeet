import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) =>
  readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const deploy = read('.github/workflows/deploy.yml');

const jobBlock = (text, name) => {
  const start = text.indexOf(`\n  ${name}:`);
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z-]+:\n/);
  return next === -1 ? rest : rest.slice(0, next + 1);
};

const check = jobBlock(deploy, 'check');
const job = jobBlock(deploy, 'deploy');
const stepNames = [...job.matchAll(/- name: (.+)/g)].map((m) => m[1]);
const runBlocks = [...deploy.matchAll(/run: (?:\|\n((?: {10}.*\n?)+)|(.+))/g)].map(
  (m) => m[1] ?? m[2]
);

describe('deploy.yml triggers', () => {
  const on = deploy.slice(deploy.indexOf('\non:'), deploy.indexOf('\nconcurrency:'));

  it('runs only on demand, never on push or pull request', () => {
    expect(on).toContain('workflow_dispatch:');
    expect(on).not.toContain('push:');
    expect(on).not.toContain('pull_request');
    expect(deploy).not.toContain('github.event_name');
    expect(deploy).not.toContain('CLOUDFLARE_DEPLOY_ENABLED');
  });

  it('offers preview and production, with preview as the default', () => {
    expect(on).toContain('options: [preview, production]');
    expect(on).toContain('default: preview');
  });

  it('starts both jobs only for the repository owner, including on a re-run', () => {
    const guard = 'if: github.triggering_actor == github.repository_owner';
    expect(check).toContain(guard);
    expect(job).toContain(guard);
    expect(deploy).not.toContain('github.actor');
  });

  it('never cancels a running deploy and serializes per target', () => {
    expect(deploy).toContain('cancel-in-progress: false');
    expect(deploy).toContain('group: deploy-${{ inputs.environment }}');
  });
});

describe('deploy.yml targets', () => {
  it('deploys the environment chosen in the input and nothing else', () => {
    expect(job).toContain('environment: ${{ inputs.environment }}');
    expect(job).toContain('DEPLOY_ENV: ${{ inputs.environment }}');
  });

  it('runs lint, typecheck and test before anything is deployed', () => {
    expect(check).toContain('npx turbo run lint typecheck test');
    expect(job).toContain('needs: [check]');
  });

  it('pins the Node version like ci.yml does', () => {
    expect(deploy.match(/node-version: '26\.13'/g)).toHaveLength(2);
    expect(deploy).not.toContain('node-version-file');
  });

  it('never hard-codes an environment in a wrangler command', () => {
    expect(deploy).not.toMatch(/--env (production|preview)/);
  });

  it('uses the environment selected by DEPLOY_ENV for every wrangler command', () => {
    const commands = [...job.matchAll(/command: (.+)/g)].map((m) => m[1]);
    expect(commands).toHaveLength(2);
    for (const command of commands) expect(command).toContain('--env ${{ env.DEPLOY_ENV }}');
  });
});

describe('deploy.yml supply chain and permissions', () => {
  const uses = [...deploy.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);

  it('pins GitHub actions to a major tag and third-party actions to a full commit SHA', () => {
    expect(uses.length).toBeGreaterThan(0);
    for (const action of uses) {
      if (action.startsWith('actions/')) expect(action).toMatch(/^actions\/[\w-]+@v\d+$/);
      else expect(action).toMatch(/^[\w-]+\/[\w-]+@[0-9a-f]{40}$/);
    }
    expect(uses.some((action) => action.startsWith('cloudflare/wrangler-action@'))).toBe(true);
  });

  it('grants the token read-only contents and nothing else', () => {
    expect(deploy).toMatch(/\npermissions:\n {2}contents: read\n/);
    expect(deploy).not.toMatch(/: write/);
  });

  it('uses only the two Cloudflare secrets and the smoke token, always through the secrets context', () => {
    const names = new Set([...deploy.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]));
    expect([...names].sort()).toEqual([
      'CLOUDFLARE_ACCOUNT_ID',
      'CLOUDFLARE_API_TOKEN',
      'SMOKE_TOKEN',
    ]);
    expect(deploy).not.toMatch(/(TOKEN|SECRET|KEY|ACCOUNT_ID):\s*(?!\$\{\{)[A-Za-z0-9]{12,}/);
  });

  it('gives secrets only to the wrangler steps and the smoke step env, never to a shell', () => {
    expect(runBlocks.length).toBeGreaterThan(1);
    for (const block of runBlocks) expect(block).not.toContain('secrets.');
    const secretLines = deploy.split('\n').filter((line) => line.includes('secrets.'));
    expect(secretLines).toHaveLength(5);
    expect(secretLines.filter((line) => line.includes('SMOKE_TOKEN'))).toEqual([
      '          SMOKE_TOKEN: ${{ secrets.SMOKE_TOKEN }}',
    ]);
    expect(deploy).not.toContain('--api-token');
  });

  it('keeps expressions out of shell scripts and never echoes a secret', () => {
    for (const block of runBlocks) {
      expect(block).not.toContain('${{');
      expect(block).not.toMatch(/echo[^\n]*(API_TOKEN|ACCOUNT_ID|secret)/i);
    }
  });

  it('does not set or print Worker secrets from CI', () => {
    expect(deploy).not.toContain('secret put');
    expect(deploy).not.toContain('secrets:');
  });
});

describe('deploy.yml order of operations', () => {
  const at = (label) => {
    const index = stepNames.findIndex((name) => name.startsWith(label));
    expect(index, `missing step: ${label}`).toBeGreaterThanOrEqual(0);
    return index;
  };

  it('installs, builds the web, migrates, deploys, then smoke tests', () => {
    const order = [
      'Checkout',
      'Install dependencies',
      'Build web',
      'Apply D1 migrations',
      'Deploy Worker',
      'Smoke test',
    ].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('builds the web with a same-origin API base before the deploy uploads it', () => {
    expect(job).toContain("VITE_API_URL: ''");
    expect(job).toContain('VITE_SENTRY_DSN: ${{ vars.VITE_SENTRY_DSN }}');
    expect(job).toContain('npx turbo run build --filter=@futmeet/web');
  });

  it('migrates and deploys the same environment, from the API workspace', () => {
    expect(job).toContain('command: d1 migrations apply DB --remote --env ${{ env.DEPLOY_ENV }}');
    expect(job).toContain('command: deploy --env ${{ env.DEPLOY_ENV }}');
    expect(job.match(/workingDirectory: apps\/api/g)).toHaveLength(2);
  });

  it('smoke tests the SPA fallback too and points to the rollback when it fails', () => {
    expect(job).toContain("SMOKE_CHECK_SPA: '1'");
    expect(job).toContain('bash scripts/smoke-test.sh "$SMOKE_BASE_URL"');
    expect(job).toContain('wrangler rollback --env $DEPLOY_ENV');
  });

  it('refuses to deploy without a smoke test URL', () => {
    expect(job).toContain('SMOKE_BASE_URL: ${{ vars.SMOKE_BASE_URL }}');
    expect(job).toContain('[ -z "$SMOKE_BASE_URL" ]');
  });
});

describe('workflow helpers', () => {
  it('splits a job out of the workflow text', () => {
    expect(job.startsWith('  deploy:')).toBe(true);
    expect(job).not.toContain('\n  check:');
  });
});
