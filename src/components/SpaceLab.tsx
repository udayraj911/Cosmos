import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import {
  RefreshCw,
  ArrowUpRight,
  BarChart3,
  Sparkles,
  Sun,
  Orbit,
  Compass,
  Clock,
  Image as ImageIcon,
  Search,
  AlertTriangle,
  WifiOff,
  Rocket,
} from 'lucide-react';
import spaceLabHero from '../assets/images/space_lab_hero_1797668097599.jpg';
import type {
  ApodItem,
  AppView,
  DonkiEventItem,
  ExoplanetItem,
  ExoplanetQueryMode,
  NeoObjectItem,
  ScientificDataset,
  SpaceTimelineItem,
} from '../types/science';
import { DataChart } from './DataChart';
import { ProvenanceBadge } from './ProvenanceBadge';
import { ApiErrorBanner } from './ApiErrorBanner';
import { ChartExplanationCard } from './ChartExplanationCard';
import { formatSciValue } from '../utils/datasetStats';
import { apiGetJson, toScopedApiError, type ScopedApiError } from '../lib/apiClient';

interface SpaceLabProps {
  onSendToDataStudio: (dataset: ScientificDataset) => void;
  onExplainWithAi: (dataset: ScientificDataset) => void;
  onOpenView?: (view: AppView) => void;
}

type SpaceTab = 'solar' | 'neo' | 'exoplanets' | 'timeline' | 'apod';

function safeExternalUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  return /^https?:\/\//i.test(raw) ? raw : null;
}

