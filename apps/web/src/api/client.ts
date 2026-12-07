const BASE_PATH = `${(import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '')}/api/v1`;

/** Absolute-or-relative URL of an API path, for links the browser follows itself. */
export const apiUrl = (path: string): string => `${BASE_PATH}${path}`;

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
  if ((key === 'timestamp' || key === 'createdAt') && typeof value === 'string')
    return new Date(value);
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

const send = async (path: string, init: RequestInit): Promise<Response> => {
  try {
    return await fetch(apiUrl(path), { ...init, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Network request failed');
  }
};

let sessionPromise: Promise<void> | null = null;

const createSession = async (): Promise<void> => {
  const response = await send('/session', { method: 'POST' });
  if (!response.ok) throw await readError(response);
};

// One session per page load, shared by concurrent calls. A failure is not cached.
const ensureSession = (): Promise<void> => {
  if (sessionPromise) return sessionPromise;
  const pending = createSession().catch((error: unknown) => {
    if (sessionPromise === pending) sessionPromise = null;
    throw error;
  });
  sessionPromise = pending;
  return pending;
};

// Concurrent 401s share one refresh: only the call holding the current promise resets it.
const refreshSession = (stale: Promise<void>): Promise<void> => {
  if (sessionPromise === stale) sessionPromise = null;
  return ensureSession();
};

/**
 * `anonymous` skips the session: only for public reads such as /flags, so merely opening a page
 * does not spend one of the few session creations an address gets each minute.
 */
export const request = async <T>(
  path: string,
  init: { method?: string; body?: unknown; anonymous?: boolean } = {}
): Promise<T> => {
  const hasBody = init.body !== undefined;
  const requestInit: RequestInit = {
    method: init.method ?? 'GET',
    headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
    body: hasBody ? JSON.stringify(init.body) : undefined,
  };

  let response: Response;
  if (init.anonymous) {
    response = await send(path, requestInit);
  } else {
    const session = ensureSession();
    await session;
    response = await send(path, requestInit);
    if (response.status === 401) {
      await refreshSession(session);
      response = await send(path, requestInit);
    }
  }

  if (!response.ok) throw await readError(response);
  if (response.status === 204) return undefined as T;

  const text = await response.text();
  if (!text) return undefined as T;
  return JSON.parse(text, reviver) as T;
};
