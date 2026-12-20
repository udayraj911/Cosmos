import React from 'react';
import { Shield, FileText, Globe } from 'lucide-react';
import type { AppView } from '../types/science';
import { LEGAL_ENTITY_NAME, PRIVACY_POLICY_VERSION } from '../lib/legal';

interface SiteFooterProps {
  onNavigate: (view: AppView) => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ onNavigate }) => {
  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    view: AppView,
  ) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="relative z-10 mt-12 border-t border-white/10 bg-[#020512]/90 backdrop-blur-md text-slate-400 pb-24 md:pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-display font-bold tracking-[0.2em] uppercase text-white">
              <Globe className="w-4 h-4 text-[#30e8c0]" aria-hidden="true" />
              <span>COSMOS Scientific Explorer</span>
            </div>
            <p className="text-xs text-slate-400 max-w-xl leading-relaxed">
              Educational science exploration platform powered by public datasets from NASA, NOAA,
              Open-Meteo, USGS, and Caltech. Not an emergency alert or official warning system.
            </p>
          </div>

          <nav aria-label="Legal navigation" className="flex flex-wrap items-center gap-3 text-xs">
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkClick(e, 'privacy-policy')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] text-slate-200 hover:text-[#30e8c0] hover:border-[#30e8c0]/40 transition-colors"
            >
              <Shield className="w-3.5 h-3.5 text-[#30e8c0]" aria-hidden="true" />
              <span>Privacy Policy</span>
            </a>
            <a
              href="/terms-and-conditions"
              onClick={(e) => handleLinkClick(e, 'terms-and-conditions')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/[0.03] text-slate-200 hover:text-[#4ab8ff] hover:border-[#4ab8ff]/40 transition-colors"
            >
              <FileText className="w-3.5 h-3.5 text-[#4ab8ff]" aria-hidden="true" />
              <span>Terms &amp; Conditions</span>
            </a>
          </nav>
        </div>

        <div className="pt-4 border-t border-white/5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] font-mono text-slate-500">
          <span>
            Operator: {LEGAL_ENTITY_NAME} • No advertising cookies or third-party trackers used.
          </span>
          <span>Legal Draft v{PRIVACY_POLICY_VERSION} — Pending legal review</span>
        </div>
      </div>
    </footer>
  );
};
