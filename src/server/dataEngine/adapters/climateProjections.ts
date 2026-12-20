import { fetchAllowlistedJson } from "../../security.ts";
import { getDataSourceById } from "../registry.ts";
import { buildScienceCacheKey, withPublicScienceCache } from "../cache.ts";
import { buildQualityReport, deduplicateObservations } from "../quality.ts";
import type {
  ClimateProjectionAnnualPoint,
  ClimateProjectionResponse,
  ScientificDataset,
  ScientificObservation,
} from "../../../types/science.ts";

export const ALLOWED_CMIP6_MODELS = [
  "EC_Earth3P_HR",
  "MPI_ESM1_2_XR",
] as const;

export type Cmip6ModelId = (typeof ALLOWED_CMIP6_MODELS)[number];

export const HISTORICAL_MODEL_CUTOFF_YEAR = 2024;

export interface ClimateProjectionQuery {
  latitude: number;
  longitude: number;
  startYear: number;
  endYear: number;
  models?: string[];
  label?: string;
}

interface OpenMeteoClimateApiPayload {
  latitude?: number;
  longitude?: number;
  daily?: Record<string, Array<string | number | null>>;
  daily_units?: Record<string, string>;
}

export function normalizeClimateModels(requested?: string[]): Cmip6ModelId[] {
  if (!requested || requested.length === 0) {
    return [...ALLOWED_CMIP6_MODELS];
  }
  const unique = new Set<Cmip6ModelId>();
  for (const m of requested) {
    const trimmed = m.trim();
    if ((ALLOWED_CMIP6_MODELS as readonly string[]).includes(trimmed)) {
      unique.add(trimmed as Cmip6ModelId);
    } else {
      throw new Error(
        `Unsupported CMIP6 model "${trimmed}". Allowed: ${ALLOWED_CMIP6_MODELS.join(", ")}.`,
      );
    }
  }
  return Array.from(unique);
}

