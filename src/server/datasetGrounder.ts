import { fetchNormalizedDataset, type EngineQueryParams } from "./dataEngine/engine.ts";
import { getSpaceApod } from "./scienceData.ts";
import {
  aggregateSeries,
  computeDescriptiveStats,
  convertSeriesUnit,
  filterPointsByDate,
  type AggregationInterval,
} from "../utils/dataStudioAnalytics.ts";
import { formatSciValue } from "../utils/datasetStats.ts";
import type { ScientificDataset, SeriesPoint } from "../types/science.ts";

export interface DatasetGroundingRequest {
  datasetRef?: string;
  providerId?: string;
  title?: string;
  discipline?: string;
  units?: string;
  sourceName?: string;
  xLabel?: string;
  yLabel?: string;
  chartType?: string;
  secondaryTitle?: string;
  secondaryUnits?: string;
  comparisonSummary?: string;
  anomalySummary?: string;
  summaryStats?: string;
  samplePoints?: string;
  queryParams?: {
    latitude?: number;
    longitude?: number;
    startDate?: string;
    endDate?: string;
    startYear?: number;
    endYear?: number;
    eventType?: "FLR" | "CME" | "GST";
    variable?: string;
    unit?: string;
    aggregation?: AggregationInterval;
    label?: string;
  };
}

export interface GroundedAnomalyDetail {
  x: string;
  value: number;
  zScore: number;
  method: string;
  direction: "high" | "low";
  reason: string;
}

export interface GroundedDatasetContext {
  verifiedFromServer: boolean;
  providerId?: string;
  title: string;
  discipline: string;
  sourceName: string;
  sourceUrl?: string;
  units: string;
  xLabel: string;
  yLabel: string;
  chartType?: string;
  aggregation: AggregationInterval;
  dataType: string;
  observedRange: string;
  pointCount: number;
  summaryStats: string;
  samplePoints: string;
  anomalyCount: number;
  anomalySummary: string;
  detectedAnomalies: GroundedAnomalyDetail[];
  qualitySummary: string;
  limitations: string;
  promptBlockText: string;
}

const LEGACY_REF_TO_PROVIDER: Record<string, string> = {
  "earth:climate": "open-meteo-era5",
  "earth:co2": "noaa-gml-co2",
  "earth:events": "nasa-eonet-events",
  "earth:quakes": "usgs-earthquakes",
  "space:weather": "noaa-swpc-space-weather",
  "space:neo": "nasa-neo-feed",
  "space:exoplanets": "nasa-exoplanet-archive",
};

const KNOWN_DISCIPLINE_BY_DOMAIN: Record<string, string> = {
  climate: "Climate Science",
  earth: "Earth Science",
  space: "Space Weather",
  astronomy: "Astronomy",
};

function pointsFromObservations(
  observations: Array<{
    variable: string;
    value: number | null;
    observedAt: string;
    metadata?: Record<string, unknown>;
  }>,
  variableKey: string,
  providerId: string,
): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  for (const obs of observations) {
    if (obs.variable !== variableKey) continue;
    if (obs.value === null || !Number.isFinite(obs.value)) continue;
    let x = obs.observedAt;
    if (providerId === "nasa-exoplanet-archive" && typeof obs.metadata?.name === "string") {
      x = obs.metadata.name;
    } else if (providerId === "nasa-neo-feed" && typeof obs.metadata?.name === "string") {
      x = obs.metadata.name;
    } else if (/^\d{4}-\d{2}-\d{2}T/.test(obs.observedAt)) {
      x =
        providerId === "noaa-swpc-space-weather"
          ? obs.observedAt.slice(0, 16).replace("T", " ")
          : obs.observedAt.slice(0, 10);
    }
    out.push({ x, y: obs.value });
  }
  if (out.length > 1 && /^\d{4}/.test(out[0].x)) {
    out.sort((a, b) => a.x.localeCompare(b.x));
  }
  return out;
}

