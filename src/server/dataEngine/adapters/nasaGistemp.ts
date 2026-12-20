import { fetchAllowlistedText } from "../../security.ts";
import { getDataSourceById } from "../registry.ts";
import { buildScienceCacheKey, withPublicScienceCache } from "../cache.ts";
import { buildQualityReport, deduplicateObservations } from "../quality.ts";
import type {
  NormalizedDatasetResponse,
  ScientificDataset,
  ScientificObservation,
} from "../../../types/science.ts";

const GISTEMP_URL = "https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv";

export function parseGistempCsv(
  csvText: string,
  sourceUrl: string,
  fetchedAt: string,
): NormalizedDatasetResponse {
  const meta = getDataSourceById("nasa-giss-gistemp-v4")!;
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const headerIdx = lines.findIndex((line) => line.startsWith("Year,"));
  if (headerIdx === -1) {
    throw new Error("Could not locate header row in NASA GISS GISTEMP v4 CSV.");
  }

  const headers = lines[headerIdx].split(",").map((h) => h.trim());
  const jdIdx = headers.indexOf("J-D");
  if (jdIdx === -1) {
    throw new Error("NASA GISS GISTEMP v4 CSV missing expected J-D annual column.");
  }

  const observations: ScientificObservation[] = [];
  let totalRawRecords = 0;
  let invalidValues = 0;

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    const year = cols[0];
    if (!/^\d{4}$/.test(year)) continue;

    totalRawRecords += 1;
    const rawJd = cols[jdIdx] ?? "";

    // CRITICAL: GISTEMP uses '***' for missing/incomplete values — preserve as null, never 0.
    if (rawJd === "" || rawJd.includes("*")) {
      observations.push({
        datasetId: meta.id,
        source: meta.provider,
        variable: "global_temp_anomaly_c",
        value: null,
        unit: "°C anomaly (vs 1951–1980)",
        observedAt: year,
        latitude: null,
        longitude: null,
        retrievedAt: fetchedAt,
        dataType: "observation",
        qualityFlag: "MISSING_INCOMPLETE_YEAR",
        metadata: {
          baseline: "1951-1980",
          rawToken: rawJd || "EMPTY",
        },
      });
      continue;
    }

    const parsed = Number(rawJd);
    if (!Number.isFinite(parsed) || parsed < -10 || parsed > 10) {
      invalidValues += 1;
      observations.push({
        datasetId: meta.id,
        source: meta.provider,
        variable: "global_temp_anomaly_c",
        value: null,
        unit: "°C anomaly (vs 1951–1980)",
        observedAt: year,
        latitude: null,
        longitude: null,
        retrievedAt: fetchedAt,
        dataType: "observation",
        qualityFlag: "INVALID_OUT_OF_RANGE",
      });
      continue;
    }

    // Collect seasonal means when complete (no '***')
    const seasons: Record<string, number | null> = {};
    for (const sKey of ["DJF", "MAM", "JJA", "SON"]) {
      const idx = headers.indexOf(sKey);
      const token = idx >= 0 ? cols[idx] : undefined;
      if (!token || token.includes("*")) {
        seasons[sKey] = null;
      } else {
        const val = Number(token);
        seasons[sKey] = Number.isFinite(val) ? Math.round(val * 100) / 100 : null;
      }
    }

    observations.push({
      datasetId: meta.id,
      source: meta.provider,
      variable: "global_temp_anomaly_c",
      value: Math.round(parsed * 100) / 100,
      unit: "°C anomaly (vs 1951–1980)",
      observedAt: year,
      latitude: null,
      longitude: null,
      retrievedAt: fetchedAt,
      dataType: "observation",
      qualityFlag: null,
      metadata: {
        baseline: "1951-1980",
        seasons,
      },
    });
  }

  const { observations: deduped, duplicateCount } = deduplicateObservations(observations);
  const validPoints = deduped
    .filter((o): o is ScientificObservation & { value: number } => o.value !== null)
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt))
    .map((o) => ({
      x: o.observedAt,
      y: o.value,
    }));

  if (validPoints.length === 0) {
    throw new Error("NASA GISS GISTEMP v4 CSV contained zero valid annual anomaly records.");
  }

  const latestValidYear = validPoints[validPoints.length - 1].x;
  const quality = buildQualityReport({
    totalRawRecords,
    observations: deduped,
    invalidValues,
    duplicateTimestamps: duplicateCount,
    timezone: "UTC (annual J-D mean)",
    spatialResolution: meta.spatialResolution,
    fillValueRules: ["'***' sentinel converted to null (never 0); incomplete calendar years omitted from annual trend chart"],
    datasetUpdatedAt: latestValidYear,
    extraWarnings: [
      "Values are temperature anomalies relative to the 1951–1980 global mean, NOT absolute air temperatures.",
    ],
  });

  const legacyDataset: ScientificDataset = {
    id: meta.id,
    title: "Global Land-Ocean Temperature Anomaly (NASA GISS GISTEMP v4)",
    discipline: "Climate Science",
    description:
      "Combined global surface temperature anomaly (land weather stations + sea surface observations) relative to the 1951–1980 climatological baseline.",
    xLabel: "Year",
    yLabel: "Temp Anomaly",
    yUnit: "°C",
    points: validPoints,
    provenance: {
      sourceName: "NASA Goddard Institute for Space Studies (GISTEMP v4)",
      sourceUrl,
      fetchedAt,
      units: "°C anomaly relative to 1951–1980 global mean",
      cadence: "Monthly updates; annual J-D mean shown",
      caveats:
        "Combines global land station and ocean measurements into a global surface anomaly. Do not confuse with local daily weather temperatures.",
    },
  };

  return {
    datasetId: meta.id,
    metadata: meta,
    observations: deduped,
    quality,
    provenance: legacyDataset.provenance,
    legacyDataset,
  };
}

export async function fetchNasaGistempGlobalAnomaly(
  requestId?: string,
): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("nasa-giss-gistemp-v4")!;
  const cacheKey = buildScienceCacheKey({ datasetId: meta.id });

  return withPublicScienceCache(
    cacheKey,
    "NASA GISS",
    meta.cacheTtlMs,
    async () => {
      const result = await fetchAllowlistedText(GISTEMP_URL, { timeoutMs: 14_000 });
      return parseGistempCsv(result.data, result.sourceUrl, result.fetchedAt);
    },
    requestId,
  );
}
