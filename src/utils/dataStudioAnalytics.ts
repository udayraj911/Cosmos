import type {
  DataQualityReport,
  DataSourceRegistryEntry,
  ScientificDataType,
  ScientificDataset,
  SeriesPoint,
} from '../types/science';

export type ChartTypeId =
  | 'line'
  | 'area'
  | 'bar'
  | 'scatter'
  | 'histogram'
  | 'map'
  | 'comparison';

export type AggregationInterval = 'raw' | 'monthly' | 'annual' | '5-year';

export interface StudioGeoPoint {
  label: string;
  lat: number;
  lon: number;
  value: number;
  unit: string;
  date: string;
}

export interface StudioDatasetMeta {
  providerId: string;
  dataType: ScientificDataType;
  geographicCoverage: string;
  temporalCoverage: string;
  spatialResolution: string;
  updateFrequency: string;
  license: string;
  attribution: string;
  limitations: string;
  officialSourceUrl: string;
  officialDocsUrl?: string;
}

export interface ChartRecommendation {
  type: ChartTypeId;
  label: string;
  suitable: boolean;
  recommended: boolean;
  reason: string;
}

export interface AnomalyPoint {
  index: number;
  x: string;
  value: number;
  zScore: number;
  method: 'z-score' | 'iqr' | 'both';
  direction: 'high' | 'low';
  reason: string;
}

export interface DescriptiveStats {
  count: number;
  mean: number;
  median: number;
  min: number;
  minLabel: string;
  max: number;
  maxLabel: string;
  stdDev: number;
  first: number;
  last: number;
  netChange: number;
  percentChange: number | null;
  percentChangeOmittedReason: string | null;
  slopePerStep: number;
  intercept: number;
  rSquared: number;
  direction: 'increasing' | 'decreasing' | 'stable';
  anomalies: AnomalyPoint[];
  iqrBounds: {
    q1: number;
    q3: number;
    iqr: number;
    lowerFence: number;
    upperFence: number;
  } | null;
  howCalculated: string[];
  causationDisclaimer: string;
}

export interface HistogramBin {
  index: number;
  start: number;
  end: number;
  label: string;
  count: number;
  frequencyPct: number;
}

export interface UnitOption {
  unit: string;
  label: string;
}

export interface CompatibilityReport {
  compatibleForRawScale: boolean;
  allowNormalizedOverlay: boolean;
  unitStatus: 'exact' | 'convertible' | 'incompatible';
  severity: 'ok' | 'caution' | 'warning';
  overlapCount: number;
  overlapWindow: string | null;
  pearsonR: number | null;
  checks: Array<{
    dimension: 'Units' | 'Time Overlap' | 'Geography' | 'Resolution' | 'Measurement Type';
    status: 'match' | 'caution' | 'mismatch';
    detail: string;
  }>;
  warnings: string[];
}

export function normalizeUnitFamily(rawUnit: string): string {
  const u = rawUnit.trim().toLowerCase();
  if (!u) return 'dimensionless';
  if (u.includes('anomaly') || u.includes('deltac') || u.includes('deltaf') || u.includes('deltak')) {
    return 'temp_anomaly';
  }
  if (u === 'degc' || u === '°c' || u === 'c' || u === '°f' || u === 'k') {
    return 'temp_abs';
  }
  if (u === 'ppm' || u === 'ppb') return 'concentration';
  if (u === 'km' || u === 'mi' || u === 'au') return 'distance';
  if (u === 'km/s' || u === 'm/s' || u === 'mph') return 'speed';
  if (u === 'mm' || u === 'in') return 'precip_total';
  if (u === 'mm/day' || u === 'in/day') return 'precip_rate';
  if (u === 'kw-hr/m^2/day' || u === 'mj/m^2/day') return 'irradiance';
  if (u === 'days' || u === 'years') return 'orbital_period';
  return u;
}

export function getUnitOptions(baseUnit: string): UnitOption[] {
  const u = baseUnit.trim();
  const lower = u.toLowerCase();

  if (lower.includes('anomaly') || lower === 'deltac') {
    return [
      { unit: '°C anomaly', label: '°C anomaly (Δ°C)' },
      { unit: '°F anomaly', label: '°F anomaly (Δ°F)' },
      { unit: 'K anomaly', label: 'K anomaly (ΔK)' },
    ];
  }
  if (lower === 'degc' || lower === '°c') {
    return [
      { unit: u, label: '°C (Celsius)' },
      { unit: '°F', label: '°F (Fahrenheit)' },
      { unit: 'K', label: 'K (Kelvin)' },
    ];
  }
  if (lower === 'ppm') {
    return [
      { unit: 'ppm', label: 'ppm (parts per million)' },
      { unit: 'ppb', label: 'ppb (parts per billion)' },
    ];
  }
  if (lower === 'km') {
    return [
      { unit: 'km', label: 'km (kilometers)' },
      { unit: 'mi', label: 'mi (miles)' },
      { unit: 'AU', label: 'AU (astronomical units)' },
    ];
  }
  if (lower === 'km/s') {
    return [
      { unit: 'km/s', label: 'km/s' },
      { unit: 'm/s', label: 'm/s' },
      { unit: 'mph', label: 'mph' },
    ];
  }
  if (lower === 'mm') {
    return [
      { unit: 'mm', label: 'mm' },
      { unit: 'in', label: 'in (inches)' },
    ];
  }
  if (lower === 'mm/day') {
    return [
      { unit: 'mm/day', label: 'mm/day' },
      { unit: 'in/day', label: 'in/day' },
    ];
  }
  if (lower === 'kw-hr/m^2/day') {
    return [
      { unit: 'kW-hr/m^2/day', label: 'kW-hr/m²/day' },
      { unit: 'MJ/m^2/day', label: 'MJ/m²/day' },
    ];
  }
  if (lower === 'days') {
    return [
      { unit: 'days', label: 'days' },
      { unit: 'years', label: 'Earth years' },
    ];
  }
  return u ? [{ unit: u, label: u }] : [{ unit: '', label: 'Native unit' }];
}

