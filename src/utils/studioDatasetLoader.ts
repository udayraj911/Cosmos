import { apiGetJson } from '../lib/apiClient';
import type {
  DataQualityReport,
  DataSourceRegistryEntry,
  NormalizedDatasetResponse,
  ScientificDataset,
  ScientificObservation,
  SeriesPoint,
} from '../types/science';
import type { StudioGeoPoint } from './dataStudioAnalytics';

export interface StudioLocationOption {
  id: string;
  label: string;
  lat: number;
  lon: number;
}

export const STUDIO_LOCATIONS: readonly StudioLocationOption[] = [
  { id: 'delhi', label: 'New Delhi, India', lat: 28.6139, lon: 77.209 },
  { id: 'london', label: 'London, UK', lat: 51.5072, lon: -0.1276 },
  { id: 'tokyo', label: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503 },
  { id: 'nyc', label: 'New York, USA', lat: 40.7128, lon: -74.006 },
  { id: 'mauna-loa', label: 'Mauna Loa, Hawaii', lat: 19.5362, lon: -155.5763 },
  { id: 'svalbard', label: 'Svalbard, Arctic', lat: 78.2232, lon: 15.6267 },
  { id: 'manaus', label: 'Manaus, Amazon', lat: -3.119, lon: -60.0217 },
  { id: 'nairobi', label: 'Nairobi, Kenya', lat: -1.2921, lon: 36.8219 },
  { id: 'sydney', label: 'Sydney, Australia', lat: -33.8688, lon: 151.2093 },
];

export interface StudioVariableDef {
  key: string;
  label: string;
  unit: string;
  xLabel: string;
}

export interface StudioDatasetBundle {
  id: string;
  providerId: string;
  metadata: DataSourceRegistryEntry;
  observations: ScientificObservation[];
  quality: DataQualityReport;
  provenance: ScientificDataset['provenance'];
  dataset: ScientificDataset;
  availableVariables: StudioVariableDef[];
  defaultVariable: string;
  geoPoints: StudioGeoPoint[];
  locationLabel?: string;
}

const VARIABLE_CATALOG: Record<string, { label: string; unit: string; xLabel?: string }> = {
  T2M: { label: '2m Air Temperature', unit: 'degC', xLabel: 'Date (UTC)' },
  T2M_MAX: { label: '2m Max Air Temperature', unit: 'degC', xLabel: 'Date (UTC)' },
  T2M_MIN: { label: '2m Min Air Temperature', unit: 'degC', xLabel: 'Date (UTC)' },
  ALLSKY_SFC_SW_DWN: { label: 'All-Sky Solar Irradiance', unit: 'kW-hr/m^2/day', xLabel: 'Date (UTC)' },
  PRECTOTCORR: { label: 'Daily Precipitation', unit: 'mm/day', xLabel: 'Date (UTC)' },
  RH2M: { label: '2m Relative Humidity', unit: '%', xLabel: 'Date (UTC)' },
  global_temp_anomaly_c: {
    label: 'Global Surface Temp Anomaly',
    unit: '°C anomaly (vs 1951–1980)',
    xLabel: 'Year',
  },
  co2_ppm: { label: 'Mauna Loa CO₂ Concentration', unit: 'ppm', xLabel: 'Year' },
  co2_global_ppm: { label: 'Global Marine Surface CO₂', unit: 'ppm', xLabel: 'Year' },
  temperature_2m_mean_annual: { label: 'Annual Mean 2m Temperature', unit: 'degC', xLabel: 'Year' },
  precipitation_sum_annual: { label: 'Annual Total Precipitation', unit: 'mm', xLabel: 'Year' },
  cmip6_temperature_2m_mean_annual: {
    label: 'CMIP6 Modeled Mean Temperature',
    unit: 'degC',
    xLabel: 'Year',
  },
  kp_index: { label: 'Planetary Geomagnetic Kp Index', unit: 'Kp', xLabel: 'UTC Time' },
  solar_wind_speed_km_s: { label: 'Solar Wind Proton Speed', unit: 'km/s', xLabel: 'UTC Time' },
  flr_event: { label: 'Solar Flare Activity Count', unit: 'event', xLabel: 'Date (UTC)' },
  cme_speed_km_s: { label: 'CME Radial Speed', unit: 'km/s', xLabel: 'Date (UTC)' },
  gst_kp_max: { label: 'Geomagnetic Storm Max Kp', unit: 'Kp', xLabel: 'Date (UTC)' },
  magnitude: { label: 'Earthquake Magnitude', unit: 'M', xLabel: 'Event' },
  depth_km: { label: 'Earthquake Hypocenter Depth', unit: 'km', xLabel: 'Event' },
  natural_event: { label: 'EONET Natural Event', unit: 'event', xLabel: 'Date' },
  miss_distance_km: { label: 'NEO Close-Approach Miss Distance', unit: 'km', xLabel: 'Object' },
  velocity_km_s: { label: 'NEO Relative Velocity', unit: 'km/s', xLabel: 'Object' },
  diameter_max_km: { label: 'NEO Estimated Max Diameter', unit: 'km', xLabel: 'Object' },
  pl_rade: { label: 'Exoplanet Radius', unit: 'R_Earth', xLabel: 'Planet' },
  pl_orbper: { label: 'Exoplanet Orbital Period', unit: 'days', xLabel: 'Planet' },
  sy_dist: { label: 'Host System Distance', unit: 'parsec', xLabel: 'Planet' },
};

