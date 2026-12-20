import crypto from "node:crypto";
import { CLIMATE_KNOWLEDGE_DOCS } from "./climateDocs.ts";
import { SPACE_KNOWLEDGE_DOCS } from "./spaceDocs.ts";
import { CROSS_DISCIPLINARY_DOCS } from "./crossDisciplinaryDocs.ts";
import {
  KNOWLEDGE_CATEGORIES,
  type KnowledgeCategory,
  type KnowledgeChunk,
  type KnowledgeDocument,
  type KnowledgeLevel,
  type KnowledgeSubject,
} from "./types.ts";

export function hashKnowledgeContent(
  doc: Pick<
    KnowledgeDocument,
    "title" | "topic" | "category" | "explanation" | "detailedContent" | "equations"
  >,
): string {
  const normalized = JSON.stringify({
    title: doc.title.trim(),
    topic: doc.topic.trim(),
    category: doc.category,
    explanation: doc.explanation.trim(),
    detailedContent: doc.detailedContent.trim(),
    equations: doc.equations ?? [],
  });
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

function splitParagraphsClean(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Splits a curated KnowledgeDocument into overlapping chunks (~750-950 chars max)
 * preserving equations and provenance links so RAG stays focused and accurate.
 */
export function chunkKnowledgeDocument(doc: KnowledgeDocument, maxChunkChars = 900): KnowledgeChunk[] {
  const combined = `${doc.explanation.trim()}\n\n${doc.detailedContent.trim()}`;
  const paragraphs = splitParagraphsClean(combined);

  const chunksText: string[] = [];
  let buffer = "";

  for (const para of paragraphs) {
    if (!buffer) {
      buffer = para;
      continue;
    }
    if (buffer.length + 2 + para.length <= maxChunkChars) {
      buffer = `${buffer}\n\n${para}`;
    } else {
      chunksText.push(buffer);
      // Include brief overlap from the last sentence of the previous block when splitting long monographs
      const lastSentenceMatch = buffer.match(/[^.!?]+[.!?]\s*$/);
      const overlap = lastSentenceMatch && lastSentenceMatch[0].length < 220 ? `${lastSentenceMatch[0].trim()} ` : "";
      buffer = `${overlap}${para}`.slice(0, maxChunkChars + 220);
    }
  }
  if (buffer) {
    chunksText.push(buffer);
  }

  if (chunksText.length === 0) {
    chunksText.push(doc.explanation.trim() || doc.title);
  }

  return chunksText.map((text, idx) => ({
    chunkId: `${doc.id}#c${idx + 1}`,
    docId: doc.id,
    title: doc.title,
    subject: doc.subject,
    topic: doc.topic,
    category: doc.category,
    gradeLevel: doc.gradeLevel,
    version: doc.version,
    text,
    keywords: doc.keywords,
    equations: doc.equations,
    sourceOrganization: doc.sourceOrganization,
    sourceUrl: doc.sourceUrl,
    lastVerifiedDate: doc.lastVerifiedDate,
  }));
}

export interface UpsertKnowledgeResult {
  action: "inserted" | "updated" | "duplicate";
  doc: KnowledgeDocument;
  previousVersion?: string;
}

export interface KnowledgeFilterOptions {
  subject?: KnowledgeSubject;
  category?: KnowledgeCategory;
  gradeLevel?: KnowledgeLevel;
  includeDeprecated?: boolean;
}

export class KnowledgeBaseManager {
  private docs = new Map<string, KnowledgeDocument>();
  private chunksCache: KnowledgeChunk[] | null = null;

  constructor(initialDocs: KnowledgeDocument[] = []) {
    for (const doc of initialDocs) {
      this.registerInitial(doc);
    }
  }

  private registerInitial(doc: KnowledgeDocument): void {
    if (doc.accessScope !== "public_curated") {
      throw new Error(`Rejected non-public knowledge document "${doc.id}": accessScope must be public_curated.`);
    }
    const contentHash = doc.contentHash ?? hashKnowledgeContent(doc);
    this.docs.set(doc.id, { ...doc, contentHash });
    this.chunksCache = null;
  }

  listDocuments(filters: KnowledgeFilterOptions = {}): KnowledgeDocument[] {
    const out: KnowledgeDocument[] = [];
    for (const doc of this.docs.values()) {
      if (doc.accessScope !== "public_curated") continue;
      if (!filters.includeDeprecated && doc.status !== "active") continue;
      if (filters.subject && doc.subject !== filters.subject) continue;
      if (filters.category && doc.category !== filters.category) continue;
      if (filters.gradeLevel && doc.gradeLevel !== filters.gradeLevel) continue;
      out.push(doc);
    }
    return out;
  }

  getDocumentById(id: string): KnowledgeDocument | undefined {
    const doc = this.docs.get(id.trim());
    if (!doc || doc.accessScope !== "public_curated") return undefined;
    return doc;
  }

  upsertDocument(incoming: KnowledgeDocument): UpsertKnowledgeResult {
    if (incoming.accessScope !== "public_curated") {
      throw new Error("Knowledge base only accepts strictly public curated documents (accessScope='public_curated').");
    }
    const contentHash = hashKnowledgeContent(incoming);

    // Duplicate detection by SHA-256 content hash across active documents with other IDs
    for (const existing of this.docs.values()) {
      if (existing.status === "active" && existing.id !== incoming.id && existing.contentHash === contentHash) {
        return { action: "duplicate", doc: existing };
      }
    }

    const existingSameId = this.docs.get(incoming.id);
    if (existingSameId && existingSameId.contentHash === contentHash && existingSameId.status === incoming.status) {
      return { action: "duplicate", doc: existingSameId };
    }

    const nextDoc: KnowledgeDocument = {
      ...incoming,
      contentHash,
    };
    this.docs.set(nextDoc.id, nextDoc);
    this.chunksCache = null;

    if (existingSameId) {
      return {
        action: "updated",
        doc: nextDoc,
        previousVersion: existingSameId.version,
      };
    }
    return { action: "inserted", doc: nextDoc };
  }

  deprecateDocument(id: string, supersededBy?: string): KnowledgeDocument | null {
    const doc = this.docs.get(id.trim());
    if (!doc) return null;
    const updated: KnowledgeDocument = {
      ...doc,
      status: "deprecated",
      supersededBy: supersededBy ?? doc.supersededBy,
    };
    this.docs.set(updated.id, updated);
    this.chunksCache = null;
    return updated;
  }

  removeDocument(id: string): boolean {
    const deleted = this.docs.delete(id.trim());
    if (deleted) {
      this.chunksCache = null;
    }
    return deleted;
  }

  findStaleDocuments(maxAgeDays = 180, referenceDate: Date = new Date()): KnowledgeDocument[] {
    const cutoffMs = referenceDate.getTime() - maxAgeDays * 86_400_000;
    return this.listDocuments({ includeDeprecated: false }).filter((doc) => {
      const parsed = Date.parse(doc.lastVerifiedDate);
      return Number.isNaN(parsed) || parsed < cutoffMs;
    });
  }

  getActiveChunks(): KnowledgeChunk[] {
    if (this.chunksCache) return this.chunksCache;
    const chunks: KnowledgeChunk[] = [];
    for (const doc of this.listDocuments({ includeDeprecated: false })) {
      chunks.push(...chunkKnowledgeDocument(doc));
    }
    this.chunksCache = chunks;
    return chunks;
  }

  getStats(): {
    totalDocuments: number;
    activeDocuments: number;
    deprecatedDocuments: number;
    totalChunks: number;
    categoriesCovered: number;
    categoriesMissing: string[];
    byCategory: Record<string, number>;
    bySubject: Record<string, number>;
    byGradeLevel: Record<string, number>;
  } {
    const all = this.listDocuments({ includeDeprecated: true });
    const active = all.filter((d) => d.status === "active");
    const byCategory: Record<string, number> = {};
    const bySubject: Record<string, number> = {};
    const byGradeLevel: Record<string, number> = {};

    for (const cat of KNOWLEDGE_CATEGORIES) {
      byCategory[cat] = 0;
    }
    for (const doc of active) {
      byCategory[doc.category] = (byCategory[doc.category] ?? 0) + 1;
      bySubject[doc.subject] = (bySubject[doc.subject] ?? 0) + 1;
      byGradeLevel[doc.gradeLevel] = (byGradeLevel[doc.gradeLevel] ?? 0) + 1;
    }

    const categoriesMissing = KNOWLEDGE_CATEGORIES.filter((cat) => (byCategory[cat] ?? 0) === 0);

    return {
      totalDocuments: all.length,
      activeDocuments: active.length,
      deprecatedDocuments: all.length - active.length,
      totalChunks: this.getActiveChunks().length,
      categoriesCovered: KNOWLEDGE_CATEGORIES.length - categoriesMissing.length,
      categoriesMissing: [...categoriesMissing],
      byCategory,
      bySubject,
      byGradeLevel,
    };
  }
}

export const ALL_INITIAL_KNOWLEDGE_DOCS: KnowledgeDocument[] = [
  ...CLIMATE_KNOWLEDGE_DOCS,
  ...SPACE_KNOWLEDGE_DOCS,
  ...CROSS_DISCIPLINARY_DOCS,
];

export const knowledgeBaseManager = new KnowledgeBaseManager(ALL_INITIAL_KNOWLEDGE_DOCS);
