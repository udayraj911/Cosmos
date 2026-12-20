import { fetchAllowlistedJson, fetchAllowlistedText } from "./security.ts";
import {
  UpstreamHttpError,
  classifyUpstreamError,
  logDiagnostic,
  withRetry,
} from "./diagnostics.ts";
import { enqueueProviderRequest } from "./providerQueue.ts";
import type {
  ApodItem,
  DataProvenance,
  EarthEventItem,
  EarthquakeItem,
  ExoplanetItem,
  NeoObjectItem,
  ScientificDataset,
} from "../types/science.ts";

interface CacheEntry<T> {
  expiresAt: number;
  staleUntil: number;
  storedAt: string;
  value: T;
}

const MAX_CACHE_ENTRIES = 120;
const STALE_MAX_AGE_MS = 24 * 60 * 60_000;

const cache = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
const providerCooldownUntil = new Map<string, number>();

function stampProvenance<T>(
  value: T,
  meta: Pick<DataProvenance, "cached" | "stale" | "staleReason" | "originalFetchedAt">,
): T {
  if (!value || typeof value !== "object") return value;
  const obj = value as Record<string, any>;
  if (!obj.provenance) return value;
  const updatedProvenance: DataProvenance = {
    ...obj.provenance,
    cached: meta.cached ?? obj.provenance.cached,
    stale: meta.stale ?? false,
    ...(meta.staleReason ? { staleReason: meta.staleReason } : {}),
    ...(meta.originalFetchedAt ? { originalFetchedAt: meta.originalFetchedAt } : {}),
  };
  if (obj.kpDataset && typeof obj.kpDataset === "object" && obj.kpDataset.provenance) {
    return {
      ...obj,
      provenance: updatedProvenance,
      kpDataset: {
        ...obj.kpDataset,
        provenance: updatedProvenance,
      },
    } as T;
  }
  return {
    ...obj,
    provenance: updatedProvenance,
  } as T;
}

function getOriginalFetchedAt(value: unknown, fallback: string): string {
  if (value && typeof value === "object") {
    const prov = (value as Record<string, any>).provenance;
    if (prov && typeof prov.fetchedAt === "string") {
      return prov.fetchedAt;
    }
  }
  return fallback;
}

export async function getCachedScience<T>(
  key: string,
  provider: string,
  ttlMs: number,
  loader: () => Promise<T>,
  requestId?: string,
): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);

  if (hit && hit.expiresAt > now) {
    logDiagnostic({
      level: "info",
      event: "science_cache",
      requestId,
      provider,
      cache: "hit",
      detail: key,
    });
    return stampProvenance(hit.value as T, { cached: true, stale: false });
  }

  // Deduplicate concurrent cold/expired misses for the same dataset key.
  const existingPromise = inFlight.get(key);
  if (existingPromise) {
    logDiagnostic({
      level: "info",
      event: "science_cache",
      requestId,
      provider,
      cache: "dedup",
      detail: key,
    });
    return existingPromise as Promise<T>;
  }

  // Respect temporary provider cooldown triggered by an upstream 429 Retry-After.
  const cooldownUntil = providerCooldownUntil.get(provider) ?? 0;
  if (cooldownUntil > now) {
    const retryAfterSeconds = Math.max(1, Math.ceil((cooldownUntil - now) / 1000));
    if (hit && hit.staleUntil > now) {
      logDiagnostic({
        level: "warn",
        event: "science_cache",
        requestId,
        provider,
        cache: "stale",
        detail: `${key} (cooldown ${retryAfterSeconds}s)`,
      });
      return stampProvenance(hit.value as T, {
        cached: true,
        stale: true,
        staleReason: `Showing previously retrieved data while ${provider} cools down (retry in ~${retryAfterSeconds}s).`,
        originalFetchedAt: getOriginalFetchedAt(hit.value, hit.storedAt),
      });
    }
    throw new UpstreamHttpError(
      `${provider} is in rate-limit cooldown for ${retryAfterSeconds}s`,
      429,
      provider,
      { retryAfterSeconds },
    );
  }

  logDiagnostic({
    level: "info",
    event: "science_cache",
    requestId,
    provider,
    cache: "miss",
    detail: key,
  });

  const loadPromise = withRetry(() => enqueueProviderRequest(provider, loader), {
    maxAttempts: 2,
    baseDelayMs: 400,
    maxDelayMs: 1800,
    maxRetryAfterSeconds: 2,
    provider,
    requestId,
    endpoint: key,
  })
    .then((value) => {
      if (cache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      const storedNow = Date.now();
      cache.set(key, {
        expiresAt: storedNow + ttlMs,
        staleUntil: storedNow + Math.max(ttlMs * 6, STALE_MAX_AGE_MS),
        storedAt: new Date(storedNow).toISOString(),
        value,
      });
      return stampProvenance(value, { cached: false, stale: false });
    })
    .catch((err) => {
      const classified = classifyUpstreamError(err, provider);
      if (classified.code === "EXTERNAL_RATE_LIMIT") {
        const cooldownMs = Math.min(5 * 60_000, (classified.retryAfterSeconds ?? 30) * 1000);
        providerCooldownUntil.set(provider, Date.now() + cooldownMs);
      }
      // Graceful stale-while-error fallback: return last verified snapshot clearly marked as stale.
      if (hit && hit.staleUntil > Date.now()) {
        logDiagnostic({
          level: "warn",
          event: "science_cache",
          requestId,
          provider,
          cache: "stale",
          errorCode: classified.code,
          detail: `${key} fallback after ${classified.code}`,
        });
        return stampProvenance(hit.value as T, {
          cached: true,
          stale: true,
          staleReason: classified.publicMessage,
          originalFetchedAt: getOriginalFetchedAt(hit.value, hit.storedAt),
        });
      }
      throw err;
    })
    .finally(() => {
      inFlight.delete(key);
    });

  inFlight.set(key, loadPromise);
  return loadPromise;
}

