import {
  getEarthClimateSeries,
  getEarthCo2Series,
  getEarthNaturalEvents,
  getEarthQuakes,
  getSpaceExoplanets,
  getSpaceNeo,
  getSpaceWeather,
} from "../../scienceData.ts";
import { getDataSourceById } from "../registry.ts";
import { buildQualityReport, deduplicateObservations, normalizeUtcTimestamp } from "../quality.ts";
import type { NormalizedDatasetResponse, ScientificObservation } from "../../../types/science.ts";

export async function wrapNoaaCo2(): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("noaa-gml-co2")!;
  const ds = await getEarthCo2Series();
  const rawObs: ScientificObservation[] = ds.points.flatMap((pt) => {
    const out: ScientificObservation[] = [
      {
        datasetId: meta.id,
        source: meta.provider,
        variable: "co2_ppm",
        value: Number.isFinite(pt.y) ? pt.y : null,
        unit: "ppm",
        observedAt: pt.x,
        latitude: 19.5362,
        longitude: -155.5763,
        retrievedAt: ds.provenance.fetchedAt,
        dataType: meta.dataType,
        qualityFlag: Number.isFinite(pt.y) ? null : "INVALID_NON_NUMERIC",
        uncertainty: typeof pt.secondaryY === "number" && Number.isFinite(pt.secondaryY) ? pt.secondaryY : null,
      },
    ];
    return out;
  });
  const { observations, duplicateCount } = deduplicateObservations(rawObs);
  const quality = buildQualityReport({
    totalRawRecords: ds.points.length,
    observations,
    invalidValues: 0,
    duplicateTimestamps: duplicateCount,
    timezone: "UTC (annual mean)",
    spatialResolution: meta.spatialResolution,
    fillValueRules: ["non-numeric rows skipped during NOAA text table parsing"],
    datasetUpdatedAt: observations[observations.length - 1]?.observedAt ?? null,
  });

  return {
    datasetId: meta.id,
    metadata: meta,
    observations,
    quality,
    provenance: ds.provenance,
    legacyDataset: ds,
  };
}

export async function wrapOpenMeteoClimate(params: {
  latitude: number;
  longitude: number;
  startYear: number;
  endYear: number;
  label?: string;
}): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("open-meteo-era5")!;
  const label = params.label || `${params.latitude.toFixed(2)}°, ${params.longitude.toFixed(2)}°`;
  const ds = await getEarthClimateSeries(
    params.latitude,
    params.longitude,
    params.startYear,
    params.endYear,
    label,
  );
  const rawObs: ScientificObservation[] = [];
  for (const pt of ds.points) {
    rawObs.push({
      datasetId: meta.id,
      source: meta.provider,
      variable: "temperature_2m_mean_annual",
      value: Number.isFinite(pt.y) ? pt.y : null,
      unit: "degC",
      observedAt: pt.x,
      latitude: params.latitude,
      longitude: params.longitude,
      retrievedAt: ds.provenance.fetchedAt,
      dataType: "reanalysis",
      qualityFlag: null,
    });
    if (typeof pt.secondaryY === "number" && Number.isFinite(pt.secondaryY)) {
      rawObs.push({
        datasetId: meta.id,
        source: meta.provider,
        variable: "precipitation_sum_annual",
        value: pt.secondaryY,
        unit: "mm",
        observedAt: pt.x,
        latitude: params.latitude,
        longitude: params.longitude,
        retrievedAt: ds.provenance.fetchedAt,
        dataType: "reanalysis",
        qualityFlag: null,
      });
    }
  }
  const { observations, duplicateCount } = deduplicateObservations(rawObs);
  const quality = buildQualityReport({
    totalRawRecords: rawObs.length,
    observations,
    invalidValues: 0,
    duplicateTimestamps: duplicateCount,
    timezone: "UTC (annual aggregation)",
    spatialResolution: meta.spatialResolution,
    fillValueRules: ["null daily readings skipped; years with <=100 valid temperature days omitted"],
    datasetUpdatedAt: ds.points[ds.points.length - 1]?.x ?? null,
    extraWarnings: ["ERA5 is a reanalysis dataset, not raw station observations."],
  });

  return {
    datasetId: meta.id,
    metadata: meta,
    observations,
    quality,
    provenance: ds.provenance,
    legacyDataset: ds,
  };
}

