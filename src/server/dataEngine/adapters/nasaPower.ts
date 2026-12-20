import { fetchAllowlistedJson } from "../../security.ts";
import { getDataSourceById } from "../registry.ts";
import { buildScienceCacheKey, withPublicScienceCache } from "../cache.ts";
import {
  buildQualityReport,
  deduplicateObservations,
  normalizeNumericValue,
  normalizeUtcTimestamp,
  observationsToScientificDataset,
} from "../quality.ts";
import type {
  NormalizedDatasetResponse,
  ScientificObservation,
} from "../../../types/science.ts";

export interface NasaPowerQuery {
  latitude: number;
  longitude: number;
  startDate: string; // YYYYMMDD or YYYY-MM-DD
  endDate: string; // YYYYMMDD or YYYY-MM-DD
  parameters?: string[];
  label?: string;
}

interface PowerParamMeta {
  label: string;
  unit: string;
  min: number;
  max: number;
  description: string;
}

const ALLOWED_POWER_PARAMS: Record<string, PowerParamMeta> = {
  T2M: {
    label: "2m Air Temperature",
    unit: "degC",
    min: -95,
    max: 65,
    description: "Daily mean air temperature at 2 meters above surface",
  },
  T2M_MAX: {
    label: "2m Max Air Temperature",
    unit: "degC",
    min: -95,
    max: 70,
    description: "Daily maximum air temperature at 2 meters above surface",
  },
  T2M_MIN: {
    label: "2m Min Air Temperature",
    unit: "degC",
    min: -100,
    max: 60,
    description: "Daily minimum air temperature at 2 meters above surface",
  },
  ALLSKY_SFC_SW_DWN: {
    label: "All-Sky Solar Irradiance",
    unit: "kW-hr/m^2/day",
    min: 0,
    max: 16,
    description: "Total solar insolation incident on a horizontal surface",
  },
  PRECTOTCORR: {
    label: "Precipitation (Bias-Corrected)",
    unit: "mm/day",
    min: 0,
    max: 1500,
    description: "Daily bias-corrected total precipitation",
  },
  RH2M: {
    label: "2m Relative Humidity",
    unit: "%",
    min: 0,
    max: 100,
    description: "Daily mean relative humidity at 2 meters above surface",
  },
};

export const NASA_POWER_DEFAULT_PARAMS = ["T2M", "ALLSKY_SFC_SW_DWN"] as const;

function toCompactPowerDate(dateStr: string): string {
  const clean = dateStr.trim().replace(/-/g, "");
  if (!/^\d{8}$/.test(clean)) {
    throw new Error(`Invalid NASA POWER date format "${dateStr}". Expected YYYY-MM-DD or YYYYMMDD.`);
  }
  const iso = normalizeUtcTimestamp(clean);
  if (!iso) {
    throw new Error(`Invalid calendar date "${dateStr}".`);
  }
  return clean;
}

export function validatePowerDateRange(startCompact: string, endCompact: string): void {
  const startMs = Date.parse(normalizeUtcTimestamp(startCompact)!);
  const endMs = Date.parse(normalizeUtcTimestamp(endCompact)!);
  const earliestMs = Date.parse("1981-01-01T00:00:00Z");
  const todayUtcMs = Date.UTC(
    new Date().getUTCFullYear(),
    new Date().getUTCMonth(),
    new Date().getUTCDate(),
  );

  if (startMs < earliestMs) {
    throw new Error("NASA POWER daily data begins on 1981-01-01.");
  }
  if (startMs > endMs) {
    throw new Error("Start date must be on or before end date.");
  }
  if (endMs > todayUtcMs) {
    throw new Error("End date cannot be in the future.");
  }
  const diffDays = (endMs - startMs) / (24 * 60 * 60_000);
  if (diffDays > 366 * 2) {
    throw new Error("NASA POWER daily point query window cannot exceed 2 years per request.");
  }
}