export function convertUnitValue(value: number, fromUnit: string, toUnit: string): number {
  if (!Number.isFinite(value)) return Number.NaN;
  const from = fromUnit.trim().toLowerCase();
  const to = toUnit.trim().toLowerCase();
  if (!from || !to || from === to) return value;

  // Anomaly temperature scaling (strictly multiplicative difference, never +273.15 or +32)
  if (from.includes('anomaly') || from === 'deltac') {
    let deltaC = value;
    if (from.includes('°f') || from.includes('deltaf')) {
      deltaC = value / 1.8;
    }
    if (to.includes('°f') || to.includes('deltaf')) return deltaC * 1.8;
    if (to.includes('k') || to.includes('°c') || to === 'deltac') return deltaC;
    return value;
  }

  // Absolute temperature
  if (from === 'degc' || from === '°c' || from === '°f' || from === 'k') {
    let c = value;
    if (from === '°f') c = ((value - 32) * 5) / 9;
    else if (from === 'k') c = value - 273.15;

    if (to === 'degc' || to === '°c') return c;
    if (to === '°f') return c * 1.8 + 32;
    if (to === 'k') return c + 273.15;
    return value;
  }

  // Concentration
  if (from === 'ppm' && to === 'ppb') return value * 1000;
  if (from === 'ppb' && to === 'ppm') return value / 1000;

  // Distance
  if (from === 'km' && to === 'mi') return value * 0.621371;
  if (from === 'km' && to === 'au') return value / 149_597_870.7;

  // Speed
  if (from === 'km/s' && to === 'm/s') return value * 1000;
  if (from === 'km/s' && to === 'mph') return value * 2236.93629;

  // Precipitation
  if ((from === 'mm' && to === 'in') || (from === 'mm/day' && to === 'in/day')) {
    return value / 25.4;
  }

  // Solar irradiance
  if (from === 'kw-hr/m^2/day' && to === 'mj/m^2/day') return value * 3.6;

  // Orbital period
  if (from === 'days' && to === 'years') return value / 365.25;

  return value;
}

export function convertSeriesUnit(points: SeriesPoint[], fromUnit: string, toUnit: string): SeriesPoint[] {
  if (!toUnit || fromUnit.trim().toLowerCase() === toUnit.trim().toLowerCase()) {
    return points;
  }
  return points.map((p) => ({
    ...p,
    y: convertUnitValue(p.y, fromUnit, toUnit),
  }));
}

function normalizeComparableDateKey(raw: string): string | null {
  const s = raw.trim();
  if (/^\d{4}$/.test(s)) return `${s}-01-01`;
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return null;
}

export function filterPointsByDate(
  points: SeriesPoint[],
  startDate?: string,
  endDate?: string,
): { points: SeriesPoint[]; error: string | null } {
  const startClean = startDate?.trim() || '';
  const endClean = endDate?.trim() || '';
  if (!startClean && !endClean) {
    return { points, error: null };
  }

  const startKey = startClean ? normalizeComparableDateKey(startClean) : null;
  const endKey = endClean ? normalizeComparableDateKey(endClean) : null;

  if (startClean && !startKey) {
    return { points: [], error: `Invalid start date filter "${startClean}". Use YYYY or YYYY-MM-DD.` };
  }
  if (endClean && !endKey) {
    return { points: [], error: `Invalid end date filter "${endClean}". Use YYYY or YYYY-MM-DD.` };
  }
  if (startKey && endKey && startKey > endKey) {
    return {
      points: [],
      error: `Invalid date range: start date (${startClean}) is after end date (${endClean}).`,
    };
  }

  const effectiveStart = startKey;
  const effectiveEnd =
    endClean && /^\d{4}$/.test(endClean) ? `${endClean}-12-31` : endClean && /^\d{4}-\d{2}$/.test(endClean) ? `${endClean}-31` : endKey;

  const filtered = points.filter((p) => {
    const key = normalizeComparableDateKey(p.x);
    if (!key) return true;
    if (effectiveStart && key < effectiveStart) return false;
    if (effectiveEnd && key > effectiveEnd) return false;
    return true;
  });

  if (filtered.length === 0) {
    return {
      points: [],
      error: `No observations fall within ${startClean || 'start'} to ${endClean || 'end'}. Try widening your date filters.`,
    };
  }

  return { points: filtered, error: null };
}

