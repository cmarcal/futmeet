/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Absolute API origin baked at build time; empty or unset means same-origin /api (dev proxy). */
  readonly VITE_API_URL?: string;
  /** Sentry DSN of the web project; empty or unset keeps error reporting off. */
  readonly VITE_SENTRY_DSN?: string;
  /** Release name (git sha) shown on Sentry issues. */
  readonly VITE_SENTRY_RELEASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
