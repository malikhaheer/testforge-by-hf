const NETWORK_ERROR_RE = /failed to fetch|load failed|networkerror|network request failed|fetch failed/i;

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

/**
 * Resolves relative `/api/...` paths cleanly for both web (same-origin)
 * and standalone Capacitor Android APK builds (using VITE_API_BASE_URL).
 */
export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  if (!RAW_API_BASE) return path;
  return `${RAW_API_BASE}${path.startsWith('/') ? path : `/${path}`}`;
}

function isNetworkFailure(err: unknown): boolean {
  if (err instanceof TypeError) return true;
  if (err instanceof Error && NETWORK_ERROR_RE.test(err.message)) return true;
  return false;
}

async function waitMs(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

async function waitForServerReady(maxWaitMs = 4500): Promise<boolean> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(resolveApiUrl('/api/health'), { cache: 'no-store' });
      if (res.ok) return true;
    } catch {
      // still restarting or offline
    }
    await waitMs(700);
  }
  return false;
}

function humanizeStatusError(status: number, serverError?: string): string {
  if (serverError && serverError.trim().length > 0) {
    return serverError.trim();
  }
  if (status === 413) {
    return 'The uploaded file is too large for a single request. Try a smaller PDF (under 25 MB) or split it into chapters.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'The server took too long or restarted while processing your request. Please try again in a moment.';
  }
  if (status === 429) {
    return 'Too many requests right now. Please wait a few seconds and try again.';
  }
  return 'Could not complete the request. Please try again.';
}

export interface FetchJsonOptions {
  retries?: number;
  retryDelayMs?: number;
  fallbackError?: string;
}

/**
 * Resilient JSON fetch helper that recovers from transient server restarts
 * and mobile connection hiccups instead of surfacing raw "Failed to fetch".
 */
export async function fetchJsonWithRetry<T = Record<string, unknown>>(
  url: string,
  init: RequestInit,
  options: FetchJsonOptions = {}
): Promise<T> {
  const retries = options.retries ?? 1;
  const retryDelayMs = options.retryDelayMs ?? 900;
  const fallbackError = options.fallbackError ?? 'Request failed. Please try again.';

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(resolveApiUrl(url), {
        ...init,
        cache: 'no-store',
      });

      const contentType = response.headers.get('content-type') || '';
      let data: Record<string, unknown> | null = null;
      if (contentType.includes('application/json')) {
        data = await response.json().catch(() => null);
      }

      if (!response.ok) {
        if ((response.status === 502 || response.status === 503 || response.status === 504) && attempt < retries) {
          await waitForServerReady();
          await waitMs(retryDelayMs);
          continue;
        }
        const msg = humanizeStatusError(
          response.status,
          typeof data?.error === 'string' ? data.error : undefined
        );
        throw new Error(msg || fallbackError);
      }

      if (!data) {
        throw new Error('The server returned an unexpected response. Please refresh the page and try again.');
      }

      return data as T;
    } catch (err) {
      lastError = err;

      if (isNetworkFailure(err)) {
        if (attempt < retries) {
          await waitForServerReady();
          await waitMs(retryDelayMs);
          continue;
        }
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        if (offline) {
          throw new Error('You appear to be offline. Reconnect to the internet and try again.');
        }
        throw new Error(
          'Could not reach the server. Please refresh the page, check your connection, or try a smaller PDF (under 25 MB).'
        );
      }

      throw err instanceof Error ? err : new Error(fallbackError);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(fallbackError);
}
