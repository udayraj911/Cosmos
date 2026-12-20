import type { AiDatasetContext, ScientificDataset, SeriesPoint } from '../types/science';
import { computeDescriptiveStats } from './dataStudioAnalytics';

export interface SeriesStats {
  count: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  first: number;
  last: number;
  delta: number;
  percentChange: number | null;
  slopePerStep: number;
  rSquared: number;
}

export function computeSeriesStats(points: SeriesPoint[]): SeriesStats | null {
  const valid = points.filter((p) => Number.isFinite(p.y));
  if (valid.length === 0) return null;

  const values = valid.map((p) => p.y);
  const sorted = [...values].sort((a, b) => a - b);
  const count = values.length;
  const min = sorted[0];
  const max = sorted[count - 1];
  const mean = values.reduce((acc, v) => acc + v, 0) / count;
  const mid = Math.floor(count / 2);
  const median = count % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  const first = values[0];
  const last = values[count - 1];
  const delta = last - first;
  const percentChange = first !== 0 ? ((last - first) / Math.abs(first)) * 100 : null;

  // Ordinary least squares linear regression vs index
  let slopePerStep = 0;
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
    const intercept = mean - slopePerStep * xMean;
    let ssRes = 0;
    for (let i = 0; i < count; i++) {
      const pred = intercept + slopePerStep * i;
      const err = values[i] - pred;
      ssRes += err * err;
    }
    rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  }

  return {
    count,
    min,
    max,
    mean,
    median,
    first,
    last,
    delta,
    percentChange,
    slopePerStep,
    rSquared,
  };
}

export function formatSciValue(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
  return value.toLocaleString('en-US', {
    minimumFractionDigits: abs < 10 ? digits : Math.min(digits, 1),
    maximumFractionDigits: digits,
  });
}

function inferProviderFromDatasetId(dataset: ScientificDataset): {
  providerId?: string;
  datasetRef?: string;
} {
  if (dataset.providerId || dataset.datasetRef) {
    return { providerId: dataset.providerId, datasetRef: dataset.datasetRef };
  }
  const id = dataset.id || '';
  if (id.startsWith('upload-')) return { providerId: id };
  if (id === 'noaa-mauna-loa-co2' || id.startsWith('noaa-gml-co2')) {
    return {
      providerId: id.includes('global') ? 'noaa-gml-co2-global' : 'noaa-gml-co2',
      datasetRef: id.includes('global') ? undefined : 'earth:co2',
    };
  }
  if (id === 'noaa-swpc-kp-index' || id.startsWith('noaa-swpc')) {
    return { providerId: 'noaa-swpc-space-weather', datasetRef: 'space:weather' };
  }
  if (id.startsWith('nasa-giss-gistemp')) {
    return { providerId: 'nasa-giss-gistemp-v4' };
  }
  if (id.startsWith('nasa-power')) {
    return { providerId: 'nasa-power-daily' };
  }
  if (id.startsWith('open-meteo-era5')) {
    return { providerId: 'open-meteo-era5', datasetRef: 'earth:climate' };
  }
  if (id.startsWith('open-meteo-cmip6')) {
    return { providerId: 'open-meteo-cmip6' };
  }
  if (id.startsWith('nasa-exoplanets') || id.startsWith('nasa-exoplanet-archive')) {
    return { providerId: 'nasa-exoplanet-archive', datasetRef: 'space:exoplanets' };
  }
  if (id.startsWith('nasa-donki')) {
    return { providerId: 'nasa-donki-space-weather' };
  }
  if (id.startsWith('nasa-neo')) {
    return { providerId: 'nasa-neo-feed', datasetRef: 'space:neo' };
  }
  if (id.startsWith('usgs-earthquakes')) {
    return { providerId: 'usgs-earthquakes', datasetRef: 'earth:quakes' };
  }
  if (id.startsWith('nasa-eonet')) {
    return { providerId: 'nasa-eonet-events', datasetRef: 'earth:events' };
  }
  if (id === 'nasa-apod') {
    return { providerId: 'nasa-apod', datasetRef: 'space:apod' };
  }
  return {};
}

