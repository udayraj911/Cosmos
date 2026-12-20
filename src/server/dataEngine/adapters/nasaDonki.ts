import { fetchAllowlistedJson } from "../../security.ts";
import { getDataSourceById } from "../registry.ts";
import { buildScienceCacheKey, withPublicScienceCache } from "../cache.ts";
import {
  buildQualityReport,
  deduplicateObservations,
  normalizeNumericValue,
  normalizeUtcTimestamp,
} from "../quality.ts";
import type {
  DonkiEventItem,
  NormalizedDatasetResponse,
  ScientificObservation,
} from "../../../types/science.ts";

export type DonkiEventType = "FLR" | "CME" | "GST";

export interface DonkiQuery {
  type: DonkiEventType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

interface RawFlr {
  flrID?: string;
  beginTime?: string;
  peakTime?: string;
  classType?: string;
  sourceLocation?: string;
  link?: string;
  note?: string;
}

interface RawCme {
  activityID?: string;
  startTime?: string;
  link?: string;
  note?: string;
  cmeAnalyses?: Array<{ speed?: number | null; isMostAccurate?: boolean }>;
}

interface RawGst {
  gstID?: string;
  startTime?: string;
  link?: string;
  allKpIndex?: Array<{ kpIndex?: number | string | null; observedTime?: string }>;
}

function validateDonkiWindow(startDate: string, endDate: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new Error("DONKI startDate and endDate must use YYYY-MM-DD format.");
  }
  const s = Date.parse(`${startDate}T00:00:00Z`);
  const e = Date.parse(`${endDate}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e) || s > e) {
    throw new Error("Invalid DONKI date range.");
  }
  if ((e - s) / (24 * 60 * 60_000) > 60) {
    throw new Error("DONKI query window cannot exceed 60 days.");
  }
}

export async function fetchNasaDonkiEvents(
  query: DonkiQuery,
  requestId?: string,
): Promise<{
  events: DonkiEventItem[];
  normalized: NormalizedDatasetResponse;
}> {
  const safeType = query.type;
  validateDonkiWindow(query.startDate, query.endDate);
  const meta = getDataSourceById("nasa-donki-space-weather")!;

  const cacheKey = buildScienceCacheKey({
    datasetId: meta.id,
    startDate: query.startDate,
    endDate: query.endDate,
    extra: { type: safeType },
  });

  return withPublicScienceCache(
    cacheKey,
    "NASA DONKI",
    meta.cacheTtlMs,
    async () => {
      // Primary: NASA CCMC keyless DONKI gateway. Fallback: api.nasa.gov/DONKI with NASA_API_KEY / DEMO_KEY.
      const ccmcUrl = `https://ccmc.gsfc.nasa.gov/DONKI-API/get/${safeType}?startDate=${query.startDate}&endDate=${query.endDate}`;
      const apiKey = process.env.NASA_API_KEY || "DEMO_KEY";
      const nasaApiUrl = `https://api.nasa.gov/DONKI/${safeType}?startDate=${query.startDate}&endDate=${query.endDate}&api_key=${encodeURIComponent(apiKey)}`;

      let result: { data: unknown[]; sourceUrl: string; fetchedAt: string };
      try {
        const primary = await fetchAllowlistedJson<unknown>(ccmcUrl, { timeoutMs: 12_000 });
        if (!Array.isArray(primary.data)) {
          throw new Error("CCMC DONKI gateway returned non-array JSON.");
        }
        result = {
          data: primary.data,
          sourceUrl: primary.sourceUrl,
          fetchedAt: primary.fetchedAt,
        };
      } catch {
        const fallback = await fetchAllowlistedJson<unknown>(nasaApiUrl, { timeoutMs: 12_000 });
        if (!Array.isArray(fallback.data)) {
          throw new Error("NASA DONKI returned malformed non-array JSON.");
        }
        result = {
          data: fallback.data,
          sourceUrl: `https://api.nasa.gov/DONKI/${safeType}?startDate=${query.startDate}&endDate=${query.endDate}`,
          fetchedAt: fallback.fetchedAt,
        };
      }

      const events: DonkiEventItem[] = [];
      const rawObs: ScientificObservation[] = [];
      let invalidValues = 0;

      for (const entry of result.data.slice(0, 40)) {
        if (!entry || typeof entry !== "object") {
          invalidValues += 1;
          continue;
        }
        if (safeType === "FLR") {
          const flr = entry as RawFlr;
          const ts = normalizeUtcTimestamp(flr.beginTime || flr.peakTime);
          if (!ts) {
            invalidValues += 1;
            continue;
          }
          const cls = typeof flr.classType === "string" ? flr.classType : "Unclassified";
          events.push({
            id: flr.flrID || `flr-${ts}`,
            type: "FLR",
            title: `Solar Flare ${cls}`,
            observedAt: ts,
            classification: cls,
            peakTime: normalizeUtcTimestamp(flr.peakTime) ?? undefined,
            note: flr.note?.slice(0, 260) || undefined,
            sourceUrl: flr.link,
          });
          rawObs.push({
            datasetId: meta.id,
            source: meta.provider,
            variable: "flr_event",
            value: 1,
            unit: "event",
            observedAt: ts,
            latitude: null,
            longitude: null,
            retrievedAt: result.fetchedAt,
            dataType: meta.dataType,
            qualityFlag: null,
            metadata: { classType: cls, sourceLocation: flr.sourceLocation ?? null },
          });
        } else if (safeType === "CME") {
          const cme = entry as RawCme;
          const ts = normalizeUtcTimestamp(cme.startTime);
          if (!ts) {
            invalidValues += 1;
            continue;
          }
          const bestAnalysis =
            cme.cmeAnalyses?.find((a) => a.isMostAccurate) ?? cme.cmeAnalyses?.[0];
          const speedCheck = normalizeNumericValue(bestAnalysis?.speed, { min: 0, max: 5000 });
          if (speedCheck.category === "invalid") invalidValues += 1;

          events.push({
            id: cme.activityID || `cme-${ts}`,
            type: "CME",
            title: `Coronal Mass Ejection${speedCheck.value !== null ? ` (${Math.round(speedCheck.value)} km/s)` : ""}`,
            observedAt: ts,
            speedKmS: speedCheck.value,
            note: cme.note?.slice(0, 260) || undefined,
            sourceUrl: cme.link,
          });
          rawObs.push({
            datasetId: meta.id,
            source: meta.provider,
            variable: "cme_speed_km_s",
            value: speedCheck.value,
            unit: "km/s",
            observedAt: ts,
            latitude: null,
            longitude: null,
            retrievedAt: result.fetchedAt,
            dataType: meta.dataType,
            qualityFlag: speedCheck.qualityFlag,
          });
        } else {
          const gst = entry as RawGst;
          const ts = normalizeUtcTimestamp(gst.startTime);
          if (!ts) {
            invalidValues += 1;
            continue;
          }
          const kpValues = (gst.allKpIndex ?? [])
            .map((k) => normalizeNumericValue(k.kpIndex, { min: 0, max: 9 }).value)
            .filter((n): n is number => n !== null);
          const maxKp = kpValues.length > 0 ? Math.max(...kpValues) : null;

          events.push({
            id: gst.gstID || `gst-${ts}`,
            type: "GST",
            title: `Geomagnetic Storm${maxKp !== null ? ` (Max Kp ${maxKp})` : ""}`,
            observedAt: ts,
            maxKpIndex: maxKp,
            sourceUrl: gst.link,
          });
          rawObs.push({
            datasetId: meta.id,
            source: meta.provider,
            variable: "gst_kp_max",
            value: maxKp,
            unit: "Kp",
            observedAt: ts,
            latitude: null,
            longitude: null,
            retrievedAt: result.fetchedAt,
            dataType: meta.dataType,
            qualityFlag: maxKp === null ? "MISSING_VALUE" : null,
          });
        }
      }

      const { observations, duplicateCount } = deduplicateObservations(rawObs);
      const quality = buildQualityReport({
        totalRawRecords: result.data.length,
        observations,
        invalidValues,
        duplicateTimestamps: duplicateCount,
        timezone: "UTC",
        spatialResolution: meta.spatialResolution,
        fillValueRules: ["missing CME speed / Kp preserved as null (never replaced with zero)"],
        extraWarnings:
          events.length === 0
            ? [`No NASA DONKI ${safeType} events recorded between ${query.startDate} and ${query.endDate}.`]
            : undefined,
      });

      const provenance = {
        sourceName: meta.provider,
        sourceUrl: result.sourceUrl,
        fetchedAt: result.fetchedAt,
        units: safeType === "CME" ? "km/s" : safeType === "GST" ? "Kp (0–9)" : "Flare classification",
        cadence: meta.updateFrequency,
        caveats: meta.limitations,
      };

      return {
        events,
        normalized: {
          datasetId: meta.id,
          metadata: meta,
          observations,
          quality,
          provenance,
        },
      };
    },
    requestId,
  );
}
