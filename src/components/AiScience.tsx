import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Compass,
  ExternalLink,
  FlaskConical,
  Globe2,
  History,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AiCitation,
  AiDatasetContext,
  AiInterpretationResult,
  AiKnowledgeDocRef,
  AiQuotaStatus,
  AiScienceMode,
  AiScienceResponse,
  ReadingLevel,
} from '../types/science';
import {
  ApiRequestError,
  apiGetJson,
  apiPostJson,
  getErrorMessage,
} from '../lib/apiClient';

interface AiScienceProps {
  datasetContext?: AiDatasetContext | null;
  initialTopic?: { topic: string; discipline: string } | null;
  onClearContext: () => void;
}

interface QaTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: AiScienceMode;
  discipline?: string;
  researchStatus?: AiScienceResponse['researchStatus'];
  liveSearchUnavailableReason?: string;
  citations?: AiCitation[];
  knowledgeDocsUsed?: AiKnowledgeDocRef[];
  liveFeedsUsed?: string[];
  datasetVerified?: boolean;
  source?: AiScienceResponse['source'];
  matchStrength?: AiScienceResponse['matchStrength'];
  usedOfflineFallback?: boolean;
  qaRecordsUsed?: AiScienceResponse['qaRecordsUsed'];
}

interface AiSessionRecord {
  id: string;
  title: string;
  mode: AiScienceMode;
  discipline: string;
  updatedAt: number;
  turns: QaTurn[];
}

const AI_SESSIONS_STORAGE_KEY = 'cosmos_ai_sessions_v1';

