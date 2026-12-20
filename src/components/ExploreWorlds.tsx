import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Atom,
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Gamepad2,
  Globe,
  Orbit,
  Sun,
  UserCheck,
} from 'lucide-react';
import cosmicUniverseFallback from '../assets/images/cosmic_universe_gesture_1797765414791.jpg';
import type { AppView } from '../types/science';
import {
  EXPLORE_WORLDS,
  clampWorldIndex,
  stepWorldIndex,
  type WorldCatalogEntry,
  type WorldId,
} from '../utils/worldsCatalog';

interface ExploreWorldsProps {
  onSelectWorld: (view: AppView) => void;
  onOpenGateway: () => void;
  initialFocusView?: AppView | null;
  userDisplayName?: string | null;
}

type ImageLoadTier = 'local' | 'fallback' | 'broken';

const TOTAL_WORLDS_LABEL = String(EXPLORE_WORLDS.length).padStart(2, '0');

function WorldIcon({ id, className }: { id: WorldId; className?: string }) {
  switch (id) {
    case 'cosmic-explorer':
      return <Compass className={className} aria-hidden="true" />;
    case 'cosmic-universe':
      return <Gamepad2 className={className} aria-hidden="true" />;
    case 'cosmic-builder':
      return <Orbit className={className} aria-hidden="true" />;
    case 'earth-lab':
      return <Globe className={className} aria-hidden="true" />;
    case 'space-lab':
      return <Sun className={className} aria-hidden="true" />;
    case 'data-studio':
      return <BarChart3 className={className} aria-hidden="true" />;
    case 'science-library':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'ai-science':
      return <Atom className={className} aria-hidden="true" />;
  }
}

