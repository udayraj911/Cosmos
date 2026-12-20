import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  ALLOWED_KB_FILES,
  CATEGORY_TO_FILE,
  CATEGORY_TO_PREFIX,
  KNOWLEDGE_ENGINE_VERSION,
  KNOWLEDGE_QA_FILES,
  knowledgeQaRecordSchema,
  type KnowledgeQaDifficulty,
  type KnowledgeQaFile,
  type KnowledgeQaManifest,
  type KnowledgeQaManifestFileInfo,
  type KnowledgeQaRecord,
} from "./types.ts";

export const DEFAULT_KB_DIR = path.resolve(process.cwd(), "data", "knowledge-base");

function resolveSafeKbFile(baseDir: string, filename: string): string {
  const resolvedBase = path.resolve(baseDir);
  if (!ALLOWED_KB_FILES.has(filename) && filename !== "manifest.json") {
    throw new Error(`Disallowed knowledge-base filename: ${filename}`);
  }
  const target = path.resolve(resolvedBase, filename);
  if (!target.startsWith(resolvedBase + path.sep)) {
    throw new Error(`Path traversal rejected for knowledge-base file: ${filename}`);
  }
  return target;
}

function atomicWriteJson(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + "\n", "utf8");
  fs.renameSync(tmpPath, filePath);
}

