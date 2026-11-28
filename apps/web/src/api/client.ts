const BASE_PATH = '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const reviver = (key: string, value: unknown): unknown => {
  if (key === 'timestamp' && typeof value === 'string') return new Date(value);
  if (key === 'notes' && value === null) return undefined;
  return value;
};

const readError = async (response: Response): Promise<ApiError> => {
  const fallback = new ApiError(
    response.status,
    'UNKNOWN_ERROR',
    `Request failed with status ${response.status}`
  );
  const text = await response.text().catch(() => '');
  try {
    const body = JSON.parse(text) as { code?: unknown; message?: unknown };
    if (typeof body.code === 'string' && typeof body.message === 'string') {
      return new ApiError(response.status, body.code, body.message);
    }
  } catch {
    return fallback;
  }
  return fallback;
};

export const request = async <T>(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> => {
  const hasBody = init.body !== undefined;
  let response: Response;
  try {
    response = await fetch(`${BASE_PATH}${path}`, {
      method: init.method ?? 'GET',
      headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
      body: hasBody ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed');
  }

  if (!response.ok) throw await readError(response);
  if (response.status === 204) return undefined as T;

  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text, reviver) as T;
};
