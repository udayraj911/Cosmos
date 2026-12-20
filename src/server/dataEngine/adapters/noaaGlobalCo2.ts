import { fetchAllowlistedText } from "../../security.ts";
import { getDataSourceById } from "../registry.ts";
import { buildScienceCacheKey, withPublicScienceCache } from "../cache.ts";
import { buildQualityReport, deduplicateObservations } from "../quality.ts";
import type {
  NormalizedDatasetResponse,
  ScientificDataset,
  ScientificObservation,
} from "../../../types/science.ts";

const NOAA_GLOBAL_CO2_URL = "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_gl.txt";

export function parseNoaaGlobalCo2Text(
  text: string,
  sourceUrl: string,
  fetchedAt: string,
): NormalizedDatasetResponse {
  const meta = getDataSourceById("noaa-gml-co2-global")!;
  const rows = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => line.split(/\s+/));

  const observations: ScientificObservation[] = [];
  let totalRawRecords = 0;
  let invalidValues = 0;

  for (const cols of rows) {
    const year = cols[0] ?? "";
    if (!/^\d{4}$/.test(year)) continue;
    totalRawRecords += 1;

    const mean = Number(cols[1]);
    const unc = cols[2] !== undefined ? Number(cols[2]) : null;
    if (!Number.isFinite(mean) || mean < 200 || mean > 1200) {
      invalidValues += 1;
      observations.push({
        datasetId: meta.id,
        source: meta.provider,
        variable: "co2_global_ppm",
        value: null,
        unit: "ppm",
        observedAt: year,
        latitude: null,
        longitude: null,
        retrievedAt: fetchedAt,
        dataType: "observation",
        qualityFlag: "INVALID_OUT_OF_RANGE",
        uncertainty: null,
      });
      continue;
    }

    observations.push({
      datasetId: meta.id,
      source: meta.provider,
      variable: "co2_global_ppm",
      value: Math.round(mean * 100) / 100,
      unit: "ppm",
      observedAt: year,
      latitude: null,
      longitude: null,
      retrievedAt: fetchedAt,
      dataType: "observation",
      qualityFlag: null,
      uncertainty: unc !== null && Number.isFinite(unc) ? Math.round(unc * 100) / 100 : null,
      metadata: {
        network: "NOAA Global Marine Surface Reference Network",
      },
    });
  }

  const { observations: deduped, duplicateCount } = deduplicateObservations(observations);
  const points = deduped
    .filter((o): o is ScientificObservation & { value: number } => o.value !== null)
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt))
    .map((o) => ({
      x: o.observedAt,
      y: o.value,
      secondaryY: typeof o.uncertainty === "number" ? o.uncertainty : undefined,
    }));

  if (points.length === 0) {
    throw new Error("Could not parse valid records from NOAA globally averaged CO2 feed.");
  }

  const quality = buildQualityReport({
    totalRawRecords,
    observations: deduped,
    invalidValues,
    duplicateTimestamps: duplicateCount,
    timezone: "UTC (annual global mean)",
    spatialResolution: meta.spatialResolution,
    fillValueRules: ["comment lines (#) ignored; non-numeric rows flagged invalid"],
    datasetUpdatedAt: points[points.length - 1].x,
    extraWarnings: [
      "Globally averaged over marine boundary layer sites — distinct from the single-station Mauna Loa Observatory series.",
    ],
  });

  const legacyDataset: ScientificDataset = {
    id: meta.id,
    title: "Atmospheric CO₂ — Globally Averaged Marine Surface",
    discipline: "Climate Science",
    description:
      "Annual globally averaged atmospheric carbon dioxide concentration derived by NOAA GML from well-mixed marine surface air monitoring sites around Earth.",
    xLabel: "Year",
    yLabel: "Global CO₂ Mean",
    yUnit: "ppm",
    secondaryLabel: "Uncertainty",
    secondaryUnit: "ppm",
    points,
    provenance: {
      sourceName: "NOAA Global Monitoring Laboratory (Global Marine Surface)",
      sourceUrl,
      fetchedAt,
      units: "ppm (parts per million, dry air mole fraction)",
      cadence: "Annual mean",
      caveats:
        "Averaged across global marine boundary layer stations. Differs slightly from Mauna Loa (Hawaii, 3,397 m), which starts earlier (1959).",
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

export async function fetchNoaaGlobalCo2(
  requestId?: string,
): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("noaa-gml-co2-global")!;
  const cacheKey = buildScienceCacheKey({ datasetId: meta.id });

  return withPublicScienceCache(
    cacheKey,
    "NOAA GML",
    meta.cacheTtlMs,
    async () => {
      const result = await fetchAllowlistedText(NOAA_GLOBAL_CO2_URL, { timeoutMs: 12_000 });
      return parseNoaaGlobalCo2Text(result.data, result.sourceUrl, result.fetchedAt);
    },
    requestId,
  );
}
