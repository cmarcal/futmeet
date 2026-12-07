import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { NAMES } from '../nodeEnv.js';

const apiRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (relative: string): string => readFileSync(resolve(apiRoot, relative), 'utf8');

// Bindings are not variables: they cannot be set in .dev.vars or documented as env values.
const RATE_LIMIT_BINDINGS = ['RL_GLOBAL', 'RL_CREATE', 'RL_SESSION', 'RL_READY'];
const BINDINGS = new Set(['DB', 'ASSETS', ...RATE_LIMIT_BINDINGS]);
// Read only by the Node edge (src/nodeEnv.ts) for the Node entry; not part of the `Env` type.
const NODE_ONLY = new Set(['PORT']);
// Legacy name for ENVIRONMENT that some tools still set; src/nodeEnv.ts maps it.
const LEGACY = new Set(['NODE_ENV']);
const SECRETS = new Set([
  'SESSION_SECRET',
  'API_KEY',
  'SENTRY_DSN',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI',
]);

const assignedVars = (file: string): string[] =>
  read(file)
    .split(/\r?\n/)
    .map((line) => /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1])
    .filter((name): name is string => name !== undefined);

/** Keys of the `Env` interface in src/core/config/index.ts. */
const envTypeKeys = (): string[] => {
  const body = /export interface Env \{([\s\S]*?)\n\}/.exec(read('src/core/config/index.ts'))?.[1];
  if (body === undefined) throw new Error('Env interface not found');
  return [...body.matchAll(/^ {2}([A-Z][A-Z0-9_]*)\??:/gm)].map((match) => match[1] as string);
};

/** Variable names per `[vars]` / `[env.<name>.vars]` section of wrangler.toml. */
const wranglerVars = (): Record<string, string[]> => {
  const sections: Record<string, string[]> = {};
  let current: string[] | undefined;
  for (const line of read('wrangler.toml').split(/\r?\n/)) {
    const header = /^\[(.+)\]\s*$/.exec(line.trim());
    if (header) {
      const name = header[1] as string;
      current = name === 'vars' || /^env\.[\w-]+\.vars$/.test(name) ? [] : undefined;
      if (current) sections[name] = current;
      continue;
    }
    const key = /^([A-Z][A-Z0-9_]*)\s*=/.exec(line)?.[1];
    if (key && current) current.push(key);
  }
  return sections;
};

const documentedVars = (): string[] =>
  [...read('README.md').matchAll(/^\| `([A-Z][A-Z0-9_]*)` \|/gm)].map(
    (match) => match[1] as string
  );

const envVars = (): string[] => envTypeKeys().filter((name) => !BINDINGS.has(name));

describe('environment variable docs', () => {
  it('.dev.vars.example documents every Env variable and the Node-only ones, nothing else', () => {
    expect(assignedVars('.dev.vars.example').sort()).toEqual([...envVars(), ...NODE_ONLY].sort());
  });

  it('documents each variable once in the README table, plus the legacy NODE_ENV', () => {
    const names = documentedVars();
    expect(new Set(names).size).toBe(names.length);
    expect(names.sort()).toEqual([...assignedVars('.dev.vars.example'), ...LEGACY].sort());
  });

  it('has no .env.example: .dev.vars.example is the only local template', () => {
    expect(existsSync(resolve(apiRoot, '.env.example'))).toBe(false);
  });

  it('declares each binding in the Env type', () => {
    for (const binding of BINDINGS) expect(envTypeKeys()).toContain(binding);
  });

  it('keeps the placeholder API_KEY out of the README', () => {
    expect(read('README.md')).not.toContain('change-me-in-production');
  });
});

