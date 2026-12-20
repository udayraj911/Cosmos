export const KNOWLEDGE_CATEGORIES = [
  "Climate fundamentals",
  "Earth science",
  "Atmospheric science",
  "Oceanography",
  "Environmental science",
  "Climate modelling",
  "Solar physics",
  "Solar system",
  "Planetary science",
  "Stellar astronomy",
  "Galaxies",
  "Cosmology",
  "Space weather",
  "Exoplanets",
  "Astrobiology",
] as const;

export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number];

export type KnowledgeSubject =
  | "Climate & Earth"
  | "Space & Astronomy"
  | "Cross-Disciplinary";

export type KnowledgeLevel = "beginner" | "intermediate" | "advanced";

export type ReadingLevel = "middle" | "high" | "undergraduate";

export interface KnowledgeEquation {
  formula: string;
  variables: string;
  assumptions: string;
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  subject: KnowledgeSubject;
  topic: string;
  category: KnowledgeCategory;
  explanation: string;
  detailedContent: string;
  keywords: string[];
  equations: KnowledgeEquation[];
  sourceOrganization: string;
  sourceUrl: string;
  publishedDate: string;
  accessDate: string;
  lastVerifiedDate: string;
  license: string;
  gradeLevel: KnowledgeLevel;
  version: string;
  status: "active" | "deprecated";
  supersededBy?: string;
  crossLinks?: string[];
  accessScope: "public_curated";
  contentHash?: string;
}

export interface KnowledgeChunk {
  chunkId: string;
  docId: string;
  title: string;
  subject: KnowledgeSubject;
  topic: string;
  category: KnowledgeCategory;
  gradeLevel: KnowledgeLevel;
  version: string;
  text: string;
  keywords: string[];
  equations: KnowledgeEquation[];
  sourceOrganization: string;
  sourceUrl: string;
  lastVerifiedDate: string;
}

export interface KnowledgeSearchResult {
  docId: string;
  chunkId: string;
  title: string;
  subject: KnowledgeSubject;
  topic: string;
  category: KnowledgeCategory;
  gradeLevel: KnowledgeLevel;
  version: string;
  excerpt: string;
  equations: KnowledgeEquation[];
  sourceOrganization: string;
  sourceUrl: string;
  lastVerifiedDate: string;
  score: number;
  matchMethod: "lexical" | "hybrid_embedding";
}

export interface AuthoritativeSourceRecord {
  id: string;
  name: string;
  organization: string;
  domain: "climate_earth" | "space_astronomy" | "cross_disciplinary";
  url: string;
  docsUrl: string;
  topicsCovered: string[];
  license: string;
  attributionRequirement: string;
  updateFrequency: string;
  lastVerifiedDate: string;
  version: string;
  supportsLiveApi: boolean;
  apiHost?: string;
}

export type AiScienceMode =
  | "learn"
  | "explain"
  | "research"
  | "investigate"
  | "data_analysis"
  | "discover";

export function toKnowledgeLevel(level?: ReadingLevel | KnowledgeLevel): KnowledgeLevel {
  if (level === "beginner" || level === "middle") return "beginner";
  if (level === "advanced" || level === "undergraduate") return "advanced";
  return "intermediate";
}

export function toReadingLevel(level?: ReadingLevel | KnowledgeLevel): ReadingLevel {
  if (level === "beginner" || level === "middle") return "middle";
  if (level === "advanced" || level === "undergraduate") return "undergraduate";
  return "high";
}
