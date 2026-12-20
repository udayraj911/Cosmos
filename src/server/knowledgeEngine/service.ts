import type { GoogleGenAI } from "@google/genai";
import { classifyUpstreamError, withRetry } from "../diagnostics.ts";
import { withTimeout } from "../security.ts";
import { wrapUntrustedData } from "../validation.ts";
import { defaultSearchEngine, type LocalKnowledgeSearchEngine } from "./search.ts";
import { defaultKnowledgeStore, type KnowledgeBaseStore } from "./store.ts";
import {
  OFFLINE_NO_MATCH_MESSAGE,
  type KnowledgeEngineAnswerResult,
  type KnowledgeQaDifficulty,
  type KnowledgeQaMatch,
} from "./types.ts";

export interface KnowledgeEngineQuery {
  question: string;
  persona: "jarvis" | "ai_science";
  category?: string;
  difficulty?: KnowledgeQaDifficulty;
  systemInstructionBase: string;
  extraContextBlocks?: string[];
  ai?: GoogleGenAI | null;
  forceOffline?: boolean;
  maxOutputTokens?: number;
  requestId?: string;
  endpoint?: string;
  callGemini?: (args: {
    composedInput: string;
    systemInstruction: string;
    matches: KnowledgeQaMatch[];
  }) => Promise<string>;
}

// Circuit breaker so an invalid/missing API key is NOT retried repeatedly on every message
let invalidKeyBreakerUntil = 0;
let invalidKeySignature = "";

export function isGeminiKeyConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== "MY_GEMINI_API_KEY");
}

function getKeySignature(): string {
  const key = process.env.GEMINI_API_KEY?.trim() ?? "";
  return key.length > 0 ? `${key.slice(0, 4)}:${key.length}` : "none";
}

export function resetGeminiCircuitBreaker(): void {
  invalidKeyBreakerUntil = 0;
  invalidKeySignature = "";
}

function tripInvalidKeyBreaker(): void {
  invalidKeySignature = getKeySignature();
  invalidKeyBreakerUntil = Date.now() + 10 * 60_000; // 10 min pause for invalid key
}

export function isInvalidKeyBreakerOpen(): boolean {
  if (invalidKeySignature !== getKeySignature()) {
    resetGeminiCircuitBreaker();
    return false;
  }
  return Date.now() < invalidKeyBreakerUntil;
}

export function noteGeminiError(error: unknown) {
  const classified = classifyUpstreamError(error, "gemini");
  if (classified.code === "PROVIDER_AUTH_ERROR") {
    tripInvalidKeyBreaker();
  }
  return classified;
}

export function formatVerifiedQaContextBlock(matches: KnowledgeQaMatch[]): string {
  if (matches.length === 0) return "";
  const lines = matches.slice(0, 4).map((m, idx) => {
    const r = m.record;
    const sources =
      r.source.length > 0
        ? r.source.map((s) => (s.url ? `${s.name} (${s.url})` : s.name)).join("; ")
        : "COSMOS Curated Knowledge Base";
    return [
      `[RECORD ${idx + 1} | ID: ${r.id} | Match: ${m.strength.toUpperCase()} | Verified: ${r.verified ? "yes" : "unverified"} | Category: ${r.category} > ${r.subcategory} | Difficulty: ${r.difficulty}]`,
      `Question: ${r.question}`,
      `Authoritative Answer: ${r.answer}`,
      `Sources: ${sources}`,
    ].join("\n");
  });

  return [
    "<verified_knowledge_base>",
    "The following verified records from the permanent COSMOS Knowledge Base are your PRIMARY authoritative reference.",
    "Rules:",
    "1. Do NOT contradict any verified record's core facts, definitions, equations, or numerical values.",
    "2. If a STRONG match is present, anchor your answer directly on its Authoritative Answer. You may clarify, give an extra example, or tailor phrasing to the user's level, but clearly distinguish any extra commentary from the verified answer.",
    "3. Never invent citations, URLs, or claim unverified facts are verified.",
    "",
    lines.join("\n\n---\n\n"),
    "</verified_knowledge_base>",
  ].join("\n");
}