describe('wrangler.toml vars', () => {
  it('defines the base vars and the preview and production environments', () => {
    expect(Object.keys(wranglerVars()).sort()).toEqual([
      'env.preview.vars',
      'env.production.vars',
      'vars',
    ]);
  });

  it('only sets names that exist in the Env type, and never a secret or binding', () => {
    const known = new Set(envVars());
    for (const names of Object.values(wranglerVars())) {
      for (const name of names) {
        expect(known).toContain(name);
        expect(SECRETS).not.toContain(name);
      }
    }
  });

  it('lists the same vars in every environment, since Wrangler does not inherit them', () => {
    const sections = wranglerVars();
    const base = [...(sections['vars'] ?? [])].sort();
    expect(base.length).toBeGreaterThan(0);
    expect([...(sections['env.preview.vars'] ?? [])].sort()).toEqual(base);
    expect([...(sections['env.production.vars'] ?? [])].sort()).toEqual(base);
  });

  it('sets ENVIRONMENT per environment', () => {
    const toml = read('wrangler.toml');
    expect(toml).toMatch(/\[env\.preview\.vars\][^[]*ENVIRONMENT = "preview"/);
    expect(toml).toMatch(/\[env\.production\.vars\][^[]*ENVIRONMENT = "production"/);
  });
});

describe('wrangler.toml d1 databases', () => {
  const PLACEHOLDER = '00000000-0000-0000-0000-000000000000';

  const databases = (): Record<string, { name?: string; id?: string }> => {
    const result: Record<string, { name?: string; id?: string }> = {};
    let current: { name?: string; id?: string } | undefined;
    for (const raw of read('wrangler.toml').split(/\r?\n/)) {
      const line = raw.trim();
      const header = /^\[\[((?:env\.[\w-]+\.)?d1_databases)\]\]$/.exec(line);
      if (header) {
        current = {};
        result[header[1] as string] = current;
        continue;
      }
      if (line.startsWith('[')) {
        current = undefined;
        continue;
      }
      const pair = /^(database_name|database_id)\s*=\s*"([^"]+)"/.exec(line);
      if (pair && current) {
        if (pair[1] === 'database_name') current.name = pair[2] as string;
        else current.id = pair[2] as string;
      }
    }
    return result;
  };

  it('declares one database per environment under its own name', () => {
    const dbs = databases();
    expect(dbs['d1_databases']?.name).toBe('futmeet');
    expect(dbs['env.preview.d1_databases']?.name).toBe('futmeet-preview');
    expect(dbs['env.production.d1_databases']?.name).toBe('futmeet-production');
  });

  it('uses real, distinct UUIDs for preview and production, never the placeholder', () => {
    const dbs = databases();
    const preview = dbs['env.preview.d1_databases']?.id;
    const production = dbs['env.production.d1_databases']?.id;
    for (const id of [preview, production]) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(id).not.toBe(PLACEHOLDER);
    }
    expect(preview).not.toBe(production);
  });

  it('keeps the placeholder only in the local top-level binding', () => {
    expect(databases()['d1_databases']?.id).toBe(PLACEHOLDER);
  });
});

describe('wrangler.toml custom domains', () => {
  const sectionBody = (header: string): string => {
    const lines = read('wrangler.toml').split(/\r?\n/);
    const start = lines.findIndex((line) => line.trim() === header);
    if (start === -1) return '';
    const rest = lines.slice(start + 1);
    const end = rest.findIndex((line) => line.trim().startsWith('['));
    return (end === -1 ? rest : rest.slice(0, end)).join('\n');
  };

  it('routes each environment to its own host as a custom domain', () => {
    expect(sectionBody('[[env.production.routes]]')).toMatch(/pattern = "futmeet\.com"/);
    expect(sectionBody('[[env.production.routes]]')).toMatch(/custom_domain = true/);
    expect(sectionBody('[[env.preview.routes]]')).toMatch(/pattern = "preview\.futmeet\.com"/);
    expect(sectionBody('[[env.preview.routes]]')).toMatch(/custom_domain = true/);
  });

  it('allows only the https origin of that environment host', () => {
    expect(sectionBody('[env.production.vars]')).toContain(
      'ALLOWED_ORIGINS = "https://futmeet.com"'
    );
    expect(sectionBody('[env.preview.vars]')).toContain(
      'ALLOWED_ORIGINS = "https://preview.futmeet.com"'
    );
  });

  it('keeps routes out of the default section, which is for local development', () => {
    expect(read('wrangler.toml')).not.toMatch(/^\[\[routes\]\]/m);
  });
});