export function buildAiDatasetContext(dataset: ScientificDataset): AiDatasetContext {
  const stats = computeSeriesStats(dataset.points);
  const fullStats = computeDescriptiveStats(dataset.points, dataset.yUnit);
  const summaryStats = stats
    ? `n=${stats.count}, range ${formatSciValue(stats.min)} to ${formatSciValue(stats.max)} ${dataset.yUnit}, ` +
      `mean=${formatSciValue(stats.mean)}, median=${formatSciValue(stats.median)}, ` +
      `first=${dataset.points[0]?.x}:${formatSciValue(stats.first)}, last=${dataset.points[stats.count - 1]?.x}:${formatSciValue(stats.last)}, ` +
      `change=${stats.delta >= 0 ? '+' : ''}${formatSciValue(stats.delta)} ${dataset.yUnit}` +
      (stats.percentChange !== null ? ` (${stats.percentChange >= 0 ? '+' : ''}${stats.percentChange.toFixed(1)}%)` : '') +
      `, linear slope=${stats.slopePerStep >= 0 ? '+' : ''}${stats.slopePerStep.toFixed(4)} ${dataset.yUnit}/step (R²=${stats.rSquared.toFixed(3)})`
    : 'No numeric points available.';

  let anomalySummary: string;
  if (!fullStats || dataset.points.length < 4) {
    anomalySummary = `Statistical Anomalies: Not computed (requires >= 4 numeric observations; series has ${dataset.points.length}).`;
  } else if (fullStats.anomalies.length === 0) {
    const fence = fullStats.iqrBounds
      ? ` or Tukey 1.5×IQR fence [${formatSciValue(fullStats.iqrBounds.lowerFence)}, ${formatSciValue(fullStats.iqrBounds.upperFence)}]`
      : '';
    anomalySummary = `Statistical Anomalies: None detected (0 of ${fullStats.count} observations exceeded |z-score| >= 2.0${fence}).`;
  } else {
    const top = [...fullStats.anomalies]
      .sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore))
      .slice(0, 8)
      .map((a) => `${a.x}: ${formatSciValue(a.value)} ${dataset.yUnit} (${a.reason})`)
      .join('; ');
    anomalySummary = `Statistical Anomalies Detected: ${fullStats.anomalies.length} of ${fullStats.count} observations flagged. Top outliers: ${top}.`;
  }

  // Sample evenly up to 18 points so context stays compact and faithful
  const pts = dataset.points;
  const maxSamples = 18;
  const step = pts.length > maxSamples ? Math.ceil(pts.length / maxSamples) : 1;
  const sampled = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).slice(0, maxSamples);
  const samplePoints = sampled.map((p) => `${p.x}=${formatSciValue(p.y)}`).join(', ');
  const inferred = inferProviderFromDatasetId(dataset);

  return {
    datasetId: dataset.id,
    providerId: inferred.providerId,
    datasetRef: inferred.datasetRef,
    queryParams: dataset.queryParams,
    title: dataset.title,
    discipline: dataset.discipline,
    units: dataset.yUnit,
    xLabel: dataset.xLabel,
    yLabel: dataset.yLabel,
    sourceName: dataset.provenance.sourceName,
    pointCount: pts.length,
    summaryStats,
    anomalySummary,
    samplePoints,
  };
}

export function parseUploadedDataset(fileName: string, rawText: string): ScientificDataset {
  const trimmed = rawText.trim();
  if (!trimmed) throw new Error('The uploaded file is empty.');
  if (trimmed.length > 500_000) throw new Error('File exceeds the 500 KB client-side limit.');

  let points: SeriesPoint[] = [];
  let xLabel = 'X';
  let yLabel = 'Value';

  if (fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const rows: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray((parsed as any)?.data)
        ? (parsed as any).data
        : Array.isArray((parsed as any)?.points)
          ? (parsed as any).points
          : [];
    if (!rows.length) {
      throw new Error('JSON must be an array of objects containing numeric values.');
    }
    const sample = rows[0] as Record<string, unknown>;
    const keys = Object.keys(sample);
    if (keys.length < 2) throw new Error('Each JSON record needs at least two fields (label and value).');
    const numericKey = keys.find((k) => Number.isFinite(Number(sample[k]))) ?? keys[1];
    const labelKey = keys.find((k) => k !== numericKey) ?? keys[0];
    xLabel = labelKey;
    yLabel = numericKey;
    points = rows
      .map((r) => r as Record<string, unknown>)
      .map((r) => ({ x: String(r[labelKey] ?? ''), y: Number(r[numericKey]) }))
      .filter((p) => p.x && Number.isFinite(p.y))
      .slice(0, 500);
  } else {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) throw new Error('CSV must include a header row and at least one data row.');
    const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    if (headers.length < 2) throw new Error('CSV must contain at least two columns.');
    xLabel = headers[0] || 'X';
    yLabel = headers[1] || 'Value';
    const thirdLabel = headers[2];

    for (let i = 1; i < lines.length && points.length < 500; i++) {
      const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const x = cols[0];
      const y = Number(cols[1]);
      if (!x || !Number.isFinite(y)) continue;
      const secondary = thirdLabel && cols[2] !== undefined ? Number(cols[2]) : undefined;
      points.push({
        x,
        y,
        secondaryY: secondary !== undefined && Number.isFinite(secondary) ? secondary : undefined,
      });
    }
  }

  if (points.length === 0) {
    throw new Error('No valid numeric rows were found. Expected columns such as year,value.');
  }

  return {
    id: `upload-${Date.now()}`,
    title: fileName.replace(/\.(csv|json)$/i, ''),
    discipline: 'Uploaded Data',
    description: `User-uploaded local dataset (${points.length} valid observations parsed in your browser).`,
    xLabel,
    yLabel,
    yUnit: '',
    points,
    provenance: {
      sourceName: `Local Upload (${fileName})`,
      sourceUrl: '',
      fetchedAt: new Date().toISOString(),
      units: yLabel,
      caveats: 'Parsed locally in your browser; verify measurement units and source quality before drawing conclusions.',
    },
  };
}

export function datasetToCsv(dataset: ScientificDataset): string {
  const headers = [dataset.xLabel, `${dataset.yLabel}${dataset.yUnit ? ` (${dataset.yUnit})` : ''}`];
  if (dataset.secondaryLabel) {
    headers.push(`${dataset.secondaryLabel}${dataset.secondaryUnit ? ` (${dataset.secondaryUnit})` : ''}`);
  }
  const escapeCell = (val: string | number | undefined) => {
    const str = val === undefined ? '' : String(val);
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const rows = dataset.points.map((pt) => {
    const cols: Array<string | number | undefined> = [pt.x, pt.y];
    if (dataset.secondaryLabel) cols.push(pt.secondaryY);
    return cols.map(escapeCell).join(',');
  });
  return [headers.map(escapeCell).join(','), ...rows].join('\n');
}
