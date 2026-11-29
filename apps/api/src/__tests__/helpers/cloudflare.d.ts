declare module 'cloudflare:workers' {
  export const env: {
    DB: import('@core/framework/d1/index.js').Db;
    TEST_MIGRATIONS: unknown[];
  } & Record<string, unknown>;
  export const exports: { default: { fetch: (request: Request) => Promise<Response> } };
}

declare module 'cloudflare:test' {
  export const applyD1Migrations: (db: unknown, migrations: unknown[]) => Promise<void>;
}
