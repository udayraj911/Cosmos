import type { NextFunction, Request, Response } from "express";
import {
  ApiAppError,
  UpstreamHttpError,
  logDiagnostic,
  parseRetryAfterSeconds,
  type ApiErrorCode,
  type DiagnosticRequest,
} from "./diagnostics.ts";

// Escape untrusted text before any HTML/SVG context usage.
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Safely parse TRUST_PROXY_HOPS to a bounded integer (never boolean `true`, which blindly trusts spoofed headers).
export function parseTrustedProxyHops(rawValue: string | undefined, fallback = 1): number {
  if (!rawValue || !/^\d+$/.test(rawValue.trim())) return fallback;
  const parsed = Number(rawValue.trim());
  return Math.max(0, Math.min(3, parsed));
}

// Baseline HTTP security headers compatible with iframe previews, Google Sign-In popups, WebGL, MediaPipe, and Google Fonts.
export function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-XSS-Protection", "0");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("X-Download-Options", "noopen");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("Permissions-Policy", "camera=(self), microphone=(self), geolocation=()");
  if (process.env.NODE_ENV === "production" || req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

function normalizeOrigin(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin.toLowerCase();
  } catch {
    return null;
  }
}

export function buildAllowedOrigins(): Set<string> {
  const allowed = new Set<string>([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://ais-dev-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app",
    "https://ais-pre-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app",
  ]);

  const appUrl = process.env.APP_URL;
  if (appUrl) {
    const normalized = normalizeOrigin(appUrl);
    if (normalized) allowed.add(normalized);
  }

  const extra = process.env.ALLOWED_CORS_ORIGINS;
  if (extra) {
    for (const entry of extra.split(",")) {
      const normalized = normalizeOrigin(entry);
      if (normalized) allowed.add(normalized);
    }
  }

  return allowed;
}

export function isOriginAllowed(origin: string | undefined, allowedOrigins: ReadonlySet<string>): boolean {
  if (!origin) return true; // Same-origin/non-browser requests without Origin header
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  return allowedOrigins.has(normalized);
}

// Explicit exact-origin CORS allowlist (never uses wildcard `*` with authenticated APIs).
export function createCorsMiddleware(allowedOrigins: ReadonlySet<string> = buildAllowedOrigins()) {
  return (req: DiagnosticRequest, res: Response, next: NextFunction): void => {
    const origin = req.headers.origin;
    res.setHeader("Vary", "Origin");

    if (!origin) {
      next();
      return;
    }

    if (!isOriginAllowed(origin, allowedOrigins)) {
      logDiagnostic({
        level: "warn",
        event: "cors_denied",
        requestId: req.requestId,
        method: req.method,
        endpoint: req.path,
        httpStatus: 403,
        errorCode: "CORS_DENIED",
      });
      sendSafeError(res, 403, "Origin is not permitted to access this API.", "corsMiddleware", undefined, {
        code: "CORS_DENIED",
        retryable: false,
        requestId: req.requestId,
      });
      return;
    }

    const normalized = normalizeOrigin(origin)!;
    res.setHeader("Access-Control-Allow-Origin", normalized);
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Request-Id, X-Firebase-AppCheck",
    );
    res.setHeader("Access-Control-Expose-Headers", "X-Request-Id, Retry-After, RateLimit-Remaining, X-RateLimit-Remaining");
    res.setHeader("Access-Control-Max-Age", "600");

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  };
}

export interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export interface RateLimitStore {
  increment(key: string, windowMs: number): Promise<RateLimitBucket>;
  peek?(key: string): Promise<RateLimitBucket | null>;
}

class InMemoryRateLimitStore implements RateLimitStore {
  private buckets = new Map<string, RateLimitBucket>();

  constructor(cleanupIntervalMs = 60_000) {
    const timer = setInterval(() => {
      const now = Date.now();
      for (const [key, bucket] of this.buckets.entries()) {
        if (bucket.resetAt <= now) {
          this.buckets.delete(key);
        }
      }
    }, cleanupIntervalMs);
    if (typeof timer.unref === "function") {
      timer.unref();
    }
  }