// 1. Open-Meteo historical climate archive (annual mean temp + total precipitation)
export async function getEarthClimateSeries(
  lat: number,
  lon: number,
  startYear: number,
  endYear: number,
  locationLabel: string,
): Promise<ScientificDataset> {
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const clampedLon = Math.max(-180, Math.min(180, lon));
  const safeStart = Math.max(1950, Math.min(new Date().getFullYear() - 2, startYear));
  const safeEnd = Math.max(safeStart, Math.min(new Date().getFullYear() - 1, endYear));
  const key = `climate:${clampedLat.toFixed(2)}:${clampedLon.toFixed(2)}:${safeStart}-${safeEnd}`;

  return getCachedScience(key, "Open-Meteo", 30 * 60_000, async () => {
    const url =
      `https://archive-api.open-meteo.com/v1/archive` +
      `?latitude=${clampedLat.toFixed(3)}&longitude=${clampedLon.toFixed(3)}` +
      `&start_date=${safeStart}-01-01&end_date=${safeEnd}-12-31` +
      `&daily=temperature_2m_mean,precipitation_sum&timezone=UTC`;

    const result = await fetchAllowlistedJson<{
      daily?: {
        time?: string[];
        temperature_2m_mean?: Array<number | null>;
        precipitation_sum?: Array<number | null>;
      };
    }>(url, { timeoutMs: 14_000 });

    const times = result.data.daily?.time ?? [];
    const temps = result.data.daily?.temperature_2m_mean ?? [];
    const precip = result.data.daily?.precipitation_sum ?? [];

    const byYear = new Map<string, { tempSum: number; tempCount: number; precipSum: number }>();
    for (let i = 0; i < times.length; i++) {
      const year = times[i]?.slice(0, 4);
      if (!year) continue;
      let bucket = byYear.get(year);
      if (!bucket) {
        bucket = { tempSum: 0, tempCount: 0, precipSum: 0 };
        byYear.set(year, bucket);
      }
      const t = temps[i];
      if (typeof t === "number" && Number.isFinite(t)) {
        bucket.tempSum += t;
        bucket.tempCount += 1;
      }
      const p = precip[i];
      if (typeof p === "number" && Number.isFinite(p)) {
        bucket.precipSum += p;
      }
    }

    const points = Array.from(byYear.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .filter(([, b]) => b.tempCount > 100)
      .map(([year, b]) => ({
        x: year,
        y: Math.round((b.tempSum / b.tempCount) * 100) / 100,
        secondaryY: Math.round(b.precipSum * 10) / 10,
      }));

    if (!points.length) {
      throw new Error("No valid annual temperature observations were returned for this location.");
    }

    return {
      id: `open-meteo-${clampedLat.toFixed(1)}-${clampedLon.toFixed(1)}-${safeStart}-${safeEnd}`,
      title: `Annual Temperature & Precipitation — ${locationLabel}`,
      discipline: "Climate Science",
      description: `Reanalysis-derived annual mean 2m air temperature and cumulative precipitation for ${locationLabel} (${clampedLat.toFixed(2)}°, ${clampedLon.toFixed(2)}°).`,
      xLabel: "Year",
      yLabel: "Mean Temp",
      yUnit: "°C",
      secondaryLabel: "Annual Precip",
      secondaryUnit: "mm",
      points,
      provenance: {
        sourceName: "Open-Meteo Historical Weather Archive (ERA5)",
        sourceUrl: result.sourceUrl,
        fetchedAt: result.fetchedAt,
        units: "°C (mean 2m temperature) · mm (annual precipitation)",
        cadence: "Annual aggregation from daily reanalysis",
        caveats: "Reanalysis blends weather station and satellite observations onto a global grid; local microclimates may differ.",
      },
    };
  });
}

// 2. NOAA GML Mauna Loa atmospheric CO2 annual mean
export async function getEarthCo2Series(): Promise<ScientificDataset> {
  return getCachedScience("noaa-mlo-co2", "NOAA GML", 60 * 60_000, async () => {
    const url = "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.txt";
    const result = await fetchAllowlistedText(url, { timeoutMs: 12_000 });

    const points = result.data
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => line.split(/\s+/))
      .map((cols) => ({
        x: cols[0] ?? "",
        y: Number(cols[1]),
        secondaryY: cols[2] !== undefined ? Number(cols[2]) : undefined,
      }))
      .filter((pt) => /^\d{4}$/.test(pt.x) && Number.isFinite(pt.y));

    if (!points.length) {
      throw new Error("Could not parse NOAA Mauna Loa CO2 observations.");
    }

    return {
      id: "noaa-mauna-loa-co2",
      title: "Atmospheric CO₂ — Mauna Loa Observatory",
      discipline: "Climate Science",
      description:
        "Direct continuous annual mean mole fraction of atmospheric carbon dioxide measured at Mauna Loa, Hawaii (the Keeling record).",
      xLabel: "Year",
      yLabel: "CO₂ Concentration",
      yUnit: "ppm",
      secondaryLabel: "Uncertainty",
      secondaryUnit: "ppm",
      points,
      provenance: {
        sourceName: "NOAA Global Monitoring Laboratory (Mauna Loa)",
        sourceUrl: result.sourceUrl,
        fetchedAt: result.fetchedAt,
        units: "ppm (parts per million, dry air mole fraction)",
        cadence: "Annual mean",
        caveats: "Represents well-mixed Northern Hemisphere background air at 3,397 m elevation.",
      },
    };
  });
}

