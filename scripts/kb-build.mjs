import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();
const BATCH_DIR = path.resolve(ROOT, "scripts", "kb-batches");
const OUT_DIR = path.resolve(ROOT, "data", "knowledge-base");

const CATEGORY_META = [
  { file: "astronomy.json", category: "Astronomy", prefix: "COSMOS-ASTRO", targetMin: 350, world: "Cosmic Explorer" },
  { file: "cosmic-universe.json", category: "Cosmic Universe", prefix: "COSMOS-UNIV", targetMin: 100, world: "Cosmic Universe / Creator" },
  { file: "physics.json", category: "Cosmic Builder", prefix: "COSMOS-PHYS", targetMin: 150, world: "Cosmic Builder" },
  { file: "earth-science.json", category: "Earth Science", prefix: "COSMOS-EARTH", targetMin: 250, world: "Earth Lab" },
  { file: "space-science.json", category: "Space Science", prefix: "COSMOS-SPACE", targetMin: 250, world: "Space Lab" },
  { file: "data-science.json", category: "Data Science", prefix: "COSMOS-DATA", targetMin: 150, world: "Data Studio" },
  { file: "general-science.json", category: "Science Library", prefix: "COSMOS-SCILIB", targetMin: 350, world: "Science Library" },
  { file: "artificial-intelligence.json", category: "Artificial Intelligence", prefix: "COSMOS-AI", targetMin: 150, world: "AI Science" },
  { file: "education.json", category: "Education", prefix: "COSMOS-EDU", targetMin: 150, world: "Student & Teacher" },
  { file: "cosmos-help.json", category: "COSMOS Platform", prefix: "COSMOS-HELP", targetMin: 100, world: "COSMOS Platform Help" },
];

const CAT_TO_META = new Map(CATEGORY_META.map((m) => [m.category, m]));

const AUDIENCE_CODES = {
  s: "student",
  t: "teacher",
  r: "researcher",
  g: "general",
  e: "enthusiast",
};

const DIFF_CODES = {
  b: "beginner",
  i: "intermediate",
  a: "advanced",
};