export const SpaceLab: React.FC<SpaceLabProps> = ({
  onSendToDataStudio,
  onExplainWithAi,
  onOpenView,
}) => {
  const [activeTab, setActiveTab] = useState<SpaceTab>('solar');
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );

  // Solar Activity (NOAA SWPC + NASA DONKI)
  const [weatherData, setWeatherData] = useState<{
    kpDataset: ScientificDataset;
    solarWindSpeedKmS: number | null;
    solarWindTime: string | null;
    provenance: ScientificDataset['provenance'];
  } | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<ScopedApiError | null>(null);

  const [donkiType, setDonkiType] = useState<'FLR' | 'CME' | 'GST'>('FLR');
  const [donkiDays, setDonkiDays] = useState<14 | 30>(30);
  const [donkiData, setDonkiData] = useState<{
    events: DonkiEventItem[];
    normalized: { provenance: ScientificDataset['provenance'] };
  } | null>(null);
  const [donkiLoading, setDonkiLoading] = useState(false);
  const [donkiError, setDonkiError] = useState<ScopedApiError | null>(null);

  // Near-Earth Objects
  const [neoData, setNeoData] = useState<{
    objects: NeoObjectItem[];
    provenance: ScientificDataset['provenance'];
  } | null>(null);
  const [neoLoading, setNeoLoading] = useState(false);
  const [neoError, setNeoError] = useState<ScopedApiError | null>(null);
  const [neoSearch, setNeoSearch] = useState('');
  const [neoSort, setNeoSort] = useState<'distance' | 'diameter' | 'velocity'>('distance');
  const [neoPhaOnly, setNeoPhaOnly] = useState(false);

  // Exoplanets
  const [exoMode, setExoMode] = useState<ExoplanetQueryMode>('recent');
  const [exoData, setExoData] = useState<{
    planets: ExoplanetItem[];
    mode: ExoplanetQueryMode;
    provenance: ScientificDataset['provenance'];
  } | null>(null);
  const [exoLoading, setExoLoading] = useState(false);
  const [exoError, setExoError] = useState<ScopedApiError | null>(null);
  const [exoSearch, setExoSearch] = useState('');
  const [exoMethodFilter, setExoMethodFilter] = useState<string>('ALL');
  const [selectedPlanet, setSelectedPlanet] = useState<ExoplanetItem | null>(null);

  // Space Timeline
  const [timelineData, setTimelineData] = useState<{
    items: SpaceTimelineItem[];
    window: { startDate: string; endDate: string };
    warnings: string[];
    fetchedAt: string;
  } | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState<ScopedApiError | null>(null);
  const [timelineCategory, setTimelineCategory] = useState<'ALL' | SpaceTimelineItem['category']>('ALL');

  // APOD
  const [apodData, setApodData] = useState<{
    apod: ApodItem;
    provenance: ScientificDataset['provenance'];
  } | null>(null);
  const [apodLoading, setApodLoading] = useState(false);
  const [apodError, setApodError] = useState<ScopedApiError | null>(null);

  const attemptedTabsRef = useRef<Set<string>>(new Set());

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

  const loadWeather = useCallback(async (bypassCache = false) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const body = await apiGetJson<{
        kpDataset: ScientificDataset;
        solarWindSpeedKmS: number | null;
        solarWindTime: string | null;
        provenance: ScientificDataset['provenance'];
      }>('/api/data/space/weather', { staleTimeMs: 5 * 60_000, bypassCache });
      setWeatherData(body);
    } catch (err: unknown) {
      setWeatherError(toScopedApiError(err, 'Unable to reach NOAA SWPC.'));
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const loadDonki = useCallback(
    async (type: 'FLR' | 'CME' | 'GST', days: 14 | 30, bypassCache = false) => {
      setDonkiLoading(true);
      setDonkiError(null);
      try {
        const endDate = new Date().toISOString().slice(0, 10);
        const startDate = new Date(Date.now() - days * 24 * 60 * 60_000).toISOString().slice(0, 10);
        const body = await apiGetJson<{
          events: DonkiEventItem[];
          normalized: { provenance: ScientificDataset['provenance'] };
        }>(`/api/data/space/donki?type=${type}&startDate=${startDate}&endDate=${endDate}`, {
          staleTimeMs: 10 * 60_000,
          bypassCache,
        });
        setDonkiData(body);
      } catch (err: unknown) {
        setDonkiError(toScopedApiError(err, 'Unable to reach NASA DONKI space weather archive.'));
      } finally {
        setDonkiLoading(false);
      }
    },
    [],
  );

  const loadNeo = useCallback(async (bypassCache = false) => {
    setNeoLoading(true);
    setNeoError(null);
    try {
      const body = await apiGetJson<{
        objects: NeoObjectItem[];
        provenance: ScientificDataset['provenance'];
      }>('/api/data/space/neo', { staleTimeMs: 10 * 60_000, bypassCache });
      setNeoData(body);
    } catch (err: unknown) {
      setNeoError(toScopedApiError(err, 'Unable to reach NASA JPL NeoWs feed.'));
    } finally {
      setNeoLoading(false);
    }
  }, []);

  const loadExoplanets = useCallback(
    async (mode: ExoplanetQueryMode, bypassCache = false) => {
      setExoLoading(true);
      setExoError(null);
      try {
        const body = await apiGetJson<{
          planets: ExoplanetItem[];
          mode: ExoplanetQueryMode;
          provenance: ScientificDataset['provenance'];
        }>(`/api/data/space/exoplanets?mode=${mode}`, { staleTimeMs: 15 * 60_000, bypassCache });
        setExoData(body);
        setSelectedPlanet(body.planets[0] ?? null);
      } catch (err: unknown) {
        setExoError(toScopedApiError(err, 'Unable to reach NASA Exoplanet Archive.'));
      } finally {
        setExoLoading(false);
      }
    },
    [],
  );

  const loadTimeline = useCallback(async (bypassCache = false) => {
    setTimelineLoading(true);
    setTimelineError(null);
    try {
      const body = await apiGetJson<{
        items: SpaceTimelineItem[];
        window: { startDate: string; endDate: string };
        warnings: string[];
        fetchedAt: string;
      }>('/api/data/space/timeline', { staleTimeMs: 10 * 60_000, bypassCache });
      setTimelineData(body);
    } catch (err: unknown) {
      setTimelineError(toScopedApiError(err, 'Unable to load Space Data Timeline.'));
    } finally {
      setTimelineLoading(false);
    }
  }, []);

  const loadApod = useCallback(async (bypassCache = false) => {
    setApodLoading(true);
    setApodError(null);
    try {
      const body = await apiGetJson<{
        apod: ApodItem;
        provenance: ScientificDataset['provenance'];
      }>('/api/data/space/apod', { staleTimeMs: 15 * 60_000, bypassCache });
      setApodData(body);
    } catch (err: unknown) {
      setApodError(toScopedApiError(err, 'Unable to reach NASA APOD.'));
    } finally {
      setApodLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'solar') {
      if (!attemptedTabsRef.current.has('weather')) {
        attemptedTabsRef.current.add('weather');
        loadWeather();
      }
      loadDonki(donkiType, donkiDays);
    } else if (activeTab === 'neo' && !attemptedTabsRef.current.has('neo')) {
      attemptedTabsRef.current.add('neo');
      loadNeo();
    } else if (activeTab === 'exoplanets') {
      loadExoplanets(exoMode);
    } else if (activeTab === 'timeline' && !attemptedTabsRef.current.has('timeline')) {
      attemptedTabsRef.current.add('timeline');
      loadTimeline();
    } else if (activeTab === 'apod' && !attemptedTabsRef.current.has('apod')) {
      attemptedTabsRef.current.add('apod');
      loadApod();
    }
  }, [activeTab, donkiType, donkiDays, exoMode, loadWeather, loadDonki, loadNeo, loadExoplanets, loadTimeline, loadApod]);

  const latestKp = weatherData?.kpDataset.points.at(-1)?.y ?? null;
  const kpCondition =
    latestKp === null
      ? 'Unavailable'
      : latestKp >= 5
        ? 'Geomagnetic Storm'
        : latestKp >= 4
          ? 'Active Field'
          : 'Quiet / Nominal';

  // Filtered NEOs
  const filteredNeos = useMemo(() => {
    const q = neoSearch.trim().toLowerCase();
    const list = (neoData?.objects ?? []).filter((obj) => {
      if (neoPhaOnly && !obj.potentiallyHazardous) return false;
      if (!q) return true;
      return obj.name.toLowerCase().includes(q) || obj.closeApproachDate.includes(q);
    });
    return [...list].sort((a, b) => {
      if (neoSort === 'diameter') return b.diameterMaxKm - a.diameterMaxKm;
      if (neoSort === 'velocity') return b.velocityKmS - a.velocityKmS;
      return a.missDistanceKm - b.missDistanceKm;
    });
  }, [neoData, neoSearch, neoSort, neoPhaOnly]);

  // Filtered Exoplanets
  const exoMethods = useMemo(() => {
    const set = new Set<string>();
    for (const p of exoData?.planets ?? []) {
      if (p.discoveryMethod) set.add(p.discoveryMethod);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [exoData]);

  const filteredPlanets = useMemo(() => {
    const q = exoSearch.trim().toLowerCase();
    return (exoData?.planets ?? []).filter((p) => {
      if (exoMethodFilter !== 'ALL' && p.discoveryMethod !== exoMethodFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.hostStar.toLowerCase().includes(q);
    });
  }, [exoData, exoSearch, exoMethodFilter]);

  const exoChartDataset: ScientificDataset | null = useMemo(() => {
    if (!exoData || filteredPlanets.length === 0) return null;
    const points = filteredPlanets
      .filter((p) => typeof p.radiusEarth === 'number' && Number.isFinite(p.radiusEarth))
      .slice(0, 20)
      .map((p) => ({
        x: p.name.length > 14 ? p.name.slice(0, 12) + '…' : p.name,
        y: p.radiusEarth as number,
        label: p.name,
      }));
    if (!points.length) return null;
    return {
      id: `nasa-exoplanets-${exoMode}`,
      title: `Confirmed Exoplanet Radii (${exoMode === 'earth_sized' ? '≤ 2 R⊕' : exoMode === 'temperate_screen' ? 'Temperate Flux Screen' : 'Recent'})`,
      discipline: 'Astronomy',
      description: 'Composite planetary radii (in Earth radii, R⊕) from the NASA Exoplanet Archive pscomppars table.',
      xLabel: 'Planet',
      yLabel: 'Radius',
      yUnit: 'R⊕',
      points,
      provenance: exoData.provenance,
    };
  }, [exoData, filteredPlanets, exoMode]);

  const filteredTimeline = useMemo(() => {
    return (timelineData?.items ?? []).filter(
      (item) => timelineCategory === 'ALL' || item.category === timelineCategory,
    );
  }, [timelineData, timelineCategory]);

  const tabs: Array<{ id: SpaceTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'solar', label: 'Solar Activity', icon: Sun },
    { id: 'neo', label: 'Near-Earth Objects', icon: Orbit },
    { id: 'exoplanets', label: 'Exoplanet Explorer', icon: Compass },
    { id: 'timeline', label: 'Space Data Timeline', icon: Clock },
    { id: 'apod', label: 'Astronomy Photo', icon: ImageIcon },
  ];

  return (
    <main className="relative z-10 w-full min-h-[calc(100dvh-4rem)] pb-24">
      {/* Solar Observatory Hero */}
      <section className="relative w-full h-[190px] sm:h-[260px] lg:h-[300px] overflow-hidden border-b border-white/10">
        <img
          src={spaceLabHero}
          alt="Glowing solar corona and magnetic plasma loops against obsidian space"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#020512] via-[#020512]/50 to-[#020512]/25" />
        <div className="absolute inset-0 max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col justify-end pb-4 sm:pb-7">
          <p className="text-[11px] sm:text-xs text-[#e8b84b] tracking-wider mb-1">
            Observed Astronomy · NASA DONKI · NOAA SWPC · NASA JPL NeoWs · Caltech Exoplanet Archive
          </p>
          <h1 className="font-display font-black text-2xl sm:text-4xl lg:text-5xl text-[#f0ead8] tracking-tight text-balance">
            Space Lab
          </h1>
          <p className="text-xs sm:text-base text-slate-300 mt-1.5 sm:mt-2 max-w-2xl leading-relaxed line-clamp-2 sm:line-clamp-none">
            Inspect verified solar flares, geomagnetic storms, asteroid flybys, and confirmed
            exoplanets — clearly separated from simulated 3D models.
          </p>
        </div>
      </section>

      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-5 sm:space-y-6">
        {isOffline && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-xl border border-amber-400/40 bg-amber-950/50 px-4 py-3 text-xs sm:text-sm text-amber-100"
          >
            <WifiOff className="w-4 h-4 text-amber-300 shrink-0" />
            <span>You are offline. Space Lab cannot refresh NASA or NOAA feeds until connectivity returns.</span>
          </div>
        )}

        {/* Clear Bridge: Real Observations vs. Simulated 3D Universe */}
        {onOpenView && (
          <div className="rounded-xl border border-white/10 bg-[#050b1d]/75 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-300">
              <Rocket className="w-4 h-4 text-[#e8b84b] shrink-0" />
              <span>
                <strong className="text-[#30e8c0]">Space Lab = Observed Data.</strong>{' '}
                Compare real measurements against our interactive 3D models and sandbox simulations:
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenView('explorer')}
                className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] rounded-lg border border-[#4ab8ff]/40 bg-[#4ab8ff]/10 hover:bg-[#4ab8ff]/20 text-[#f0ead8] cursor-pointer"
              >
                3D Universe Explorer <span className="text-[#4ab8ff] font-mono text-[10px]">(MODEL)</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenView('builder')}
                className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] rounded-lg border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 text-[#f0ead8] cursor-pointer"
              >
                Cosmic Builder <span className="text-amber-300 font-mono text-[10px]">(SIMULATION)</span>
              </button>
            </div>
          </div>
        )}

        {/* Tabs */}
        <nav aria-label="Space Lab sections" className="flex overflow-x-auto scrollbar-hide md:flex-wrap items-center gap-2 border-b border-white/10 pb-3">
          {tabs.map((tab) => {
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
                    ? 'bg-[#e8b84b]/15 text-[#f0ead8] border border-[#e8b84b]/45'
                    : 'text-slate-400 hover:text-[#f0ead8] border border-transparent hover:bg-white/5'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#e8b84b]' : ''}`} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* TAB 1: SOLAR ACTIVITY (NOAA SWPC + NASA DONKI) */}
        {activeTab === 'solar' && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-[#f0ead8]">
                    Geomagnetic Activity &amp; Solar Wind (NOAA SWPC)
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400 mt-1">
                    3-hour planetary K-index (0–9 scale) and latest measured L1 solar wind speed.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={weatherLoading}
                  onClick={() => loadWeather(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${weatherLoading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>

              {weatherLoading && (
                <div className="h-[260px] rounded-xl bg-white/5 animate-pulse flex items-center justify-center text-sm text-slate-400">
                  Fetching solar wind and Kp index from NOAA SWPC…
                </div>
              )}
              {weatherError && !weatherLoading && (
                <ApiErrorBanner error={weatherError} onRetry={() => loadWeather(true)} />
              )}

              {weatherData && !weatherLoading && !weatherError && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-3 border-b border-white/10">
                    <div>
                      <p className="text-xs text-slate-400">Latest Kp Index</p>
                      <p className="text-2xl font-mono tabular-nums font-semibold text-[#e8b84b] mt-1">
                        {latestKp !== null ? latestKp.toFixed(1) : '—'}
                        <span className="text-xs text-slate-400 ml-1.5">Kp (0–9)</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Geomagnetic State</p>
                      <p className="text-2xl font-semibold text-[#f0ead8] mt-1">{kpCondition}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Solar Wind Speed</p>
                      <p className="text-2xl font-mono tabular-nums font-semibold text-[#4ab8ff] mt-1">
                        {weatherData.solarWindSpeedKmS !== null
                          ? Math.round(weatherData.solarWindSpeedKmS)
                          : '—'}
                        <span className="text-xs text-slate-400 ml-1.5">km/s</span>
                      </p>
                    </div>
                  </div>

                  <DataChart
                    points={weatherData.kpDataset.points}
                    xLabel="UTC Time Window"
                    yLabel="Planetary K-Index"
                    yUnit="Kp"
                    color="#e8b84b"
                    chartType="bar"
                  />

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        onSendToDataStudio({
                          ...weatherData.kpDataset,
                          providerId: 'noaa-swpc-space-weather',
                          datasetRef: 'space:weather',
                        })
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-medium text-[#f0ead8] cursor-pointer"
                    >
                      <BarChart3 className="w-4 h-4 text-[#4ab8ff]" /> Compare in Data Studio
                    </button>
                  </div>

                  <ChartExplanationCard
                    onAskFollowUp={() =>
                      onExplainWithAi({
                        ...weatherData.kpDataset,
                        providerId: 'noaa-swpc-space-weather',
                        datasetRef: 'space:weather',
                      })
                    }
                    content={{
                      whatAmILookingAt: 'Recent 3-hour global planetary K-index readings measuring disturbances in Earth’s magnetic field.',
                      whatMeasurementMeans: 'Kp runs from 0 (calm) to 9 (extreme storm). Kp ≥ 5 indicates geomagnetic storm conditions.',
                      patternVisible: 'Spikes appear hours to days after fast solar wind streams or coronal mass ejections strike Earth’s magnetosphere.',
                      whyItMatters: 'Strong storms produce vivid auroras at lower latitudes and can disrupt GPS accuracy, satellite electronics, and power grids.',
                      limitations: 'Kp is a global summary index; local magnetic disturbance varies strongly with latitude.',
                      dataSource: 'NOAA Space Weather Prediction Center (SWPC) — direct observation feed.',
                    }}
                  />
                  <ProvenanceBadge provenance={weatherData.provenance} />
                </>
              )}
            </section>

            {/* NASA DONKI Solar Flares / CME / GST */}
            <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-[#f0ead8]">
                    NASA DONKI Solar Events ({donkiType})
                  </h2>
                  <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                    Solar flares (FLR), coronal mass ejections (CME), and geomagnetic storms (GST) analyzed by NASA CCMC / Space Weather Research Center. Empty windows are reported honestly.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(['FLR', 'CME', 'GST'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDonkiType(t)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-mono border cursor-pointer ${
                        donkiType === t
                          ? 'bg-[#e8b84b]/20 border-[#e8b84b]/50 text-[#f0ead8]'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {t === 'FLR' ? 'Flares (FLR)' : t === 'CME' ? 'CMEs' : 'Storms (GST)'}
                    </button>
                  ))}
                  <select
                    aria-label="DONKI time window"
                    value={donkiDays}
                    onChange={(e) => setDonkiDays(Number(e.target.value) as 14 | 30)}
                    className="h-8 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                  >
                    <option value={14}>Past 14 days</option>
                    <option value={30}>Past 30 days</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => loadDonki(donkiType, donkiDays, true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs text-slate-200 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${donkiLoading ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                </div>
              </div>

              {donkiError && <ApiErrorBanner error={donkiError} onRetry={() => loadDonki(donkiType, donkiDays, true)} />}
              {donkiLoading && !donkiData && (
                <p className="text-sm text-slate-400 py-8 text-center">Loading NASA DONKI {donkiType} catalog…</p>
              )}

              {donkiData && !donkiError && (
                <>
                  {donkiData.events.length === 0 ? (
                    <p className="text-sm text-slate-400 py-6 text-center rounded-xl border border-white/10 bg-white/[0.02]">
                      No {donkiType} events reported by NASA DONKI during the past {donkiDays} days.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {donkiData.events.map((ev) => {
                        const url = safeExternalUrl(ev.sourceUrl);
                        return (
                          <article key={ev.id} className="rounded-xl border border-white/10 bg-slate-950/70 p-4 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-semibold text-white">{ev.title}</h3>
                              <span className="text-[10px] font-mono text-[#e8b84b] shrink-0">{ev.type}</span>
                            </div>
                            <p className="text-xs font-mono text-slate-400">{ev.observedAt}</p>
                            {ev.speedKmS !== null && ev.speedKmS !== undefined && (
                              <p className="text-xs font-mono text-[#4ab8ff]">Estimated speed: {Math.round(ev.speedKmS)} km/s</p>
                            )}
                            {ev.maxKpIndex !== null && ev.maxKpIndex !== undefined && (
                              <p className="text-xs font-mono text-amber-300">Peak Kp index: {ev.maxKpIndex}</p>
                            )}
                            {ev.note && (
                              <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">{ev.note}</p>
                            )}
                            {url && (
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-[#4ab8ff] hover:underline pt-1"
                              >
                                NASA DONKI Record <ArrowUpRight className="w-3 h-3" />
                              </a>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <ProvenanceBadge provenance={donkiData.normalized.provenance} />
                    <button
                      type="button"
                      onClick={() => {
                        const endDate = new Date().toISOString().slice(0, 10);
                        const startDate = new Date(Date.now() - donkiDays * 24 * 60 * 60_000).toISOString().slice(0, 10);
                        const points = donkiData.events.slice(0, 40).map((ev, idx) => ({
                          x: ev.observedAt.slice(0, 10) || String(idx + 1),
                          y: ev.maxKpIndex ?? ev.speedKmS ?? idx + 1,
                          label: ev.title,
                        }));
                        onExplainWithAi({
                          id: `nasa-donki-${donkiType.toLowerCase()}`,
                          providerId: 'nasa-donki-space-weather',
                          queryParams: { eventType: donkiType, startDate, endDate },
                          title: `NASA DONKI ${donkiType} Space Weather Events (${donkiDays}d)`,
                          discipline: 'Space Weather',
                          description: `Recent ${donkiData.events.length} verified NASA DONKI ${donkiType} events from ${startDate} to ${endDate}.`,
                          xLabel: 'Event Date',
                          yLabel: donkiType === 'CME' ? 'CME Speed' : donkiType === 'GST' ? 'Peak Kp' : 'Flare Record',
                          yUnit: donkiType === 'CME' ? 'km/s' : donkiType === 'GST' ? 'Kp' : 'events',
                          points,
                          provenance: donkiData.normalized.provenance,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e8b84b]/15 hover:bg-[#e8b84b]/25 border border-[#e8b84b]/40 text-xs text-[#f0ead8] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#e8b84b]" /> Explain with AI Science
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: NEAR-EARTH OBJECTS */}
        {activeTab === 'neo' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">
                  Near-Earth Objects (Next 48 Hours)
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  NASA JPL NeoWs close-approach catalog with lunar distances (1 LD ≈ 384,400 km), diameters, and relative speeds.
                </p>
              </div>
              <button
                type="button"
                disabled={neoLoading}
                onClick={() => loadNeo(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${neoLoading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {/* Scientific uncertainty callout */}
            <div className="rounded-xl border border-[#4ab8ff]/35 bg-[#4ab8ff]/8 px-4 py-3 text-xs text-slate-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#4ab8ff] shrink-0 mt-0.5" />
              <span>
                <strong>Scientific Classification Notice:</strong> “PHA” (Potentially Hazardous Asteroid) is a standard orbital geometry label for objects larger than ~140 m (H ≤ 22) whose orbit passes within 0.05 AU (~7.5 million km) of Earth’s orbit. It does <strong>NOT</strong> mean an asteroid will hit Earth. Diameter estimates assume typical surface albedo and carry significant uncertainty.
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
              <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={neoSearch}
                  onChange={(e) => setNeoSearch(e.target.value)}
                  placeholder="Filter by object name or date…"
                  aria-label="Filter near-Earth objects"
                  className="w-full h-11 sm:h-9 pl-8 pr-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                />
              </div>
              <select
                aria-label="Sort near-Earth objects"
                value={neoSort}
                onChange={(e) => setNeoSort(e.target.value as 'distance' | 'diameter' | 'velocity')}
                className="w-full sm:w-auto h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
              >
                <option value="distance">Sort: Closest miss distance</option>
                <option value="diameter">Sort: Largest estimated diameter</option>
                <option value="velocity">Sort: Fastest relative velocity</option>
              </select>
              <label className="inline-flex items-center gap-2 min-h-[40px] sm:min-h-0 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={neoPhaOnly}
                  onChange={(e) => setNeoPhaOnly(e.target.checked)}
                  className="accent-amber-400 w-4 h-4"
                />
                PHA orbit class only
              </label>
            </div>

            {neoLoading && (
              <div className="py-12 text-center text-sm text-slate-400">
                Querying NASA JPL Near-Earth Object catalog…
              </div>
            )}
            {neoError && !neoLoading && (
              <ApiErrorBanner error={neoError} onRetry={() => loadNeo(true)} />
            )}

            {neoData && !neoLoading && !neoError && (
              <>
                {filteredNeos.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400 rounded-xl border border-white/10 bg-white/[0.02]">
                    No near-Earth objects match the current filter.
                  </p>
                ) : (
                  <>
                    {/* Mobile NEO Cards */}
                    <div className="md:hidden space-y-2.5">
                      {filteredNeos.map((obj) => {
                        const url = safeExternalUrl(obj.nasaUrl);
                        return (
                          <article
                            key={obj.id}
                            className="rounded-xl border border-white/10 bg-[#020512]/75 p-3.5 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-sm font-medium text-[#f0ead8]">
                                {url ? (
                                  <a
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="hover:text-[#4ab8ff] inline-flex items-center gap-1"
                                  >
                                    {obj.name} <ArrowUpRight className="w-3.5 h-3.5" />
                                  </a>
                                ) : (
                                  obj.name
                                )}
                              </div>
                              <span
                                className={`text-[11px] font-medium shrink-0 ${
                                  obj.potentiallyHazardous ? 'text-amber-300' : 'text-slate-400'
                                }`}
                              >
                                {obj.potentiallyHazardous ? 'PHA class' : 'Standard'}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-mono">
                              <div>
                                <span className="text-slate-500">DATE: </span>
                                <span className="text-slate-300">{obj.closeApproachDate}</span>
                              </div>
                              <div>
                                <span className="text-slate-500">SPEED: </span>
                                <span className="text-slate-300">{obj.velocityKmS.toFixed(2)} km/s</span>
                              </div>
                              <div>
                                <span className="text-slate-500">DIAM: </span>
                                <span className="text-slate-300">
                                  {obj.diameterMinKm.toFixed(3)}–{obj.diameterMaxKm.toFixed(3)} km
                                </span>
                              </div>
                              <div>
                                <span className="text-slate-500">MISS: </span>
                                <span className="text-[#4ab8ff]">
                                  {obj.missDistanceLunar !== null && obj.missDistanceLunar !== undefined
                                    ? `${obj.missDistanceLunar.toFixed(1)} LD`
                                    : `${formatSciValue(obj.missDistanceKm, 0)} km`}
                                </span>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {/* Desktop / Tablet NEO Table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-xs sm:text-sm text-left border-collapse">
                        <thead>
                          <tr className="border-b border-white/12 text-xs text-slate-400">
                            <th className="py-2.5 pr-4 font-medium">Object</th>
                            <th className="py-2.5 px-3 font-medium">Date</th>
                            <th className="py-2.5 px-3 font-medium">Est. Diameter (km)</th>
                            <th className="py-2.5 px-3 font-medium">Speed (km/s)</th>
                            <th className="py-2.5 px-3 font-medium">Miss Distance</th>
                            <th className="py-2.5 px-3 font-medium">H mag</th>
                            <th className="py-2.5 pl-3 font-medium">Orbit Class</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/8">
                          {filteredNeos.map((obj) => {
                            const url = safeExternalUrl(obj.nasaUrl);
                            return (
                              <tr key={obj.id} className="hover:bg-white/4 transition-colors">
                                <td className="py-2.5 pr-4 text-[#f0ead8] font-medium whitespace-nowrap">
                                  {url ? (
                                    <a href={url} target="_blank" rel="noopener noreferrer" className="hover:text-[#4ab8ff] inline-flex items-center gap-1">
                                      {obj.name} <ArrowUpRight className="w-3 h-3" />
                                    </a>
                                  ) : (
                                    obj.name
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">{obj.closeApproachDate}</td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300 whitespace-nowrap">
                                  {obj.diameterMinKm.toFixed(3)}–{obj.diameterMaxKm.toFixed(3)}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">{obj.velocityKmS.toFixed(2)}</td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-[#4ab8ff] whitespace-nowrap">
                                  {formatSciValue(obj.missDistanceKm, 0)} km
                                  {obj.missDistanceLunar !== null && obj.missDistanceLunar !== undefined && (
                                    <span className="text-[11px] text-slate-400 block">
                                      {obj.missDistanceLunar.toFixed(1)} LD · {obj.missDistanceAu?.toFixed(4) ?? '—'} AU
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-300">
                                  {obj.absoluteMagnitudeH !== null && obj.absoluteMagnitudeH !== undefined ? obj.absoluteMagnitudeH.toFixed(1) : '—'}
                                </td>
                                <td className="py-2.5 pl-3 text-xs whitespace-nowrap">
                                  {obj.potentiallyHazardous ? (
                                    <span className="text-amber-300 font-medium">PHA orbit class</span>
                                  ) : (
                                    <span className="text-slate-400">Standard NEO</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <ProvenanceBadge provenance={neoData.provenance} />
                  {filteredNeos.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onExplainWithAi({
                          id: 'nasa-neo-feed',
                          providerId: 'nasa-neo-feed',
                          datasetRef: 'space:neo',
                          title: 'NASA JPL Near-Earth Object Close Approaches (48h)',
                          discipline: 'Astronomy',
                          description: 'Miss distances, estimated diameters, and relative velocities from NASA JPL NeoWs.',
                          xLabel: 'Object',
                          yLabel: 'Miss Distance',
                          yUnit: 'km',
                          points: filteredNeos.slice(0, 30).map((o) => ({
                            x: o.name,
                            y: o.missDistanceKm,
                            label: `${o.name} (${o.closeApproachDate})`,
                          })),
                          provenance: neoData.provenance,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e8b84b]/15 hover:bg-[#e8b84b]/25 border border-[#e8b84b]/40 text-xs text-[#f0ead8] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#e8b84b]" /> Explain with AI Science
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* TAB 3: EXOPLANET EXPLORER */}
        {activeTab === 'exoplanets' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">
                  NASA Exoplanet Archive Explorer
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Confirmed worlds queried live from Caltech IPAC’s TAP interface (<code className="font-mono">pscomppars</code>).
                </p>
              </div>
              <div className="inline-flex flex-wrap p-1 rounded-lg bg-[#020512] border border-white/10 gap-1">
                {(
                  [
                    { id: 'recent', label: 'Recent Confirmations' },
                    { id: 'earth_sized', label: 'Earth-Sized (≤ 2 R⊕)' },
                    { id: 'temperate_screen', label: 'Temperate Flux Screen' },
                  ] as Array<{ id: ExoplanetQueryMode; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setExoMode(m.id)}
                    className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                      exoMode === m.id ? 'bg-[#30e8c0]/20 text-[#30e8c0]' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-amber-400/35 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-100 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>
                <strong>Scientific Honesty Notice:</strong> A planet’s radius, mass, or equilibrium temperature screen does <strong>not</strong> prove it has an atmosphere, liquid water, or life. Missing archive fields stay marked <code className="font-mono">—</code>.
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
              <div className="relative flex-1 min-w-0 sm:min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={exoSearch}
                  onChange={(e) => setExoSearch(e.target.value)}
                  placeholder="Search planet or host star…"
                  aria-label="Search exoplanets"
                  className="w-full h-11 sm:h-9 pl-8 pr-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                />
              </div>
              <select
                aria-label="Filter by discovery method"
                value={exoMethodFilter}
                onChange={(e) => setExoMethodFilter(e.target.value)}
                className="w-full sm:w-auto h-11 sm:h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
              >
                {exoMethods.map((m) => (
                  <option key={m} value={m}>{m === 'ALL' ? 'All discovery methods' : m}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={exoLoading}
                onClick={() => loadExoplanets(exoMode, true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${exoLoading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {exoLoading && (
              <div className="py-12 text-center text-sm text-slate-400">
                Loading confirmed exoplanets from Caltech IPAC…
              </div>
            )}
            {exoError && !exoLoading && (
              <ApiErrorBanner error={exoError} onRetry={() => loadExoplanets(exoMode, true)} />
            )}

            {exoData && !exoLoading && !exoError && (
              <>
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-8 max-h-[460px] overflow-y-auto rounded-xl border border-white/10">
                    {filteredPlanets.length === 0 ? (
                      <p className="py-10 text-center text-sm text-slate-400">No exoplanets match your filters.</p>
                    ) : (
                      <>
                        {/* Mobile tap-to-inspect exoplanet cards */}
                        <div className="md:hidden divide-y divide-white/10">
                          {filteredPlanets.map((p) => {
                            const isSel = selectedPlanet?.name === p.name;
                            return (
                              <button
                                key={p.name}
                                type="button"
                                onClick={() => setSelectedPlanet(p)}
                                className={`w-full text-left p-3.5 min-h-[52px] transition-colors cursor-pointer ${
                                  isSel ? 'bg-[#30e8c0]/12' : 'hover:bg-white/4'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-sm font-medium text-[#f0ead8]">{p.name}</span>
                                  <span className="font-mono text-xs text-[#30e8c0] shrink-0">
                                    {p.radiusEarth !== null ? `${p.radiusEarth.toFixed(2)} R⊕` : '—'}
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-400 mt-1">
                                  <span>Host: {p.hostStar}</span>
                                  <span>{p.discoveryMethod}</span>
                                  <span>{p.discoveryYear}</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>

                        {/* Desktop / Tablet Exoplanets Table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-xs sm:text-sm text-left border-collapse">
                            <thead className="sticky top-0 bg-[#071028] z-10">
                              <tr className="border-b border-white/12 text-xs text-slate-400">
                                <th className="py-2.5 px-3 font-medium">Planet</th>
                                <th className="py-2.5 px-3 font-medium">Host Star</th>
                                <th className="py-2.5 px-3 font-medium">Method</th>
                                <th className="py-2.5 px-3 font-medium">Radius (R⊕)</th>
                                <th className="py-2.5 px-3 font-medium">Mass (M⊕)</th>
                                <th className="py-2.5 px-3 font-medium">Period (d)</th>
                                <th className="py-2.5 px-3 font-medium">Year</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/8">
                              {filteredPlanets.map((p) => {
                                const isSel = selectedPlanet?.name === p.name;
                                return (
                                  <tr
                                    key={p.name}
                                    onClick={() => setSelectedPlanet(p)}
                                    className={`cursor-pointer transition-colors ${isSel ? 'bg-[#30e8c0]/12' : 'hover:bg-white/4'}`}
                                  >
                                    <td className="py-2 px-3 text-[#f0ead8] font-medium whitespace-nowrap">{p.name}</td>
                                    <td className="py-2 px-3 text-slate-300 whitespace-nowrap">{p.hostStar}</td>
                                    <td className="py-2 px-3 text-slate-400 text-xs">{p.discoveryMethod}</td>
                                    <td className="py-2 px-3 font-mono tabular-nums text-[#30e8c0]">
                                      {p.radiusEarth !== null ? p.radiusEarth.toFixed(2) : '—'}
                                    </td>
                                    <td className="py-2 px-3 font-mono tabular-nums text-slate-300">
                                      {p.massEarth !== null && p.massEarth !== undefined ? formatSciValue(p.massEarth) : '—'}
                                    </td>
                                    <td className="py-2 px-3 font-mono tabular-nums text-slate-300">
                                      {p.orbitalPeriodDays !== null ? formatSciValue(p.orbitalPeriodDays) : '—'}
                                    </td>
                                    <td className="py-2 px-3 font-mono tabular-nums text-slate-400">{p.discoveryYear}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Detail Inspector */}
                  <aside className="xl:col-span-4 rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-3 text-xs">
                    <h3 className="text-sm font-semibold text-[#f0ead8]">
                      {selectedPlanet ? selectedPlanet.name : 'Select a Planet'}
                    </h3>
                    {selectedPlanet ? (
                      <dl className="grid grid-cols-2 gap-2.5 font-mono">
                        <div>
                          <dt className="text-slate-500 text-[10px]">HOST STAR</dt>
                          <dd className="text-slate-200">{selectedPlanet.hostStar}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">SPECTRAL TYPE</dt>
                          <dd className="text-slate-200">{selectedPlanet.spectralType ?? '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">RADIUS</dt>
                          <dd className="text-[#30e8c0]">{selectedPlanet.radiusEarth !== null ? `${selectedPlanet.radiusEarth} R⊕` : '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">MASS</dt>
                          <dd className="text-slate-200">{selectedPlanet.massEarth !== null && selectedPlanet.massEarth !== undefined ? `${selectedPlanet.massEarth} M⊕` : '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">ORBITAL PERIOD</dt>
                          <dd className="text-slate-200">{selectedPlanet.orbitalPeriodDays !== null ? `${selectedPlanet.orbitalPeriodDays} d` : '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">DISTANCE</dt>
                          <dd className="text-slate-200">
                            {selectedPlanet.distanceParsec !== null
                              ? `${selectedPlanet.distanceParsec} pc (~${(selectedPlanet.distanceParsec * 3.26).toFixed(0)} ly)`
                              : '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">EQUILIBRIUM TEMP</dt>
                          <dd className="text-amber-300">
                            {selectedPlanet.equilibriumTempK !== null && selectedPlanet.equilibriumTempK !== undefined
                              ? `${selectedPlanet.equilibriumTempK} K`
                              : 'Not measured'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">INSOLATION FLUX</dt>
                          <dd className="text-[#4ab8ff]">
                            {selectedPlanet.insolationFluxEarth !== null && selectedPlanet.insolationFluxEarth !== undefined
                              ? `${selectedPlanet.insolationFluxEarth} S⊕`
                              : 'Not measured'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">STAR TEMP</dt>
                          <dd className="text-slate-200">
                            {selectedPlanet.stellarTempK !== null && selectedPlanet.stellarTempK !== undefined
                              ? `${selectedPlanet.stellarTempK} K`
                              : '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500 text-[10px]">DISCOVERED</dt>
                          <dd className="text-slate-200">{selectedPlanet.discoveryYear}</dd>
                        </div>
                      </dl>
                    ) : (
                      <p className="text-slate-400">Click any row in the archive table to inspect its measured parameters.</p>
                    )}
                    <p className="text-[11px] text-slate-400 border-t border-white/8 pt-2 leading-relaxed">
                      Equilibrium temperature ignores greenhouse warming and albedo uncertainty. No exoplanet listed here is confirmed to host life.
                    </p>
                  </aside>
                </div>

                {exoChartDataset && (
                  <div className="space-y-3 pt-2">
                    <DataChart
                      points={exoChartDataset.points}
                      xLabel="Exoplanet"
                      yLabel="Estimated Radius"
                      yUnit="R⊕"
                      color="#30e8c0"
                      chartType="bar"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onSendToDataStudio({
                            ...exoChartDataset,
                            providerId: 'nasa-exoplanet-archive',
                            datasetRef: 'space:exoplanets',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-slate-100 cursor-pointer"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-[#30e8c0]" /> Open in Data Studio
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onExplainWithAi({
                            ...exoChartDataset,
                            providerId: 'nasa-exoplanet-archive',
                            datasetRef: 'space:exoplanets',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e8b84b]/15 hover:bg-[#e8b84b]/25 border border-[#e8b84b]/40 text-xs text-[#f0ead8] cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#e8b84b]" /> Explain with AI Science
                      </button>
                    </div>
                  </div>
                )}

                <ProvenanceBadge provenance={exoData.provenance} />
              </>
            )}
          </section>
        )}

        {/* TAB 4: SPACE DATA TIMELINE */}
        {activeTab === 'timeline' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#f0ead8]">Space Data Timeline</h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Chronological log combining real NASA DONKI solar events, upcoming JPL NEO close approaches, confirmed exoplanets, and NASA APOD.
                </p>
              </div>
              <button
                type="button"
                disabled={timelineLoading}
                onClick={() => loadTimeline(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${timelineLoading ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['ALL', 'FLR', 'CME', 'GST', 'NEO', 'EXOPLANET', 'APOD'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTimelineCategory(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-mono border cursor-pointer ${
                    timelineCategory === cat
                      ? 'bg-[#e8b84b]/20 border-[#e8b84b]/50 text-[#f0ead8]'
                      : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {timelineLoading && (
              <p className="py-12 text-center text-sm text-slate-400">Aggregating recorded space events from NASA APIs…</p>
            )}
            {timelineError && !timelineLoading && (
              <ApiErrorBanner error={timelineError} onRetry={() => loadTimeline(true)} />
            )}

            {timelineData && !timelineLoading && !timelineError && (
              <>
                {timelineData.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-400/30 bg-amber-950/30 px-3 py-2 text-xs text-amber-200 space-y-0.5">
                    {timelineData.warnings.map((w) => <div key={w}>{w}</div>)}
                  </div>
                )}

                {filteredTimeline.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-400 rounded-xl border border-white/10 bg-white/[0.02]">
                    No recorded events match this category filter.
                  </p>
                ) : (
                  <ol className="space-y-3 border-l border-white/15 pl-5 ml-2">
                    {filteredTimeline.map((item) => {
                      const url = safeExternalUrl(item.sourceUrl);
                      return (
                        <li key={item.id} className="relative rounded-xl border border-white/10 bg-[#020512]/70 p-4 space-y-1">
                          <span className="absolute -left-[25px] top-5 w-2.5 h-2.5 rounded-full bg-[#e8b84b] border-2 border-[#020512]" />
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono text-[#e8b84b]">{item.category} · {item.date}</span>
                            <span className="text-slate-400">{item.sourceName}</span>
                          </div>
                          <h3 className="text-sm font-semibold text-[#f0ead8]">{item.title}</h3>
                          <p className="text-xs text-slate-300 leading-relaxed">{item.summary}</p>
                          {url && (
                            <a
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[#4ab8ff] hover:underline pt-1"
                            >
                              Official source record <ArrowUpRight className="w-3 h-3" />
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}

                <p className="text-[11px] font-mono text-slate-500">
                  Retrieved: {timelineData.fetchedAt} · Window: {timelineData.window.startDate} to {timelineData.window.endDate}
                </p>
              </>
            )}
          </section>
        )}

        {/* TAB 5: NASA APOD */}
        {activeTab === 'apod' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl p-4 sm:p-6 lg:p-7 space-y-5">
            {apodLoading && (
              <div className="py-12 text-center text-sm text-slate-400">
                Loading Astronomy Picture of the Day from NASA…
              </div>
            )}
            {apodError && !apodLoading && (
              <ApiErrorBanner error={apodError} onRetry={() => loadApod(true)} />
            )}
            {apodData && !apodLoading && !apodError && (() => {
              const displayImageUrl =
                apodData.apod.hdurl && /^https:\/\//i.test(apodData.apod.hdurl)
                  ? apodData.apod.hdurl
                  : /^https:\/\//i.test(apodData.apod.url)
                    ? apodData.apod.url
                    : '';
              const articleUrl = safeExternalUrl(apodData.apod.permalink);
              const isVideo = apodData.apod.mediaType !== 'image';

              return (
                <>
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {displayImageUrl && (
                      <div className="lg:col-span-7 overflow-hidden rounded-xl border border-white/10 bg-[#020512]">
                        <img
                          src={displayImageUrl}
                          alt={apodData.apod.alt || apodData.apod.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-auto max-h-[480px] object-cover"
                        />
                        {isVideo && articleUrl && (
                          <div className="px-4 py-2.5 border-t border-white/10 bg-[#050b1d] flex items-center justify-between text-xs text-slate-300">
                            <span>This entry is a video feature (poster shown).</span>
                            <a href={articleUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#e8b84b] hover:text-[#f0ead8]">
                              Watch on NASA Science <ArrowUpRight className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                    <div className={displayImageUrl ? 'lg:col-span-5 space-y-3' : 'lg:col-span-12 space-y-3'}>
                      <p className="text-xs font-mono tabular-nums text-[#e8b84b]">
                        Published {apodData.apod.date}
                        <span className="text-slate-400"> · {apodData.apod.mediaType}</span>
                        {apodData.apod.copyright ? ` · Credit: ${apodData.apod.copyright}` : ''}
                      </p>
                      <h2 className="text-2xl font-semibold text-[#f0ead8] text-balance">{apodData.apod.title}</h2>
                      <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">{apodData.apod.explanation}</p>
                      {articleUrl && (
                        <div className="pt-2">
                          <a href={articleUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4ab8ff] hover:text-[#30e8c0]">
                            Read full NASA Science entry <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <ProvenanceBadge provenance={apodData.provenance} />
                    <button
                      type="button"
                      onClick={() =>
                        onExplainWithAi({
                          id: 'nasa-apod',
                          providerId: 'nasa-apod',
                          datasetRef: 'space:apod',
                          title: `NASA APOD — ${apodData.apod.title}`,
                          discipline: 'Astronomy',
                          description: apodData.apod.explanation.slice(0, 500),
                          xLabel: 'Date',
                          yLabel: 'Entry',
                          yUnit: 'imagery',
                          points: [{ x: apodData.apod.date, y: 1, label: apodData.apod.title }],
                          provenance: apodData.provenance,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#e8b84b]/15 hover:bg-[#e8b84b]/25 border border-[#e8b84b]/40 text-xs text-[#f0ead8] cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#e8b84b]" /> Explain APOD Physics
                    </button>
                  </div>
                </>
              );
            })()}
          </section>
        )}
      </div>
    </main>
  );
};

export default SpaceLab;
