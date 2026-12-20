import { auth } from './firebase';

async function getOptionalAuthHeader(): Promise<Record<string, string>> {
  try {
    const user = auth?.currentUser;
    if (!user) return {};
    const token = await user.getIdToken(false);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

export interface ApiErrorDetails {
  code?: string;
  message?: string;
  provider?: string;
  retryAfterSeconds?: number;
  retryable?: boolean;
  requestId?: string;
}

export interface ApiErrorPayload {
  success?: boolean;
  error?: string | ApiErrorDetails;
  code?: string;
  provider?: string;
  retryAfterSeconds?: number;
  retryable?: boolean;
  requestId?: string;
}

export interface NormalizedApiError {
  error?: string;
  code?: string;
  provider?: string;
  retryAfterSeconds?: number;
  retryable?: boolean;
  requestId?: string;
}

export function extractApiErrorFields(payload: unknown): NormalizedApiError {
  if (!payload || typeof payload !== 'object') return {};
  const obj = payload as ApiErrorPayload;
  if (obj.error && typeof obj.error === 'object') {
    return {
      error: obj.error.message,
      code: obj.error.code ?? obj.code,
      provider: obj.error.provider ?? obj.provider,
      retryAfterSeconds: obj.error.retryAfterSeconds ?? obj.retryAfterSeconds,
      retryable: obj.error.retryable ?? obj.retryable,
      requestId: obj.error.requestId ?? obj.requestId,
    };
  }
  return {
    error: typeof obj.error === 'string' ? obj.error : undefined,
    code: obj.code,
    provider: obj.provider,
    retryAfterSeconds: obj.retryAfterSeconds,
    retryable: obj.retryable,
    requestId: obj.requestId,
  };
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly provider?: string;
  readonly retryAfterSeconds?: number;
  readonly retryable: boolean;
  readonly requestId?: string;
  readonly userMessage: string;

  constructor(options: {
    status: number;
    code: string;
    message: string;
    provider?: string;
    retryAfterSeconds?: number;
    retryable?: boolean;
    requestId?: string;
  }) {
    super(options.message);
    this.name = 'ApiRequestError';
    this.status = options.status;
    this.code = options.code;
    this.provider = options.provider;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.retryable = options.retryable ?? false;
    this.requestId = options.requestId;
    this.userMessage = options.message;
  }
}

function parseRetryAfterHeader(value: string | null): number | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const secs = Math.ceil(Number(trimmed));
    return Number.isFinite(secs) && secs > 0 ? Math.min(secs, 3600) : undefined;
  }
  const ts = Date.parse(trimmed);
  if (Number.isFinite(ts)) {
    const diff = Math.ceil((ts - Date.now()) / 1000);
    return diff > 0 ? Math.min(diff, 3600) : 1;
  }
  return undefined;
}

