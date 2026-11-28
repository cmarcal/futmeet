/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Absolute API origin baked at build time; empty or unset means same-origin /api (dev proxy). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
