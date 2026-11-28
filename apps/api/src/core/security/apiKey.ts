const MIN_PRODUCTION_KEY_LENGTH = 24;
const PLACEHOLDER_MARKERS = [
  'change-me',
  'changeme',
  'replace-me',
  'example',
  'secret',
  'password',
];

// Production must run with a real, random API_KEY (ADR 20260406-011). Other environments are not checked.
// The error never prints the key.
export const assertProductionApiKey = (apiKey: string, nodeEnv: string): void => {
  if (nodeEnv !== 'production') return;

  const normalized = apiKey.trim().toLowerCase();
  if (PLACEHOLDER_MARKERS.some((marker) => normalized.includes(marker))) {
    throw new Error('API_KEY is still a placeholder; set a real secret in production');
  }
  if (normalized.length < MIN_PRODUCTION_KEY_LENGTH) {
    throw new Error(
      `API_KEY is too short for production; use at least ${MIN_PRODUCTION_KEY_LENGTH} random characters`
    );
  }
};
