import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SeriesPoint } from '../types/science';
import { formatSciValue } from '../utils/datasetStats';
import {
  buildHistogramBins,
  type AnomalyPoint,
  type ChartTypeId,
  type DescriptiveStats,
  type StudioGeoPoint,
} from '../utils/dataStudioAnalytics';

interface DataStudioChartProps {
  chartType: ChartTypeId;
  points: SeriesPoint[];
  xLabel: string;
  yLabel: string;
  yUnit: string;
  secondaryPoints?: SeriesPoint[];
  secondaryLabel?: string;
  secondaryUnit?: string;
  normalizeComparison?: boolean;
  stats?: DescriptiveStats | null;
  showTrendline?: boolean;
  showAnomalies?: boolean;
  geoPoints?: StudioGeoPoint[];
  height?: number;
  svgRef?: React.RefObject<SVGSVGElement | null>;
}

// Lightweight simplified continent polygon outlines on [-180..180, -90..90] equirectangular grid
const CONTINENT_PATHS: readonly string[] = [
  // North & Central America
  'M 95,48 L 175,38 L 210,60 L 235,88 L 212,135 L 222,162 L 200,175 L 178,150 L 145,140 L 118,95 Z',
  // South America
  'M 218,185 L 265,192 L 288,230 L 260,295 L 235,342 L 224,335 L 216,255 Z',
  // Europe
  'M 355,58 L 415,48 L 438,85 L 412,110 L 368,112 L 352,85 Z',
  // Africa
  'M 352,126 L 420,126 L 456,168 L 444,240 L 410,286 L 382,270 L 372,205 L 342,168 Z',
  // Asia
  'M 426,45 L 590,42 L 665,70 L 635,135 L 585,172 L 535,178 L 495,152 L 452,145 L 432,102 Z',
  // Australia
  'M 592,226 L 656,222 L 672,268 L 632,292 L 592,272 Z',
];

