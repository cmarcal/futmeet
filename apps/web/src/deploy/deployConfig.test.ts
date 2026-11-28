import { describe, expect, it } from 'vitest';
import workflow from '../../../../.github/workflows/deploy-web.yml?raw';
import common from '../../../../scripts/deploy-web/common.sh?raw';
import s3 from '../../../../scripts/deploy-web/s3.sh?raw';
import gcs from '../../../../scripts/deploy-web/gcs.sh?raw';
import clientSource from '../api/client.ts?raw';

const staticFiles = import.meta.glob('../../*', { query: '?raw', eager: true });
const hasFile = (name: string): boolean => Object.keys(staticFiles).some((k) => k.endsWith(name));

describe('web static deploy workflow', () => {
  it('runs on pushes to main that touch the web inputs, and on demand', () => {
    expect(workflow).toMatch(/push:\s*\n\s*branches: \[main\]/);
    for (const path of ['apps/web/**', 'packages/shared/**', 'package-lock.json']) {
      expect(workflow).toContain(`- '${path}'`);
    }
    expect(workflow).toContain('workflow_dispatch:');
  });

  it('pins every action to a version tag', () => {
    const uses = [...workflow.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
    expect(uses.length).toBeGreaterThan(0);
    for (const action of uses) expect(action).toMatch(/^[\w-]+\/[\w-]+@v\d+$/);
  });

  it('builds only the web workspace with the API URL from a repo variable', () => {
    expect(workflow).toContain('npx turbo run build --filter=@futmeet/web');
    expect(workflow).toContain('VITE_API_URL: ${{ vars.VITE_API_URL }}');
  });

  it('deploys from the production environment and fails clearly without a provider', () => {
    expect(workflow).toContain('environment: production');
    expect(workflow).toContain('s3|gcs)');
    expect(workflow).toContain('must be s3 or gcs');
  });

  it('takes credentials only from secrets and never hardcodes them', () => {
    expect(workflow).toContain('${{ secrets.AWS_SECRET_ACCESS_KEY }}');
    expect(workflow).toContain('${{ secrets.GCS_SERVICE_ACCOUNT_KEY }}');
    expect(workflow).not.toMatch(/AKIA[0-9A-Z]{12,}/);
    expect(workflow).not.toMatch(/(KEY|SECRET|TOKEN):\s*(?!\$\{\{)\S+/);
  });

  it('passes the provider variable through env, not into the script text', () => {
    expect(workflow).toContain('WEB_DEPLOY_PROVIDER: ${{ vars.WEB_DEPLOY_PROVIDER }}');
    expect(workflow).not.toMatch(/run:[^\n]*\$\{\{/);
  });

  it('serializes deploys and grants read-only contents', () => {
    expect(workflow).toContain('cancel-in-progress: false');
    expect(workflow).toContain('contents: read');
  });
});

describe('provider adapter scripts', () => {
  it('defines immutable caching for assets and no-cache for index.html', () => {
    expect(common).toContain('ASSET_CACHE_CONTROL="public, max-age=31536000, immutable"');
    expect(common).toContain('HTML_CACHE_CONTROL="no-cache"');
  });

  it.each([
    ['s3', s3],
    ['gcs', gcs],
  ])('%s sources the shared settings and fails on missing variables', (_name, script) => {
    expect(script).toContain('common.sh');
    expect(script).toContain('require_env');
    expect(script).toContain('require_dist');
  });

  it.each([
    ['s3', s3, 'aws s3 sync "${DIST_DIR}/assets"', 'aws s3 cp "${DIST_DIR}/index.html"'],
    ['gcs', gcs, 'rsync -r "${DIST_DIR}/assets"', 'cp "${DIST_DIR}/index.html"'],
  ])(
    '%s uploads assets with the immutable header and index.html last with no-cache',
    (_n, script, assets, html) => {
      expect(script).toContain('${ASSET_CACHE_CONTROL}');
      expect(script).toContain('${HTML_CACHE_CONTROL}');
      expect(script.indexOf(assets)).toBeGreaterThan(-1);
      expect(script.indexOf(html)).toBeGreaterThan(script.indexOf(assets));
      expect(script.lastIndexOf('index.html')).toBeGreaterThan(script.indexOf(assets));
    }
  );

  it('s3 supports S3-compatible hosts through S3_ENDPOINT_URL', () => {
    expect(s3).toContain('--endpoint-url "${S3_ENDPOINT_URL}"');
  });

  it('never deletes remote files, so a rollback or an open tab keeps its assets', () => {
    expect(s3).not.toContain('--delete');
    expect(gcs).not.toMatch(/rsync -[a-z]*d/);
  });
});

describe('web hosting contract', () => {
  it('ships no container or nginx files', () => {
    expect(hasFile('Dockerfile')).toBe(false);
    expect(hasFile('nginx.conf.template')).toBe(false);
  });

  it('reads the API origin from VITE_API_URL and sends credentials', () => {
    expect(clientSource).toContain('import.meta.env.VITE_API_URL');
    expect(clientSource).toContain("credentials: 'include'");
  });

  it('keeps the API key out of the client source', () => {
    expect(clientSource).not.toMatch(/x-api-key/i);
  });
});