interface NasaPowerApiResponse {
  type?: string;
  geometry?: { coordinates?: number[] };
  header?: {
    title?: string;
    fill_value?: number;
    time_standard?: string;
    start?: string;
    end?: string;
  };
  properties?: {
    parameter?: Record<string, Record<string, number | string | null>>;
  };
  parameters?: Record<string, { units?: string; longname?: string }>;
  messages?: string[];
}

export function normalizeNasaPowerPayload(
  payload: NasaPowerApiResponse,
  opts: {
    latitude: number;
    longitude: number;
    parameters: string[];
    sourceUrl: string;
    fetchedAt: string;
    locationLabel?: string;
  },
): NormalizedDatasetResponse {
  const meta = getDataSourceById("nasa-power-daily")!;
  const paramMap = payload?.properties?.parameter;
  if (!paramMap || typeof paramMap !== "object") {
    throw new Error("NASA POWER returned malformed JSON (missing properties.parameter).");
  }

  const fillVal =
    typeof payload.header?.fill_value === "number" && Number.isFinite(payload.header.fill_value)
      ? payload.header.fill_value
      : -999;
  const fillValues = [...new Set([fillVal, -999, -999.0])];

  const resolvedLon =
    typeof payload.geometry?.coordinates?.[0] === "number"
      ? payload.geometry.coordinates[0]
      : opts.longitude;
  const resolvedLat =
    typeof payload.geometry?.coordinates?.[1] === "number"
      ? payload.geometry.coordinates[1]
      : opts.latitude;

  const rawObs: ScientificObservation[] = [];
  let totalRawRecords = 0;
  let invalidValues = 0;

  for (const paramKey of opts.parameters) {
    const def = ALLOWED_POWER_PARAMS[paramKey];
    if (!def) continue;
    const series = paramMap[paramKey];
    if (!series || typeof series !== "object") continue;

    const unit = payload.parameters?.[paramKey]?.units?.trim() || def.unit;
    for (const [rawDate, rawVal] of Object.entries(series)) {
      totalRawRecords += 1;
      const observedAt = normalizeUtcTimestamp(rawDate);
      if (!observedAt) {
        invalidValues += 1;
        continue;
      }

      const check = normalizeNumericValue(rawVal, {
        fillValues,
        min: def.min,
        max: def.max,
      });
      if (check.category === "invalid") {
        invalidValues += 1;
      }

      rawObs.push({
        datasetId: meta.id,
        source: meta.provider,
        variable: paramKey,
        value: check.value,
        unit,
        observedAt,
        latitude: Number(resolvedLat.toFixed(4)),
        longitude: Number(resolvedLon.toFixed(4)),
        retrievedAt: opts.fetchedAt,
        dataType: meta.dataType,
        qualityFlag: check.qualityFlag,
        uncertainty: null,
        metadata: {
          variableLabel: def.label,
          timeStandard: payload.header?.time_standard ?? "UTC",
        },
      });
    }
  }

  const { observations, duplicateCount } = deduplicateObservations(rawObs);
  const validCount = observations.filter((o) => o.value !== null).length;

  if (observations.length === 0 || validCount === 0) {
    throw new Error(
      "NASA POWER returned no valid observations for this coordinate and date range (all values missing or fill-flagged).",
    );
  }

  const quality = buildQualityReport({
    totalRawRecords,
    observations,
    invalidValues,
    duplicateTimestamps: duplicateCount,
    timezone: payload.header?.time_standard ?? "UTC",
    spatialResolution: meta.spatialResolution,
    fillValueRules: fillValues.map((v) => `${v} -> null (MISSING_FILL_VALUE)`),
    datasetUpdatedAt: payload.header?.end ? normalizeUtcTimestamp(payload.header.end) : null,
    extraWarnings: Array.isArray(payload.messages)
      ? payload.messages.filter((m): m is string => typeof m === "string" && m.trim().length > 0).slice(0, 3)
      : undefined,
  });

  const provenance = {
    sourceName: meta.provider,
    sourceUrl: opts.sourceUrl,
    fetchedAt: opts.fetchedAt,
    units: opts.parameters.map((p) => `${p} (${ALLOWED_POWER_PARAMS[p]?.unit ?? "unknown"})`).join(" · "),
    cadence: meta.updateFrequency,
    caveats: meta.limitations,
  };

  const primaryVar = opts.parameters[0];
  const secondaryVar = opts.parameters[1];
  const primaryDef = ALLOWED_POWER_PARAMS[primaryVar];
  const secondaryDef = secondaryVar ? ALLOWED_POWER_PARAMS[secondaryVar] : undefined;
  const label = opts.locationLabel || `${opts.latitude.toFixed(2)}°, ${opts.longitude.toFixed(2)}°`;

  const legacyDataset = observationsToScientificDataset({
    id: `nasa-power-${opts.latitude.toFixed(1)}-${opts.longitude.toFixed(1)}-${opts.parameters.join("-")}`,
    title: `NASA POWER Daily — ${label}`,
    discipline: "Climate Science",
    description: `${primaryDef.label}${secondaryDef ? ` and ${secondaryDef.label}` : ""} from NASA LaRC POWER (reanalysis/satellite-derived).`,
    xLabel: "Date (UTC)",
    primaryVariable: primaryVar,
    primaryLabel: primaryDef.label,
    primaryUnit: primaryDef.unit,
    secondaryVariable: secondaryVar,
    secondaryLabel: secondaryDef?.label,
    secondaryUnit: secondaryDef?.unit,
    observations,
    provenance,
    quality,
  });

  return {
    datasetId: meta.id,
    metadata: meta,
    observations,
    quality,
    provenance,
    legacyDataset,
  };
}