export function getSupportedAggregations(points: SeriesPoint[]): AggregationInterval[] {
  const keys = points.map((p) => p.x.trim());
  const hasFullDates = keys.some((k) => /^\d{4}-\d{2}-\d{2}/.test(k));
  const hasMonthlyDates = keys.some((k) => /^\d{4}-\d{2}/.test(k));
  const years = new Set(keys.map((k) => (/^\d{4}/.test(k) ? k.slice(0, 4) : null)).filter(Boolean));

  const supported: AggregationInterval[] = ['raw'];
  if (hasFullDates && points.length >= 8) supported.push('monthly');
  if ((hasFullDates || hasMonthlyDates) && years.size >= 2) supported.push('annual');
  if (years.size >= 10) supported.push('5-year');
  return supported;
}

export function aggregateSeries(points: SeriesPoint[], interval: AggregationInterval): SeriesPoint[] {
  if (interval === 'raw' || points.length === 0) return points;

  const buckets = new Map<string, { sum: number; count: number }>();
  for (const pt of points) {
    if (!Number.isFinite(pt.y)) continue;
    const raw = pt.x.trim();
    const yearMatch = raw.match(/^(\d{4})/);
    let bucketKey = raw;
    if (interval === 'monthly' && /^\d{4}-\d{2}/.test(raw)) {
      bucketKey = raw.slice(0, 7);
    } else if (interval === 'annual' && yearMatch) {
      bucketKey = yearMatch[1];
    } else if (interval === '5-year' && yearMatch) {
      const y = Number(yearMatch[1]);
      const startBin = Math.floor(y / 5) * 5;
      bucketKey = `${startBin}–${startBin + 4}`;
    } else {
      continue;
    }

    const existing = buckets.get(bucketKey) ?? { sum: 0, count: 0 };
    existing.sum += pt.y;
    existing.count += 1;
    buckets.set(bucketKey, existing);
  }

  if (buckets.size === 0) return points;

  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([x, agg]) => ({
      x,
      y: Math.round((agg.sum / agg.count) * 10000) / 10000,
      label: `${x} (mean of ${agg.count} obs)`,
    }));
}

export function recommendChartTypes(
  dataset: ScientificDataset | null,
  hasGeoPoints: boolean,
  hasCompare: boolean,
  dataType?: ScientificDataType,
): ChartRecommendation[] {
  const count = dataset?.points.length ?? 0;
  const xHasChronology = Boolean(
    dataset?.points.some((p) => /^\d{4}/.test(p.x.trim())),
  );
  const isEventOrCatalog = dataType === 'event_report' || dataType === 'catalog' || dataType === 'composite';

  return [
    {
      type: 'line',
      label: 'Line Chart',
      suitable: count >= 2,
      recommended: xHasChronology && !isEventOrCatalog,
      reason: xHasChronology
        ? 'Best for continuous chronological measurements and long-term trends.'
        : 'Connects sequential index values across observations.',
    },
    {
      type: 'area',
      label: 'Area Chart',
      suitable: count >= 2 && xHasChronology && !isEventOrCatalog,
      recommended: xHasChronology && count >= 6 && !isEventOrCatalog,
      reason:
        xHasChronology && !isEventOrCatalog
          ? 'Highlights cumulative magnitude changes over ordered time steps.'
          : 'Requires ordered time-series measurements (not suited for unordered catalogs).',
    },
    {
      type: 'bar',
      label: 'Bar Chart',
      suitable: count >= 1 && count <= 140,
      recommended: isEventOrCatalog || count <= 25,
      reason:
        count > 140
          ? 'Too many dense intervals (>140 bars); switch to Line or Histogram, or aggregate to Annual/5-Year.'
          : 'Ideal for comparing discrete periods, individual events, or catalog measurements.',
    },
    {
      type: 'scatter',
      label: 'Scatter Plot',
      suitable: count >= 3,
      recommended: dataType === 'composite' || dataType === 'catalog',
      reason: 'Shows spread, clusters, and outliers across individual observations without implying continuity.',
    },
    {
      type: 'histogram',
      label: 'Histogram',
      suitable: count >= 5,
      recommended: dataType === 'event_report' || dataType === 'catalog',
      reason:
        count < 5
          ? 'Needs at least 5 observations to form distribution bins.'
          : 'Groups numeric measurements into frequency bins to inspect distribution skew and spread.',
    },
    {
      type: 'map',
      label: 'Geographic Map',
      suitable: hasGeoPoints,
      recommended: hasGeoPoints && (dataType === 'event_report'),
      reason: hasGeoPoints
        ? 'Plots latitude & longitude observation coordinates on a global equirectangular projection.'
        : 'Available only for datasets that include latitude/longitude spatial coordinates.',
    },
    {
      type: 'comparison',
      label: 'Comparison Chart',
      suitable: hasCompare,
      recommended: hasCompare,
      reason: hasCompare
        ? 'Overlays two datasets with explicit unit, overlap, and resolution compatibility checks.'
        : 'Select a secondary dataset in Dataset Comparison to enable dual-series comparison.',
    },
  ];
}