// 3. NASA EONET natural events
export async function getEarthNaturalEvents(): Promise<{
  events: EarthEventItem[];
  provenance: ScientificDataset["provenance"];
}> {
  return getCachedScience("nasa-eonet-events", "NASA EONET", 15 * 60_000, async () => {
    const url = "https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=20";
    const result = await fetchAllowlistedJson<{
      events?: Array<{
        id: string;
        title: string;
        categories?: Array<{ title?: string }>;
        geometry?: Array<{ date?: string; coordinates?: number[] }>;
        sources?: Array<{ url?: string }>;
      }>;
    }>(url, { timeoutMs: 12_000 });

    const events: EarthEventItem[] = (result.data.events ?? []).slice(0, 20).map((ev) => {
      const latestGeom = ev.geometry?.[ev.geometry.length - 1];
      const coords =
        Array.isArray(latestGeom?.coordinates) &&
        latestGeom.coordinates.length >= 2 &&
        typeof latestGeom.coordinates[0] === "number" &&
        typeof latestGeom.coordinates[1] === "number"
          ? ([latestGeom.coordinates[0], latestGeom.coordinates[1]] as [number, number])
          : undefined;
      return {
        id: ev.id,
        title: ev.title,
        category: ev.categories?.[0]?.title ?? "Environmental Event",
        date: latestGeom?.date ? latestGeom.date.slice(0, 10) : "Unknown",
        coordinates: coords,
        sourceUrl: ev.sources?.[0]?.url,
      };
    });

    return {
      events,
      provenance: {
        sourceName: "NASA Earth Observatory Natural Event Tracker (EONET v3)",
        sourceUrl: result.sourceUrl,
        fetchedAt: result.fetchedAt,
        units: "Open event reports & GeoJSON coordinates",
        cadence: "Live curated updates",
        caveats: "Includes ongoing wildfires, storms, volcanoes, and sea ice events reported by partner agencies.",
      },
    };
  });
}

