import { getCachedScience } from "../scienceData.ts";

const FORBIDDEN_PUBLIC_CACHE_KEYS = new Set([
  "uid",
  "userid",
  "user_id",
  "email",
  "token",
  "authorization",
  "cookie",
  "session",
  "password",
  "apikey",
  "api_key",
]);

export interface ScienceCacheKeyParts {
  datasetId: string;
  latitude?: number;
  longitude?: number;
  variables?: string[];
  startDate?: string;
  endDate?: string;
  extra?: Record<string, string | number | boolean | undefined>;
}

/**
 * Build a deterministic public cache key strictly from scientific query parameters.
 * Throws if any caller accidentally attempts to include private user identifiers.
 */
export function buildScienceCacheKey(parts: ScienceCacheKeyParts): string {
  const safeDataset = parts.datasetId.trim().toLowerCase();
  const segments: string[] = ["engine", safeDataset];

  if (typeof parts.latitude === "number" && Number.isFinite(parts.latitude)) {
    segments.push(`lat=${parts.latitude.toFixed(3)}`);
  }
  if (typeof parts.longitude === "number" && Number.isFinite(parts.longitude)) {
    segments.push(`lon=${parts.longitude.toFixed(3)}`);
  }
  if (parts.variables && parts.variables.length > 0) {
    const sortedVars = [...new Set(parts.variables.map((v) => v.trim().toUpperCase()).filter(Boolean))].sort();
    segments.push(`vars=${sortedVars.join(",")}`);
  }
  if (parts.startDate) {
    segments.push(`start=${parts.startDate.trim()}`);
  }
  if (parts.endDate) {
    segments.push(`end=${parts.endDate.trim()}`);
  }
  if (parts.extra) {
    const keys = Object.keys(parts.extra).sort();
    for (const k of keys) {
      if (FORBIDDEN_PUBLIC_CACHE_KEYS.has(k.toLowerCase())) {
        throw new Error(`Refusing to include private key "${k}" in public scientific cache.`);
      }
      const val = parts.extra[k];
      if (val !== undefined && val !== "") {
        segments.push(`${k.toLowerCase()}=${String(val).trim()}`);
      }
    }
  }

  return segments.join(":");
}

export async function withPublicScienceCache<T>(
  key: string,
  provider: string,
  ttlMs: number,
  loader: () => Promise<T>,
  requestId?: string,
): Promise<T> {
  // Reuse COSMOS's existing deduplicating, rate-limit-cooldown-aware, stale-while-error cache.
  return getCachedScience(key, provider, ttlMs, loader, requestId);
}