export function buildHistogramBins(points: SeriesPoint[], requestedBins?: number): HistogramBin[] {
  const vals = points.map((p) => p.y).filter((v) => Number.isFinite(v));
  if (vals.length === 0) return [];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  if (min === max) {
    return [
      {
        index: 0,
        start: min,
        end: max,
        label: `${min.toFixed(2)}`,
        count: vals.length,
        frequencyPct: 100,
      },
    ];
  }

  const sturges = Math.max(4, Math.min(14, Math.ceil(Math.log2(vals.length) + 1)));
  const binCount = requestedBins ?? sturges;
  const width = (max - min) / binCount;
  const counts = new Array<number>(binCount).fill(0);

  for (const v of vals) {
    const rawIdx = Math.floor((v - min) / width);
    const idx = Math.max(0, Math.min(binCount - 1, rawIdx));
    counts[idx] += 1;
  }

  return counts.map((count, i) => {
    const start = min + i * width;
    const end = i === binCount - 1 ? max : min + (i + 1) * width;
    return {
      index: i,
      start,
      end,
      label: `${start.toFixed(Math.abs(start) < 10 ? 2 : 1)}–${end.toFixed(Math.abs(end) < 10 ? 2 : 1)}`,
      count,
      frequencyPct: Math.round((count / vals.length) * 1000) / 10,
    };
  });
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

export function computeDescriptiveStats(points: SeriesPoint[], unit: string): DescriptiveStats | null {
  const valid = points
    .map((p, index) => ({ ...p, originalIndex: index }))
    .filter((p) => Number.isFinite(p.y));
  if (valid.length === 0) return null;

  const count = valid.length;
  const values = valid.map((p) => p.y);
  const sorted = [...values].sort((a, b) => a - b);

  let minPoint = valid[0];
  let maxPoint = valid[0];
  for (const p of valid) {
    if (p.y < minPoint.y) minPoint = p;
    if (p.y > maxPoint.y) maxPoint = p;
  }

  const mean = values.reduce((acc, v) => acc + v, 0) / count;
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

  const variance =
    count >= 2
      ? values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (count - 1)
      : 0;
  const stdDev = Math.sqrt(variance);

  const first = values[0];
  const last = values[count - 1];
  const netChange = last - first;

  const lowerUnit = unit.trim().toLowerCase();
  const isAnomalySeries = lowerUnit.includes('anomaly') || lowerUnit.includes('deltac');
  let percentChange: number | null = null;
  let percentChangeOmittedReason: string | null = null;

  if (isAnomalySeries) {
    percentChangeOmittedReason =
      'Percentage change is omitted for temperature anomalies because baseline values cross zero.';
  } else if (Math.abs(first) < 1e-9) {
    percentChangeOmittedReason =
      'Percentage change is omitted because the starting baseline value is zero.';
  } else {
    percentChange = ((last - first) / Math.abs(first)) * 100;
  }

  // Ordinary least squares trend vs observation index
  let slopePerStep = 0;
  let intercept = mean;
  let rSquared = 0;
  if (count >= 2) {
    const xMean = (count - 1) / 2;
    let num = 0;
    let den = 0;
    let ssTot = 0;
    for (let i = 0; i < count; i++) {
      const dx = i - xMean;
      const dy = values[i] - mean;
      num += dx * dy;
      den += dx * dx;
      ssTot += dy * dy;
    }
    slopePerStep = den > 0 ? num / den : 0;
    intercept = mean - slopePerStep * xMean;
    let ssRes = 0;
    for (let i = 0; i < count; i++) {
      const pred = intercept + slopePerStep * i;
      ssRes += (values[i] - pred) ** 2;
    }
    rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  }

  const relativeSlopeScale = stdDev > 0 ? Math.abs(slopePerStep * count) / stdDev : 0;
  const direction: DescriptiveStats['direction'] =
    count < 2 || relativeSlopeScale < 0.15
      ? 'stable'
      : slopePerStep > 0
        ? 'increasing'
        : 'decreasing';

  // Documented anomaly detection: Z-score (|z| >= 2.0) and Tukey 1.5*IQR fences
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const iqrBounds = count >= 4 ? { q1, q3, iqr, lowerFence, upperFence } : null;

  const anomalies: AnomalyPoint[] = [];
  if (count >= 4) {
    for (let i = 0; i < valid.length; i++) {
      const p = valid[i];
      const zScore = stdDev > 1e-12 ? (p.y - mean) / stdDev : 0;
      const byZ = stdDev > 1e-12 && Math.abs(zScore) >= 2.0;
      const byIqr = iqr > 1e-12 && (p.y < lowerFence || p.y > upperFence);
      if (!byZ && !byIqr) continue;

      const method: AnomalyPoint['method'] = byZ && byIqr ? 'both' : byZ ? 'z-score' : 'iqr';
      const anomalyDir: AnomalyPoint['direction'] = p.y >= mean ? 'high' : 'low';
      const zText = stdDev > 1e-12 ? `z=${zScore >= 0 ? '+' : ''}${zScore.toFixed(2)}` : '';
      const iqrText = byIqr ? `outside Tukey 1.5×IQR fence [${lowerFence.toFixed(2)}, ${upperFence.toFixed(2)}]` : '';
      const reason = [zText, iqrText].filter(Boolean).join('; ');

      anomalies.push({
        index: p.originalIndex,
        x: p.x,
        value: p.y,
        zScore,
        method,
        direction: anomalyDir,
        reason: `${anomalyDir === 'high' ? 'High' : 'Low'} outlier (${reason})`,
      });
    }
  }

  const howCalculated = [
    `Mean: Arithmetic average Σx / n across ${count} valid numeric points (nulls excluded, never converted to zero).`,
    `Median: Middle sorted value (average of the two central values when n is even).`,
    `Standard deviation: Sample SD √[Σ(x − x̄)² / (n − 1)] measuring spread around the mean.`,
    `Trend estimate: Ordinary least squares (OLS) linear regression across ordered steps, reported with goodness-of-fit R².`,
    `Anomaly detection: Values flagged when |z-score| ≥ 2.0 from the filtered sample mean OR outside Tukey's 1.5×IQR quartile fences.`,
  ];

  return {
    count,
    mean,
    median,
    min: minPoint.y,
    minLabel: minPoint.x,
    max: maxPoint.y,
    maxLabel: maxPoint.x,
    stdDev,
    first,
    last,
    netChange,
    percentChange,
    percentChangeOmittedReason,
    slopePerStep,
    intercept,
    rSquared,
    direction,
    anomalies,
    iqrBounds,
    howCalculated,
    causationDisclaimer:
      'Descriptive statistics and linear slopes summarize patterns within this filtered dataset only; correlation or co-trending never establishes causation on its own.',
  };
}

export function alignComparisonSeries(
  primary: SeriesPoint[],
  secondary: SeriesPoint[],
): { aligned: SeriesPoint[]; overlapCount: number; overlapWindow: string | null } {
  const byExact = new Map<string, SeriesPoint>();
  const byDay = new Map<string, SeriesPoint>();
  const byYear = new Map<string, SeriesPoint>();

  for (const pt of secondary) {
    if (!Number.isFinite(pt.y)) continue;
    byExact.set(pt.x, pt);
    if (pt.x.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(pt.x)) {
      byDay.set(pt.x.slice(0, 10), pt);
    }
    if (/^\d{4}/.test(pt.x)) {
      const y = pt.x.slice(0, 4);
      if (!byYear.has(y)) byYear.set(y, pt);
    }
  }

  let matchedKeys: string[] = [];
  const alignedExact = primary.map((p) => {
    const match =
      byExact.get(p.x) ??
      (p.x.length >= 10 ? byDay.get(p.x.slice(0, 10)) : undefined) ??
      (/^\d{4}/.test(p.x) && /^\d{4}$/.test(secondary[0]?.x ?? '') ? byYear.get(p.x.slice(0, 4)) : undefined);
    if (match) matchedKeys.push(p.x);
    return match ?? { x: p.x, y: Number.NaN };
  });

  if (matchedKeys.length > 0) {
    const windowStr =
      matchedKeys.length === 1
        ? matchedKeys[0]
        : `${matchedKeys[0]} to ${matchedKeys[matchedKeys.length - 1]}`;
    return {
      aligned: alignedExact,
      overlapCount: matchedKeys.length,
      overlapWindow: windowStr,
    };
  }

  return {
    aligned: [],
    overlapCount: 0,
    overlapWindow: null,
  };
}

function computePearsonR(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 5) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  if (den <= 1e-12) return null;
  return Math.max(-1, Math.min(1, num / den));
}

