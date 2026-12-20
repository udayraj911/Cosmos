import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  RefreshCw,
  ArrowUpRight,
  BarChart3,
  Sparkles,
  WifiOff,
  AlertTriangle,
  Globe2,
  Thermometer,
  Wind,
  CloudRain,
  History,
  TrendingUp,
  Satellite,
} from 'lucide-react';
import earthLabHero from '../assets/images/earth_lab_hero_1797668097681.jpg';
import type {
  ClimateProjectionResponse,
  EarthEventItem,
  EarthquakeItem,
  GibsLayerInfo,
  NormalizedDatasetResponse,
  ScientificDataset,
  SeriesPoint,
} from '../types/science';
import { DataChart } from './DataChart';
import { ProvenanceBadge } from './ProvenanceBadge';
import { ApiErrorBanner } from './ApiErrorBanner';
import { ChartExplanationCard } from './ChartExplanationCard';
import { InteractiveEarthGlobe } from './InteractiveEarthGlobe';
import { computeSeriesStats, formatSciValue } from '../utils/datasetStats';
import { apiGetJson, toScopedApiError, type ScopedApiError } from '../lib/apiClient';

interface EarthLabProps {
  onSendToDataStudio: (dataset: ScientificDataset) => void;
  onExplainWithAi: (dataset: ScientificDataset) => void;
}

const CLIMATE_LOCATIONS = [
  { id: 'delhi', label: 'New Delhi, India', lat: 28.6139, lon: 77.209 },
  { id: 'tokyo', label: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503 },
  { id: 'london', label: 'London, UK', lat: 51.5072, lon: -0.1276 },
  { id: 'nyc', label: 'New York, USA', lat: 40.7128, lon: -74.006 },
  { id: 'sydney', label: 'Sydney, Australia', lat: -33.8688, lon: 151.2093 },
  { id: 'nairobi', label: 'Nairobi, Kenya', lat: -1.2921, lon: 36.8219 },
  { id: 'sao-paulo', label: 'São Paulo, Brazil', lat: -23.5505, lon: -46.6333 },
  { id: 'reykjavik', label: 'Reykjavík, Iceland', lat: 64.1466, lon: -21.9426 },
];

type EarthTab =
  | 'globe'
  | 'temperature'
  | 'co2'
  | 'precip'
  | 'timeline'
  | 'projections'
  | 'observation';

type TempMode = 'global' | 'regional' | 'power-daily';
type Co2Mode = 'mlo' | 'global' | 'compare';
type PrecipMode = 'annual' | 'daily';
type ObsMode = 'gibs' | 'events' | 'quakes';

const TIMELINE_PERIODS = [
  { id: 'all', label: 'Full Record (1880–Present)', start: 1880, end: 2030 },
  { id: 'early', label: 'Early Record (1880–1950)', start: 1880, end: 1950 },
  { id: 'baseline', label: 'Baseline Era (1951–1980)', start: 1951, end: 1980 },
  { id: 'late20', label: 'Acceleration (1981–2000)', start: 1981, end: 2000 },
  { id: 'modern', label: '21st Century (2001–Present)', start: 2001, end: 2030 },
] as const;

function defaultGibsDate(): string {
  return new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString().slice(0, 10);
}

function computeLinearSlopePerDecade(points: SeriesPoint[]): number | null {
  if (points.length < 3) return null;
  const xs = points.map((p) => Number(p.x.slice(0, 4)));
  if (xs.some((x) => !Number.isFinite(x))) return null;
  const ys = points.map((p) => p.y);
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }
  if (den === 0) return null;
  return (num / den) * 10;
}

function extractPowerSeries(
  res: NormalizedDatasetResponse | null,
  variable: string,
): SeriesPoint[] {
  if (!res) return [];
  return res.observations
    .filter((o) => o.variable === variable && typeof o.value === 'number' && Number.isFinite(o.value))
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt))
    .map((o) => ({ x: o.observedAt, y: o.value as number }));
}