export async function wrapNoaaSpaceWeather(): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("noaa-swpc-space-weather")!;
  const res = await getSpaceWeather();
  const rawObs: ScientificObservation[] = res.kpDataset.points.map((pt) => ({
    datasetId: meta.id,
    source: meta.provider,
    variable: "kp_index",
    value: Number.isFinite(pt.y) ? pt.y : null,
    unit: "Kp",
    observedAt: normalizeUtcTimestamp(pt.label || pt.x) ?? pt.x,
    latitude: null,
    longitude: null,
    retrievedAt: res.provenance.fetchedAt,
    dataType: meta.dataType,
    qualityFlag: Number.isFinite(pt.y) ? null : "INVALID_NON_NUMERIC",
  }));

  if (res.solarWindSpeedKmS !== null) {
    rawObs.push({
      datasetId: meta.id,
      source: meta.provider,
      variable: "solar_wind_speed_km_s",
      value: res.solarWindSpeedKmS,
      unit: "km/s",
      observedAt: normalizeUtcTimestamp(res.solarWindTime) ?? res.provenance.fetchedAt,
      latitude: null,
      longitude: null,
      retrievedAt: res.provenance.fetchedAt,
      dataType: meta.dataType,
      qualityFlag: null,
    });
  }

  const { observations, duplicateCount } = deduplicateObservations(rawObs);
  const quality = buildQualityReport({
    totalRawRecords: rawObs.length,
    observations,
    invalidValues: 0,
    duplicateTimestamps: duplicateCount,
    timezone: "UTC",
    spatialResolution: meta.spatialResolution,
    fillValueRules: ["missing solar wind speed returned as null"],
    datasetUpdatedAt: observations[observations.length - 1]?.observedAt ?? null,
  });

  return {
    datasetId: meta.id,
    metadata: meta,
    observations,
    quality,
    provenance: res.provenance,
    legacyDataset: res.kpDataset,
  };
}

export async function wrapUsgsQuakes(): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("usgs-earthquakes")!;
  const res = await getEarthQuakes();
  const rawObs: ScientificObservation[] = res.quakes.map((q) => ({
    datasetId: meta.id,
    source: meta.provider,
    variable: "magnitude",
    value: Number.isFinite(q.magnitude) ? q.magnitude : null,
    unit: "M",
    observedAt: normalizeUtcTimestamp(q.time) ?? q.time,
    latitude: q.coordinates?.[1] ?? null,
    longitude: q.coordinates?.[0] ?? null,
    retrievedAt: res.provenance.fetchedAt,
    dataType: meta.dataType,
    qualityFlag: null,
    metadata: { id: q.id, place: q.place, depthKm: q.depthKm, url: q.url ?? null },
  }));
  const { observations, duplicateCount } = deduplicateObservations(rawObs);
  return {
    datasetId: meta.id,
    metadata: meta,
    observations,
    quality: buildQualityReport({
      totalRawRecords: res.quakes.length,
      observations,
      invalidValues: 0,
      duplicateTimestamps: duplicateCount,
      timezone: "UTC",
      spatialResolution: meta.spatialResolution,
      fillValueRules: ["events lacking numeric magnitude are excluded"],
    }),
    provenance: res.provenance,
  };
}

