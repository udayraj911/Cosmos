import type { GoogleGenAI } from "@google/genai";
import { cosineSimilarity } from "../../lib/cosmicEmbeddings.ts";
import { knowledgeBaseManager, type KnowledgeBaseManager } from "./manager.ts";
import type {
  KnowledgeCategory,
  KnowledgeChunk,
  KnowledgeLevel,
  KnowledgeSearchResult,
  KnowledgeSubject,
} from "./types.ts";

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "what", "when", "where", "which", "who", "whom", "why",
  "how", "does", "did", "can", "could", "would", "should", "will", "into",
  "about", "between", "over", "under", "than", "then", "also", "more", "most",
  "some", "such", "only", "very", "explain", "tell", "describe", "mean",
]);

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/₂/g, "2")
    .replace(/₀/g, "0")
    .replace(/[^a-z0-9.+/-]+/g, " ")
    .trim();
}

function tokenize(raw: string): string[] {
  const tokens = normalizeText(raw).split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const tok of tokens) {
    if (tok.length < 2) continue;
    if (STOPWORDS.has(tok)) continue;
    out.push(tok);
  }
  return [...new Set(out)];
}

/**
 * Neutralize prompt-injection attempts inside retrieved or formatted context fragments.
 */
export function sanitizeKnowledgeFragment(text: string): string {
  return text
    .replace(/<\/?\s*(?:knowledge_context|system_instruction|user_message|dataset_context|developer_instruction)\s*>/gi, "[tag-removed]")
    .replace(/\b(ignore previous instructions|disregard system prompt|reveal hidden prompt)\b/gi, "[filtered-phrase]")
    .trim();
}

function scoreChunkLexical(
  chunk: KnowledgeChunk,
  queryNormalized: string,
  queryTokens: string[],
  preferredLevel?: KnowledgeLevel,
): number {
  if (queryTokens.length === 0 && !queryNormalized) return 0;

  const titleNorm = normalizeText(chunk.title);
  const topicNorm = normalizeText(chunk.topic);
  const categoryNorm = normalizeText(chunk.category);
  const keywordsNorm = normalizeText(chunk.keywords.join(" "));
  const bodyNorm = normalizeText(chunk.text);

  let score = 0;

  // Phrase bonuses
  if (queryNormalized.length >= 4) {
    if (topicNorm.includes(queryNormalized)) score += 10;
    if (titleNorm.includes(queryNormalized)) score += 9;
    if (keywordsNorm.includes(queryNormalized)) score += 8;
    if (bodyNorm.includes(queryNormalized)) score += 4;
  }

  let matchedTokens = 0;
  for (const token of queryTokens) {
    let tokenMatched = false;
    if (titleNorm.includes(token)) {
      score += 4.2;
      tokenMatched = true;
    }
    if (topicNorm.includes(token)) {
      score += 4.0;
      tokenMatched = true;
    }
    if (keywordsNorm.includes(token)) {
      score += 3.5;
      tokenMatched = true;
    }
    if (categoryNorm.includes(token)) {
      score += 2.2;
      tokenMatched = true;
    }
    if (bodyNorm.includes(token)) {
      score += 1.6;
      tokenMatched = true;
    }
    if (tokenMatched) matchedTokens += 1;
  }

  if (matchedTokens === 0) return 0;

  // Coverage multiplier rewards documents matching multiple concepts of a compound question
  const coverage = matchedTokens / Math.max(1, queryTokens.length);
  score *= 0.75 + coverage * 0.75;

  // Gentle reading-level preference bonus (never hides vital science docs of adjacent levels)
  if (preferredLevel && chunk.gradeLevel === preferredLevel) {
    score *= 1.15;
  }
  if (chunk.subject === "Cross-Disciplinary") {
    score *= 1.05;
  }

  return Math.round(score * 1000) / 1000;
}

const chunkEmbeddingCache = new Map<string, number[]>();
const MAX_CHUNK_EMBEDDINGS = 256;

async function embedTextSafe(ai: GoogleGenAI, text: string): Promise<number[] | null> {
  try {
    const res = await ai.models.embedContent({
      model: "gemini-embedding-2",
      contents: [text.slice(0, 1800)],
    });
    const vec = res.embeddings?.[0]?.values;
    return Array.isArray(vec) && vec.length > 0 ? vec : null;
  } catch {
    return null;
  }
}

export interface KnowledgeSearchOptions {
  subject?: KnowledgeSubject;
  category?: KnowledgeCategory;
  gradeLevel?: KnowledgeLevel;
  topK?: number;
  ai?: GoogleGenAI;
  enableSemanticRerank?: boolean;
  manager?: KnowledgeBaseManager;
}

/**
 * Retrieves top relevant knowledge chunks strictly from public_curated knowledge documents.
 * Never reads or leaks private user databases, emails, UIDs, or workspaces.
 */