export function parseClimateProjectionPayload(
  payload: OpenMeteoClimateApiPayload,
  params: {
    latitude: number;
    longitude: number;
    startYear: number;
    endYear: number;
    models: Cmip6ModelId[];
    label: string;
    sourceUrl: string;
    fetchedAt: string;
  },
): ClimateProjectionResponse {
  const meta = getDataSourceById("open-meteo-cmip6")!;
  const daily = payload.daily;
  const times = Array.isArray(daily?.time) ? (daily!.time as string[]) : [];
  if (!daily || times.length === 0) {
    throw new Error("Open-Meteo CMIP6 API returned no daily climate simulation records.");
  }

  type Bucket = {
    tempSum: number;
    tempCount: number;
    minSum: number;
    minCount: number;
    maxSum: number;
    maxCount: number;
    precipSum: number;
    precipCount: number;
  };

  const yearModelBuckets = new Map<string, Map<Cmip6ModelId, Bucket>>();
  let missingCount = 0;

  for (let i = 0; i < times.length; i++) {
    const dateStr = times[i];
    const year = typeof dateStr === "string" ? dateStr.slice(0, 4) : "";
    if (!/^\d{4}$/.test(year)) continue;

    let byModel = yearModelBuckets.get(year);
    if (!byModel) {
      byModel = new Map<Cmip6ModelId, Bucket>();
      yearModelBuckets.set(year, byModel);
    }

    for (const model of params.models) {
      let b = byModel.get(model);
      if (!b) {
        b = { tempSum: 0, tempCount: 0, minSum: 0, minCount: 0, maxSum: 0, maxCount: 0, precipSum: 0, precipCount: 0 };
        byModel.set(model, b);
      }

      const tMean = daily[`temperature_2m_mean_${model}`]?.[i];
      if (typeof tMean === "number" && Number.isFinite(tMean)) {
        b.tempSum += tMean;
        b.tempCount += 1;
      } else {
        missingCount += 1;
      }

      const tMin = daily[`temperature_2m_min_${model}`]?.[i];
      if (typeof tMin === "number" && Number.isFinite(tMin)) {
        b.minSum += tMin;
        b.minCount += 1;
      }

      const tMax = daily[`temperature_2m_max_${model}`]?.[i];
      if (typeof tMax === "number" && Number.isFinite(tMax)) {
        b.maxSum += tMax;
        b.maxCount += 1;
      }

      const pSum = daily[`precipitation_sum_${model}`]?.[i];
      if (typeof pSum === "number" && Number.isFinite(pSum) && pSum >= 0) {
        b.precipSum += pSum;
        b.precipCount += 1;
      }
    }
  }

  const annual: ClimateProjectionAnnualPoint[] = [];
  const observations: ScientificObservation[] = [];

  for (const year of Array.from(yearModelBuckets.keys()).sort((a, b) => a.localeCompare(b))) {
    const byModelMap = yearModelBuckets.get(year)!;
    const isProjection = Number(year) > HISTORICAL_MODEL_CUTOFF_YEAR;
    const modelTemps: number[] = [];
    const modelMins: number[] = [];
    const modelMaxs: number[] = [];
    const modelPrecips: number[] = [];
    const byModelOut: Record<string, { tempMeanC: number | null; precipSumMm: number | null }> = {};

    for (const model of params.models) {
      const b = byModelMap.get(model);
      if (!b || b.tempCount < 100) {
        byModelOut[model] = { tempMeanC: null, precipSumMm: null };
        continue;
      }
      const meanT = Math.round((b.tempSum / b.tempCount) * 100) / 100;
      const meanP = b.precipCount > 100 ? Math.round(b.precipSum * 10) / 10 : null;
      modelTemps.push(meanT);
      if (b.minCount > 100) modelMins.push(b.minSum / b.minCount);
      if (b.maxCount > 100) modelMaxs.push(b.maxSum / b.maxCount);
      if (meanP !== null) modelPrecips.push(meanP);
      byModelOut[model] = { tempMeanC: meanT, precipSumMm: meanP };
    }

    if (modelTemps.length === 0) continue;

    const avg = (arr: number[]) => arr.reduce((acc, v) => acc + v, 0) / arr.length;
    const ensembleTemp = Math.round(avg(modelTemps) * 100) / 100;
    const ensembleMin = modelMins.length ? Math.round(avg(modelMins) * 100) / 100 : null;
    const ensembleMax = modelMaxs.length ? Math.round(avg(modelMaxs) * 100) / 100 : null;
    const ensemblePrecip = modelPrecips.length ? Math.round(avg(modelPrecips) * 10) / 10 : null;
    const spreadMin = Math.round(Math.min(...modelTemps) * 100) / 100;
    const spreadMax = Math.round(Math.max(...modelTemps) * 100) / 100;

    annual.push({
      year,
      isProjection,
      tempMeanC: ensembleTemp,
      tempMinC: ensembleMin,
      tempMaxC: ensembleMax,
      precipSumMm: ensemblePrecip,
      modelSpreadMinC: spreadMin,
      modelSpreadMaxC: spreadMax,
      byModel: byModelOut,
    });

    observations.push({
      datasetId: meta.id,
      source: meta.provider,
      variable: "cmip6_temperature_2m_mean_annual",
      value: ensembleTemp,
      unit: "degC",
      observedAt: year,
      latitude: params.latitude,
      longitude: params.longitude,
      retrievedAt: params.fetchedAt,
      dataType: "model_projection",
      qualityFlag: isProjection ? "MODEL_PROJECTION_FUTURE" : "MODEL_SIMULATION_HISTORICAL",
      uncertainty: modelTemps.length > 1 ? Math.round((spreadMax - spreadMin) * 100) / 100 : null,
      metadata: {
        models: params.models,
        isProjection,
        spreadMinC: spreadMin,
        spreadMaxC: spreadMax,
      },
    });
  }

  if (annual.length === 0) {
    throw new Error("Open-Meteo CMIP6 query yielded zero complete annual summaries.");
  }

  const { observations: deduped, duplicateCount } = deduplicateObservations(observations);

  const quality = buildQualityReport({
    totalRawRecords: annual.length,
    observations: deduped,
    invalidValues: 0,
    duplicateTimestamps: duplicateCount,
    timezone: "UTC (annual climate model aggregation)",
    spatialResolution: meta.spatialResolution,
    fillValueRules: [
      `Years with <100 valid simulated days omitted; ${missingCount} missing daily model values skipped.`,
    ],
    datasetUpdatedAt: annual[annual.length - 1].year,
    extraWarnings: [
      "All values are CMIP6 HighResMIP climate model simulations (NOT direct future weather forecasts or thermometer measurements).",
      "Linear bias correction against ERA5-Land is applied by Open-Meteo.",
    ],
  });

  const legacyDataset: ScientificDataset = {
    id: `${meta.id}-${params.latitude.toFixed(1)}-${params.longitude.toFixed(1)}-${params.startYear}-${params.endYear}`,
    title: `CMIP6 Climate Projections — ${params.label} (${params.startYear}–${params.endYear})`,
    discipline: "Climate Science",
    description: `HighResMIP multi-model climate simulation (${params.models.join(", ")}) with ERA5-Land linear bias correction. Years after ${HISTORICAL_MODEL_CUTOFF_YEAR} are model projections, not measured future data.`,
    xLabel: "Year",
    yLabel: "Modeled Mean Temp",
    yUnit: "°C",
    secondaryLabel: "Modeled Precip",
    secondaryUnit: "mm",
    points: annual
      .filter((a) => a.tempMeanC !== null)
      .map((a) => ({
        x: a.year,
        y: a.tempMeanC!,
        secondaryY: a.precipSumMm ?? undefined,
        label: a.isProjection ? `${a.year} (projection)` : `${a.year} (historical sim)`,
      })),
    provenance: {
      sourceName: "Open-Meteo Climate Change API (CMIP6 HighResMIP)",
      sourceUrl: params.sourceUrl,
      fetchedAt: params.fetchedAt,
      units: "°C (annual mean 2m temp) · mm (annual precipitation)",
      cadence: "CMIP6 HighResMIP annual aggregation",
      caveats:
        "Model projections represent climate pathways and multi-model uncertainty — NOT exact weather on a future date.",
    },
  };

  return {
    datasetId: meta.id,
    metadata: meta,
    location: {
      label: params.label,
      latitude: params.latitude,
      longitude: params.longitude,
    },
    models: params.models,
    scenarioLabel: "CMIP6 HighResMIP (highres-future / hist-1950)",
    biasCorrection: "Linear quantile bias-correction vs. ERA5-Land reanalysis (Open-Meteo default)",
    historicalCutoffYear: HISTORICAL_MODEL_CUTOFF_YEAR,
    startYear: params.startYear,
    endYear: params.endYear,
    annual,
    uncertaintyNote:
      params.models.length > 1
        ? `Multi-model spread shows the min–max range across ${params.models.join(" and ")}. Wider spread indicates higher model uncertainty.`
        : "Single model selected. Select multiple models to inspect inter-model spread and uncertainty.",
    quality,
    provenance: legacyDataset.provenance,
    legacyDataset,
  };
}

