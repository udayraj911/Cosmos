import { z } from "zod";

export const KNOWLEDGE_ENGINE_VERSION = "1.0.0";
export const KNOWLEDGE_MIN_TOTAL = 2000;

export const OFFLINE_NO_MATCH_MESSAGE =
  "I couldn't find a verified answer in the offline COSMOS knowledge base, and the AI service is currently unavailable. Please try rephrasing your question or explore the relevant Science Library topic.";

export const KNOWLEDGE_QA_FILES = [
  {
    file: "astronomy.json",
    category: "Astronomy",
    idPrefix: "COSMOS-ASTRO",
    targetMin: 350,
    world: "Cosmic Explorer",
  },
  {
    file: "cosmic-universe.json",
    category: "Cosmic Universe",
    idPrefix: "COSMOS-UNIV",
    targetMin: 100,
    world: "Cosmic Universe / Creator",
  },
  {
    file: "physics.json",
    category: "Cosmic Builder",
    idPrefix: "COSMOS-PHYS",
    targetMin: 150,
    world: "Cosmic Builder",
  },
  {
    file: "earth-science.json",
    category: "Earth Science",
    idPrefix: "COSMOS-EARTH",
    targetMin: 250,
    world: "Earth Lab",
  },
  {
    file: "space-science.json",
    category: "Space Science",
    idPrefix: "COSMOS-SPACE",
    targetMin: 250,
    world: "Space Lab",
  },
  {
    file: "data-science.json",
    category: "Data Science",
    idPrefix: "COSMOS-DATA",
    targetMin: 150,
    world: "Data Studio",
  },
  {
    file: "general-science.json",
    category: "Science Library",
    idPrefix: "COSMOS-SCILIB",
    targetMin: 350,
    world: "Science Library",
  },
  {
    file: "artificial-intelligence.json",
    category: "Artificial Intelligence",
    idPrefix: "COSMOS-AI",
    targetMin: 150,
    world: "AI Science",
  },
  {
    file: "education.json",
    category: "Education",
    idPrefix: "COSMOS-EDU",
    targetMin: 150,
    world: "Student & Teacher",
  },
  {
    file: "cosmos-help.json",
    category: "COSMOS Platform",
    idPrefix: "COSMOS-HELP",
    targetMin: 100,
    world: "COSMOS Platform Help",
  },
] as const;

export type KnowledgeQaCategory = (typeof KNOWLEDGE_QA_FILES)[number]["category"];
export type KnowledgeQaFile = (typeof KNOWLEDGE_QA_FILES)[number]["file"];
export type KnowledgeQaDifficulty = "beginner" | "intermediate" | "advanced";
export type KnowledgeQaAudience =
  | "student"
  | "teacher"
  | "researcher"
  | "general"
  | "enthusiast";

export const KNOWLEDGE_QA_CATEGORIES = KNOWLEDGE_QA_FILES.map((f) => f.category) as unknown as readonly [
  KnowledgeQaCategory,
  ...KnowledgeQaCategory[],
];

export const CATEGORY_TO_FILE: Readonly<Record<string, KnowledgeQaFile>> = Object.fromEntries(
  KNOWLEDGE_QA_FILES.map((entry) => [entry.category, entry.file]),
) as Record<string, KnowledgeQaFile>;

export const CATEGORY_TO_PREFIX: Readonly<Record<string, string>> = Object.fromEntries(
  KNOWLEDGE_QA_FILES.map((entry) => [entry.category, entry.idPrefix]),
);

export const ALLOWED_KB_FILES = new Set<string>(KNOWLEDGE_QA_FILES.map((f) => f.file));

export interface KnowledgeQaSource {
  name: string;
  url?: string;
}

export interface KnowledgeQaRecord {
  id: string;
  question: string;
  answer: string;
  category: KnowledgeQaCategory;
  subcategory: string;
  keywords: string[];
  difficulty: KnowledgeQaDifficulty;
  audience: KnowledgeQaAudience[];
  relatedConcepts: string[];
  source: KnowledgeQaSource[];
  verified: boolean;
  uncertain?: boolean;
  updatedAt?: string;
}

export interface KnowledgeQaManifestFileInfo {
  file: KnowledgeQaFile;
  category: KnowledgeQaCategory;
  world: string;
  count: number;
  targetMin: number;
  sha256: string;
}

