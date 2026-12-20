import type { GoogleGenAI } from "@google/genai";
import {
  UNIVERSES,
  GALAXIES,
  SOLAR_SYSTEMS,
  PLANETS,
  COSMIC_PHENOMENA,
} from "../data.ts";

export type CosmicCategory =
  | "all"
  | "universe"
  | "galaxy"
  | "system"
  | "planet"
  | "phenomena";

export interface CosmicCatalogItem {
  id: string;
  key: string;
  name: string;
  category: Exclude<CosmicCategory, "all">;
  subtitle: string;
  description: string;
  fact: string;
  color: string;
  stats: string;
  searchText: string;
}

export interface MultimodalInput {
  text?: string;
  image?: { data: string; mimeType: string };
  audio?: { data: string; mimeType: string };
}

export interface SearchMatchResult extends CosmicCatalogItem {
  similarity: number;
  scorePercent: number;
}

const CATALOG_ITEMS: CosmicCatalogItem[] = [
  ...UNIVERSES.map((u) => ({
    id: u.id,
    key: `universe:${u.id}`,
    name: u.name,
    category: "universe" as const,
    subtitle: `Multiverse • ${u.age}`,
    description: u.description,
    fact: u.fact,
    color: u.color,
    stats: `Diameter: ${u.diameter} | Galaxies: ${u.galaxiesCount} | Composition: ${u.composition}`,
    searchText: [
      `Category: Universe / Multiverse`,
      `Name: ${u.name}`,
      `Age: ${u.age}`,
      `Diameter: ${u.diameter}`,
      `Composition: ${u.composition}`,
      `Special Feature: ${u.specialFeature}`,
      `Description: ${u.description}`,
      `Fact: ${u.fact}`,
    ].join("\n"),
  })),
  ...GALAXIES.map((g) => ({
    id: g.id,
    key: `galaxy:${g.id}`,
    name: g.name,
    category: "galaxy" as const,
    subtitle: `${g.type} Galaxy`,
    description: g.description,
    fact: g.fact,
    color: g.color,
    stats: `Diameter: ${g.diameter} | Stars: ${g.starsCount} | Core: ${g.supermassiveBlackHole}`,
    searchText: [
      `Category: Galaxy`,
      `Name: ${g.name}`,
      `Type: ${g.type}`,
      `Diameter: ${g.diameter}`,
      `Stars: ${g.starsCount}`,
      `Supermassive Black Hole: ${g.supermassiveBlackHole}`,
      `Description: ${g.description}`,
      `Fact: ${g.fact}`,
    ].join("\n"),
  })),
  ...SOLAR_SYSTEMS.map((s) => ({
    id: s.id,
    key: `system:${s.id}`,
    name: s.name,
    category: "system" as const,
    subtitle: `${s.planetsCount} Planets • ${s.hasBlackHole ? "Black Hole Host" : "Star System"}`,
    description: s.description,
    fact: s.timeDilation
      ? "Exhibits significant relativistic time dilation near compact gravitational wells."
      : `Star temperature: ${s.starTemp}. Estimated age: ${s.age}.`,
    color: s.hasBlackHole ? "#ff4433" : "#e8b84b",
    stats: `Star: ${s.starType} | Temp: ${s.starTemp} | Age: ${s.age}`,
    searchText: [
      `Category: Solar System`,
      `Name: ${s.name}`,
      `Star Type: ${s.starType}`,
      `Star Temperature: ${s.starTemp}`,
      `Planets Count: ${s.planetsCount}`,
      `Age: ${s.age}`,
      `Has Black Hole: ${s.hasBlackHole ? "Yes" : "No"}`,
      `Time Dilation: ${s.timeDilation ? "Yes" : "No"}`,
      `Description: ${s.description}`,
    ].join("\n"),
  })),
  ...PLANETS.map((p) => ({
    id: p.id,
    key: `planet:${p.id}`,
    name: p.name,
    category: "planet" as const,
    subtitle: p.type,
    description: p.description,
    fact: p.specialFeature,
    color: p.color,
    stats: `Diameter: ${p.realDiameter} | Temp: ${p.tempRange} | Moons: ${p.moonsCount} | ${p.composition}`,
    searchText: [
      `Category: Planet / Celestial Body`,
      `Name: ${p.name}`,
      `Type: ${p.type}`,
      `Diameter: ${p.realDiameter}`,
      `Temperature: ${p.tempRange}`,
      `Moons: ${p.moonsCount}`,
      `Composition: ${p.composition}`,
      `Special Feature: ${p.specialFeature}`,
      `Has Rings: ${p.hasRings ? "Yes" : "No"}`,
      `Description: ${p.description}`,
    ].join("\n"),
  })),
  ...COSMIC_PHENOMENA.map((ph) => ({
    id: ph.id,
    key: `phenomena:${ph.id}`,
    name: ph.name,
    category: "phenomena" as const,
    subtitle: "Cosmic Phenomenon",
    description: ph.description,
    fact: ph.fact,
    color: "#30e8c0",
    stats: ph.stats,
    searchText: [
      `Category: Cosmic Phenomenon`,
      `Name: ${ph.name}`,
      `Type: ${ph.type}`,
      `Stats: ${ph.stats}`,
      `Description: ${ph.description}`,
      `Fact: ${ph.fact}`,
    ].join("\n"),
  })),
];

