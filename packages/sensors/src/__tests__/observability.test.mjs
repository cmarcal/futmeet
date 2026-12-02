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

// Each case spawns bash and curl. A refused localhost connection takes about 2s on Windows,
// which pushes retrying cases past vitest's 5s default.
const SMOKE_TIMEOUT_MS = 30_000;

describe('scripts/smoke-test.sh', { timeout: SMOKE_TIMEOUT_MS }, () => {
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

  it('prints who answered when a check fails, to tell an edge block from an app error', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(403, {
          'content-type': 'text/html',
          server: 'cloudflare',
          'cf-mitigated': 'challenge',
          'cf-ray': 'abc123-GIG',
        });
        return res.end('<html><body>Just a moment...</body></html>');
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('FAIL GET /health (expected 200, got 403)');
    expect(result.output).toContain('server: cloudflare');
    expect(result.output).toContain('cf-mitigated: challenge');
    expect(result.output).toContain('cf-ray: abc123-GIG');
    expect(result.output).toContain('content-type: text/html');
    expect(result.output).toContain('body: <html><body>Just a moment...</body></html>');
  });

  it('prints the request id and JSON body for an app error, and stays quiet about absent headers', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/ready') {
        res.writeHead(503, { 'content-type': 'application/json', 'x-request-id': 'req-42' });
        return res.end('{"status":"unavailable"}');
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.output).toContain('x-request-id: req-42');
    expect(result.output).toContain('body: {"status":"unavailable"}');
    expect(result.output).not.toContain('cf-mitigated');
  });

  it('keeps the body excerpt to one short line', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(403, { 'content-type': 'text/html' });
        return res.end(`line one\nline two\n${'x'.repeat(1000)}`);
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    const bodyLine = result.output.split('\n').find((line) => line.includes('body: line one'));
    expect(bodyLine).toContain('body: line one line two');
    expect(bodyLine.length).toBeLessThan(400);
  });

  it('sends SMOKE_TOKEN as x-smoke-token on every request and never prints it', async () => {
    const seen = [];
    const url = await startServer((req, res) => {
      seen.push(req.headers['x-smoke-token']);
      if (req.headers['x-smoke-token'] !== 'tok-123') {
        res.writeHead(403, { 'content-type': 'text/html' });
        return res.end('blocked');
      }
      return healthyApi(req, res);
    });
    const result = await runSmoke([url], { SMOKE_TOKEN: 'tok-123' });
    expect(result.code).toBe(0);
    expect(result.output).toContain('all checks passed');
    expect(result.output).not.toContain('tok-123');
    expect(seen.length).toBeGreaterThan(5);
    expect(seen.every((value) => value === 'tok-123')).toBe(true);
  });

  const edgeRule = (req, res) => {
    if (req.headers['x-smoke-token'] !== 'tok-123') {
      res.writeHead(403, { 'content-type': 'text/html' });
      return res.end('blocked');
    }
    return healthyApi(req, res);
  };

  it('is blocked by an edge rule when no token is configured', async () => {
    const url = await startServer(edgeRule);
    const result = await runSmoke([url], { SMOKE_TOKEN: '' });
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('FAIL GET /health (expected 200, got 403)');
  });

  it('does not print a wrong token when the edge rule still blocks', async () => {
    const url = await startServer(edgeRule);
    const result = await runSmoke([url], { SMOKE_TOKEN: 'wrong-value-999' });
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('got 403');
    expect(result.output).not.toContain('wrong-value-999');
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

  it('prints no diagnostics from an earlier response when the connection is dropped', async () => {
    const url = await startServer((req, res) => {
      if (req.url === '/health') {
        res.writeHead(200, { 'content-type': 'application/json', 'x-request-id': 'earlier-id' });
        return res.end('{"status":"ok"}');
      }
      if (req.url === '/ready') return req.socket.destroy();
      return healthyApi(req, res);
    });
    const result = await runSmoke([url]);
    expect(result.code).not.toBe(0);
    expect(result.output).toContain('FAIL GET /ready (expected 200, got 000)');
    expect(result.output).not.toContain('earlier-id');
    expect(result.output).not.toContain('{"status":"ok"}');
  });

  it('fails when the API is unreachable', async () => {
    const result = await runSmoke(['http://127.0.0.1:1']);
    expect(result.code).not.toBe(0);
  });
});

describe('old deploy paths are gone', () => {
  it('has no cd.yml or deploy-web.yml; deploy.yml is the only deploy workflow', () => {
    for (const file of ['.github/workflows/cd.yml', '.github/workflows/deploy-web.yml']) {
      expect(() => read(file)).toThrow();
    }
  });

  it('keeps the smoke test in deploy.yml, exposing only SMOKE_TOKEN to the script', () => {
    const deploy = read('.github/workflows/deploy.yml');
    const smoke = deploy.slice(deploy.indexOf('- name: Smoke test'));
    expect(smoke).toContain('bash scripts/smoke-test.sh');
    expect(smoke.match(/secrets\.[A-Z_]+/g)).toEqual(['secrets.SMOKE_TOKEN']);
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

  it('uses only the SMOKE_TOKEN secret, sends it as x-smoke-token, and has read-only permissions', () => {
    expect(uptime.match(/secrets\.[A-Z_]+/g)).toEqual(['secrets.SMOKE_TOKEN']);
    expect(uptime.match(/-H "x-smoke-token: \$SMOKE_TOKEN"/g)).toHaveLength(2);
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

  it('documents the variables and how to read logs', () => {
    for (const term of [
      'SMOKE_BASE_URL',
      'UPTIME_URL',
      'x-request-id',
      'requestId',
      'wrangler tail',
    ]) {
      expect(runbook).toContain(term);
    }
  });

  it('holds no credential values', () => {
    expect(runbook).not.toMatch(/(api[_-]?key|token|password)\s*[:=]\s*['"]?[A-Za-z0-9]{16,}/i);
  });
});