function formatOfflineRecordAnswer(match: KnowledgeQaMatch, persona: "jarvis" | "ai_science"): string {
  const r = match.record;
  const sourceNames = r.source.map((s) => s.name).filter(Boolean);
  const lines: string[] = [];

  if (persona === "jarvis" && match.strength === "partial") {
    lines.push(`Commander, here is the closest verified entry from the offline COSMOS Knowledge Base ("${r.question}"):`);
  } else if (persona === "ai_science" && match.strength === "partial") {
    lines.push(`Closest verified offline reference ("${r.question}"):`);
  }

  lines.push(r.answer);

  if (r.relatedConcepts.length > 0) {
    lines.push(`\nRelated concepts: ${r.relatedConcepts.slice(0, 6).join(", ")}.`);
  }
  if (sourceNames.length > 0) {
    lines.push(`Reference: ${sourceNames.join(" · ")} (${r.id}).`);
  }
  return lines.join("\n");
}

export class CosmosKnowledgeEngine {
  private readonly store: KnowledgeBaseStore;
  private readonly searchEngine: LocalKnowledgeSearchEngine;

  constructor(
    store: KnowledgeBaseStore = defaultKnowledgeStore,
    searchEngine: LocalKnowledgeSearchEngine = defaultSearchEngine,
  ) {
    this.store = store;
    this.searchEngine = searchEngine;
  }

  public searchLocal(
    query: string,
    options?: { category?: string; difficulty?: KnowledgeQaDifficulty; limit?: number },
  ) {
    return this.searchEngine.search(query, options);
  }

  public getStats() {
    const manifest = this.store.getManifest();
    const duplicates = this.store.detectDuplicates();
    return {
      ...manifest,
      duplicateCount: duplicates.length,
    };
  }

