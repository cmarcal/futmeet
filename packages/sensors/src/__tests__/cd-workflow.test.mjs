import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path) =>
  readFileSync(new URL(`../../../../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

const cd = read('.github/workflows/cd.yml');
const ci = read('.github/workflows/ci.yml');
const script = read('scripts/deploy-remote.sh');

const jobBlock = (text, name) => {
  const start = text.indexOf(`\n  ${name}:`);
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z-]+:\n/);
  return next === -1 ? rest : rest.slice(0, next + 1);
};

describe('cd.yml triggers', () => {
  it('runs only on v* tags and manual dispatch', () => {
    const on = cd.slice(cd.indexOf('\non:'), cd.indexOf('\nconcurrency:'));
    expect(on).toContain("tags: ['v*']");
    expect(on).toContain('workflow_dispatch:');
    expect(on).not.toMatch(/branches:/);
    expect(on).not.toContain('pull_request');
  });

  it('never cancels a running deploy', () => {
    expect(cd).toContain('cancel-in-progress: false');
  });

  it('defaults to read-only token permissions', () => {
    expect(cd).toMatch(/\npermissions:\n {2}contents: read\n/);
  });
});

describe('cd.yml images job', () => {
  const images = jobBlock(cd, 'images');

  it('pushes api and migrate images tagged with the commit SHA', () => {
    for (const [name, target] of [
      ['api', 'runtime'],
      ['migrate', 'migrate'],
    ]) {
      expect(images).toContain(`-${name}:\${{ github.sha }}`);
      expect(images).toContain(`target: ${target}`);
    }
    expect(images.match(/push: true/g)).toHaveLength(2);
  });

  it('is the only job with packages write', () => {
    expect(images).toContain('packages: write');
    expect(jobBlock(cd, 'deploy')).not.toContain('packages: write');
  });
});

describe('cd.yml deploy job', () => {
  const deploy = jobBlock(cd, 'deploy');

  it('waits for the images and the protected production environment', () => {
    expect(deploy).toContain('needs: images');
    expect(deploy).toContain('environment: production');
  });

  it('skips cleanly when any production secret is missing', () => {
    expect(deploy).toContain('id: gate');
    expect(deploy).toContain('configured=false');
    const guarded = deploy.split('\n      - name: ').slice(2);
    expect(guarded.length).toBeGreaterThan(0);
    guarded.forEach((step) =>
      expect(step).toContain("if: steps.gate.outputs.configured == 'true'")
    );
  });

  it('requires every secret the ADR lists', () => {
    for (const name of [
      'DEPLOY_HOST',
      'DEPLOY_USER',
      'DEPLOY_SSH_KEY',
      'DEPLOY_KNOWN_HOSTS',
      'DATABASE_URL',
      'API_KEY',
      'SESSION_SECRET',
      'ALLOWED_ORIGINS',
    ]) {
      expect(deploy).toContain(`${name}: \${{ secrets.${name} }}`);
    }
  });

  it('checks the host key strictly', () => {
    expect(deploy).toContain('StrictHostKeyChecking=yes');
  });
});

describe('web image removal (static deploy)', () => {
  it('has no web image or apps/web/Dockerfile reference in cd.yml and deploy-remote.sh', () => {
    for (const text of [cd, script]) {
      expect(text).not.toContain('apps/web/Dockerfile');
      expect(text).not.toMatch(/-web:|futmeet-web|web=/);
    }
  });
});

describe('cd.yml secrets hygiene', () => {
  it('references secrets only through the secrets context', () => {
    expect(cd).not.toMatch(/(password|token|key):\s*(?!\$\{\{)[A-Za-z0-9+/=_-]{16,}/i);
  });
});

describe('ci.yml docker job', () => {
  const docker = jobBlock(ci, 'docker');

  it('builds the api and migrate targets without pushing', () => {
    expect(docker).toContain('apps/api/Dockerfile');
    expect(docker).not.toContain('apps/web/Dockerfile');
    expect(docker.match(/push: false/g)).toHaveLength(2);
    expect(docker).not.toContain('push: true');
    expect(docker).not.toContain('docker/login-action');
  });

  it('runs on the existing pull request trigger', () => {
    expect(ci).toMatch(/pull_request:\s+branches: \[main\]/);
  });
});

describe('Dockerfile installs', () => {
  it('skip the root prepare script, which needs git and the hooks directory', () => {
    for (const path of ['apps/api/Dockerfile']) {
      const installs = read(path).match(/^RUN npm ci.*$/gm) ?? [];
      expect(installs.length).toBeGreaterThan(0);
      installs.forEach((line) => expect(line).toContain('--ignore-scripts'));
    }
  });
});

describe('api Dockerfile nested dependencies', () => {
  it('copies apps/api/node_modules wherever the root node_modules is copied', () => {
    const dockerfile = read('apps/api/Dockerfile');
    for (const stage of ['deps', 'prod-deps']) {
      const root =
        dockerfile.match(new RegExp(`COPY --from=${stage} /app/node_modules `, 'g')) ?? [];
      const nested =
        dockerfile.match(new RegExp(`COPY --from=${stage} /app/apps/api/node_modules `, 'g')) ?? [];
      expect(root.length).toBeGreaterThan(0);
      expect(nested).toHaveLength(root.length);
    }
  });
});

describe('secrets runbook', () => {
  const runbook = read('docs/runbooks/secrets.md');

  it('names every production secret the workflow reads', () => {
    const names = [...cd.matchAll(/secrets\.([A-Z_]+)/g)]
      .map((match) => match[1])
      .filter((name) => name !== 'GITHUB_TOKEN');
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) expect(runbook).toContain(`\`${name}\``);
  });

  it('documents rotation without containing a credential-looking value', () => {
    expect(runbook).toContain('## Rotation');
    expect(runbook).not.toMatch(/postgres(ql)?:\/\/[^\s:]+:(?!PASSWORD)[^\s@]+@/);
  });
});