export function formatFriendlyApiError(
  status: number,
  payload: NormalizedApiError | null,
  retryAfterHeader?: number,
): { code: string; message: string; retryAfterSeconds?: number; retryable: boolean } {
  const code = payload?.code || (status === 429 ? 'APP_RATE_LIMIT' : status === 401 ? 'AUTH_EXPIRED' : 'EXTERNAL_UNAVAILABLE');
  const retryAfterSeconds = payload?.retryAfterSeconds ?? retryAfterHeader;

  if (code === 'CONCURRENCY_LIMIT') {
    const wait = retryAfterSeconds ?? 3;
    return {
      code,
      retryAfterSeconds: wait,
      retryable: true,
      message:
        payload?.error ||
        `Another AI request is currently running. Please wait ~${wait} seconds before sending the next one.`,
    };
  }

  if (code === 'DAILY_QUOTA_EXCEEDED') {
    return {
      code,
      retryable: false,
      message:
        payload?.error ||
        'You have reached your daily AI allowance for this period. Non-live curated Knowledge Search remains available.',
    };
  }

  if (code === 'APP_RATE_LIMIT') {
    return {
      code,
      retryAfterSeconds,
      retryable: true,
      message: retryAfterSeconds
        ? `Too many requests in a short period. Please wait about ${retryAfterSeconds} seconds and try again.`
        : payload?.error || 'Too many requests in a short period. Please wait a moment and try again.',
    };
  }

  if (code === 'GEMINI_QUOTA_EXHAUSTED') {
    return {
      code,
      retryAfterSeconds,
      retryable: false,
      message: 'The AI service has temporarily reached its usage limit. Please try again later.',
    };
  }

  if (code === 'GEMINI_RATE_LIMIT') {
    return {
      code,
      retryAfterSeconds,
      retryable: true,
      message: retryAfterSeconds
        ? `The AI service is receiving too many requests right now. Please wait about ${retryAfterSeconds} seconds and try again.`
        : 'The AI service is receiving too many requests right now. Please wait a moment and try again.',
    };
  }

  if (code === 'PROVIDER_AUTH_ERROR') {
    return {
      code,
      retryable: false,
      message:
        payload?.error ||
        'The AI service credentials need attention. Please verify GEMINI_API_KEY in project settings.',
    };
  }

  if (code === 'GEMINI_MODEL_UNSUPPORTED') {
    return {
      code,
      retryable: false,
      message:
        payload?.error ||
        'The configured AI model is not available or supported right now.',
    };
  }

  if (code === 'NASA_AUTH_ERROR') {
    return {
      code,
      retryable: false,
      message:
        payload?.error ||
        'Authentication with the NASA data service failed.',
    };
  }

  if (code === 'NETWORK_ERROR') {
    return {
      code,
      retryable: true,
      message:
        payload?.error ||
        'A network error interrupted the request. Please try again shortly.',
    };
  }

  if (code === 'FIREBASE_RESOURCE_EXHAUSTED') {
    return {
      code,
      retryAfterSeconds,
      retryable: Boolean(payload?.retryable),
      message:
        payload?.error ||
        'Account storage is temporarily busy. Please wait a moment and try again.',
    };
  }

  if (code === 'EXTERNAL_RATE_LIMIT') {
    return {
      code,
      retryAfterSeconds,
      retryable: true,
      message: retryAfterSeconds
        ? `This external data source (${payload?.provider || 'provider'}) is temporarily limiting requests. Please try again in about ${retryAfterSeconds} seconds.`
        : payload?.error || 'This external data source is temporarily unavailable. Please try again later.',
    };
  }

  if (code === 'AUTH_EXPIRED' || code === 'AUTH_INVALID') {
    return {
      code,
      retryable: false,
      message: 'Your session has expired. Please sign in again.',
    };
  }

  if (code === 'TIMEOUT') {
    return {
      code,
      retryable: true,
      message: payload?.error || 'The request took too long to respond. Please try again in a moment.',
    };
  }

  if (status === 429) {
    return {
      code: 'APP_RATE_LIMIT',
      retryAfterSeconds,
      retryable: true,
      message: retryAfterSeconds
        ? `Too many requests in a short period. Please wait about ${retryAfterSeconds} seconds and try again.`
        : 'Too many requests in a short period. Please wait a moment and try again.',
    };
  }

  if (status >= 500) {
    return {
      code,
      retryable: true,
      message:
        payload?.error || 'This external data source is temporarily unavailable. Please try again later.',
    };
  }

  return {
    code,
    retryable: false,
    message: payload?.error || 'We could not complete your request right now. Please try again.',
  };
}

export interface ScopedApiError {
  status: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
  retryable: boolean;
}

export function getErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof ApiRequestError) return err.userMessage;
  if (err instanceof Error && err.name === 'AbortError') return '';
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function toScopedApiError(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): ScopedApiError {
  if (err instanceof ApiRequestError) {
    return {
      status: err.status,
      code: err.code,
      message: err.userMessage,
      retryAfterSeconds:
        err.retryAfterSeconds && err.retryAfterSeconds > 0
          ? Math.min(Math.ceil(err.retryAfterSeconds), 180)
          : undefined,
      retryable: err.retryable,
    };
  }
  const msg = getErrorMessage(err, fallback);
  return {
    status: 0,
    code: 'NETWORK_ERROR',
    message: msg || fallback,
    retryable: true,
  };
}

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const getCache = new Map<string, CacheEntry<unknown>>();
const inFlightGets = new Map<string, Promise<unknown>>();

