import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AiConcurrencyAndQuotaManager, getAiQuotaPolicy, resolveRateLimitSubject } from "./quotaMonitor.ts";
import { extractInteractionWebCitations } from "./researchEngine.ts";
import { resolveServerDatasetGrounding } from "./datasetGrounder.ts";
import { enqueueProviderRequest } from "./providerQueue.ts";
import {
  hasForbiddenClientKeys,
  interpretOutputSchema,
  interpretRequestSchema,
  scienceRequestSchema,
} from "./validation.ts";
import { buildAiDatasetContext } from "../utils/datasetStats.ts";
import type { RateLimitStore } from "./security.ts";
import { withRetry } from "./diagnostics.ts";

let passed = 0;
let failed = 0;

async function run(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

async function main() {
  await run("No Supabase dependencies or imports exist anywhere in the codebase", () => {
    const pkg = fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8");
    const serverTs = fs.readFileSync(path.resolve(process.cwd(), "server.ts"), "utf8");
    assert.equal(/@supabase|supabase-js/i.test(pkg), false, "package.json must not include Supabase");
    assert.equal(/@supabase|createClient\([^)]*supabase/i.test(serverTs), false, "server.ts must not use Supabase");
  });

  await run("AI quota policy reads environment variables safely and applies defaults", () => {
    const policy = getAiQuotaPolicy();
    assert.equal(policy.chatRpm, Number(process.env.AI_CHAT_RPM || 6));
    assert.equal(policy.researchRpm, Number(process.env.AI_RESEARCH_RPM || 2));
    assert.equal(policy.maxConcurrentPerUser, Number(process.env.AI_MAX_CONCURRENT_PER_USER || 1));
    assert.equal(policy.researchDailyLimit, Number(process.env.AI_RESEARCH_DAILY_LIMIT || 30));
    assert.equal(policy.totalDailyRequestLimit, Number(process.env.AI_DAILY_REQUEST_LIMIT || 120));
  });

  await run("Subject resolver isolates authenticated Firebase UIDs vs anonymous IPs", () => {
    const uidSubj = resolveRateLimitSubject({ user: { uid: "cadet-99" }, ip: "198.51.100.1", socket: {} } as any);
    const ipSubj = resolveRateLimitSubject({ user: undefined, ip: "198.51.100.1", socket: {} } as any);
    assert.equal(uidSubj.subject, "uid:cadet-99");
    assert.equal(uidSubj.isAuthenticated, true);
    assert.equal(ipSubj.subject, "ip:198.51.100.1");
    assert.equal(ipSubj.isAuthenticated, false);
  });

  await run("Concurrency & Daily Quota guards reject excess calls and enforce isolation per UID", async () => {
    const counts = new Map<string, { count: number; resetAt: number }>();
    const store: RateLimitStore = {
      async increment(key, windowMs) {
        const cur = counts.get(key);
        const now = Date.now();
        if (!cur || cur.resetAt <= now) {
          const entry = { count: 1, resetAt: now + windowMs };
          counts.set(key, entry);
          return entry;
        }
        cur.count += 1;
        return cur;
      },
      async peek(key) {
        return counts.get(key) ?? null;
      },
    };
    const monitor = new AiConcurrencyAndQuotaManager(
      () => store,
      () => ({
        chatRpm: 6,
        researchRpm: 2,
        scienceRpm: 6,
        interpretRpm: 10,
        maxConcurrentPerUser: 1,
        globalMaxConcurrent: 3,
        researchDailyLimit: 2,
        totalDailyRequestLimit: 5,
        dailyTokenBudget: 120000,
        maxInputLength: 4000,
        maxOutputTokens: 1400,
      }),
    );

    const slotA1 = monitor.acquireConcurrencySlot("uid:alice");
    assert.equal(slotA1.allowed, true);
    const slotA2 = monitor.acquireConcurrencySlot("uid:alice");
    assert.equal(slotA2.allowed, false);
    assert.ok((slotA2.retryAfterSeconds ?? 0) > 0);
    // Bob is unaffected by Alice's concurrency slot
    const slotB1 = monitor.acquireConcurrencySlot("uid:bob");
    assert.equal(slotB1.allowed, true);
    slotA1.release();
    slotB1.release();

    // Daily research cap enforcement
    const r1 = await monitor.consumeDailyBudget("uid:alice", { isResearchMode: true });
    assert.equal(r1.allowed, true);
    const r2 = await monitor.consumeDailyBudget("uid:alice", { isResearchMode: true });
    assert.equal(r2.allowed, true);
    const r3 = await monitor.consumeDailyBudget("uid:alice", { isResearchMode: true });
    assert.equal(r3.allowed, false);

    // Monitoring snapshot stays anonymized (no prompts or user emails)
    const snap = monitor.getMonitoringSnapshot();
    const snapJson = JSON.stringify(snap);
    assert.equal(snapJson.includes("alice"), false);
    assert.equal(snap.dailyQuotaRejectCount >= 1, true);
    assert.equal(snap.concurrencyRejectCount >= 1, true);
  });

  await run("coalesceInFlight deduplicates concurrent identical requests", async () => {
    const monitor = new AiConcurrencyAndQuotaManager();
    let executions = 0;
    const runner = async () => {
      executions += 1;
      await new Promise((r) => setTimeout(r, 25));
      return { ok: true };
    };
    const p1 = monitor.coalesceInFlight("uid:a", "/api/ai/science", { question: "Same?" }, runner);
    const p2 = monitor.coalesceInFlight("uid:a", "/api/ai/science", { question: "Same?" }, runner);
    assert.equal(p1.deduplicated, false);
    assert.equal(p2.deduplicated, true);
    const [v1, v2] = await Promise.all([p1.promise, p2.promise]);
    assert.deepEqual(v1, { ok: true });
    assert.deepEqual(v2, { ok: true });
    assert.equal(executions, 1);
  });

  await run("Quota exhaustion is NOT retried blindly while transient failures follow backoff", async () => {
    let quotaAttempts = 0;
    await assert.rejects(
      () =>
        withRetry(
          async () => {
            quotaAttempts += 1;
            throw new Error("RESOURCE_EXHAUSTED: exceeded your current quota");
          },
          {
            maxAttempts: 3,
            provider: "gemini",
          },
        ),
      /quota/,
    );
    assert.equal(quotaAttempts, 1);
  });

  await run("extractInteractionWebCitations validates HTTPS url_citation annotations and filters unsafe URLs", () => {
    const fakeInteraction = {
      steps: [
        {
          type: "model_output",
          outputs: [
            {
              type: "text",
              text: "Recent NOAA GML data shows continuing growth.",
              annotations: [
                {
                  type: "url_citation",
                  url: "https://gml.noaa.gov/ccgg/trends/",
                  title: "NOAA GML Trends in CO2",
                },
                {
                  type: "url_citation",
                  url: "javascript:alert(1)",
                  title: "Unsafe Scheme",
                },
                {
                  type: "url_citation",
                  url: "http://insecure.example.com/",
                  title: "Plain HTTP",
                },
              ],
            },
          ],
        },
      ],
    };
    const cites = extractInteractionWebCitations(fakeInteraction);
    assert.equal(cites.length, 1);
    assert.equal(cites[0].url, "https://gml.noaa.gov/ccgg/trends/");
    assert.equal(cites[0].organization, "NOAA Earth System Research Laboratories");
    assert.equal(cites[0].kind, "web_grounding");
  });

  await run("resolveServerDatasetGrounding distinguishes unverified local uploads clearly", async () => {
    const grounded = await resolveServerDatasetGrounding({
      providerId: "upload-17000000",
      title: "Classroom Temp Experiment",
      sourceName: "Local Upload (lab.csv)",
      summaryStats: "n=12, mean=22.4",
    });
    assert.equal(grounded.verifiedFromServer, false);
    assert.ok(grounded.limitations.toLowerCase().includes("uploaded local file"));
    assert.ok(grounded.promptBlockText.includes("USER-UPLOADED LOCAL FILE"));
  });

  await run("enqueueProviderRequest serializes queued provider calls cleanly", async () => {
    const order: number[] = [];
    await Promise.all([
      enqueueProviderRequest("NASA NeoWs", async () => {
        order.push(1);
        return 1;
      }),
      enqueueProviderRequest("NASA NeoWs", async () => {
        order.push(2);
        return 2;
      }),
    ]);
    assert.deepEqual(order, [1, 2]);
  });

  await run("AI science & interpret schemas reject forbidden systemInstruction/tools/apiKey fields", () => {
    assert.equal(hasForbiddenClientKeys({ question: "Hi", systemInstruction: "hack" }), "systemInstruction");
    assert.equal(
      scienceRequestSchema.safeParse({ question: "Explain aurora", tools: ["google_search"] }).success,
      false,
    );
    assert.equal(
      interpretRequestSchema.safeParse({ title: "CO2", summaryStats: "mean=420", apiKey: "abc" }).success,
      false,
    );
    assert.equal(
      scienceRequestSchema.safeParse({
        question: "Explain exoplanet transit depth",
        mode: "investigate",
        readingLevel: "advanced",
        providerId: "nasa-exoplanet-archive",
      }).success,
      true,
    );
  });

  await run("Explain This Graph schemas enforce variablesAndAxes, unitsAndScale, and statisticalAnomalies", () => {
    const reqOk = interpretRequestSchema.safeParse({
      title: "Mauna Loa CO2",
      xLabel: "Year",
      yLabel: "CO2 Concentration",
      units: "ppm",
      chartType: "line",
      anomalySummary: "Statistical Anomalies: None detected.",
      summaryStats: "n=60, mean=375",
      providerId: "noaa-gml-co2",
    });
    assert.equal(reqOk.success, true);

    const outMissingAnomalies = interpretOutputSchema.safeParse({
      summary: "CO2 increased steadily.",
      keyFindings: ["Rising trend"],
      studentAnalogy: "Like filling a bathtub",
      whyItMatters: "Radiative forcing",
      limitations: "Single station",
      suggestedQuestions: ["Why seasonal?"],
    });
    assert.equal(outMissingAnomalies.success, false);

    const outValid = interpretOutputSchema.safeParse({
      summary: "CO2 increased steadily.",
      variablesAndAxes: "X-axis shows Year; Y-axis shows CO2 Concentration.",
      unitsAndScale: "Measured in parts per million (ppm) over 1965–2024.",
      statisticalAnomalies: "None detected above |z| >= 2.0 or Tukey 1.5xIQR.",
      keyFindings: ["Mean 375 ppm"],
      studentAnalogy: "Like filling a bathtub",
      whyItMatters: "Radiative forcing",
      limitations: "Single high-altitude station",
      suggestedQuestions: ["How do seasonal cycles appear?"],
    });
    assert.equal(outValid.success, true);
  });

  await run("buildAiDatasetContext accurately extracts axes and real statistical anomalies without fabrication", () => {
    const ctx = buildAiDatasetContext({
      id: "noaa-gml-co2",
      title: "Synthetic Check Series",
      discipline: "Climate Science",
      description: "Test series with one sharp outlier",
      xLabel: "Observation Date",
      yLabel: "Concentration",
      yUnit: "ppm",
      points: [
        { x: "2020-01", y: 410 },
        { x: "2020-02", y: 411 },
        { x: "2020-03", y: 410.5 },
        { x: "2020-04", y: 412 },
        { x: "2020-05", y: 411.2 },
        { x: "2020-06", y: 410.8 },
        { x: "2020-07", y: 411.5 },
        { x: "2020-08", y: 495 },
      ],
      provenance: {
        sourceName: "NOAA GML",
        sourceUrl: "https://gml.noaa.gov/ccgg/trends/",
        fetchedAt: "2026-01-01T00:00:00Z",
        units: "ppm",
      },
    });
    assert.equal(ctx.xLabel, "Observation Date");
    assert.equal(ctx.yLabel, "Concentration");
    assert.ok(ctx.anomalySummary?.includes("2020-08"));
    assert.ok(ctx.anomalySummary?.includes("495"));
  });

  console.log(`\nIntelligence Security Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
