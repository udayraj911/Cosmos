import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import type { SeriesPoint } from '../types/science';
import { formatSciValue } from '../utils/datasetStats';

interface DataChartProps {
  points: SeriesPoint[];
  xLabel: string;
  yLabel: string;
  yUnit?: string;
  color?: string;
  chartType?: 'line' | 'bar';
  height?: number;
  secondaryPoints?: SeriesPoint[];
  secondaryLabel?: string;
  secondaryUnit?: string;
  secondaryColor?: string;
  normalizeComparison?: boolean;
  emptyMessage?: string;
}

export const DataChart: React.FC<DataChartProps> = ({
  points,
  xLabel,
  yLabel,
  yUnit = '',
  color = '#4ab8ff',
  chartType = 'line',
  height = 280,
  secondaryPoints,
  secondaryLabel,
  secondaryUnit = '',
  secondaryColor = '#e8b84b',
  normalizeComparison = false,
  emptyMessage = 'No data points available for this selection.',
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(760);
  const containerRef = useRef<HTMLDivElement>(null);
  const svgElRef = useRef<SVGSVGElement>(null);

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
  const width = isCompact ? 460 : 760;
  const pad = isCompact
    ? { top: 24, right: 16, bottom: 44, left: 48 }
    : { top: 24, right: 24, bottom: 44, left: 60 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const computed = useMemo(() => {
    if (!points.length) return null;

    const primaryVals = points.map((p) => p.y);
    const hasSecondary = Boolean(secondaryPoints && secondaryPoints.length > 0);

    const norm = (vals: number[]) => {
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const span = max - min || 1;
      return vals.map((v) => ((v - min) / span) * 100);
    };

    const ySeries = normalizeComparison && hasSecondary ? norm(primaryVals) : primaryVals;
    const secSeries =
      hasSecondary && secondaryPoints
        ? normalizeComparison
          ? norm(secondaryPoints.map((p) => p.y))
          : secondaryPoints.map((p) => p.y)
        : [];

    const allVals = hasSecondary ? [...ySeries, ...secSeries] : ySeries;
    let minVal = Math.min(...allVals);
    let maxVal = Math.max(...allVals);
    if (chartType === 'bar' && minVal > 0 && !normalizeComparison) {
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
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i, ySeries.length).toFixed(1)} ${yAt(v).toFixed(1)}`)
      .join(' ');

    const areaD = `${pathD} L ${xAt(ySeries.length - 1, ySeries.length).toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${pad.left.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`;

    const secPathD = secSeries.length
      ? secSeries
          .map((v, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i, secSeries.length).toFixed(1)} ${yAt(v).toFixed(1)}`)
          .join(' ')
      : '';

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
      secPathD,
      yTicks,
      xTicks,
      xAt,
      yAt,
      hasSecondary,
      paddedMin,
      paddedMax,
    };
  }, [points, secondaryPoints, normalizeComparison, chartType, plotH, plotW, pad.left, pad.top, isCompact]);

  const inspectAtClientX = useCallback(
    (clientX: number) => {
      const svg = svgElRef.current;
      if (!svg || points.length === 0) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * width;
      const clamped = Math.max(pad.left, Math.min(width - pad.right, svgX));
      const ratio = plotW > 0 ? (clamped - pad.left) / plotW : 0;
      const idx =
        points.length <= 1
          ? 0
          : Math.max(0, Math.min(points.length - 1, Math.round(ratio * (points.length - 1))));
      setHoverIdx(idx);
    },
    [points.length, width, pad.left, pad.right, plotW],
  );

  if (!points.length || !computed) {
    return (
      <div
        ref={containerRef}
        style={{ minHeight: height }}
        className="w-full rounded-xl border border-white/10 bg-[#070d20]/60 flex items-center justify-center p-6 text-sm text-slate-400"
      >
        {emptyMessage}
      </div>
    );
  }

  const gradId = `chart-grad-${color.replace(/[^a-zA-Z0-9]/g, '')}`;
  const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const activeSec =
    hoverIdx !== null && secondaryPoints && secondaryPoints[hoverIdx]
      ? secondaryPoints[hoverIdx]
      : null;

  return (
    <div ref={containerRef} className="w-full select-none">
      {/* Legend & Live Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-2 text-xs font-mono tabular-nums min-h-[24px]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-[2px]" style={{ backgroundColor: color }} />
            <span>
              {yLabel}
              {normalizeComparison && computed.hasSecondary ? ' (0–100 norm)' : yUnit ? ` (${yUnit})` : ''}
            </span>
          </span>
          {computed.hasSecondary && secondaryLabel && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-[2px] border-t-2 border-dashed" style={{ borderColor: secondaryColor }} />
              <span>
                {secondaryLabel}
                {normalizeComparison ? ' (0–100 norm)' : secondaryUnit ? ` (${secondaryUnit})` : ''}
              </span>
            </span>
          )}
        </div>

        {activePoint ? (
          <div className="text-[#f0ead8] flex flex-wrap items-center gap-3">
            <span className="text-slate-400">{activePoint.x}</span>
            <span style={{ color }}>
              {formatSciValue(activePoint.y)}
              {yUnit ? ` ${yUnit}` : ''}
            </span>
            {activeSec && (
              <span style={{ color: secondaryColor }}>
                {formatSciValue(activeSec.y)}
                {secondaryUnit ? ` ${secondaryUnit}` : ''}
              </span>
            )}
          </div>
        ) : (
          <span className="text-slate-500">Hover or tap chart to inspect values</span>
        )}
      </div>

      {/* Responsive SVG Plot */}
      <svg
        ref={svgElRef}
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto overflow-visible rounded-lg bg-[#050a18]/75 border border-white/8 touch-pan-y"
        role="img"
        aria-label={`${yLabel} chart`}
        onPointerDown={(e) => inspectAtClientX(e.clientX)}
        onPointerMove={(e) => inspectAtClientX(e.clientX)}
        onTouchStart={(e) => {
          if (e.touches[0]) inspectAtClientX(e.touches[0].clientX);
        }}
        onTouchMove={(e) => {
          if (e.touches[0]) inspectAtClientX(e.touches[0].clientX);
        }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines + Y labels */}
        {computed.yTicks.map((t, idx) => (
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

        {/* X ticks */}
        {computed.xTicks.map((t) => (
          <text
            key={t.i}
            x={t.x}
            y={height - 18}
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
          y={height - 3}
          textAnchor="middle"
          fill="#64748b"
          fontSize="10.5"
          fontFamily="Exo 2, sans-serif"
        >
          {xLabel}
        </text>

        {/* Bars or Line + Area */}
        {chartType === 'bar' ? (
          computed.ySeries.map((v, i) => {
            const barW = Math.max(2, Math.min(28, (plotW / computed.ySeries.length) * 0.68));
            const cx = computed.xAt(i, computed.ySeries.length);
            const yTop = computed.yAt(v);
            const yBase = pad.top + plotH;
            return (
              <rect
                key={i}
                x={cx - barW / 2}
                y={Math.min(yTop, yBase)}
                width={barW}
                height={Math.max(1, Math.abs(yBase - yTop))}
                fill={color}
                fillOpacity={hoverIdx === i ? 0.95 : 0.68}
                rx="2"
              />
            );
          })
        ) : (
          <>
            <path d={computed.areaD} fill={`url(#${gradId})`} />
            <path
              d={computed.pathD}
              fill="none"
              stroke={color}
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </>
        )}

        {/* Secondary comparison curve */}
        {computed.hasSecondary && computed.secPathD && (
          <path
            d={computed.secPathD}
            fill="none"
            stroke={secondaryColor}
            strokeWidth="2"
            strokeDasharray="6 4"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {/* Crosshair + Active marker */}
        {hoverIdx !== null && computed.ySeries[hoverIdx] !== undefined && (
          <g>
            <line
              x1={computed.xAt(hoverIdx, computed.ySeries.length)}
              y1={pad.top}
              x2={computed.xAt(hoverIdx, computed.ySeries.length)}
              y2={pad.top + plotH}
              stroke="rgba(240,234,216,0.28)"
              strokeDasharray="3 3"
            />
            <circle
              cx={computed.xAt(hoverIdx, computed.ySeries.length)}
              cy={computed.yAt(computed.ySeries[hoverIdx])}
              r="4.5"
              fill={color}
              stroke="#020512"
              strokeWidth="2"
            />
          </g>
        )}

        {/* Invisible hit targets for snapping */}
        {points.map((_, i) => {
          const segW = plotW / Math.max(1, points.length - 1);
          const cx = computed.xAt(i, points.length);
          return (
            <rect
              key={`hit-${i}`}
              x={cx - segW / 2}
              y={pad.top}
              width={segW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
            />
          );
        })}
      </svg>
    </div>
  );
};
export default DataChart;
