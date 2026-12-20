import React, { useState } from 'react';
import { Menu, Search, UserCheck, X } from 'lucide-react';
import type { AppView } from '../types/science';

interface PlatformNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onOpenSearch: () => void;
  onOpenWelcome: () => void;
}

const NAV_ITEMS: Array<{ id: string; label: string; view: AppView }> = [
  { id: 'worlds', label: 'Worlds', view: 'hub' },
  { id: 'explorer', label: 'Explorer', view: 'explorer' },
  { id: 'universe', label: 'Universe', view: 'game' },
  { id: 'builder', label: 'Builder', view: 'builder' },
  { id: 'earth-lab', label: 'Earth Lab', view: 'earth-lab' },
  { id: 'space-lab', label: 'Space Lab', view: 'space-lab' },
  { id: 'data-studio', label: 'Data Studio', view: 'data-studio' },
  { id: 'science-library', label: 'Library', view: 'science-library' },
  { id: 'ai-science', label: 'AI Science', view: 'ai-science' },
];

export const PlatformNav: React.FC<PlatformNavProps> = ({
  activeView,
  onNavigate,
  onOpenSearch,
  onOpenWelcome,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (view: AppView) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-[900] w-full bg-[#020512]/90 backdrop-blur-xl border-b border-white/10 pt-safe">
      <div className="max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 h-12 [@media(max-height:520px)]:h-11 sm:h-14 lg:h-16 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6">
        {/* Zone 1: Single-line wordmark returns to Explore Worlds */}
        <button
          type="button"
          onClick={() => handleSelect('hub')}
          className="font-display font-black text-base sm:text-lg tracking-[0.2em] text-[#f0ead8] hover:text-[#4ab8ff] transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px] flex items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ab8ff]"
        >
          COSMOS
        </button>

        {/* Zone 2A: Compact Tablet Horizontal Strip (md to <xl when height allows) */}
        <nav
          aria-label="Quick tablet navigation"
          className="hidden md:flex xl:hidden items-center gap-3 overflow-x-auto scrollbar-hide min-w-0 px-2"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.view;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.view)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 min-h-[40px] text-xs font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ab8ff] ${
                  isActive ? 'text-[#f0ead8]' : 'text-slate-400 hover:text-[#f0ead8]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#4ab8ff]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 2B: Full Desktop Single-Line Navigation (xl+) */}
        <nav
          aria-label="Primary navigation"
          className="hidden xl:flex items-center gap-4 2xl:gap-5"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.view;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.view)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1.5 text-[13px] font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4ab8ff] ${
                  isActive
                    ? 'text-[#f0ead8]'
                    : 'text-slate-400 hover:text-[#f0ead8]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-0 right-0 -bottom-[2px] h-[2px] bg-[#4ab8ff]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Search + Account + Mobile/Tablet Drawer Trigger */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search scientific catalog"
            className="hidden sm:inline-flex items-center gap-2 min-h-[40px] px-3 sm:px-4 rounded-lg bg-[#4ab8ff]/12 hover:bg-[#4ab8ff]/22 border border-[#4ab8ff]/35 text-[#f0ead8] text-xs font-medium tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ab8ff]"
          >
            <Search className="w-3.5 h-3.5 text-[#4ab8ff]" aria-hidden="true" />
            <span className="hidden lg:inline">Search</span>
          </button>

          <button
            type="button"
            onClick={onOpenWelcome}
            aria-label="Account and Gateway settings"
            className="hidden md:inline-flex xl:hidden items-center justify-center min-h-[40px] min-w-[40px] px-2.5 rounded-lg border border-white/15 bg-white/[0.03] hover:border-[#30e8c0]/50 text-[#30e8c0] transition-colors cursor-pointer"
          >
            <UserCheck className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="xl:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] w-11 h-11 rounded-lg border border-white/15 text-[#f0ead8] hover:border-[#4ab8ff]/50 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile / Tablet Navigation Drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="xl:hidden border-t border-white/10 bg-[#020512]/96 backdrop-blur-xl px-4 py-3 max-h-[calc(100dvh-3.5rem)] overflow-y-auto pb-safe"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.view;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.view)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium transition-colors flex items-center justify-between cursor-pointer ${
                    isActive
                      ? 'bg-[#4ab8ff]/15 text-[#f0ead8] border border-[#4ab8ff]/35'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white border border-white/5'
                  }`}
                >
                  <span>{item.label}</span>
                  {isActive && <span className="text-xs text-[#4ab8ff]">Current</span>}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenWelcome();
              }}
              className="w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-slate-200 border border-white/10 bg-white/[0.03] flex items-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4 text-[#30e8c0]" aria-hidden="true" />
              Account &amp; Gateway
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenSearch();
              }}
              className="sm:hidden w-full min-h-[44px] px-3 rounded-lg text-left text-sm font-medium text-[#4ab8ff] border border-[#4ab8ff]/25 bg-[#4ab8ff]/10 flex items-center gap-2 cursor-pointer"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              Search Catalog
            </button>
          </div>
        </nav>
      )}
    </header>
  );
};
export default PlatformNav;
