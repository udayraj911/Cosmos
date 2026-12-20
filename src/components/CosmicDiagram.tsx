import React, { useMemo } from 'react';
import type { CosmicDiagramSpec } from '../types';
import {
  sanitizeSvgToNode,
  svgAttrToReactProp,
  type SafeSvgNode,
} from '../utils/safeSvg';

function isSafeColorLiteral(color: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : '#30e8c0';
}

export const CosmicDiagram: React.FC<{ diagram: CosmicDiagramSpec }> = ({ diagram }) => {
  if (diagram.kind === 'earth') {
    return (
      <svg
        viewBox="0 0 160 120"
        className="w-full h-24 bg-slate-900/80 border border-[#2266ff]/40 rounded mt-2"
        role="img"
        aria-label="Schematic diagram of Earth"
      >
        <defs>
          <filter id="cosmos-earth-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle cx="80" cy="60" r="28" fill="#2266ff" filter="url(#cosmos-earth-glow)" />
        <path d="M 62 50 Q 75 42 78 55 Q 65 65 62 50 Z" fill="#15803d" />
        <path d="M 85 58 Q 95 48 98 62 Q 88 74 85 58 Z" fill="#15803d" />
        <path d="M 70 72 Q 80 82 82 72 Q 72 65 70 72 Z" fill="#15803d" />
        <ellipse cx="76" cy="52" rx="14" ry="4" fill="#ffffff" opacity="0.55" />
        <ellipse cx="88" cy="68" rx="10" ry="3" fill="#ffffff" opacity="0.55" />
        <text x="5" y="15" fill="#e8b84b" fontSize="6" fontFamily="monospace">
          HOMELAND SENSOR: EARTH DETECTED
        </text>
        <text x="5" y="112" fill="#e2e8f0" fontSize="6" fontFamily="monospace">
          HABITATION CLASS: SUSTAINED BIOMINERALS
        </text>
      </svg>
    );
  }

  if (diagram.kind === 'planet') {
    const safeColor = isSafeColorLiteral(diagram.color);
    const safeName = String(diagram.name).slice(0, 28);
    return (
      <svg
        viewBox="0 0 160 120"
        className="w-full h-24 bg-slate-900/80 border border-teal/20 rounded mt-2"
        role="img"
        aria-label={`Schematic diagram of ${safeName}`}
      >
        <circle cx="80" cy="60" r="10" fill="#ffa500" />
        <circle cx="80" cy="60" r="35" fill="none" stroke="rgba(74,184,255,0.25)" strokeDasharray="2 2" />
        <circle cx="110" cy="38" r="4" fill={safeColor} />
        <line x1="80" y1="60" x2="110" y2="38" stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" />
        <text x="5" y="15" fill="#e8b84b" fontSize="6" fontFamily="monospace">
          {`SCHEMATIC DIAGRAM: ${safeName.toUpperCase()}`}
        </text>
        <text x="116" y="38" fill="#b5b5b5" fontSize="6" fontFamily="monospace">
          {safeName}
        </text>
        <text x="5" y="112" fill="#b5b5b5" fontSize="6" fontFamily="monospace">
          {`ORBIT TIER: ${diagram.distanceLy.toFixed(1)}ly | SIZE: ${diagram.size.toFixed(2)}r`}
        </text>
      </svg>
    );
  }

  if (diagram.kind === 'black-hole') {
    return (
      <svg
        viewBox="0 0 160 120"
        className="w-full h-24 bg-slate-900/80 border border-purple-500/40 rounded mt-2"
        role="img"
        aria-label="Schematic diagram of black hole singularity"
      >
        <circle
          cx="80"
          cy="60"
          r="28"
          fill="none"
          stroke="rgba(123,44,191,0.35)"
          strokeWidth="6"
          strokeDasharray="4 2"
        />
        <circle cx="80" cy="60" r="14" fill="#020204" stroke="#7b2cbf" strokeWidth="2.5" />
        <text x="5" y="15" fill="#f87171" fontSize="6" fontFamily="monospace">
          SINGULARITY ACTIVE: EVENT HORIZON DETECTED
        </text>
        <text x="5" y="112" fill="#b5b5b5" fontSize="6" fontFamily="monospace">
          CURVATURE INDEX: INFINITE | DRAG INDUCTION G-FORCE
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 160 120"
      className="w-full h-24 bg-slate-900/80 border border-indigo-500/40 rounded mt-2"
      role="img"
      aria-label="Schematic diagram of Einstein-Rosen wormhole"
    >
      <ellipse cx="80" cy="40" rx="30" ry="8" fill="none" stroke="#7733ff" strokeWidth="1.5" strokeDasharray="3 1" />
      <ellipse cx="80" cy="80" rx="30" ry="8" fill="none" stroke="#7733ff" strokeWidth="1.5" strokeDasharray="3 1" />
      <line x1="50" y1="40" x2="50" y2="80" stroke="#7733ff" />
      <line x1="110" y1="40" x2="110" y2="80" stroke="#7733ff" />
      <line x1="80" y1="48" x2="80" y2="72" stroke="#7733ff" strokeWidth="1" />
      <text x="5" y="15" fill="#818cf8" fontSize="6" fontFamily="monospace">
        EINSTEIN-ROSEN PORTAL ACTIVATED
      </text>
      <text x="5" y="112" fill="#b5b5b5" fontSize="6" fontFamily="monospace">
        MATTER VELOCITY COUPLING: 450,000 km/s
      </text>
    </svg>
  );
};

function renderSafeNode(node: SafeSvgNode, key: string): React.ReactNode {
  if (node.type === 'text') {
    return node.value;
  }

  const reactProps: Record<string, unknown> = { key };
  for (const [attr, val] of Object.entries(node.attrs)) {
    reactProps[svgAttrToReactProp(attr)] = val;
  }

  const children = node.children.map((child, idx) =>
    renderSafeNode(child, `${key}-${idx}`),
  );

  return React.createElement(node.tag, reactProps, children.length > 0 ? children : undefined);
}

/**
 * Renders untrusted SVG markup safely by sanitizing with DOMPurify and reconstructing
 * approved SVG elements strictly through React (no dangerouslySetInnerHTML).
 */
export const SafeSvgDiagram: React.FC<{ svg: string }> = ({ svg }) => {
  const safeAst = useMemo(() => sanitizeSvgToNode(svg), [svg]);
  if (!safeAst) return null;
  return <>{renderSafeNode(safeAst, 'safe-svg-root')}</>;
};
