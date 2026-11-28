const SECURE_SSL_MODES = new Set(['require', 'verify-ca', 'verify-full']);
const DEV_PASSWORDS = new Set(['password', 'postgres', 'changeme', 'change-me']);

// Production must reach a managed Postgres over TLS with real credentials (ADR 20260406-005).
// Other environments are not checked, so the local docker db keeps working.
export const assertProductionDatabaseUrl = (databaseUrl: string, nodeEnv: string): void => {
  if (nodeEnv !== 'production') return;

  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL');
  }

  const password = decodeURIComponent(url.password).toLowerCase();
  if (password === '') {
    throw new Error('DATABASE_URL has no password; set real credentials in production');
  }
  if (DEV_PASSWORDS.has(password)) {
    throw new Error('DATABASE_URL uses a default password; set real credentials in production');
  }

  const sslMode = url.searchParams.get('sslmode') ?? '';
  if (!SECURE_SSL_MODES.has(sslMode)) {
    throw new Error('DATABASE_URL must set sslmode=require (or verify-full) in production');
  }
};