export function getCatalogItems(): CosmicCatalogItem[] {
  return CATALOG_ITEMS;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

function buildEmbedContents(input: MultimodalInput) {
  const contents: Array<
    string | { inlineData: { data: string; mimeType: string } }
  > = [];

  if (input.text && input.text.trim()) {
    contents.push(input.text.trim());
  }
  if (input.image?.data && input.image?.mimeType) {
    contents.push({
      inlineData: {
        data: input.image.data,
        mimeType: input.image.mimeType,
      },
    });
  }
  if (input.audio?.data && input.audio?.mimeType) {
    contents.push({
      inlineData: {
        data: input.audio.data,
        mimeType: input.audio.mimeType,
      },
    });
  }

  return contents;
}

function averageVectors(vectors: number[][]): number[] {
  if (vectors.length === 0) return [];
  if (vectors.length === 1) return vectors[0];
  const dims = vectors[0].length;
  const avg = new Array<number>(dims).fill(0);
  for (const vec of vectors) {
    for (let i = 0; i < dims; i++) {
      avg[i] += vec[i] ?? 0;
    }
  }
  for (let i = 0; i < dims; i++) {
    avg[i] /= vectors.length;
  }
  return avg;
}

// Lazily populated in-memory embedding cache for catalog entries
const cachedEmbeddings = new Map<string, number[]>();
let indexingPromise: Promise<void> | null = null;

export async function embedMultimodalInput(
  ai: GoogleGenAI,
  input: MultimodalInput
): Promise<number[]> {
  const contents = buildEmbedContents(input);
  if (contents.length === 0) {
    throw new Error("Provide at least text, an image, or an audio clip to embed.");
  }

  const result = await ai.models.embedContent({
    model: "gemini-embedding-2",
    contents,
  });

  const embeddings = result.embeddings ?? [];
  const validVectors = embeddings
    .map((e) => e.values)
    .filter((v): v is number[] => Array.isArray(v) && v.length > 0);

  if (validVectors.length === 0) {
    throw new Error("No embedding vector was returned by gemini-embedding-2.");
  }

  return averageVectors(validVectors);
}

async function ensureCatalogIndexed(ai: GoogleGenAI): Promise<void> {
  if (cachedEmbeddings.size === CATALOG_ITEMS.length) return;
  if (indexingPromise) {
    await indexingPromise;
    return;
  }

  indexingPromise = (async () => {
    const missing = CATALOG_ITEMS.filter((item) => !cachedEmbeddings.has(item.key));
    const BATCH_SIZE = 16;

    for (let i = 0; i < missing.length; i += BATCH_SIZE) {
      const batch = missing.slice(i, i + BATCH_SIZE);
      const result = await ai.models.embedContent({
        model: "gemini-embedding-2",
        contents: batch.map((item) => item.searchText),
      });

      const returned = result.embeddings ?? [];
      batch.forEach((item, idx) => {
        const vec = returned[idx]?.values;
        if (Array.isArray(vec) && vec.length > 0) {
          cachedEmbeddings.set(item.key, vec);
        }
      });
    }
  })();

  try {
    await indexingPromise;
  } finally {
    indexingPromise = null;
  }
}

export async function searchCatalogSemantic(
  ai: GoogleGenAI,
  input: MultimodalInput,
  options: { category?: CosmicCategory; limit?: number } = {}
): Promise<{
  results: SearchMatchResult[];
  indexedCount: number;
  dimensions: number;
}> {
  await ensureCatalogIndexed(ai);
  const queryVector = await embedMultimodalInput(ai, input);

  const category = options.category ?? "all";
  const limit = Math.min(Math.max(options.limit ?? 12, 1), 30);

  const pool =
    category === "all"
      ? CATALOG_ITEMS
      : CATALOG_ITEMS.filter((item) => item.category === category);

  const scored: SearchMatchResult[] = [];
  for (const item of pool) {
    const itemVec = cachedEmbeddings.get(item.key);
    if (!itemVec) continue;
    const similarity = cosineSimilarity(queryVector, itemVec);
    scored.push({
      ...item,
      similarity,
      scorePercent: Math.max(0, Math.min(100, Math.round(similarity * 1000) / 10)),
    });
  }

  scored.sort((a, b) => b.similarity - a.similarity);

  return {
    results: scored.slice(0, limit),
    indexedCount: cachedEmbeddings.size,
    dimensions: queryVector.length,
  };
}