  public async answerQuestion(query: KnowledgeEngineQuery): Promise<KnowledgeEngineAnswerResult> {
    const searchRes = this.searchEngine.search(query.question, {
      category: query.category,
      difficulty: query.difficulty,
      limit: 4,
    });

    const topMatch = searchRes.topMatch;
    const matchStrength = searchRes.strength;
    const supportingRecords = searchRes.matches.map((m) => ({
      id: m.record.id,
      question: m.record.question,
      category: m.record.category,
      difficulty: m.record.difficulty,
      verified: m.record.verified,
      source: m.record.source,
      score: m.score,
    }));

    const matchedRecordSummary = topMatch
      ? {
          id: topMatch.record.id,
          question: topMatch.record.question,
          category: topMatch.record.category,
          subcategory: topMatch.record.subcategory,
          difficulty: topMatch.record.difficulty,
          verified: topMatch.record.verified,
          source: topMatch.record.source,
          score: topMatch.score,
        }
      : undefined;

    const keyConfigured = !query.forceOffline && isGeminiKeyConfigured() && !isInvalidKeyBreakerOpen();
    const canCallGemini = keyConfigured && (Boolean(query.callGemini) || Boolean(query.ai));

    // Offline / unavailable Gemini fast path — zero retry spam
    if (!canCallGemini) {
      if (topMatch && (matchStrength === "strong" || matchStrength === "partial")) {
        return {
          text: formatOfflineRecordAnswer(topMatch, query.persona),
          source: "offline_knowledge_base",
          matchStrength,
          usedOfflineFallback: true,
          geminiAvailable: false,
          geminiErrorCode: isInvalidKeyBreakerOpen() ? "PROVIDER_AUTH_ERROR" : "API_KEY_UNCONFIGURED",
          matchedRecord: matchedRecordSummary,
          supportingRecords,
          datasetVersion: searchRes.datasetVersion,
        };
      }

      return {
        text: OFFLINE_NO_MATCH_MESSAGE,
        source: "offline_fallback",
        matchStrength: "none",
        usedOfflineFallback: true,
        geminiAvailable: false,
        geminiErrorCode: isInvalidKeyBreakerOpen() ? "PROVIDER_AUTH_ERROR" : "API_KEY_UNCONFIGURED",
        supportingRecords: [],
        datasetVersion: searchRes.datasetVersion,
      };
    }

    // Build KB-first prompt (inject only top relevant records — never all 2,000!)
    const sections: string[] = [];
    const kbBlock = formatVerifiedQaContextBlock(searchRes.matches);
    if (kbBlock) {
      sections.push(kbBlock);
    }
    if (query.extraContextBlocks?.length) {
      for (const block of query.extraContextBlocks) {
        if (block.trim()) sections.push(block);
      }
    }
    sections.push(wrapUntrustedData("user_message", query.question));
    const composedInput = sections.join("\n\n");

    const kbPriorityRule =
      matchStrength === "strong"
        ? "\n\nCRITICAL KNOWLEDGE PRIORITY: A verified COSMOS Knowledge Base record strongly matches this question. Use its Authoritative Answer as your factual foundation. You may polish wording, add an intuitive example, or tailor clarity, but NEVER contradict it. Label any extra nuance beyond the verified answer as 'Additional context:'."
        : matchStrength === "partial"
          ? "\n\nCRITICAL KNOWLEDGE PRIORITY: Relevant verified COSMOS Knowledge Base records are included. Use them as primary reference without contradicting their facts, and clearly distinguish any extra explanation not covered by those records."
          : "\n\nNo verified offline COSMOS Knowledge Base record matched this query directly. Answer from general scientific knowledge responsibly without claiming your answer comes from the verified COSMOS Knowledge Base, and do not invent citations.";

    const systemInstruction = `${query.systemInstructionBase}${kbPriorityRule}`;

    try {
      let generatedText = "";
      if (query.callGemini) {
        generatedText = await query.callGemini({
          composedInput,
          systemInstruction,
          matches: searchRes.matches,
        });
      } else if (query.ai) {
        const aiClient = query.ai;
        const interaction = await withRetry(
          () =>
            withTimeout(
              aiClient.interactions.create({
                model: "gemini-helium",
                input: composedInput,
                system_instruction: systemInstruction,
                generation_config: { thinking_level: "low" },
                store: false,
              }),
              35_000,
              "COSMOS Knowledge Engine Gemini request",
            ),
          {
            maxAttempts: 2,
            provider: "gemini",
            requestId: query.requestId,
            endpoint: query.endpoint ?? "knowledge-engine",
          },
        );
        generatedText = typeof interaction.output_text === "string" ? interaction.output_text.trim() : "";
      }

      if (!generatedText) {
        throw new Error("Empty response from Gemini");
      }

      return {
        text: generatedText.slice(0, 12_000),
        source: searchRes.matches.length > 0 ? "knowledge_base_gemini" : "gemini_general",
        matchStrength,
        usedOfflineFallback: false,
        geminiAvailable: true,
        matchedRecord: matchedRecordSummary,
        supportingRecords,
        datasetVersion: searchRes.datasetVersion,
      };
    } catch (error: unknown) {
      const classified = noteGeminiError(error);

      if (topMatch && (matchStrength === "strong" || matchStrength === "partial")) {
        return {
          text: formatOfflineRecordAnswer(topMatch, query.persona),
          source: "offline_knowledge_base",
          matchStrength,
          usedOfflineFallback: true,
          geminiAvailable: false,
          geminiErrorCode: classified.code,
          matchedRecord: matchedRecordSummary,
          supportingRecords,
          datasetVersion: searchRes.datasetVersion,
        };
      }

      return {
        text: OFFLINE_NO_MATCH_MESSAGE,
        source: "offline_fallback",
        matchStrength: "none",
        usedOfflineFallback: true,
        geminiAvailable: false,
        geminiErrorCode: classified.code,
        supportingRecords: [],
        datasetVersion: searchRes.datasetVersion,
      };
    }
  }
}

export const cosmosKnowledgeEngine = new CosmosKnowledgeEngine();