export interface ProviderCatalogResult {
  totalProviders: number;
  excludedLegacyApis: string[];
  providers: DataSourceRegistryEntry[];
}

export async function loadProviderCatalog(): Promise<ProviderCatalogResult> {
  return apiGetJson<ProviderCatalogResult>('/api/engine/providers', {
    staleTimeMs: 30 * 60_000,
  });
}

function deriveCatalogVariables(
  providerId: string,
  observations: ScientificObservation[],
): StudioVariableDef[] {
  const vars = new Map<string, StudioVariableDef>();

  for (const obs of observations) {
    if (obs.value === null || !Number.isFinite(obs.value)) continue;
    if (!vars.has(obs.variable)) {
      const def = VARIABLE_CATALOG[obs.variable];
      vars.set(obs.variable, {
        key: obs.variable,
        label: def?.label ?? obs.variable.replace(/_/g, ' '),
        unit: def?.unit ?? obs.unit,
        xLabel: def?.xLabel ?? 'Observation',
      });
    }
  }

  // Expose real numeric secondary metadata fields from official catalogs
  if (providerId === 'usgs-earthquakes' && observations.some((o) => typeof o.metadata?.depthKm === 'number')) {
    vars.set('depth_km', {
      key: 'depth_km',
      label: VARIABLE_CATALOG.depth_km.label,
      unit: VARIABLE_CATALOG.depth_km.unit,
      xLabel: 'Event',
    });
  }
  if (providerId === 'nasa-neo-feed' && observations.length > 0) {
    if (observations.some((o) => typeof o.metadata?.velocityKmS === 'number')) {
      vars.set('velocity_km_s', {
        key: 'velocity_km_s',
        label: VARIABLE_CATALOG.velocity_km_s.label,
        unit: VARIABLE_CATALOG.velocity_km_s.unit,
        xLabel: 'Object',
      });
    }
    if (observations.some((o) => typeof o.metadata?.diameterMaxKm === 'number')) {
      vars.set('diameter_max_km', {
        key: 'diameter_max_km',
        label: VARIABLE_CATALOG.diameter_max_km.label,
        unit: VARIABLE_CATALOG.diameter_max_km.unit,
        xLabel: 'Object',
      });
    }
  }
  if (providerId === 'nasa-exoplanet-archive' && observations.length > 0) {
    if (observations.some((o) => typeof o.metadata?.orbitalPeriodDays === 'number')) {
      vars.set('pl_orbper', {
        key: 'pl_orbper',
        label: VARIABLE_CATALOG.pl_orbper.label,
        unit: VARIABLE_CATALOG.pl_orbper.unit,
        xLabel: 'Planet',
      });
    }
    if (observations.some((o) => typeof o.metadata?.distanceParsec === 'number')) {
      vars.set('sy_dist', {
        key: 'sy_dist',
        label: VARIABLE_CATALOG.sy_dist.label,
        unit: VARIABLE_CATALOG.sy_dist.unit,
        xLabel: 'Planet',
      });
    }
  }

  return [...vars.values()];
}

export function extractGeoPoints(
  observations: ScientificObservation[],
  variableKey?: string,
): StudioGeoPoint[] {
  const geo: StudioGeoPoint[] = [];
  for (const obs of observations) {
    if (obs.latitude === null || obs.longitude === null) continue;
    if (!Number.isFinite(obs.latitude) || !Number.isFinite(obs.longitude)) continue;
    if (variableKey && obs.variable !== variableKey && !(variableKey === 'depth_km' && obs.variable === 'magnitude')) {
      continue;
    }

    let val = obs.value;
    let unit = obs.unit;
    if (variableKey === 'depth_km' && typeof obs.metadata?.depthKm === 'number') {
      val = obs.metadata.depthKm;
      unit = 'km';
    }
    if (val === null || !Number.isFinite(val)) continue;

    const place =
      (typeof obs.metadata?.place === 'string' && obs.metadata.place) ||
      (typeof obs.metadata?.title === 'string' && obs.metadata.title) ||
      `${obs.latitude.toFixed(2)}°, ${obs.longitude.toFixed(2)}°`;

    geo.push({
      label: place,
      lat: obs.latitude,
      lon: obs.longitude,
      value: val,
      unit,
      date: obs.observedAt.slice(0, 10),
    });
  }
  return geo;
}

