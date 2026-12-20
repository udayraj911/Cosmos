import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Info,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  DataSourceRegistryEntry,
  ReadingLevel,
  ScientificDataset,
} from '../types/science';
import type { AiInterpretationResult } from '../types/science';
import { apiPostJson, toScopedApiError, type ScopedApiError } from '../lib/apiClient';
import { useFirebase, type StudioWorkspaceRecord } from '../contexts/FirebaseContext';
import { formatSciValue, parseUploadedDataset } from '../utils/datasetStats';
import {
  aggregateSeries,
  alignComparisonSeries,
  checkDatasetCompatibility,
  computeDescriptiveStats,
  convertSeriesUnit,
  exportStudioCsv,
  exportStudioJson,
  exportStudioMarkdown,
  filterPointsByDate,
  getSupportedAggregations,
  getUnitOptions,
  recommendChartTypes,
  type AggregationInterval,
  type ChartTypeId,
} from '../utils/dataStudioAnalytics';
import {
  buildDatasetForVariable,
  extractGeoPoints,
  loadProviderCatalog,
  loadStudioDataset,
  STUDIO_LOCATIONS,
  type StudioDatasetBundle,
  type StudioLocationOption,
} from '../utils/studioDatasetLoader';
import { DataStudioChart } from './DataStudioChart';
import { ApiErrorBanner } from './ApiErrorBanner';

interface DataStudioProps {
  initialDataset?: ScientificDataset | null;
  onExplainWithAi: (dataset: ScientificDataset) => void;
}

function bundleFromLegacyDataset(ds: ScientificDataset): StudioDatasetBundle {
  const obs = ds.points.map((pt) => ({
    datasetId: ds.id,
    source: ds.provenance.sourceName,
    variable: ds.yLabel || 'value',
    value: pt.y,
    unit: ds.yUnit,
    observedAt: pt.x,
    latitude: null,
    longitude: null,
    retrievedAt: ds.provenance.fetchedAt,
    dataType: 'observation' as const,
    qualityFlag: null,
  }));
  return {
    id: ds.id,
    providerId: ds.id,
    metadata: {
      id: ds.id,
      title: ds.title,
      provider: ds.provenance.sourceName,
      domain:
        ds.discipline === 'Climate Science'
          ? 'climate'
          : ds.discipline === 'Earth Science'
            ? 'earth'
            : ds.discipline === 'Space Weather'
              ? 'space'
              : 'astronomy',
      officialSourceUrl: ds.provenance.sourceUrl,
      officialDocsUrl: ds.provenance.sourceUrl,
      variableDescription: ds.description,
      variables: [ds.yLabel || 'value'],
      unit: ds.yUnit,
      geographicCoverage: 'Dataset-defined coverage',
      temporalCoverage:
        ds.points.length > 0
          ? `${ds.points[0].x} to ${ds.points[ds.points.length - 1].x}`
          : 'N/A',
      spatialResolution: 'Source-defined',
      updateFrequency: ds.provenance.cadence || 'Source-defined',
      cacheTtlMs: 0,
      authRequired: false,
      license: 'Verify original dataset terms',
      attribution: ds.provenance.sourceName,
      limitations:
        ds.provenance.caveats || 'Verify source documentation for coverage and uncertainty.',
      dataType: 'observation',
      status: 'active',
    },
    observations: obs,
    quality: {
      totalRawRecords: ds.points.length,
      validObservations: ds.points.length,
      missingValues: 0,
      invalidValues: 0,
      duplicateTimestamps: 0,
      timezone: 'Source timezone',
      spatialResolution: 'Source-defined',
      fillValueRules: [],
      datasetUpdatedAt: ds.provenance.fetchedAt,
      isPartial: false,
      warnings: [],
    },
    provenance: ds.provenance,
    dataset: ds,
    availableVariables: [
      {
        key: ds.yLabel || 'value',
        label: ds.yLabel || 'Value',
        unit: ds.yUnit,
        xLabel: ds.xLabel || 'Observation',
      },
    ],
    defaultVariable: ds.yLabel || 'value',
    geoPoints: [],
  };
}

