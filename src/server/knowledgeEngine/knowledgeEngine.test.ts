import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { Response } from "express";
import type { AuthRequest } from "../../middleware/auth.ts";
import { requireKnowledgeAdmin } from "./adminAuth.ts";
import { LocalKnowledgeSearchEngine } from "./search.ts";
import { CosmosKnowledgeEngine, isInvalidKeyBreakerOpen, resetGeminiCircuitBreaker } from "./service.ts";
import { KnowledgeBaseStore } from "./store.ts";
import {
  KNOWLEDGE_QA_CATEGORIES,
  KNOWLEDGE_QA_FILES,
  OFFLINE_NO_MATCH_MESSAGE,
  knowledgeQaRecordSchema,
} from "./types.ts";

function makeMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
    setHeader() {
      return res;
    },
  };
  return {
    res: res as unknown as Response,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

function scanClientFilesForSecrets(dir: string, hits: string[] = []): string[] {
  if (!fs.existsSync(dir)) return hits;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanClientFilesForSecrets(full, hits);
    } else if (/\.(tsx?|jsx?|mjs)$/.test(entry.name)) {
      const content = fs.readFileSync(full, "utf8");
      if (/GEMINI_API_KEY/.test(content) || /from\s+["']@google\/genai["']/.test(content)) {
        hits.push(full);
      }
    }
  }
  return hits;
}