export function checkDatasetCompatibility(params: {
  primaryTitle: string;
  primaryUnit: string;
  primaryMeta?: Partial<DataSourceRegistryEntry | StudioDatasetMeta> | null;
  primaryPoints: SeriesPoint[];
  secondaryTitle: string;
  secondaryUnit: string;
  secondaryMeta?: Partial<DataSourceRegistryEntry | StudioDatasetMeta> | null;
  secondaryPoints: SeriesPoint[];
}): CompatibilityReport {
  const {
    primaryUnit,
    primaryMeta,
    primaryPoints,
    secondaryUnit,
    secondaryMeta,
    secondaryPoints,
  } = params;

  const warnings: string[] = [];
  const checks: CompatibilityReport['checks'] = [];

  // 1. Units
  const normA = primaryUnit.trim().toLowerCase();
  const normB = secondaryUnit.trim().toLowerCase();
  const famA = normalizeUnitFamily(primaryUnit);
  const famB = normalizeUnitFamily(secondaryUnit);

  let unitStatus: CompatibilityReport['unitStatus'] = 'incompatible';
  if (normA === normB && normA !== '') {
    unitStatus = 'exact';
    checks.push({
      dimension: 'Units',
      status: 'match',
      detail: `Both datasets share identical measurement units (${primaryUnit}).`,
    });
  } else if (famA === famB && famA !== 'dimensionless') {
    unitStatus = 'convertible';
    checks.push({
      dimension: 'Units',
      status: 'caution',
      detail: `Different units in the same physical family (${primaryUnit} vs ${secondaryUnit}). Convert units before comparing raw scales, or use 0–100% min-max normalization.`,
    });
    warnings.push(
      `Unit mismatch (${primaryUnit} vs ${secondaryUnit}): raw-scale comparison is blocked unless you convert to matching units or normalize to 0–100%.`,
    );
  } else {
    unitStatus = 'incompatible';
    checks.push({
      dimension: 'Units',
      status: 'mismatch',
      detail: `Incompatible measurement units (${primaryUnit || 'unknown'} vs ${secondaryUnit || 'unknown'}). Direct raw-axis overlay is invalid.`,
    });
    warnings.push(
      `Incompatible units (${primaryUnit || 'unknown'} vs ${secondaryUnit || 'unknown'}): raw shared-axis overlay is disabled; only shape comparison (0–100% min-max normalized) is permitted.`,
    );
  }

  // 2. Time overlap & Pearson correlation
  const alignment = alignComparisonSeries(primaryPoints, secondaryPoints);
  const pairedX: number[] = [];
  const pairedY: number[] = [];
  for (let i = 0; i < primaryPoints.length; i++) {
    const a = primaryPoints[i]?.y;
    const b = alignment.aligned[i]?.y;
    if (Number.isFinite(a) && Number.isFinite(b)) {
      pairedX.push(a);
      pairedY.push(b);
    }
  }
  const pearsonR = computePearsonR(pairedX, pairedY);

  if (alignment.overlapCount === 0) {
    checks.push({
      dimension: 'Time Overlap',
      status: 'mismatch',
      detail: 'No overlapping timestamps/labels exist between the selected windows.',
    });
    warnings.push(
      'These two datasets have zero overlapping timestamps in their active filters, so paired trend comparison cannot be computed.',
    );
  } else if (alignment.overlapCount < 5) {
    checks.push({
      dimension: 'Time Overlap',
      status: 'caution',
      detail: `Only ${alignment.overlapCount} overlapping timestamp(s) (${alignment.overlapWindow}). Fewer than 5 paired points is too small for reliable correlation.`,
    });
    warnings.push(
      `Only ${alignment.overlapCount} overlapping point(s) found; Pearson correlation is withheld below 5 paired observations.`,
    );
  } else {
    checks.push({
      dimension: 'Time Overlap',
      status: 'match',
      detail: `${alignment.overlapCount} aligned observations (${alignment.overlapWindow}).`,
    });
  }

  // 3. Geography scope
  const geoA = (primaryMeta?.geographicCoverage || 'Unspecified geography').trim();
  const geoB = (secondaryMeta?.geographicCoverage || 'Unspecified geography').trim();
  const isGlobalA = /global/i.test(geoA);
  const isGlobalB = /global/i.test(geoB);
  const isSpaceA = /heliospheric|near-earth|extrasolar|solar/i.test(geoA);
  const isSpaceB = /heliospheric|near-earth|extrasolar|solar/i.test(geoB);

  if (geoA === geoB) {
    checks.push({
      dimension: 'Geography',
      status: 'match',
      detail: `Comparable spatial domain (${geoA}).`,
    });
  } else if (isSpaceA !== isSpaceB || isGlobalA !== isGlobalB) {
    checks.push({
      dimension: 'Geography',
      status: 'caution',
      detail: `Spatial coverage differs ("${geoA}" vs "${geoB}"). Do not treat a local site as a global average.`,
    });
    warnings.push(
      `Geographic mismatch: comparing "${geoA}" with "${geoB}". Local signals often diverge from global means.`,
    );
  } else {
    checks.push({
      dimension: 'Geography',
      status: 'caution',
      detail: `Distinct coverage descriptors ("${geoA}" vs "${geoB}").`,
    });
  }

  // 4. Resolution & Cadence
  const freqA = (primaryMeta?.updateFrequency || primaryMeta?.spatialResolution || 'Unknown').trim();
  const freqB = (secondaryMeta?.updateFrequency || secondaryMeta?.spatialResolution || 'Unknown').trim();
  const dailyA = /daily|minute|3-hour/i.test(freqA);
  const dailyB = /daily|minute|3-hour/i.test(freqB);
  const annualA = /annual|monthly|static/i.test(freqA);
  const annualB = /annual|monthly|static/i.test(freqB);

  if ((dailyA && annualB) || (annualA && dailyB)) {
    checks.push({
      dimension: 'Resolution',
      status: 'caution',
      detail: `Temporal cadence mismatch ("${freqA}" vs "${freqB}"). Consider aggregating daily data before comparing with annual records.`,
    });
    warnings.push('Resolution mismatch: comparing high-frequency data against annual/monthly aggregates.');
  } else {
    checks.push({
      dimension: 'Resolution',
      status: 'match',
      detail: `Compatible cadence ("${freqA}" vs "${freqB}").`,
    });
  }

  // 5. Measurement Type / Definition
  const typeA = primaryMeta?.dataType ?? 'observation';
  const typeB = secondaryMeta?.dataType ?? 'observation';
  if (typeA === typeB && famA !== 'temp_anomaly' && famB !== 'temp_anomaly') {
    checks.push({
      dimension: 'Measurement Type',
      status: 'match',
      detail: `Both datasets share measurement classification (${typeA.replace('_', ' ')}).`,
    });
  } else if (typeA === 'model_projection' || typeB === 'model_projection') {
    checks.push({
      dimension: 'Measurement Type',
      status: 'caution',
      detail: `Compares ${typeA.replace('_', ' ')} against ${typeB.replace('_', ' ')}. Model projections represent simulated scenarios, not direct future measurements.`,
    });
    warnings.push(
      'One series includes climate model projections; distinguish historical measurements from simulated climate scenarios.',
    );
  } else if (famA !== famB && (famA === 'temp_anomaly' || famB === 'temp_anomaly')) {
    checks.push({
      dimension: 'Measurement Type',
      status: 'mismatch',
      detail: 'Compares temperature anomaly (deviation from baseline) with absolute values.',
    });
    warnings.push('Definition mismatch: temperature anomalies cannot share a raw axis with absolute values.');
  } else {
    checks.push({
      dimension: 'Measurement Type',
      status: 'caution',
      detail: `${typeA.replace('_', ' ')} vs ${typeB.replace('_', ' ')} definitions differ slightly.`,
    });
  }

  if (pearsonR !== null) {
    warnings.push(
      `Aligned Pearson r = ${pearsonR.toFixed(3)} across ${pairedX.length} points. Statistical correlation does NOT prove causation.`,
    );
  }

  const compatibleForRawScale = unitStatus === 'exact' && alignment.overlapCount > 0;
  const allowNormalizedOverlay = alignment.overlapCount > 0;
  const severity: CompatibilityReport['severity'] =
    unitStatus === 'incompatible' || alignment.overlapCount === 0
      ? 'warning'
      : warnings.length > 0
        ? 'caution'
        : 'ok';

  return {
    compatibleForRawScale,
    allowNormalizedOverlay,
    unitStatus,
    severity,
    overlapCount: alignment.overlapCount,
    overlapWindow: alignment.overlapWindow,
    pearsonR,
    checks,
    warnings,
  };
}