export const EarthLab: React.FC<EarthLabProps> = ({
  onSendToDataStudio,
  onExplainWithAi,
}) => {
  const [activeTab, setActiveTab] = useState<EarthTab>('globe');
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  const [selectedCity, setSelectedCity] = useState(CLIMATE_LOCATIONS[0]);
  const [compareCityId, setCompareCityId] = useState<string>('');
  const [yearStart, setYearStart] = useState<number>(1995);

  const [tempMode, setTempMode] = useState<TempMode>('global');
  const [co2Mode, setCo2Mode] = useState<Co2Mode>('compare');
  const [precipMode, setPrecipMode] = useState<PrecipMode>('annual');
  const [obsMode, setObsMode] = useState<ObsMode>('gibs');
  const [timelinePeriodId, setTimelinePeriodId] = useState<string>('all');
  const [projectionModelChoice, setProjectionModelChoice] = useState<'both' | 'EC_Earth3P_HR' | 'MPI_ESM1_2_XR'>('both');
  const [projectionMetric, setProjectionMetric] = useState<'temp' | 'precip'>('temp');
  const [gibsDate, setGibsDate] = useState<string>(defaultGibsDate);

  // Global Temperature Anomaly (NASA GISS GISTEMP v4)
  const [globalAnomalyData, setGlobalAnomalyData] = useState<NormalizedDatasetResponse | null>(null);
  const [globalAnomalyLoading, setGlobalAnomalyLoading] = useState(false);
  const [globalAnomalyError, setGlobalAnomalyError] = useState<ScopedApiError | null>(null);

  // Regional Climate (Open-Meteo ERA5) — primary & optional comparison city
  const [climateData, setClimateData] = useState<ScientificDataset | null>(null);
  const [climateLoading, setClimateLoading] = useState(false);
  const [climateError, setClimateError] = useState<ScopedApiError | null>(null);
  const [compareClimateData, setCompareClimateData] = useState<ScientificDataset | null>(null);
  const [compareLoading, setCompareLoading] = useState(false);

  // NASA POWER Daily (T2M, T2M_MAX, T2M_MIN, PRECTOTCORR, ALLSKY_SFC_SW_DWN)
  const [powerData, setPowerData] = useState<NormalizedDatasetResponse | null>(null);
  const [powerLoading, setPowerLoading] = useState(false);
  const [powerError, setPowerError] = useState<ScopedApiError | null>(null);

  // NOAA GML CO2 — Mauna Loa & Global Marine Surface
  const [co2MloData, setCo2MloData] = useState<ScientificDataset | null>(null);
  const [co2MloLoading, setCo2MloLoading] = useState(false);
  const [co2MloError, setCo2MloError] = useState<ScopedApiError | null>(null);
  const [co2GlobalData, setCo2GlobalData] = useState<NormalizedDatasetResponse | null>(null);
  const [co2GlobalLoading, setCo2GlobalLoading] = useState(false);
  const [co2GlobalError, setCo2GlobalError] = useState<ScopedApiError | null>(null);

  // CMIP6 Climate Projections (Open-Meteo)
  const [projectionData, setProjectionData] = useState<ClimateProjectionResponse | null>(null);
  const [projectionLoading, setProjectionLoading] = useState(false);
  const [projectionError, setProjectionError] = useState<ScopedApiError | null>(null);

  // NASA GIBS Imagery
  const [gibsData, setGibsData] = useState<{
    date: string;
    replacesLegacyEndpoint: string;
    layers: GibsLayerInfo[];
  } | null>(null);
  const [gibsLoading, setGibsLoading] = useState(false);
  const [gibsError, setGibsError] = useState<ScopedApiError | null>(null);

  // NASA EONET Natural Events
  const [eventsData, setEventsData] = useState<{
    events: EarthEventItem[];
    provenance: ScientificDataset['provenance'];
  } | null>(null);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventsError, setEventsError] = useState<ScopedApiError | null>(null);

  // USGS Earthquakes
  const [quakesData, setQuakesData] = useState<{
    quakes: EarthquakeItem[];
    provenance: ScientificDataset['provenance'];
  } | null>(null);
  const [quakesLoading, setQuakesLoading] = useState(false);
  const [quakesError, setQuakesError] = useState<ScopedApiError | null>(null);

  const attemptedRef = useRef<Set<string>>(new Set());
  const climateAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const loadGlobalAnomaly = useCallback(async (bypassCache = false) => {
    setGlobalAnomalyLoading(true);
    setGlobalAnomalyError(null);
    try {
      const body = await apiGetJson<NormalizedDatasetResponse>('/api/data/earth/global-anomaly', {
        staleTimeMs: 30 * 60_000,
        bypassCache,
      });
      setGlobalAnomalyData(body);
    } catch (err: unknown) {
      setGlobalAnomalyError(toScopedApiError(err, 'Unable to reach NASA GISS GISTEMP v4 feed.'));
    } finally {
      setGlobalAnomalyLoading(false);
    }
  }, []);

  const loadClimate = useCallback(
    async (city: typeof CLIMATE_LOCATIONS[number], startYr: number, bypassCache = false) => {
      climateAbortRef.current?.abort();
      const controller = new AbortController();
      climateAbortRef.current = controller;
      setClimateLoading(true);
      setClimateError(null);
      try {
        const body = await apiGetJson<ScientificDataset>(
          `/api/data/earth/climate?lat=${city.lat}&lon=${city.lon}&startYear=${startYr}&endYear=2024&label=${encodeURIComponent(city.label)}`,
          { signal: controller.signal, staleTimeMs: 10 * 60_000, bypassCache },
        );
        if (!controller.signal.aborted) setClimateData(body);
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setClimateError(toScopedApiError(err, 'Unable to reach Open-Meteo ERA5 archive.'));
      } finally {
        if (climateAbortRef.current === controller) setClimateLoading(false);
      }
    },
    [],
  );

  const loadCompareClimate = useCallback(
    async (cityId: string, startYr: number) => {
      const city = CLIMATE_LOCATIONS.find((c) => c.id === cityId);
      if (!city) {
        setCompareClimateData(null);
        return;
      }
      setCompareLoading(true);
      try {
        const body = await apiGetJson<ScientificDataset>(
          `/api/data/earth/climate?lat=${city.lat}&lon=${city.lon}&startYear=${startYr}&endYear=2024&label=${encodeURIComponent(city.label)}`,
          { staleTimeMs: 10 * 60_000 },
        );
        setCompareClimateData(body);
      } catch {
        setCompareClimateData(null);
      } finally {
        setCompareLoading(false);
      }
    },
    [],
  );

  const loadPower = useCallback(
    async (city: typeof CLIMATE_LOCATIONS[number], bypassCache = false) => {
      setPowerLoading(true);
      setPowerError(null);
      try {
        const params = 'T2M,T2M_MAX,T2M_MIN,PRECTOTCORR,ALLSKY_SFC_SW_DWN';
        const body = await apiGetJson<NormalizedDatasetResponse>(
          `/api/data/earth/power?lat=${city.lat}&lon=${city.lon}&parameters=${params}&label=${encodeURIComponent(city.label)}`,
          { staleTimeMs: 15 * 60_000, bypassCache },
        );
        setPowerData(body);
      } catch (err: unknown) {
        setPowerError(toScopedApiError(err, 'Unable to reach NASA POWER API.'));
      } finally {
        setPowerLoading(false);
      }
    },
    [],
  );

  const loadCo2Mlo = useCallback(async (bypassCache = false) => {
    setCo2MloLoading(true);
    setCo2MloError(null);
    try {
      const body = await apiGetJson<ScientificDataset>('/api/data/earth/co2', {
        staleTimeMs: 15 * 60_000,
        bypassCache,
      });
      setCo2MloData(body);
    } catch (err: unknown) {
      setCo2MloError(toScopedApiError(err, 'Unable to reach NOAA Mauna Loa CO₂ feed.'));
    } finally {
      setCo2MloLoading(false);
    }
  }, []);

  const loadCo2Global = useCallback(async (bypassCache = false) => {
    setCo2GlobalLoading(true);
    setCo2GlobalError(null);
    try {
      const body = await apiGetJson<NormalizedDatasetResponse>('/api/data/earth/co2/global', {
        staleTimeMs: 15 * 60_000,
        bypassCache,
      });
      setCo2GlobalData(body);
    } catch (err: unknown) {
      setCo2GlobalError(toScopedApiError(err, 'Unable to reach NOAA global marine CO₂ feed.'));
    } finally {
      setCo2GlobalLoading(false);
    }
  }, []);

  const loadProjections = useCallback(
    async (
      city: typeof CLIMATE_LOCATIONS[number],
      modelChoice: 'both' | 'EC_Earth3P_HR' | 'MPI_ESM1_2_XR',
      bypassCache = false,
    ) => {
      setProjectionLoading(true);
      setProjectionError(null);
      try {
        const modelsParam =
          modelChoice === 'both' ? 'EC_Earth3P_HR,MPI_ESM1_2_XR' : modelChoice;
        const body = await apiGetJson<ClimateProjectionResponse>(
          `/api/data/earth/projections?lat=${city.lat}&lon=${city.lon}&startYear=1995&endYear=2050&models=${modelsParam}&label=${encodeURIComponent(city.label)}`,
          { staleTimeMs: 30 * 60_000, bypassCache },
        );
        setProjectionData(body);
      } catch (err: unknown) {
        setProjectionError(toScopedApiError(err, 'Unable to reach Open-Meteo CMIP6 climate API.'));
      } finally {
        setProjectionLoading(false);
      }
    },
    [],
  );

  const loadGibs = useCallback(async (dateStr: string, bypassCache = false) => {
    setGibsLoading(true);
    setGibsError(null);
    try {
      const body = await apiGetJson<{
        date: string;
        replacesLegacyEndpoint: string;
        layers: GibsLayerInfo[];
      }>(`/api/engine/imagery/gibs?date=${encodeURIComponent(dateStr)}`, {
        staleTimeMs: 30 * 60_000,
        bypassCache,
      });
      setGibsData(body);
    } catch (err: unknown) {
      setGibsError(toScopedApiError(err, 'Unable to load NASA Earthdata GIBS layer catalog.'));
    } finally {
      setGibsLoading(false);
    }
  }, []);

  const loadEvents = useCallback(async (bypassCache = false) => {
    setEventsLoading(true);
    setEventsError(null);
    try {
      const body = await apiGetJson<{
        events: EarthEventItem[];
        provenance: ScientificDataset['provenance'];
      }>('/api/data/earth/events', { staleTimeMs: 5 * 60_000, bypassCache });
      setEventsData(body);
    } catch (err: unknown) {
      setEventsError(toScopedApiError(err, 'Unable to reach NASA EONET feed.'));
    } finally {
      setEventsLoading(false);
    }
  }, []);

  const loadQuakes = useCallback(async (bypassCache = false) => {
    setQuakesLoading(true);
    setQuakesError(null);
    try {
      const body = await apiGetJson<{
        quakes: EarthquakeItem[];
        provenance: ScientificDataset['provenance'];
      }>('/api/data/earth/quakes', { staleTimeMs: 5 * 60_000, bypassCache });
      setQuakesData(body);
    } catch (err: unknown) {
      setQuakesError(toScopedApiError(err, 'Unable to reach USGS seismic feed.'));
    } finally {
      setQuakesLoading(false);
    }
  }, []);

  // Load tab data lazily and cleanly without retry storms
  useEffect(() => {
    if (activeTab === 'globe') {
      loadGibs(gibsDate);
      if (!attemptedRef.current.has('events')) {
        attemptedRef.current.add('events');
        loadEvents();
      }
      if (!attemptedRef.current.has('quakes')) {
        attemptedRef.current.add('quakes');
        loadQuakes();
      }
    } else if (activeTab === 'temperature') {
      if (tempMode === 'global' && !attemptedRef.current.has('global-anomaly')) {
        attemptedRef.current.add('global-anomaly');
        loadGlobalAnomaly();
      } else if (tempMode === 'regional') {
        loadClimate(selectedCity, yearStart);
      } else if (tempMode === 'power-daily') {
        loadPower(selectedCity);
      }
    } else if (activeTab === 'co2') {
      if (!attemptedRef.current.has('co2-mlo')) {
        attemptedRef.current.add('co2-mlo');
        loadCo2Mlo();
      }
      if (!attemptedRef.current.has('co2-global')) {
        attemptedRef.current.add('co2-global');
        loadCo2Global();
      }
    } else if (activeTab === 'precip') {
      if (precipMode === 'annual') {
        loadClimate(selectedCity, yearStart);
      } else {
        loadPower(selectedCity);
      }
    } else if (activeTab === 'timeline') {
      if (!attemptedRef.current.has('global-anomaly')) {
        attemptedRef.current.add('global-anomaly');
        loadGlobalAnomaly();
      }
      if (!attemptedRef.current.has('co2-mlo')) {
        attemptedRef.current.add('co2-mlo');
        loadCo2Mlo();
      }
      if (!attemptedRef.current.has('co2-global')) {
        attemptedRef.current.add('co2-global');
        loadCo2Global();
      }
    } else if (activeTab === 'projections') {
      loadProjections(selectedCity, projectionModelChoice);
    } else if (activeTab === 'observation') {
      if (obsMode === 'gibs') {
        loadGibs(gibsDate);
      } else if (obsMode === 'events' && !attemptedRef.current.has('events')) {
        attemptedRef.current.add('events');
        loadEvents();
      } else if (obsMode === 'quakes' && !attemptedRef.current.has('quakes')) {
        attemptedRef.current.add('quakes');
        loadQuakes();
      }
    }
  }, [
    activeTab,
    tempMode,
    precipMode,
    obsMode,
    selectedCity,
    yearStart,
    gibsDate,
    projectionModelChoice,
    loadGibs,
    loadEvents,
    loadQuakes,
    loadGlobalAnomaly,
    loadClimate,
    loadPower,
    loadCo2Mlo,
    loadCo2Global,
    loadProjections,
  ]);

  // Comparison city loader
  useEffect(() => {
    if ((activeTab === 'temperature' && tempMode === 'regional') || (activeTab === 'precip' && precipMode === 'annual')) {
      if (compareCityId && compareCityId !== selectedCity.id) {
        loadCompareClimate(compareCityId, yearStart);
      } else {
        setCompareClimateData(null);
      }
    }
  }, [activeTab, tempMode, precipMode, compareCityId, selectedCity.id, yearStart, loadCompareClimate]);

  // Derived metrics
  const globalAnomalyPoints = globalAnomalyData?.legacyDataset?.points ?? [];
  const globalAnomalyStats = useMemo(() => computeSeriesStats(globalAnomalyPoints), [globalAnomalyPoints]);
  const globalAnomalySlope = useMemo(() => computeLinearSlopePerDecade(globalAnomalyPoints), [globalAnomalyPoints]);

  const regionalTempPoints = useMemo(
    () => (climateData ? climateData.points.map((p) => ({ x: p.x, y: p.y })) : []),
    [climateData],
  );
  const compareTempPoints = useMemo(
    () => (compareClimateData ? compareClimateData.points.map((p) => ({ x: p.x, y: p.y })) : []),
    [compareClimateData],
  );
  const regionalPrecipPoints = useMemo(
    () => (climateData ? climateData.points.map((p) => ({ x: p.x, y: p.secondaryY ?? 0 })) : []),
    [climateData],
  );
  const comparePrecipPoints = useMemo(
    () => (compareClimateData ? compareClimateData.points.map((p) => ({ x: p.x, y: p.secondaryY ?? 0 })) : []),
    [compareClimateData],
  );

  const regionalTempStats = useMemo(() => computeSeriesStats(regionalTempPoints), [regionalTempPoints]);
  const regionalPrecipStats = useMemo(() => computeSeriesStats(regionalPrecipPoints), [regionalPrecipPoints]);

  const powerT2m = useMemo(() => extractPowerSeries(powerData, 'T2M'), [powerData]);
  const powerT2mMax = useMemo(() => extractPowerSeries(powerData, 'T2M_MAX'), [powerData]);
  const powerT2mMin = useMemo(() => extractPowerSeries(powerData, 'T2M_MIN'), [powerData]);
  const powerPrecip = useMemo(() => extractPowerSeries(powerData, 'PRECTOTCORR'), [powerData]);

  const co2MloPoints = co2MloData?.points ?? [];
  const co2GlobalPoints = co2GlobalData?.legacyDataset?.points ?? [];

  const co2Overlap = useMemo(() => {
    const globalMap = new Map(co2GlobalPoints.map((p) => [p.x, p]));
    const primary: SeriesPoint[] = [];
    const secondary: SeriesPoint[] = [];
    for (const mloPt of co2MloPoints) {
      const glPt = globalMap.get(mloPt.x);
      if (glPt) {
        primary.push(mloPt);
        secondary.push(glPt);
      }
    }
    return { primary, secondary };
  }, [co2MloPoints, co2GlobalPoints]);

  const co2LatestMlo = co2MloPoints[co2MloPoints.length - 1] ?? null;
  const co2PrevMlo = co2MloPoints[co2MloPoints.length - 2] ?? null;
  const co2LatestGlobal = co2GlobalPoints[co2GlobalPoints.length - 1] ?? null;
  const co2PrevGlobal = co2GlobalPoints[co2GlobalPoints.length - 2] ?? null;

  const activeTimeline = TIMELINE_PERIODS.find((t) => t.id === timelinePeriodId) ?? TIMELINE_PERIODS[0];
  const timelineAnomalyPoints = useMemo(
    () =>
      globalAnomalyPoints.filter((p) => {
        const y = Number(p.x);
        return y >= activeTimeline.start && y <= activeTimeline.end;
      }),
    [globalAnomalyPoints, activeTimeline],
  );
  const timelineAnomalySlope = useMemo(
    () => computeLinearSlopePerDecade(timelineAnomalyPoints),
    [timelineAnomalyPoints],
  );
  const timelineCo2Points = useMemo(
    () =>
      co2MloPoints.filter((p) => {
        const y = Number(p.x);
        return y >= activeTimeline.start && y <= activeTimeline.end;
      }),
    [co2MloPoints, activeTimeline],
  );

  // Projections summaries (strictly separated into historical sim <= 2024 vs future projection >= 2025)
  const projectionSummary = useMemo(() => {
    if (!projectionData) return null;
    const hist = projectionData.annual.filter((a) => !a.isProjection);
    const future = projectionData.annual.filter((a) => a.isProjection);
    const avg = (nums: Array<number | null>) => {
      const valid = nums.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
      return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
    };
    const histMeanT = avg(hist.map((a) => a.tempMeanC));
    const futMeanT = avg(future.map((a) => a.tempMeanC));
    const histMeanP = avg(hist.map((a) => a.precipSumMm));
    const futMeanP = avg(future.map((a) => a.precipSumMm));
    const futSpreadMin = avg(future.map((a) => a.modelSpreadMinC));
    const futSpreadMax = avg(future.map((a) => a.modelSpreadMaxC));
    return {
      histCount: hist.length,
      futureCount: future.length,
      histMeanT,
      futMeanT,
      tempDelta: histMeanT !== null && futMeanT !== null ? futMeanT - histMeanT : null,
      histMeanP,
      futMeanP,
      precipDelta: histMeanP !== null && futMeanP !== null ? futMeanP - histMeanP : null,
      futSpreadMin,
      futSpreadMax,
    };
  }, [projectionData]);

  const projectionChartPoints = useMemo(() => {
    if (!projectionData) return { hist: [] as SeriesPoint[], all: [] as SeriesPoint[] };
    const all = projectionData.annual
      .filter((a) => (projectionMetric === 'temp' ? a.tempMeanC !== null : a.precipSumMm !== null))
      .map((a) => ({
        x: a.year,
        y: projectionMetric === 'temp' ? (a.tempMeanC as number) : (a.precipSumMm as number),
        label: a.isProjection ? `${a.year} (projection)` : `${a.year} (historical sim)`,
      }));
    const hist = projectionData.annual
      .filter((a) => !a.isProjection && (projectionMetric === 'temp' ? a.tempMeanC !== null : a.precipSumMm !== null))
      .map((a) => ({
        x: a.year,
        y: projectionMetric === 'temp' ? (a.tempMeanC as number) : (a.precipSumMm as number),
      }));
    return { hist, all };
  }, [projectionData, projectionMetric]);

  const compareCity = CLIMATE_LOCATIONS.find((c) => c.id === compareCityId);

  const navTabs: Array<{ id: EarthTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'globe', label: 'Interactive Globe', icon: Globe2 },
    { id: 'temperature', label: 'Temperature', icon: Thermometer },
    { id: 'co2', label: 'CO₂ Explorer', icon: Wind },
    { id: 'precip', label: 'Precipitation', icon: CloudRain },
    { id: 'timeline', label: 'Climate Timeline', icon: History },
    { id: 'projections', label: 'Projections', icon: TrendingUp },
    { id: 'observation', label: 'Earth Observation', icon: Satellite },
  ];

  return (
    <main className="relative z-10 w-full min-h-[calc(100dvh-4rem)] pb-24">
      {/* Immersive Earth Horizon Hero */}
      <section className="relative w-full h-[190px] sm:h-[260px] lg:h-[300px] overflow-hidden border-b border-white/10">
        <img
          src={earthLabHero}
          alt="Curved horizon of Earth seen from low Earth orbit with swirling cloud systems"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#020512] via-[#020512]/55 to-[#020512]/25" />
        <div className="absolute inset-0 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col justify-end pb-4 sm:pb-7">
          <p className="text-[11px] sm:text-xs text-[#30e8c0] tracking-wider mb-1">
            Earth Science · Official NASA, NOAA, USGS &amp; Open-Meteo Datasets
          </p>
          <h1 className="font-display font-black text-2xl sm:text-4xl lg:text-5xl text-[#f0ead8] tracking-tight text-balance">
            Earth Lab
          </h1>
          <p className="text-xs sm:text-base text-slate-300 mt-1.5 sm:mt-2 max-w-2xl leading-relaxed line-clamp-2 sm:line-clamp-none">
            Explore global temperature anomalies, atmospheric CO₂, precipitation, satellite imagery,
            natural events, and CMIP6 climate projections with transparent sources and explanations.
          </p>
        </div>
      </section>

      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-5 sm:space-y-6">
        {/* Offline status banner */}
        {isOffline && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-xl border border-amber-400/40 bg-amber-950/50 px-4 py-3 text-xs sm:text-sm text-amber-100"
          >
            <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              You appear to be offline. Live scientific feeds and satellite layers cannot refresh until your connection returns. Previously loaded charts remain visible.
            </span>
          </div>
        )}

        {/* Primary Tab Bar */}
        <nav
          aria-label="Earth Lab sections"
          className="flex overflow-x-auto scrollbar-hide md:flex-wrap items-center gap-2 border-b border-white/10 pb-3"
        >
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] sm:min-h-[38px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#30e8c0]/15 text-[#f0ead8] border border-[#30e8c0]/45'
                    : 'text-slate-400 hover:text-[#f0ead8] border border-transparent hover:bg-white/5'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#30e8c0]' : ''}`} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: INTERACTIVE 3D EARTH GLOBE */}
        {activeTab === 'globe' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">
                  Interactive 3D Earth Explorer
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
                  Displays genuine NASA Earthdata GIBS EPSG:4326 satellite imagery over Blue Marble relief,
                  paired with real NASA EONET natural events and USGS M4.5+ earthquake coordinates.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  loadGibs(gibsDate, true);
                  loadEvents(true);
                  loadQuakes(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${gibsLoading ? 'animate-spin' : ''}`} />
                Refresh Globe Layers
              </button>
            </div>

            {gibsError && (
              <ApiErrorBanner error={gibsError} onRetry={() => loadGibs(gibsDate, true)} />
            )}

            <InteractiveEarthGlobe
              cities={CLIMATE_LOCATIONS}
              selectedCity={selectedCity}
              onSelectCity={(city) => setSelectedCity(city)}
              gibsLayers={gibsData?.layers ?? []}
              gibsDate={gibsDate}
              onChangeGibsDate={(d) => setGibsDate(d)}
              events={eventsData?.events ?? []}
              quakes={quakesData?.quakes ?? []}
              onLoadEvents={() => loadEvents(true)}
              onLoadQuakes={() => loadQuakes(true)}
              isOffline={isOffline}
            />

            <ChartExplanationCard
              title="About the Interactive Earth Globe"
              defaultOpen={false}
              content={{
                whatAmILookingAt:
                  'A rotatable 3D sphere wrapped with official NASA Earthdata GIBS full-globe satellite mosaics (EPSG:4326) plus real event pins.',
                whatMeasurementMeans:
                  'Different layers show reflected visible light (True Color), rainfall rate (IMERG), vegetation greenness (NDVI), daytime surface skin temperature (LST), or cloud cover fraction.',
                patternVisible:
                  'Tropical rain belts near the equator, desert belts around ±25° latitude, and volcanic/seismic clusters along the Pacific Ring of Fire.',
                whyItMatters:
                  'Viewing Earth as a connected system helps students see how clouds, forests, oceans, storms, and tectonic plates interact.',
                limitations:
                  'Visual browse imagery is not calibrated station data. Optical layers have clouds and orbital swath gaps; Land Surface Temperature measures ground skin heat, not 2 m air temperature.',
                dataSource:
                  'NASA Earthdata GIBS (Blue Marble, Terra/MODIS, Suomi NPP/VIIRS, GPM/IMERG), NASA EONET v3, and USGS Earthquake Hazards Program.',
              }}
            />
          </section>
        )}

        {/* TAB 2: GLOBAL & REGIONAL TEMPERATURE EXPLORER */}
        {activeTab === 'temperature' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">
                  {tempMode === 'global'
                    ? 'Global Temperature Anomaly (1880–Present)'
                    : tempMode === 'regional'
                      ? `Regional Annual Temperature — ${selectedCity.label}`
                      : `Daily Air Temperature (Mean / Max / Min) — ${selectedCity.label}`}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
                  {tempMode === 'global'
                    ? 'NASA GISS GISTEMP v4 global land-ocean anomaly vs. 1951–1980 mean (classification: observation).'
                    : tempMode === 'regional'
                      ? 'Open-Meteo ERA5 reanalysis — local climate record, NOT a global anomaly indicator.'
                      : 'NASA POWER daily 2m air temperature (T2M, T2M_MAX, T2M_MIN) — local satellite/reanalysis grid, lagged ~2–3 days.'}
                </p>
              </div>
              <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#020512] border border-white/10 gap-1">
                {(
                  [
                    { id: 'global', label: 'Global Anomaly' },
                    { id: 'regional', label: 'Regional (ERA5)' },
                    { id: 'power-daily', label: 'Daily Min/Max (POWER)' },
                  ] as Array<{ id: TempMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTempMode(m.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      tempMode === m.id
                        ? 'bg-[#30e8c0]/20 text-[#30e8c0]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Scientific Distinction Callout */}
            <div className="rounded-xl border border-[#4ab8ff]/30 bg-[#4ab8ff]/8 px-4 py-2.5 text-xs text-slate-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-[#4ab8ff] shrink-0 mt-0.5" />
              <span>
                <strong>Key Scientific Distinction:</strong> Local daily or city temperatures describe regional weather and local climate. Only long-term global composites like <strong>NASA GISS GISTEMP v4</strong> measure planet-wide temperature anomalies relative to a baseline (1951–1980).
              </span>
            </div>

            {/* MODE A: GLOBAL ANOMALY */}
            {tempMode === 'global' && (
              <>
                {globalAnomalyLoading && (
                  <div className="h-[280px] rounded-xl bg-white/5 animate-pulse flex items-center justify-center text-sm text-slate-400">
                    Loading NASA GISS GISTEMP v4 global anomaly record…
                  </div>
                )}
                {globalAnomalyError && !globalAnomalyLoading && (
                  <ApiErrorBanner error={globalAnomalyError} onRetry={() => loadGlobalAnomaly(true)} />
                )}
                {globalAnomalyData && globalAnomalyData.legacyDataset && !globalAnomalyLoading && !globalAnomalyError && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Latest Complete Year</div>
                        <div className="font-mono text-white font-semibold mt-1 text-base">
                          {globalAnomalyPoints[globalAnomalyPoints.length - 1]?.x}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Latest Anomaly</div>
                        <div className="font-mono text-amber-300 font-semibold mt-1 text-base">
                          {globalAnomalyPoints[globalAnomalyPoints.length - 1]?.y >= 0 ? '+' : ''}
                          {globalAnomalyPoints[globalAnomalyPoints.length - 1]?.y.toFixed(2)} °C
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Long-Term Trend</div>
                        <div className="font-mono text-[#30e8c0] font-semibold mt-1 text-base">
                          {globalAnomalySlope !== null
                            ? `${globalAnomalySlope >= 0 ? '+' : ''}${globalAnomalySlope.toFixed(3)} °C/dec`
                            : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Min / Max Recorded</div>
                        <div className="font-mono text-slate-200 font-semibold mt-1 text-sm">
                          {formatSciValue(globalAnomalyStats.min)} / +{formatSciValue(globalAnomalyStats.max)} °C
                        </div>
                      </div>
                    </div>

                    <DataChart
                      points={globalAnomalyPoints}
                      xLabel="Year"
                      yLabel="Global Temp Anomaly (vs 1951–1980)"
                      yUnit="°C"
                      color="#f59e0b"
                      chartType="line"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSendToDataStudio({
                            ...globalAnomalyData.legacyDataset!,
                            providerId: 'nasa-giss-gistemp-v4',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-100 cursor-pointer"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-[#30e8c0]" /> Open in Data Studio
                      </button>
                      <button
                        type="button"
                        onClick={() => loadGlobalAnomaly(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-200 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Refresh
                      </button>
                    </div>

                    <ChartExplanationCard
                      onAskFollowUp={() =>
                        onExplainWithAi({
                          ...globalAnomalyData.legacyDataset!,
                          providerId: 'nasa-giss-gistemp-v4',
                        })
                      }
                      content={{
                        whatAmILookingAt:
                          'Annual global surface temperature anomaly from 1880 to the latest complete year, combining land weather stations and ocean surface measurements.',
                        whatMeasurementMeans:
                          'An anomaly measures how much warmer or cooler Earth was compared to the 1951–1980 average (0.0 °C). Positive values mean warmer than that baseline.',
                        patternVisible: `Over the full record the linear trend is approximately ${globalAnomalySlope !== null ? `${globalAnomalySlope >= 0 ? '+' : ''}${globalAnomalySlope.toFixed(3)} °C per decade` : 'upward'}, with warming accelerating sharply since the late 1970s.`,
                        whyItMatters:
                          'Small global averages represent huge amounts of extra energy stored in Earth’s oceans, land, ice sheets, and atmosphere, amplifying heatwaves and sea-level rise.',
                        limitations:
                          'Early decades (pre-1920) had fewer weather stations and ocean buoys, especially near the poles. Incomplete calendar years marked "***" are excluded rather than filled with 0.',
                        dataSource:
                          'NASA Goddard Institute for Space Studies — GISTEMP v4 (GLB.Ts+dSST.csv). Data classification: observation (station+ocean composite).',
                      }}
                    />

                    <ProvenanceBadge provenance={globalAnomalyData.provenance} />
                  </>
                )}
              </>
            )}

            {/* MODE B: REGIONAL ERA5 + COMPARISON */}
            {tempMode === 'regional' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
                    <span className="shrink-0">Primary City</span>
                    <select
                      value={selectedCity.id}
                      onChange={(e) => {
                        const found = CLIMATE_LOCATIONS.find((c) => c.id === e.target.value);
                        if (found) setSelectedCity(found);
                      }}
                      className="w-full h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                    >
                      {CLIMATE_LOCATIONS.map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
                    <span className="shrink-0">Compare With</span>
                    <select
                      value={compareCityId}
                      onChange={(e) => setCompareCityId(e.target.value)}
                      className="w-full h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                    >
                      <option value="">None</option>
                      {CLIMATE_LOCATIONS.filter((c) => c.id !== selectedCity.id).map((c) => (
                        <option key={c.id} value={c.id}>{c.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2">
                    <span className="shrink-0">Start Year</span>
                    <select
                      value={yearStart}
                      onChange={(e) => setYearStart(Number(e.target.value))}
                      className="w-full h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                    >
                      <option value={1980}>1980–2024</option>
                      <option value={1995}>1995–2024</option>
                      <option value={2005}>2005–2024</option>
                      <option value={2015}>2015–2024</option>
                    </select>
                  </label>
                </div>

                {climateLoading && (
                  <div className="h-[280px] rounded-xl bg-white/5 animate-pulse flex items-center justify-center text-sm text-slate-400">
                    Loading Open-Meteo ERA5 reanalysis…
                  </div>
                )}
                {climateError && !climateLoading && (
                  <ApiErrorBanner error={climateError} onRetry={() => loadClimate(selectedCity, yearStart, true)} />
                )}
                {climateData && !climateLoading && !climateError && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Mean ({selectedCity.label})</div>
                        <div className="font-mono text-[#30e8c0] font-semibold mt-1 text-base">
                          {formatSciValue(regionalTempStats.mean)} °C
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Coolest / Warmest Year</div>
                        <div className="font-mono text-white font-semibold mt-1 text-sm">
                          {formatSciValue(regionalTempStats.min)} / {formatSciValue(regionalTempStats.max)} °C
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Years Loaded</div>
                        <div className="font-mono text-slate-200 font-semibold mt-1 text-base">
                          {regionalTempPoints.length}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Data Classification</div>
                        <div className="font-mono text-[#4ab8ff] font-semibold mt-1 uppercase">
                          Reanalysis
                        </div>
                      </div>
                    </div>

                    <DataChart
                      points={regionalTempPoints}
                      xLabel="Year"
                      yLabel={`${selectedCity.label} Mean Temp`}
                      yUnit="°C"
                      color="#30e8c0"
                      chartType="line"
                      secondaryPoints={compareTempPoints.length ? compareTempPoints : undefined}
                      secondaryLabel={compareCity?.label}
                      secondaryUnit="°C"
                      secondaryColor="#e8b84b"
                    />
                    {compareLoading && (
                      <p className="text-xs text-slate-400">Loading comparison city series…</p>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSendToDataStudio({
                            ...climateData,
                            providerId: 'open-meteo-era5',
                            datasetRef: 'earth:climate',
                            queryParams: {
                              latitude: selectedCity.lat,
                              longitude: selectedCity.lon,
                              startYear: yearStart,
                              endYear: 2024,
                              label: selectedCity.label,
                            },
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-100 cursor-pointer"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-[#30e8c0]" /> Open in Data Studio
                      </button>
                    </div>

                    <ChartExplanationCard
                      onAskFollowUp={() =>
                        onExplainWithAi({
                          ...climateData,
                          providerId: 'open-meteo-era5',
                          datasetRef: 'earth:climate',
                          queryParams: {
                            latitude: selectedCity.lat,
                            longitude: selectedCity.lon,
                            startYear: yearStart,
                            endYear: 2024,
                            label: selectedCity.label,
                          },
                        })
                      }
                      content={{
                        whatAmILookingAt: `Annual average 2-meter air temperature for ${selectedCity.label}${compareCity ? ` compared with ${compareCity.label}` : ''} from ${yearStart} to 2024.`,
                        whatMeasurementMeans:
                          'Each point averages all daily temperatures in that calendar year in degrees Celsius (°C) across an ERA5 reanalysis grid cell.',
                        patternVisible:
                          'Single-city records swing up and down naturally year to year due to local weather patterns, monsoons, and El Niño/La Niña cycles.',
                        whyItMatters:
                          'Regional temperature baselines help cities plan infrastructure, agriculture, cooling demand, and water resources.',
                        limitations:
                          'ERA5 is a reanalysis (~9–25 km grid), not an individual rooftop thermometer, and a single city cannot represent the whole planet.',
                        dataSource: 'Open-Meteo Historical Weather Archive (ECMWF ERA5 reanalysis).',
                      }}
                    />
                    <ProvenanceBadge provenance={climateData.provenance} />
                  </>
                )}
              </>
            )}

            {/* MODE C: NASA POWER DAILY MEAN / MAX / MIN */}
            {tempMode === 'power-daily' && (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label="Select location"
                    value={selectedCity.id}
                    onChange={(e) => {
                      const found = CLIMATE_LOCATIONS.find((c) => c.id === e.target.value);
                      if (found) setSelectedCity(found);
                    }}
                    className="w-full sm:w-auto h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                  >
                    {CLIMATE_LOCATIONS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => loadPower(selectedCity, true)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${powerLoading ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                </div>

                {powerError && <ApiErrorBanner error={powerError} onRetry={() => loadPower(selectedCity, true)} />}
                {powerLoading && !powerData && (
                  <p className="text-sm text-slate-400 py-8 text-center">Loading NASA POWER daily records…</p>
                )}

                {powerData && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Daily Mean Range</div>
                        <div className="font-mono text-[#30e8c0] font-semibold mt-1">
                          {powerT2m.length
                            ? `${Math.min(...powerT2m.map((p) => p.y)).toFixed(1)} to ${Math.max(...powerT2m.map((p) => p.y)).toFixed(1)} °C`
                            : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Peak Daily Max (T2M_MAX)</div>
                        <div className="font-mono text-rose-300 font-semibold mt-1">
                          {powerT2mMax.length ? `${Math.max(...powerT2mMax.map((p) => p.y)).toFixed(1)} °C` : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Lowest Daily Min (T2M_MIN)</div>
                        <div className="font-mono text-[#4ab8ff] font-semibold mt-1">
                          {powerT2mMin.length ? `${Math.min(...powerT2mMin.map((p) => p.y)).toFixed(1)} °C` : '—'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Missing (-999 → null)</div>
                        <div className="font-mono text-amber-300 font-semibold mt-1">
                          {powerData.quality.missingValues}
                        </div>
                      </div>
                    </div>

                    <DataChart
                      points={powerT2mMax.length ? powerT2mMax : powerT2m}
                      xLabel="Date (UTC)"
                      yLabel="Daily Max (T2M_MAX)"
                      yUnit="°C"
                      color="#f59e0b"
                      chartType="line"
                      secondaryPoints={powerT2mMin.length ? powerT2mMin : undefined}
                      secondaryLabel="Daily Min (T2M_MIN)"
                      secondaryUnit="°C"
                      secondaryColor="#4ab8ff"
                    />

                    {powerData.legacyDataset && (
                      <ChartExplanationCard
                        onAskFollowUp={() =>
                          onExplainWithAi({
                            ...powerData.legacyDataset!,
                            providerId: 'nasa-power-daily',
                            queryParams: {
                              latitude: selectedCity.lat,
                              longitude: selectedCity.lon,
                              label: selectedCity.label,
                            },
                          })
                        }
                        content={{
                          whatAmILookingAt: `Recent 30-day daily maximum and minimum air temperatures for ${selectedCity.label} from NASA POWER.`,
                          whatMeasurementMeans:
                            'T2M_MAX and T2M_MIN are the warmest and coolest 2-meter air temperatures estimated each UTC day in °C.',
                          patternVisible:
                            'The vertical gap between the amber (max) and blue (min) lines shows the daily temperature swing, which tends to be larger in dry air and smaller on cloudy/humid days.',
                          whyItMatters:
                            'Daily extremes govern heat stress, crop growth, frost risk, and solar energy system efficiency.',
                          limitations:
                            'NASA POWER lags ~2–3 days behind real-time and uses a 0.5° × 0.625° MERRA-2 grid rather than a single neighborhood sensor. Fill values (-999) are preserved as null.',
                          dataSource: 'NASA LaRC POWER Project (MERRA-2 / CERES reanalysis).',
                        }}
                      />
                    )}
                    <ProvenanceBadge provenance={powerData.provenance} />
                  </>
                )}
              </>
            )}
          </section>
        )}

        {/* TAB 3: ATMOSPHERIC CO2 EXPLORER */}
        {activeTab === 'co2' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">
                  Atmospheric CO₂ Explorer
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
                  Official NOAA Global Monitoring Laboratory annual dry-air mole fraction records (ppm).
                  Single-station Mauna Loa and globally averaged marine surface records are kept strictly distinct.
                </p>
              </div>
              <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#020512] border border-white/10 gap-1">
                {(
                  [
                    { id: 'compare', label: 'Compare Both (1979–Present)' },
                    { id: 'mlo', label: 'Mauna Loa Station (1959+)' },
                    { id: 'global', label: 'Global Marine Surface (1979+)' },
                  ] as Array<{ id: Co2Mode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCo2Mode(m.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      co2Mode === m.id
                        ? 'bg-[#30e8c0]/20 text-[#30e8c0]'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {(co2MloLoading || co2GlobalLoading) && !co2MloData && !co2GlobalData && (
              <div className="h-[280px] rounded-xl bg-white/5 animate-pulse flex items-center justify-center text-sm text-slate-400">
                Loading official NOAA GML atmospheric CO₂ records…
              </div>
            )}
            {co2MloError && <ApiErrorBanner error={co2MloError} onRetry={() => loadCo2Mlo(true)} />}
            {co2GlobalError && <ApiErrorBanner error={co2GlobalError} onRetry={() => loadCo2Global(true)} />}

            {(co2MloData || co2GlobalData) && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Mauna Loa ({co2LatestMlo?.x ?? '—'})</div>
                    <div className="font-mono text-[#30e8c0] font-semibold mt-1 text-base">
                      {co2LatestMlo ? `${co2LatestMlo.y.toFixed(2)} ppm` : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Station: 19.5°N, 155.6°W (3,397 m)
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Mauna Loa YoY Change</div>
                    <div className="font-mono text-amber-300 font-semibold mt-1 text-base">
                      {co2LatestMlo && co2PrevMlo
                        ? `+${(co2LatestMlo.y - co2PrevMlo.y).toFixed(2)} ppm/yr`
                        : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {co2PrevMlo ? `vs. ${co2PrevMlo.x}` : ''}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Global Marine ({co2LatestGlobal?.x ?? '—'})</div>
                    <div className="font-mono text-[#4ab8ff] font-semibold mt-1 text-base">
                      {co2LatestGlobal ? `${co2LatestGlobal.y.toFixed(2)} ppm` : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Multi-site marine boundary layer
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Global YoY Change</div>
                    <div className="font-mono text-amber-300 font-semibold mt-1 text-base">
                      {co2LatestGlobal && co2PrevGlobal
                        ? `+${(co2LatestGlobal.y - co2PrevGlobal.y).toFixed(2)} ppm/yr`
                        : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {co2PrevGlobal ? `vs. ${co2PrevGlobal.x}` : ''}
                    </div>
                  </div>
                </div>

                {co2Mode === 'compare' && co2Overlap.primary.length > 0 && (
                  <DataChart
                    points={co2Overlap.primary}
                    xLabel="Year"
                    yLabel="Mauna Loa Station CO₂"
                    yUnit="ppm"
                    color="#30e8c0"
                    chartType="line"
                    secondaryPoints={co2Overlap.secondary}
                    secondaryLabel="Global Marine Surface CO₂"
                    secondaryUnit="ppm"
                    secondaryColor="#4ab8ff"
                  />
                )}
                {co2Mode === 'mlo' && co2MloPoints.length > 0 && (
                  <DataChart
                    points={co2MloPoints}
                    xLabel="Year"
                    yLabel="Mauna Loa Station CO₂"
                    yUnit="ppm"
                    color="#30e8c0"
                    chartType="line"
                  />
                )}
                {co2Mode === 'global' && co2GlobalPoints.length > 0 && (
                  <DataChart
                    points={co2GlobalPoints}
                    xLabel="Year"
                    yLabel="Global Marine Surface CO₂"
                    yUnit="ppm"
                    color="#4ab8ff"
                    chartType="line"
                  />
                )}

                <div className="flex flex-wrap gap-2">
                  {co2MloData && (
                    <button
                      type="button"
                      onClick={() =>
                        onSendToDataStudio({
                          ...co2MloData,
                          providerId: 'noaa-gml-co2',
                          datasetRef: 'earth:co2',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-100 cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-[#30e8c0]" /> Mauna Loa → Data Studio
                    </button>
                  )}
                  {co2GlobalData?.legacyDataset && (
                    <button
                      type="button"
                      onClick={() =>
                        onSendToDataStudio({
                          ...co2GlobalData.legacyDataset!,
                          providerId: 'noaa-gml-co2-global',
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-100 cursor-pointer"
                    >
                      <BarChart3 className="w-3.5 h-3.5 text-[#4ab8ff]" /> Global Surface → Data Studio
                    </button>
                  )}
                </div>

                <ChartExplanationCard
                  onAskFollowUp={
                    (co2Mode === 'global' ? co2GlobalData?.legacyDataset : co2MloData)
                      ? () =>
                          onExplainWithAi(
                            co2Mode === 'global' && co2GlobalData?.legacyDataset
                              ? { ...co2GlobalData.legacyDataset, providerId: 'noaa-gml-co2-global' }
                              : { ...co2MloData!, providerId: 'noaa-gml-co2', datasetRef: 'earth:co2' },
                          )
                      : undefined
                  }
                  content={{
                    whatAmILookingAt:
                      'Annual average atmospheric carbon dioxide concentration from direct air measurements at Mauna Loa Observatory (Hawaii) and NOAA’s global marine surface network.',
                    whatMeasurementMeans:
                      'Measured in parts per million (ppm) — the number of CO₂ molecules per million molecules of dry air.',
                    patternVisible:
                      'Both curves rise steadily and closely together, with a slight offset because Mauna Loa sits high in the Northern Hemisphere where most industrial emissions occur.',
                    whyItMatters:
                      'CO₂ traps outgoing infrared radiation (the greenhouse effect). Rising concentrations directly drive long-term global warming and ocean acidification.',
                    limitations:
                      'Annual means hide the seasonal breathing cycle (plants absorb CO₂ in Northern summer and release it in winter). Mauna Loa begins in 1959; the global marine average begins in 1979.',
                    dataSource:
                      'NOAA Global Monitoring Laboratory (co2_annmean_mlo.txt & co2_annmean_gl.txt). Data classification: direct observation.',
                  }}
                />

                {co2MloData && <ProvenanceBadge provenance={co2MloData.provenance} />}
                {co2GlobalData && <ProvenanceBadge provenance={co2GlobalData.provenance} />}
              </>
            )}
          </section>
        )}

        {/* TAB 4: RAINFALL & PRECIPITATION */}
        {activeTab === 'precip' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">
                  Rainfall &amp; Precipitation Explorer — {selectedCity.label}
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
                  Compare historical annual totals (mm/year, ERA5 reanalysis) or recent daily bias-corrected precipitation (mm/day, NASA POWER).
                </p>
              </div>
              <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#020512] border border-white/10 gap-1">
                <button
                  type="button"
                  onClick={() => setPrecipMode('annual')}
                  className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    precipMode === 'annual' ? 'bg-[#4ab8ff]/20 text-[#4ab8ff]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Annual (ERA5, mm)
                </button>
                <button
                  type="button"
                  onClick={() => setPrecipMode('daily')}
                  className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    precipMode === 'daily' ? 'bg-[#4ab8ff]/20 text-[#4ab8ff]' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Daily (NASA POWER, mm/day)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                aria-label="Select primary city"
                value={selectedCity.id}
                onChange={(e) => {
                  const found = CLIMATE_LOCATIONS.find((c) => c.id === e.target.value);
                  if (found) setSelectedCity(found);
                }}
                className="w-full h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
              >
                {CLIMATE_LOCATIONS.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
              {precipMode === 'annual' && (
                <>
                  <select
                    aria-label="Select comparison city"
                    value={compareCityId}
                    onChange={(e) => setCompareCityId(e.target.value)}
                    className="w-full h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                  >
                    <option value="">Compare city (optional)…</option>
                    {CLIMATE_LOCATIONS.filter((c) => c.id !== selectedCity.id).map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Start year"
                    value={yearStart}
                    onChange={(e) => setYearStart(Number(e.target.value))}
                    className="w-full h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                  >
                    <option value={1980}>1980–2024</option>
                    <option value={1995}>1995–2024</option>
                    <option value={2005}>2005–2024</option>
                    <option value={2015}>2015–2024</option>
                  </select>
                </>
              )}
            </div>

            {precipMode === 'annual' && (
              <>
                {climateLoading && (
                  <div className="h-[280px] rounded-xl bg-white/5 animate-pulse flex items-center justify-center text-sm text-slate-400">
                    Loading annual precipitation data…
                  </div>
                )}
                {climateError && !climateLoading && (
                  <ApiErrorBanner error={climateError} onRetry={() => loadClimate(selectedCity, yearStart, true)} />
                )}
                {climateData && !climateLoading && !climateError && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Mean Annual Rainfall</div>
                        <div className="font-mono text-[#4ab8ff] font-semibold mt-1 text-base">
                          {formatSciValue(regionalPrecipStats.mean)} mm/yr
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Driest Year</div>
                        <div className="font-mono text-amber-300 font-semibold mt-1 text-base">
                          {formatSciValue(regionalPrecipStats.min)} mm
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-slate-400">Wettest Year</div>
                        <div className="font-mono text-[#30e8c0] font-semibold mt-1 text-base">
                          {formatSciValue(regionalPrecipStats.max)} mm
                        </div>
                      </div>
                    </div>

                    <DataChart
                      points={regionalPrecipPoints}
                      xLabel="Year"
                      yLabel={`${selectedCity.label} Precip`}
                      yUnit="mm"
                      color="#4ab8ff"
                      chartType={comparePrecipPoints.length ? 'line' : 'bar'}
                      secondaryPoints={comparePrecipPoints.length ? comparePrecipPoints : undefined}
                      secondaryLabel={compareCity?.label}
                      secondaryUnit="mm"
                      secondaryColor="#e8b84b"
                    />

                    <ChartExplanationCard
                      onAskFollowUp={() =>
                        onExplainWithAi({
                          ...climateData,
                          providerId: 'open-meteo-era5',
                          datasetRef: 'earth:climate',
                          queryParams: {
                            latitude: selectedCity.lat,
                            longitude: selectedCity.lon,
                            startYear: yearStart,
                            endYear: 2024,
                            variable: 'precipitation_sum_annual',
                            label: selectedCity.label,
                          },
                        })
                      }
                      content={{
                        whatAmILookingAt: `Total annual precipitation (rain + melted snow) recorded in the ERA5 reanalysis grid for ${selectedCity.label}${compareCity ? ` compared to ${compareCity.label}` : ''}.`,
                        whatMeasurementMeans:
                          'Millimeters (mm) represent the depth water would reach on a flat surface if none evaporated or drained away.',
                        patternVisible:
                          'Precipitation is much noisier than temperature — individual dry or flood years can vary dramatically from the long-term average.',
                        whyItMatters:
                          'Shifts in rainfall timing and extremes affect drinking water, flooding, drought risk, and food production.',
                        limitations:
                          'Annual sums hide intense short storms versus gentle rain across months. Reanalysis smooths out isolated local thunderstorms.',
                        dataSource: 'Open-Meteo Historical Weather Archive (ECMWF ERA5 reanalysis).',
                      }}
                    />
                    <ProvenanceBadge provenance={climateData.provenance} />
                  </>
                )}
              </>
            )}

            {precipMode === 'daily' && (
              <>
                {powerLoading && !powerData && (
                  <p className="text-sm text-slate-400 py-8 text-center">Loading NASA POWER daily precipitation…</p>
                )}
                {powerError && <ApiErrorBanner error={powerError} onRetry={() => loadPower(selectedCity, true)} />}
                {powerData && (
                  <>
                    <DataChart
                      points={powerPrecip}
                      xLabel="Date (UTC)"
                      yLabel="Daily Precipitation (PRECTOTCORR)"
                      yUnit="mm/day"
                      color="#4ab8ff"
                      chartType="bar"
                    />
                    {powerData.legacyDataset && (
                      <ChartExplanationCard
                        onAskFollowUp={() =>
                          onExplainWithAi({
                            ...powerData.legacyDataset!,
                            providerId: 'nasa-power-daily',
                            queryParams: {
                              latitude: selectedCity.lat,
                              longitude: selectedCity.lon,
                              variable: 'PRECTOTCORR',
                              label: selectedCity.label,
                            },
                          })
                        }
                        content={{
                          whatAmILookingAt: `Recent 30-day daily bias-corrected precipitation for ${selectedCity.label}.`,
                          whatMeasurementMeans:
                            'PRECTOTCORR estimates total rain and melted snow per UTC day in millimeters per day (mm/day).',
                          patternVisible:
                            'Most locations show clusters of dry days punctuated by brief spikes during storm or monsoon events.',
                          whyItMatters:
                            'Tracking daily rainfall highlights flash-flood pulses and dry spells that annual totals conceal.',
                          limitations:
                            'MERRA-2 reanalysis lags ~2–3 days and averages over a ~50 km grid; individual neighborhoods may receive much more or less rain. Missing values (-999) are preserved as null.',
                          dataSource: 'NASA LaRC POWER Project (PRECTOTCORR).',
                        }}
                      />
                    )}
                    <ProvenanceBadge provenance={powerData.provenance} />
                  </>
                )}
              </>
            )}
          </section>
        )}

        {/* TAB 5: HISTORICAL CLIMATE TIMELINE */}
        {activeTab === 'timeline' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-[#f0ead8]">Historical Climate Timeline</h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
                Compare Earth’s global temperature anomaly and direct atmospheric CO₂ observations across selectable historical eras.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {TIMELINE_PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setTimelinePeriodId(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    timelinePeriodId === p.id
                      ? 'bg-[#30e8c0]/15 border-[#30e8c0]/50 text-[#30e8c0]'
                      : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {globalAnomalyLoading && !globalAnomalyData && (
              <div className="h-[260px] rounded-xl bg-white/5 animate-pulse flex items-center justify-center text-sm text-slate-400">
                Loading historical timeline records…
              </div>
            )}
            {globalAnomalyError && <ApiErrorBanner error={globalAnomalyError} onRetry={() => loadGlobalAnomaly(true)} />}

            {globalAnomalyData && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Period Anomaly Trend</div>
                    <div className="font-mono text-amber-300 font-semibold mt-1 text-base">
                      {timelineAnomalySlope !== null
                        ? `${timelineAnomalySlope >= 0 ? '+' : ''}${timelineAnomalySlope.toFixed(3)} °C/decade`
                        : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{timelineAnomalyPoints.length} annual observations</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">CO₂ Start → End (Mauna Loa)</div>
                    <div className="font-mono text-[#30e8c0] font-semibold mt-1 text-base">
                      {timelineCo2Points.length >= 2
                        ? `${timelineCo2Points[0].y.toFixed(1)} → ${timelineCo2Points[timelineCo2Points.length - 1].y.toFixed(1)} ppm`
                        : 'Not available (pre-1959)'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {timelineCo2Points.length >= 2
                        ? `${timelineCo2Points[0].x}–${timelineCo2Points[timelineCo2Points.length - 1].x}`
                        : 'Direct NOAA monitoring began in 1959'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Reference Baseline</div>
                    <div className="font-mono text-slate-200 font-semibold mt-1 text-base">
                      1951–1980 = 0.00 °C
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">NASA GISTEMP v4 standard</div>
                  </div>
                </div>

                <DataChart
                  points={timelineAnomalyPoints}
                  xLabel="Year"
                  yLabel={`Global Anomaly (${activeTimeline.label})`}
                  yUnit="°C"
                  color="#f59e0b"
                  chartType="line"
                />

                {timelineCo2Points.length >= 2 && (
                  <DataChart
                    points={timelineCo2Points}
                    xLabel="Year"
                    yLabel="Mauna Loa CO₂ (Matching Period)"
                    yUnit="ppm"
                    color="#30e8c0"
                    chartType="line"
                  />
                )}

                <ChartExplanationCard
                  onAskFollowUp={
                    globalAnomalyData.legacyDataset
                      ? () =>
                          onExplainWithAi({
                            ...globalAnomalyData.legacyDataset!,
                            providerId: 'nasa-giss-gistemp-v4',
                          })
                      : undefined
                  }
                  content={{
                    whatAmILookingAt: `Historical global surface temperature anomalies and (where available) direct Mauna Loa CO₂ measurements during ${activeTimeline.label}.`,
                    whatMeasurementMeans:
                      'Separating eras shows how the rate of temperature change shifted between early industrial decades, the mid-century baseline, and recent decades.',
                    patternVisible:
                      'Notice the steeper warming slope in 1981–2000 and 2001–Present compared with 1880–1950 and the 1951–1980 baseline era.',
                    whyItMatters:
                      'Understanding the timeline distinguishes natural year-to-year variability from persistent long-term human-influenced warming.',
                    limitations:
                      'Direct NOAA atmospheric CO₂ monitoring starts in 1959 (no fabricated pre-1959 numbers are shown). Earlier centuries require paleoclimate ice-core proxies.',
                    dataSource: 'NASA GISS GISTEMP v4 & NOAA GML Mauna Loa Observatory.',
                  }}
                />
              </>
            )}
          </section>
        )}

        {/* TAB 6: CLIMATE PROJECTIONS (CMIP6 HighResMIP) */}
        {activeTab === 'projections' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">
                  CMIP6 Climate Projections — {selectedCity.label} (1995–2050)
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
                  HighResMIP climate simulations with ERA5-Land linear bias correction, clearly split between historical simulation (1995–2024) and future projections (2025–2050).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Projection city"
                  value={selectedCity.id}
                  onChange={(e) => {
                    const found = CLIMATE_LOCATIONS.find((c) => c.id === e.target.value);
                    if (found) setSelectedCity(found);
                  }}
                  className="w-full sm:w-auto h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                >
                  {CLIMATE_LOCATIONS.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <select
                  aria-label="CMIP6 model"
                  value={projectionModelChoice}
                  onChange={(e) =>
                    setProjectionModelChoice(e.target.value as 'both' | 'EC_Earth3P_HR' | 'MPI_ESM1_2_XR')
                  }
                  className="w-full sm:w-auto h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                >
                  <option value="both">Ensemble: EC_Earth3P_HR + MPI_ESM1_2_XR</option>
                  <option value="EC_Earth3P_HR">EC_Earth3P_HR (~29 km)</option>
                  <option value="MPI_ESM1_2_XR">MPI_ESM1_2_XR (~51 km)</option>
                </select>
                <div className="inline-flex p-1 rounded-lg bg-[#020512] border border-white/10">
                  <button
                    type="button"
                    onClick={() => setProjectionMetric('temp')}
                    className={`px-2.5 py-1 text-xs rounded-md cursor-pointer ${
                      projectionMetric === 'temp' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400'
                    }`}
                  >
                    Temp (°C)
                  </button>
                  <button
                    type="button"
                    onClick={() => setProjectionMetric('precip')}
                    className={`px-2.5 py-1 text-xs rounded-md cursor-pointer ${
                      projectionMetric === 'precip' ? 'bg-[#4ab8ff]/20 text-[#4ab8ff]' : 'text-slate-400'
                    }`}
                  >
                    Precip (mm)
                  </button>
                </div>
              </div>
            </div>

            {/* Mandatory Scientific Honesty Banner */}
            <div className="rounded-xl border border-amber-400/45 bg-amber-950/35 px-4 py-3 text-xs text-amber-100 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <strong>Model Projections — NOT Actual Future Measurements:</strong> Years 2025–2050 are simulated climate pathways from CMIP6 HighResMIP physics models, not weather forecasts or observed thermometer records. Always evaluate the inter-model spread and uncertainty.
              </div>
            </div>

            {projectionLoading && (
              <div className="h-[280px] rounded-xl bg-white/5 animate-pulse flex items-center justify-center text-sm text-slate-400">
                Loading Open-Meteo CMIP6 HighResMIP simulation (this may take a few seconds)…
              </div>
            )}
            {projectionError && !projectionLoading && (
              <ApiErrorBanner
                error={projectionError}
                onRetry={() => loadProjections(selectedCity, projectionModelChoice, true)}
              />
            )}

            {projectionData && projectionSummary && !projectionLoading && !projectionError && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Historical Sim (1995–2024)</div>
                    <div className="font-mono text-[#4ab8ff] font-semibold mt-1 text-base">
                      {projectionMetric === 'temp'
                        ? projectionSummary.histMeanT !== null ? `${projectionSummary.histMeanT.toFixed(2)} °C` : '—'
                        : projectionSummary.histMeanP !== null ? `${projectionSummary.histMeanP.toFixed(0)} mm/yr` : '—'}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{projectionSummary.histCount} sim years</div>
                  </div>
                  <div className="rounded-xl border border-amber-400/30 bg-amber-950/20 p-3">
                    <div className="text-amber-200">Future Projection (2025–2050)</div>
                    <div className="font-mono text-amber-300 font-semibold mt-1 text-base">
                      {projectionMetric === 'temp'
                        ? projectionSummary.futMeanT !== null ? `${projectionSummary.futMeanT.toFixed(2)} °C` : '—'
                        : projectionSummary.futMeanP !== null ? `${projectionSummary.futMeanP.toFixed(0)} mm/yr` : '—'}
                    </div>
                    <div className="text-[11px] text-amber-200/70 mt-0.5">{projectionSummary.futureCount} projected years</div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Projected Mean Shift</div>
                    <div className="font-mono text-[#30e8c0] font-semibold mt-1 text-base">
                      {projectionMetric === 'temp'
                        ? projectionSummary.tempDelta !== null
                          ? `${projectionSummary.tempDelta >= 0 ? '+' : ''}${projectionSummary.tempDelta.toFixed(2)} °C`
                          : '—'
                        : projectionSummary.precipDelta !== null
                          ? `${projectionSummary.precipDelta >= 0 ? '+' : ''}${projectionSummary.precipDelta.toFixed(0)} mm`
                          : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <div className="text-slate-400">Multi-Model Temp Spread</div>
                    <div className="font-mono text-slate-200 font-semibold mt-1 text-sm">
                      {projectionSummary.futSpreadMin !== null && projectionSummary.futSpreadMax !== null
                        ? `${projectionSummary.futSpreadMin.toFixed(1)}–${projectionSummary.futSpreadMax.toFixed(1)} °C`
                        : 'Single model'}
                    </div>
                  </div>
                </div>

                <DataChart
                  points={projectionChartPoints.all}
                  xLabel="Year (1995–2024 sim | 2025–2050 projection)"
                  yLabel={projectionMetric === 'temp' ? 'Projected Temp (1995–2050)' : 'Projected Precip (1995–2050)'}
                  yUnit={projectionMetric === 'temp' ? '°C' : 'mm'}
                  color="#f59e0b"
                  chartType="line"
                  secondaryPoints={projectionChartPoints.hist}
                  secondaryLabel="Historical Sim (1995–2024)"
                  secondaryUnit={projectionMetric === 'temp' ? '°C' : 'mm'}
                  secondaryColor="#4ab8ff"
                />

                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5 text-[11px] font-mono text-slate-400 space-y-1">
                  <div>Scenario: <span className="text-slate-200">{projectionData.scenarioLabel}</span></div>
                  <div>Models: <span className="text-slate-200">{projectionData.models.join(', ')}</span></div>
                  <div>Bias Correction: <span className="text-slate-200">{projectionData.biasCorrection}</span></div>
                  <div>Uncertainty: <span className="text-slate-300">{projectionData.uncertaintyNote}</span></div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSendToDataStudio({
                        ...projectionData.legacyDataset,
                        providerId: 'open-meteo-cmip6',
                        queryParams: {
                          latitude: selectedCity.lat,
                          longitude: selectedCity.lon,
                          startYear: 1995,
                          endYear: 2050,
                          label: selectedCity.label,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-100 cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-[#30e8c0]" /> Open in Data Studio
                  </button>
                </div>

                <ChartExplanationCard
                  onAskFollowUp={() =>
                    onExplainWithAi({
                      ...projectionData.legacyDataset,
                      providerId: 'open-meteo-cmip6',
                      queryParams: {
                        latitude: selectedCity.lat,
                        longitude: selectedCity.lon,
                        startYear: 1995,
                        endYear: 2050,
                        label: selectedCity.label,
                      },
                    })
                  }
                  content={{
                    whatAmILookingAt: `CMIP6 HighResMIP annual climate simulation for ${selectedCity.label} from 1995 through 2050, comparing the historical simulation period (blue, 1995–2024) with the future projection (amber, 2025–2050).`,
                    whatMeasurementMeans:
                      'Model outputs estimate average climate conditions under a defined greenhouse-gas pathway — NOT exact weather on any individual day.',
                    patternVisible: `The multi-year projection suggests a mean shift of ${projectionSummary.tempDelta !== null ? `${projectionSummary.tempDelta >= 0 ? '+' : ''}${projectionSummary.tempDelta.toFixed(2)} °C` : 'varies by model'} between 1995–2024 and 2025–2050 for this grid cell.`,
                    whyItMatters:
                      'Governments, engineers, and communities use climate projections to prepare infrastructure, water storage, and heat resilience decades ahead.',
                    limitations:
                      'Single-cell precipitation projections carry especially high uncertainty. Models differ in grid resolution (~29–51 km) and physics; always read projections as a plausible range rather than a single fixed prediction.',
                    dataSource:
                      'Open-Meteo Climate Change API — CMIP6 HighResMIP (EC_Earth3P_HR, MPI_ESM1_2_XR), linear bias-corrected against ERA5-Land.',
                  }}
                />
                <ProvenanceBadge provenance={projectionData.provenance} />
              </>
            )}
          </section>
        )}

        {/* TAB 7: EARTH OBSERVATION (GIBS + EONET + USGS) */}
        {activeTab === 'observation' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">
                  Earth Observation &amp; Active Events
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Satellite imagery mosaics (NASA Earthdata GIBS), curated ongoing natural events (NASA EONET v3), and recent global earthquakes (USGS M4.5+).
                </p>
              </div>
              <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#020512] border border-white/10 gap-1">
                {(
                  [
                    { id: 'gibs', label: 'Satellite Layers (GIBS)' },
                    { id: 'events', label: 'Natural Events (EONET)' },
                    { id: 'quakes', label: 'Earthquakes (USGS)' },
                  ] as Array<{ id: ObsMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setObsMode(m.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      obsMode === m.id ? 'bg-[#30e8c0]/20 text-[#30e8c0]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {obsMode === 'gibs' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                    Imagery Date (UTC):
                    <input
                      type="date"
                      min="2000-02-24"
                      max={new Date().toISOString().slice(0, 10)}
                      value={gibsDate}
                      onChange={(e) => {
                        if (e.target.value) setGibsDate(e.target.value);
                      }}
                      className="h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => loadGibs(gibsDate, true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${gibsLoading ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                </div>

                {gibsError && <ApiErrorBanner error={gibsError} onRetry={() => loadGibs(gibsDate, true)} />}
                {gibsLoading && !gibsData && (
                  <p className="text-sm text-slate-400 py-8 text-center">Loading NASA Earthdata GIBS catalog…</p>
                )}

                {gibsData && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {gibsData.layers.map((layer) => (
                      <article
                        key={layer.layerId}
                        className="rounded-xl border border-white/10 bg-slate-950/75 overflow-hidden flex flex-col"
                      >
                        <img
                          src={layer.wmsGlobeUrl ?? layer.previewTileUrl}
                          alt={`${layer.title} (${layer.date})`}
                          loading="lazy"
                          className="w-full aspect-[2/1] object-cover bg-slate-900"
                        />
                        <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                          <div className="space-y-1">
                            <h3 className="text-sm font-semibold text-white">{layer.title}</h3>
                            <p className="text-xs text-slate-400 leading-relaxed">{layer.description}</p>
                            {layer.legendHint && (
                              <p className="text-[11px] text-slate-300 bg-white/5 rounded-md p-2">
                                <span className="text-[#e8b84b] font-medium">Legend: </span>
                                {layer.legendHint}
                              </p>
                            )}
                          </div>
                          <div className="pt-2 text-[10px] font-mono text-slate-400 space-y-0.5 border-t border-white/8">
                            <div>Product: {layer.satelliteProduct ?? 'NASA GIBS'}</div>
                            <div>Resolution: {layer.resolution} · {layer.projection}</div>
                            <div>Cadence: {layer.temporalResolution ?? 'Daily'}</div>
                            <a
                              href={layer.officialDocsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#30e8c0] hover:underline pt-0.5"
                            >
                              GIBS Docs <ArrowUpRight className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}

            {obsMode === 'events' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-400">
                    Open curated wildfires, severe storms, volcanoes, and sea ice events from NASA EONET v3.
                  </p>
                  <button
                    type="button"
                    disabled={eventsLoading}
                    onClick={() => loadEvents(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                </div>
                {eventsLoading && (
                  <p className="py-10 text-center text-sm text-slate-400">Loading active natural events…</p>
                )}
                {eventsError && !eventsLoading && (
                  <ApiErrorBanner error={eventsError} onRetry={() => loadEvents(true)} />
                )}
                {eventsData && !eventsLoading && !eventsError && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {eventsData.events.map((ev) => (
                        <article
                          key={ev.id}
                          className="rounded-xl border border-white/10 bg-[#020512]/70 p-4 flex flex-col justify-between gap-2"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-xs text-[#30e8c0] mb-1">
                              <span>{ev.category}</span>
                              <span className="font-mono text-slate-400">{ev.date}</span>
                            </div>
                            <h3 className="text-sm font-semibold text-[#f0ead8]">{ev.title}</h3>
                          </div>
                          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                            <span>
                              {ev.coordinates
                                ? `${ev.coordinates[1].toFixed(2)}°, ${ev.coordinates[0].toFixed(2)}°`
                                : 'Coordinates pending'}
                            </span>
                            {ev.sourceUrl && /^https?:\/\//i.test(ev.sourceUrl) && (
                              <a
                                href={ev.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#4ab8ff] hover:underline"
                              >
                                Source <ArrowUpRight className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                    <ProvenanceBadge provenance={eventsData.provenance} />
                  </>
                )}
              </div>
            )}

            {obsMode === 'quakes' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-400">
                    M4.5+ global earthquakes from the past 30 days reported by the USGS Earthquake Hazards Program.
                  </p>
                  <button
                    type="button"
                    disabled={quakesLoading}
                    onClick={() => loadQuakes(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Refresh
                  </button>
                </div>
                {quakesLoading && (
                  <p className="py-10 text-center text-sm text-slate-400">Loading seismic records from USGS…</p>
                )}
                {quakesError && !quakesLoading && (
                  <ApiErrorBanner error={quakesError} onRetry={() => loadQuakes(true)} />
                )}
                {quakesData && !quakesLoading && !quakesError && (
                  <>
                    {/* Mobile Seismic Cards */}
                    <div className="md:hidden space-y-2.5">
                      {quakesData.quakes.map((q) => (
                        <article
                          key={q.id}
                          className="rounded-xl border border-white/10 bg-[#020512]/75 p-3.5 space-y-1.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-sm font-medium text-[#f0ead8]">
                              {q.url && /^https?:\/\//i.test(q.url) ? (
                                <a
                                  href={q.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:text-[#4ab8ff] inline-flex items-center gap-1"
                                >
                                  <span>{q.place}</span>
                                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                                </a>
                              ) : (
                                q.place
                              )}
                            </div>
                            <span className="font-mono tabular-nums text-xs font-semibold text-[#e8b84b] shrink-0">
                              M {q.magnitude.toFixed(1)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-slate-400">
                            <span>Depth: {q.depthKm.toFixed(1)} km</span>
                            <span>
                              {q.coordinates
                                ? `${q.coordinates[1].toFixed(1)}°, ${q.coordinates[0].toFixed(1)}°`
                                : '—'}
                            </span>
                            <span>{q.time}</span>
                          </div>
                        </article>
                      ))}
                    </div>

                    {/* Desktop / Tablet Seismic Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse">
                        <thead>
                          <tr className="border-b border-white/12 text-xs text-slate-400">
                            <th className="py-2.5 pr-4 font-medium">Location</th>
                            <th className="py-2.5 px-4 font-medium">Magnitude</th>
                            <th className="py-2.5 px-4 font-medium">Depth (km)</th>
                            <th className="py-2.5 px-4 font-medium">Coords</th>
                            <th className="py-2.5 pl-4 font-medium">Time (UTC)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {quakesData.quakes.map((q) => (
                            <tr key={q.id} className="hover:bg-white/4 transition-colors">
                              <td className="py-2.5 pr-4 text-[#f0ead8]">
                                {q.url && /^https?:\/\//i.test(q.url) ? (
                                  <a
                                    href={q.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-[#4ab8ff] transition-colors"
                                  >
                                    {q.place}
                                  </a>
                                ) : (
                                  q.place
                                )}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-[#e8b84b]">
                                M {q.magnitude.toFixed(1)}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-slate-300">
                                {q.depthKm.toFixed(1)}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap">
                                {q.coordinates
                                  ? `${q.coordinates[1].toFixed(1)}°, ${q.coordinates[0].toFixed(1)}°`
                                  : '—'}
                              </td>
                              <td className="py-2.5 pl-4 font-mono tabular-nums text-xs text-slate-400 whitespace-nowrap">
                                {q.time}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <ProvenanceBadge provenance={quakesData.provenance} />
                  </>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
};

export default EarthLab;
