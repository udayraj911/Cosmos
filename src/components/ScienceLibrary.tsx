import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Database,
  ExternalLink,
  Lightbulb,
  MessageSquare,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  SCIENCE_DISCIPLINES,
  SCIENCE_LIBRARY_ENTRIES,
  type LibraryEntry,
  type ScienceDiscipline,
} from '../data/scienceLibraryData';
import type { AppView, ReadingLevel } from '../types/science';
import { apiGetJson } from '../lib/apiClient';
import { ConceptVisualizer } from './ConceptVisualizer';

interface QaRecord {
  id: string;
  category: string;
  subcategory: string;
  question: string;
  answer: string;
  keywords: string[];
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  source: Array<{ name: string; url?: string }>;
  verified: boolean;
  relatedConcepts: string[];
}

interface QaSearchResponse {
  query: string;
  strength: 'strong' | 'partial' | 'none';
  totalMatches: number;
  datasetVersion: string;
  matches: Array<{ score: number; strength: string; matchedTerms: string[]; record: QaRecord }>;
}

interface QaStatsResponse {
  version: string;
  totalQuestions: number;
  verifiedCount: number;
  categories: string[];
  categoryCounts?: Record<string, number>;
}

const QA_CATEGORY_OPTIONS = [
  { value: 'all', label: 'All Categories' },
  { value: 'Astronomy', label: 'Astronomy' },
  { value: 'Cosmic Universe', label: 'Cosmic Universe' },
  { value: 'Cosmic Builder', label: 'Cosmic Builder & Physics' },
  { value: 'Earth Science', label: 'Earth Science' },
  { value: 'Space Science', label: 'Space Science' },
  { value: 'Data Science', label: 'Data Science' },
  { value: 'Science Library', label: 'General Science' },
  { value: 'Artificial Intelligence', label: 'Artificial Intelligence' },
  { value: 'Education', label: 'Education' },
  { value: 'COSMOS Platform', label: 'COSMOS Help' },
];

const QUICK_QA_QUERIES = [
  'black hole',
  'greenhouse effect',
  'chemical bond',
  'solar flare',
  'exoplanet',
  'machine learning',
];

interface ScienceLibraryProps {
  onOpenView: (view: AppView) => void;
  onAskAiTopic: (topic: string, discipline: string) => void;
}

const LEVEL_LABEL: Record<ReadingLevel, string> = {
  middle: 'Middle School',
  high: 'High School',
  undergraduate: 'Undergraduate',
};