export function escapeCsvFormulaSafe(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  const str = String(value);
  // Prevent CSV formula injection in Excel/Google Sheets while leaving negative decimals intact
  const neutralized = /^[=+@\t\r]|^-(?!\d+(?:\.\d+)?$)/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function exportStudioCsv(params: {
  dataset: ScientificDataset;
  unit: string;
  aggregation: AggregationInterval;
  points: SeriesPoint[];
  stats: DescriptiveStats | null;
  meta?: Partial<StudioDatasetMeta | DataSourceRegistryEntry> | null;
}): string {
  const { dataset, unit, aggregation, points, stats, meta } = params;
  const dateRange =
    points.length > 0 ? `${points[0].x} to ${points[points.length - 1].x}` : 'None';

  const headerComments = [
    `# Title: ${dataset.title}`,
    `# Source: ${dataset.provenance.sourceName}`,
    `# Source URL: ${dataset.provenance.sourceUrl || meta?.officialSourceUrl || 'N/A'}`,
    `# Units: ${unit || dataset.yUnit || 'Native'}`,
    `# Aggregation: ${aggregation}`,
    `# Filtered Date Range: ${dateRange} (${points.length} observations)`,
    `# Retrieved At: ${dataset.provenance.fetchedAt}`,
    `# Limitations: ${meta?.limitations || dataset.provenance.caveats || 'Verify upstream dataset documentation.'}`,
    stats
      ? `# Summary Stats: mean=${stats.mean.toFixed(4)}, median=${stats.median.toFixed(4)}, min=${stats.min.toFixed(4)}, max=${stats.max.toFixed(4)}, sample_sd=${stats.stdDev.toFixed(4)}, r2=${stats.rSquared.toFixed(4)}`
      : '# Summary Stats: unavailable',
  ].map((line) => escapeCsvFormulaSafe(line));

  const colHeaders = [
    dataset.xLabel || 'Observation',
    `${dataset.yLabel}${unit ? ` (${unit})` : ''}`,
    'Flagged Anomaly',
  ]
    .map(escapeCsvFormulaSafe)
    .join(',');

  const anomalySet = new Set(stats?.anomalies.map((a) => a.x) ?? []);
  const rows = points.map((pt) =>
    [pt.x, pt.y, anomalySet.has(pt.x) ? 'ANOMALY' : '']
      .map(escapeCsvFormulaSafe)
      .join(','),
  );

  return [...headerComments, colHeaders, ...rows].join('\n');
}

export function exportStudioMarkdown(params: {
  dataset: ScientificDataset;
  unit: string;
  aggregation: AggregationInterval;
  chartType: ChartTypeId;
  points: SeriesPoint[];
  stats: DescriptiveStats | null;
  meta?: Partial<StudioDatasetMeta | DataSourceRegistryEntry> | null;
  notes?: string;
  aiSummary?: string;
}): string {
  const { dataset, unit, aggregation, chartType, points, stats, meta, notes, aiSummary } = params;
  const dateRange =
    points.length > 0 ? `${points[0].x} to ${points[points.length - 1].x}` : 'No observations';
  const sourceUrl = dataset.provenance.sourceUrl || meta?.officialSourceUrl || '';

  const lines: string[] = [
    `# COSMOS Data Studio Research Summary`,
    ``,
    `## Dataset & Transparency`,
    `- **Title**: ${dataset.title}`,
    `- **Subject / Discipline**: ${dataset.discipline}`,
    `- **Measurement Type**: ${(meta?.dataType ?? 'observation').replace('_', ' ')}`,
    `- **Original Source**: ${dataset.provenance.sourceName}`,
    sourceUrl ? `- **Source Link**: [${sourceUrl}](${sourceUrl})` : `- **Source Link**: Local upload`,
    `- **Units**: ${unit || dataset.yUnit || 'Native'}`,
    `- **Chart Type & Aggregation**: ${chartType} (${aggregation})`,
    `- **Filtered Date Range**: ${dateRange} (${points.length} observations)`,
    `- **Retrieved At**: ${dataset.provenance.fetchedAt}`,
    ``,
    `## Descriptive Statistics`,
  ];

  if (stats) {
    lines.push(
      `- **Mean**: ${stats.mean.toFixed(4)} ${unit}`,
      `- **Median**: ${stats.median.toFixed(4)} ${unit}`,
      `- **Minimum**: ${stats.min.toFixed(4)} ${unit} (at ${stats.minLabel})`,
      `- **Maximum**: ${stats.max.toFixed(4)} ${unit} (at ${stats.maxLabel})`,
      `- **Sample Standard Deviation**: ${stats.stdDev.toFixed(4)} ${unit}`,
      `- **Net Change**: ${stats.netChange >= 0 ? '+' : ''}${stats.netChange.toFixed(4)} ${unit}`,
      stats.percentChange !== null
        ? `- **Percentage Change**: ${stats.percentChange >= 0 ? '+' : ''}${stats.percentChange.toFixed(2)}%`
        : `- **Percentage Change**: Omitted (${stats.percentChangeOmittedReason})`,
      `- **Linear Trend**: ${stats.slopePerStep >= 0 ? '+' : ''}${stats.slopePerStep.toFixed(5)} ${unit}/step (R² = ${stats.rSquared.toFixed(3)}, direction: ${stats.direction})`,
      `- **Documented Anomalies**: ${stats.anomalies.length > 0 ? stats.anomalies.map((a) => `${a.x} (${a.value.toFixed(3)}, ${a.reason})`).join('; ') : 'None flagged in filtered range'}`,
    );
  } else {
    lines.push(`- No valid numeric observations available for summary computation.`);
  }

  if (aiSummary) {
    lines.push(``, `## Graph Interpretation Summary`, aiSummary);
  }

  if (notes?.trim()) {
    lines.push(``, `## Researcher Notes`, notes.trim());
  }

  lines.push(
    ``,
    `## Known Limitations & Attribution`,
    `- ${meta?.limitations || dataset.provenance.caveats || 'Refer to upstream source documentation.'}`,
    `- ${meta?.attribution || dataset.provenance.sourceName}`,
    `- *Methodological note: ${stats?.causationDisclaimer ?? 'Correlation or trends in observational data do not establish causation.'}*`,
  );

  return lines.join('\n');
}

export function exportStudioJson(params: {
  dataset: ScientificDataset;
  unit: string;
  aggregation: AggregationInterval;
  chartType: ChartTypeId;
  points: SeriesPoint[];
  stats: DescriptiveStats | null;
  meta?: Partial<StudioDatasetMeta | DataSourceRegistryEntry> | null;
  quality?: DataQualityReport | null;
}): string {
  const { dataset, unit, aggregation, chartType, points, stats, meta, quality } = params;
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      title: dataset.title,
      discipline: dataset.discipline,
      xLabel: dataset.xLabel,
      yLabel: dataset.yLabel,
      unit: unit || dataset.yUnit,
      chartType,
      aggregation,
      dateRange:
        points.length > 0 ? { start: points[0].x, end: points[points.length - 1].x } : null,
      provenance: dataset.provenance,
      registryMetadata: meta ?? null,
      qualityReport: quality ?? null,
      descriptiveStatistics: stats,
      observations: points,
    },
    null,
    2,
  );
}
