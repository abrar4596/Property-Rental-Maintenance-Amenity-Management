import type { ApiErrorResponse } from '@property-ops/shared';

// Same-origin by default so the Vite dev proxy (see vite.config.ts) handles `/api` and no
// cross-origin/CORS round-trip is required. Otherwise VITE_API_URL is the full API base URL.
const API_BASE = import.meta.env.VITE_API_URL?.trim() || '/api/v1';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Thrown only when `fetch` itself rejects (offline, DNS failure, blocked CORS preflight, API down).
// Keeping this separate from ApiClientError means a real HTTP 4xx/5xx response can never be
// mistaken for a connection outage.
export class ApiNetworkError extends Error {
  constructor() {
    super('Network request failed');
    this.name = 'ApiNetworkError';
  }
}

function getCsrfToken(): string | undefined {
  const match = document.cookie.match(/(?:^|;\s*)csrf_token=([^;]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

async function rawRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = new Headers(init.headers);

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrf = getCsrfToken();
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      method,
      headers,
      credentials: 'include',
    });
  } catch {
    // `fetch` rejects only for transport-level failures (offline, DNS, blocked CORS, server down),
    // so this is the one place a connection error is produced.
    throw new ApiNetworkError();
  }

  if (!res.ok) {
    let payload: ApiErrorResponse | null = null;
    try {
      payload = (await res.json()) as ApiErrorResponse;
    } catch {
      // Ignore JSON parse failure on non-JSON error; the HTTP status is still authoritative.
    }
    throw new ApiClientError(
      res.status,
      payload?.error?.code ?? 'HTTP_ERROR',
      payload?.error?.message ?? `Request failed (${res.status})`,
      payload?.error?.details,
    );
  }

  try {
    return (await res.json()) as T;
  } catch {
    // A malformed success body must not surface as a raw parse error.
    throw new ApiClientError(res.status, 'INVALID_RESPONSE', `Unexpected response (${res.status})`);
  }
}

let refreshPromise: Promise<void> | null = null;

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await rawRequest<T>(path, init);
  } catch (err) {
    if (
      err instanceof ApiClientError &&
      err.status === 401 &&
      !path.startsWith('/auth/login') &&
      !path.startsWith('/auth/register') &&
      !path.startsWith('/auth/refresh') &&
      !path.startsWith('/auth/google')
    ) {
      if (!refreshPromise) {
        refreshPromise = rawRequest('/auth/refresh', { method: 'POST' })
          .then(() => undefined)
          .finally(() => {
            refreshPromise = null;
          });
      }
      await refreshPromise;
      return rawRequest<T>(path, init);
    }
    throw err;
  }
}