export const ExploreWorlds: React.FC<ExploreWorldsProps> = ({
  onSelectWorld,
  onOpenGateway,
  initialFocusView,
  userDisplayName,
}) => {
  const initialIdx = initialFocusView
    ? Math.max(
        0,
        EXPLORE_WORLDS.findIndex((w) => w.view === initialFocusView),
      )
    : 0;

  const [activeIndex, setActiveIndex] = useState<number>(initialIdx);
  const [imageTier, setImageTier] = useState<Record<string, ImageLoadTier>>({});
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  const railRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const isPointerDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartScrollRef = useRef(0);
  const scrollRafRef = useRef<number | null>(null);

  const activeWorld: WorldCatalogEntry = EXPLORE_WORLDS[activeIndex] ?? EXPLORE_WORLDS[0];

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const scrollToWorld = useCallback(
    (index: number, behavior?: ScrollBehavior) => {
      const clamped = clampWorldIndex(index);
      setActiveIndex(clamped);
      const card = cardRefs.current[clamped];
      if (card) {
        card.scrollIntoView({
          behavior: behavior ?? (prefersReducedMotion ? 'auto' : 'smooth'),
          inline: 'center',
          block: 'nearest',
        });
      }
    },
    [prefersReducedMotion],
  );

  useEffect(() => {
    if (initialIdx > 0) {
      const id = requestAnimationFrame(() => scrollToWorld(initialIdx, 'auto'));
      return () => cancelAnimationFrame(id);
    }
  }, [initialIdx, scrollToWorld]);

  const handleRailScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const rail = railRef.current;
      if (!rail) return;
      const railRect = rail.getBoundingClientRect();
      const railCenter = railRect.left + railRect.width / 2;

      let closestIdx = 0;
      let closestDist = Number.POSITIVE_INFINITY;

      cardRefs.current.forEach((card, idx) => {
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const cardCenter = rect.left + rect.width / 2;
        const dist = Math.abs(cardCenter - railCenter);
        if (dist < closestDist) {
          closestDist = dist;
          closestIdx = idx;
        }
      });

      setActiveIndex((prev) => (prev === closestIdx ? prev : closestIdx));
    });
  }, []);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        scrollToWorld(stepWorldIndex(activeIndex, 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        scrollToWorld(stepWorldIndex(activeIndex, -1));
      } else if (e.key === 'Home') {
        e.preventDefault();
        scrollToWorld(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        scrollToWorld(EXPLORE_WORLDS.length - 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, scrollToWorld]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, a')) return;
    const rail = railRef.current;
    if (!rail) return;

    isPointerDraggingRef.current = true;
    didDragRef.current = false;
    dragStartXRef.current = e.clientX;
    dragStartScrollRef.current = rail.scrollLeft;
    rail.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPointerDraggingRef.current || e.pointerType !== 'mouse') return;
    const rail = railRef.current;
    if (!rail) return;
    const dx = e.clientX - dragStartXRef.current;
    if (Math.abs(dx) > 6) {
      didDragRef.current = true;
    }
    rail.scrollLeft = dragStartScrollRef.current - dx;
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !isPointerDraggingRef.current) return;
    isPointerDraggingRef.current = false;
    const rail = railRef.current;
    if (rail && rail.hasPointerCapture(e.pointerId)) {
      rail.releasePointerCapture(e.pointerId);
    }
    if (didDragRef.current) {
      setTimeout(() => {
        didDragRef.current = false;
      }, 60);
    }
  };

  const handleCardActivate = (world: WorldCatalogEntry, index: number) => {
    if (didDragRef.current) return;
    if (index !== activeIndex) {
      scrollToWorld(index);
      return;
    }
    onSelectWorld(world.view);
  };

  const handleImageError = (worldId: WorldId) => {
    setImageTier((prev) => {
      const current = prev[worldId] ?? 'local';
      if (current === 'local') {
        return { ...prev, [worldId]: 'fallback' };
      }
      if (current === 'fallback') {
        return { ...prev, [worldId]: 'broken' };
      }
      return prev;
    });
  };

  return (
    <main className="relative z-10 w-full min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] flex flex-col justify-between overflow-x-clip pb-20 sm:pb-8">
      {/* Subtle crossfading ambient light calibrated to active world */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(56% 42% at 50% 42%, ${activeWorld.accentHex}14 0%, rgba(2,5,18,0) 72%)`,
        }}
      />

      {/* Screen-reader live region announcing selected world */}
      <div className="sr-only" aria-live="polite">
        Active world {activeWorld.indexLabel} of {TOTAL_WORLDS_LABEL}: {activeWorld.title}.{' '}
        {activeWorld.description}
      </div>

      {/* Compact Top Editorial Hero Strip */}
      <section className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-2 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="max-w-2xl min-w-0">
          <p className="text-xs font-mono tracking-[0.16em] text-[#4ab8ff] uppercase mb-1">
            COSMOS · Scientific Exploration Hub
          </p>
          <h1
            className="font-display font-black tracking-[0.07em] text-[#f0ead8] text-balance leading-tight"
            style={{ fontSize: 'clamp(1.25rem, 2.3vw, 2rem)' }}
          >
            COSMOS — EXPLORE WORLDS
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed max-w-xl">
            Swipe, drag, or use left and right arrows across eight scientific realms, then open any world.
          </p>
        </div>

        {/* Account & Gateway trigger */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenGateway}
            className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-lg border border-white/15 bg-[#070B16]/90 hover:border-[#30e8c0]/60 hover:text-[#30e8c0] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#30e8c0]"
          >
            <UserCheck className="w-4 h-4 text-[#30e8c0]" aria-hidden="true" />
            <span className="max-w-[160px] truncate">
              {userDisplayName ? userDisplayName : 'Sign In / Gateway'}
            </span>
          </button>
        </div>
      </section>

      {/* Dedicated Horizontal World Selector Region */}
      <section
        aria-roledescription="carousel"
        aria-label="COSMOS scientific worlds"
        className="relative z-10 w-full my-auto py-2 sm:py-3"
      >
        {/* Tablet & Desktop Left Arrow */}
        <button
          type="button"
          onClick={() => scrollToWorld(stepWorldIndex(activeIndex, -1))}
          disabled={activeIndex === 0}
          aria-label="Previous world"
          className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#070B16]/90 border border-white/20 text-[#f0ead8] hover:border-[#4ab8ff] hover:text-[#4ab8ff] disabled:opacity-30 disabled:pointer-events-none transition-colors absolute left-4 lg:left-7 top-1/2 -translate-y-1/2 z-30 shadow-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ab8ff]"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Tablet & Desktop Right Arrow */}
        <button
          type="button"
          onClick={() => scrollToWorld(stepWorldIndex(activeIndex, 1))}
          disabled={activeIndex === EXPLORE_WORLDS.length - 1}
          aria-label="Next world"
          className="hidden md:inline-flex items-center justify-center w-11 h-11 rounded-full bg-[#070B16]/90 border border-white/20 text-[#f0ead8] hover:border-[#4ab8ff] hover:text-[#4ab8ff] disabled:opacity-30 disabled:pointer-events-none transition-colors absolute right-4 lg:right-7 top-1/2 -translate-y-1/2 z-30 shadow-lg cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ab8ff]"
        >
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>

        {/* Scrollable Horizontal Rail (preserves vertical page scroll globally) */}
        <div
          ref={railRef}
          onScroll={handleRailScroll}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          tabIndex={0}
          aria-label="Horizontally scrollable world cards. Use left and right arrow keys to browse."
          className="w-full overflow-x-auto overflow-y-visible snap-x snap-mandatory overscroll-x-contain flex items-stretch gap-4 sm:gap-5 lg:gap-6 px-[9vw] sm:px-[calc(50%-195px)] md:px-[calc(50%-220px)] lg:px-[calc(50%-240px)] xl:px-[calc(50%-260px)] [@media(max-height:520px)]:px-[calc(50%-140px)] py-2 select-none cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-[#4ab8ff]"
          style={{
            touchAction: 'pan-x pan-y',
            scrollbarWidth: 'none',
          }}
        >
          {EXPLORE_WORLDS.map((world, index) => {
            const isActive = index === activeIndex;
            const tier = imageTier[world.id] ?? 'local';
            const currentSrc =
              tier === 'local'
                ? world.localSrc
                : world.id === 'cosmic-universe'
                  ? cosmicUniverseFallback
                  : world.fallbackUrl;

            return (
              <div
                key={world.id}
                ref={(el) => {
                  cardRefs.current[index] = el;
                }}
                role="group"
                aria-roledescription="slide"
                aria-label={`${world.indexLabel} of ${TOTAL_WORLDS_LABEL}: ${world.title}`}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    if ((e.target as HTMLElement).tagName === 'BUTTON') return;
                    e.preventDefault();
                    onSelectWorld(world.view);
                  }
                }}
                onClick={() => handleCardActivate(world, index)}
                className={`snap-center shrink-0 relative rounded-2xl overflow-hidden flex flex-col bg-[#070B16] transition-transform transition-opacity duration-200 ease-out border cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4ab8ff] w-[82vw] max-w-[330px] sm:max-w-none sm:w-[390px] md:w-[440px] lg:w-[480px] xl:w-[520px] [@media(max-height:520px)]:w-[280px] ${
                  isActive
                    ? 'opacity-100 scale-100 border-white/25'
                    : 'opacity-70 hover:opacity-95 scale-[0.97] border-white/10'
                }`}
                style={{
                  boxShadow: isActive
                    ? `0 16px 40px rgba(0, 0, 0, 0.72), 0 0 0 1px ${world.accentHex}38`
                    : '0 8px 24px rgba(0, 0, 0, 0.45)',
                }}
              >
                {/* Dedicated 16:9 Media Frame (zero overlapping text or portal clutter) */}
                <div
                  className="relative w-full aspect-video overflow-hidden bg-black shrink-0"
                  style={{
                    background: `radial-gradient(circle at 50% 45%, ${world.accentHex}24 0%, #050a18 65%, #000000 100%)`,
                  }}
                >
                  {tier === 'broken' ? (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 text-center">
                      <WorldIcon id={world.id} className="w-8 h-8 text-slate-300" />
                      <span className="font-display font-bold text-sm text-[#f0ead8]">
                        {world.title}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={currentSrc}
                      alt={world.imageAlt}
                      referrerPolicy="no-referrer"
                      loading={index <= 2 ? 'eager' : 'lazy'}
                      decoding="async"
                      fetchPriority={index === 0 ? 'high' : 'auto'}
                      sizes="(max-width: 639px) 78vw, (max-width: 767px) 390px, (max-width: 1023px) 440px, (max-width: 1279px) 480px, 520px"
                      onError={() => handleImageError(world.id)}
                      className={`w-full h-full transition-transform duration-300 ease-out ${
                        world.imageFit === 'contain' ? 'object-contain bg-black' : 'object-cover'
                      } ${isActive && !prefersReducedMotion ? 'scale-[1.02]' : 'scale-100'}`}
                      style={{ objectPosition: world.imagePosition }}
                    />
                  )}

                  {/* Subtle bottom transition blend into card surface */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-[#070B16] to-transparent"
                  />
                </div>

                {/* Compact Content Body with Balanced Spacing & Contained Glow Accent */}
                <div className="relative flex-1 flex flex-col justify-between p-4 sm:p-5 gap-3">
                  {/* Contained subtle corner portal glow inside card boundary */}
                  <div
                    aria-hidden="true"
                    className="hidden sm:block pointer-events-none absolute -top-6 right-4 w-20 h-20 rounded-full opacity-20"
                    style={{
                      background: `radial-gradient(circle, ${world.accentHex}55 0%, transparent 70%)`,
                    }}
                  />

                  <div className="relative z-10 min-w-0">
                    {/* Quiet unboxed metadata line */}
                    <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-400">
                      <span className="font-semibold" style={{ color: world.accentHex }}>
                        {world.indexLabel} / {TOTAL_WORLDS_LABEL}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{world.category}</span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-7 h-7 rounded-lg bg-[#0B1224] border border-white/12 flex items-center justify-center shrink-0"
                        style={{ color: world.accentHex }}
                      >
                        <WorldIcon id={world.id} className="w-4 h-4" />
                      </span>
                      <h2
                        className="font-display font-bold tracking-wide text-[#f0ead8] truncate"
                        style={{ fontSize: 'clamp(1rem, 1.35vw, 1.3rem)' }}
                      >
                        {world.indexLabel}. {world.title}
                      </h2>
                    </div>

                    <p className="mt-2 text-xs sm:text-[13px] text-slate-300 leading-relaxed line-clamp-2 min-h-[2.35rem]">
                      {world.description}
                    </p>
                  </div>

                  {/* Card Footer Action Row */}
                  <div className="relative z-10 pt-2.5 border-t border-white/10 flex items-center justify-between gap-3">
                    <span className="text-[11px] font-mono text-slate-400 truncate">
                      {world.modeTag}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectWorld(world.view);
                      }}
                      className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 rounded-lg font-display font-bold text-[11px] tracking-[0.12em] uppercase transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                      style={{
                        backgroundColor: isActive ? world.accentHex : 'rgba(255,255,255,0.08)',
                        color: isActive ? '#020512' : '#f0ead8',
                        border: isActive
                          ? `1px solid ${world.accentHex}`
                          : '1px solid rgba(255,255,255,0.18)',
                      }}
                    >
                      Enter World
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Bottom Active-Section Indicator & Quick Jump Strip */}
      <section
        aria-label="World index controls"
        className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-1 pb-2 flex flex-col sm:flex-row items-center justify-between gap-3"
      >
        {/* Mobile & Tablet Steppers + Active Readout */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => scrollToWorld(stepWorldIndex(activeIndex, -1))}
            disabled={activeIndex === 0}
            aria-label="Select previous world"
            className="md:hidden inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg border border-white/15 bg-[#070B16] text-[#f0ead8] disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="text-xs font-mono tabular-nums text-slate-300 text-center">
            <span className="font-bold text-[#f0ead8]">
              {activeWorld.indexLabel} / {TOTAL_WORLDS_LABEL}
            </span>
            <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
            <span style={{ color: activeWorld.accentHex }}>{activeWorld.title}</span>
          </div>

          <button
            type="button"
            onClick={() => scrollToWorld(stepWorldIndex(activeIndex, 1))}
            disabled={activeIndex === EXPLORE_WORLDS.length - 1}
            aria-label="Select next world"
            className="md:hidden inline-flex items-center justify-center w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg border border-white/15 bg-[#070B16] text-[#f0ead8] disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Clickable World Index Indicators (01 - 08) */}
        <div
          role="tablist"
          aria-label="Jump to world"
          className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto max-w-full py-1"
        >
          {EXPLORE_WORLDS.map((world, idx) => {
            const isSelected = idx === activeIndex;
            return (
              <button
                key={world.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`${world.indexLabel}. ${world.title}`}
                onClick={() => scrollToWorld(idx)}
                className={`min-h-[38px] px-2.5 rounded-lg text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4ab8ff] ${
                  isSelected
                    ? 'bg-white/12 text-[#f0ead8] border border-white/30 font-semibold'
                    : 'text-slate-400 hover:text-[#f0ead8] border border-transparent hover:border-white/10'
                }`}
              >
                <span>{world.indexLabel}</span>
                <span className="hidden 2xl:inline ml-1.5 text-[11px] font-sans">
                  {world.title.split(' ').map((w) => w[0] + w.slice(1).toLowerCase()).join(' ')}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
};

export default ExploreWorlds;