// 4. USGS Recent M4.5+ Earthquakes
export async function getEarthQuakes(): Promise<{
  quakes: EarthquakeItem[];
  provenance: ScientificDataset["provenance"];
}> {
  return getCachedScience("usgs-quakes-month", "USGS", 10 * 60_000, async () => {
    const url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson";
    const result = await fetchAllowlistedJson<{
      features?: Array<{
        id: string;
        properties?: { place?: string; mag?: number; time?: number; url?: string };
        geometry?: { coordinates?: number[] };
      }>;
    }>(url, { timeoutMs: 12_000 });

    const quakes: EarthquakeItem[] = (result.data.features ?? [])
      .filter((f) => typeof f.properties?.mag === "number")
      .slice(0, 25)
      .map((f) => {
        const rawCoords = f.geometry?.coordinates;
        const coordinates =
          Array.isArray(rawCoords) &&
          rawCoords.length >= 2 &&
          typeof rawCoords[0] === "number" &&
          typeof rawCoords[1] === "number" &&
          Number.isFinite(rawCoords[0]) &&
          Number.isFinite(rawCoords[1])
            ? ([rawCoords[0], rawCoords[1]] as [number, number])
            : undefined;
        return {
          id: f.id,
          place: f.properties?.place ?? "Unspecified region",
          magnitude: Math.round((f.properties?.mag ?? 0) * 10) / 10,
          depthKm: Math.round(((f.geometry?.coordinates?.[2] ?? 0) as number) * 10) / 10,
          time: f.properties?.time
            ? new Date(f.properties.time).toISOString().slice(0, 16).replace("T", " ") + " UTC"
            : "Unknown",
          coordinates,
          url: f.properties?.url,
        };
      });

    return {
      quakes,
      provenance: {
        sourceName: "USGS Earthquake Hazards Program",
        sourceUrl: result.sourceUrl,
        fetchedAt: result.fetchedAt,
        units: "Moment magnitude (M) · depth (km)",
        cadence: "Past 30 days, M4.5+",
        caveats: "Initial magnitudes and depths are reviewed and may be revised by seismologists.",
      },
    };
  });
}

