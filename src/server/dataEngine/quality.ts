import type {
  DataProvenance,
  DataQualityReport,
  ScientificDataset,
  ScientificObservation,
} from "../../types/science.ts";

export interface NumericValidationResult {
  value: number | null;
  qualityFlag: string | null;
  category: "valid" | "missing" | "invalid";
}

const MISSING_STRING_TOKENS = new Set([
  "",
  "null",
  "none",
  "nan",
  "na",
  "n/a",
  "-",
  "--",
  "---",
  ".",
]);

/**
 * Validate and normalize a numeric scientific measurement.
 * Never silently converts missing, fill, or invalid values to zero.
 */
export function normalizeNumericValue(
  raw: unknown,
  opts: {
    fillValues?: number[];
    min?: number;
    max?: number;
  } = {},
): NumericValidationResult {
  if (raw === null || raw === undefined) {
    return { value: null, qualityFlag: "MISSING_VALUE", category: "missing" };
  }

  if (typeof raw === "string") {
    const trimmed = raw.trim().toLowerCase();
    if (MISSING_STRING_TOKENS.has(trimmed)) {
      return { value: null, qualityFlag: "MISSING_VALUE", category: "missing" };
    }
  }

  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(num)) {
    return { value: null, qualityFlag: "INVALID_NON_NUMERIC", category: "invalid" };
  }

  const fillValues = opts.fillValues ?? [];
  for (const fill of fillValues) {
    if (num === fill || Math.abs(num - fill) < 1e-6) {
      return {
        value: null,
        qualityFlag: `MISSING_FILL_VALUE:${fill}`,
        category: "missing",
      };
    }
  }

  if (opts.min !== undefined && num < opts.min) {
    return { value: null, qualityFlag: `OUT_OF_RANGE_LOW:<${opts.min}`, category: "invalid" };
  }
  if (opts.max !== undefined && num > opts.max) {
    return { value: null, qualityFlag: `OUT_OF_RANGE_HIGH:>${opts.max}`, category: "invalid" };
  }

  return { value: num, qualityFlag: null, category: "valid" };
}

/**
 * Normalize YYYYMMDD, YYYY-MM-DD, YYYY, or ISO timestamps into UTC ISO strings/dates.
 * Returns null if the input cannot be parsed as a valid date.
 */
export function normalizeUtcTimestamp(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const s = String(raw).trim();
  if (!s) return null;

  // Compact YYYYMMDD (used by NASA POWER daily point)
  if (/^\d{8}$/.test(s)) {
    const yyyy = Number(s.slice(0, 4));
    const mm = Number(s.slice(4, 6));
    const dd = Number(s.slice(6, 8));
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    const d = new Date(Date.UTC(yyyy, mm - 1, dd));
    if (d.getUTCFullYear() !== yyyy || d.getUTCMonth() !== mm - 1 || d.getUTCDate() !== dd) {
      return null;
    }
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }

  // Year-only YYYY (e.g. NOAA GML annual mean CO2)
  if (/^\d{4}$/.test(s)) {
    return s;
  }

  // ISO date YYYY-MM-DD (reject JS Date rollover like 2026-02-30 -> 2026-03-02)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [yyyy, mm, dd] = s.split("-").map(Number);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    const d = new Date(Date.UTC(yyyy, mm - 1, dd));
    if (
      Number.isNaN(d.getTime()) ||
      d.getUTCFullYear() !== yyyy ||
      d.getUTCMonth() !== mm - 1 ||
      d.getUTCDate() !== dd
    ) {
      return null;
    }
    return s;
  }

  // Space-separated UTC timestamp (e.g. NOAA SWPC "2026-12-19 06:00:00.000")
  const candidate = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(s) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)
    ? `${s.replace(" ", "T")}Z`
    : s;
  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

/**
 * Deduplicate observations sharing the same (variable, observedAt, lat, lon).
 * Prefers a valid non-null reading over a missing/flagged duplicate.
 */