function normQ(q) {
  return q
    .toLowerCase()
    .replace(/['’"“”`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function sha256(str) {
  return crypto.createHash("sha256").update(str).digest("hex");
}

function deriveKeywords(question, subcategory, explicit) {
  if (Array.isArray(explicit) && explicit.length > 0) {
    return [...new Set(explicit.map((k) => String(k).trim().toLowerCase()).filter(Boolean))].slice(0, 12);
  }
  const stop = new Set([
    "what", "why", "how", "when", "where", "which", "who", "does", "did", "can", "could",
    "would", "should", "the", "and", "for", "with", "that", "this", "from", "are", "was",
    "were", "into", "between", "about", "more", "than", "make", "used", "using", "many",
  ]);
  const tokens = `${subcategory} ${question}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stop.has(t));
  return [...new Set(tokens)].slice(0, 8);
}

function parseAudience(aud) {
  if (Array.isArray(aud)) return aud;
  return String(aud)
    .split("")
    .map((ch) => AUDIENCE_CODES[ch])
    .filter(Boolean);
}

function parseDifficulty(diff) {
  return DIFF_CODES[diff] ?? diff;
}

function parseSources(src) {
  if (!src) return [];
  const arr = Array.isArray(src) ? src : [src];
  return arr
    .map((item) => {
      if (typeof item === "string") {
        const [name, url] = item.split("|");
        return url ? { name: name.trim(), url: url.trim() } : { name: name.trim() };
      }
      return item;
    })
    .filter((s) => s && s.name);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const batchFiles = fs
    .readdirSync(BATCH_DIR)
    .filter((f) => /^b\d+\.mjs$/.test(f))
    .sort();

  const byCategory = new Map(CATEGORY_META.map((m) => [m.category, []]));
  const seenQuestions = new Map();
  const duplicates = [];
  const errors = [];
  let totalRaw = 0;

  for (const file of batchFiles) {
    const mod = await import(pathToFileURL(path.join(BATCH_DIR, file)).href);
    const items = mod.default || mod.RECORDS || [];
    if (!Array.isArray(items)) {
      errors.push(`${file}: default export is not an array`);
      continue;
    }

    for (let i = 0; i < items.length; i++) {
      totalRaw += 1;
      const raw = items[i];
      // Tuple format: [category, subcategory, diff, aud, question, answer, keywords, relatedConcepts, sources, uncertain?]
      const [
        category,
        subcategory,
        diff,
        aud,
        question,
        answer,
        keywords,
        relatedConcepts,
        sources,
        uncertain,
      ] = raw;

      const meta = CAT_TO_META.get(category);
      if (!meta) {
        errors.push(`${file}[${i}]: invalid category "${category}"`);
        continue;
      }
      const difficulty = parseDifficulty(diff);
      if (!["beginner", "intermediate", "advanced"].includes(difficulty)) {
        errors.push(`${file}[${i}]: invalid difficulty "${diff}"`);
        continue;
      }
      const audience = parseAudience(aud);
      if (audience.length === 0) {
        errors.push(`${file}[${i}]: empty audience`);
        continue;
      }
      const qTrim = String(question || "").trim();
      const aTrim = String(answer || "").trim();
      if (qTrim.length < 8) {
        errors.push(`${file}[${i}]: question too short: "${qTrim}"`);
        continue;
      }
      if (aTrim.length < 40) {
        errors.push(`${file}[${i}]: answer too short (${aTrim.length}): "${qTrim}"`);
        continue;
      }
      const qKey = normQ(qTrim);
      if (seenQuestions.has(qKey)) {
        duplicates.push({ file, index: i, question: qTrim, first: seenQuestions.get(qKey) });
        continue;
      }
      seenQuestions.set(qKey, `${file}[${i}]`);

      const list = byCategory.get(category);
      const id = `${meta.prefix}-${String(list.length + 1).padStart(4, "0")}`;
      const record = {
        id,
        question: qTrim,
        answer: aTrim,
        category,
        subcategory: String(subcategory).trim(),
        keywords: deriveKeywords(qTrim, subcategory, keywords),
        difficulty,
        audience,
        relatedConcepts: Array.isArray(relatedConcepts)
          ? [...new Set(relatedConcepts.map((c) => String(c).trim()).filter(Boolean))].slice(0, 10)
          : [],
        source: parseSources(sources),
        verified: true,
        ...(uncertain ? { uncertain: true } : {}),
        updatedAt: "2026-12-20",
      };
      list.push(record);
    }
  }

  if (errors.length > 0) {
    console.error("VALIDATION ERRORS:", errors.slice(0, 30));
    process.exit(1);
  }

  const countsByCategory = {};
  const countsByDifficulty = { beginner: 0, intermediate: 0, advanced: 0 };
  const filesInfo = [];
  let totalQuestions = 0;

  for (const meta of CATEGORY_META) {
    const list = byCategory.get(meta.category);
    const content = JSON.stringify(list, null, 2) + "\n";
    fs.writeFileSync(path.join(OUT_DIR, meta.file), content, "utf8");
    const hash = sha256(content);
    countsByCategory[meta.category] = list.length;
    totalQuestions += list.length;
    for (const r of list) countsByDifficulty[r.difficulty] += 1;
    filesInfo.push({
      file: meta.file,
      category: meta.category,
      world: meta.world,
      count: list.length,
      targetMin: meta.targetMin,
      sha256: hash,
    });
  }

  const integrityHash = sha256(filesInfo.map((f) => `${f.file}:${f.count}:${f.sha256}`).join("|"));
  const manifest = {
    version: "1.0.0",
    schemaVersion: "1.0",
    lastUpdated: new Date().toISOString(),
    totalQuestions,
    verifiedCount: totalQuestions,
    duplicateCount: duplicates.length,
    countsByCategory,
    countsByDifficulty,
    files: filesInfo,
    integrityHash,
  };

  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

  console.log(`Batches loaded: ${batchFiles.length}`);
  console.log(`Raw items: ${totalRaw} | Valid unique saved: ${totalQuestions} | Duplicates skipped: ${duplicates.length}`);
  if (duplicates.length > 0) {
    console.log("DUPLICATES:", JSON.stringify(duplicates.slice(0, 20), null, 2));
  }
  for (const f of filesInfo) {
    const flag = f.count >= f.targetMin ? "OK" : `SHORT (${f.count}/${f.targetMin})`;
    console.log(`  ${f.file.padEnd(30)} ${String(f.count).padStart(4)} / ${String(f.targetMin).padStart(4)}  [${flag}]`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