// 5. NOAA SWPC Space Weather (Planetary K-index + Solar Wind Speed)
export async function getSpaceWeather(): Promise<{
  kpDataset: ScientificDataset;
  solarWindSpeedKmS: number | null;
  solarWindTime: string | null;
  provenance: ScientificDataset["provenance"];
}> {
  return getCachedScience("noaa-swpc-weather", "NOAA SWPC", 10 * 60_000, async () => {
    const [kpRes, windRes] = await Promise.all([
      fetchAllowlistedJson<
        Array<Array<string> | { time_tag?: string; Kp?: number | string; kp?: number | string }>
      >(
        "https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json",
        { timeoutMs: 12_000 },
      ),
      fetchAllowlistedJson<
        | { WindSpeed?: string | number; TimeStamp?: string }
        | Array<{ proton_speed?: number | string; time_tag?: string; WindSpeed?: string | number; TimeStamp?: string }>
      >(
        "https://services.swpc.noaa.gov/products/summary/solar-wind-speed.json",
        { timeoutMs: 12_000 },
      ),
    ]);

    const rawKp = Array.isArray(kpRes.data) ? kpRes.data : [];
    const points = rawKp
      .map((entry, idx) => {
        if (Array.isArray(entry)) {
          if (idx === 0 && entry[0] === "time_tag") return null;
          const ts = typeof entry[0] === "string" ? entry[0] : "";
          const val = Number(entry[1]);
          return ts && Number.isFinite(val)
            ? { x: ts.slice(5, 16), y: val, label: ts }
            : null;
        }
        if (entry && typeof entry === "object") {
          const ts = typeof entry.time_tag === "string" ? entry.time_tag : "";
          const val = Number(entry.Kp ?? entry.kp);
          return ts && Number.isFinite(val)
            ? { x: ts.slice(5, 16).replace("T", " "), y: val, label: ts }
            : null;
        }
        return null;
      })
      .filter((pt): pt is { x: string; y: number; label: string } => pt !== null)
      .slice(-40);

    let windSpeedRaw = Number.NaN;
    let solarWindTime: string | null = null;
    if (Array.isArray(windRes.data) && windRes.data.length > 0) {
      const latestWind = windRes.data[windRes.data.length - 1];
      windSpeedRaw = Number(latestWind?.proton_speed ?? latestWind?.WindSpeed);
      solarWindTime = latestWind?.time_tag ?? latestWind?.TimeStamp ?? null;
    } else if (windRes.data && !Array.isArray(windRes.data)) {
      windSpeedRaw = Number(windRes.data.WindSpeed);
      solarWindTime = windRes.data.TimeStamp ?? null;
    }
    const solarWindSpeedKmS = Number.isFinite(windSpeedRaw) ? windSpeedRaw : null;

    const provenance: ScientificDataset["provenance"] = {
      sourceName: "NOAA Space Weather Prediction Center (SWPC)",
      sourceUrl: kpRes.sourceUrl,
      fetchedAt: kpRes.fetchedAt,
      units: "Planetary K-index (0–9 geomagnetic scale) · km/s (solar wind)",
      cadence: "3-hour Kp intervals",
      caveats: "Kp >= 5 indicates geomagnetic storm conditions capable of affecting satellites, radio signals, and auroras.",
    };

    return {
      kpDataset: {
        id: "noaa-swpc-kp-index",
        title: "Planetary Geomagnetic K-Index (Recent)",
        discipline: "Space Weather",
        description:
          "Three-hour global geomagnetic activity index measuring disturbances in Earth's magnetic field driven by the solar wind.",
        xLabel: "UTC Timestamp",
        yLabel: "Kp Index",
        yUnit: "Kp",
        points,
        provenance,
      },
      solarWindSpeedKmS,
      solarWindTime,
      provenance,
    };
  });
}

// 6. NASA Near-Earth Objects (NEO)
export async function getSpaceNeo(): Promise<{
  objects: NeoObjectItem[];
  provenance: ScientificDataset["provenance"];
}> {
  return getCachedScience("nasa-neo-feed", "NASA NeoWs", 30 * 60_000, async () => {
    const apiKey = process.env.NASA_API_KEY || "DEMO_KEY";
    const start = new Date();
    const end = new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const url = `https://api.nasa.gov/neo/rest/v1/feed?start_date=${fmt(start)}&end_date=${fmt(end)}&api_key=${encodeURIComponent(apiKey)}`;

    const result = await fetchAllowlistedJson<{
      near_earth_objects?: Record<
        string,
        Array<{
          id: string;
          name: string;
          absolute_magnitude_h?: number;
          nasa_jpl_url?: string;
          is_potentially_hazardous_asteroid?: boolean;
          estimated_diameter?: {
            kilometers?: { estimated_diameter_min?: number; estimated_diameter_max?: number };
          };
          close_approach_data?: Array<{
            close_approach_date?: string;
            relative_velocity?: { kilometers_per_second?: string };
            miss_distance?: { kilometers?: string; lunar?: string; astronomical?: string };
            orbiting_body?: string;
          }>;
        }>
      >;
    }>(url, { timeoutMs: 14_000 });

    const objects: NeoObjectItem[] = [];
    for (const group of Object.values(result.data.near_earth_objects ?? {})) {
      for (const item of group) {
        const approach = item.close_approach_data?.[0];
        const lunarRaw = Number(approach?.miss_distance?.lunar);
        const auRaw = Number(approach?.miss_distance?.astronomical);
        const hRaw = item.absolute_magnitude_h;
        objects.push({
          id: item.id,
          name: item.name,
          closeApproachDate: approach?.close_approach_date ?? "Unknown",
          diameterMinKm: Math.round((item.estimated_diameter?.kilometers?.estimated_diameter_min ?? 0) * 1000) / 1000,
          diameterMaxKm: Math.round((item.estimated_diameter?.kilometers?.estimated_diameter_max ?? 0) * 1000) / 1000,
          velocityKmS: Math.round(Number(approach?.relative_velocity?.kilometers_per_second ?? 0) * 100) / 100,
          missDistanceKm: Math.round(Number(approach?.miss_distance?.kilometers ?? 0)),
          missDistanceLunar: Number.isFinite(lunarRaw) ? Math.round(lunarRaw * 10) / 10 : null,
          missDistanceAu: Number.isFinite(auRaw) ? Math.round(auRaw * 10000) / 10000 : null,
          absoluteMagnitudeH: typeof hRaw === "number" && Number.isFinite(hRaw) ? Math.round(hRaw * 100) / 100 : null,
          orbitingBody: typeof approach?.orbiting_body === "string" ? approach.orbiting_body : "Earth",
          potentiallyHazardous: Boolean(item.is_potentially_hazardous_asteroid),
          nasaUrl: item.nasa_jpl_url,
        });
      }
    }

    objects.sort((a, b) => a.missDistanceKm - b.missDistanceKm);

    return {
      objects: objects.slice(0, 20),
      provenance: {
        sourceName: "NASA Jet Propulsion Laboratory — NeoWs",
        sourceUrl: "https://api.nasa.gov/",
        fetchedAt: result.fetchedAt,
        units: "km (diameter & miss distance) · km/s (relative velocity)",
        cadence: "Next 48-hour close-approach window",
        caveats: "‘Potentially Hazardous’ is an orbital classification based on distance (< 0.05 AU) and size, not an impact forecast.",
      },
    };
  });
}