export interface KnowledgeQaManifest {
  version: string;
  schemaVersion: string;
  lastUpdated: string;
  totalQuestions: number;
  verifiedCount: number;
  duplicateCount: number;
  countsByCategory: Record<string, number>;
  countsByDifficulty: Record<KnowledgeQaDifficulty, number>;
  files: KnowledgeQaManifestFileInfo[];
  integrityHash: string;
}

export type KnowledgeMatchStrength = "strong" | "partial" | "none";

export interface KnowledgeQaMatch {
  record: KnowledgeQaRecord;
  score: number;
  normalizedScore: number;
  strength: KnowledgeMatchStrength;
  matchedTerms: string[];
  matchReasons: string[];
}

export interface KnowledgeQaSearchResponse {
  query: string;
  strength: KnowledgeMatchStrength;
  topMatch: KnowledgeQaMatch | null;
  matches: KnowledgeQaMatch[];
  latencyMs: number;
  datasetVersion: string;
  totalIndexed: number;
}

export interface KnowledgeEngineAnswerResult {
  text: string;
  source: "offline_knowledge_base" | "knowledge_base_gemini" | "gemini_general" | "offline_fallback";
  matchStrength: KnowledgeMatchStrength;
  usedOfflineFallback: boolean;
  geminiAvailable: boolean;
  geminiErrorCode?: string;
  matchedRecord?: {
    id: string;
    question: string;
    category: string;
    subcategory: string;
    difficulty: KnowledgeQaDifficulty;
    verified: boolean;
    source: KnowledgeQaSource[];
    score: number;
  };
  supportingRecords: Array<{
    id: string;
    question: string;
    category: string;
    difficulty: KnowledgeQaDifficulty;
    verified: boolean;
    source: KnowledgeQaSource[];
    score: number;
  }>;
  datasetVersion: string;
}

export const knowledgeQaSourceSchema = z.union([
  z.string().trim().min(1).max(200).transform((name) => ({ name })),
  z.object({
    name: z.string().trim().min(1).max(200),
    url: z
      .string()
      .trim()
      .url()
      .refine((u) => u.startsWith("https://") || u.startsWith("http://"), "Only HTTP/HTTPS source URLs allowed")
      .optional(),
  }),
]);

export const knowledgeQaRecordSchema = z.object({
  id: z.string().trim().regex(/^COSMOS-[A-Z]+-\d{4,6}$/, "Invalid record ID format"),
  question: z.string().trim().min(6).max(400),
  answer: z.string().trim().min(20).max(5000),
  category: z.enum(KNOWLEDGE_QA_CATEGORIES),
  subcategory: z.string().trim().min(2).max(120),
  keywords: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  audience: z
    .array(z.enum(["student", "teacher", "researcher", "general", "enthusiast"]))
    .min(1)
    .max(5),
  relatedConcepts: z.array(z.string().trim().min(1).max(80)).max(15),
  source: z.array(knowledgeQaSourceSchema).max(10),
  verified: z.boolean(),
  uncertain: z.boolean().optional(),
  updatedAt: z.string().trim().max(40).optional(),
});

export const adminCreateRecordSchema = knowledgeQaRecordSchema
  .omit({ id: true })
  .extend({
    id: z.string().trim().regex(/^COSMOS-[A-Z]+-\d{4,6}$/).optional(),
  })
  .strict();

export const adminUpdateRecordSchema = z
  .object({
    question: z.string().trim().min(6).max(400).optional(),
    answer: z.string().trim().min(20).max(5000).optional(),
    category: z.enum(KNOWLEDGE_QA_CATEGORIES).optional(),
    subcategory: z.string().trim().min(2).max(120).optional(),
    keywords: z.array(z.string().trim().min(1).max(60)).min(1).max(20).optional(),
    difficulty: z.enum(["beginner", "intermediate", "advanced"]).optional(),
    audience: z
      .array(z.enum(["student", "teacher", "researcher", "general", "enthusiast"]))
      .min(1)
      .max(5)
      .optional(),
    relatedConcepts: z.array(z.string().trim().min(1).max(80)).max(15).optional(),
    source: z.array(knowledgeQaSourceSchema).max(10).optional(),
    verified: z.boolean().optional(),
    uncertain: z.boolean().optional(),
  })
  .strict();

export const adminImportSchema = z
  .object({
    records: z.array(knowledgeQaRecordSchema).min(1).max(500),
    replaceDuplicates: z.boolean().optional(),
  })
  .strict();