describe('deploy-remote.sh', () => {
  it('fails fast', () => {
    expect(script).toContain('set -euo pipefail');
  });

  it('migrates before replacing the API, and waits for it to be healthy', () => {
    const migrate = script.indexOf('"$migrate"');
    const apiRun = script.indexOf('--name futmeet-api');
    const health = script.indexOf('healthy');
    expect(migrate).toBeGreaterThan(-1);
    expect(migrate).toBeLessThan(apiRun);
    expect(apiRun).toBeLessThan(health);
  });

  it('aborts when the API never becomes healthy', () => {
    expect(script).toMatch(/\[ "\$status" != healthy \][\s\S]*exit 1/);
  });

  it('passes secrets by name, never by value on a command line', () => {
    expect(script).toMatch(/-e DATABASE_URL\b(?!=)/);
    expect(script).toMatch(/-e API_KEY\b(?!=)/);
    expect(script).toMatch(/-e SESSION_SECRET\b(?!=)/);
    expect(script).not.toMatch(/-e (DATABASE_URL|API_KEY|SESSION_SECRET|ALLOWED_ORIGINS)=/);
    expect(script).toContain('--password-stdin');
  });
});

describe('ci.yml worker-smoke job', () => {
  const smoke = jobBlock(ci, 'worker-smoke');

  it('boots the Worker with wrangler dev on a migrated local D1', () => {
    expect(smoke).toContain('npm run d1:migrate');
    expect(smoke).toContain('wrangler dev');
    expect(smoke).toContain('.dev.vars.example');
  });

  it('runs the shared smoke script against the local URL without secrets', () => {
    expect(smoke).toContain('bash scripts/smoke-test.sh http://127.0.0.1:8787');
    expect(smoke).not.toContain('secrets.');
  });
});