export function normalizeQuestionKey(question: string): string {
  return question
    .toLowerCase()
    .replace(/['’"“”`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function sha256Text(text: string): string {
  return crypto.createHash("sha256").update(text).digest("hex");
}

export function computeManifest(
  recordsByFile: Map<KnowledgeQaFile, KnowledgeQaRecord[]>,
  options?: { duplicateCount?: number; version?: string; lastUpdated?: string },
): KnowledgeQaManifest {
  const countsByCategory: Record<string, number> = {};
  const countsByDifficulty: Record<KnowledgeQaDifficulty, number> = {
    beginner: 0,
    intermediate: 0,
    advanced: 0,
  };
  let totalQuestions = 0;
  let verifiedCount = 0;

  const files: KnowledgeQaManifestFileInfo[] = [];

  for (const meta of KNOWLEDGE_QA_FILES) {
    const list = recordsByFile.get(meta.file) ?? [];
    const serialized = JSON.stringify(list, null, 2) + "\n";
    const fileHash = sha256Text(serialized);

    countsByCategory[meta.category] = list.length;
    totalQuestions += list.length;

    for (const rec of list) {
      if (rec.verified) verifiedCount += 1;
      if (rec.difficulty in countsByDifficulty) {
        countsByDifficulty[rec.difficulty] += 1;
      }
    }

    files.push({
      file: meta.file,
      category: meta.category,
      world: meta.world,
      count: list.length,
      targetMin: meta.targetMin,
      sha256: fileHash,
    });
  }

  const integrityHash = sha256Text(files.map((f) => `${f.file}:${f.count}:${f.sha256}`).join("|"));

  return {
    version: options?.version ?? KNOWLEDGE_ENGINE_VERSION,
    schemaVersion: "1.0",
    lastUpdated: options?.lastUpdated ?? new Date().toISOString(),
    totalQuestions,
    verifiedCount,
    duplicateCount: options?.duplicateCount ?? 0,
    countsByCategory,
    countsByDifficulty,
    files,
    integrityHash,
  };
}

export interface KnowledgeStoreSnapshot {
  records: KnowledgeQaRecord[];
  byId: Map<string, KnowledgeQaRecord>;
  byFile: Map<KnowledgeQaFile, KnowledgeQaRecord[]>;
  manifest: KnowledgeQaManifest;
}

export class KnowledgeBaseStore {
  private readonly baseDir: string;
  private snapshot: KnowledgeStoreSnapshot | null = null;
  private listeners = new Set<(snap: KnowledgeStoreSnapshot) => void>();

  constructor(baseDir: string = DEFAULT_KB_DIR) {
    this.baseDir = path.resolve(baseDir);
  }

  public onChange(listener: (snap: KnowledgeStoreSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    if (!this.snapshot) return;
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }

  public getBaseDir(): string {
    return this.baseDir;
  }

  public load(forceReload = false): KnowledgeStoreSnapshot {
    if (this.snapshot && !forceReload) {
      return this.snapshot;
    }

    const byFile = new Map<KnowledgeQaFile, KnowledgeQaRecord[]>();
    const byId = new Map<string, KnowledgeQaRecord>();
    const allRecords: KnowledgeQaRecord[] = [];
    const seenQuestions = new Set<string>();
    let duplicateCount = 0;

    for (const meta of KNOWLEDGE_QA_FILES) {
      const filePath = resolveSafeKbFile(this.baseDir, meta.file);
      let rawList: unknown[] = [];
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, "utf8");
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed)) {
          rawList = parsed;
        }
      }

      const validList: KnowledgeQaRecord[] = [];
      for (const item of rawList) {
        const check = knowledgeQaRecordSchema.safeParse(item);
        if (!check.success) continue;
        const rec = check.data as KnowledgeQaRecord;
        const qKey = normalizeQuestionKey(rec.question);
        if (byId.has(rec.id) || seenQuestions.has(qKey)) {
          duplicateCount += 1;
        }
        seenQuestions.add(qKey);
        byId.set(rec.id, rec);
        validList.push(rec);
        allRecords.push(rec);
      }

      byFile.set(meta.file, validList);
    }

    const computedManifest = computeManifest(byFile, { duplicateCount });
    const manifestPath = resolveSafeKbFile(this.baseDir, "manifest.json");
    if (fs.existsSync(manifestPath)) {
      try {
        const diskManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Partial<KnowledgeQaManifest>;
        if (typeof diskManifest.version === "string") {
          computedManifest.version = diskManifest.version;
        }
        if (typeof diskManifest.lastUpdated === "string") {
          computedManifest.lastUpdated = diskManifest.lastUpdated;
        }
      } catch {
        // Keep computed manifest if disk manifest is malformed
      }
    }

    this.snapshot = {
      records: allRecords,
      byId,
      byFile,
      manifest: computedManifest,
    };

    this.notify();
    return this.snapshot;
  }

  public getRecords(): KnowledgeQaRecord[] {
    return this.load().records;
  }

  public getManifest(): KnowledgeQaManifest {
    return this.load().manifest;
  }

  public getRecordById(id: string): KnowledgeQaRecord | undefined {
    return this.load().byId.get(id);
  }

  private persistFileAndManifest(file: KnowledgeQaFile, byFile: Map<KnowledgeQaFile, KnowledgeQaRecord[]>): void {
    const filePath = resolveSafeKbFile(this.baseDir, file);
    atomicWriteJson(filePath, byFile.get(file) ?? []);
    const manifest = computeManifest(byFile, { duplicateCount: this.detectDuplicates(byFile).length });
    atomicWriteJson(resolveSafeKbFile(this.baseDir, "manifest.json"), manifest);
    this.load(true);
  }

  public detectDuplicates(byFile?: Map<KnowledgeQaFile, KnowledgeQaRecord[]>): Array<{
    id: string;
    question: string;
    reason: "duplicate_id" | "duplicate_question";
    firstId: string;
  }> {
    const source = byFile ?? this.load().byFile;
    const seenIds = new Set<string>();
    const seenQuestions = new Map<string, string>();
    const duplicates: Array<{
      id: string;
      question: string;
      reason: "duplicate_id" | "duplicate_question";
      firstId: string;
    }> = [];

    for (const meta of KNOWLEDGE_QA_FILES) {
      for (const rec of source.get(meta.file) ?? []) {
        if (seenIds.has(rec.id)) {
          duplicates.push({
            id: rec.id,
            question: rec.question,
            reason: "duplicate_id",
            firstId: rec.id,
          });
          continue;
        }
        seenIds.add(rec.id);

        const qKey = normalizeQuestionKey(rec.question);
        const existingId = seenQuestions.get(qKey);
        if (existingId) {
          duplicates.push({
            id: rec.id,
            question: rec.question,
            reason: "duplicate_question",
            firstId: existingId,
          });
        } else {
          seenQuestions.set(qKey, rec.id);
        }
      }
    }

    return duplicates;
  }

  public generateNextId(category: string, byFile?: Map<KnowledgeQaFile, KnowledgeQaRecord[]>): string {
    const file = CATEGORY_TO_FILE[category];
    const prefix = CATEGORY_TO_PREFIX[category];
    if (!file || !prefix) {
      throw new Error(`Unsupported category: ${category}`);
    }
    const list = (byFile ?? this.load().byFile).get(file) ?? [];
    let maxNum = 0;
    const re = new RegExp(`^${prefix}-(\\d+)$`);
    for (const rec of list) {
      const m = rec.id.match(re);
      if (m) {
        const n = Number(m[1]);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    }
    return `${prefix}-${String(maxNum + 1).padStart(4, "0")}`;
  }

  public createRecord(input: Omit<KnowledgeQaRecord, "id"> & { id?: string }): KnowledgeQaRecord {
    const snap = this.load();
    const targetFile = CATEGORY_TO_FILE[input.category];
    if (!targetFile) {
      throw new Error(`Invalid category: ${input.category}`);
    }

    const id = input.id ?? this.generateNextId(input.category, snap.byFile);
    if (snap.byId.has(id)) {
      throw new Error(`Record ID already exists: ${id}`);
    }

    const qKey = normalizeQuestionKey(input.question);
    const dupQ = snap.records.find((r) => normalizeQuestionKey(r.question) === qKey);
    if (dupQ) {
      throw new Error(`Duplicate question already exists under ID ${dupQ.id}`);
    }

    const record: KnowledgeQaRecord = {
      ...input,
      id,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    const nextByFile = new Map(snap.byFile);
    const list = [...(nextByFile.get(targetFile) ?? []), record];
    nextByFile.set(targetFile, list);
    this.persistFileAndManifest(targetFile, nextByFile);
    return record;
  }

  public updateRecord(
    id: string,
    patch: Partial<Omit<KnowledgeQaRecord, "id">>,
  ): KnowledgeQaRecord | null {
    const snap = this.load();
    const existing = snap.byId.get(id);
    if (!existing) return null;

    const updated: KnowledgeQaRecord = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    if (patch.question) {
      const qKey = normalizeQuestionKey(patch.question);
      const conflict = snap.records.find(
        (r) => r.id !== id && normalizeQuestionKey(r.question) === qKey,
      );
      if (conflict) {
        throw new Error(`Another record (${conflict.id}) already has that question.`);
      }
    }

    const oldFile = CATEGORY_TO_FILE[existing.category];
    const newFile = CATEGORY_TO_FILE[updated.category];
    const nextByFile = new Map(snap.byFile);

    if (oldFile === newFile) {
      const list = (nextByFile.get(oldFile) ?? []).map((r) => (r.id === id ? updated : r));
      nextByFile.set(oldFile, list);
      this.persistFileAndManifest(oldFile, nextByFile);
    } else {
      const oldList = (nextByFile.get(oldFile) ?? []).filter((r) => r.id !== id);
      const newList = [...(nextByFile.get(newFile) ?? []), updated];
      nextByFile.set(oldFile, oldList);
      nextByFile.set(newFile, newList);
      atomicWriteJson(resolveSafeKbFile(this.baseDir, oldFile), oldList);
      this.persistFileAndManifest(newFile, nextByFile);
    }

    return updated;
  }

  public deleteRecord(id: string): boolean {
    const snap = this.load();
    const existing = snap.byId.get(id);
    if (!existing) return false;

    const targetFile = CATEGORY_TO_FILE[existing.category];
    const nextByFile = new Map(snap.byFile);
    const list = (nextByFile.get(targetFile) ?? []).filter((r) => r.id !== id);
    nextByFile.set(targetFile, list);
    this.persistFileAndManifest(targetFile, nextByFile);
    return true;
  }

  public removeDuplicates(): { removedCount: number; removedIds: string[] } {
    const snap = this.load();
    const seenIds = new Set<string>();
    const seenQuestions = new Set<string>();
    const removedIds: string[] = [];
    const nextByFile = new Map<KnowledgeQaFile, KnowledgeQaRecord[]>();
    const touchedFiles: KnowledgeQaFile[] = [];

    for (const meta of KNOWLEDGE_QA_FILES) {
      const original = snap.byFile.get(meta.file) ?? [];
      const kept: KnowledgeQaRecord[] = [];
      for (const rec of original) {
        const qKey = normalizeQuestionKey(rec.question);
        if (seenIds.has(rec.id) || seenQuestions.has(qKey)) {
          removedIds.push(rec.id);
          continue;
        }
        seenIds.add(rec.id);
        seenQuestions.add(qKey);
        kept.push(rec);
      }
      nextByFile.set(meta.file, kept);
      if (kept.length !== original.length) {
        touchedFiles.push(meta.file);
      }
    }

    if (touchedFiles.length > 0) {
      for (const file of touchedFiles) {
        atomicWriteJson(resolveSafeKbFile(this.baseDir, file), nextByFile.get(file) ?? []);
      }
      const manifest = computeManifest(nextByFile, { duplicateCount: 0 });
      atomicWriteJson(resolveSafeKbFile(this.baseDir, "manifest.json"), manifest);
      this.load(true);
    }

    return { removedCount: removedIds.length, removedIds };
  }

  public importRecords(
    records: KnowledgeQaRecord[],
    options?: { replaceDuplicates?: boolean },
  ): { added: number; updated: number; skipped: number } {
    const snap = this.load();
    const nextByFile = new Map<KnowledgeQaFile, KnowledgeQaRecord[]>();
    for (const meta of KNOWLEDGE_QA_FILES) {
      nextByFile.set(meta.file, [...(snap.byFile.get(meta.file) ?? [])]);
    }

    const qMap = new Map<string, { file: KnowledgeQaFile; index: number }>();
    const idMap = new Map<string, { file: KnowledgeQaFile; index: number }>();

    for (const [file, list] of nextByFile.entries()) {
      list.forEach((rec, index) => {
        qMap.set(normalizeQuestionKey(rec.question), { file, index });
        idMap.set(rec.id, { file, index });
      });
    }

    let added = 0;
    let updated = 0;
    let skipped = 0;
    const touched = new Set<KnowledgeQaFile>();

    for (const raw of records) {
      const targetFile = CATEGORY_TO_FILE[raw.category];
      if (!targetFile) {
        skipped += 1;
        continue;
      }
      const qKey = normalizeQuestionKey(raw.question);
      const existingLoc = idMap.get(raw.id) ?? qMap.get(qKey);

      if (existingLoc) {
        if (options?.replaceDuplicates) {
          const list = nextByFile.get(existingLoc.file)!;
          list[existingLoc.index] = { ...raw, updatedAt: new Date().toISOString().slice(0, 10) };
          touched.add(existingLoc.file);
          updated += 1;
        } else {
          skipped += 1;
        }
        continue;
      }

      const list = nextByFile.get(targetFile)!;
      const idx = list.length;
      list.push({ ...raw, updatedAt: new Date().toISOString().slice(0, 10) });
      idMap.set(raw.id, { file: targetFile, index: idx });
      qMap.set(qKey, { file: targetFile, index: idx });
      touched.add(targetFile);
      added += 1;
    }

    if (touched.size > 0) {
      for (const file of touched) {
        atomicWriteJson(resolveSafeKbFile(this.baseDir, file), nextByFile.get(file) ?? []);
      }
      const manifest = computeManifest(nextByFile, {
        duplicateCount: this.detectDuplicates(nextByFile).length,
      });
      atomicWriteJson(resolveSafeKbFile(this.baseDir, "manifest.json"), manifest);
      this.load(true);
    }

    return { added, updated, skipped };
  }

  public exportDataset(): { manifest: KnowledgeQaManifest; records: KnowledgeQaRecord[] } {
    const snap = this.load();
    return {
      manifest: snap.manifest,
      records: snap.records,
    };
  }
}

export const defaultKnowledgeStore = new KnowledgeBaseStore();