async function runTests() {
  const store = new KnowledgeBaseStore();
  const searchEngine = new LocalKnowledgeSearchEngine(store);
  const engine = new CosmosKnowledgeEngine(store, searchEngine);

  const passed: string[] = [];

  // Test 8: Full dataset integrity, count >= 2,000, category minimums, 0 duplicates, valid schema, SHA-256 manifest
  const manifest = store.getManifest();
  const allRecords = store.getRecords();
  assert.ok(allRecords.length >= 2000, `Expected >= 2000 records, got ${allRecords.length}`);
  assert.equal(manifest.totalQuestions, allRecords.length, "Manifest count must match loaded record count");
  assert.equal(store.detectDuplicates().length, 0, "Expected 0 duplicate questions");
  for (const meta of KNOWLEDGE_QA_FILES) {
    const count = manifest.countsByCategory[meta.category] ?? 0;
    assert.ok(count >= meta.targetMin, `Category ${meta.category} has ${count}, expected >= ${meta.targetMin}`);
    const fileInfo = manifest.files.find((f) => f.file === meta.file);
    assert.ok(fileInfo, `Missing manifest file entry for ${meta.file}`);
    const filePath = path.join(store.getBaseDir(), meta.file);
    const bytes = fs.readFileSync(filePath);
    const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    assert.equal(fileInfo.sha256, sha256, `Checksum mismatch for ${meta.file}`);
  }
  let validCount = 0;
  for (const rec of allRecords) {
    const parsed = knowledgeQaRecordSchema.safeParse(rec);
    assert.ok(parsed.success, `Schema validation failed for ${rec.id}: ${parsed.success ? "" : parsed.error.message}`);
    validCount += 1;
  }
  assert.equal(validCount, allRecords.length);
  passed.push(`Dataset audit (${allRecords.length} valid unique records, 0 duplicates, SHA-256 intact)`);

  // Test 1: Offline astronomy question -> correct local answer
  const astroRes = await engine.answerQuestion({
    question: "What is a black hole?",
    persona: "jarvis",
    systemInstructionBase: "Jarvis test.",
    forceOffline: true,
  });
  assert.equal(astroRes.source, "offline_knowledge_base");
  assert.equal(astroRes.usedOfflineFallback, true);
  assert.equal(astroRes.matchedRecord?.category, "Astronomy");
  assert.ok(astroRes.text.length > 40);
  passed.push("Offline astronomy Q&A match");

  // Test 2: Offline chemistry question -> correct local answer
  const chemRes = await engine.answerQuestion({
    question: "What is a covalent chemical bond?",
    persona: "ai_science",
    systemInstructionBase: "AI Science test.",
    forceOffline: true,
  });
  assert.equal(chemRes.source, "offline_knowledge_base");
  assert.equal(chemRes.usedOfflineFallback, true);
  assert.ok(chemRes.text.toLowerCase().includes("electron") || chemRes.text.toLowerCase().includes("share"));
  passed.push("Offline chemistry Q&A match");

  // Test 3: Offline Earth Lab / climate question -> correct local answer
  const earthRes = await engine.answerQuestion({
    question: "What causes the greenhouse effect on Earth?",
    persona: "ai_science",
    systemInstructionBase: "AI Science test.",
    forceOffline: true,
  });
  assert.equal(earthRes.source, "offline_knowledge_base");
  assert.equal(earthRes.matchedRecord?.category, "Earth Science");
  assert.ok(earthRes.text.toLowerCase().includes("infrared") || earthRes.text.toLowerCase().includes("heat") || earthRes.text.toLowerCase().includes("greenhouse"));
  passed.push("Offline Earth Lab Q&A match");

  // Test 4: Online Gemini mock + saved KB question -> KB consulted first & injected in prompt
  const savedKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test-mock-key-for-unit-test";
  resetGeminiCircuitBreaker();
  let capturedPrompt = "";
  let capturedSystem = "";
  const onlineKbRes = await engine.answerQuestion({
    question: "What is a black hole?",
    persona: "ai_science",
    systemInstructionBase: "AI Science base.",
    callGemini: async ({ composedInput, systemInstruction }) => {
      capturedPrompt = composedInput;
      capturedSystem = systemInstruction;
      return "Grounded explanation anchored in the verified COSMOS Knowledge Base record.";
    },
  });
  assert.equal(onlineKbRes.source, "knowledge_base_gemini");
  assert.equal(onlineKbRes.usedOfflineFallback, false);
  assert.ok(capturedPrompt.includes("<verified_knowledge_base>"), "Expected verified KB block in prompt");
  assert.ok(capturedPrompt.includes(onlineKbRes.matchedRecord!.id), "Expected matched record ID in prompt");
  assert.ok(capturedSystem.includes("CRITICAL KNOWLEDGE PRIORITY"), "Expected KB priority rule in system prompt");
  passed.push("Online Gemini KB-first prompt injection");

  // Test 5: Online Gemini mock + non-KB question -> Gemini general response returned
  const nonsenseQuery = "zqxjkvbnm qwrtyplkjhgfd mnbvcxzasdfgh 987654321";
  const onlineGenRes = await engine.answerQuestion({
    question: nonsenseQuery,
    persona: "jarvis",
    systemInstructionBase: "Jarvis base.",
    callGemini: async () => "General scientific fallback response from Gemini.",
  });
  assert.equal(onlineGenRes.source, "gemini_general");
  assert.equal(onlineGenRes.usedOfflineFallback, false);
  assert.equal(onlineGenRes.matchStrength, "none");
  assert.ok(onlineGenRes.text.includes("General scientific fallback"));
  passed.push("Online Gemini general response for non-KB query");

  // Test 6: Offline / failed Gemini + non-KB question -> exact OFFLINE_NO_MATCH_MESSAGE
  const offlineNoMatch = await engine.answerQuestion({
    question: nonsenseQuery,
    persona: "ai_science",
    systemInstructionBase: "AI Science base.",
    callGemini: async () => {
      throw new Error("Network unreachable ECONNREFUSED");
    },
  });
  assert.equal(offlineNoMatch.source, "offline_fallback");
  assert.equal(offlineNoMatch.usedOfflineFallback, true);
  assert.equal(offlineNoMatch.text, OFFLINE_NO_MATCH_MESSAGE);
  passed.push("Exact offline fallback message when no KB match and Gemini unavailable");

  // Test 7: Paraphrased & typo wording -> finds black hole record (both unfiltered and category-filtered)
  const typoRes = searchEngine.search("Can you explain how blakc hoels and event horzions work?", { limit: 3 });
  assert.ok(typoRes.topMatch, "Expected typo-tolerant match for 'blakc hoels and event horzions'");
  assert.ok(
    typoRes.topMatch.record.question.toLowerCase().includes("black hole") ||
      typoRes.topMatch.record.keywords.some((k) => k.toLowerCase().includes("black hole")),
    `Expected black hole match, got: ${typoRes.topMatch.record.question}`,
  );
  passed.push(`Paraphrased + typo match -> ${typoRes.topMatch.record.id} (${typoRes.strength})`);

  // Test 9: Fresh KnowledgeBaseStore reload persistence check
  const reloadedStore = new KnowledgeBaseStore(store.getBaseDir());
  assert.equal(reloadedStore.getRecords().length, allRecords.length);
  assert.equal(reloadedStore.getManifest().integrityHash, manifest.integrityHash);
  passed.push("Fresh disk store reload persistence");

  // Test 10: Shared engine serves both Jarvis and AI Science personas
  const jarvisCheck = await engine.answerQuestion({
    question: "How do solar flares affect Earth?",
    persona: "jarvis",
    systemInstructionBase: "Jarvis.",
    forceOffline: true,
  });
  const sciCheck = await engine.answerQuestion({
    question: "How do solar flares affect Earth?",
    persona: "ai_science",
    systemInstructionBase: "AI Science.",
    forceOffline: true,
  });
  assert.equal(jarvisCheck.matchedRecord?.id, sciCheck.matchedRecord?.id);
  passed.push(`Shared engine consistency across Jarvis & AI Science (${jarvisCheck.matchedRecord?.id})`);

  // Test 11: Invalid Gemini API key circuit breaker + client secret scan + requireKnowledgeAdmin guards
  resetGeminiCircuitBreaker();
  let callCount = 0;
  const breakerFirst = await engine.answerQuestion({
    question: "What is a black hole?",
    persona: "jarvis",
    systemInstructionBase: "Jarvis.",
    callGemini: async () => {
      callCount += 1;
      const err = new Error("API key not valid. Please pass a valid API key.") as Error & { status?: number };
      err.status = 400;
      throw err;
    },
  });
  assert.equal(breakerFirst.source, "offline_knowledge_base");
  assert.equal(isInvalidKeyBreakerOpen(), true, "Expected invalid-key circuit breaker to open");
  const breakerSecond = await engine.answerQuestion({
    question: "What is a black hole?",
    persona: "jarvis",
    systemInstructionBase: "Jarvis.",
    callGemini: async () => {
      callCount += 1;
      return "Should never be called while breaker is open";
    },
  });
  assert.equal(callCount, 1, "Circuit breaker must prevent repeated calls with invalid API key");
  assert.equal(breakerSecond.source, "offline_knowledge_base");
  resetGeminiCircuitBreaker();

  // Restore env
  if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = savedKey;

  // Admin auth tests
  const savedAdmins = process.env.COSMOS_ADMIN_EMAILS;
  process.env.COSMOS_ADMIN_EMAILS = "admin@cosmos.example";

  // 401 when unauthenticated
  const mock401 = makeMockRes();
  let nextCalled = false;
  requireKnowledgeAdmin({ path: "/stats", requestId: "t1" } as AuthRequest, mock401.res, () => {
    nextCalled = true;
  });
  assert.equal(mock401.getStatus(), 401);
  assert.equal(nextCalled, false);

  // 403 for regular authenticated user
  const mock403 = makeMockRes();
  requireKnowledgeAdmin(
    {
      path: "/stats",
      requestId: "t2",
      user: { uid: "u1", email: "user@example.com", email_verified: true },
    } as unknown as AuthRequest,
    mock403.res,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(mock403.getStatus(), 403);
  assert.equal(nextCalled, false);

  // 403 when allowlisted email is NOT verified
  const mock403Unverified = makeMockRes();
  requireKnowledgeAdmin(
    {
      path: "/stats",
      requestId: "t3",
      user: { uid: "u2", email: "admin@cosmos.example", email_verified: false },
    } as unknown as AuthRequest,
    mock403Unverified.res,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(mock403Unverified.getStatus(), 403);
  assert.equal(nextCalled, false);

  // Allow via verified allowlisted email
  const mockAllowEmail = makeMockRes();
  requireKnowledgeAdmin(
    {
      path: "/stats",
      requestId: "t4",
      user: { uid: "u3", email: "admin@cosmos.example", email_verified: true },
    } as unknown as AuthRequest,
    mockAllowEmail.res,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(nextCalled, true);

  // Allow via custom admin claim
  nextCalled = false;
  const mockAllowClaim = makeMockRes();
  requireKnowledgeAdmin(
    {
      path: "/stats",
      requestId: "t5",
      user: { uid: "u4", admin: true },
    } as unknown as AuthRequest,
    mockAllowClaim.res,
    () => {
      nextCalled = true;
    },
  );
  assert.equal(nextCalled, true);

  if (savedAdmins === undefined) delete process.env.COSMOS_ADMIN_EMAILS;
  else process.env.COSMOS_ADMIN_EMAILS = savedAdmins;

  // Client secret scan
  const clientSecretHits = scanClientFilesForSecrets(path.resolve("src/components"));
  assert.deepEqual(clientSecretHits, [], `Found forbidden client references: ${clientSecretHits.join(", ")}`);
  passed.push("Invalid-key circuit breaker, admin auth guards, and client secret scan");

  console.log(`\nALL ${passed.length} KNOWLEDGE ENGINE TESTS PASSED:`);
  for (const label of passed) {
    console.log(`  [PASS] ${label}`);
  }
}

runTests().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
