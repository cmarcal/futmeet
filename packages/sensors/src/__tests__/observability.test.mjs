import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const path = (file) => fileURLToPath(new URL(`../../../../${file}`, import.meta.url));
const read = (file) => readFileSync(path(file), 'utf8').replace(/\r\n/g, '\n');

const ROOM_ID = 'abcdefghij0123456789A';

const runSmoke = (args, env = {}) =>
  new Promise((resolve) => {
    const child = spawn('bash', [path('scripts/smoke-test.sh'), ...args], {
      env: {
        ...process.env,
        SMOKE_BASE_URL: '',
        SMOKE_ATTEMPTS: '2',
        SMOKE_DELAY_SECONDS: '0',
        ...env,
      },
    });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('close', (code) => resolve({ code, output }));
  });

let server;
const startServer = async (handler) => {
  server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${server.address().port}`;
};
afterEach(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  server = undefined;
});

const healthyApi = (req, res) => {
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(body);
  };
  if (req.url === '/health') return send(200, '{"status":"ok"}');
  if (req.url === '/ready') return send(200, '{"status":"ready"}');
  if (req.url === '/api/v1/session' && req.method === 'POST') {
    res.writeHead(204, { 'set-cookie': 'fm_session=x; Path=/' });
    return res.end();
  }
  if (req.url === '/api/v1/rooms' && req.method === 'POST') {
    return send(201, `{"roomId":"${ROOM_ID}"}`);
  }
  if (req.url === `/api/v1/rooms/${ROOM_ID}`) return send(200, `{"id":"${ROOM_ID}","players":[]}`);
  return send(404, '{}');
};

describe('scripts/smoke-test.sh', () => {
  it('skips cleanly when no base URL is configured', async () => {
    const result = await runSmoke([]);
    expect(result.code).toBe(0);
    expect(result.output).toContain('skipping');
  });

  it('rejects a base URL without a scheme', async () => {
    const result = await runSmoke(['example.com']);
    expect(result.code).toBe(2);
  });

  it('passes against a healthy API', async () => {
    const url = await startServer(healthyApi);
    const result = await runSmoke([url]);
    expect(result.output).toContain('all checks passed');
    expect(result.code).toBe(0);
  });

  it('reads the base URL from SMOKE_BASE_URL', async () => {
    const url = await startServer(healthyApi);
    const result = await runSmoke([], { SMOKE_BASE_URL: `${url}/` });
    expect(result.code).toBe(0);
  });

  it('fails when /ready stays unavailable', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/ready') {
        res.writeHead(503);
        return res.end();
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('FAIL GET /ready');
  });

  it('fails when the created room cannot be read back', async () => {
    const url = await startServer((req, res) => {
      if (req.url === `/api/v1/rooms/${ROOM_ID}`) {
        res.writeHead(500);
        return res.end();
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('FAIL GET /api/v1/rooms/:roomId');
  });

  it('fails when room creation returns no valid id', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/api/v1/rooms') {
        res.writeHead(201);
        return res.end('{"roomId":"short"}');
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('no valid roomId');
  });

  it('fails when an unknown /api/v1 path answers HTML', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/api/v1/smoke-unknown-path') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end('<html><div id="root"></div></html>');
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('FAIL GET unknown /api/v1 path');
  });

  it('fails when an unknown /api/v1 path answers 404 with a non-JSON body', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/api/v1/smoke-unknown-path') {
        res.writeHead(404, { 'content-type': 'text/html' });
        return res.end('<html></html>');
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('header content-type does not match');
  });

  it('fails when an unknown /api/v1 path answers 404 HTML labelled as JSON', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/api/v1/smoke-unknown-path') {
        res.writeHead(404, { 'content-type': 'application/json' });
        return res.end('<html></html>');
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('answered HTML');
  });

  it('does not check the SPA unless SMOKE_CHECK_SPA is 1', async () => {
    const url = await startServer(healthyApi);
    const result = await runSmoke([url]);
    expect(result.output).not.toContain('(SPA)');
  });

  describe('with SMOKE_CHECK_SPA=1', () => {
    const shell = '<!doctype html><html><body><div id="root"></div></body></html>';
    const withSpa = (inner) => (req, res) => {
      if (req.method === 'GET' && (req.url === '/' || req.url.startsWith('/rooms/smoke-spa'))) {
        return inner(req, res);
      }
      return healthyApi(req, res);
    };
    const html = (req, res) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(shell);
    };
    const spaEnv = { SMOKE_CHECK_SPA: '1' };

    it('passes when / and a client route answer the app shell', async () => {
      const url = await startServer(withSpa(html));
      const result = await runSmoke([url], spaEnv);
      expect(result.output).toContain('GET /rooms/smoke-spa-check (SPA)');
      expect(result.code).toBe(0);
    });

    it('fails when a client route is not found', async () => {
      const url = await startServer((req, res) => {
        if (req.url.startsWith('/rooms/')) {
          res.writeHead(404, { 'content-type': 'application/json' });
          return res.end('{}');
        }
        return withSpa(html)(req, res);
      });
      const result = await runSmoke([url], spaEnv);
      expect(result.code).not.toBe(0);
      expect(result.output).toContain('FAIL GET /rooms/smoke-spa-check (SPA)');
    });

    it('fails when the page is not HTML', async () => {
      const url = await startServer(
        withSpa((req, res) => {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end('{}');
        })
      );
      const result = await runSmoke([url], spaEnv);
      expect(result.code).not.toBe(0);
      expect(result.output).toContain('header content-type does not match');
    });

    it('fails when the HTML is not the app shell', async () => {
      const url = await startServer(
        withSpa((req, res) => {
          res.writeHead(200, { 'content-type': 'text/html' });
          res.end('<html>hello</html>');
        })
      );
      const result = await runSmoke([url], spaEnv);
      expect(result.code).not.toBe(0);
      expect(result.output).toContain('did not return the app shell');
    });
  });

  it('fails when the API is unreachable', async () => {
    const result = await runSmoke(['http://127.0.0.1:1']);
    expect(result.code).not.toBe(0);
  });
});

describe('cd.yml smoke job', () => {
  const cd = read('.github/workflows/cd.yml');
  const smoke = cd.slice(cd.indexOf('\n  smoke:'));

  it('runs after a real deploy and only when SMOKE_BASE_URL is set', () => {
    expect(smoke).toContain('needs: deploy');
    expect(smoke).toContain("needs.deploy.outputs.configured == 'true'");
    expect(smoke).toContain("vars.SMOKE_BASE_URL != ''");
  });

  it('runs the smoke script without any secret', () => {
    expect(smoke).toContain('bash scripts/smoke-test.sh');
    expect(smoke).not.toContain('secrets.');
    expect(smoke).not.toContain('environment:');
  });

  it('exposes the deploy gate as a job output', () => {
    expect(cd).toContain('configured: ${{ steps.gate.outputs.configured }}');
  });
});

describe('uptime.yml', () => {
  const uptime = read('.github/workflows/uptime.yml');

  it('runs on a schedule and on demand', () => {
    expect(uptime).toMatch(/schedule:\s*\n\s*- cron: '/);
    expect(uptime).toContain('workflow_dispatch:');
  });

  it('skips when UPTIME_URL is not set and otherwise fails on a bad /ready', () => {
    expect(uptime).toContain('UPTIME_URL: ${{ vars.UPTIME_URL }}');
    expect(uptime).toContain('[ -z "$UPTIME_URL" ]');
    expect(uptime).toContain('--fail');
    expect(uptime).toContain('/ready');
  });

  it('probes the app shell and a client route only when UPTIME_CHECK_SPA is true', () => {
    expect(uptime).toContain('UPTIME_CHECK_SPA: ${{ vars.UPTIME_CHECK_SPA }}');
    expect(uptime).toContain('"$UPTIME_CHECK_SPA" != "true"');
    expect(uptime).toContain('/rooms/uptime-probe');
    expect(uptime).toContain('grep -q \'id="root"\'');
  });

  it('uses no secrets and read-only permissions', () => {
    expect(uptime).not.toContain('secrets.');
    expect(uptime).toMatch(/\npermissions:\n {2}contents: read\n/);
  });

  it('opens or updates an alert issue only when the probe fails', () => {
    expect(uptime).toContain('if: failure()');
    expect(uptime).toContain('issues: write');
    expect(uptime).toContain('gh issue create');
    expect(uptime).toContain('gh issue comment');
  });
});

describe('observability runbook', () => {
  const runbook = read('docs/runbooks/observability.md');

  it('documents the variables and the log shipping config', () => {
    for (const term of ['SMOKE_BASE_URL', 'UPTIME_URL', 'x-request-id', 'requestId', 'sources:']) {
      expect(runbook).toContain(term);
    }
  });

  it('holds no credential values', () => {
    expect(runbook).not.toMatch(/(api[_-]?key|token|password)\s*[:=]\s*['"]?[A-Za-z0-9]{16,}/i);
  });
});