function summarizeSeriesPoints(
  points: SeriesPoint[],
  unit: string,
  xLabel = "Observation",
  yLabel = "Value",
): {
  summaryStats: string;
  samplePoints: string;
  observedRange: string;
  anomalyCount: number;
  anomalySummary: string;
  detectedAnomalies: GroundedAnomalyDetail[];
} {
  if (points.length === 0) {
    return {
      summaryStats: "No valid numeric points available in the active range.",
      samplePoints: "",
      observedRange: "None",
      anomalyCount: 0,
      anomalySummary: "Statistical Anomalies: Not computed because no valid numeric points are in the active range.",
      detectedAnomalies: [],
    };
  }
  const rangeStr = `${points[0].x} to ${points[points.length - 1].x}`;
  const stats = computeDescriptiveStats(points, unit);
  const unitLabel = unit || "native";

  let anomalySummary = "";
  let detectedAnomalies: GroundedAnomalyDetail[] = [];

  if (!stats || points.length < 4) {
    anomalySummary = `Statistical Anomalies: Not computed (requires at least 4 valid numeric points; active series has ${points.length}).`;
  } else if (stats.anomalies.length === 0) {
    const fenceText = stats.iqrBounds
      ? ` or Tukey 1.5×IQR fence [${formatSciValue(stats.iqrBounds.lowerFence)}, ${formatSciValue(stats.iqrBounds.upperFence)}]`
      : "";
    anomalySummary = `Statistical Anomalies: None detected (0 of ${stats.count} observations exceeded |z-score| >= 2.0${fenceText}).`;
  } else {
    const sortedAnomalies = [...stats.anomalies].sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore));
    detectedAnomalies = sortedAnomalies.slice(0, 12).map((a) => ({
      x: a.x,
      value: a.value,
      zScore: a.zScore,
      method: a.method,
      direction: a.direction,
      reason: a.reason,
    }));
    const fenceText = stats.iqrBounds
      ? ` | Tukey 1.5×IQR fence=[${formatSciValue(stats.iqrBounds.lowerFence)}, ${formatSciValue(stats.iqrBounds.upperFence)}] (Q1=${formatSciValue(stats.iqrBounds.q1)}, Q3=${formatSciValue(stats.iqrBounds.q3)})`
      : "";
    const topFormatted = detectedAnomalies
      .slice(0, 8)
      .map((a) => `${a.x}: ${formatSciValue(a.value)} ${unitLabel} (${a.reason})`)
      .join("; ");
    anomalySummary = `Statistical Anomalies Detected: ${stats.anomalies.length} of ${stats.count} observations flagged using |z-score| >= 2.0 and Tukey 1.5×IQR${fenceText}. Top outliers: ${topFormatted}.`;
  }

  const summaryStats = stats
    ? `Axes: X="${xLabel}", Y="${yLabel}" (${unitLabel}), range=${rangeStr}. ` +
      `Stats(n=${stats.count}): mean=${formatSciValue(stats.mean)}, median=${formatSciValue(stats.median)}, ` +
      `min=${formatSciValue(stats.min)} (${stats.minLabel}), max=${formatSciValue(stats.max)} (${stats.maxLabel}), ` +
      `sample_sd=${formatSciValue(stats.stdDev)}, net_change=${stats.netChange >= 0 ? "+" : ""}${formatSciValue(stats.netChange)}` +
      (stats.percentChange !== null ? ` (${stats.percentChange >= 0 ? "+" : ""}${stats.percentChange.toFixed(1)}%)` : "") +
      `, OLS_slope=${stats.slopePerStep >= 0 ? "+" : ""}${stats.slopePerStep.toFixed(5)}/step (R²=${stats.rSquared.toFixed(3)}), ` +
      `anomalies=${stats.anomalies.length}.`
    : `n=${points.length}, range=${rangeStr}`;

  const step = Math.max(1, Math.ceil(points.length / 18));
  const samplePoints = points
    .filter((_, idx) => idx % step === 0 || idx === points.length - 1)
    .slice(0, 18)
    .map((p) => `${p.x}=${formatSciValue(p.y)}`)
    .join(", ");

  return {
    summaryStats,
    samplePoints,
    observedRange: rangeStr,
    anomalyCount: stats?.anomalies.length ?? 0,
    anomalySummary,
    detectedAnomalies,
  };
}

