import crypto from "crypto";
import type { NextFunction, Request, Response } from "express";

export type ApiErrorCode =
  | "APP_RATE_LIMIT"
  | "GEMINI_RATE_LIMIT"
  | "GEMINI_QUOTA_EXHAUSTED"
  | "GEMINI_MODEL_UNSUPPORTED"
  | "EXTERNAL_RATE_LIMIT"
  | "FIREBASE_RESOURCE_EXHAUSTED"
  | "EXTERNAL_UNAVAILABLE"
  | "NASA_AUTH_ERROR"
  | "NETWORK_ERROR"
  | "AUTH_REQUIRED"
  | "AUTH_EXPIRED"
  | "AUTH_INVALID"
  | "APP_CHECK_REQUIRED"
  | "APP_CHECK_INVALID"
  | "PROVIDER_AUTH_ERROR"
  | "TIMEOUT"
  | "INVALID_REQUEST"
  | "INVALID_JSON"
  | "FORBIDDEN_INPUT_FIELD"
  | "PAYLOAD_TOO_LARGE"
  | "CORS_DENIED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INTERNAL_SERVER_ERROR"
  | "INTERNAL_ERROR";

export interface ClassifiedError {
  httpStatus: number;
  code: ApiErrorCode;
  provider: string;
  publicMessage: string;
  retryable: boolean;
  retryAfterSeconds?: number;
  permanentQuota?: boolean;
}

export class ApiAppError extends Error {
  readonly httpStatus: number;
  readonly code: ApiErrorCode;
  readonly publicMessage: string;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;
  readonly provider?: string;

  constructor(options: {
    httpStatus: number;
    code: ApiErrorCode;
    publicMessage: string;
    internalMessage?: string;
    retryable?: boolean;
    retryAfterSeconds?: number;
    provider?: string;
    cause?: unknown;
  }) {
    super(options.internalMessage ?? options.publicMessage, options.cause ? { cause: options.cause } : undefined);
    this.name = "ApiAppError";
    this.httpStatus = options.httpStatus;
    this.code = options.code;
    this.publicMessage = options.publicMessage;
    this.retryable = options.retryable ?? false;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.provider = options.provider;
  }
}

export class UpstreamHttpError extends Error {
  readonly status: number;
  readonly provider: string;
  readonly retryAfterSeconds?: number;
  readonly upstreamCode?: string;

  constructor(
    message: string,
    status: number,
    provider: string,
    options: { retryAfterSeconds?: number; upstreamCode?: string } = {},
  ) {
    super(message);
    this.name = "UpstreamHttpError";
    this.status = status;
    this.provider = provider;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.upstreamCode = options.upstreamCode;
  }
}

export interface DiagnosticRequest extends Request {
  requestId?: string;
  requestStartMs?: number;
  user?: {
    uid?: string;
    [key: string]: unknown;
  };
}

export interface DiagnosticLogEntry {
  ts: string;
  level: "info" | "warn" | "error";
  event: string;
  requestId?: string;
  endpoint?: string;
  method?: string;
  provider?: string;
  httpStatus?: number;
  errorCode?: ApiErrorCode | string;
  durationMs?: number;
  rateLimitDecision?: "allow" | "deny";
  rateLimitBucket?: string;
  retryAttempt?: number;
  cache?: "hit" | "miss" | "dedup" | "stale";
  uidHash?: string;
  detail?: string;
}

// One-way short hash for UID correlation in logs (avoids logging raw PII/identifiers).
function hashUid(uid: string | undefined): string | undefined {
  if (!uid) return undefined;
  return crypto.createHash("sha256").update(uid).digest("hex").slice(0, 12);
}