export async function wrapNasaEonet(): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("nasa-eonet-events")!;
  const res = await getEarthNaturalEvents();
  const rawObs: ScientificObservation[] = res.events.map((ev) => ({
    datasetId: meta.id,
    source: meta.provider,
    variable: "natural_event",
    value: 1,
    unit: "event",
    observedAt: normalizeUtcTimestamp(ev.date) ?? ev.date,
    latitude: ev.coordinates?.[1] ?? null,
    longitude: ev.coordinates?.[0] ?? null,
    retrievedAt: res.provenance.fetchedAt,
    dataType: meta.dataType,
    qualityFlag: null,
    metadata: { id: ev.id, title: ev.title, category: ev.category, sourceUrl: ev.sourceUrl ?? null },
  }));
  const { observations, duplicateCount } = deduplicateObservations(rawObs);
  return {
    datasetId: meta.id,
    metadata: meta,
    observations,
    quality: buildQualityReport({
      totalRawRecords: res.events.length,
      observations,
      invalidValues: 0,
      duplicateTimestamps: duplicateCount,
      timezone: "UTC",
      spatialResolution: meta.spatialResolution,
      fillValueRules: ["events missing coordinates keep latitude/longitude as null"],
    }),
    provenance: res.provenance,
  };
}

export async function wrapNasaNeo(): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("nasa-neo-feed")!;
  const res = await getSpaceNeo();
  const rawObs: ScientificObservation[] = res.objects.map((o) => ({
    datasetId: meta.id,
    source: meta.provider,
    variable: "miss_distance_km",
    value: Number.isFinite(o.missDistanceKm) ? o.missDistanceKm : null,
    unit: "km",
    observedAt: normalizeUtcTimestamp(o.closeApproachDate) ?? o.closeApproachDate,
    latitude: null,
    longitude: null,
    retrievedAt: res.provenance.fetchedAt,
    dataType: meta.dataType,
    qualityFlag: null,
    metadata: {
      id: o.id,
      name: o.name,
      diameterMinKm: o.diameterMinKm,
      diameterMaxKm: o.diameterMaxKm,
      velocityKmS: o.velocityKmS,
      potentiallyHazardous: o.potentiallyHazardous,
    },
  }));
  const { observations, duplicateCount } = deduplicateObservations(rawObs);
  return {
    datasetId: meta.id,
    metadata: meta,
    observations,
    quality: buildQualityReport({
      totalRawRecords: res.objects.length,
      observations,
      invalidValues: 0,
      duplicateTimestamps: duplicateCount,
      timezone: "UTC",
      spatialResolution: meta.spatialResolution,
      fillValueRules: ["missing approach metrics preserved as null/unknown"],
    }),
    provenance: res.provenance,
  };
}

export async function wrapExoplanetArchive(): Promise<NormalizedDatasetResponse> {
  const meta = getDataSourceById("nasa-exoplanet-archive")!;
  const res = await getSpaceExoplanets();
  const rawObs: ScientificObservation[] = res.planets.map((p) => ({
    datasetId: meta.id,
    source: meta.provider,
    variable: "pl_rade",
    value: p.radiusEarth,
    unit: "R_Earth",
    observedAt: String(p.discoveryYear),
    latitude: null,
    longitude: null,
    retrievedAt: res.provenance.fetchedAt,
    dataType: "composite",
    qualityFlag: p.radiusEarth === null ? "MISSING_VALUE" : null,
    metadata: {
      name: p.name,
      hostStar: p.hostStar,
      discoveryMethod: p.discoveryMethod,
      orbitalPeriodDays: p.orbitalPeriodDays,
      distanceParsec: p.distanceParsec,
    },
  }));
  const { observations, duplicateCount } = deduplicateObservations(rawObs);
  return {
    datasetId: meta.id,
    metadata: meta,
    observations,
    quality: buildQualityReport({
      totalRawRecords: res.planets.length,
      observations,
      invalidValues: 0,
      duplicateTimestamps: duplicateCount,
      timezone: "N/A (discovery year)",
      spatialResolution: meta.spatialResolution,
      fillValueRules: ["null orbital period, radius, or distance preserved as null"],
      extraWarnings: ["pscomppars contains composite literature values, not a single uniform survey."],
    }),
    provenance: res.provenance,
  };
}
