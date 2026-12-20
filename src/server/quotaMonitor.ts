import crypto from "node:crypto";
import type { DiagnosticRequest } from "./diagnostics.ts";
import { getRateLimitStoreMode, getSharedRateLimitStore, type RateLimitStore } from "./security.ts";

export interface AiQuotaPolicy {
  chatRpm: number;
  researchRpm: number;
  scienceRpm: number;
  interpretRpm: number;
  maxConcurrentPerUser: number;
  globalMaxConcurrent: number;
  researchDailyLimit: number;
  totalDailyRequestLimit: number;
  dailyTokenBudget: number;
  maxInputLength: number;
  maxOutputTokens: number;
}

function readIntEnv(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  if (!raw || !/^\d+$/.test(raw.trim())) return fallback;
  const num = Number(raw.trim());
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(num)));
}

export function getAiQuotaPolicy(): AiQuotaPolicy {
  return {
    chatRpm: readIntEnv("AI_CHAT_RPM", 6, 1, 120),
    researchRpm: readIntEnv("AI_RESEARCH_RPM", 2, 1, 60),
    scienceRpm: readIntEnv("AI_SCIENCE_RPM", 6, 1, 120),
    interpretRpm: readIntEnv("AI_INTERPRET_RPM", 10, 1, 120),
    maxConcurrentPerUser: readIntEnv("AI_MAX_CONCURRENT_PER_USER", 1, 1, 10),
    globalMaxConcurrent: readIntEnv("AI_GLOBAL_MAX_CONCURRENT", 12, 1, 200),
    researchDailyLimit: readIntEnv("AI_RESEARCH_DAILY_LIMIT", 30, 1, 5000),
    totalDailyRequestLimit: readIntEnv("AI_DAILY_REQUEST_LIMIT", 120, 5, 10000),
    dailyTokenBudget: readIntEnv("AI_DAILY_TOKEN_BUDGET", 120_000, 1000, 5_000_000),
    maxInputLength: readIntEnv("AI_MAX_INPUT_LENGTH", 4000, 200, 12000),
    maxOutputTokens: readIntEnv("AI_MAX_OUTPUT_TOKENS", 1400, 200, 4000),
  };
}

export function resolveRateLimitSubject(req: Pick<DiagnosticRequest, "user" | "ip" | "socket">): {
  subject: string;
  isAuthenticated: boolean;
} {
  if (req.user?.uid) {
    return { subject: `uid:${req.user.uid}`, isAuthenticated: true };
  }
  const rawIp = req.ip || req.socket?.remoteAddress || "unknown";
  return { subject: `ip:${rawIp}`, isAuthenticated: false };
}

export function msUntilNextUtcMidnight(now = new Date()): number {
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0);
  return Math.max(60_000, next - now.getTime());
}