function triggerFileDownload(content: string | Blob, filename: string, mime?: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function extractYearSpan(coverage: string): { min: number; max: number } | null {
  const years = coverage.match(/\b(18\d{2}|19\d{2}|20\d{2})\b/g)?.map(Number) ?? [];
  if (years.length === 0) return null;
  const max = /present|rolling|real-time|latest|ongoing/i.test(coverage)
    ? new Date().getUTCFullYear()
    : Math.max(...years);
  return { min: Math.min(...years), max };
}

export const DataStudio: React.FC<DataStudioProps> = ({
  initialDataset,
  onExplainWithAi,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const chartSvgRef = useRef<SVGSVGElement | null>(null);

  const {
    currentUser,
    saveWorkspace,
    loadWorkspaces,
    deleteWorkspace,
  } = useFirebase();

  // Provider catalog & loaded dataset bundles
  const [providers, setProviders] = useState<DataSourceRegistryEntry[]>([]);
  const [catalogError, setCatalogError] = useState<ScopedApiError | null>(null);
  const [bundles, setBundles] = useState<StudioDatasetBundle[]>(() =>
    initialDataset ? [bundleFromLegacyDataset(initialDataset)] : [],
  );

  // Explorer filters
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [coverageFilter, setCoverageFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [variableFilter, setVariableFilter] = useState<string>('');
  const [explorerFromYear, setExplorerFromYear] = useState<string>('');
  const [explorerToYear, setExplorerToYear] = useState<string>('');
  const [selectedLocation, setSelectedLocation] = useState<StudioLocationOption>(STUDIO_LOCATIONS[0]);
  const [donkiType, setDonkiType] = useState<'FLR' | 'CME' | 'GST'>('FLR');

  // Active workspace selection & controls
  const [primaryId, setPrimaryId] = useState<string>(initialDataset?.id ?? '');
  const [compareId, setCompareId] = useState<string>('');
  const [selectedVariable, setSelectedVariable] = useState<string>(
    initialDataset?.yLabel || '',
  );
  const [selectedUnit, setSelectedUnit] = useState<string>(initialDataset?.yUnit || '');
  const [chartType, setChartType] = useState<ChartTypeId>('line');
  const [aggregation, setAggregation] = useState<AggregationInterval>('raw');
  const [startDateFilter, setStartDateFilter] = useState<string>('');
  const [endDateFilter, setEndDateFilter] = useState<string>('');
  const [normalizeComparison, setNormalizeComparison] = useState<boolean>(true);
  const [showTrendline, setShowTrendline] = useState<boolean>(true);
  const [showAnomalies, setShowAnomalies] = useState<boolean>(true);
  const [showHowCalculated, setShowHowCalculated] = useState<boolean>(false);

  // Loading & errors
  const [loadingProviderId, setLoadingProviderId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ScopedApiError | null>(null);
  const [exportStatus, setExportStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  // AI Graph Explanation
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>('high');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<ScopedApiError | null>(null);
  const [aiExplanation, setAiExplanation] = useState<AiInterpretationResult | null>(null);

  // Saved Workspaces & Notes
  const [workspaceTitle, setWorkspaceTitle] = useState('');
  const [workspaceNotes, setWorkspaceNotes] = useState('');
  const [savedWorkspaces, setSavedWorkspaces] = useState<StudioWorkspaceRecord[]>([]);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceStatus, setWorkspaceStatus] = useState<string | null>(null);
  const [mobileExplorerOpen, setMobileExplorerOpen] = useState(false);

  const initialLoadedRef = useRef(false);

  const fetchAndRegisterDataset = useCallback(
    async (
      entry: DataSourceRegistryEntry,
      opts?: {
        asPrimary?: boolean;
        asCompare?: boolean;
        bypassCache?: boolean;
        location?: StudioLocationOption;
      },
    ): Promise<StudioDatasetBundle | null> => {
      setLoadingProviderId(entry.id);
      setActionError(null);
      try {
        const bundle = await loadStudioDataset(entry, {
          location: opts?.location ?? selectedLocation,
          donkiType,
          bypassCache: opts?.bypassCache,
        });
        setBundles((prev) => {
          const idx = prev.findIndex((b) => b.id === bundle.id);
          return idx >= 0
            ? prev.map((b, i) => (i === idx ? bundle : b))
            : [bundle, ...prev];
        });
        if (opts?.asPrimary) {
          setPrimaryId(bundle.id);
          setSelectedVariable(bundle.defaultVariable);
          const defVar = bundle.availableVariables.find((v) => v.key === bundle.defaultVariable);
          setSelectedUnit(defVar?.unit ?? bundle.dataset.yUnit);
          setStartDateFilter('');
          setEndDateFilter('');
          setAggregation('raw');
          setAiExplanation(null);
          setCompareId((cur) => (cur === bundle.id ? '' : cur));
          setMobileExplorerOpen(false);
        } else if (opts?.asCompare) {
          setCompareId(bundle.id);
          setChartType('comparison');
          setMobileExplorerOpen(false);
        }
        return bundle;
      } catch (err: unknown) {
        setActionError(toScopedApiError(err, `Unable to load ${entry.title}.`));
        return null;
      } finally {
        setLoadingProviderId(null);
      }
    },
    [selectedLocation, donkiType],
  );

  // Load registry catalog & default primary dataset on mount
  useEffect(() => {
    let cancelled = false;
    loadProviderCatalog()
      .then((catalog) => {
        if (cancelled) return;
        const tabularProviders = catalog.providers.filter(
          (p) => p.dataType !== 'imagery' && p.id !== 'nasa-apod',
        );
        setProviders(tabularProviders);

        if (!initialLoadedRef.current && !initialDataset) {
          initialLoadedRef.current = true;
          const co2 =
            tabularProviders.find((p) => p.id === 'noaa-gml-co2-global') ??
            tabularProviders[0];
          if (co2) {
            fetchAndRegisterDataset(co2, { asPrimary: true });
          }
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCatalogError(toScopedApiError(err, 'Unable to load Data Engine provider catalog.'));
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync incoming dataset passed from Earth Lab or Space Lab
  useEffect(() => {
    if (!initialDataset) return;
    const bundle = bundleFromLegacyDataset(initialDataset);
    setBundles((prev) => {
      const idx = prev.findIndex((b) => b.id === bundle.id);
      return idx >= 0 ? prev.map((b, i) => (i === idx ? bundle : b)) : [bundle, ...prev];
    });
    setPrimaryId(bundle.id);
    setSelectedVariable(bundle.defaultVariable);
    setSelectedUnit(bundle.dataset.yUnit);
    setStartDateFilter('');
    setEndDateFilter('');
    setAggregation('raw');
    setAiExplanation(null);
    initialLoadedRef.current = true;
  }, [initialDataset]);

  // Load saved workspaces when authenticated
  useEffect(() => {
    if (!currentUser) {
      setSavedWorkspaces([]);
      return;
    }
    loadWorkspaces()
      .then((list) => setSavedWorkspaces(list))
      .catch(() => {
        // Non-fatal: explicit action shows toast if needed
      });
  }, [currentUser, loadWorkspaces]);

  // Filtered provider list in Explorer (supports subject, provider/search, variable, coverage, year range, measurement type)
  const filteredProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const vq = variableFilter.trim().toLowerCase();
    const fromY = explorerFromYear ? Number(explorerFromYear) : null;
    const toY = explorerToYear ? Number(explorerToYear) : null;

    return providers.filter((p) => {
      if (subjectFilter !== 'all' && p.domain !== subjectFilter) return false;
      if (typeFilter !== 'all' && p.dataType !== typeFilter) return false;
      if (coverageFilter === 'global' && !/global/i.test(p.geographicCoverage)) return false;
      if (coverageFilter === 'point' && !/point|station|single/i.test(p.geographicCoverage)) {
        return false;
      }
      if (
        coverageFilter === 'space' &&
        !/heliospheric|near-earth|extrasolar|solar|planetary/i.test(p.geographicCoverage)
      ) {
        return false;
      }
      if (vq) {
        const varText = `${p.variables.join(' ')} ${p.variableDescription}`.toLowerCase();
        if (!varText.includes(vq)) return false;
      }
      if (fromY || toY) {
        const span = extractYearSpan(p.temporalCoverage);
        if (span) {
          if (fromY && span.max < fromY) return false;
          if (toY && span.min > toY) return false;
        }
      }
      if (q) {
        const hay = `${p.title} ${p.provider} ${p.variableDescription} ${p.variables.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    providers,
    subjectFilter,
    typeFilter,
    coverageFilter,
    variableFilter,
    explorerFromYear,
    explorerToYear,
    searchQuery,
  ]);

  const primaryBundle = useMemo(
    () => bundles.find((b) => b.id === primaryId) ?? bundles[0] ?? null,
    [bundles, primaryId],
  );

  const compareBundle = useMemo(
    () => (compareId ? bundles.find((b) => b.id === compareId) ?? null : null),
    [bundles, compareId],
  );

  // Build active single-variable dataset
  const activeVariableDataset = useMemo<ScientificDataset | null>(() => {
    if (!primaryBundle) return null;
    if (primaryBundle.observations.length > 0 && primaryBundle.availableVariables.length > 0) {
      return buildDatasetForVariable(
        primaryBundle,
        selectedVariable || primaryBundle.defaultVariable,
      );
    }
    return primaryBundle.dataset;
  }, [primaryBundle, selectedVariable]);

  // Available unit conversions & aggregations for active series
  const baseUnit = activeVariableDataset?.yUnit ?? '';
  const unitOptions = useMemo(() => getUnitOptions(baseUnit), [baseUnit]);
  const effectiveUnit = useMemo(() => {
    if (!unitOptions.length) return baseUnit;
    const match = unitOptions.find(
      (opt) => opt.unit.toLowerCase() === selectedUnit.trim().toLowerCase(),
    );
    return match ? match.unit : unitOptions[0].unit;
  }, [unitOptions, selectedUnit, baseUnit]);

  const supportedAggregations = useMemo(
    () =>
      activeVariableDataset
        ? getSupportedAggregations(activeVariableDataset.points)
        : (['raw'] as AggregationInterval[]),
    [activeVariableDataset],
  );
  const effectiveAggregation: AggregationInterval = supportedAggregations.includes(aggregation)
    ? aggregation
    : 'raw';

  // Apply explicit date filtering -> aggregation -> unit conversion
  const dateFilterResult = useMemo(() => {
    if (!activeVariableDataset) return { points: [], error: null };
    return filterPointsByDate(activeVariableDataset.points, startDateFilter, endDateFilter);
  }, [activeVariableDataset, startDateFilter, endDateFilter]);

  const processedPoints = useMemo(() => {
    if (dateFilterResult.error || dateFilterResult.points.length === 0) return [];
    const agg = aggregateSeries(dateFilterResult.points, effectiveAggregation);
    return convertSeriesUnit(agg, baseUnit, effectiveUnit);
  }, [dateFilterResult, effectiveAggregation, baseUnit, effectiveUnit]);

  const geoPoints = useMemo(() => {
    if (!primaryBundle) return [];
    return extractGeoPoints(
      primaryBundle.observations,
      selectedVariable || primaryBundle.defaultVariable,
    );
  }, [primaryBundle, selectedVariable]);

  const stats = useMemo(
    () => computeDescriptiveStats(processedPoints, effectiveUnit),
    [processedPoints, effectiveUnit],
  );

  // Comparison dataset alignment & compatibility checks
  const compareProcessedPoints = useMemo(() => {
    if (!compareBundle) return [];
    const filtered = filterPointsByDate(
      compareBundle.dataset.points,
      startDateFilter,
      endDateFilter,
    );
    const basePts =
      !filtered.error && filtered.points.length > 0
        ? filtered.points
        : compareBundle.dataset.points;
    const compAggs = getSupportedAggregations(basePts);
    const useAgg = compAggs.includes(effectiveAggregation) ? effectiveAggregation : 'raw';
    return aggregateSeries(basePts, useAgg);
  }, [compareBundle, startDateFilter, endDateFilter, effectiveAggregation]);

  const comparisonAligned = useMemo(() => {
    if (!compareBundle || processedPoints.length === 0) return [];
    return alignComparisonSeries(processedPoints, compareProcessedPoints).aligned;
  }, [compareBundle, processedPoints, compareProcessedPoints]);

  const compatibility = useMemo(() => {
    if (!activeVariableDataset || !compareBundle) return null;
    return checkDatasetCompatibility({
      primaryTitle: activeVariableDataset.title,
      primaryUnit: effectiveUnit,
      primaryMeta: primaryBundle?.metadata,
      primaryPoints: processedPoints,
      secondaryTitle: compareBundle.dataset.title,
      secondaryUnit: compareBundle.dataset.yUnit,
      secondaryMeta: compareBundle.metadata,
      secondaryPoints: compareProcessedPoints,
    });
  }, [
    activeVariableDataset,
    compareBundle,
    effectiveUnit,
    primaryBundle,
    processedPoints,
    compareProcessedPoints,
  ]);

  // Enforce raw-scale safety guard when units mismatch
  const effectiveNormalizeComparison = compatibility
    ? !compatibility.compatibleForRawScale || normalizeComparison
    : normalizeComparison;

  // Chart recommendations based on real structure
  const chartRecommendations = useMemo(
    () =>
      recommendChartTypes(
        activeVariableDataset
          ? { ...activeVariableDataset, points: processedPoints }
          : null,
        geoPoints.length > 0,
        Boolean(compareBundle),
        primaryBundle?.metadata.dataType,
      ),
    [activeVariableDataset, processedPoints, geoPoints.length, compareBundle, primaryBundle],
  );

  // Ensure active chartType gracefully updates if user clears comparison
  useEffect(() => {
    if (chartType === 'comparison' && !compareBundle) {
      setChartType('line');
    }
  }, [chartType, compareBundle]);

  // Handle local CSV/JSON upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError(null);
    try {
      const text = await file.text();
      const parsed = parseUploadedDataset(file.name, text);
      const bundle = bundleFromLegacyDataset(parsed);
      setBundles((prev) => [bundle, ...prev]);
      setPrimaryId(bundle.id);
      setSelectedVariable(bundle.defaultVariable);
      setSelectedUnit(bundle.dataset.yUnit);
      setStartDateFilter('');
      setEndDateFilter('');
      setAggregation('raw');
      setAiExplanation(null);
    } catch (err: unknown) {
      setActionError({
        status: 0,
        code: 'INVALID_REQUEST',
        message: err instanceof Error ? err.message : 'Unable to parse uploaded CSV/JSON file.',
        retryable: false,
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Export handlers with explicit error handling
  const handleExportCsv = () => {
    if (!activeVariableDataset || processedPoints.length === 0) {
      setExportStatus({ ok: false, msg: 'No filtered data available to export as CSV.' });
      return;
    }
    try {
      const csv = exportStudioCsv({
        dataset: activeVariableDataset,
        unit: effectiveUnit,
        aggregation: effectiveAggregation,
        points: processedPoints,
        stats,
        meta: primaryBundle?.metadata,
      });
      triggerFileDownload(csv, `${primaryBundle?.providerId || 'cosmos'}-data.csv`, 'text/csv;charset=utf-8;');
      setExportStatus({ ok: true, msg: 'Exported CSV with full provenance metadata.' });
    } catch (err) {
      setExportStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'CSV export failed.',
      });
    }
  };

  const handleExportMarkdown = () => {
    if (!activeVariableDataset) return;
    try {
      const md = exportStudioMarkdown({
        dataset: activeVariableDataset,
        unit: effectiveUnit,
        aggregation: effectiveAggregation,
        chartType,
        points: processedPoints,
        stats,
        meta: primaryBundle?.metadata,
        notes: workspaceNotes,
        aiSummary: aiExplanation?.summary,
      });
      triggerFileDownload(
        md,
        `${primaryBundle?.providerId || 'cosmos'}-research-summary.md`,
        'text/markdown;charset=utf-8;',
      );
      setExportStatus({ ok: true, msg: 'Exported Research Summary Markdown.' });
    } catch (err) {
      setExportStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Markdown export failed.',
      });
    }
  };

  const handleExportJson = () => {
    if (!activeVariableDataset) return;
    try {
      const json = exportStudioJson({
        dataset: activeVariableDataset,
        unit: effectiveUnit,
        aggregation: effectiveAggregation,
        chartType,
        points: processedPoints,
        stats,
        meta: primaryBundle?.metadata,
        quality: primaryBundle?.quality,
      });
      triggerFileDownload(
        json,
        `${primaryBundle?.providerId || 'cosmos'}-metadata.json`,
        'application/json;charset=utf-8;',
      );
      setExportStatus({ ok: true, msg: 'Exported Dataset Metadata JSON.' });
    } catch (err) {
      setExportStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'JSON metadata export failed.',
      });
    }
  };

  const handleExportPng = async () => {
    if (!chartSvgRef.current || !activeVariableDataset) {
      setExportStatus({
        ok: false,
        msg: 'No active chart SVG is rendered right now to export as PNG.',
      });
      return;
    }
    try {
      const svgEl = chartSvgRef.current;
      const cloned = svgEl.cloneNode(true) as SVGSVGElement;
      cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const serializer = new XMLSerializer();
      const svgString = serializer.serializeToString(cloned);
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const svgUrl = URL.createObjectURL(svgBlob);

      const img = new window.Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not rasterize chart SVG to PNG.'));
        img.src = svgUrl;
      });
      URL.revokeObjectURL(svgUrl);

      const canvas = document.createElement('canvas');
      const W = 1520;
      const H = 960;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable.');

      // Crisp scientific obsidian header + chart + transparent attribution footer
      ctx.fillStyle = '#040a18';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#4ab8ff';
      ctx.font = '600 20px monospace';
      ctx.fillText(
        `COSMOS DATA STUDIO · ${(primaryBundle?.metadata.dataType ?? 'observation').toUpperCase()}`,
        48,
        48,
      );

      ctx.fillStyle = '#f0ead8';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText(activeVariableDataset.title.slice(0, 72), 48, 88);

      const rangeText =
        processedPoints.length > 0
          ? `${processedPoints[0].x} to ${processedPoints[processedPoints.length - 1].x}`
          : 'No active range';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '20px monospace';
      ctx.fillText(
        `Variable: ${activeVariableDataset.yLabel} (${effectiveUnit || 'native'}) · Range: ${rangeText} · n=${processedPoints.length}`,
        48,
        122,
      );

      ctx.drawImage(img, 48, 148, W - 96, 680);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '18px monospace';
      ctx.fillText(
        `Source: ${activeVariableDataset.provenance.sourceName} · Retrieved: ${activeVariableDataset.provenance.fetchedAt.slice(0, 19).replace('T', ' ')} UTC`,
        48,
        878,
      );
      if (activeVariableDataset.provenance.sourceUrl) {
        ctx.fillStyle = '#4ab8ff';
        ctx.font = '16px monospace';
        ctx.fillText(activeVariableDataset.provenance.sourceUrl.slice(0, 110), 48, 910);
      }

      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      if (!pngBlob) throw new Error('PNG encoding failed in this browser.');
      triggerFileDownload(pngBlob, `${primaryBundle?.providerId || 'cosmos'}-chart.png`);
      setExportStatus({ ok: true, msg: 'Exported PNG chart image with units & source attribution.' });
    } catch (err) {
      setExportStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to export PNG chart image.',
      });
    }
  };

  const buildActiveQueryParams = () => {
    const pid = primaryBundle?.providerId;
    const isLocScoped =
      pid === 'nasa-power-daily' || pid === 'open-meteo-era5' || pid === 'open-meteo-cmip6';
    const matchedLoc = primaryBundle?.locationLabel
      ? STUDIO_LOCATIONS.find((l) => l.label === primaryBundle.locationLabel) ?? selectedLocation
      : selectedLocation;

    return {
      ...(isLocScoped
        ? {
            latitude: matchedLoc.lat,
            longitude: matchedLoc.lon,
            label: matchedLoc.label,
          }
        : {}),
      ...(pid === 'nasa-donki-space-weather' ? { eventType: donkiType } : {}),
      ...(selectedVariable || primaryBundle?.defaultVariable
        ? { variable: selectedVariable || primaryBundle?.defaultVariable }
        : {}),
      ...(effectiveUnit ? { unit: effectiveUnit } : {}),
      aggregation: effectiveAggregation,
      ...(startDateFilter.trim() ? { startDate: startDateFilter.trim() } : {}),
      ...(endDateFilter.trim() ? { endDate: endDateFilter.trim() } : {}),
    };
  };

  // AI Graph Explanation grounded strictly in live chart data & backend scientific adapters
  const handleExplainThisGraph = async () => {
    if (!activeVariableDataset || processedPoints.length === 0 || aiLoading) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const rangeStr = `${processedPoints[0].x} to ${processedPoints[processedPoints.length - 1].x}`;
      const step = Math.max(1, Math.ceil(processedPoints.length / 18));
      const samples = processedPoints
        .filter((_, idx) => idx % step === 0 || idx === processedPoints.length - 1)
        .slice(0, 18)
        .map((p) => `${p.x}=${formatSciValue(p.y)}`)
        .join(', ');

      const compareSummary =
        compareBundle && compatibility
          ? `Overlapping points=${compatibility.overlapCount}${compatibility.pearsonR !== null ? `, Pearson r=${compatibility.pearsonR.toFixed(3)}` : ''}${normalizeComparison ? ' (z-score normalized comparison overlay)' : ' (raw dual-unit overlay)'}.`
          : '';

      const anomalySummaryText = !stats || processedPoints.length < 4
        ? `Statistical Anomalies: Not computed (requires >= 4 points; chart has ${processedPoints.length}).`
        : stats.anomalies.length === 0
          ? `Statistical Anomalies: None detected (0 points exceeded |z| >= 2.0 or Tukey 1.5×IQR fence${stats.iqrBounds ? ` [${formatSciValue(stats.iqrBounds.lowerFence)}, ${formatSciValue(stats.iqrBounds.upperFence)}]` : ''}).`
          : `Statistical Anomalies Detected: ${stats.anomalies.length} of ${stats.count} observations flagged. Top outliers: ${[...stats.anomalies]
              .sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore))
              .slice(0, 8)
              .map((a) => `${a.x}: ${formatSciValue(a.value)} ${effectiveUnit || 'native'} (${a.reason})`)
              .join('; ')}.`;

      const statsLine = stats
        ? `Axes: X="${activeVariableDataset.xLabel}", Y="${activeVariableDataset.yLabel}" (${effectiveUnit || 'native'}), chart=${chartType}, aggregation=${effectiveAggregation}, range=${rangeStr}. ` +
          `Stats(n=${stats.count}): mean=${formatSciValue(stats.mean)}, median=${formatSciValue(stats.median)}, min=${formatSciValue(stats.min)} (${stats.minLabel}), max=${formatSciValue(stats.max)} (${stats.maxLabel}), sample_sd=${formatSciValue(stats.stdDev)}, net_change=${stats.netChange >= 0 ? '+' : ''}${formatSciValue(stats.netChange)}, ` +
          `slope=${stats.slopePerStep >= 0 ? '+' : ''}${stats.slopePerStep.toFixed(4)}/step (R²=${stats.rSquared.toFixed(3)}), anomalies=${stats.anomalies.length}` +
          (compareBundle ? `. Comparing with "${compareBundle.dataset.title}": ${compareSummary}` : '')
        : `Axes: X="${activeVariableDataset.xLabel}", Y="${activeVariableDataset.yLabel}" (${effectiveUnit || 'native'}), range=${rangeStr}${compareSummary ? `. ${compareSummary}` : ''}`;

      const result = await apiPostJson<AiInterpretationResult>('/api/ai/interpret', {
        title: activeVariableDataset.title,
        discipline: activeVariableDataset.discipline,
        units: effectiveUnit || 'native',
        sourceName: activeVariableDataset.provenance.sourceName,
        xLabel: activeVariableDataset.xLabel,
        yLabel: activeVariableDataset.yLabel,
        chartType,
        ...(compareBundle
          ? {
              secondaryTitle: compareBundle.dataset.title,
              secondaryUnits: compareBundle.dataset.yUnit || 'native',
              comparisonSummary: compareSummary.slice(0, 750),
            }
          : {}),
        anomalySummary: anomalySummaryText.slice(0, 1900),
        summaryStats: statsLine.slice(0, 2400),
        samplePoints: samples.slice(0, 3400),
        readingLevel,
        providerId: primaryBundle?.providerId,
        datasetRef: activeVariableDataset.datasetRef,
        queryParams: buildActiveQueryParams(),
      });
      setAiExplanation(result);
    } catch (err: unknown) {
      setAiError(toScopedApiError(err, 'Unable to generate AI graph explanation.'));
    } finally {
      setAiLoading(false);
    }
  };

  // Workspace CRUD handlers
  const handleSaveWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !primaryBundle) return;
    const cleanTitle = workspaceTitle.trim() || `${activeVariableDataset?.title.slice(0, 64) ?? 'Workspace'}`;
    setWorkspaceBusy(true);
    setWorkspaceStatus(null);
    try {
      const workspaceId = `ws-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      await saveWorkspace({
        workspaceId,
        title: cleanTitle.slice(0, 120),
        datasetId: primaryBundle.id,
        compareId: compareBundle?.id ?? '',
        chartType,
        selectedVariable: selectedVariable || primaryBundle.defaultVariable,
        selectedUnit: effectiveUnit,
        aggregation: effectiveAggregation,
        startDate: startDateFilter,
        endDate: endDateFilter,
        normalizeComparison,
        showTrendline,
        showAnomalies,
        notes: workspaceNotes,
        configJson: JSON.stringify({
          providerId: primaryBundle.providerId,
          compareProviderId: compareBundle?.providerId ?? '',
          location: selectedLocation.id,
          donkiType,
        }),
      });
      const updated = await loadWorkspaces();
      setSavedWorkspaces(updated);
      setWorkspaceTitle('');
      setWorkspaceStatus('Workspace saved securely to your account.');
    } catch (err: unknown) {
      setWorkspaceStatus(err instanceof Error ? err.message : 'Unable to save workspace.');
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleLoadWorkspace = async (ws: StudioWorkspaceRecord) => {
    setWorkspaceBusy(true);
    setWorkspaceStatus(null);
    try {
      let cfg: { providerId?: string; compareProviderId?: string; location?: string; donkiType?: 'FLR' | 'CME' | 'GST' } = {};
      try {
        cfg = JSON.parse(ws.configJson || '{}');
      } catch {
        cfg = {};
      }
      const loc = STUDIO_LOCATIONS.find((l) => l.id === cfg.location) ?? selectedLocation;
      if (loc.id !== selectedLocation.id) setSelectedLocation(loc);
      if (cfg.donkiType) setDonkiType(cfg.donkiType);

      let loadedPrimary = bundles.find((b) => b.id === ws.datasetId) ?? null;
      if (!loadedPrimary && cfg.providerId) {
        const entry = providers.find((p) => p.id === cfg.providerId);
        if (entry) {
          loadedPrimary = await fetchAndRegisterDataset(entry, { location: loc });
        }
      }
      if (!loadedPrimary) {
        setWorkspaceStatus('This workspace references a local uploaded file that is not currently loaded in memory.');
        return;
      }

      setPrimaryId(loadedPrimary.id);
      setSelectedVariable(ws.selectedVariable || loadedPrimary.defaultVariable);
      setSelectedUnit(ws.selectedUnit || loadedPrimary.dataset.yUnit);
      setStartDateFilter(ws.startDate || '');
      setEndDateFilter(ws.endDate || '');
      setAggregation((ws.aggregation as AggregationInterval) || 'raw');
      setChartType((ws.chartType as ChartTypeId) || 'line');
      setNormalizeComparison(Boolean(ws.normalizeComparison));
      setShowTrendline(Boolean(ws.showTrendline));
      setShowAnomalies(Boolean(ws.showAnomalies));
      setWorkspaceNotes(ws.notes || '');

      if (ws.compareId) {
        let loadedCompare = bundles.find((b) => b.id === ws.compareId) ?? null;
        if (!loadedCompare && cfg.compareProviderId) {
          const compEntry = providers.find((p) => p.id === cfg.compareProviderId);
          if (compEntry) {
            loadedCompare = await fetchAndRegisterDataset(compEntry, { location: loc });
          }
        }
        setCompareId(loadedCompare?.id ?? '');
      } else {
        setCompareId('');
      }
      setWorkspaceStatus(`Loaded workspace "${ws.title}".`);
      setMobileExplorerOpen(false);
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const handleDeleteWorkspace = async (workspaceId: string) => {
    setWorkspaceBusy(true);
    try {
      await deleteWorkspace(workspaceId);
      setSavedWorkspaces((prev) => prev.filter((w) => w.workspaceId !== workspaceId));
      setWorkspaceStatus('Workspace deleted.');
    } catch (err: unknown) {
      setWorkspaceStatus(err instanceof Error ? err.message : 'Unable to delete workspace.');
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const validSourceUrl =
    activeVariableDataset?.provenance.sourceUrl &&
    /^https?:\/\//i.test(activeVariableDataset.provenance.sourceUrl)
      ? activeVariableDataset.provenance.sourceUrl
      : primaryBundle?.metadata.officialSourceUrl &&
          /^https?:\/\//i.test(primaryBundle.metadata.officialSourceUrl)
        ? primaryBundle.metadata.officialSourceUrl
        : null;

  return (
    <main className="relative z-10 w-full min-h-[calc(100dvh-4rem)] pb-24">
      <div className="max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 pt-5 sm:pt-8 space-y-5 sm:space-y-6">
        {/* Header & Workflow Orientation */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs text-[#4ab8ff] font-mono tabular-nums tracking-wide mb-1.5">
              1. Choose Dataset · 2. Select Variables & Filters · 3. Build Chart · 4. Analyse · 5. Understand & Export
            </p>
            <h1 className="font-display font-black text-2xl sm:text-4xl text-[#f0ead8] tracking-tight">
              Data Studio
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1.5 max-w-3xl leading-relaxed">
              Interactive scientific visualization and statistical workspace connected to verified NASA, NOAA, USGS,
              and ECMWF public datasets—or upload your own CSV/JSON series.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              onChange={handleFileUpload}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-medium text-[#f0ead8] transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#4ab8ff]" />
              Upload CSV / JSON
            </button>
            {primaryBundle && (
              <button
                type="button"
                disabled={Boolean(loadingProviderId)}
                onClick={() => {
                  const entry = providers.find((p) => p.id === primaryBundle.providerId);
                  if (entry) fetchAndRegisterDataset(entry, { asPrimary: true, bypassCache: true });
                }}
                className="inline-flex items-center gap-2 px-4 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-medium text-[#f0ead8] transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-[#30e8c0] ${loadingProviderId ? 'animate-spin' : ''}`} />
                Refresh Live Source
              </button>
            )}
          </div>
        </header>

        {catalogError && <ApiErrorBanner error={catalogError} />}
        {actionError && <ApiErrorBanner error={actionError} />}

        {/* Mobile / Tablet Collapsible Dataset Explorer Trigger */}
        <div className="lg:hidden">
          <button
            type="button"
            aria-expanded={mobileExplorerOpen}
            onClick={() => setMobileExplorerOpen((v) => !v)}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-white/15 bg-[#050b1d]/90 flex items-center justify-between gap-3 text-left cursor-pointer hover:border-[#4ab8ff]/45 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <SlidersHorizontal className="w-4 h-4 text-[#4ab8ff] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#f0ead8]">
                  Browse Datasets &amp; Saved Workspaces
                </p>
                <p className="text-[11px] text-slate-400 truncate">
                  {activeVariableDataset
                    ? `Active: ${activeVariableDataset.title} (${filteredProviders.length} sources)`
                    : `${filteredProviders.length} scientific sources available`}
                </p>
              </div>
            </div>
            {mobileExplorerOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </button>
        </div>

        {/* Main Workspace Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: Explorer + Saved Workspaces */}
          <aside className={`${mobileExplorerOpen ? 'block' : 'hidden'} lg:block lg:col-span-4 space-y-5`}>
            {/* 1. DATASET EXPLORER */}
            <section className="rounded-xl border border-white/10 bg-[#050b1d]/90 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#f0ead8] flex items-center gap-2">
                  <Database className="w-4 h-4 text-[#4ab8ff]" />
                  Dataset Explorer
                </h2>
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {filteredProviders.length} sources
                </span>
              </div>

              {/* Search & Browse Filters */}
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search provider or dataset title…"
                    aria-label="Search scientific datasets"
                    className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#4ab8ff]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Filter by science subject"
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#4ab8ff]"
                  >
                    <option value="all">All Subjects</option>
                    <option value="climate">Climate</option>
                    <option value="earth">Earth Science</option>
                    <option value="space">Space Weather</option>
                    <option value="astronomy">Astronomy</option>
                  </select>

                  <select
                    aria-label="Filter by measurement type"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#4ab8ff]"
                  >
                    <option value="all">All Types</option>
                    <option value="observation">Observations</option>
                    <option value="reanalysis">Reanalysis</option>
                    <option value="model_projection">Model Projections</option>
                    <option value="event_report">Event Reports</option>
                    <option value="catalog">Catalogs</option>
                    <option value="composite">Composite</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Filter by geographic coverage"
                    value={coverageFilter}
                    onChange={(e) => setCoverageFilter(e.target.value)}
                    className="h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#4ab8ff]"
                  >
                    <option value="all">Any Geography</option>
                    <option value="global">Global Coverage</option>
                    <option value="point">Point / Station</option>
                    <option value="space">Heliospheric / Space</option>
                  </select>

                  <input
                    type="text"
                    value={variableFilter}
                    onChange={(e) => setVariableFilter(e.target.value)}
                    placeholder="Filter variable (CO2, T2M…)"
                    aria-label="Filter by scientific variable"
                    className="h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#4ab8ff]"
                  />
                </div>

                {/* Explorer Date / Year Range Filter */}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    value={explorerFromYear}
                    onChange={(e) => setExplorerFromYear(e.target.value)}
                    placeholder="Covers from year"
                    aria-label="Dataset coverage start year"
                    min={1880}
                    max={2050}
                    className="h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs font-mono tabular-nums text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#4ab8ff]"
                  />
                  <input
                    type="number"
                    value={explorerToYear}
                    onChange={(e) => setExplorerToYear(e.target.value)}
                    placeholder="Covers to year"
                    aria-label="Dataset coverage end year"
                    min={1880}
                    max={2050}
                    className="h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs font-mono tabular-nums text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#4ab8ff]"
                  />
                </div>

                {/* Location & DONKI parameters for query-driven sources */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label htmlFor="studio-location" className="block text-[11px] text-slate-400 mb-1">
                      Grid Location (Climate/POWER)
                    </label>
                    <select
                      id="studio-location"
                      value={selectedLocation.id}
                      onChange={(e) => {
                        const next = STUDIO_LOCATIONS.find((l) => l.id === e.target.value);
                        if (next) setSelectedLocation(next);
                      }}
                      className="w-full h-9 px-2 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                    >
                      {STUDIO_LOCATIONS.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="studio-donki" className="block text-[11px] text-slate-400 mb-1">
                      DONKI Space Event
                    </label>
                    <select
                      id="studio-donki"
                      value={donkiType}
                      onChange={(e) => setDonkiType(e.target.value as 'FLR' | 'CME' | 'GST')}
                      className="w-full h-9 px-2 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                    >
                      <option value="FLR">Solar Flares (FLR)</option>
                      <option value="CME">CME Speed (CME)</option>
                      <option value="GST">Geomagnetic Storms (GST)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Dataset Cards List */}
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {filteredProviders.map((entry) => {
                  const busy = loadingProviderId === entry.id;
                  const isActive = primaryBundle?.providerId === entry.id;
                  return (
                    <div
                      key={entry.id}
                      className={`p-3 rounded-lg border transition-colors ${
                        isActive
                          ? 'border-[#4ab8ff]/60 bg-[#4ab8ff]/10'
                          : 'border-white/10 bg-[#020512]/70 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-xs font-semibold text-[#f0ead8] leading-snug">
                            {entry.title}
                          </h3>
                          <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                            {entry.provider} · {entry.dataType.replace('_', ' ')} · {entry.unit}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                            {entry.geographicCoverage} · {entry.temporalCoverage}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 mt-2.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => fetchAndRegisterDataset(entry, { asPrimary: true })}
                          className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] rounded bg-[#4ab8ff]/15 hover:bg-[#4ab8ff]/25 border border-[#4ab8ff]/40 text-[11px] font-medium text-[#f0ead8] cursor-pointer disabled:opacity-50"
                        >
                          {busy ? 'Loading…' : isActive ? 'Reload Primary' : 'Load Primary'}
                        </button>
                        {primaryBundle && primaryBundle.providerId !== entry.id && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => fetchAndRegisterDataset(entry, { asCompare: true })}
                            className="px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[32px] rounded bg-[#e8b84b]/10 hover:bg-[#e8b84b]/20 border border-[#e8b84b]/35 text-[11px] font-medium text-[#e8b84b] cursor-pointer disabled:opacity-50"
                          >
                            Compare
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {filteredProviders.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    No registered providers match those Explorer filters.
                  </p>
                )}
              </div>
            </section>

            {/* 8. SAVED WORKSPACES & RESEARCH NOTES */}
            <section className="rounded-xl border border-white/10 bg-[#050b1d]/90 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#f0ead8] flex items-center gap-2">
                  <BookmarkCheck className="w-4 h-4 text-[#30e8c0]" />
                  Saved Workspaces
                </h2>
                {savedWorkspaces.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {savedWorkspaces.length} saved
                  </span>
                )}
              </div>

              <div>
                <label htmlFor="ws-notes" className="block text-xs text-slate-400 mb-1">
                  Research Notes (included in exports & workspace saves)
                </label>
                <textarea
                  id="ws-notes"
                  rows={3}
                  value={workspaceNotes}
                  onChange={(e) => setWorkspaceNotes(e.target.value)}
                  placeholder="Record observations, anomalies noticed, hypotheses, or unit caveats…"
                  className="w-full p-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#30e8c0]"
                />
              </div>

              {currentUser ? (
                <form onSubmit={handleSaveWorkspace} className="space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={workspaceTitle}
                      onChange={(e) => setWorkspaceTitle(e.target.value)}
                      placeholder="Workspace title…"
                      aria-label="Workspace title"
                      className="flex-1 h-9 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#30e8c0]"
                    />
                    <button
                      type="submit"
                      disabled={workspaceBusy || !primaryBundle}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#30e8c0]/15 hover:bg-[#30e8c0]/25 border border-[#30e8c0]/40 text-xs font-medium text-[#30e8c0] cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save
                    </button>
                  </div>

                  {workspaceStatus && (
                    <p className="text-xs text-[#30e8c0]">{workspaceStatus}</p>
                  )}

                  {savedWorkspaces.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-white/10 max-h-48 overflow-y-auto">
                      {savedWorkspaces.map((ws) => (
                        <div
                          key={ws.workspaceId}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#020512]/70 border border-white/10"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#f0ead8] truncate">{ws.title}</p>
                            <p className="text-[11px] font-mono text-slate-400 truncate">
                              {ws.chartType} · {ws.aggregation} · {ws.datasetId}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={workspaceBusy}
                              onClick={() => handleLoadWorkspace(ws)}
                              aria-label={`Load workspace ${ws.title}`}
                              className="p-1.5 rounded hover:bg-white/10 text-[#4ab8ff] cursor-pointer"
                            >
                              <FolderOpen className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={workspaceBusy}
                              onClick={() => handleDeleteWorkspace(ws.workspaceId)}
                              aria-label={`Delete workspace ${ws.title}`}
                              className="p-1.5 rounded hover:bg-white/10 text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </form>
              ) : (
                <p className="text-xs text-slate-400">
                  Sign in via the Cadet Registry in the navigation bar to save and reload Data Studio workspaces and notes across sessions.
                </p>
              )}
            </section>
          </aside>

          {/* RIGHT COLUMN: Filters, Chart Stage, Stats, Comparison, Transparency, Explain & Export */}
          <div className="lg:col-span-8 space-y-6">
            {!activeVariableDataset ? (
              <div className="rounded-xl border border-white/10 bg-[#050b1d]/90 p-16 text-center text-sm text-slate-400">
                {loadingProviderId
                  ? 'Retrieving live observations from official scientific provider…'
                  : 'Select a scientific dataset from the Explorer or upload a CSV/JSON file to start.'}
              </div>
            ) : (
              <>
                {/* 2 & 3. DATA FILTERS + GRAPH BUILDER */}
                <section className="rounded-xl border border-white/10 bg-[#050b1d]/90 p-5 space-y-5">
                  {/* Active Dataset Title & Inline Transparency Header */}
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 border-b border-white/10 pb-4">
                    <div className="space-y-1">
                      <p className="text-xs text-slate-400 font-mono">
                        {activeVariableDataset.discipline} ·{' '}
                        {(primaryBundle?.metadata.dataType ?? 'observation').replace('_', ' ')} ·{' '}
                        <span className="tabular-nums">{processedPoints.length}</span> visible observations
                      </p>
                      <h2 className="text-xl font-bold text-[#f0ead8]">
                        {activeVariableDataset.title}
                      </h2>
                      <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
                        {activeVariableDataset.description}
                      </p>
                    </div>
                    {validSourceUrl && (
                      <a
                        href={validSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[#4ab8ff] hover:underline shrink-0 whitespace-nowrap"
                      >
                        Official Source <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  {/* Filters Bar: Variable, Unit, Aggregation, Start/End Date, Compare */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="ds-variable" className="block text-[11px] text-slate-400 mb-1">
                        Measurement Variable
                      </label>
                      <select
                        id="ds-variable"
                        value={selectedVariable}
                        onChange={(e) => {
                          const nextVar = e.target.value;
                          setSelectedVariable(nextVar);
                          const def = primaryBundle?.availableVariables.find((v) => v.key === nextVar);
                          if (def) setSelectedUnit(def.unit);
                        }}
                        className="w-full h-11 sm:h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                      >
                        {(primaryBundle?.availableVariables ?? []).map((v) => (
                          <option key={v.key} value={v.key}>
                            {v.label} ({v.unit})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="ds-unit" className="block text-[11px] text-slate-400 mb-1">
                        Measurement Unit
                      </label>
                      <select
                        id="ds-unit"
                        value={effectiveUnit}
                        onChange={(e) => setSelectedUnit(e.target.value)}
                        className="w-full h-11 sm:h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                      >
                        {unitOptions.map((opt) => (
                          <option key={opt.unit} value={opt.unit}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="ds-agg" className="block text-[11px] text-slate-400 mb-1">
                        Aggregation Interval
                      </label>
                      <select
                        id="ds-agg"
                        value={effectiveAggregation}
                        onChange={(e) => setAggregation(e.target.value as AggregationInterval)}
                        className="w-full h-11 sm:h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                      >
                        {supportedAggregations.map((agg) => (
                          <option key={agg} value={agg}>
                            {agg === 'raw'
                              ? 'Raw Observations'
                              : agg === 'monthly'
                                ? 'Monthly Mean'
                                : agg === 'annual'
                                  ? 'Annual Mean'
                                  : '5-Year Mean'}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="ds-start" className="block text-[11px] text-slate-400 mb-1">
                        Start Date / Year Filter
                      </label>
                      <input
                        id="ds-start"
                        type="text"
                        value={startDateFilter}
                        onChange={(e) => setStartDateFilter(e.target.value)}
                        placeholder={
                          activeVariableDataset.points[0]?.x
                            ? `e.g. ${activeVariableDataset.points[0].x.slice(0, 10)}`
                            : 'YYYY or YYYY-MM-DD'
                        }
                        className="w-full h-11 sm:h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs font-mono tabular-nums text-[#f0ead8] placeholder:text-slate-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="ds-end" className="block text-[11px] text-slate-400 mb-1">
                        End Date / Year Filter
                      </label>
                      <input
                        id="ds-end"
                        type="text"
                        value={endDateFilter}
                        onChange={(e) => setEndDateFilter(e.target.value)}
                        placeholder={
                          activeVariableDataset.points.at(-1)?.x
                            ? `e.g. ${activeVariableDataset.points.at(-1)!.x.slice(0, 10)}`
                            : 'YYYY or YYYY-MM-DD'
                        }
                        className="w-full h-11 sm:h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs font-mono tabular-nums text-[#f0ead8] placeholder:text-slate-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="ds-compare" className="block text-[11px] text-slate-400 mb-1">
                        Compare Dataset (Loaded)
                      </label>
                      <select
                        id="ds-compare"
                        value={compareId}
                        onChange={(e) => {
                          setCompareId(e.target.value);
                          if (e.target.value) setChartType('comparison');
                        }}
                        className="w-full h-11 sm:h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                      >
                        <option value="">None (Single Dataset)</option>
                        {bundles
                          .filter((b) => b.id !== primaryBundle?.id)
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.dataset.title} ({b.dataset.yUnit})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* Chart Type Selector + Overlay Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chart Type Selector">
                      {chartRecommendations.map((rec) => {
                        const selected = chartType === rec.type;
                        return (
                          <button
                            key={rec.type}
                            type="button"
                            disabled={!rec.suitable}
                            title={rec.reason}
                            onClick={() => setChartType(rec.type)}
                            className={`px-3 py-2 sm:py-1.5 min-h-[40px] sm:min-h-[34px] rounded-lg text-xs font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              selected
                                ? 'bg-[#4ab8ff]/20 text-[#4ab8ff] border border-[#4ab8ff]/50'
                                : 'bg-[#020512] text-slate-300 border border-white/10 hover:border-white/25'
                            }`}
                          >
                            {rec.label}
                            {rec.recommended && !selected ? ' ★' : ''}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showTrendline}
                          onChange={(e) => setShowTrendline(e.target.checked)}
                          className="accent-[#30e8c0]"
                        />
                        OLS Trendline
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showAnomalies}
                          onChange={(e) => setShowAnomalies(e.target.checked)}
                          className="accent-[#f59e0b]"
                        />
                        Anomaly Markers
                      </label>
                    </div>
                  </div>

                  {/* Invalid filter state banner */}
                  {dateFilterResult.error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200"
                    >
                      <span className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                        {dateFilterResult.error}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setStartDateFilter('');
                          setEndDateFilter('');
                        }}
                        className="px-2.5 py-1 rounded bg-amber-400/20 hover:bg-amber-400/30 text-amber-100 font-medium cursor-pointer"
                      >
                        Reset date filters
                      </button>
                    </div>
                  )}

                  {/* SVG Visualization Stage */}
                  <DataStudioChart
                    chartType={chartType}
                    points={processedPoints}
                    xLabel={activeVariableDataset.xLabel}
                    yLabel={activeVariableDataset.yLabel}
                    yUnit={effectiveUnit}
                    secondaryPoints={compareBundle ? comparisonAligned : undefined}
                    secondaryLabel={compareBundle?.dataset.title}
                    secondaryUnit={compareBundle?.dataset.yUnit}
                    normalizeComparison={effectiveNormalizeComparison}
                    stats={stats}
                    showTrendline={showTrendline}
                    showAnomalies={showAnomalies}
                    geoPoints={geoPoints}
                    svgRef={chartSvgRef}
                  />

                  {/* Always-Visible On-Screen Data Transparency Strip */}
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-white/10 text-xs">
                    <div>
                      <dt className="text-slate-400">Original Source</dt>
                      <dd className="text-[#f0ead8] font-medium mt-0.5">
                        {activeVariableDataset.provenance.sourceName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Units & Scale</dt>
                      <dd className="text-[#f0ead8] font-mono mt-0.5">
                        {effectiveUnit || 'Native scale'} ({effectiveAggregation})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Filtered Date Range</dt>
                      <dd className="text-[#f0ead8] font-mono tabular-nums mt-0.5">
                        {processedPoints.length > 0
                          ? `${processedPoints[0].x} → ${processedPoints[processedPoints.length - 1].x}`
                          : 'No observations'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Retrieval Timestamp</dt>
                      <dd className="text-[#f0ead8] font-mono tabular-nums mt-0.5">
                        {activeVariableDataset.provenance.fetchedAt.slice(0, 19).replace('T', ' ')} UTC
                      </dd>
                    </div>
                  </dl>
                  {(primaryBundle?.metadata.limitations || activeVariableDataset.provenance.caveats) && (
                    <p className="text-xs text-slate-400 leading-relaxed flex items-start gap-2">
                      <Info className="w-3.5 h-3.5 text-[#4ab8ff] shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-200">Data Limitations:</strong>{' '}
                        {primaryBundle?.metadata.limitations || activeVariableDataset.provenance.caveats}
                      </span>
                    </p>
                  )}
                </section>

                {/* 5. DATASET COMPARISON COMPATIBILITY PANEL */}
                {compareBundle && compatibility && (
                  <section className="rounded-xl border border-[#e8b84b]/30 bg-[#050b1d]/90 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-semibold text-[#f0ead8]">
                          Dataset Comparison & Compatibility Verification
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Comparing {activeVariableDataset.yLabel} with {compareBundle.dataset.title}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!compatibility.compatibleForRawScale}
                            checked={effectiveNormalizeComparison}
                            onChange={(e) => setNormalizeComparison(e.target.checked)}
                            className="accent-[#e8b84b]"
                          />
                          Normalize 0–100%
                          {!compatibility.compatibleForRawScale && ' (required)'}
                        </label>
                        {compatibility.pearsonR !== null && (
                          <span className="text-xs font-mono tabular-nums text-[#e8b84b]">
                            Pearson r = {compatibility.pearsonR.toFixed(3)} (n={compatibility.overlapCount})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                      {compatibility.checks.map((chk) => (
                        <div
                          key={chk.dimension}
                          className="p-3 rounded-lg bg-[#020512]/80 border border-white/10 space-y-1"
                        >
                          <p className="text-xs font-semibold flex items-center gap-1.5 text-[#f0ead8]">
                            {chk.status === 'match' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#30e8c0]" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-[#f59e0b]" />
                            )}
                            {chk.dimension}
                          </p>
                          <p className="text-[11px] text-slate-400 leading-relaxed">{chk.detail}</p>
                        </div>
                      ))}
                    </div>

                    {compatibility.warnings.length > 0 && (
                      <ul className="space-y-1 text-xs text-amber-200/90">
                        {compatibility.warnings.map((w, idx) => (
                          <li key={idx}>• {w}</li>
                        ))}
                      </ul>
                    )}
                  </section>
                )}

                {/* 4. STATISTICAL ANALYSIS */}
                {stats && (
                  <section className="rounded-xl border border-white/10 bg-[#050b1d]/90 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#f0ead8]">
                        Statistical Analysis
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowHowCalculated((v) => !v)}
                        className="text-xs text-[#4ab8ff] hover:underline cursor-pointer"
                      >
                        {showHowCalculated ? 'Hide calculation methods' : 'How calculated?'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-4 pt-1">
                      <div>
                        <p className="text-[11px] text-slate-400">Mean</p>
                        <p className="text-base font-mono tabular-nums text-[#f0ead8] mt-0.5">
                          {formatSciValue(stats.mean)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Median</p>
                        <p className="text-base font-mono tabular-nums text-[#f0ead8] mt-0.5">
                          {formatSciValue(stats.median)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Minimum</p>
                        <p className="text-base font-mono tabular-nums text-[#f0ead8] mt-0.5">
                          {formatSciValue(stats.min)}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500 truncate">{stats.minLabel}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Maximum</p>
                        <p className="text-base font-mono tabular-nums text-[#f0ead8] mt-0.5">
                          {formatSciValue(stats.max)}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500 truncate">{stats.maxLabel}</p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Sample SD</p>
                        <p className="text-base font-mono tabular-nums text-[#f0ead8] mt-0.5">
                          {formatSciValue(stats.stdDev)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Net Change</p>
                        <p className="text-base font-mono tabular-nums text-[#30e8c0] mt-0.5">
                          {stats.netChange >= 0 ? '+' : ''}
                          {formatSciValue(stats.netChange)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">% Change</p>
                        <p className="text-base font-mono tabular-nums text-[#30e8c0] mt-0.5">
                          {stats.percentChange !== null
                            ? `${stats.percentChange >= 0 ? '+' : ''}${stats.percentChange.toFixed(1)}%`
                            : 'Omitted'}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-400">Linear Fit R²</p>
                        <p className="text-base font-mono tabular-nums text-[#e8b84b] mt-0.5">
                          {stats.rSquared.toFixed(3)}
                        </p>
                        <p className="text-[10px] font-mono text-slate-500">{stats.direction}</p>
                      </div>
                    </div>

                    {stats.percentChangeOmittedReason && (
                      <p className="text-xs text-slate-400">
                        Note: {stats.percentChangeOmittedReason}
                      </p>
                    )}

                    {stats.anomalies.length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-1.5">
                        <p className="text-xs font-semibold text-[#f59e0b]">
                          Detected Anomalies ({stats.anomalies.length} via |z| ≥ 2.0 / Tukey 1.5×IQR)
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-300">
                          {stats.anomalies.slice(0, 8).map((a) => (
                            <span key={`${a.x}-${a.index}`}>
                              {a.x}: {formatSciValue(a.value)} {effectiveUnit} ({a.method}, z={a.zScore.toFixed(2)})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {showHowCalculated && (
                      <div className="pt-3 border-t border-white/10 space-y-1.5 text-xs text-slate-300">
                        {stats.howCalculated.map((line, i) => (
                          <p key={i}>• {line}</p>
                        ))}
                        <p className="text-amber-200/90 pt-1">{stats.causationDisclaimer}</p>
                      </div>
                    )}
                  </section>
                )}

                {/* 6 & 7. EXPLAIN THIS GRAPH + EXPORT */}
                <section className="rounded-xl border border-white/10 bg-[#050b1d]/90 p-4 sm:p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Reading level for AI graph explanation"
                        value={readingLevel}
                        onChange={(e) => setReadingLevel(e.target.value as ReadingLevel)}
                        className="h-11 sm:h-9 px-2.5 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8]"
                      >
                        <option value="middle">Middle School Level</option>
                        <option value="high">High School Level</option>
                        <option value="undergraduate">Undergraduate Level</option>
                      </select>

                      <button
                        type="button"
                        disabled={aiLoading || processedPoints.length === 0}
                        onClick={handleExplainThisGraph}
                        className="inline-flex items-center gap-2 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-[#4ab8ff]/15 hover:bg-[#4ab8ff]/25 border border-[#4ab8ff]/45 text-xs font-medium text-[#f0ead8] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-4 h-4 text-[#4ab8ff]" />
                        {aiLoading ? 'Analyzing Chart…' : 'Explain This Graph'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onExplainWithAi({
                            ...activeVariableDataset,
                            providerId: primaryBundle?.providerId,
                            yUnit: effectiveUnit || activeVariableDataset.yUnit,
                            queryParams: buildActiveQueryParams(),
                            points: processedPoints,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 sm:py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs text-slate-200 cursor-pointer"
                      >
                        Open in AI Science
                      </button>
                    </div>

                    {/* Export Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs text-[#f0ead8] cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-[#30e8c0]" />
                        CSV Data
                      </button>
                      <button
                        type="button"
                        onClick={handleExportPng}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs text-[#f0ead8] cursor-pointer"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-[#4ab8ff]" />
                        PNG Image
                      </button>
                      <button
                        type="button"
                        onClick={handleExportMarkdown}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs text-[#f0ead8] cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#e8b84b]" />
                        Summary (.md)
                      </button>
                      <button
                        type="button"
                        onClick={handleExportJson}
                        className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs text-[#f0ead8] cursor-pointer"
                      >
                        <FileJson className="w-3.5 h-3.5 text-slate-300" />
                        Metadata (.json)
                      </button>
                    </div>
                  </div>

                  {exportStatus && (
                    <p
                      className={`text-xs flex items-center gap-1.5 ${
                        exportStatus.ok ? 'text-[#30e8c0]' : 'text-rose-300'
                      }`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      {exportStatus.msg}
                    </p>
                  )}

                  {aiError && <ApiErrorBanner error={aiError} />}

                  {aiExplanation && (
                    <div className="pt-4 border-t border-white/10 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#30e8c0]" />
                          <h3 className="text-sm font-semibold text-[#30e8c0]">
                            {aiExplanation.verifiedFromServer
                              ? 'Gemini Graph Explanation (Server-Verified Scientific Dataset)'
                              : 'Gemini Graph Explanation (Visible Chart Data)'}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400">
                          {aiExplanation.serverSourceName && (
                            <span>
                              {aiExplanation.serverSourceName}
                              {aiExplanation.serverObservedRange
                                ? ` · ${aiExplanation.serverObservedRange}`
                                : ''}
                            </span>
                          )}
                          {aiExplanation.serverSourceUrl &&
                            /^https:\/\//i.test(aiExplanation.serverSourceUrl) && (
                              <a
                                href={aiExplanation.serverSourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#4ab8ff] hover:underline"
                              >
                                Source Record <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#020512]/70 border border-white/10 p-3.5 space-y-1 text-xs leading-relaxed">
                        <p className="font-semibold text-[#f0ead8]">Overview</p>
                        <p className="text-slate-200">{aiExplanation.summary}</p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                        <div className="rounded-lg bg-[#020512]/60 border border-white/8 p-3.5 space-y-1.5">
                          <p className="font-semibold text-[#4ab8ff]">Variables &amp; Axes</p>
                          <p className="text-slate-200">{aiExplanation.variablesAndAxes}</p>
                          <p className="text-[11px] font-mono text-slate-400 pt-1 border-t border-white/8">
                            X: {aiExplanation.serverAxes?.xLabel || activeVariableDataset.xLabel} · Y:{' '}
                            {aiExplanation.serverAxes?.yLabel || activeVariableDataset.yLabel}
                            {compareBundle ? ` vs ${compareBundle.dataset.yLabel}` : ''} ·{' '}
                            {chartType} ({effectiveAggregation})
                          </p>
                        </div>

                        <div className="rounded-lg bg-[#020512]/60 border border-white/8 p-3.5 space-y-1.5">
                          <p className="font-semibold text-[#30e8c0]">Units, Scale &amp; Range</p>
                          <p className="text-slate-200">{aiExplanation.unitsAndScale}</p>
                          <p className="text-[11px] font-mono tabular-nums text-slate-400 pt-1 border-t border-white/8">
                            Unit: {aiExplanation.serverUnits || effectiveUnit || 'Native'} ·{' '}
                            {stats
                              ? `Mean ${formatSciValue(stats.mean)}, Median ${formatSciValue(stats.median)}, Range [${formatSciValue(stats.min)}, ${formatSciValue(stats.max)}], R²=${stats.rSquared.toFixed(3)}`
                              : 'Numeric summary unavailable'}
                          </p>
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#020512]/65 border border-[#e8b84b]/25 p-3.5 space-y-2 text-xs leading-relaxed">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-[#e8b84b] flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Statistical Anomalies (|z| ≥ 2.0 &amp; Tukey 1.5×IQR)
                          </p>
                          <span className="text-[11px] font-mono text-slate-400">
                            {typeof aiExplanation.serverAnomalyCount === 'number'
                              ? `${aiExplanation.serverAnomalyCount} verified outlier${aiExplanation.serverAnomalyCount === 1 ? '' : 's'}`
                              : stats
                                ? `${stats.anomalies.length} visible outlier${stats.anomalies.length === 1 ? '' : 's'}`
                                : ''}
                          </span>
                        </div>
                        <p className="text-slate-200">{aiExplanation.statisticalAnomalies}</p>
                        {((aiExplanation.serverDetectedAnomalies &&
                          aiExplanation.serverDetectedAnomalies.length > 0) ||
                          (stats && stats.anomalies.length > 0)) && (
                          <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-white/8">
                            {(aiExplanation.serverDetectedAnomalies &&
                            aiExplanation.serverDetectedAnomalies.length > 0
                              ? aiExplanation.serverDetectedAnomalies
                              : stats!.anomalies
                            )
                              .slice(0, 6)
                              .map((a, idx) => (
                                <span
                                  key={`${a.x}-${idx}`}
                                  className="px-2 py-0.5 rounded bg-[#e8b84b]/10 border border-[#e8b84b]/30 text-[11px] font-mono tabular-nums text-[#f0ead8]"
                                >
                                  {a.x}: {formatSciValue(a.value)} {effectiveUnit || ''} (z=
                                  {a.zScore >= 0 ? '+' : ''}
                                  {a.zScore.toFixed(2)})
                                </span>
                              ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed">
                        <div className="space-y-1">
                          <p className="font-semibold text-slate-200">Key Findings</p>
                          <ul className="space-y-1 text-slate-300">
                            {aiExplanation.keyFindings.map((f, i) => (
                              <li key={i}>• {f}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="space-y-2">
                          <div>
                            <p className="font-semibold text-slate-200">Why It Matters &amp; Analogy</p>
                            <p className="text-slate-300 mt-0.5">{aiExplanation.whyItMatters}</p>
                            <p className="text-slate-400 italic mt-1">{aiExplanation.studentAnalogy}</p>
                          </div>
                          <div>
                            <p className="font-semibold text-slate-200">Limitations &amp; Uncertainty</p>
                            <p className="text-slate-300 mt-0.5">{aiExplanation.limitations}</p>
                          </div>
                        </div>
                      </div>

                      {aiExplanation.suggestedQuestions.length > 0 && (
                        <div className="pt-3 border-t border-white/10 space-y-2">
                          <p className="text-[11px] font-mono text-slate-400">
                            Follow-up Investigations in AI Science
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {aiExplanation.suggestedQuestions.map((q, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() =>
                                  onExplainWithAi({
                                    ...activeVariableDataset,
                                    providerId: primaryBundle?.providerId,
                                    yUnit: effectiveUnit || activeVariableDataset.yUnit,
                                    queryParams: buildActiveQueryParams(),
                                    points: processedPoints,
                                  })
                                }
                                className="text-left px-2.5 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:border-[#4ab8ff]/45 text-[11px] text-slate-200 transition-colors cursor-pointer"
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
export default DataStudio;