// Redact accidental bearer tokens, API keys, DB URLs, passwords, and local paths from log strings.
export function redactSensitive(text: string): string {
  return text
    .replace(/postgres(?:ql)?:\/\/[^\s"']+/gi, "postgres://[REDACTED]")
    .replace(/(password|passwd|secret|token|api[-_]?key)\s*[:=]\s*[^\s,&"']+/gi, "$1=[REDACTED]")
    .replace(/api_key=[^&\s"']+/gi, "api_key=[REDACTED]")
    .replace(/key=AIza[0-9A-Za-z_-]+/gi, "key=[REDACTED]")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]")
    .replace(/sk-[0-9A-Za-z_-]{16,}/g, "[REDACTED_KEY]")
    .replace(/ghp_[0-9A-Za-z]{20,}/g, "[REDACTED_TOKEN]")
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, "Bearer [REDACTED]")
    .replace(/x-firebase-appcheck\s*[:=]\s*[^\s,&"']+/gi, "x-firebase-appcheck=[REDACTED]")
    .replace(/\bat\s+.*?\(\/[^)]+\)/g, "at [internal]")
    .slice(0, 300);
}

export function logDiagnostic(entry: Omit<DiagnosticLogEntry, "ts">): void {
  const safe: DiagnosticLogEntry = {
    ts: new Date().toISOString(),
    ...entry,
    detail: entry.detail ? redactSensitive(entry.detail) : undefined,
  };

  // Strip undefined properties for clean structured JSON logs.
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(safe)) {
    if (v !== undefined) cleaned[k] = v;
  }

  const line = JSON.stringify(cleaned);
  if (safe.level === "error") {
    console.error(line);
  } else if (safe.level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export function requestIdMiddleware(req: DiagnosticRequest, res: Response, next: NextFunction): void {
  const incoming = req.headers["x-request-id"];
  const safeId =
    typeof incoming === "string" && /^[a-zA-Z0-9._-]{8,64}$/.test(incoming)
      ? incoming
      : crypto.randomUUID();
  req.requestId = safeId;
  req.requestStartMs = Date.now();
  res.setHeader("X-Request-Id", safeId);

  if (req.path.startsWith("/api/")) {
    res.on("finish", () => {
      const durationMs = req.requestStartMs ? Date.now() - req.requestStartMs : undefined;
      const status = res.statusCode;
      const level = status >= 500 ? "error" : status === 429 || status >= 400 ? "warn" : "info";
      logDiagnostic({
        level,
        event: "api_response",
        requestId: req.requestId,
        method: req.method,
        endpoint: req.path,
        httpStatus: status,
        durationMs,
        uidHash: hashUid(req.user?.uid),
      });
    });
  }

  next();
}

export function parseRetryAfterSeconds(headerValue: string | null | undefined): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const secs = Math.ceil(Number(trimmed));
    return Number.isFinite(secs) && secs > 0 ? Math.min(secs, 3600) : undefined;
  }
  const parsedMs = Date.parse(trimmed);
  if (Number.isFinite(parsedMs)) {
    const diff = Math.ceil((parsedMs - Date.now()) / 1000);
    return diff > 0 ? Math.min(diff, 3600) : 1;
  }
  return undefined;
}

function extractRetryDelayFromMessage(msg: string): number | undefined {
  const match = msg.match(/retry(?:\s+in|\s*Delay["']?\s*[:=]\s*["']?)\s*(\d+(?:\.\d+)?)\s*s?/i);
  if (!match) return undefined;
  const secs = Math.ceil(Number(match[1]));
  return Number.isFinite(secs) && secs > 0 ? Math.min(secs, 3600) : undefined;
}

function extractStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const anyErr = err as Record<string, any>;
  if (err instanceof UpstreamHttpError) return err.status;
  if (typeof anyErr.status === "number") return anyErr.status;
  if (typeof anyErr.statusCode === "number") return anyErr.statusCode;
  if (typeof anyErr.response?.status === "number") return anyErr.response.status;
  const msg = String(anyErr.message ?? "");
  const httpMatch = msg.match(/\bHTTP\s+(\d{3})\b/i) || msg.match(/\bstatus["']?\s*[:=]\s*(\d{3})\b/i);
  if (httpMatch) return Number(httpMatch[1]);
  return undefined;
}

function isQuotaExhaustionText(msg: string): boolean {
  const lower = msg.toLowerCase();
  return (
    lower.includes("per day") ||
    lower.includes("daily quota") ||
    lower.includes("exceeded your current quota") ||
    lower.includes("quota exceeded for metric") ||
    lower.includes("billing") ||
    lower.includes("free_tier_requests")
  );
}

export function classifyUpstreamError(error: unknown, provider: string): ClassifiedError {
  const rawMessage =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Unknown upstream error";
  const lower = rawMessage.toLowerCase();
  const status = extractStatus(error);
  const retryAfter =
    (error instanceof UpstreamHttpError ? error.retryAfterSeconds : undefined) ??
    extractRetryDelayFromMessage(rawMessage);

  // Firebase resource exhaustion
  if (
    provider === "firebase" &&
    (lower.includes("resource_exhausted") || lower.includes("resource-exhausted") || status === 429)
  ) {
    return {
      httpStatus: 429,
      code: "FIREBASE_RESOURCE_EXHAUSTED",
      provider,
      publicMessage:
        "Account sync is temporarily busy because the database quota is saturated. Please wait a moment and try again.",
      retryable: !isQuotaExhaustionText(rawMessage),
      retryAfterSeconds: retryAfter,
      permanentQuota: isQuotaExhaustionText(rawMessage),
    };
  }

  // Firebase Auth errors
  const firebaseCode = typeof (error as any)?.code === "string" ? String((error as any).code) : "";
  if (firebaseCode === "auth/id-token-expired") {
    return {
      httpStatus: 401,
      code: "AUTH_EXPIRED",
      provider: "firebase-auth",
      publicMessage: "Your session has expired. Please sign in again.",
      retryable: false,
    };
  }

  // Timeouts
  if (
    (error as any)?.name === "AbortError" ||
    lower.includes("timed out") ||
    lower.includes("timeout") ||
    status === 504
  ) {
    return {
      httpStatus: 504,
      code: "TIMEOUT",
      provider,
      publicMessage: `The ${provider} service took too long to respond. Please try again in a moment.`,
      retryable: true,
    };
  }

  // Network transport failures
  if (
    lower.includes("fetch failed") ||
    lower.includes("econnreset") ||
    lower.includes("enotfound") ||
    lower.includes("econnrefused") ||
    lower.includes("socket hang up") ||
    lower.includes("network error")
  ) {
    return {
      httpStatus: 502,
      code: "NETWORK_ERROR",
      provider,
      publicMessage: `Unable to reach the ${provider} service due to a network error. Please try again shortly.`,
      retryable: true,
    };
  }

  // Gemini-specific classification
  if (provider === "gemini") {
    if (lower.includes("access_token_type_unsupported")) {
      return {
        httpStatus: 502,
        code: "PROVIDER_AUTH_ERROR",
        provider,
        publicMessage:
          "The AI service authentication could not be verified. Please try again later.",
        retryable: false,
      };
    }

    if (
      status === 401 ||
      status === 403 ||
      lower.includes("api key not valid") ||
      lower.includes("api_key_invalid") ||
      lower.includes("unauthenticated") ||
      lower.includes("permission_denied") ||
      lower.includes("missing gemini_api_key")
    ) {
      return {
        httpStatus: 502,
        code: "PROVIDER_AUTH_ERROR",
        provider,
        publicMessage:
          "The AI service is currently unavailable due to a configuration issue. Please try again later.",
        retryable: false,
      };
    }

    if (
      status === 404 ||
      lower.includes("not_found") ||
      (lower.includes("model") &&
        (lower.includes("not found") || lower.includes("not supported") || lower.includes("deprecated")))
    ) {
      return {
        httpStatus: 502,
        code: "GEMINI_MODEL_UNSUPPORTED",
        provider,
        publicMessage:
          "The requested AI capability is temporarily unavailable. Please try again later.",
        retryable: false,
      };
    }

    if (
      status === 429 ||
      lower.includes("resource_exhausted") ||
      lower.includes("rate limit") ||
      lower.includes("too many requests") ||
      lower.includes("quota")
    ) {
      if (isQuotaExhaustionText(rawMessage)) {
        return {
          httpStatus: 429,
          code: "GEMINI_QUOTA_EXHAUSTED",
          provider,
          publicMessage:
            "The AI service has temporarily reached its usage limit. Please try again later.",
          retryable: false,
          permanentQuota: true,
          retryAfterSeconds: retryAfter,
        };
      }
      return {
        httpStatus: 429,
        code: "GEMINI_RATE_LIMIT",
        provider,
        publicMessage:
          retryAfter
            ? `The AI service is receiving too many requests right now. Please wait about ${retryAfter} seconds and try again.`
            : "The AI service is receiving too many requests right now. Please wait a moment and try again.",
        retryable: true,
        retryAfterSeconds: retryAfter,
      };
    }

    if (status === 502 || status === 503) {
      return {
        httpStatus: 503,
        code: "EXTERNAL_UNAVAILABLE",
        provider,
        publicMessage: "The AI service is temporarily unavailable. Please try again shortly.",
        retryable: true,
        retryAfterSeconds: retryAfter,
      };
    }

    return {
      httpStatus: 502,
      code: "EXTERNAL_UNAVAILABLE",
      provider,
      publicMessage: "Unable to complete the AI request right now. Please try again shortly.",
      retryable: false,
    };
  }

  // NASA authentication errors (distinguished from timeouts and rate limits)
  if (provider.toLowerCase().includes("nasa") && (status === 401 || status === 403)) {
    return {
      httpStatus: 502,
      code: "NASA_AUTH_ERROR",
      provider,
      publicMessage: `Authentication with ${provider} failed. Please try again later.`,
      retryable: false,
    };
  }

  // External scientific data providers (NASA, NOAA, Open-Meteo, USGS, Caltech)
  if (status === 429 || lower.includes("too many requests") || lower.includes("rate limit")) {
    return {
      httpStatus: 429,
      code: "EXTERNAL_RATE_LIMIT",
      provider,
      publicMessage: retryAfter
        ? `The ${provider} data provider is temporarily limiting requests. Please try again in about ${retryAfter} seconds.`
        : `The ${provider} data provider is temporarily limiting requests. Please try again shortly.`,
      retryable: !isQuotaExhaustionText(rawMessage),
      retryAfterSeconds: retryAfter,
      permanentQuota: isQuotaExhaustionText(rawMessage),
    };
  }

  if (status === 502 || status === 503) {
    return {
      httpStatus: 503,
      code: "EXTERNAL_UNAVAILABLE",
      provider,
      publicMessage: `This external data source (${provider}) is temporarily unavailable. Please try again later.`,
      retryable: true,
      retryAfterSeconds: retryAfter,
    };
  }

  return {
    httpStatus: 502,
    code: "EXTERNAL_UNAVAILABLE",
    provider,
    publicMessage: `Unable to load data from ${provider} right now. Please try again later.`,
    retryable: false,
  };
}

export interface RetryOptions {
  maxAttempts: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  maxRetryAfterSeconds?: number;
  provider: string;
  requestId?: string;
  endpoint?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Bounded exponential backoff with jitter for transient upstream errors.
// Never retries permanent quota exhaustion or non-retryable auth/validation errors.
export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  const maxAttempts = Math.max(1, Math.min(options.maxAttempts, 4));
  const baseDelayMs = options.baseDelayMs ?? 350;
  const maxDelayMs = options.maxDelayMs ?? 2500;
  const maxRetryAfterSeconds = options.maxRetryAfterSeconds ?? 3;

  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const classified = classifyUpstreamError(error, options.provider);
      const shouldRetry =
        attempt < maxAttempts &&
        classified.retryable &&
        !classified.permanentQuota &&
        (classified.retryAfterSeconds === undefined ||
          classified.retryAfterSeconds <= maxRetryAfterSeconds);

      if (!shouldRetry) {
        throw error;
      }

      const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      const jitter = Math.floor(Math.random() * 180);
      const retryAfterMs = classified.retryAfterSeconds
        ? classified.retryAfterSeconds * 1000
        : 0;
      const waitMs = Math.min(maxDelayMs + 500, Math.max(expDelay + jitter, retryAfterMs));

      logDiagnostic({
        level: "warn",
        event: "upstream_retry",
        requestId: options.requestId,
        endpoint: options.endpoint,
        provider: options.provider,
        errorCode: classified.code,
        retryAttempt: attempt,
        detail: `Retrying in ${waitMs}ms`,
      });

      await sleep(waitMs);
    }
  }

  throw lastError;
}