export async function fetchNasaPowerDaily(
  query: NasaPowerQuery,
  requestId?: string,
): Promise<NormalizedDatasetResponse> {
  const lat = Math.max(-89.5, Math.min(89.5, query.latitude));
  const lon = Math.max(-180, Math.min(180, query.longitude));
  const startCompact = toCompactPowerDate(query.startDate);
  const endCompact = toCompactPowerDate(query.endDate);
  validatePowerDateRange(startCompact, endCompact);

  const requestedParams = (query.parameters?.length ? query.parameters : [...NASA_POWER_DEFAULT_PARAMS])
    .map((p) => p.trim().toUpperCase())
    .filter((p) => p in ALLOWED_POWER_PARAMS);

  if (requestedParams.length === 0) {
    throw new Error(
      `Unsupported NASA POWER parameters. Allowed: ${Object.keys(ALLOWED_POWER_PARAMS).join(", ")}.`,
    );
  }
  const uniqueParams = [...new Set(requestedParams)].slice(0, 6);

  const meta = getDataSourceById("nasa-power-daily")!;
  const cacheKey = buildScienceCacheKey({
    datasetId: meta.id,
    latitude: lat,
    longitude: lon,
    variables: uniqueParams,
    startDate: startCompact,
    endDate: endCompact,
  });

  return withPublicScienceCache(
    cacheKey,
    "NASA POWER",
    meta.cacheTtlMs,
    async () => {
      const url =
        `https://power.larc.nasa.gov/api/temporal/daily/point` +
        `?parameters=${encodeURIComponent(uniqueParams.join(","))}` +
        `&community=RE` +
        `&longitude=${lon.toFixed(4)}` +
        `&latitude=${lat.toFixed(4)}` +
        `&start=${startCompact}` +
        `&end=${endCompact}` +
        `&format=JSON` +
        `&time-standard=UTC`;

      const result = await fetchAllowlistedJson<NasaPowerApiResponse>(url, { timeoutMs: 16_000 });
      return normalizeNasaPowerPayload(result.data, {
        latitude: lat,
        longitude: lon,
        parameters: uniqueParams,
        sourceUrl: result.sourceUrl,
        fetchedAt: result.fetchedAt,
        locationLabel: query.label,
      });
    },
    requestId,
  );
}