// Safely strip HTML tags and decode common entities from NASA Science WordPress APOD text fields.
function stripHtmlToPlainText(input: string | undefined | null): string {
  if (!input || typeof input !== "string") return "";
  return input
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#8217;|&#x2019;/gi, "’")
    .replace(/&#8216;|&#x2018;/gi, "‘")
    .replace(/&#8220;|&#x201c;/gi, "“")
    .replace(/&#8221;|&#x201d;/gi, "”")
    .replace(/&#8211;|&#x2013;/gi, "–")
    .replace(/&#8212;|&#x2014;/gi, "—")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

interface NasaApodBasicEntry {
  date?: string;
  title?: string;
  permalink?: string;
  media_type?: string;
  explanation?: string;
  credit?: string;
  copyright?: string;
  alt?: string;
  url?: string;
  hdurl?: string;
}

// 7. NASA Astronomy Picture of the Day (APOD)
// Migrated from archived api.nasa.gov/planetary/apod (retired Dec 1, 2026)
// to NASA Science's official keyless WordPress REST feed: /wp-json/wp/v2/apod-basic.
export async function getSpaceApod(): Promise<{
  apod: ApodItem;
  provenance: ScientificDataset["provenance"];
}> {
  return getCachedScience("nasa-apod-v2", "NASA APOD", 60 * 60_000, async () => {
    const endpoint = "https://science.nasa.gov/wp-json/wp/v2/apod-basic";
    const result = await fetchAllowlistedJson<NasaApodBasicEntry[]>(endpoint, {
      timeoutMs: 12_000,
    });

    const entries = Array.isArray(result.data) ? result.data : [];
    const latest = entries[0];
    if (!latest || !latest.title) {
      throw new Error("NASA Science APOD feed returned an unexpected or empty response.");
    }

    const cleanExplanation = stripHtmlToPlainText(latest.explanation)
      .replace(/^Explanation:\s*/i, "")
      .trim();
    const cleanCredit = stripHtmlToPlainText(latest.copyright || latest.credit) || undefined;
    const rawImage = latest.hdurl && /^https:\/\//i.test(latest.hdurl) ? latest.hdurl : undefined;
    const rawPermalink =
      latest.permalink && /^https:\/\//i.test(latest.permalink)
        ? latest.permalink
        : latest.url && /^https:\/\//i.test(latest.url)
          ? latest.url
          : undefined;
    const primaryUrl = rawImage ?? rawPermalink ?? "";

    return {
      apod: {
        title: stripHtmlToPlainText(latest.title),
        date: latest.date || "Unknown",
        explanation: cleanExplanation,
        url: primaryUrl,
        hdurl: rawImage,
        permalink: rawPermalink,
        alt: latest.alt ? stripHtmlToPlainText(latest.alt) : undefined,
        mediaType: latest.media_type === "video" ? "video" : "image",
        copyright: cleanCredit,
      },
      provenance: {
        sourceName: "NASA Science — Astronomy Picture of the Day (APOD)",
        sourceUrl: rawPermalink || "https://science.nasa.gov/apod/",
        fetchedAt: result.fetchedAt,
        units: "Curated astronomical image & science caption (keyless NASA Science REST feed)",
        cadence: "Daily",
        caveats: `Original APOD publication date: ${latest.date || "Unknown"}.`,
      },
    };
  });
}

// 8. NASA Exoplanet Archive (Caltech IPAC)
export async function getSpaceExoplanets(
  mode: "recent" | "earth_sized" | "temperate_screen" = "recent",
): Promise<{
  planets: ExoplanetItem[];
  mode: "recent" | "earth_sized" | "temperate_screen";
  provenance: ScientificDataset["provenance"];
}> {
  const safeMode =
    mode === "earth_sized" || mode === "temperate_screen" ? mode : "recent";

  return getCachedScience(`caltech-exoplanets:${safeMode}`, "NASA Exoplanet Archive", 60 * 60_000, async () => {
    // Strictly allowlisted ADQL predicates (no user string interpolation).
    const whereClause =
      safeMode === "earth_sized"
        ? "where disc_year is not null and pl_rade is not null and pl_rade <= 2.0 order by disc_year desc"
        : safeMode === "temperate_screen"
          ? "where disc_year is not null and pl_rade is not null and ((pl_insol between 0.25 and 2.0) or (pl_eqt between 180 and 320)) order by disc_year desc"
          : "where disc_year is not null and pl_rade is not null order by disc_year desc";

    const query =
      "select top 45 pl_name,hostname,disc_year,discoverymethod,pl_orbper,pl_rade,pl_bmasse,pl_eqt,pl_insol,st_teff,st_spectype,sy_dist " +
      `from pscomppars ${whereClause}`;
    const url = `https://exoplanetarchive.ipac.caltech.edu/TAP/sync?query=${encodeURIComponent(query)}&format=json`;
    const result = await fetchAllowlistedJson<
      Array<{
        pl_name: string;
        hostname: string;
        disc_year: number;
        discoverymethod: string;
        pl_orbper: number | null;
        pl_rade: number | null;
        pl_bmasse: number | null;
        pl_eqt: number | null;
        pl_insol: number | null;
        st_teff: number | null;
        st_spectype: string | null;
        sy_dist: number | null;
      }>
    >(url, { timeoutMs: 15_000 });

    const round = (val: unknown, digits = 2): number | null => {
      if (typeof val !== "number" || !Number.isFinite(val)) return null;
      const factor = Math.pow(10, digits);
      return Math.round(val * factor) / factor;
    };

    const planets: ExoplanetItem[] = (result.data ?? []).map((row) => ({
      name: row.pl_name,
      hostStar: row.hostname,
      discoveryYear: row.disc_year,
      discoveryMethod: row.discoverymethod,
      orbitalPeriodDays: round(row.pl_orbper, 2),
      radiusEarth: round(row.pl_rade, 2),
      massEarth: round(row.pl_bmasse, 2),
      equilibriumTempK: round(row.pl_eqt, 0),
      insolationFluxEarth: round(row.pl_insol, 2),
      stellarTempK: round(row.st_teff, 0),
      spectralType: typeof row.st_spectype === "string" && row.st_spectype.trim() ? row.st_spectype.trim() : null,
      distanceParsec: round(row.sy_dist, 1),
    }));

    return {
      planets,
      mode: safeMode,
      provenance: {
        sourceName: "NASA Exoplanet Archive (Caltech IPAC — pscomppars)",
        sourceUrl: "https://exoplanetarchive.ipac.caltech.edu/",
        fetchedAt: result.fetchedAt,
        units: "R⊕ · M⊕ · days · K (equilibrium/star temp) · S⊕ (insolation) · pc",
        cadence:
          safeMode === "earth_sized"
            ? "Earth-sized screening subset (R ≤ 2.0 R⊕)"
            : safeMode === "temperate_screen"
              ? "Flux/temp screening subset (0.25–2.0 S⊕ or 180–320 K)"
              : "Recent confirmed discoveries",
        caveats:
          "pscomppars mixes composite literature estimates. Missing values stay null. Neither radius nor equilibrium temperature alone proves a planet can support life.",
      },
    };
  });
}