export async function fetchClimateProjections(
  query: ClimateProjectionQuery,
  requestId?: string,
): Promise<ClimateProjectionResponse> {
  const meta = getDataSourceById("open-meteo-cmip6")!;
  const lat = Math.max(-85, Math.min(85, query.latitude));
  const lon = Math.max(-180, Math.min(180, query.longitude));
  const startYear = Math.max(1950, Math.min(2049, Math.floor(query.startYear)));
  const endYear = Math.max(startYear, Math.min(2050, Math.floor(query.endYear)));
  if (endYear - startYear > 75) {
    throw new Error("Projection window cannot exceed 75 years per request.");
  }

  const models = normalizeClimateModels(query.models);
  const label = query.label?.trim() || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;

  const cacheKey = buildScienceCacheKey({
    datasetId: meta.id,
    latitude: lat,
    longitude: lon,
    startDate: `${startYear}-01-01`,
    endDate: `${endYear}-12-31`,
    variables: [...models],
  });

  return withPublicScienceCache(
    cacheKey,
    "Open-Meteo CMIP6",
    meta.cacheTtlMs,
    async () => {
      const url =
        `https://climate-api.open-meteo.com/v1/climate` +
        `?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
        `&start_date=${startYear}-01-01&end_date=${endYear}-12-31` +
        `&models=${models.join(",")}` +
        `&daily=temperature_2m_mean,temperature_2m_max,temperature_2m_min,precipitation_sum` +
        `&bias_correction=true`;

      const result = await fetchAllowlistedJson<OpenMeteoClimateApiPayload>(url, {
        timeoutMs: 18_000,
      });

      return parseClimateProjectionPayload(result.data, {
        latitude: lat,
        longitude: lon,
        startYear,
        endYear,
        models,
        label,
        sourceUrl: result.sourceUrl,
        fetchedAt: result.fetchedAt,
      });
    },
    requestId,
  );
}