describe('wrangler.toml ratelimits', () => {
  interface Binding {
    name: string;
    namespace: string;
    limit: string;
    period: string;
  }

  /** Bindings per section: `[[ratelimits]]` and `[[env.<name>.ratelimits]]`. */
  const bindings = (): Record<string, Binding[]> => {
    const sections: Record<string, Record<string, string>[]> = {};
    let current: Record<string, string> | undefined;
    for (const raw of read('wrangler.toml').split(/\r?\n/)) {
      const line = raw.trim();
      const header = /^\[\[((?:env\.[\w-]+\.)?ratelimits)\]\]$/.exec(line);
      if (header) {
        current = {};
        (sections[header[1] as string] ??= []).push(current);
        continue;
      }
      if (line.startsWith('[')) {
        // The simple table belongs to the binding declared just before it.
        if (!/^\[(?:env\.[\w-]+\.)?ratelimits\.simple\]$/.test(line)) current = undefined;
        continue;
      }
      const pair = /^(\w+)\s*=\s*"?([^"\s]+)"?/.exec(line);
      if (pair && current) current[pair[1] as string] = pair[2] as string;
    }
    return Object.fromEntries(
      Object.entries(sections).map(([name, list]) => [
        name,
        list.map((b) => ({
          name: b['name'] as string,
          namespace: b['namespace_id'] as string,
          limit: b['limit'] as string,
          period: b['period'] as string,
        })),
      ])
    );
  };

  it('declares the four bindings in the default, preview and production environments', () => {
    const sections = bindings();
    expect(Object.keys(sections).sort()).toEqual([
      'env.preview.ratelimits',
      'env.production.ratelimits',
      'ratelimits',
    ]);
    for (const list of Object.values(sections)) {
      expect(list.map((b) => b.name)).toEqual(RATE_LIMIT_BINDINGS);
    }
  });

  it('uses 60 s windows and the same limits in every environment', () => {
    const sections = bindings();
    const limits = (key: string) => (sections[key] ?? []).map((b) => [b.name, b.limit, b.period]);
    expect(limits('ratelimits')).toEqual([
      ['RL_GLOBAL', '120', '60'],
      ['RL_CREATE', '10', '60'],
      ['RL_SESSION', '10', '60'],
      ['RL_READY', '30', '60'],
    ]);
    expect(limits('env.preview.ratelimits')).toEqual(limits('ratelimits'));
    expect(limits('env.production.ratelimits')).toEqual(limits('ratelimits'));
  });

  it('gives every binding a positive integer namespace_id, unique in the account', () => {
    const ids = Object.values(bindings()).flatMap((list) => list.map((b) => b.namespace));
    expect(ids).toHaveLength(12);
    for (const id of ids) expect(id).toMatch(/^[1-9]\d*$/);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('Node env adapter', () => {
  it('copies every Env variable (ENVIRONMENT is mapped from NODE_ENV separately) and PORT', () => {
    const expected = envVars().filter((name) => name !== 'ENVIRONMENT');
    expect([...NAMES].sort()).toEqual([...expected, ...NODE_ONLY].sort());
  });
});

describe('Env type', () => {
  it('lists the secrets as required keys', () => {
    for (const name of SECRETS) expect(envTypeKeys()).toContain(name);
  });
});

describe('process.env', () => {
  const sources = (dir: string): string[] =>
    readdirSync(resolve(apiRoot, dir), { withFileTypes: true }).flatMap((entry) => {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sources(path);
      return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [path] : [];
    });

  it('is read only by the Node edge adapter (src/nodeEnv.ts)', () => {
    const offenders = sources('src').filter((file) => /process\.env\b/.test(read(file)));
    expect(offenders).toEqual(['src/nodeEnv.ts']);
  });
});
