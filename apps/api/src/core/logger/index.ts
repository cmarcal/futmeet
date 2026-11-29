export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type LogFields = Record<string, unknown>;

export interface Logger {
  debug: (fields: LogFields | string, message?: string) => void;
  info: (fields: LogFields | string, message?: string) => void;
  warn: (fields: LogFields | string, message?: string) => void;
  error: (fields: LogFields | string, message?: string) => void;
}

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const serializeError = (err: unknown): unknown =>
  err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : err;

const REDACTED = '[redacted]';
const MAX_DEPTH = 6;
/** Header, cookie and config names whose values must never reach the logs. */
const SENSITIVE_KEY =
  /authorization|cookie|api[-_]?key|secret|token|password|passwd|database[-_]?url|connection[-_]?string/i;

/** Copies `value`, replacing the value of every sensitive key (at any depth) with a marker. */
export const redact = (value: unknown, depth = 0): unknown => {
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return REDACTED;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : redact(item, depth + 1),
    ])
  );
};

const isLogLevel = (value: string): value is LogLevel => value in LEVELS;

/** One JSON line per entry: runs unchanged on Node and on Workers (no worker threads, no transports). */
export const createLogger = (level = 'info', sink: Console = console): Logger => {
  const threshold = LEVELS[isLogLevel(level) ? level : 'info'];

  const write =
    (name: LogLevel) =>
    (fields: LogFields | string, message?: string): void => {
      if (LEVELS[name] < threshold) return;
      const base: LogFields =
        typeof fields === 'string' ? { msg: fields } : { ...fields, msg: message };
      if ('err' in base) base['err'] = serializeError(base['err']);
      const entry = { level: name, time: new Date().toISOString(), ...(redact(base) as LogFields) };
      sink[name === 'debug' ? 'log' : name](JSON.stringify(entry));
    };

  return { debug: write('debug'), info: write('info'), warn: write('warn'), error: write('error') };
};