const isSafeHttpsUrl = (raw: string): boolean => {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const ScienceLibrary: React.FC<ScienceLibraryProps> = ({
  onOpenView,
  onAskAiTopic,
}) => {
  const [query, setQuery] = useState('');
  const [discipline, setDiscipline] = useState<'All' | ScienceDiscipline>('All');
  const [level, setLevel] = useState<'all' | ReadingLevel>('all');
  const [selectedId, setSelectedId] = useState<string>(
    SCIENCE_LIBRARY_ENTRIES[0]?.id ?? '',
  );
  const [mobileShowDetail, setMobileShowDetail] = useState(false);
  const [libraryTab, setLibraryTab] = useState<'guides' | 'qa'>('guides');
  const [qaQuery, setQaQuery] = useState('black hole');
  const [qaCategory, setQaCategory] = useState('all');
  const [qaDifficulty, setQaDifficulty] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const [qaStats, setQaStats] = useState<QaStatsResponse | null>(null);
  const [qaMatches, setQaMatches] = useState<QaSearchResponse['matches']>([]);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiGetJson<QaStatsResponse>('/api/knowledge/qa/stats')
      .then((res) => {
        if (active) setQaStats(res);
      })
      .catch(() => {
        // Non-fatal; user still sees reference guides
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (libraryTab !== 'qa') return;
    const trimmed = qaQuery.trim();
    if (!trimmed) {
      setQaMatches([]);
      setQaError(null);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      setQaLoading(true);
      setQaError(null);
      const params = new URLSearchParams({ q: trimmed, limit: '15' });
      if (qaCategory !== 'all') params.set('category', qaCategory);
      if (qaDifficulty !== 'all') params.set('difficulty', qaDifficulty);
      apiGetJson<QaSearchResponse>(`/api/knowledge/qa/search?${params.toString()}`, { bypassCache: true })
        .then((res) => {
          if (active) setQaMatches(res.matches);
        })
        .catch(() => {
          if (active) setQaError('Unable to search the offline knowledge base right now.');
        })
        .finally(() => {
          if (active) setQaLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [libraryTab, qaQuery, qaCategory, qaDifficulty]);

  const disciplineCounts = useMemo(() => {
    const counts: Record<string, number> = { All: SCIENCE_LIBRARY_ENTRIES.length };
    for (const d of SCIENCE_DISCIPLINES) {
      counts[d] = 0;
    }
    for (const entry of SCIENCE_LIBRARY_ENTRIES) {
      counts[entry.discipline] = (counts[entry.discipline] ?? 0) + 1;
    }
    return counts;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SCIENCE_LIBRARY_ENTRIES.filter((entry) => {
      if (discipline !== 'All' && entry.discipline !== discipline) return false;
      if (level !== 'all' && entry.level !== level) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.subtopic.toLowerCase().includes(q) ||
        entry.discipline.toLowerCase().includes(q) ||
        entry.simpleExplanation.toLowerCase().includes(q) ||
        entry.detailedExplanation.toLowerCase().includes(q) ||
        entry.importantConcepts.some((c) => c.toLowerCase().includes(q)) ||
        entry.equations.some(
          (eq) =>
            eq.label.toLowerCase().includes(q) ||
            eq.expression.toLowerCase().includes(q) ||
            eq.meaning.toLowerCase().includes(q),
        )
      );
    });
  }, [query, discipline, level]);

  const selected: LibraryEntry | null = useMemo(() => {
    const inFiltered = filtered.find((e) => e.id === selectedId);
    return inFiltered ?? filtered[0] ?? null;
  }, [filtered, selectedId]);

  const handleResetFilters = () => {
    setQuery('');
    setDiscipline('All');
    setLevel('all');
  };

  return (
    <main className="relative z-10 w-full min-h-[calc(100dvh-4rem)] pb-24">
      <div className="max-w-[1280px] mx-auto px-3 sm:px-6 lg:px-8 pt-6 sm:pt-10 space-y-5 sm:space-y-7">
        <header className="border-b border-white/10 pb-5 sm:pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] sm:text-xs text-[#b070ff] tracking-wider mb-2">
              Physics · Chemistry · Biology · Earth and Environment · Mathematics · Astronomy
            </p>
            <h1 className="font-display font-black text-2xl sm:text-4xl text-[#f0ead8] tracking-tight">
              Science Library
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-2xl leading-relaxed">
              Structured reference guides across {SCIENCE_DISCIPLINES.length} core disciplines and{' '}
              {SCIENCE_LIBRARY_ENTRIES.length} curated subtopics—pairing plain-language explanations,
              equations, interactive models, real-world links, and verified sources.
            </p>
          </div>
          {libraryTab === 'guides' ? (
            <div className="relative w-full lg:w-72 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search topics, concepts, equations…"
                aria-label="Search Science Library"
                className="w-full h-11 sm:h-10 pl-9 pr-3 rounded-lg bg-[#050b1d]/90 border border-white/15 text-sm text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#4ab8ff]"
              />
            </div>
          ) : (
            <div className="relative w-full lg:w-80 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={qaQuery}
                onChange={(e) => setQaQuery(e.target.value)}
                placeholder="Ask or search 2,000+ offline Q&As…"
                aria-label="Search Offline Knowledge Base Q&A"
                className="w-full h-11 sm:h-10 pl-9 pr-3 rounded-lg bg-[#050b1d]/90 border border-[#30e8c0]/35 text-sm text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#30e8c0]"
              />
            </div>
          )}
        </header>

        {/* Primary View Switcher: Curated Guides vs Permanent Offline Q&A */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
          <button
            type="button"
            onClick={() => setLibraryTab('guides')}
            className={`inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-lg text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
              libraryTab === 'guides'
                ? 'bg-[#4ab8ff]/15 text-[#f0ead8] border-[#4ab8ff]/50'
                : 'text-slate-400 hover:text-[#f0ead8] border-white/10 bg-[#050b1d]/60'
            }`}
          >
            <BookOpen className="w-4 h-4 text-[#4ab8ff]" />
            Reference Guides ({SCIENCE_LIBRARY_ENTRIES.length})
          </button>
          <button
            type="button"
            onClick={() => setLibraryTab('qa')}
            className={`inline-flex items-center gap-2 px-4 py-2 min-h-[42px] rounded-lg text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
              libraryTab === 'qa'
                ? 'bg-[#30e8c0]/15 text-[#f0ead8] border-[#30e8c0]/50'
                : 'text-slate-400 hover:text-[#f0ead8] border-white/10 bg-[#050b1d]/60'
            }`}
          >
            <Database className="w-4 h-4 text-[#30e8c0]" />
            Offline Q&amp;A Knowledge Base (
            {qaStats ? qaStats.totalQuestions.toLocaleString() : '2,000+'})
          </button>
        </div>

        {libraryTab === 'qa' && (
          <section className="space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter Q&A by category"
                  value={qaCategory}
                  onChange={(e) => setQaCategory(e.target.value)}
                  className="h-10 px-3 rounded-lg bg-[#050b1d] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#30e8c0]"
                >
                  {QA_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter Q&A by difficulty"
                  value={qaDifficulty}
                  onChange={(e) => setQaDifficulty(e.target.value as typeof qaDifficulty)}
                  className="h-10 px-3 rounded-lg bg-[#050b1d] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#30e8c0]"
                >
                  <option value="all">All Difficulties</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_QA_QUERIES.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setQaQuery(chip)}
                    className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-[#050b1d]/80 hover:border-[#30e8c0]/40 text-xs text-slate-300 cursor-pointer transition-colors"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>

            {qaLoading && (
              <div className="p-6 rounded-xl border border-white/10 bg-[#050b1d]/70 text-sm text-slate-400">
                Searching permanent local knowledge base…
              </div>
            )}

            {qaError && (
              <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-950/30 text-sm text-rose-200">
                {qaError}
              </div>
            )}

            {!qaLoading && !qaError && qaMatches.length === 0 && (
              <div className="p-8 rounded-2xl border border-white/10 bg-[#050b1d]/75 text-center space-y-2">
                <p className="text-sm text-slate-300">
                  {qaQuery.trim()
                    ? 'No matching verified Q&A entries found. Try a broader term or switch category.'
                    : 'Enter a scientific question or keyword above to search the offline knowledge base.'}
                </p>
              </div>
            )}

            {!qaLoading && qaMatches.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {qaMatches.map(({ record }) => (
                  <article
                    key={record.id}
                    className="rounded-2xl border border-white/10 bg-[#050b1d]/85 p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                        <span className="text-[#30e8c0] inline-flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {record.id}
                        </span>
                        <span className="text-slate-400">
                          {record.category} · {record.difficulty}
                        </span>
                      </div>
                      <h2 className="text-base font-semibold text-[#f0ead8] leading-snug">
                        {record.question}
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {record.answer}
                      </p>
                    </div>

                    <div className="space-y-2 pt-3 border-t border-white/10">
                      {record.source.length > 0 && (
                        <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                          {record.source.slice(0, 2).map((src) => {
                            const safe = src.url ? isSafeHttpsUrl(src.url) : false;
                            return safe ? (
                              <a
                                key={`${record.id}-${src.name}`}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#4ab8ff] hover:underline"
                              >
                                {src.name}
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ) : (
                              <span key={`${record.id}-${src.name}`}>{src.name}</span>
                            );
                          })}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => onAskAiTopic(record.question, record.category)}
                        className="inline-flex items-center gap-1.5 text-xs text-[#e8b84b] hover:underline cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        Explore deeper in AI Science
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Subject Category Controls */}
        {libraryTab === 'guides' && (
        <>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex overflow-x-auto scrollbar-hide md:flex-wrap items-center gap-1.5 pb-1 md:pb-0" role="tablist" aria-label="Science disciplines">
            {(['All', ...SCIENCE_DISCIPLINES] as const).map((d) => {
              const active = discipline === d;
              return (
                <button
                  key={d}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setDiscipline(d);
                    setMobileShowDetail(false);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 min-h-[44px] sm:min-h-[36px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#4ab8ff]/18 text-[#f0ead8] border border-[#4ab8ff]/45'
                      : 'text-slate-400 hover:text-[#f0ead8] border border-white/10 hover:bg-white/5'
                  }`}
                >
                  <span>{d}</span>
                  <span className="text-[11px] opacity-75 font-mono">{disciplineCounts[d] ?? 0}</span>
                </button>
              );
            })}
          </div>
          <select
            aria-label="Filter by reading level"
            value={level}
            onChange={(e) => setLevel(e.target.value as 'all' | ReadingLevel)}
            className="w-full md:w-auto h-11 sm:h-9 px-3 rounded-lg bg-[#050b1d] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#4ab8ff] shrink-0"
          >
            <option value="all">All Levels</option>
            <option value="middle">Middle School</option>
            <option value="high">High School</option>
            <option value="undergraduate">Undergraduate</option>
          </select>
        </div>

        {/* Two-column Catalog + Structured Reader (Master-Detail on <lg) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className={`${mobileShowDetail ? 'hidden' : 'flex'} lg:flex lg:col-span-5 rounded-2xl border border-white/10 bg-[#050b1d]/80 backdrop-blur-xl overflow-hidden flex-col`}>
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-xs text-slate-400">
              <span>
                Showing <span className="text-[#f0ead8] font-mono">{filtered.length}</span> of{' '}
                <span className="font-mono">{SCIENCE_LIBRARY_ENTRIES.length}</span> topics
              </span>
              {(query || discipline !== 'All' || level !== 'all') && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 min-h-[36px] text-[#4ab8ff] hover:text-[#7accff] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            <div className="divide-y divide-white/10 max-h-[65dvh] lg:max-h-[680px] overflow-y-auto">
              {filtered.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-sm text-slate-400">
                    No topics match your current search and filters.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs text-[#f0ead8] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Filters
                  </button>
                </div>
              ) : (
                filtered.map((entry) => {
                  const isSelected = selected?.id === entry.id;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(entry.id);
                        setMobileShowDetail(true);
                        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }
                      }}
                      className={`w-full text-left p-4 min-h-[60px] transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#4ab8ff]/12 border-l-2 border-l-[#4ab8ff]'
                          : 'hover:bg-white/4 border-l-2 border-l-transparent'
                      }`}
                    >
                      <p className="text-[11px] text-slate-400">
                        {entry.discipline} · {entry.subtopic} · {LEVEL_LABEL[entry.level]}
                      </p>
                      <h2 className="text-sm font-semibold text-[#f0ead8] mt-1">
                        {entry.title}
                      </h2>
                      <p className="text-xs text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                        {entry.simpleExplanation}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <article className={`${mobileShowDetail ? 'block' : 'hidden'} lg:block lg:col-span-7 rounded-2xl border border-white/10 bg-[#050b1d]/84 backdrop-blur-xl p-4 sm:p-6 lg:p-8 space-y-6`}>
            <div className="lg:hidden pb-2 border-b border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setMobileShowDetail(false)}
                className="inline-flex items-center gap-2 px-3 py-2 min-h-[44px] rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-[#f0ead8] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#4ab8ff]" />
                All Topics ({filtered.length})
              </button>
              {selected && (
                <span className="text-[11px] font-mono text-slate-400 truncate max-w-[55%]">
                  {selected.discipline}
                </span>
              )}
            </div>

            {!selected ? (
              <div className="py-16 text-center text-sm text-slate-400 flex flex-col items-center gap-3">
                <BookOpen className="w-8 h-8 text-slate-600" />
                Select a topic from the library to inspect its complete breakdown.
              </div>
            ) : (
              <>
                <div className="space-y-2 border-b border-white/10 pb-5">
                  <p className="text-xs text-[#4ab8ff]">
                    {selected.discipline} · {selected.subtopic} · {LEVEL_LABEL[selected.level]}
                  </p>
                  <h2 className="text-xl sm:text-3xl font-semibold text-[#f0ead8] text-balance">
                    {selected.title}
                  </h2>
                </div>

                {/* Simple Explanation */}
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#30e8c0] flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5" />
                    Simple Explanation
                  </h3>
                  <p className="text-base text-slate-100 leading-relaxed max-w-prose">
                    {selected.simpleExplanation}
                  </p>
                </section>

                {/* Detailed Scientific Explanation */}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#f0ead8]">
                    Detailed Scientific Explanation
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed max-w-prose">
                    {selected.detailedExplanation}
                  </p>
                </section>

                {/* Equations */}
                {selected.equations.length > 0 && (
                  <section className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#f0ead8]">Key Equations & Relations</h3>
                    <div className="grid grid-cols-1 gap-3">
                      {selected.equations.map((eq) => (
                        <div
                          key={`${selected.id}-${eq.label}`}
                          className="rounded-xl bg-[#020512]/80 border border-white/10 p-4 space-y-1.5"
                        >
                          <p className="text-xs text-slate-400">{eq.label}</p>
                          <p className="text-sm sm:text-base font-mono text-[#30e8c0] break-words">
                            {eq.expression}
                          </p>
                          <p className="text-xs text-slate-400 leading-relaxed">{eq.meaning}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Interactive Equation Visualization */}
                {selected.visualModelId && (
                  <section className="space-y-2">
                    <ConceptVisualizer modelId={selected.visualModelId} />
                  </section>
                )}

                {/* Important Concepts */}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#f0ead8]">Important Concepts</h3>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm text-slate-300">
                    {selected.importantConcepts.map((concept) => (
                      <li key={concept} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#4ab8ff] shrink-0" />
                        <span>{concept}</span>
                      </li>
                    ))}
                  </ul>
                </section>

                {/* Real-World Applications */}
                <section className="space-y-2">
                  <h3 className="text-sm font-semibold text-[#f0ead8]">Real-World Applications</h3>
                  <p className="text-sm text-slate-300 leading-relaxed max-w-prose">
                    {selected.realWorldApplications}
                  </p>
                </section>

                {/* Primary Actions */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenView(selected.targetView)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#4ab8ff]/15 hover:bg-[#4ab8ff]/25 border border-[#4ab8ff]/40 text-sm font-medium text-[#f0ead8] transition-colors cursor-pointer"
                  >
                    {selected.targetLabel}
                    <ArrowRight className="w-4 h-4 text-[#4ab8ff]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAskAiTopic(selected.title, selected.discipline)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-sm font-medium text-[#f0ead8] transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[#e8b84b]" />
                    Explore with AI Science
                  </button>
                </div>

                {/* AI Follow-Up Questions */}
                {selected.followUpQuestions.length > 0 && (
                  <section className="space-y-2.5 pt-4 border-t border-white/10">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-[#e8b84b]" />
                      Follow-Up Questions for AI Science
                    </h3>
                    <div className="flex flex-col gap-2">
                      {selected.followUpQuestions.map((question) => (
                        <button
                          key={question}
                          type="button"
                          onClick={() => onAskAiTopic(question, selected.discipline)}
                          className="w-full text-left px-3.5 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs sm:text-sm text-slate-200 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                        >
                          <span>{question}</span>
                          <ArrowRight className="w-3.5 h-3.5 text-[#e8b84b] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                {/* Authoritative References */}
                {selected.references.length > 0 && (
                  <section className="pt-4 border-t border-white/10 space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Authoritative References
                    </h3>
                    <ul className="space-y-1.5">
                      {selected.references.map((ref) => {
                        const safe = isSafeHttpsUrl(ref.url);
                        return (
                          <li key={`${ref.publisher}-${ref.title}`} className="text-xs text-slate-300">
                            {safe ? (
                              <a
                                href={ref.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-[#4ab8ff] hover:text-[#7accff] underline underline-offset-2"
                              >
                                <span>
                                  {ref.title} ({ref.publisher})
                                </span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span>
                                {ref.title} ({ref.publisher})
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}
              </>
            )}
          </article>
        </div>
        </>
        )}
      </div>
    </main>
  );
};

export default ScienceLibrary;