function loadSessionsFromStorage(): AiSessionRecord[] {
  try {
    const raw = window.localStorage.getItem(AI_SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

function saveSessionsToStorage(sessions: AiSessionRecord[]) {
  try {
    window.localStorage.setItem(AI_SESSIONS_STORAGE_KEY, JSON.stringify(sessions.slice(0, 20)));
  } catch {
    // Ignore storage quota errors
  }
}

type UiTab = AiScienceMode | 'interpret';

const MODE_OPTIONS: Array<{
  id: AiScienceMode;
  label: string;
  hint: string;
  placeholder: string;
}> = [
  {
    id: 'explain',
    label: 'Explain',
    hint: 'Direct, rigorous explanation anchored in verified knowledge & equations.',
    placeholder: 'Ask for a clear scientific explanation…',
  },
  {
    id: 'learn',
    label: 'Learn',
    hint: 'Structured educational lesson with definition, mechanism, example & takeaway.',
    placeholder: 'Choose a concept or phenomenon to learn step by step…',
  },
  {
    id: 'research',
    label: 'Live Research',
    hint: 'Live web-grounded scientific synthesis with verified external citations.',
    placeholder: 'Ask about recent NOAA, NASA, climate, or space weather developments…',
  },
  {
    id: 'investigate',
    label: 'Investigate',
    hint: 'Compare competing drivers, evidence quality, Earth vs planetary analogues & causality.',
    placeholder: 'Compare drivers or test a hypothesis (e.g. solar forcing vs greenhouse gases)…',
  },
  {
    id: 'data_analysis',
    label: 'Data Q&A',
    hint: 'Question-driven analysis of an attached NASA, NOAA, ERA5, or uploaded series.',
    placeholder: 'Ask a specific analytical question about the attached dataset…',
  },
  {
    id: 'discover',
    label: 'Discover',
    hint: 'Guided exploration connecting climate systems, heliophysics & planetary astronomy.',
    placeholder: 'Explore open frontiers in exoplanets, climate tipping points, or cosmology…',
  },
];

const DISCIPLINES = [
  'Multidisciplinary Science',
  'Climate Science',
  'Climate Modelling',
  'Earth Science',
  'Atmospheric Science',
  'Oceanography',
  'Environmental Science',
  'Space Weather',
  'Solar Physics',
  'Astronomy',
  'Planetary Science',
  'Exoplanets',
  'Cosmology',
  'Astrobiology',
  'Physics',
  'Chemistry',
  'Biology',
  'Mathematics',
];

const STARTER_PROMPTS: Array<{
  mode: AiScienceMode;
  discipline: string;
  label: string;
  q: string;
}> = [
  {
    mode: 'investigate',
    discipline: 'Climate Science',
    label: 'Cross-Disciplinary · Attribution',
    q: 'Why can solar irradiance cycles not explain post-1970 modern global warming, and how does stratospheric cooling distinguish greenhouse gas forcing from solar forcing?',
  },
  {
    mode: 'learn',
    discipline: 'Planetary Science',
    label: 'Comparative Planetary Climate',
    q: 'Compare the radiative energy budgets and greenhouse effects of Venus, Earth, and Mars.',
  },
  {
    mode: 'research',
    discipline: 'Space Weather',
    label: 'Live Research · NASA / NOAA',
    q: 'What are NOAA SWPC and NASA DONKI currently monitoring during Solar Cycle 25 solar flares, CMEs, and geomagnetic Kp storms?',
  },
  {
    mode: 'explain',
    discipline: 'Exoplanets',
    label: 'Astrophysics & Biosignatures',
    q: 'How do transmission spectroscopy and radial velocity work together to characterize an exoplanet, and why does habitable-zone flux not prove liquid water or life?',
  },
];

function safeHttpsUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  return /^https:\/\//i.test(url.trim()) ? url.trim() : null;
}

export const AiScience: React.FC<AiScienceProps> = ({
  datasetContext,
  initialTopic,
  onClearContext,
}) => {
  const [activeTab, setActiveTab] = useState<UiTab>(
    datasetContext ? 'interpret' : 'explain',
  );
  const [readingLevel, setReadingLevel] = useState<ReadingLevel>('high');
  const [discipline, setDiscipline] = useState<string>(
    initialTopic?.discipline ?? datasetContext?.discipline ?? 'Multidisciplinary Science',
  );
  const [question, setQuestion] = useState<string>(
    initialTopic
      ? `Explain "${initialTopic.topic}" clearly, including physical mechanisms, evidence, and limitations.`
      : '',
  );

  const [sessions, setSessions] = useState<AiSessionRecord[]>(() => loadSessionsFromStorage());
  const [activeSessionId, setActiveSessionId] = useState<string>(() => `sess-${Date.now().toString(36)}`);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);

  const [turns, setTurns] = useState<QaTurn[]>([]);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);
  const [lastFailedQa, setLastFailedQa] = useState<{
    text: string;
    discipline: string;
    mode: AiScienceMode;
  } | null>(null);

  const [interpretation, setInterpretation] = useState<AiInterpretationResult | null>(null);
  const [interpLoading, setInterpLoading] = useState(false);
  const [interpError, setInterpError] = useState<string | null>(null);

  const [quotaStatus, setQuotaStatus] = useState<AiQuotaStatus | null>(null);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const qaInFlightRef = useRef(false);
  const interpInFlightRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const refreshQuotaStatus = useCallback(async () => {
    try {
      const status = await apiGetJson<AiQuotaStatus>('/api/ai/status', {
        bypassCache: true,
        includeAuth: true,
      });
      setQuotaStatus(status);
    } catch {
      // Non-fatal status indicator
    }
  }, []);

  useEffect(() => {
    refreshQuotaStatus();
  }, [refreshQuotaStatus]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  useEffect(() => {
    if (datasetContext) {
      setActiveTab('interpret');
      setDiscipline(datasetContext.discipline);
      setInterpretation(null);
      setInterpError(null);
    }
  }, [datasetContext]);

  useEffect(() => {
    if (initialTopic) {
      setActiveTab('learn');
      setDiscipline(initialTopic.discipline);
      setQuestion(
        `Explain "${initialTopic.topic}" clearly, including physical mechanisms, real-world observations, and scientific limits.`,
      );
    }
  }, [initialTopic]);

  // Persist current conversation turns into local session history
  useEffect(() => {
    if (turns.length === 0) return;
    const firstUserTurn = turns.find((t) => t.role === 'user');
    const title = firstUserTurn
      ? firstUserTurn.text.slice(0, 64) + (firstUserTurn.text.length > 64 ? '…' : '')
      : `${discipline} Session`;
    const activeMode: AiScienceMode = activeTab === 'interpret' ? 'data_analysis' : activeTab;

    setSessions((prev) => {
      const nextSession: AiSessionRecord = {
        id: activeSessionId,
        title,
        mode: activeMode,
        discipline,
        updatedAt: Date.now(),
        turns: turns.slice(-40),
      };
      const others = prev.filter((s) => s.id !== activeSessionId);
      const updated = [nextSession, ...others].slice(0, 20);
      saveSessionsToStorage(updated);
      return updated;
    });
  }, [turns, activeSessionId, activeTab, discipline]);

  useEffect(() => {
    if (turns.length > 0 || qaLoading) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [turns.length, qaLoading]);

  const startNewChat = () => {
    setActiveSessionId(`sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`);
    setTurns([]);
    setQaError(null);
    setLastFailedQa(null);
    setShowHistoryDrawer(false);
    if (activeTab === 'interpret') {
      setActiveTab('explain');
    }
  };

  const selectSavedSession = (sess: AiSessionRecord) => {
    setActiveSessionId(sess.id);
    setTurns(sess.turns);
    setDiscipline(sess.discipline);
    setActiveTab(sess.mode);
    setQaError(null);
    setShowHistoryDrawer(false);
  };

  const deleteSavedSession = (id: string) => {
    setSessions((prev) => {
      const updated = prev.filter((s) => s.id !== id);
      saveSessionsToStorage(updated);
      return updated;
    });
    if (id === activeSessionId) {
      setActiveSessionId(`sess-${Date.now().toString(36)}`);
      setTurns([]);
    }
  };

  const applyCooldownIfReliable = (err: unknown) => {
    if (
      err instanceof ApiRequestError &&
      err.retryAfterSeconds &&
      err.retryAfterSeconds > 0 &&
      err.retryAfterSeconds <= 180
    ) {
      setCooldownSeconds(err.retryAfterSeconds);
    }
  };

  const runInterpretation = async () => {
    if (!datasetContext || interpInFlightRef.current || cooldownSeconds > 0) return;
    interpInFlightRef.current = true;
    setInterpLoading(true);
    setInterpError(null);
    try {
      const body = await apiPostJson<AiInterpretationResult>('/api/ai/interpret', {
        title: datasetContext.title,
        discipline: datasetContext.discipline,
        units: datasetContext.units,
        xLabel: datasetContext.xLabel,
        yLabel: datasetContext.yLabel,
        sourceName: datasetContext.sourceName,
        anomalySummary: datasetContext.anomalySummary,
        summaryStats: datasetContext.summaryStats,
        samplePoints: datasetContext.samplePoints,
        readingLevel,
        providerId: datasetContext.providerId,
        datasetRef: datasetContext.datasetRef,
        queryParams: datasetContext.queryParams,
      });
      setInterpretation(body);
      refreshQuotaStatus();
    } catch (err: unknown) {
      applyCooldownIfReliable(err);
      setInterpError(getErrorMessage(err, 'Unable to interpret dataset right now.'));
    } finally {
      interpInFlightRef.current = false;
      setInterpLoading(false);
    }
  };

  const askQuestion = async (
    overrideText?: string,
    overrideDiscipline?: string,
    overrideMode?: AiScienceMode,
  ) => {
    const promptText = (overrideText ?? question).trim();
    if (!promptText || qaInFlightRef.current || qaLoading || cooldownSeconds > 0) return;

    const activeDisc = overrideDiscipline ?? discipline;
    const activeMode: AiScienceMode =
      overrideMode ?? (activeTab === 'interpret' ? 'data_analysis' : activeTab);

    qaInFlightRef.current = true;
    setQuestion('');
    setQaError(null);
    setQaLoading(true);
    setTurns((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: promptText, mode: activeMode },
    ]);

    try {
      const ctxString = datasetContext
        ? `${datasetContext.title} (${datasetContext.sourceName}). Stats: ${datasetContext.summaryStats}. Sample: ${datasetContext.samplePoints}`
        : undefined;

      const body = await apiPostJson<AiScienceResponse>('/api/ai/science', {
        question: promptText,
        mode: activeMode,
        discipline: activeDisc,
        readingLevel,
        datasetContext: ctxString,
        providerId: datasetContext?.providerId,
        datasetRef: datasetContext?.datasetRef,
        queryParams: datasetContext?.queryParams,
        useLiveSearch: activeMode === 'research',
      });

      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: body.text,
          mode: body.mode,
          discipline: body.discipline || activeDisc,
          researchStatus: body.researchStatus,
          liveSearchUnavailableReason: body.liveSearchUnavailableReason,
          citations: body.citations,
          knowledgeDocsUsed: body.knowledgeDocsUsed,
          liveFeedsUsed: body.liveFeedsUsed,
          datasetVerified: body.datasetSummary?.verifiedFromServer,
          source: body.source,
          matchStrength: body.matchStrength,
          usedOfflineFallback: body.usedOfflineFallback,
          qaRecordsUsed: body.qaRecordsUsed,
        },
      ]);
      setLastFailedQa(null);
      refreshQuotaStatus();
    } catch (err: unknown) {
      applyCooldownIfReliable(err);
      setLastFailedQa({ text: promptText, discipline: activeDisc, mode: activeMode });
      setQaError(getErrorMessage(err, 'Request failed. Please try again.'));
    } finally {
      qaInFlightRef.current = false;
      setQaLoading(false);
    }
  };

  const currentModeConfig =
    MODE_OPTIONS.find((m) => m.id === (activeTab === 'interpret' ? 'data_analysis' : activeTab)) ??
    MODE_OPTIONS[0];

  return (
    <main className="relative z-10 w-full min-h-[calc(100dvh-4rem)] pb-24">
      <div className="max-w-[1320px] mx-auto px-3 sm:px-6 lg:px-8 pt-6 sm:pt-10 space-y-5 sm:space-y-6">
        <header className="border-b border-white/10 pb-5 sm:pb-6 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] sm:text-xs text-[#30e8c0] tracking-wider mb-2 font-mono">
              CURATED KNOWLEDGE BASE · LIVE NASA/NOAA FEEDS · VERIFIED SEARCH CITATIONS
            </p>
            <h1 className="font-display font-black text-2xl sm:text-4xl text-[#f0ead8] tracking-tight">
              COSMOS Scientific Intelligence
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-2xl leading-relaxed">
              Investigate climate science, heliophysics, planetary climates, and astrophysics
              grounded in COSMOS&apos;s curated reference corpus, live agency APIs, and cited
              research synthesis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowHistoryDrawer((v) => !v)}
              aria-expanded={showHistoryDrawer}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-lg bg-[#050b1d] border border-white/15 text-xs text-[#f0ead8] cursor-pointer"
            >
              <History className="w-4 h-4 text-[#4ab8ff]" />
              Sessions ({sessions.length})
            </button>

            <button
              type="button"
              onClick={startNewChat}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] sm:min-h-[36px] rounded-lg bg-white/8 hover:bg-white/14 border border-white/15 text-xs font-medium text-[#f0ead8] cursor-pointer"
            >
              <MessageSquarePlus className="w-4 h-4 text-[#30e8c0]" />
              New Chat
            </button>

            {quotaStatus && (
              <div className="px-3 py-2 rounded-lg bg-[#050b1d] border border-white/12 text-[11px] font-mono tabular-nums text-slate-300">
                <span>
                  Daily AI:{' '}
                  <strong className="text-[#30e8c0]">
                    {quotaStatus.dailyAiRemaining}/{quotaStatus.dailyAiLimit}
                  </strong>
                </span>
                <span className="mx-2 text-slate-600">·</span>
                <span>
                  Live Research:{' '}
                  <strong className="text-[#4ab8ff]">
                    {quotaStatus.dailyResearchRemaining}/{quotaStatus.dailyResearchLimit}
                  </strong>
                </span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <label htmlFor="ai-reading-level" className="text-xs text-slate-400">
                Level
              </label>
              <select
                id="ai-reading-level"
                value={readingLevel}
                onChange={(e) => setReadingLevel(e.target.value as ReadingLevel)}
                className="h-11 sm:h-9 px-3 rounded-lg bg-[#050b1d] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#30e8c0]"
              >
                <option value="middle">Beginner (Middle School)</option>
                <option value="high">Intermediate (High School)</option>
                <option value="undergraduate">Advanced (University)</option>
              </select>
            </div>
          </div>
        </header>

        {/* Attached Dataset Context Banner */}
        {datasetContext && (
          <div className="rounded-xl border border-[#30e8c0]/35 bg-[#30e8c0]/10 p-4 flex items-start justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#30e8c0] font-medium">
                <span>Attached dataset · {datasetContext.sourceName}</span>
                {datasetContext.providerId && !datasetContext.providerId.startsWith('upload-') && (
                  <span className="font-mono text-[11px] text-[#f0ead8]/80">
                    [{datasetContext.providerId} — server-verifiable]
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold text-[#f0ead8] break-words">{datasetContext.title}</p>
              <p className="text-xs font-mono tabular-nums text-slate-300 break-words">
                {datasetContext.summaryStats}
              </p>
            </div>
            <button
              type="button"
              onClick={onClearContext}
              aria-label="Remove attached dataset"
              className="p-2.5 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 6 Scientific Modes + Structured Dataset Interpreter */}
        <nav aria-label="AI Science modes" className="flex overflow-x-auto scrollbar-hide md:flex-wrap items-center gap-1.5 pb-1 md:pb-0">
          {MODE_OPTIONS.map((m) => {
            const active = activeTab === m.id;
            return (
              <button
                key={m.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setActiveTab(m.id)}
                className={`px-3.5 py-2 min-h-[44px] sm:min-h-[38px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? m.id === 'research'
                      ? 'bg-[#e8b84b]/15 text-[#f0ead8] border border-[#e8b84b]/50'
                      : 'bg-[#4ab8ff]/15 text-[#f0ead8] border border-[#4ab8ff]/50'
                    : 'text-slate-400 hover:text-[#f0ead8] border border-white/10 bg-[#050b1d]/60 hover:bg-white/5'
                }`}
              >
                {m.label}
              </button>
            );
          })}

          <button
            type="button"
            aria-current={activeTab === 'interpret' ? 'page' : undefined}
            onClick={() => setActiveTab('interpret')}
            className={`px-3.5 py-2 min-h-[44px] sm:min-h-[38px] text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'interpret'
                ? 'bg-[#30e8c0]/15 text-[#f0ead8] border border-[#30e8c0]/50'
                : 'text-slate-400 hover:text-[#f0ead8] border border-white/10 bg-[#050b1d]/60 hover:bg-white/5'
            }`}
          >
            Dataset Interpreter
          </button>
        </nav>

        {/* Responsive Workspace Grid: Collapsible Conversation History + Main Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Conversation History Sidebar / Collapsible Mobile Drawer */}
          <aside className={`${showHistoryDrawer ? 'block' : 'hidden'} lg:block lg:col-span-3 rounded-2xl border border-white/10 bg-[#050b1d]/85 backdrop-blur-xl p-4 space-y-3`}>
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#4ab8ff]" />
                Session History
              </h2>
              <button
                type="button"
                onClick={startNewChat}
                className="text-xs text-[#30e8c0] hover:underline cursor-pointer"
              >
                + New
              </button>
            </div>
            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                Your recent AI Science conversations will appear here locally.
              </p>
            ) : (
              <ul className="space-y-1.5 max-h-[360px] lg:max-h-[540px] overflow-y-auto pr-0.5">
                {sessions.map((sess) => {
                  const isCurrent = sess.id === activeSessionId;
                  return (
                    <li
                      key={sess.id}
                      className={`flex items-center justify-between gap-1.5 rounded-lg border p-2 transition-colors ${
                        isCurrent
                          ? 'bg-[#4ab8ff]/12 border-[#4ab8ff]/45'
                          : 'bg-[#020512]/60 border-white/8 hover:border-white/20'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => selectSavedSession(sess)}
                        className="flex-1 text-left min-w-0 cursor-pointer py-1"
                      >
                        <p className="text-xs font-medium text-[#f0ead8] truncate">{sess.title}</p>
                        <p className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                          {sess.mode.replace('_', ' ')} · {sess.turns.length} msgs
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSavedSession(sess.id)}
                        aria-label={`Delete session ${sess.title}`}
                        className="p-2 min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded hover:bg-white/10 text-slate-500 hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <div className="lg:col-span-9 min-w-0">

        {/* DATASET INTERPRETER TAB */}
        {activeTab === 'interpret' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/85 backdrop-blur-xl p-6 space-y-6">
            {!datasetContext ? (
              <div className="py-12 text-center space-y-3">
                <FlaskConical className="w-8 h-8 text-[#30e8c0] mx-auto opacity-80" />
                <p className="text-sm text-slate-200">No dataset attached right now.</p>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Open Earth Lab, Space Lab, or Data Studio and select “Explain with AI Science” to
                  ground interpretations in verified observations.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="text-sm text-slate-300 max-w-2xl">
                    Generate a structured explanation re-verified on the server directly from{' '}
                    {datasetContext.providerId && !datasetContext.providerId.startsWith('upload-')
                      ? `COSMOS's ${datasetContext.providerId} catalog adapter.`
                      : 'the attached local series summary.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('data_analysis')}
                      className="px-3.5 py-2.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer"
                    >
                      Ask Custom Question (Data Q&A)
                    </button>
                    <button
                      type="button"
                      disabled={interpLoading || cooldownSeconds > 0}
                      onClick={runInterpretation}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#30e8c0] hover:bg-[#24d2ac] text-[#020512] text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                    >
                      {interpLoading ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          Analyzing…
                        </>
                      ) : cooldownSeconds > 0 ? (
                        <>Wait {cooldownSeconds}s</>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          Generate Explanation
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {interpError && (
                  <div className="rounded-xl border border-[#ff4433]/35 bg-[#ff4433]/10 p-4 flex items-center gap-2 text-sm text-slate-200">
                    <AlertCircle className="w-4 h-4 text-[#ff6655] shrink-0" />
                    <span>{interpError}</span>
                  </div>
                )}

                {interpretation && (
                  <div className="space-y-5 pt-3 border-t border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-[#30e8c0] font-mono">
                        <ShieldCheck className="w-4 h-4" />
                        {interpretation.verifiedFromServer
                          ? `Server-Verified Source: ${interpretation.serverSourceName || datasetContext.sourceName}`
                          : 'Client-Supplied / Local Upload Summary (unverified externally)'}
                      </span>
                      {safeHttpsUrl(interpretation.serverSourceUrl) && (
                        <a
                          href={safeHttpsUrl(interpretation.serverSourceUrl)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#4ab8ff] hover:underline font-mono"
                        >
                          Official Dataset Record <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div>
                      <h2 className="text-xs text-slate-400 mb-1">Plain-Language Summary</h2>
                      <p className="text-base text-[#f0ead8] leading-relaxed">
                        {interpretation.summary}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="rounded-xl bg-[#020512]/70 border border-white/10 p-4 space-y-1.5">
                        <h3 className="text-xs text-[#4ab8ff]">Variables &amp; Axes</h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {interpretation.variablesAndAxes}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#020512]/70 border border-white/10 p-4 space-y-1.5">
                        <h3 className="text-xs text-[#30e8c0]">Units &amp; Scale</h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {interpretation.unitsAndScale}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#020512]/70 border border-[#e8b84b]/25 p-4 space-y-1.5">
                        <h3 className="text-xs text-[#e8b84b]">Statistical Anomalies</h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                          {interpretation.statisticalAnomalies}
                        </p>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs text-slate-400 mb-2">Key Findings</h3>
                      <ul className="space-y-1.5 text-sm text-slate-200 list-disc pl-5">
                        {interpretation.keyFindings.map((item, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-xl bg-[#020512]/70 border border-white/10 p-4 space-y-1.5">
                        <h3 className="text-xs text-[#e8b84b]">Everyday Analogy</h3>
                        <p className="text-sm text-slate-300 leading-relaxed">
                          {interpretation.studentAnalogy}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#020512]/70 border border-white/10 p-4 space-y-1.5">
                        <h3 className="text-xs text-[#4ab8ff]">Why It Matters</h3>
                        <p className="text-sm text-slate-300 leading-relaxed">
                          {interpretation.whyItMatters}
                        </p>
                      </div>
                    </div>

                    <div className="text-xs text-slate-400 leading-relaxed">
                      <span className="text-slate-300 font-medium">Limits &amp; Uncertainty: </span>
                      {interpretation.limitations}
                    </div>

                    {interpretation.suggestedQuestions.length > 0 && (
                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <p className="text-xs text-slate-400">Investigate further with Data Q&amp;A</p>
                        <div className="flex flex-wrap gap-2">
                          {interpretation.suggestedQuestions.map((q, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setActiveTab('data_analysis');
                                askQuestion(q, datasetContext.discipline, 'data_analysis');
                              }}
                              className="text-left px-3 py-1.5 rounded-lg border border-white/12 bg-white/5 hover:border-[#4ab8ff]/45 text-xs text-slate-200 transition-colors cursor-pointer"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* 6 SCIENTIFIC INTELLIGENCE CONVERSATIONAL MODES */}
        {activeTab !== 'interpret' && (
          <section className="rounded-2xl border border-white/10 bg-[#050b1d]/85 backdrop-blur-xl p-4 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <Compass className="w-4 h-4 text-[#4ab8ff] shrink-0" />
                <span>
                  <strong className="text-[#f0ead8]">{currentModeConfig.label}:</strong>{' '}
                  {currentModeConfig.hint}
                </span>
              </div>
              {quotaStatus && (
                <span className="text-[11px] font-mono text-slate-400">
                  Knowledge corpus: {quotaStatus.knowledgeStats.activeDocuments} docs
                  {quotaStatus.qaStats
                    ? ` · ${quotaStatus.qaStats.totalQuestions.toLocaleString()} verified Q&As`
                    : ''}{' '}
                  · {quotaStatus.knowledgeStats.categoriesCovered} domains
                </span>
              )}
            </div>

            {turns.length === 0 && (
              <div className="space-y-3">
                <p className="text-xs text-slate-400">Curated cross-disciplinary &amp; live research prompts</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {STARTER_PROMPTS.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.mode);
                        setDiscipline(item.discipline);
                        askQuestion(item.q, item.discipline, item.mode);
                      }}
                      className="text-left p-4 rounded-xl border border-white/10 bg-[#020512]/75 hover:border-[#4ab8ff]/45 transition-colors cursor-pointer space-y-1.5"
                    >
                      <p className="text-[11px] font-mono text-[#30e8c0]">{item.label}</p>
                      <p className="text-sm text-slate-200 leading-snug">{item.q}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {turns.length > 0 && (
              <div className="space-y-4 max-h-[55dvh] overflow-y-auto pr-1">
                {turns.map((turn) => (
                  <article
                    key={turn.id}
                    className={`rounded-xl p-4 space-y-3 text-sm leading-relaxed ${
                      turn.role === 'user'
                        ? 'bg-[#4ab8ff]/12 border border-[#4ab8ff]/30 text-[#f0ead8] ml-auto max-w-[85%]'
                        : 'bg-[#020512]/85 border border-white/12 text-slate-200 max-w-[96%]'
                    }`}
                  >
                    {turn.role === 'assistant' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/8 text-[11px] font-mono">
                        <span className="text-[#30e8c0]">
                          {turn.mode?.replace('_', ' ').toUpperCase()} · {turn.discipline}
                        </span>
                        <span
                          className={
                            turn.source === 'offline_fallback'
                              ? 'text-amber-300'
                              : turn.source === 'offline_knowledge_base'
                                ? 'text-[#30e8c0]'
                                : turn.source === 'knowledge_base_gemini'
                                  ? 'text-[#4ab8ff]'
                                  : turn.researchStatus === 'live_search_unavailable'
                                    ? 'text-amber-300'
                                    : turn.researchStatus === 'web_grounded'
                                      ? 'text-[#e8b84b]'
                                      : 'text-[#4ab8ff]'
                          }
                        >
                          {turn.source === 'offline_knowledge_base'
                            ? 'Offline Verified Knowledge Base'
                            : turn.source === 'offline_fallback'
                              ? 'Offline Mode · No Verified Match'
                              : turn.source === 'knowledge_base_gemini'
                                ? turn.researchStatus === 'web_grounded'
                                  ? 'Verified KB + Live Web Grounded'
                                  : 'Verified KB + Gemini'
                                : turn.researchStatus === 'web_grounded'
                                  ? 'Live Web Grounded'
                                  : turn.researchStatus === 'live_search_unavailable'
                                    ? 'Live Search Unavailable (Curated Fallback)'
                                    : turn.researchStatus === 'knowledge_and_feeds'
                                      ? 'Curated Knowledge + Live NASA/NOAA Feeds'
                                      : 'Curated Knowledge Base'}
                        </span>
                      </div>
                    )}

                    {turn.role === 'assistant' && turn.liveSearchUnavailableReason && (
                      <div className="rounded-lg border border-amber-400/35 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                        Live web search could not be completed ({turn.liveSearchUnavailableReason}).
                        Response relies on COSMOS&apos;s verified knowledge documents and live API
                        feeds.
                      </div>
                    )}

                    <div className="whitespace-pre-wrap">{turn.text}</div>

                    {turn.role === 'assistant' &&
                      turn.liveFeedsUsed &&
                      turn.liveFeedsUsed.length > 0 && (
                        <p className="text-[11px] font-mono text-slate-400 pt-1">
                          Live agency feeds referenced: {turn.liveFeedsUsed.join(' · ')}
                        </p>
                      )}

                    {turn.role === 'assistant' && turn.citations && turn.citations.length > 0 && (
                      <div className="pt-2 border-t border-white/10 space-y-1.5">
                        <p className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                          <Globe2 className="w-3.5 h-3.5 text-[#4ab8ff]" />
                          Verified Citations ({turn.citations.length})
                        </p>
                        <ul className="space-y-1 text-xs">
                          {turn.citations.slice(0, 6).map((c, idx) => {
                            const href = safeHttpsUrl(c.url);
                            return (
                              <li key={idx} className="flex flex-wrap items-center gap-2 text-slate-300">
                                <span className="text-[10px] font-mono text-slate-500 uppercase">
                                  [{c.kind.replace('_', ' ')}]
                                </span>
                                {href ? (
                                  <a
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#4ab8ff] hover:underline inline-flex items-center gap-1"
                                  >
                                    {c.title}
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                ) : (
                                  <span>{c.title}</span>
                                )}
                                {c.organization && (
                                  <span className="text-slate-500 text-[11px]">· {c.organization}</span>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    {turn.role === 'assistant' &&
                      turn.knowledgeDocsUsed &&
                      turn.knowledgeDocsUsed.length > 0 && (
                        <div className="pt-2 border-t border-white/10 space-y-1">
                          <p className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-[#30e8c0]" />
                            Curated Reference Modules ({turn.knowledgeDocsUsed.length})
                          </p>
                          <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                            {turn.knowledgeDocsUsed.map((doc) => (
                              <span
                                key={doc.docId}
                                className="px-2 py-1 rounded bg-white/5 border border-white/10"
                              >
                                {doc.title} ({doc.sourceOrganization}, v{doc.version})
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                    {turn.role === 'assistant' &&
                      turn.qaRecordsUsed &&
                      turn.qaRecordsUsed.length > 0 && (
                        <div className="pt-2 border-t border-white/10 space-y-1">
                          <p className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#30e8c0]" />
                            Permanent Offline Q&amp;A References ({turn.qaRecordsUsed.length})
                          </p>
                          <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
                            {turn.qaRecordsUsed.map((rec) => (
                              <span
                                key={rec.id}
                                className="px-2 py-1 rounded bg-[#30e8c0]/8 border border-[#30e8c0]/20 text-slate-300 font-mono"
                                title={rec.question}
                              >
                                {rec.id} · {rec.category}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                  </article>
                ))}

                {qaLoading && (
                  <div className="rounded-xl p-4 bg-[#020512]/60 border border-white/10 text-sm text-slate-400 flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin text-[#30e8c0]" />
                    <span>
                      {activeTab === 'research'
                        ? 'Retrieving knowledge docs, querying live scientific sources & grounding response…'
                        : 'Grounding answer in COSMOS curated scientific corpus…'}
                    </span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}

            {qaError && (
              <div
                role="alert"
                className="rounded-xl border border-[#ff4433]/35 bg-[#ff4433]/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-slate-200"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[#ff6655] shrink-0" />
                  <span className="break-words">{qaError}</span>
                </div>
                {lastFailedQa && (
                  <button
                    type="button"
                    disabled={qaLoading || cooldownSeconds > 0}
                    onClick={() =>
                      askQuestion(lastFailedQa.text, lastFailedQa.discipline, lastFailedQa.mode)
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-[#f0ead8] shrink-0 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {cooldownSeconds > 0 ? `Wait ${cooldownSeconds}s` : 'Retry'}
                  </button>
                )}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askQuestion();
              }}
              className="sticky bottom-2 sm:static bg-[#050b1d]/95 sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none p-2 sm:p-0 rounded-xl sm:rounded-none flex flex-col sm:flex-row gap-2.5 pt-2 sm:pt-3 border-t border-white/10 pb-safe"
            >
              <select
                aria-label="Science discipline"
                value={discipline}
                onChange={(e) => setDiscipline(e.target.value)}
                className="h-11 px-3 rounded-lg bg-[#020512] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#4ab8ff] shrink-0"
              >
                {DISCIPLINES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onFocus={(e) => e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest' })}
                placeholder={currentModeConfig.placeholder}
                maxLength={4000}
                className="flex-1 min-h-[44px] h-11 px-4 rounded-lg bg-[#020512] border border-white/15 text-sm text-[#f0ead8] placeholder:text-slate-500 focus:outline-none focus:border-[#4ab8ff]"
              />
              <button
                type="submit"
                disabled={qaLoading || cooldownSeconds > 0 || !question.trim()}
                className="h-11 px-5 rounded-lg bg-[#4ab8ff] hover:bg-[#3aa8ee] text-[#020512] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                {cooldownSeconds > 0 ? `Wait ${cooldownSeconds}s` : 'Ask'}
              </button>
            </form>
          </section>
        )}
          </div>
        </div>
      </div>
    </main>
  );
};

export default AiScience;