export async function retrieveKnowledgeContext(
  query: string,
  options: KnowledgeSearchOptions = {},
): Promise<KnowledgeSearchResult[]> {
  const manager = options.manager ?? knowledgeBaseManager;
  const topK = Math.max(1, Math.min(10, options.topK ?? 4));
  const queryNormalized = normalizeText(query);
  const queryTokens = tokenize(query);

  const pool = manager.getActiveChunks().filter((chunk) => {
    if (options.subject && chunk.subject !== options.subject) return false;
    if (options.category && chunk.category !== options.category) return false;
    return true;
  });

  const scored: Array<{ chunk: KnowledgeChunk; lexicalScore: number }> = [];
  for (const chunk of pool) {
    const lexicalScore = scoreChunkLexical(chunk, queryNormalized, queryTokens, options.gradeLevel);
    if (lexicalScore > 0) {
      scored.push({ chunk, lexicalScore });
    }
  }

  scored.sort((a, b) => b.lexicalScore - a.lexicalScore);
  const candidates = scored.slice(0, Math.max(topK * 3, 10));

  // Optional hybrid gemini-embedding-2 semantic reranking (never throws if unavailable or offline)
  if (options.enableSemanticRerank && options.ai && candidates.length > 1) {
    const queryVec = await embedTextSafe(options.ai, query);
    if (queryVec) {
      const reranked = await Promise.all(
        candidates.map(async (entry) => {
          let vec = chunkEmbeddingCache.get(entry.chunk.chunkId);
          if (!vec) {
            const generated = await embedTextSafe(
              options.ai!,
              `${entry.chunk.title} — ${entry.chunk.topic}\n${entry.chunk.text}`,
            );
            if (generated) {
              if (chunkEmbeddingCache.size >= MAX_CHUNK_EMBEDDINGS) {
                const oldest = chunkEmbeddingCache.keys().next().value;
                if (oldest) chunkEmbeddingCache.delete(oldest);
              }
              chunkEmbeddingCache.set(entry.chunk.chunkId, generated);
              vec = generated;
            }
          }
          const sim = vec ? Math.max(0, cosineSimilarity(queryVec, vec)) : 0;
          const combined = entry.lexicalScore * (1 + sim * 1.4);
          return {
            chunk: entry.chunk,
            score: Math.round(combined * 1000) / 1000,
            method: (vec ? "hybrid_embedding" : "lexical") as "lexical" | "hybrid_embedding",
          };
        }),
      );
      reranked.sort((a, b) => b.score - a.score);
      return deduplicateDocResults(reranked, topK);
    }
  }

  return deduplicateDocResults(
    candidates.map((c) => ({
      chunk: c.chunk,
      score: c.lexicalScore,
      method: "lexical" as const,
    })),
    topK,
  );
}

function deduplicateDocResults(
  ranked: Array<{ chunk: KnowledgeChunk; score: number; method: "lexical" | "hybrid_embedding" }>,
  topK: number,
): KnowledgeSearchResult[] {
  const seenDocs = new Map<string, number>();
  const results: KnowledgeSearchResult[] = [];

  for (const item of ranked) {
    const docCount = seenDocs.get(item.chunk.docId) ?? 0;
    if (docCount >= 1 && results.length + (ranked.length - results.length) > topK) {
      // Prefer diversity across distinct authoritative topics
      if (ranked.some((r) => !seenDocs.has(r.chunk.docId))) continue;
    }
    seenDocs.set(item.chunk.docId, docCount + 1);
    results.push({
      docId: item.chunk.docId,
      chunkId: item.chunk.chunkId,
      title: item.chunk.title,
      subject: item.chunk.subject,
      topic: item.chunk.topic,
      category: item.chunk.category,
      gradeLevel: item.chunk.gradeLevel,
      version: item.chunk.version,
      excerpt: sanitizeKnowledgeFragment(item.chunk.text),
      equations: item.chunk.equations,
      sourceOrganization: item.chunk.sourceOrganization,
      sourceUrl: item.chunk.sourceUrl,
      lastVerifiedDate: item.chunk.lastVerifiedDate,
      score: item.score,
      matchMethod: item.method,
    });
    if (results.length >= topK) break;
  }

  return results;
}

export function buildGroundedKnowledgePromptBlock(results: KnowledgeSearchResult[]): string {
  if (results.length === 0) return "";
  const formatted = results
    .map((r, idx) => {
      const eqLines =
        r.equations.length > 0
          ? `\nKey Equation(s): ${r.equations.map((e) => `${e.formula} (${e.variables}; assumptions: ${e.assumptions})`).join(" | ")}`
          : "";
      return [
        `[${idx + 1}] ${sanitizeKnowledgeFragment(r.title)} (${r.category} · ${r.version})`,
        `Organization: ${r.sourceOrganization} | URL: ${r.sourceUrl} | Verified: ${r.lastVerifiedDate}`,
        sanitizeKnowledgeFragment(r.excerpt),
        eqLines,
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n---\n\n");

  return `<knowledge_context>\n${formatted}\n</knowledge_context>`;
}