export function buildDatasetForVariable(
  bundle: Pick<StudioDatasetBundle, 'id' | 'providerId' | 'metadata' | 'observations' | 'provenance' | 'availableVariables' | 'locationLabel'>,
  variableKey: string,
): ScientificDataset {
  const varDef =
    bundle.availableVariables.find((v) => v.key === variableKey) ?? bundle.availableVariables[0];
  const activeKey = varDef?.key ?? variableKey;
  const discipline: ScientificDataset['discipline'] =
    bundle.metadata.domain === 'climate'
      ? 'Climate Science'
      : bundle.metadata.domain === 'earth'
        ? 'Earth Science'
        : bundle.metadata.domain === 'space'
          ? 'Space Weather'
          : 'Astronomy';

  const points: SeriesPoint[] = [];
  for (const obs of bundle.observations) {
    let x = obs.observedAt;
    let y: number | null = null;
    let label: string | undefined;

    if (activeKey === 'depth_km' && obs.variable === 'magnitude') {
      const d = obs.metadata?.depthKm;
      y = typeof d === 'number' && Number.isFinite(d) ? d : null;
      x = typeof obs.metadata?.place === 'string' ? obs.metadata.place : obs.observedAt.slice(0, 10);
      label = `${x} (${obs.observedAt.slice(0, 10)})`;
    } else if (activeKey === 'velocity_km_s' && obs.variable === 'miss_distance_km') {
      const v = obs.metadata?.velocityKmS;
      y = typeof v === 'number' && Number.isFinite(v) ? v : null;
      x = typeof obs.metadata?.name === 'string' ? obs.metadata.name : obs.observedAt.slice(0, 10);
      label = `${x} (${obs.observedAt.slice(0, 10)})`;
    } else if (activeKey === 'diameter_max_km' && obs.variable === 'miss_distance_km') {
      const dm = obs.metadata?.diameterMaxKm;
      y = typeof dm === 'number' && Number.isFinite(dm) ? dm : null;
      x = typeof obs.metadata?.name === 'string' ? obs.metadata.name : obs.observedAt.slice(0, 10);
      label = `${x} (${obs.observedAt.slice(0, 10)})`;
    } else if (activeKey === 'pl_orbper' && obs.variable === 'pl_rade') {
      const op = obs.metadata?.orbitalPeriodDays;
      y = typeof op === 'number' && Number.isFinite(op) ? op : null;
      x = typeof obs.metadata?.name === 'string' ? obs.metadata.name : obs.observedAt;
      label = `${x} (disc. ${obs.observedAt})`;
    } else if (activeKey === 'sy_dist' && obs.variable === 'pl_rade') {
      const dist = obs.metadata?.distanceParsec;
      y = typeof dist === 'number' && Number.isFinite(dist) ? dist : null;
      x = typeof obs.metadata?.name === 'string' ? obs.metadata.name : obs.observedAt;
      label = `${x} (disc. ${obs.observedAt})`;
    } else if (obs.variable === activeKey) {
      y = obs.value;
      if (bundle.providerId === 'nasa-exoplanet-archive' && typeof obs.metadata?.name === 'string') {
        x = obs.metadata.name;
        label = `${obs.metadata.name} (disc. ${obs.observedAt})`;
      } else if (bundle.providerId === 'nasa-neo-feed' && typeof obs.metadata?.name === 'string') {
        x = obs.metadata.name;
        label = `${obs.metadata.name} (${obs.observedAt.slice(0, 10)})`;
      } else if (bundle.providerId === 'usgs-earthquakes' && typeof obs.metadata?.place === 'string') {
        x = obs.observedAt.slice(0, 16).replace('T', ' ');
        label = `${obs.metadata.place} (M${obs.value})`;
      } else if (/^\d{4}-\d{2}-\d{2}T/.test(obs.observedAt)) {
        x = bundle.providerId === 'noaa-swpc-space-weather'
          ? obs.observedAt.slice(0, 16).replace('T', ' ')
          : obs.observedAt.slice(0, 10);
      }
    }

    if (y !== null && Number.isFinite(y)) {
      points.push({ x, y, label });
    }
  }

  // Chronological order for date/year series
  if (points.length > 1 && /^\d{4}/.test(points[0].x)) {
    points.sort((a, b) => a.x.localeCompare(b.x));
  }

  const locSuffix = bundle.locationLabel ? ` — ${bundle.locationLabel}` : '';
  return {
    id: bundle.id,
    title: `${bundle.metadata.title}${locSuffix}`,
    discipline,
    description: bundle.metadata.variableDescription,
    xLabel: varDef?.xLabel ?? 'Observation',
    yLabel: varDef?.label ?? activeKey,
    yUnit: varDef?.unit ?? bundle.metadata.unit,
    points,
    provenance: {
      ...bundle.provenance,
      units: varDef?.unit ?? bundle.provenance.units,
    },
  };
}