  async increment(key: string, windowMs: number): Promise<RateLimitBucket> {
    const now = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    // Hard bound to prevent unbounded memory usage under high cardinality.
    if (this.buckets.size > 10_000) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey) this.buckets.delete(oldestKey);
    }
    return bucket;
  }

  async peek(key: string): Promise<RateLimitBucket | null> {
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) return null;
    return { ...bucket };
  }
}

// Distributed Upstash Redis REST store using a single atomic pipeline (INCR + PEXPIRE NX + PTTL).
// Activated automatically when UPSTASH_REDIS_REST_URL (https://) and UPSTASH_REDIS_REST_TOKEN are set.
class UpstashRestRateLimitStore implements RateLimitStore {
  private readonly url: string;
  private readonly token: string;
  private readonly fallback: InMemoryRateLimitStore;

  constructor(url: string, token: string, fallback: InMemoryRateLimitStore) {
    this.url = url.replace(/\/+$/, "");
    this.token = token;
    this.fallback = fallback;
  }

  async increment(key: string, windowMs: number): Promise<RateLimitBucket> {
    try {
      const safeWindowMs = Math.max(1000, Math.ceil(windowMs));
      const pipeline = [
        ["INCR", key],
        ["PEXPIRE", key, String(safeWindowMs), "NX"],
        ["PTTL", key],
      ];
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      try {
        const res = await fetch(`${this.url}/pipeline`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(pipeline),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Redis REST HTTP ${res.status}`);
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result ?? 1);
        const pttlRaw = Number(data?.[2]?.result ?? safeWindowMs);
        const pttl = Number.isFinite(pttlRaw) && pttlRaw > 0 ? pttlRaw : safeWindowMs;
        return { count, resetAt: Date.now() + pttl };
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      logDiagnostic({
        level: "warn",
        event: "rate_limiter_redis_fallback",
        detail: err instanceof Error ? err.message : "Redis unavailable; using in-memory fallback",
      });
      return this.fallback.increment(key, windowMs);
    }
  }

  async peek(key: string): Promise<RateLimitBucket | null> {
    try {
      const pipeline = [
        ["GET", key],
        ["PTTL", key],
      ];
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1200);
      try {
        const res = await fetch(`${this.url}/pipeline`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${this.token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(pipeline),
          signal: controller.signal,
        });
        if (!res.ok) return this.fallback.peek(key);
        const data = (await res.json()) as Array<{ result?: string | number | null }>;
        const rawVal = data?.[0]?.result;
        if (rawVal === null || rawVal === undefined) return null;
        const count = Number(rawVal);
        const pttlRaw = Number(data?.[1]?.result ?? 60_000);
        if (!Number.isFinite(count) || count <= 0) return null;
        const pttl = Number.isFinite(pttlRaw) && pttlRaw > 0 ? pttlRaw : 60_000;
        return { count, resetAt: Date.now() + pttl };
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return this.fallback.peek(key);
    }
  }
}

const defaultMemoryStore = new InMemoryRateLimitStore(60_000);
let sharedRateLimitStore: RateLimitStore | null = null;

export function getRateLimitStoreMode(): "upstash-redis" | "in-memory" {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  return redisUrl && redisToken && redisUrl.startsWith("https://") ? "upstash-redis" : "in-memory";
}

export function getSharedRateLimitStore(): RateLimitStore {
  if (sharedRateLimitStore) return sharedRateLimitStore;
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (redisUrl && redisToken && redisUrl.startsWith("https://")) {
    sharedRateLimitStore = new UpstashRestRateLimitStore(redisUrl, redisToken, defaultMemoryStore);
    logDiagnostic({ level: "info", event: "rate_limiter_store", detail: "Upstash Redis REST enabled" });
  } else {
    sharedRateLimitStore = defaultMemoryStore;
    logDiagnostic({
      level: process.env.NODE_ENV === "production" ? "warn" : "info",
      event: "rate_limiter_store",
      detail:
        process.env.NODE_ENV === "production"
          ? "In-memory store active (configure UPSTASH_REDIS_REST_URL/TOKEN for multi-instance production)"
          : "In-memory store active",
    });
  }
  return sharedRateLimitStore;
}

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  authenticatedMax?: number;
  keyPrefix: string;
  message?: string;
  store?: RateLimitStore;
  skip?: (req: Request) => boolean;
}

// Unified safe API error response builder.
export function buildErrorEnvelope(options: {
  code: ApiErrorCode | string;
  message: string;
  requestId?: string;
  provider?: string;
  retryAfterSeconds?: number;
  retryable?: boolean;
}) {
  const errorBody: Record<string, unknown> = {
    code: options.code,
    message: options.message,
    requestId: options.requestId,
  };
  if (options.provider !== undefined) errorBody.provider = options.provider;
  if (options.retryAfterSeconds !== undefined) errorBody.retryAfterSeconds = options.retryAfterSeconds;
  if (options.retryable !== undefined) errorBody.retryable = options.retryable;

  return {
    success: false,
    error: errorBody,
  };
}

// Configurable sliding/fixed-window rate limiter keyed by verified Firebase UID (when signed in)
// or Express-resolved IP address (bounded trust proxy, never blindly trusting arbitrary X-Forwarded-For).
export function createRateLimiter(options: RateLimiterOptions) {
  const store = options.store ?? getSharedRateLimitStore();
  const windowSec = Math.max(1, Math.ceil(options.windowMs / 1000));

  return async (req: DiagnosticRequest, res: Response, next: NextFunction): Promise<void> => {
    if (options.skip?.(req)) {
      next();
      return;
    }

    const verifiedUid = req.user?.uid;
    const rawIp = req.ip || req.socket?.remoteAddress || "unknown";
    const subject = verifiedUid ? `uid:${verifiedUid}` : `ip:${rawIp}`;
    const limit = verifiedUid && options.authenticatedMax ? options.authenticatedMax : options.max;
    const key = `rl:${options.keyPrefix}:${subject}`;

    try {
      const bucket = await store.increment(key, options.windowMs);
      const remaining = Math.max(0, limit - bucket.count);
      const resetEpochSeconds = Math.ceil(bucket.resetAt / 1000);
      const resetDeltaSeconds = Math.max(1, Math.ceil((bucket.resetAt - Date.now()) / 1000));

      res.setHeader("RateLimit-Policy", `${limit};w=${windowSec}`);
      res.setHeader("RateLimit-Limit", String(limit));
      res.setHeader("RateLimit-Remaining", String(remaining));
      res.setHeader("RateLimit-Reset", String(resetDeltaSeconds));
      res.setHeader("X-RateLimit-Limit", String(limit));
      res.setHeader("X-RateLimit-Remaining", String(remaining));
      res.setHeader("X-RateLimit-Reset", String(resetEpochSeconds));

      if (bucket.count > limit) {
        res.setHeader("Retry-After", String(resetDeltaSeconds));
        logDiagnostic({
          level: "warn",
          event: "rate_limit_denied",
          requestId: req.requestId,
          method: req.method,
          endpoint: req.path,
          httpStatus: 429,
          errorCode: "APP_RATE_LIMIT",
          rateLimitDecision: "deny",
          rateLimitBucket: options.keyPrefix,
          detail: `limit=${limit} retryAfter=${resetDeltaSeconds}s`,
        });
        res.status(429).json(
          buildErrorEnvelope({
            code: "APP_RATE_LIMIT",
            message:
              options.message ||
              `Too many requests to this feature. Please wait about ${resetDeltaSeconds} seconds and try again.`,
            provider: "cosmos-api",
            retryAfterSeconds: resetDeltaSeconds,
            retryable: true,
            requestId: req.requestId,
          }),
        );
        return;
      }

      next();
    } catch (err) {
      logDiagnostic({
        level: "error",
        event: "rate_limiter_error",
        requestId: req.requestId,
        endpoint: req.path,
        rateLimitBucket: options.keyPrefix,
        detail: err instanceof Error ? err.message : String(err),
      });
      next();
    }
  };
}

// Legacy helper validators (retained for compatibility)
export function asTrimmedString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return null;
  return trimmed;
}

export function asOptionalTrimmedString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLength);
}

export function asBoundedNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

export function asStringArray(value: unknown, maxItems: number, maxItemLength: number): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string") {
      const trimmed = entry.trim().slice(0, maxItemLength);
      if (trimmed) items.push(trimmed);
    }
    if (items.length >= maxItems) break;
  }
  return items;
}

// Public scientific API host allowlist (prevents SSRF when fetching external datasets)
export const ALLOWED_SCIENCE_HOSTS = new Set<string>([
  "api.nasa.gov",
  "science.nasa.gov",
  "data.giss.nasa.gov",
  "power.larc.nasa.gov",
  "gibs.earthdata.nasa.gov",
  "ccmc.gsfc.nasa.gov",
  "images-api.nasa.gov",
  "eonet.gsfc.nasa.gov",
  "www.ncei.noaa.gov",
  "gml.noaa.gov",
  "services.swpc.noaa.gov",
  "archive-api.open-meteo.com",
  "api.open-meteo.com",
  "climate-api.open-meteo.com",
  "earthquake.usgs.gov",
  "exoplanetarchive.ipac.caltech.edu",
]);

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("169.254.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  );
}

export interface SafeFetchResult<T> {
  data: T;
  sourceUrl: string;
  fetchedAt: string;
}

export async function fetchAllowlistedJson<T = unknown>(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; headers?: Record<string, string> } = {},
): Promise<SafeFetchResult<T>> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid scientific data URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS scientific data endpoints are permitted.");
  }
  if (isPrivateOrLocalHost(parsed.hostname) || !ALLOWED_SCIENCE_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Endpoint host is not on the approved scientific data allowlist: ${parsed.hostname}`);
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxBytes = options.maxBytes ?? 5 * 1024 * 1024;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "COSMOS-SC5-Explorer/1.0",
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const retryAfterSeconds = parseRetryAfterSeconds(response.headers.get("retry-after"));
      throw new UpstreamHttpError(
        `Upstream scientific API (${parsed.hostname}) returned HTTP ${response.status}`,
        response.status,
        parsed.hostname,
        { retryAfterSeconds },
      );
    }

    const contentLength = Number(response.headers.get("content-length") || "0");
    if (contentLength > maxBytes) {
      throw new Error("Scientific dataset response exceeded the allowed size limit.");
    }

    const text = await response.text();
    if (text.length > maxBytes) {
      throw new Error("Scientific dataset response exceeded the allowed size limit.");
    }

    const data = JSON.parse(text) as T;
    return {
      data,
      sourceUrl: parsed.toString(),
      fetchedAt: new Date().toISOString(),
    };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(`Request to ${parsed.hostname} timed out after ${timeoutMs}ms.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchAllowlistedText(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; headers?: Record<string, string> } = {},
): Promise<SafeFetchResult<string>> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid scientific data URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS scientific data endpoints are permitted.");
  }
  if (isPrivateOrLocalHost(parsed.hostname) || !ALLOWED_SCIENCE_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Endpoint host is not on the approved scientific data allowlist: ${parsed.hostname}`);
  }

  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 12_000;
  const maxBytes = options.maxBytes ?? 3 * 1024 * 1024;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      headers: {
        Accept: "text/plain, text/csv;q=0.9, */*;q=0.5",
        "User-Agent": "COSMOS-SC5-Explorer/1.0",
        ...(options.headers ?? {}),
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const retryAfterSeconds = parseRetryAfterSeconds(response.headers.get("retry-after"));
      throw new UpstreamHttpError(
        `Upstream scientific API (${parsed.hostname}) returned HTTP ${response.status}`,
        response.status,
        parsed.hostname,
        { retryAfterSeconds },
      );
    }

    const contentLength = Number(response.headers.get("content-length") || "0");
    if (contentLength > maxBytes) {
      throw new Error("Scientific dataset response exceeded the allowed size limit.");
    }

    const text = await response.text();
    if (text.length > maxBytes) {
      throw new Error("Scientific dataset response exceeded the allowed size limit.");
    }

    return {
      data: text,
      sourceUrl: parsed.toString(),
      fetchedAt: new Date().toISOString(),
    };
  } catch (err: any) {
    if (err?.name === "AbortError") {
      throw new Error(`Request to ${parsed.hostname} timed out after ${timeoutMs}ms.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Promise timeout helper for server-side AI requests
export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms.`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Safe client-facing error responder (logs redacted detail internally, never leaks stack traces or secrets).
export function sendSafeError(
  res: Response,
  status: number,
  publicMessage: string,
  internalContext: string,
  error?: unknown,
  meta?: {
    code?: ApiErrorCode | string;
    provider?: string;
    retryAfterSeconds?: number;
    retryable?: boolean;
    requestId?: string;
  },
): void {
  if (error) {
    logDiagnostic({
      level: status >= 500 ? "error" : "warn",
      event: "handler_error",
      requestId: meta?.requestId,
      endpoint: internalContext,
      provider: meta?.provider,
      httpStatus: status,
      errorCode: meta?.code,
      detail: error instanceof Error ? error.message : String(error),
    });
  }
  if (!res.headersSent) {
    if (meta?.retryAfterSeconds && meta.retryAfterSeconds > 0) {
      res.setHeader("Retry-After", String(meta.retryAfterSeconds));
    }
    res.status(status).json(
      buildErrorEnvelope({
        code: meta?.code ?? (status >= 500 ? "INTERNAL_SERVER_ERROR" : "INVALID_REQUEST"),
        message: publicMessage,
        provider: meta?.provider,
        retryAfterSeconds: meta?.retryAfterSeconds,
        retryable: meta?.retryable ?? status >= 500,
        requestId: meta?.requestId,
      }),
    );
  }
}

// Centralized Express error-handling middleware (always emits generic, safe JSON for unhandled errors).
export function centralErrorHandler(
  err: unknown,
  req: DiagnosticRequest,
  res: Response,
  _next: NextFunction,
): void {
  const errObj = err as { type?: string; status?: number; statusCode?: number; code?: string; message?: string };

  if (errObj?.type === "entity.too.large" || errObj?.status === 413) {
    sendSafeError(res, 413, "Request payload exceeds the allowed size limit.", `${req.method} ${req.path}`, err, {
      code: "PAYLOAD_TOO_LARGE",
      retryable: false,
      requestId: req.requestId,
    });
    return;
  }

  if (err instanceof SyntaxError && errObj?.status === 400) {
    sendSafeError(res, 400, "Malformed JSON request body.", `${req.method} ${req.path}`, err, {
      code: "INVALID_JSON",
      retryable: false,
      requestId: req.requestId,
    });
    return;
  }

  if (err instanceof ApiAppError) {
    sendSafeError(res, err.httpStatus, err.publicMessage, `${req.method} ${req.path}`, err, {
      code: err.code,
      provider: err.provider,
      retryAfterSeconds: err.retryAfterSeconds,
      retryable: err.retryable,
      requestId: req.requestId,
    });
    return;
  }

  if (typeof errObj?.status === "number" && (errObj.status === 403 || errObj.status === 404) && typeof errObj.code === "string") {
    const safeMsg =
      errObj.status === 403
        ? "You do not have permission to access or modify this resource."
        : "The requested resource was not found.";
    sendSafeError(res, errObj.status, safeMsg, `${req.method} ${req.path}`, err, {
      code: errObj.code,
      retryable: false,
      requestId: req.requestId,
    });
    return;
  }

  sendSafeError(
    res,
    500,
    "Something went wrong. Please try again.",
    `${req.method} ${req.path}`,
    err,
    {
      code: "INTERNAL_SERVER_ERROR",
      retryable: true,
      requestId: req.requestId,
    },
  );
}