export async function apiGetJson<T>(
  url: string,
  options: { signal?: AbortSignal; staleTimeMs?: number; bypassCache?: boolean; includeAuth?: boolean } = {},
): Promise<T> {
  const staleTimeMs = options.staleTimeMs ?? 5 * 60_000;
  const now = Date.now();

  if (!options.bypassCache) {
    const cached = getCache.get(url);
    if (cached && cached.expiresAt > now) {
      return cached.data as T;
    }
  }

  // Deduplicate simultaneous identical GET requests across components/strict-mode double-effects.
  if (!options.signal && inFlightGets.has(url)) {
    return inFlightGets.get(url) as Promise<T>;
  }

  const exec = (async (): Promise<T> => {
    let response: Response;
    const needsAuth = options.includeAuth || url.startsWith('/api/ai') || url.startsWith('/api/chat');
    const authHeader = needsAuth ? await getOptionalAuthHeader() : {};
    try {
      response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json', ...authHeader },
        signal: options.signal,
      });
    } catch (err: any) {
      if (err?.name === 'AbortError') throw err;
      throw new ApiRequestError({
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Unable to reach the server. Please check your connection and try again.',
        retryable: true,
      });
    }

    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const normalized = extractApiErrorFields(payload);
      const retryAfterHeader = parseRetryAfterHeader(response.headers.get('Retry-After'));
      const formatted = formatFriendlyApiError(response.status, normalized, retryAfterHeader);
      throw new ApiRequestError({
        status: response.status,
        code: formatted.code,
        provider: normalized.provider,
        retryAfterSeconds: formatted.retryAfterSeconds,
        retryable: formatted.retryable,
        requestId: normalized.requestId ?? response.headers.get('X-Request-Id') ?? undefined,
        message: formatted.message,
      });
    }

    if (staleTimeMs > 0) {
      if (getCache.size > 60) {
        const oldest = getCache.keys().next().value;
        if (oldest) getCache.delete(oldest);
      }
      getCache.set(url, { expiresAt: Date.now() + staleTimeMs, data: payload });
    }
    return payload as T;
  })();

  if (!options.signal) {
    inFlightGets.set(url, exec);
    exec.then(
      () => {
        inFlightGets.delete(url);
      },
      () => {
        inFlightGets.delete(url);
      },
    );
  }

  return exec;
}

export async function apiPostJson<T>(
  url: string,
  body: unknown,
  options: { signal?: AbortSignal; headers?: Record<string, string>; includeAuth?: boolean } = {},
): Promise<T> {
  let response: Response;
  const needsAuth =
    options.includeAuth ?? (url.startsWith('/api/ai') || url.startsWith('/api/chat'));
  const authHeader = needsAuth ? await getOptionalAuthHeader() : {};
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...authHeader,
        ...(options.headers ?? {}),
      },
      body: JSON.stringify(body),
      signal: options.signal,
    });
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiRequestError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Please check your connection and try again.',
      retryable: true,
    });
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const normalized = extractApiErrorFields(payload);
    const retryAfterHeader = parseRetryAfterHeader(response.headers.get('Retry-After'));
    const formatted = formatFriendlyApiError(response.status, normalized, retryAfterHeader);
    throw new ApiRequestError({
      status: response.status,
      code: formatted.code,
      provider: normalized.provider,
      retryAfterSeconds: formatted.retryAfterSeconds,
      retryable: formatted.retryable,
      requestId: normalized.requestId ?? response.headers.get('X-Request-Id') ?? undefined,
      message: formatted.message,
    });
  }

  return payload as T;
}
