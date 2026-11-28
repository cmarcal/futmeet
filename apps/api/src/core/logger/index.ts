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
      const entry = { level: name, time: new Date().toISOString(), ...base };
      sink[name === 'debug' ? 'log' : name](JSON.stringify(entry));
    };

  return { debug: write('debug'), info: write('info'), warn: write('warn'), error: write('error') };
};