export function deduplicateObservations(
  observations: ScientificObservation[],
): { observations: ScientificObservation[]; duplicateCount: number } {
  const byKey = new Map<string, ScientificObservation>();
  let duplicateCount = 0;

  for (const obs of observations) {
    const key = `${obs.variable}|${obs.observedAt}|${obs.latitude ?? "x"}|${obs.longitude ?? "x"}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, obs);
      continue;
    }
    duplicateCount += 1;
    // Prefer non-null valid observation over a null/missing duplicate.
    if (existing.value === null && obs.value !== null) {
      byKey.set(key, {
        ...obs,
        qualityFlag: obs.qualityFlag ?? "DEDUPLICATED_KEPT_VALID",
      });
    }
  }

  const deduped = Array.from(byKey.values()).sort((a, b) =>
    a.observedAt.localeCompare(b.observedAt) || a.variable.localeCompare(b.variable),
  );
  return { observations: deduped, duplicateCount };
}

export function buildQualityReport(params: {
  totalRawRecords: number;
  observations: ScientificObservation[];
  invalidValues: number;
  duplicateTimestamps: number;
  timezone: string;
  spatialResolution: string;
  fillValueRules: string[];
  datasetUpdatedAt?: string | null;
  extraWarnings?: string[];
}): DataQualityReport {
  let validObservations = 0;
  let missingValues = 0;

  for (const obs of params.observations) {
    if (obs.value !== null && Number.isFinite(obs.value)) {
      validObservations += 1;
    } else if (obs.qualityFlag?.startsWith("MISSING")) {
      missingValues += 1;
    }
  }

  const warnings: string[] = [...(params.extraWarnings ?? [])];
  if (missingValues > 0) {
    warnings.push(
      `${missingValues} missing or fill-flagged value(s) were preserved as null (never replaced with zero).`,
    );
  }
  if (params.invalidValues > 0) {
    warnings.push(`${params.invalidValues} invalid or out-of-range value(s) were excluded and flagged.`);
  }
  if (params.duplicateTimestamps > 0) {
    warnings.push(`${params.duplicateTimestamps} duplicate timestamp record(s) were deduplicated.`);
  }

  const isPartial = params.totalRawRecords > 0 && (missingValues > 0 || params.invalidValues > 0);

  return {
    totalRawRecords: params.totalRawRecords,
    validObservations,
    missingValues,
    invalidValues: params.invalidValues,
    duplicateTimestamps: params.duplicateTimestamps,
    timezone: params.timezone,
    spatialResolution: params.spatialResolution,
    fillValueRules: params.fillValueRules,
    datasetUpdatedAt: params.datasetUpdatedAt ?? null,
    isPartial,
    warnings,
  };
}

/**
 * Convert validated observations for a primary variable (and optional secondary variable)
 * into a backward-compatible ScientificDataset for DataChart, Data Studio, and AI Science.
 * Strictly skips null observations instead of zero-filling.
 */
export function observationsToScientificDataset(params: {
  id: string;
  title: string;
  discipline: ScientificDataset["discipline"];
  description: string;
  xLabel: string;
  primaryVariable: string;
  primaryLabel: string;
  primaryUnit: string;
  secondaryVariable?: string;
  secondaryLabel?: string;
  secondaryUnit?: string;
  observations: ScientificObservation[];
  provenance: DataProvenance;
  quality?: DataQualityReport;
}): ScientificDataset {
  const secondaryByTime = new Map<string, number>();
  if (params.secondaryVariable) {
    for (const obs of params.observations) {
      if (obs.variable === params.secondaryVariable && obs.value !== null && Number.isFinite(obs.value)) {
        secondaryByTime.set(obs.observedAt, obs.value);
      }
    }
  }

  const points = params.observations
    .filter((obs) => obs.variable === params.primaryVariable && obs.value !== null && Number.isFinite(obs.value))
    .map((obs) => ({
      x: obs.observedAt,
      y: Math.round((obs.value as number) * 100) / 100,
      ...(params.secondaryVariable && secondaryByTime.has(obs.observedAt)
        ? { secondaryY: Math.round((secondaryByTime.get(obs.observedAt) as number) * 100) / 100 }
        : {}),
    }));

  const qualityNote =
    params.quality && params.quality.missingValues > 0
      ? ` Missing/fill values preserved as null: ${params.quality.missingValues} (omitted from plotted line).`
      : "";

  return {
    id: params.id,
    title: params.title,
    discipline: params.discipline,
    description: params.description,
    xLabel: params.xLabel,
    yLabel: params.primaryLabel,
    yUnit: params.primaryUnit,
    ...(params.secondaryLabel ? { secondaryLabel: params.secondaryLabel } : {}),
    ...(params.secondaryUnit ? { secondaryUnit: params.secondaryUnit } : {}),
    points,
    provenance: {
      ...params.provenance,
      caveats: `${params.provenance.caveats ?? ""}${qualityNote}`.trim() || undefined,
    },
  };
}
