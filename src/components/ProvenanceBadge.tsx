import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { DataProvenance } from '../types/science';

interface ProvenanceBadgeProps {
  provenance: DataProvenance;
}

export const ProvenanceBadge: React.FC<ProvenanceBadgeProps> = ({ provenance }) => {
  const formattedTime = (() => {
    const d = new Date(provenance.fetchedAt);
    if (Number.isNaN(d.getTime())) return provenance.fetchedAt;
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  })();

  const originalTime = (() => {
    const raw = provenance.originalFetchedAt || provenance.fetchedAt;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  })();

  return (
    <div className="pt-3 border-t border-white/10 text-xs text-slate-400 flex flex-col gap-1.5">
      {provenance.stale && (
        <div className="mb-1 rounded-lg border border-[#e8b84b]/35 bg-[#e8b84b]/10 px-3 py-2 text-[11.5px] text-[#f0ead8] leading-relaxed">
          Showing previously retrieved data from <span className="font-mono">{originalTime}</span>.{' '}
          {provenance.staleReason || 'The live upstream source is temporarily unavailable.'}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-slate-300 font-medium">{provenance.sourceName}</span>
        {provenance.units && (
          <>
            <span aria-hidden="true">·</span>
            <span>{provenance.units}</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span className="font-mono tabular-nums">
          {provenance.stale ? `Original ${originalTime}` : `Fetched ${formattedTime}`}
          {provenance.cached && !provenance.stale ? ' (cached)' : ''}
        </span>
        {provenance.sourceUrl && /^https?:\/\//i.test(provenance.sourceUrl) && (
          <>
            <span aria-hidden="true">·</span>
            <a
              href={provenance.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#4ab8ff] hover:text-[#30e8c0] transition-colors"
            >
              Source
              <ExternalLink className="w-3 h-3" />
            </a>
          </>
        )}
      </div>
      {provenance.caveats && (
        <p className="text-[11.5px] text-slate-500 leading-relaxed max-w-4xl">
          {provenance.caveats}
        </p>
      )}
    </div>
  );
};
export default ProvenanceBadge;