export interface LoadDatasetOptions {
  location?: StudioLocationOption;
  donkiType?: 'FLR' | 'CME' | 'GST';
  startDate?: string;
  endDate?: string;
  startYear?: number;
  endYear?: number;
  bypassCache?: boolean;
}

export async function loadStudioDataset(
  entry: DataSourceRegistryEntry,
  opts: LoadDatasetOptions = {},
): Promise<StudioDatasetBundle> {
  if (entry.dataType === 'imagery' || entry.id === 'nasa-apod') {
    throw new Error(
      `${entry.title} is an imagery/media catalog without numeric time-series points. Inspect it inside Earth Lab or Space Lab.`,
    );
  }

  const qs = new URLSearchParams();
  let locLabel: string | undefined;

  if (
    entry.id === 'nasa-power-daily' ||
    entry.id === 'open-meteo-era5' ||
    entry.id === 'open-meteo-cmip6'
  ) {
    const loc = opts.location ?? STUDIO_LOCATIONS[0];
    qs.set('lat', String(loc.lat));
    qs.set('lon', String(loc.lon));
    qs.set('label', loc.label);
    locLabel = loc.label;
  }

  if (entry.id === 'nasa-power-daily') {
    qs.set('parameters', 'T2M,T2M_MAX,T2M_MIN,ALLSKY_SFC_SW_DWN,PRECTOTCORR,RH2M');
    if (opts.startDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.startDate)) {
      qs.set('startDate', opts.startDate);
    }
    if (opts.endDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.endDate)) {
      qs.set('endDate', opts.endDate);
    }
  }

  if (entry.id === 'open-meteo-era5' || entry.id === 'open-meteo-cmip6') {
    if (opts.startYear) qs.set('startYear', String(opts.startYear));
    if (opts.endYear) qs.set('endYear', String(opts.endYear));
  }

  if (entry.id === 'nasa-donki-space-weather') {
    qs.set('eventType', opts.donkiType ?? 'FLR');
    if (opts.startDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.startDate)) {
      qs.set('startDate', opts.startDate);
    }
    if (opts.endDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.endDate)) {
      qs.set('endDate', opts.endDate);
    }
  }

  const queryStr = qs.toString();
  const url = `/api/engine/datasets/${encodeURIComponent(entry.id)}${queryStr ? `?${queryStr}` : ''}`;
  const res = await apiGetJson<NormalizedDatasetResponse>(url, {
    staleTimeMs: 10 * 60_000,
    bypassCache: opts.bypassCache,
  });

  const availableVariables = deriveCatalogVariables(entry.id, res.observations);
  const defaultVariable = availableVariables[0]?.key ?? entry.variables[0] ?? 'value';
  const instanceId =
    entry.id === 'nasa-donki-space-weather'
      ? `${entry.id}:${opts.donkiType ?? 'FLR'}`
      : locLabel
        ? `${entry.id}:${locLabel}`
        : entry.id;

  const builtDataset =
    availableVariables.length > 0
      ? buildDatasetForVariable(
          {
            id: instanceId,
            providerId: entry.id,
            metadata: res.metadata,
            observations: res.observations,
            provenance: res.provenance,
            availableVariables,
            locationLabel: locLabel,
          },
          defaultVariable,
        )
      : res.legacyDataset ?? {
          id: instanceId,
          title: res.metadata.title,
          discipline: 'Climate Science',
          description: res.metadata.variableDescription,
          xLabel: 'Observation',
          yLabel: defaultVariable,
          yUnit: res.metadata.unit,
          points: [],
          provenance: res.provenance,
        };

  return {
    id: instanceId,
    providerId: entry.id,
    metadata: res.metadata,
    observations: res.observations,
    quality: res.quality,
    provenance: res.provenance,
    dataset: builtDataset,
    availableVariables,
    defaultVariable,
    geoPoints: extractGeoPoints(res.observations, defaultVariable),
    locationLabel: locLabel,
  };
}
