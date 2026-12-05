import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Sets one feature flag in D1. There is no API route for this on purpose.
 * Usage: npm run flag:set -w @futmeet/api -- <name> <on|off> [--local|--remote] [--env <name>]
 */

export const USAGE =
  'Usage: npm run flag:set -w @futmeet/api -- <name> <on|off> [--local|--remote] [--env <name>]';

/** Same shape as the names the web app uses: lowercase, digits and hyphens, at most 50 characters. */
export const FLAG_NAME = /^[a-z][a-z0-9-]{0,49}$/;
const ENV_NAME = /^[a-z][a-z0-9-]{0,29}$/;

export interface FlagCommand {
  name: string;
  enabled: boolean;
  target: 'local' | 'remote';
  env?: string;
}

export type ParseResult = { ok: true; command: FlagCommand } | { ok: false; error: string };

/** Values are matched exactly: `ON` and `Waitlist` are rejected, nothing is lowercased for the caller. */
export const parseArgs = (argv: readonly string[]): ParseResult => {
  const positional: string[] = [];
  let target: FlagCommand['target'] | undefined;
  let env: string | undefined;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === '--local' || arg === '--remote') {
      const next = arg === '--local' ? 'local' : 'remote';
      if (target && target !== next)
        return { ok: false, error: 'Use only one of --local and --remote' };
      target = next;
    } else if (arg === '--env') {
      const value = argv[++i];
      if (value === undefined) return { ok: false, error: '--env needs a value' };
      if (!ENV_NAME.test(value)) return { ok: false, error: `Invalid environment name: ${value}` };
      env = value;
    } else if (arg.startsWith('--')) {
      return { ok: false, error: `Unknown option: ${arg}` };
    } else {
      positional.push(arg);
    }
  }

  const [name, value, ...extra] = positional;
  if (name === undefined || value === undefined || extra.length > 0) {
    return { ok: false, error: 'Expected a flag name and on or off' };
  }
  if (!FLAG_NAME.test(name)) {
    return { ok: false, error: `Invalid flag name: ${name} (use ${FLAG_NAME.source})` };
  }
  if (value !== 'on' && value !== 'off') {
    return { ok: false, error: `Invalid value: ${value} (use on or off)` };
  }

  const command: FlagCommand = { name, enabled: value === 'on', target: target ?? 'local' };
  if (env !== undefined) command.env = env;
  return { ok: true, command };
};

/** wrangler's --command takes no bind parameters, so the SQL is built from a name that passed FLAG_NAME and a 0 or 1. */
export const buildSql = (name: string, enabled: boolean): string => {
  if (!FLAG_NAME.test(name)) throw new Error(`Invalid flag name: ${name}`);
  return `INSERT INTO feature_flags (name, enabled) VALUES ('${name}', ${enabled ? 1 : 0}) ON CONFLICT(name) DO UPDATE SET enabled = excluded.enabled`;
};

export const buildWranglerArgs = (command: FlagCommand): string[] => [
  'd1',
  'execute',
  'DB',
  `--${command.target}`,
  ...(command.env ? ['--env', command.env] : []),
  '--command',
  buildSql(command.name, command.enabled),
];

type Runner = (args: string[]) => number;

/** Runs wrangler with the current node binary, so no shell sees the arguments. */
const runWrangler: Runner = (args) => {
  const pkg = createRequire(import.meta.url).resolve('wrangler/package.json');
  const bin = join(dirname(pkg), 'bin', 'wrangler.js');
  return spawnSync(process.execPath, [bin, ...args], { stdio: 'inherit' }).status ?? 1;
};

export const main = (
  argv: readonly string[],
  run: Runner = runWrangler,
  log: (message: string) => void = console.error
): number => {
  const parsed = parseArgs(argv);
  if (!parsed.ok) {
    log(`${parsed.error}\n${USAGE}`);
    return 1;
  }
  return run(buildWranglerArgs(parsed.command));
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