export const DataStudioChart: React.FC<DataStudioChartProps> = ({
  chartType,
  points,
  xLabel,
  yLabel,
  yUnit,
  secondaryPoints,
  secondaryLabel,
  secondaryUnit = '',
  normalizeComparison = true,
  stats,
  showTrendline = true,
  showAnomalies = true,
  geoPoints = [],
  height = 360,
  svgRef,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverGeoIdx, setHoverGeoIdx] = useState<number | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(760);
  const containerRef = useRef<HTMLDivElement>(null);
  const localSvgRef = useRef<SVGSVGElement | null>(null);

  const assignSvgRef = useCallback(
    (node: SVGSVGElement | null) => {
      localSvgRef.current = node;
      if (svgRef && 'current' in svgRef) {
        (svgRef as React.MutableRefObject<SVGSVGElement | null>).current = node;
      }
    },
    [svgRef],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    setContainerWidth(el.clientWidth || 760);
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const isCompact = containerWidth < 520;
  const mapWidth = 760;
  const width = isCompact ? 460 : 760;
  const pad = isCompact
    ? { top: 28, right: 18, bottom: 52, left: 52 }
    : { top: 28, right: 28, bottom: 52, left: 66 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const anomalyIndexSet = useMemo(
    () => new Set(stats?.anomalies.map((a) => a.index) ?? []),
    [stats],
  );
  const anomalyByIndex = useMemo(() => {
    const m = new Map<number, AnomalyPoint>();
    for (const a of stats?.anomalies ?? []) m.set(a.index, a);
    return m;
  }, [stats]);

  const histogramBins = useMemo(
    () => (chartType === 'histogram' ? buildHistogramBins(points) : []),
    [chartType, points],
  );

  const seriesGeom = useMemo(() => {
    if (chartType === 'map' || chartType === 'histogram' || points.length === 0) {
      return null;
    }

    const validSecondary =
      chartType === 'comparison' && secondaryPoints && secondaryPoints.length > 0;

    const norm = (vals: number[]) => {
      const finite = vals.filter((v) => Number.isFinite(v));
      if (finite.length === 0) return vals;
      const min = Math.min(...finite);
      const max = Math.max(...finite);
      const span = max - min || 1;
      return vals.map((v) => (Number.isFinite(v) ? ((v - min) / span) * 100 : Number.NaN));
    };

    const rawY = points.map((p) => p.y);
    const ySeries = validSecondary && normalizeComparison ? norm(rawY) : rawY;
    const secRawY = validSecondary ? secondaryPoints!.map((p) => p.y) : [];
    const secSeries =
      validSecondary && normalizeComparison ? norm(secRawY) : secRawY;

    const combined = [...ySeries, ...secSeries].filter((v) => Number.isFinite(v));
    if (combined.length === 0) return null;

    let minVal = Math.min(...combined);
    let maxVal = Math.max(...combined);
    if (chartType === 'bar' && minVal > 0 && !validSecondary) {
      minVal = 0;
    }
    const span = maxVal - minVal || 1;
    const paddedMin = minVal - (chartType === 'bar' && minVal === 0 ? 0 : span * 0.08);
    const paddedMax = maxVal + span * 0.1;
    const ySpan = paddedMax - paddedMin || 1;

    const xAt = (i: number, len: number) =>
      len <= 1 ? pad.left + plotW / 2 : pad.left + (i / (len - 1)) * plotW;
    const yAt = (v: number) => pad.top + (1 - (v - paddedMin) / ySpan) * plotH;

    const pathD = ySeries
      .map((v, i) =>
        Number.isFinite(v)
          ? `${i === 0 ? 'M' : 'L'} ${xAt(i, ySeries.length).toFixed(1)} ${yAt(v).toFixed(1)}`
          : '',
      )
      .filter(Boolean)
      .join(' ');

    const areaD = `${pathD} L ${xAt(ySeries.length - 1, ySeries.length).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${pad.left.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

    const secSegments: string[] = [];
    let currentSeg: string[] = [];
    secSeries.forEach((v, i) => {
      if (Number.isFinite(v)) {
        currentSeg.push(
          `${currentSeg.length === 0 ? 'M' : 'L'} ${xAt(i, secSeries.length).toFixed(1)} ${yAt(v).toFixed(1)}`,
        );
      } else if (currentSeg.length > 0) {
        secSegments.push(currentSeg.join(' '));
        currentSeg = [];
      }
    });
    if (currentSeg.length > 0) secSegments.push(currentSeg.join(' '));

    // Trendline in raw scale (shown on single-series charts)
    let trendCoords: { x1: number; y1: number; x2: number; y2: number } | null = null;
    if (
      showTrendline &&
      stats &&
      points.length >= 3 &&
      !validSecondary &&
      chartType !== 'bar'
    ) {
      const y0 = stats.intercept;
      const y1 = stats.intercept + stats.slopePerStep * (points.length - 1);
      trendCoords = {
        x1: xAt(0, points.length),
        y1: yAt(y0),
        x2: xAt(points.length - 1, points.length),
        y2: yAt(y1),
      };
    }

    const yTicks = Array.from({ length: 5 }, (_, i) => {
      const ratio = i / 4;
      const val = paddedMin + (1 - ratio) * ySpan;
      return { y: pad.top + ratio * plotH, val };
    });

    const maxXTicks = isCompact ? 4 : 6;
    const xTickStep = Math.max(1, Math.ceil(points.length / maxXTicks));
    const xTicks = points
      .map((p, i) => ({ i, x: xAt(i, points.length), label: p.x }))
      .filter(({ i }) => i % xTickStep === 0 || i === points.length - 1);

    return {
      ySeries,
      secSeries,
      pathD,
      areaD,
      secSegments,
      trendCoords,
      yTicks,
      xTicks,
      xAt,
      yAt,
      validSecondary,
    };
  }, [
    chartType,
    points,
    secondaryPoints,
    normalizeComparison,
    stats,
    showTrendline,
    pad.left,
    pad.top,
    plotH,
    plotW,
    isCompact,
  ]);

  const inspectSeriesAtClientX = useCallback(
    (clientX: number, count: number) => {
      const svg = localSvgRef.current;
      if (!svg || count <= 0) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * width;
      const clamped = Math.max(pad.left, Math.min(width - pad.right, svgX));
      const ratio = plotW > 0 ? (clamped - pad.left) / plotW : 0;
      const idx =
        count <= 1
          ? 0
          : Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1))));
      setHoverIdx(idx);
    },
    [width, pad.left, pad.right, plotW],
  );

  if (chartType === 'map') {
    if (geoPoints.length === 0) {
      return (
        <div
          ref={containerRef}
          style={{ minHeight: height }}
          className="w-full rounded-xl border border-white/10 bg-[#040a18]/80 flex items-center justify-center p-6 text-sm text-slate-400 text-center"
        >
          No latitude/longitude coordinates exist in this dataset for geographic mapping. Switch to Line, Bar, Scatter, or Histogram.
        </div>
      );
    }

    const vals = geoPoints.map((g) => g.value);
    const minGeo = Math.min(...vals);
    const maxGeo = Math.max(...vals);
    const geoSpan = maxGeo - minGeo || 1;
    const projectLon = (lon: number) => ((lon + 180) / 360) * mapWidth;
    const projectLat = (lat: number) => ((90 - lat) / 180) * height;
    const activeGeo = hoverGeoIdx !== null ? geoPoints[hoverGeoIdx] : null;

    return (
      <div ref={containerRef} className="w-full select-none space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums min-h-[24px]">
          <span className="text-slate-300">
            Geographic Distribution ({geoPoints.length} spatial observations · Equirectangular EPSG:4326)
          </span>
          {activeGeo ? (
            <span className="text-[#4ab8ff]">
              {activeGeo.label} · {activeGeo.lat.toFixed(2)}°, {activeGeo.lon.toFixed(2)}° ·{' '}
              {formatSciValue(activeGeo.value)} {activeGeo.unit} ({activeGeo.date})
            </span>
          ) : (
            <span className="text-slate-500">Tap or hover any marker for coordinates</span>
          )}
        </div>

        <svg
          ref={assignSvgRef}
          viewBox={`0 0 ${mapWidth} ${height}`}
          className="w-full h-auto rounded-lg bg-[#030816] border border-white/10 touch-pan-y"
          role="img"
          aria-label={`${yLabel} geographic distribution map`}
          onMouseLeave={() => setHoverGeoIdx(null)}
        >
          {/* Lat/Lon graticule */}
          {[-60, -30, 0, 30, 60].map((lat) => (
            <g key={`lat-${lat}`}>
              <line
                x1={0}
                y1={projectLat(lat)}
                x2={mapWidth}
                y2={projectLat(lat)}
                stroke={lat === 0 ? 'rgba(74,184,255,0.22)' : 'rgba(148,163,184,0.12)'}
                strokeDasharray={lat === 0 ? undefined : '3 4'}
              />
              <text x={8} y={projectLat(lat) - 4} fill="#64748b" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                {lat === 0 ? '0° Eq' : `${lat}°`}
              </text>
            </g>
          ))}
          {[-120, -60, 0, 60, 120].map((lon) => (
            <line
              key={`lon-${lon}`}
              x1={projectLon(lon)}
              y1={0}
              x2={projectLon(lon)}
              y2={height}
              stroke="rgba(148,163,184,0.1)"
              strokeDasharray="3 4"
            />
          ))}

          {/* Simplified continent silhouettes */}
          {CONTINENT_PATHS.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="rgba(30, 41, 59, 0.45)"
              stroke="rgba(148, 163, 184, 0.25)"
              strokeWidth="1"
            />
          ))}

          {/* Observation markers */}
          {geoPoints.map((pt, i) => {
            const cx = projectLon(pt.lon);
            const cy = projectLat(pt.lat);
            const ratio = (pt.value - minGeo) / geoSpan;
            const r = 4 + ratio * 7;
            const fill =
              ratio > 0.72 ? '#f59e0b' : ratio > 0.4 ? '#30e8c0' : '#4ab8ff';
            const active = hoverGeoIdx === i;
            return (
              <circle
                key={`${pt.label}-${i}`}
                cx={cx}
                cy={cy}
                r={active ? r + 2.5 : r}
                fill={fill}
                fillOpacity={active ? 0.95 : 0.72}
                stroke="#020512"
                strokeWidth="1.2"
                tabIndex={0}
                className="cursor-crosshair focus:outline-none"
                aria-label={`${pt.label}: ${formatSciValue(pt.value)} ${pt.unit}`}
                onMouseEnter={() => setHoverGeoIdx(i)}
                onClick={() => setHoverGeoIdx(i)}
                onPointerDown={() => setHoverGeoIdx(i)}
                onFocus={() => setHoverGeoIdx(i)}
              />
            );
          })}
        </svg>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
          <span>
            Scale ({geoPoints[0]?.unit || yUnit}): Min {formatSciValue(minGeo)} · Max{' '}
            {formatSciValue(maxGeo)}
          </span>
          <span className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#4ab8ff]" /> Lower
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#30e8c0]" /> Mid
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]" /> Higher
            </span>
          </span>
        </div>
      </div>
    );
  }

  if (chartType === 'histogram') {
    if (histogramBins.length === 0) {
      return (
        <div
          ref={containerRef}
          style={{ minHeight: height }}
          className="w-full rounded-xl border border-white/10 bg-[#040a18]/80 flex items-center justify-center p-6 text-sm text-slate-400"
        >
          At least one numeric observation is required to construct histogram bins.
        </div>
      );
    }

    const maxCount = Math.max(...histogramBins.map((b) => b.count), 1);
    const yTicks = Array.from({ length: 5 }, (_, i) => {
      const ratio = i / 4;
      const val = (1 - ratio) * maxCount;
      return { y: pad.top + ratio * plotH, val };
    });
    const activeBin = hoverIdx !== null && histogramBins[hoverIdx] ? histogramBins[hoverIdx] : null;
    const binW = plotW / histogramBins.length;

    return (
      <div ref={containerRef} className="w-full select-none space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums min-h-[24px]">
          <span className="text-slate-300">
            Frequency Distribution of {yLabel} {yUnit ? `(${yUnit})` : ''} ({histogramBins.length} bins)
          </span>
          {activeBin ? (
            <span className="text-[#4ab8ff]">
              Range {activeBin.label} {yUnit}: {activeBin.count} obs ({activeBin.frequencyPct}%)
            </span>
          ) : (
            <span className="text-slate-500">Tap or hover any bin to inspect observation count</span>
          )}
        </div>

        <svg
          ref={assignSvgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto rounded-lg bg-[#040a18]/80 border border-white/10 touch-pan-y"
          role="img"
          aria-label={`${yLabel} distribution histogram`}
          onPointerDown={(e) => inspectSeriesAtClientX(e.clientX, histogramBins.length)}
          onPointerMove={(e) => inspectSeriesAtClientX(e.clientX, histogramBins.length)}
          onTouchStart={(e) => {
            if (e.touches[0]) inspectSeriesAtClientX(e.touches[0].clientX, histogramBins.length);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) inspectSeriesAtClientX(e.touches[0].clientX, histogramBins.length);
          }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {yTicks.map((t, idx) => (
            <g key={idx}>
              <line
                x1={pad.left}
                y1={t.y}
                x2={width - pad.right}
                y2={t.y}
                stroke="rgba(148,163,184,0.14)"
                strokeDasharray="3 4"
              />
              <text
                x={pad.left - 8}
                y={t.y + 4}
                textAnchor="end"
                fill="#94a3b8"
                fontSize="11"
                fontFamily="JetBrains Mono, monospace"
              >
                {Math.round(t.val)}
              </text>
            </g>
          ))}

          {histogramBins.map((bin, i) => {
            const barH = (bin.count / maxCount) * plotH;
            const bx = pad.left + i * binW + 2;
            const bw = Math.max(4, binW - 4);
            const by = pad.top + plotH - barH;
            return (
              <g key={bin.index}>
                <rect
                  x={bx}
                  y={by}
                  width={bw}
                  height={Math.max(1, barH)}
                  fill="#4ab8ff"
                  fillOpacity={hoverIdx === i ? 0.95 : 0.65}
                  rx="2"
                  tabIndex={0}
                  onMouseEnter={() => setHoverIdx(i)}
                  onFocus={() => setHoverIdx(i)}
                />
                {(histogramBins.length <= 8 || i % 2 === 0) && (
                  <text
                    x={bx + bw / 2}
                    y={height - 20}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {bin.label}
                  </text>
                )}
              </g>
            );
          })}

          <text
            x={pad.left + plotW / 2}
            y={height - 4}
            textAnchor="middle"
            fill="#64748b"
            fontSize="10.5"
          >
            {yLabel} {yUnit ? `(${yUnit})` : ''} Bins · Y-axis: Observation Count
          </text>
        </svg>
      </div>
    );
  }

  if (!points.length || !seriesGeom) {
    return (
      <div
        ref={containerRef}
        style={{ minHeight: height }}
        className="w-full rounded-xl border border-white/10 bg-[#040a18]/80 flex items-center justify-center p-6 text-sm text-slate-400"
      >
        No observations match the active filters.
      </div>
    );
  }

  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const activeSec =
    hoverIdx !== null &&
    seriesGeom.validSecondary &&
    secondaryPoints &&
    secondaryPoints[hoverIdx] &&
    Number.isFinite(secondaryPoints[hoverIdx].y)
      ? secondaryPoints[hoverIdx]
      : null;
  const activeAnomaly = hoverIdx !== null ? anomalyByIndex.get(hoverIdx) : undefined;

  return (
    <div ref={containerRef} className="w-full select-none space-y-2">
      {/* Legend & Live Telemetry HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums min-h-[24px]">
        <div className="flex flex-wrap items-center gap-4 text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-[2px] bg-[#4ab8ff]" />
            <span>
              {yLabel}
              {seriesGeom.validSecondary && normalizeComparison
                ? ' (0–100% normalized)'
                : yUnit
                  ? ` (${yUnit})`
                  : ''}
            </span>
          </span>
          {seriesGeom.validSecondary && secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-[2px] border-t-2 border-dashed border-[#e8b84b]" />
              <span>
                {secondaryLabel}
                {normalizeComparison ? ' (0–100% normalized)' : secondaryUnit ? ` (${secondaryUnit})` : ''}
              </span>
            </span>
          )}
          {seriesGeom.trendCoords && (
            <span className="inline-flex items-center gap-1.5 text-[#30e8c0]">
              <span className="w-3 h-[2px] border-t-2 border-dashed border-[#30e8c0]" />
              OLS Trend
            </span>
          )}
          {showAnomalies && stats && stats.anomalies.length > 0 && !seriesGeom.validSecondary && (
            <span className="inline-flex items-center gap-1.5 text-[#f59e0b]">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-[#f59e0b]" />
              Anomalies ({stats.anomalies.length})
            </span>
          )}
        </div>

        {activePoint ? (
          <div className="text-[#f0ead8] flex flex-wrap items-center gap-3">
            <span className="text-slate-400">{activePoint.label || activePoint.x}</span>
            <span className="text-[#4ab8ff]">
              {formatSciValue(activePoint.y)}
              {yUnit ? ` ${yUnit}` : ''}
            </span>
            {activeSec && (
              <span className="text-[#e8b84b]">
                {formatSciValue(activeSec.y)}
                {secondaryUnit ? ` ${secondaryUnit}` : ''}
              </span>
            )}
            {activeAnomaly && <span className="text-[#f59e0b]">[{activeAnomaly.reason}]</span>}
          </div>
        ) : (
          <span className="text-slate-500">Hover or tap chart points to inspect values</span>
        )}
      </div>

      {/* Main SVG Viewport */}
      <svg
        ref={assignSvgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible rounded-lg bg-[#040a18]/80 border border-white/10 cursor-crosshair touch-pan-y"
        role="img"
        aria-label={`${yLabel} ${chartType} chart`}
        onPointerDown={(e) => inspectSeriesAtClientX(e.clientX, points.length)}
        onPointerMove={(e) => inspectSeriesAtClientX(e.clientX, points.length)}
        onTouchStart={(e) => {
          if (e.touches[0]) inspectSeriesAtClientX(e.touches[0].clientX, points.length);
        }}
        onTouchMove={(e) => {
          if (e.touches[0]) inspectSeriesAtClientX(e.touches[0].clientX, points.length);
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="studio-area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4ab8ff" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#4ab8ff" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines + Y labels */}
        {seriesGeom.yTicks.map((t, idx) => (
          <g key={idx}>
            <line
              x1={pad.left}
              y1={t.y}
              x2={width - pad.right}
              y2={t.y}
              stroke="rgba(148,163,184,0.14)"
              strokeDasharray="3 4"
            />
            <text
              x={pad.left - 8}
              y={t.y + 4}
              textAnchor="end"
              fill="#94a3b8"
              fontSize="11"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatSciValue(t.val, Math.abs(t.val) < 10 ? 2 : 1)}
            </text>
          </g>
        ))}

        {/* Y axis unit label */}
        <text
          x={14}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          fill="#64748b"
          fontSize="10"
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
          fontFamily="JetBrains Mono, monospace"
        >
          {seriesGeom.validSecondary && normalizeComparison ? 'Normalized 0–100%' : yUnit || yLabel}
        </text>

        {/* X ticks */}
        {seriesGeom.xTicks.map((t) => (
          <text
            key={t.i}
            x={t.x}
            y={height - 22}
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {t.label.length > 12 ? t.label.slice(0, 12) : t.label}
          </text>
        ))}

        {/* X Axis caption */}
        <text
          x={pad.left + plotW / 2}
          y={height - 5}
          textAnchor="middle"
          fill="#64748b"
          fontSize="10.5"
        >
          {xLabel}
        </text>

        {/* Chart geometries */}
        {chartType === 'bar' &&
          seriesGeom.ySeries.map((v, i) => {
            const barW = Math.max(2, Math.min(28, (plotW / seriesGeom.ySeries.length) * 0.68));
            const cx = seriesGeom.xAt(i, seriesGeom.ySeries.length);
            const yTop = seriesGeom.yAt(v);
            const yBase = pad.top + plotH;
            const isAnom = showAnomalies && anomalyIndexSet.has(i);
            return (
              <rect
                key={i}
                x={cx - barW / 2}
                y={Math.min(yTop, yBase)}
                width={barW}
                height={Math.max(1, Math.abs(yBase - yTop))}
                fill={isAnom ? '#f59e0b' : '#4ab8ff'}
                fillOpacity={hoverIdx === i ? 0.95 : 0.72}
                rx="2"
              />
            );
          })}

        {chartType === 'scatter' &&
          seriesGeom.ySeries.map((v, i) => {
            if (!Number.isFinite(v)) return null;
            const cx = seriesGeom.xAt(i, seriesGeom.ySeries.length);
            const cy = seriesGeom.yAt(v);
            const isAnom = showAnomalies && anomalyIndexSet.has(i);
            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={hoverIdx === i ? 6 : isAnom ? 5 : 3.8}
                fill={isAnom ? '#f59e0b' : '#4ab8ff'}
                fillOpacity={0.85}
                stroke="#020512"
                strokeWidth="1.2"
              />
            );
          })}

        {(chartType === 'line' || chartType === 'area' || chartType === 'comparison') && (
          <>
            {chartType === 'area' && <path d={seriesGeom.areaD} fill="url(#studio-area-grad)" />}
            <path
              d={seriesGeom.pathD}
              fill="none"
              stroke="#4ab8ff"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Comparison secondary curve */}
        {seriesGeom.validSecondary &&
          seriesGeom.secSegments.map((segD, idx) => (
            <path
              key={idx}
              d={segD}
              fill="none"
              stroke="#e8b84b"
              strokeWidth="2"
              strokeDasharray="6 4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}

        {/* Optional OLS trendline */}
        {seriesGeom.trendCoords && (
          <line
            x1={seriesGeom.trendCoords.x1}
            y1={seriesGeom.trendCoords.y1}
            x2={seriesGeom.trendCoords.x2}
            y2={seriesGeom.trendCoords.y2}
            stroke="#30e8c0"
            strokeWidth="1.8"
            strokeDasharray="6 4"
          />
        )}

        {/* Flagged anomaly markers on line / area */}
        {showAnomalies &&
          (chartType === 'line' || chartType === 'area') &&
          stats?.anomalies.map((anom) => {
            const v = seriesGeom.ySeries[anom.index];
            if (v === undefined || !Number.isFinite(v)) return null;
            return (
              <circle
                key={`anom-${anom.index}`}
                cx={seriesGeom.xAt(anom.index, seriesGeom.ySeries.length)}
                cy={seriesGeom.yAt(v)}
                r="5.5"
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2"
              />
            );
          })}

        {/* Hover crosshair */}
        {hoverIdx !== null && seriesGeom.ySeries[hoverIdx] !== undefined && Number.isFinite(seriesGeom.ySeries[hoverIdx]) && (
          <g>
            <line
              x1={seriesGeom.xAt(hoverIdx, seriesGeom.ySeries.length)}
              y1={pad.top}
              x2={seriesGeom.xAt(hoverIdx, seriesGeom.ySeries.length)}
              y2={pad.top + plotH}
              stroke="rgba(240,234,216,0.3)"
              strokeDasharray="3 3"
            />
            <circle
              cx={seriesGeom.xAt(hoverIdx, seriesGeom.ySeries.length)}
              cy={seriesGeom.yAt(seriesGeom.ySeries[hoverIdx])}
              r="4.5"
              fill="#4ab8ff"
              stroke="#020512"
              strokeWidth="2"
            />
          </g>
        )}

        {/* Interactive hit zones */}
        {points.map((_, i) => {
          const segW = Math.max(4, plotW / Math.max(1, points.length - 1));
          const cx = seriesGeom.xAt(i, points.length);
          return (
            <rect
              key={`hit-${i}`}
              x={cx - segW / 2}
              y={pad.top}
              width={segW}
              height={plotH}
              fill="transparent"
              tabIndex={points.length <= 80 ? 0 : undefined}
              onMouseEnter={() => setHoverIdx(i)}
              onFocus={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>
    </div>
  );
};
export default DataStudioChart;
