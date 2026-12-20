import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

export interface ChartExplanationContent {
  whatAmILookingAt: string;
  whatMeasurementMeans: string;
  patternVisible: string;
  whyItMatters: string;
  limitations: string;
  dataSource: string;
}

interface ChartExplanationCardProps {
  title?: string;
  content: ChartExplanationContent;
  defaultOpen?: boolean;
  onAskFollowUp?: () => void;
}

const ITEMS: Array<{ key: keyof ChartExplanationContent; label: string }> = [
  { key: 'whatAmILookingAt', label: '1. What am I looking at?' },
  { key: 'whatMeasurementMeans', label: '2. What does the measurement mean?' },
  { key: 'patternVisible', label: '3. What pattern is visible?' },
  { key: 'whyItMatters', label: '4. Why might it matter?' },
  { key: 'limitations', label: '5. What are the limitations?' },
  { key: 'dataSource', label: '6. Where did the data come from?' },
];

export const ChartExplanationCard: React.FC<ChartExplanationCardProps> = ({
  title = 'Understand This Chart',
  content,
  defaultOpen = true,
  onAskFollowUp,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <aside
      aria-label={title}
      className="rounded-xl border border-[#30e8c0]/25 bg-[#041022]/85 overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/8">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#f0ead8] hover:text-[#30e8c0] transition-colors cursor-pointer"
        >
          <BookOpen className="w-4 h-4 text-[#30e8c0]" />
          <span>{title}</span>
          {open ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {onAskFollowUp && (
          <button
            type="button"
            onClick={onAskFollowUp}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#30e8c0]/15 hover:bg-[#30e8c0]/25 border border-[#30e8c0]/40 text-xs font-medium text-[#30e8c0] transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Ask AI Science follow-up
          </button>
        )}
      </div>

      {open && (
        <dl className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-4 p-4 text-xs leading-relaxed">
          {ITEMS.map(({ key, label }) => (
            <div key={key} className="space-y-1">
              <dt className="font-semibold text-[#30e8c0]/95">{label}</dt>
              <dd className="text-slate-300">{content[key]}</dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  );
};

export default ChartExplanationCard;