export function estimateTokenCount(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export class AiConcurrencyAndQuotaManager {
  private readonly storeProvider: () => RateLimitStore;
  private readonly policyProvider: () => AiQuotaPolicy;

  private activeGlobal = 0;
  private activeBySubject = new Map<string, number>();
  private inFlightDedup = new Map<string, Promise<unknown>>();

  // Non-sensitive monitoring counters (never stores prompts, secrets, tokens, or PII)
  private metrics = {
    startedAt: new Date().toISOString(),
    totalAiRequests: 0,
    byEndpoint: {} as Record<string, number>,
    byMode: {} as Record<string, number>,
    rateLimit429Count: 0,
    concurrencyRejectCount: 0,
    dailyQuotaRejectCount: 0,
    upstreamErrorCount: 0,
    dedupHitCount: 0,
    cacheHitCount: 0,
    estimatedInputTokens: 0,
    estimatedOutputTokens: 0,
    latencySumMs: 0,
    latencySamples: 0,
    providerCalls: {} as Record<string, number>,
    providerErrors: {} as Record<string, number>,
  };

  constructor(
    storeProvider: () => RateLimitStore = getSharedRateLimitStore,
    policyProvider: () => AiQuotaPolicy = getAiQuotaPolicy,
  ) {
    this.storeProvider = storeProvider;
    this.policyProvider = policyProvider;
  }

  acquireConcurrencySlot(subject: string): {
    allowed: boolean;
    retryAfterSeconds?: number;
    reason?: string;
    release: () => void;
  } {
    const policy = this.policyProvider();
    const userActive = this.activeBySubject.get(subject) ?? 0;

    if (userActive >= policy.maxConcurrentPerUser) {
      this.metrics.concurrencyRejectCount += 1;
      this.metrics.rateLimit429Count += 1;
      return {
        allowed: false,
        retryAfterSeconds: 5,
        reason: `You already have an AI request in progress (max ${policy.maxConcurrentPerUser} concurrent). Wait for it to finish before submitting another.`,
        release: () => {},
      };
    }

    if (this.activeGlobal >= policy.globalMaxConcurrent) {
      this.metrics.concurrencyRejectCount += 1;
      this.metrics.rateLimit429Count += 1;
      return {
        allowed: false,
        retryAfterSeconds: 8,
        reason: "AI capacity is momentarily saturated across active users. Please retry in a few seconds.",
        release: () => {},
      };
    }

    this.activeGlobal += 1;
    this.activeBySubject.set(subject, userActive + 1);

    let released = false;
    return {
      allowed: true,
      release: () => {
        if (released) return;
        released = true;
        this.activeGlobal = Math.max(0, this.activeGlobal - 1);
        const cur = this.activeBySubject.get(subject) ?? 0;
        if (cur <= 1) {
          this.activeBySubject.delete(subject);
        } else {
          this.activeBySubject.set(subject, cur - 1);
        }
      },
    };
  }

  async consumeDailyBudget(
    subject: string,
    options: { isResearchMode: boolean },
  ): Promise<{
    allowed: boolean;
    retryAfterSeconds?: number;
    reason?: string;
    remainingDailyAi: number;
    remainingDailyResearch: number;
  }> {
    const policy = this.policyProvider();
    const store = this.storeProvider();
    const dayKey = new Date().toISOString().slice(0, 10);
    const ttlMs = msUntilNextUtcMidnight();
    const retryAfterSeconds = Math.max(60, Math.ceil(ttlMs / 1000));

    const aiKey = `rl:daily-ai:${dayKey}:${subject}`;
    const aiBucket = await store.increment(aiKey, ttlMs);
    const remainingDailyAi = Math.max(0, policy.totalDailyRequestLimit - aiBucket.count);

    if (aiBucket.count > policy.totalDailyRequestLimit) {
      this.metrics.dailyQuotaRejectCount += 1;
      this.metrics.rateLimit429Count += 1;
      return {
        allowed: false,
        retryAfterSeconds,
        reason: `Daily AI request allowance (${policy.totalDailyRequestLimit} requests/day) reached. Resets at 00:00 UTC.`,
        remainingDailyAi: 0,
        remainingDailyResearch: 0,
      };
    }

    let remainingDailyResearch = policy.researchDailyLimit;
    if (options.isResearchMode) {
      const researchKey = `rl:daily-research:${dayKey}:${subject}`;
      const resBucket = await store.increment(researchKey, ttlMs);
      remainingDailyResearch = Math.max(0, policy.researchDailyLimit - resBucket.count);
      if (resBucket.count > policy.researchDailyLimit) {
        this.metrics.dailyQuotaRejectCount += 1;
        this.metrics.rateLimit429Count += 1;
        return {
          allowed: false,
          retryAfterSeconds,
          reason: `Daily live Web Research allowance (${policy.researchDailyLimit} research queries/day) reached. You can still use offline Knowledge Base modes.`,
          remainingDailyAi,
          remainingDailyResearch: 0,
        };
      }
    } else if (store.peek) {
      const peeked = await store.peek(`rl:daily-research:${dayKey}:${subject}`);
      if (peeked) {
        remainingDailyResearch = Math.max(0, policy.researchDailyLimit - peeked.count);
      }
    }

    return {
      allowed: true,
      remainingDailyAi,
      remainingDailyResearch,
    };
  }

  /**
   * Coalesces duplicate identical in-flight AI submissions (for example accidental double-clicks)
   * scoped strictly by subject + endpoint + payload SHA-256 hash.
   */
  coalesceInFlight<T>(
    subject: string,
    endpoint: string,
    payload: unknown,
    runner: () => Promise<T>,
  ): { promise: Promise<T>; deduplicated: boolean } {
    const hash = crypto
      .createHash("sha256")
      .update(JSON.stringify({ subject, endpoint, payload }))
      .digest("hex");
    const existing = this.inFlightDedup.get(hash);
    if (existing) {
      this.metrics.dedupHitCount += 1;
      return { promise: existing as Promise<T>, deduplicated: true };
    }
    const created = runner().finally(() => {
      this.inFlightDedup.delete(hash);
    });
    this.inFlightDedup.set(hash, created);
    return { promise: created, deduplicated: false };
  }

  recordRequestStart(endpoint: string, mode?: string): void {
    this.metrics.totalAiRequests += 1;
    this.metrics.byEndpoint[endpoint] = (this.metrics.byEndpoint[endpoint] ?? 0) + 1;
    if (mode) {
      this.metrics.byMode[mode] = (this.metrics.byMode[mode] ?? 0) + 1;
    }
  }

  recordRequestSuccess(latencyMs: number, inputTokens: number, outputTokens: number, cacheHit = false): void {
    this.metrics.latencySumMs += Math.max(0, latencyMs);
    this.metrics.latencySamples += 1;
    this.metrics.estimatedInputTokens += Math.max(0, inputTokens);
    this.metrics.estimatedOutputTokens += Math.max(0, outputTokens);
    if (cacheHit) this.metrics.cacheHitCount += 1;
  }

  recordUpstreamError(): void {
    this.metrics.upstreamErrorCount += 1;
  }

  recordRateLimitHit(): void {
    this.metrics.rateLimit429Count += 1;
  }

  recordProviderCall(provider: string, failed = false): void {
    this.metrics.providerCalls[provider] = (this.metrics.providerCalls[provider] ?? 0) + 1;
    if (failed) {
      this.metrics.providerErrors[provider] = (this.metrics.providerErrors[provider] ?? 0) + 1;
    }
  }

  async getQuotaStatusForSubject(subject: string): Promise<{
    dailyAiUsed: number;
    dailyAiLimit: number;
    dailyAiRemaining: number;
    dailyResearchUsed: number;
    dailyResearchLimit: number;
    dailyResearchRemaining: number;
    activeConcurrent: number;
    maxConcurrentPerUser: number;
  }> {
    const policy = this.policyProvider();
    const store = this.storeProvider();
    const dayKey = new Date().toISOString().slice(0, 10);

    const aiBucket = store.peek ? await store.peek(`rl:daily-ai:${dayKey}:${subject}`) : null;
    const researchBucket = store.peek ? await store.peek(`rl:daily-research:${dayKey}:${subject}`) : null;

    const dailyAiUsed = aiBucket?.count ?? 0;
    const dailyResearchUsed = researchBucket?.count ?? 0;

    return {
      dailyAiUsed,
      dailyAiLimit: policy.totalDailyRequestLimit,
      dailyAiRemaining: Math.max(0, policy.totalDailyRequestLimit - dailyAiUsed),
      dailyResearchUsed,
      dailyResearchLimit: policy.researchDailyLimit,
      dailyResearchRemaining: Math.max(0, policy.researchDailyLimit - dailyResearchUsed),
      activeConcurrent: this.activeBySubject.get(subject) ?? 0,
      maxConcurrentPerUser: policy.maxConcurrentPerUser,
    };
  }

  getMonitoringSnapshot() {
    const policy = this.policyProvider();
    const avgLatencyMs =
      this.metrics.latencySamples > 0
        ? Math.round(this.metrics.latencySumMs / this.metrics.latencySamples)
        : 0;
    return {
      startedAt: this.metrics.startedAt,
      storeMode: getRateLimitStoreMode(),
      policy,
      activeGlobalConcurrent: this.activeGlobal,
      activeSubjectCount: this.activeBySubject.size,
      totalAiRequests: this.metrics.totalAiRequests,
      byEndpoint: { ...this.metrics.byEndpoint },
      byMode: { ...this.metrics.byMode },
      rateLimit429Count: this.metrics.rateLimit429Count,
      concurrencyRejectCount: this.metrics.concurrencyRejectCount,
      dailyQuotaRejectCount: this.metrics.dailyQuotaRejectCount,
      upstreamErrorCount: this.metrics.upstreamErrorCount,
      dedupHitCount: this.metrics.dedupHitCount,
      cacheHitCount: this.metrics.cacheHitCount,
      estimatedInputTokens: this.metrics.estimatedInputTokens,
      estimatedOutputTokens: this.metrics.estimatedOutputTokens,
      avgLatencyMs,
      providerCalls: { ...this.metrics.providerCalls },
      providerErrors: { ...this.metrics.providerErrors },
    };
  }
}

export const aiQuotaMonitor = new AiConcurrencyAndQuotaManager();