/**
 * Hydrates authoritative scientific dataset facts directly from COSMOS's backend adapters
 * whenever a registered providerId or datasetRef is provided, preventing unverified client-invented
 * claims from reaching the AI interpreter.
 */
export async function resolveServerDatasetGrounding(
  input: DatasetGroundingRequest,
  requestId?: string,
): Promise<GroundedDatasetContext> {
  const ref = input.datasetRef?.trim();
  const agg = input.queryParams?.aggregation ?? "raw";
  const chartTypeLabel = input.chartType || "line";

  if (ref === "space:apod" || input.providerId?.trim().toLowerCase() === "nasa-apod") {
    try {
      const apodRes = await getSpaceApod();
      const summaryStats = `NASA Astronomy Picture of the Day (${apodRes.apod.date}): "${apodRes.apod.title}". ${apodRes.apod.explanation.slice(0, 900)}`;
      return {
        verifiedFromServer: true,
        providerId: "nasa-apod",
        title: `NASA APOD — ${apodRes.apod.title}`,
        discipline: "Astronomy",
        sourceName: apodRes.provenance.sourceName,
        sourceUrl: apodRes.provenance.sourceUrl,
        units: "Curated astronomical imagery & explanation",
        xLabel: input.xLabel || "Observation Date",
        yLabel: input.yLabel || "APOD Astronomical Feature",
        chartType: input.chartType,
        aggregation: "raw",
        dataType: "imagery",
        observedRange: apodRes.apod.date,
        pointCount: 1,
        summaryStats,
        samplePoints: apodRes.apod.date,
        anomalyCount: 0,
        anomalySummary: "Statistical Anomalies: Not applicable (single curated astronomical image entry rather than a numeric distribution).",
        detectedAnomalies: [],
        qualitySummary: "Verified official NASA Science APOD entry.",
        limitations: apodRes.provenance.caveats ?? "Curated visual outreach entry; not a quantitative measurement time series.",
        promptBlockText: [
          `Verified Provider ID: nasa-apod`,
          `Title: NASA APOD — ${apodRes.apod.title}`,
          `Source: ${apodRes.provenance.sourceName} (${apodRes.provenance.sourceUrl})`,
          `Date: ${apodRes.apod.date}`,
          `Official Explanation Excerpt: ${apodRes.apod.explanation.slice(0, 1200)}`,
        ].join("\n"),
      };
    } catch {
      // Fall through cleanly if upstream APOD temporarily fails
    }
  }

  const candidateProvider =
    input.providerId?.trim().toLowerCase() || (ref ? LEGACY_REF_TO_PROVIDER[ref] : undefined);

  if (candidateProvider && !candidateProvider.startsWith("upload-")) {
    try {
      const engineParams: EngineQueryParams = {
        latitude: input.queryParams?.latitude,
        longitude: input.queryParams?.longitude,
        startDate: input.queryParams?.startDate,
        endDate: input.queryParams?.endDate,
        startYear: input.queryParams?.startYear,
        endYear: input.queryParams?.endYear,
        eventType: input.queryParams?.eventType,
        label: input.queryParams?.label,
      };
      const normalized = await fetchNormalizedDataset(candidateProvider, engineParams, requestId);
      if (normalized) {
        const requestedVar = input.queryParams?.variable?.trim();
        const availableVars = [...new Set(normalized.observations.filter((o) => o.value !== null).map((o) => o.variable))];
        const activeVar =
          requestedVar && availableVars.includes(requestedVar)
            ? requestedVar
            : availableVars[0] ?? normalized.metadata.variables[0] ?? "value";

        const obsForVar = normalized.observations.filter((o) => o.variable === activeVar && o.value !== null);
        const baseUnit = obsForVar[0]?.unit || normalized.metadata.unit;
        let pts = pointsFromObservations(normalized.observations, activeVar, candidateProvider);
        if (pts.length === 0 && normalized.legacyDataset?.points?.length) {
          pts = normalized.legacyDataset.points;
        }

        const dateFiltered = filterPointsByDate(pts, input.queryParams?.startDate, input.queryParams?.endDate);
        if (!dateFiltered.error && dateFiltered.points.length > 0) {
          pts = dateFiltered.points;
        }

        if (agg !== "raw" && pts.length > 0) {
          pts = aggregateSeries(pts, agg);
        }

        const targetUnit = input.queryParams?.unit?.trim() || baseUnit;
        if (targetUnit && baseUnit && targetUnit.toLowerCase() !== baseUnit.toLowerCase()) {
          pts = convertSeriesUnit(pts, baseUnit, targetUnit);
        }

        const xAxisLabel = input.xLabel || normalized.legacyDataset?.xLabel || "Observation";
        const yAxisLabel = input.yLabel || activeVar.replace(/_/g, " ");
        const {
          summaryStats,
          samplePoints,
          observedRange,
          anomalyCount,
          anomalySummary,
          detectedAnomalies,
        } = summarizeSeriesPoints(pts, targetUnit, xAxisLabel, yAxisLabel);

        const discipline =
          KNOWN_DISCIPLINE_BY_DOMAIN[normalized.metadata.domain] ??
          input.discipline ??
          "Multidisciplinary Science";

        const qualitySummary =
          `raw=${normalized.quality.totalRawRecords}, valid=${normalized.quality.validObservations}, ` +
          `missing=${normalized.quality.missingValues}, invalid=${normalized.quality.invalidValues}, ` +
          `timezone=${normalized.quality.timezone}, resolution=${normalized.quality.spatialResolution}` +
          (normalized.quality.warnings.length > 0 ? `. Warnings: ${normalized.quality.warnings.join("; ")}` : "");

        const title = input.queryParams?.label
          ? `${normalized.metadata.title} — ${input.queryParams.label}`
          : normalized.metadata.title;

        const promptBlockText = [
          `Verification Status: AUTHORITATIVE SERVER DATASET (${normalized.datasetId})`,
          `Dataset Title: ${title}`,
          `Measurement Classification: ${normalized.metadata.dataType}`,
          `Chart Configuration: chart_type=${chartTypeLabel}, aggregation=${agg}`,
          `Axes Definition: X-axis="${xAxisLabel}", Y-axis="${yAxisLabel}"`,
          `Variable & Unit: variable="${activeVar}", canonical_unit="${targetUnit || "native"}"${baseUnit && targetUnit && targetUnit !== baseUnit ? ` (converted from native ${baseUnit})` : ""}`,
          input.secondaryTitle
            ? `Comparison Overlay Series: "${input.secondaryTitle}" (unit: ${input.secondaryUnits || "native"})${input.comparisonSummary ? ` — ${input.comparisonSummary}` : ""}`
            : "",
          `Official Provider: ${normalized.provenance.sourceName}`,
          `Official URL: ${normalized.metadata.officialSourceUrl}`,
          `Geographic Coverage: ${normalized.metadata.geographicCoverage} | Temporal Coverage: ${normalized.metadata.temporalCoverage}`,
          `Filtered Range: ${observedRange} (${pts.length} points)`,
          `Server-Computed Statistics: ${summaryStats}`,
          anomalySummary,
          samplePoints ? `Representative Verified Observations: ${samplePoints}` : "",
          `Data Quality & Missing-Value Rules: ${qualitySummary}`,
          `Known Scientific Limitations: ${normalized.metadata.limitations}`,
        ]
          .filter(Boolean)
          .join("\n");

        return {
          verifiedFromServer: true,
          providerId: normalized.datasetId,
          title,
          discipline,
          sourceName: normalized.provenance.sourceName,
          sourceUrl: normalized.metadata.officialSourceUrl,
          units: targetUnit || "Native",
          xLabel: xAxisLabel,
          yLabel: yAxisLabel,
          chartType: chartTypeLabel,
          aggregation: agg,
          dataType: normalized.metadata.dataType,
          observedRange,
          pointCount: pts.length,
          summaryStats,
          samplePoints,
          anomalyCount,
          anomalySummary,
          detectedAnomalies,
          qualitySummary,
          limitations: normalized.metadata.limitations,
          promptBlockText,
        };
      }
    } catch {
      // Fall back safely to provided metadata with explicit unverified/fallback disclosure
    }
  }

  // Fallback for local CSV/JSON uploads or when upstream catalog hydration is unavailable
  const isLocalUpload = Boolean(input.providerId?.startsWith("upload-")) || /local upload/i.test(input.sourceName || "");
  const fallbackTitle = input.title || "Attached Dataset";
  const fallbackSource = isLocalUpload
    ? `${input.sourceName || "Local File Upload"} (User-Uploaded Local File — unverified by external agency)`
    : input.sourceName || "User-Supplied / Unregistered Dataset";
  const fallbackStats = input.summaryStats || "No numeric summary computed.";
  const fallbackSamples = input.samplePoints || "";
  const xAxisLabel = input.xLabel || "Observation (X)";
  const yAxisLabel = input.yLabel || fallbackTitle;
  const fallbackAnomalySummary =
    input.anomalySummary ||
    "Statistical Anomalies: None reported in the supplied summary (no automated outliers above |z| >= 2.0 or Tukey 1.5×IQR provided).";

  return {
    verifiedFromServer: false,
    providerId: input.providerId,
    title: fallbackTitle,
    discipline: input.discipline || "Multidisciplinary Science",
    sourceName: fallbackSource,
    units: input.units || "Native",
    xLabel: xAxisLabel,
    yLabel: yAxisLabel,
    chartType: chartTypeLabel,
    aggregation: agg,
    dataType: isLocalUpload ? "user_upload" : "client_context",
    observedRange: "Client-supplied range",
    pointCount: 0,
    summaryStats: fallbackStats,
    samplePoints: fallbackSamples,
    anomalyCount: 0,
    anomalySummary: fallbackAnomalySummary,
    detectedAnomalies: [],
    qualitySummary: isLocalUpload
      ? "Local browser-parsed file; missing-value handling and physical units depend on the uploader's CSV/JSON."
      : "Context supplied without registered live provider re-hydration.",
    limitations: isLocalUpload
      ? "Uploaded local file has not been independently audited against NOAA/NASA/IPCC records."
      : "External re-verification was not performed for this uncataloged dataset reference.",
    promptBlockText: [
      `Verification Status: ${isLocalUpload ? "USER-UPLOADED LOCAL FILE (NOT EXTERNALLY VERIFIED)" : "CLIENT-SUPPLIED SUMMARY (UNVERIFIED)"}`,
      `Dataset Title: ${fallbackTitle}`,
      `Discipline: ${input.discipline || "Multidisciplinary Science"}`,
      `Source: ${fallbackSource}`,
      `Chart Configuration: chart_type=${chartTypeLabel}, aggregation=${agg}`,
      `Axes Definition: X-axis="${xAxisLabel}", Y-axis="${yAxisLabel}"`,
      `Units: ${input.units || "Native"}`,
      input.secondaryTitle
        ? `Comparison Overlay Series: "${input.secondaryTitle}" (unit: ${input.secondaryUnits || "native"})${input.comparisonSummary ? ` — ${input.comparisonSummary}` : ""}`
        : "",
      `Supplied Summary Stats: ${fallbackStats}`,
      fallbackAnomalySummary,
      fallbackSamples ? `Representative Points: ${fallbackSamples}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}
