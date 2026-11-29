import { describe, expect, it } from 'vitest';
import {
  read,
  serviceBlock as findServiceBlock,
  servicesOnProfile as findServicesOnProfile,
} from './composeFixture';

const compose = read('docker-compose.yml');
const dockerfile = read('Dockerfile');
const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
const serverSource = read('src/server.ts');

const serviceBlock = (name: string): string => findServiceBlock(compose, name);

describe('docker deploy profile smoke contract', () => {
  it('has no web service, the front is deployed as static files (ADR 20260406-011)', () => {
    expect(compose).not.toMatch(/^ {2}web:/m);
    expect(compose).not.toContain('apps/web/Dockerfile');
    expect(compose).not.toContain('API_UPSTREAM');
    expect(compose).not.toContain('8080');
  });

  it('docker:deploy brings up the deploy profile detached', () => {
    expect(pkg.scripts['docker:deploy']).toContain('docker compose --profile deploy up -d');
  });

  it('docker:deploy runs the one-shot migration first and stops if it fails', () => {
    expect(pkg.scripts['docker:migrate']).toBe(
      'docker compose --profile deploy run --rm --build migrate'
    );
    expect(pkg.scripts['docker:deploy']).toMatch(/^npm run docker:migrate && /);
  });

  it('never restarts the migrate service, so a broken migration cannot loop', () => {
    expect(serviceBlock('migrate')).toContain('restart: "no"');
    expect(serviceBlock('migrate')).not.toContain('on-failure');
  });

  it('docker:down tears down the deploy profile', () => {
    expect(pkg.scripts['docker:down']).toBe('docker compose --profile deploy down');
  });

  it('has no database service: the API opens a SQLite file on a volume shared with migrate', () => {
    expect(compose).not.toMatch(/^ {2}db:/m);
    expect(compose).not.toMatch(/postgres/i);
    expect(findServicesOnProfile(compose, 'dev')).toEqual([]);
    expect(findServicesOnProfile(compose, 'deploy')).toEqual(['migrate', 'api']);
    expect(serviceBlock('migrate')).toContain('apidata:/data');
    expect(serviceBlock('api')).toContain('apidata:/data');
    expect(compose).toMatch(/^volumes:\s*\n {2}apidata:/m);
  });

  it('forces NODE_ENV=production on migrate and api so the production secret guards run', () => {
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
    expect(dockerfile).toContain('"src/migrate.ts"');
  });

  it('publishes the API on port 3001 and reads env from .env', () => {
    expect(serviceBlock('api')).toContain('- "3001:3001"');
    expect(serviceBlock('api')).toContain('env_file: .env');
    expect(serviceBlock('migrate')).toContain('env_file: .env');
    expect(dockerfile).toContain('EXPOSE 3001');
  });

  it('serves /health returning status ok and listens on 0.0.0.0', () => {
    expect(read('src/app.ts')).toContain('registerHealthRoutes(app, deps.readiness, deps.logger)');
    expect(read('src/core/health/index.ts')).toContain(
      "app.get('/health', (c) => c.json({ status: 'ok' }))"
    );
    expect(serverSource).toContain("hostname: '0.0.0.0'");
  });

  it('runs a HEALTHCHECK against /ready in the runtime stage only', () => {
    const runtime = dockerfile.replace(/\r\n/g, '\n').split('AS runtime')[1] ?? '';
    expect(runtime).toMatch(/HEALTHCHECK [^\n]*\\\n\s*CMD node -e .*\/ready/);
    expect(dockerfile.match(/HEALTHCHECK/g)).toHaveLength(1);
  });

  it('.env.example points SQLITE_PATH at the mounted volume and holds no database URL', () => {
    const env = read('.env.example');
    expect(env).toContain('SQLITE_PATH=/data/futmeet.sqlite');
    expect(env).not.toContain('DATABASE_URL');
    expect(dockerfile).toContain('ENV SQLITE_PATH=/data/futmeet.sqlite');
  });

  it('copies the SQL migrations into the runtime image and gives the app user the data folder', () => {
    const runtime = dockerfile.replace(/\r\n/g, '\n').split('AS runtime')[1] ?? '';
    expect(runtime).toContain('COPY --from=build /app/apps/api/migrations ./apps/api/migrations');
    expect(runtime).toContain('mkdir /data && chown appuser:appgroup /data');
  });
});

describe('runtime image ships production dependencies only', () => {
  const stage = (name: string): string => {
    const match = dockerfile
      .replace(/\r\n/g, '\n')
      .match(new RegExp(`FROM [^\\n]* AS ${name}\\n([\\s\\S]*?)(?=\\n# ---- Stage|$)`));
    return match?.[1] ?? '';
  };

  it('has a prod-deps stage that runs npm ci --omit=dev', () => {
    expect(dockerfile).toMatch(/FROM .* AS prod-deps/);
    expect(stage('prod-deps')).toContain('RUN npm ci --omit=dev');
  });

  it('copies every workspace manifest into prod-deps so the @futmeet/shared symlink resolves', () => {
    const block = stage('prod-deps');
    expect(block).toContain('COPY packages/shared/package.json ./packages/shared/');
    expect(block).toContain('COPY apps/api/package.json ./apps/api/');
  });

  it('creates apps/api/node_modules after install, since hoisting can leave it absent', () => {
    expect(stage('deps')).toContain('npm ci --ignore-scripts && mkdir -p apps/api/node_modules');
    expect(stage('prod-deps')).toContain('&& mkdir -p apps/api/node_modules');
  });

  it('copies runtime node_modules from prod-deps, not from the full deps stage', () => {
    const block = stage('runtime');
    expect(block).toContain('COPY --from=prod-deps /app/node_modules ./node_modules');
    expect(block).not.toContain('--from=deps');
  });

  it('still provides the shared package target the symlink points at', () => {
    const block = stage('runtime');
    expect(block).toContain('/app/packages/shared/package.json');
    expect(block).toContain('/app/packages/shared/dist');
  });

  it('keeps full dev dependencies for build and migrate stages', () => {
    expect(stage('build')).toContain('--from=deps');
    expect(stage('migrate')).toContain('--from=deps');
  });
});
