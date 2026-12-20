import { getDataSourceById, listDataSources } from "./registry.ts";
import { fetchNasaPowerDaily, type NasaPowerQuery } from "./adapters/nasaPower.ts";
import { fetchNasaDonkiEvents, type DonkiQuery } from "./adapters/nasaDonki.ts";
import { buildGibsImageryCatalog } from "./adapters/nasaGibs.ts";
import { fetchNasaGistempGlobalAnomaly } from "./adapters/nasaGistemp.ts";
import { fetchNoaaGlobalCo2 } from "./adapters/noaaGlobalCo2.ts";
import { fetchClimateProjections } from "./adapters/climateProjections.ts";
import {
  wrapExoplanetArchive,
  wrapNasaEonet,
  wrapNasaNeo,
  wrapNoaaCo2,
  wrapNoaaSpaceWeather,
  wrapOpenMeteoClimate,
  wrapUsgsQuakes,
} from "./adapters/existingAdapters.ts";
import type { DataSourceRegistryEntry, NormalizedDatasetResponse } from "../../types/science.ts";

export {
  listDataSources,
  getDataSourceById,
  fetchNasaPowerDaily,
  fetchNasaDonkiEvents,
  buildGibsImageryCatalog,
  fetchNasaGistempGlobalAnomaly,
  fetchNoaaGlobalCo2,
  fetchClimateProjections,
};

export interface EngineQueryParams {
  latitude?: number;
  longitude?: number;
  startDate?: string;
  endDate?: string;
  startYear?: number;
  endYear?: number;
  parameters?: string[];
  label?: string;
  eventType?: "FLR" | "CME" | "GST";
}

/**
 * Unified orchestration layer for normalized scientific datasets.
 * Returns null if the requested providerId is not registered.
 */
export async function fetchNormalizedDataset(
  providerId: string,
  params: EngineQueryParams = {},
  requestId?: string,
): Promise<NormalizedDatasetResponse | null> {
  const id = providerId.trim().toLowerCase();
  switch (id) {
    case "nasa-power-daily": {
      const endDefault = new Date(Date.now() - 4 * 24 * 60 * 60_000).toISOString().slice(0, 10);
      const startDefault = new Date(Date.now() - 34 * 24 * 60 * 60_000).toISOString().slice(0, 10);
      const q: NasaPowerQuery = {
        latitude: params.latitude ?? 28.6139,
        longitude: params.longitude ?? 77.209,
        startDate: params.startDate ?? startDefault,
        endDate: params.endDate ?? endDefault,
        parameters: params.parameters,
        label: params.label,
      };
      return fetchNasaPowerDaily(q, requestId);
    }
    case "nasa-giss-gistemp-v4":
      return fetchNasaGistempGlobalAnomaly(requestId);
    case "noaa-gml-co2":
      return wrapNoaaCo2();
    case "noaa-gml-co2-global":
      return fetchNoaaGlobalCo2(requestId);
    case "open-meteo-era5":
      return wrapOpenMeteoClimate({
        latitude: params.latitude ?? 28.6139,
        longitude: params.longitude ?? 77.209,
        startYear: params.startYear ?? 1995,
        endYear: params.endYear ?? 2024,
        label: params.label,
      });
    case "open-meteo-cmip6": {
      const proj = await fetchClimateProjections(
        {
          latitude: params.latitude ?? 28.6139,
          longitude: params.longitude ?? 77.209,
          startYear: params.startYear ?? 1995,
          endYear: params.endYear ?? 2050,
          label: params.label,
        },
        requestId,
      );
      return {
        datasetId: proj.datasetId,
        metadata: proj.metadata,
        observations: proj.annual.map((a) => ({
          datasetId: proj.datasetId,
          source: proj.metadata.provider,
          variable: "cmip6_temperature_2m_mean_annual",
          value: a.tempMeanC,
          unit: "degC",
          observedAt: a.year,
          latitude: proj.location.latitude,
          longitude: proj.location.longitude,
          retrievedAt: proj.provenance.fetchedAt,
          dataType: "model_projection",
          qualityFlag: a.isProjection ? "MODEL_PROJECTION_FUTURE" : "MODEL_SIMULATION_HISTORICAL",
          uncertainty:
            a.modelSpreadMinC !== null && a.modelSpreadMaxC !== null
              ? Math.round((a.modelSpreadMaxC - a.modelSpreadMinC) * 100) / 100
              : null,
        })),
        quality: proj.quality,
        provenance: proj.provenance,
        legacyDataset: proj.legacyDataset,
      };
    }
    case "noaa-swpc-space-weather":
      return wrapNoaaSpaceWeather();
    case "nasa-donki-space-weather": {
      const endDefault = new Date().toISOString().slice(0, 10);
      const startDefault = new Date(Date.now() - 14 * 24 * 60 * 60_000).toISOString().slice(0, 10);
      const q: DonkiQuery = {
        type: params.eventType ?? "FLR",
        startDate: params.startDate ?? startDefault,
        endDate: params.endDate ?? endDefault,
      };
      const result = await fetchNasaDonkiEvents(q, requestId);
      return result.normalized;
    }
    case "usgs-earthquakes":
      return wrapUsgsQuakes();
    case "nasa-eonet-events":
      return wrapNasaEonet();
    case "nasa-neo-feed":
      return wrapNasaNeo();
    case "nasa-exoplanet-archive":
      return wrapExoplanetArchive();
    default:
      return null;
  }
}

export function getEngineCatalogSummary(): {
  totalProviders: number;
  excludedLegacyApis: string[];
  providers: DataSourceRegistryEntry[];
} {
  return {
    totalProviders: listDataSources().length,
    excludedLegacyApis: [
      "api.nasa.gov/planetary/earth/* (archived by NASA — replaced by nasa-earthdata-gibs)",
      "api.nasa.gov/planetary/apod (retired Dec 1, 2026 — replaced by science.nasa.gov WP REST feed)",
    ],
    providers: listDataSources(),
  };
}
