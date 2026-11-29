const MIN_PRODUCTION_KEY_LENGTH = 24;
const PLACEHOLDER_MARKERS = [
  'change-me',
  'changeme',
  'replace-me',
  'example',
  'secret',
  'password',
];

// Production must run with real, random secrets (ADR 20260406-012). Other environments are not checked.
// The error never prints the value.
export const assertProductionSecret = (
  name: string,
  value: string,
  nodeEnv: string,
  minLength: number
): void => {
  if (nodeEnv !== 'production') return;

  const normalized = value.trim().toLowerCase();
  if (PLACEHOLDER_MARKERS.some((marker) => normalized.includes(marker))) {
    throw new Error(`${name} is still a placeholder; set a real secret in production`);
  }
  if (normalized.length < minLength) {
    throw new Error(
      `${name} is too short for production; use at least ${minLength} random characters`
    );
  }
};

export const assertProductionApiKey = (apiKey: string, nodeEnv: string): void =>
  assertProductionSecret('API_KEY', apiKey, nodeEnv, MIN_PRODUCTION_KEY_LENGTH);

const MIN_PRODUCTION_SESSION_SECRET_LENGTH = 32;

/** Both production secret rules in one place, so callers can run them lazily instead of at import. */
export const assertProductionSecrets = (secrets: {
  nodeEnv: string;
  sessionSecret: string;
  apiKey: string;
}): void => {
  assertProductionSecret(
    'SESSION_SECRET',
    secrets.sessionSecret,
    secrets.nodeEnv,
    MIN_PRODUCTION_SESSION_SECRET_LENGTH
  );
  assertProductionApiKey(secrets.apiKey, secrets.nodeEnv);
};
