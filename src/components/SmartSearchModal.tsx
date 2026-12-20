import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Sparkles,
  Image as ImageIcon,
  Music,
  X,
  Loader2,
  AlertCircle,
  GitCompare,
  Trash2,
} from 'lucide-react';
import { playSynthBeep } from '../utils/audio';
import { apiPostJson, getErrorMessage } from '../lib/apiClient';

interface SmartSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type CategoryFilter =
  | 'all'
  | 'universe'
  | 'galaxy'
  | 'system'
  | 'planet'
  | 'phenomena';

interface SearchResultItem {
  id: string;
  key: string;
  name: string;
  category: Exclude<CategoryFilter, 'all'>;
  subtitle: string;
  description: string;
  fact: string;
  color: string;
  stats: string;
  similarity: number;
  scorePercent: number;
}

interface EncodedMedia {
  name: string;
  mimeType: string;
  data: string;
  previewUrl?: string;
}

function readFileAsBase64(file: File): Promise<EncodedMedia> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve({
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        data: base64,
        previewUrl: file.type.startsWith('image/') ? result : undefined,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

const SAMPLE_QUERIES = [
  'Worlds where time slows down near black holes',
  'Frozen dwarf planet with nitrogen glacier heart',
  'Colliding galaxies forming a ring of newborn stars',
  'Antimatter universe with reversed charge and time',
  'Hot toxic greenhouse planet covered in sulfuric acid',
];

const CATEGORIES: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'All Archive' },
  { id: 'universe', label: 'Universes' },
  { id: 'galaxy', label: 'Galaxies' },
  { id: 'system', label: 'Systems' },
  { id: 'planet', label: 'Planets' },
  { id: 'phenomena', label: 'Phenomena' },
];

export const SmartSearchModal: React.FC<SmartSearchModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [mode, setMode] = useState<'search' | 'compare'>('search');

  // Search state
  const [queryText, setQueryText] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [imageFile, setImageFile] = useState<EncodedMedia | null>(null);
  const [audioFile, setAudioFile] = useState<EncodedMedia | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [meta, setMeta] = useState<{ indexedCount: number; dimensions: number } | null>(null);

  // Compare state
  const [compareTextA, setCompareTextA] = useState('');
  const [compareTextB, setCompareTextB] = useState('');
  const [compareImageA, setCompareImageA] = useState<EncodedMedia | null>(null);
  const [compareImageB, setCompareImageB] = useState<EncodedMedia | null>(null);
  const [compareScore, setCompareScore] = useState<{ similarity: number; scorePercent: number; dimensions: number } | null>(null);
  const [isComparing, setIsComparing] = useState(false);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const compareImgARef = useRef<HTMLInputElement>(null);
  const compareImgBRef = useRef<HTMLInputElement>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const compareAbortRef = useRef<AbortController | null>(null);

  const runSearch = async (overrideText?: string, overrideCat?: CategoryFilter) => {
    const text = (overrideText ?? queryText).trim();
    const cat = overrideCat ?? category;

    if (!text && !imageFile && !audioFile) {
      setErrorMsg('Enter a search phrase or attach an image/audio file to match.');
      return;
    }

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setErrorMsg(null);
    setIsSearching(true);
    playSynthBeep(480, 0.08, 'sine', 0.05);

    try {
      const data = await apiPostJson<{
        results?: SearchResultItem[];
        indexedCount: number;
        dimensions: number;
      }>(
        '/api/search/match',
        {
          text: text || undefined,
          image: imageFile ? { data: imageFile.data, mimeType: imageFile.mimeType } : undefined,
          audio: audioFile ? { data: audioFile.data, mimeType: audioFile.mimeType } : undefined,
          category: cat,
          limit: 12,
        },
        { signal: controller.signal },
      );

      if (!controller.signal.aborted) {
        setResults(data.results || []);
        setMeta({ indexedCount: data.indexedCount, dimensions: data.dimensions });
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setErrorMsg(getErrorMessage(err, 'Failed to run semantic search.'));
    } finally {
      if (searchAbortRef.current === controller) {
        setIsSearching(false);
      }
    }
  };

  const runCompare = async () => {
    if ((!compareTextA.trim() && !compareImageA) || (!compareTextB.trim() && !compareImageB)) {
      setErrorMsg('Provide text or an image for both Item A and Item B to compute similarity.');
      return;
    }

    compareAbortRef.current?.abort();
    const controller = new AbortController();
    compareAbortRef.current = controller;

    setErrorMsg(null);
    setIsComparing(true);
    playSynthBeep(520, 0.08, 'sine', 0.05);

    try {
      const data = await apiPostJson<{
        similarity: number;
        scorePercent: number;
        dimensions: number;
      }>(
        '/api/search/compare',
        {
          a: {
            text: compareTextA.trim() || undefined,
            image: compareImageA ? { data: compareImageA.data, mimeType: compareImageA.mimeType } : undefined,
          },
          b: {
            text: compareTextB.trim() || undefined,
            image: compareImageB ? { data: compareImageB.data, mimeType: compareImageB.mimeType } : undefined,
          },
        },
        { signal: controller.signal },
      );

      if (!controller.signal.aborted) {
        setCompareScore({
          similarity: data.similarity,
          scorePercent: data.scorePercent,
          dimensions: data.dimensions,
        });
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      setErrorMsg(getErrorMessage(err, 'Failed to compare inputs.'));
    } finally {
      if (compareAbortRef.current === controller) {
        setIsComparing(false);
      }
    }
  };

  const handleImagePick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (m: EncodedMedia | null) => void
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Please select an image smaller than 10 MB.');
      return;
    }
    try {
      setter(await readFileAsBase64(file));
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAudioPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      setErrorMsg('Please select an audio clip smaller than 12 MB.');
      return;
    }
    try {
      setAudioFile(await readFileAsBase64(file));
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load audio file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[1300] bg-[#020512]/88 backdrop-blur-md flex items-center justify-center p-2.5 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 18 }}
            transition={{ type: 'spring', damping: 24, stiffness: 220 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-4xl max-h-[92dvh] rounded-2xl border border-[#4ab8ff]/35 bg-[#04091b]/95 shadow-[0_0_60px_rgba(74,184,255,0.16)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#4ab8ff]/15 border border-[#4ab8ff]/40 flex items-center justify-center text-[#4ab8ff] shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-black text-xs sm:text-sm md:text-base tracking-[2px] sm:tracking-[3px] text-white uppercase truncate">
                    Smart Search &amp; Match
                  </h2>
                  <p className="text-[10px] sm:text-[11px] font-mono text-slate-400 truncate">
                    Multimodal semantic matching across text, images, and audio
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex bg-slate-950/90 border border-white/10 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('search');
                      setErrorMsg(null);
                    }}
                    className={`px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-lg text-[10px] sm:text-[11px] font-mono uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer ${
                      mode === 'search'
                        ? 'bg-[#4ab8ff]/20 text-[#4ab8ff] border border-[#4ab8ff]/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Search className="w-3.5 h-3.5" /> Archive Search
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('compare');
                      setErrorMsg(null);
                    }}
                    className={`px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-lg text-[10px] sm:text-[11px] font-mono uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer ${
                      mode === 'compare'
                        ? 'bg-[#e8b84b]/20 text-[#e8b84b] border border-[#e8b84b]/40'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <GitCompare className="w-3.5 h-3.5" /> Compare Similarity
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close Smart Search"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1">
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red/10 border border-red/35 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {mode === 'search' ? (
                <>
                  {/* Query Form */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      runSearch();
                    }}
                    className="space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={queryText}
                          onChange={(e) => setQueryText(e.target.value)}
                          placeholder="Describe a world, galaxy, or phenomenon by meaning..."
                          className="w-full bg-slate-950 border border-white/15 rounded-xl pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4ab8ff]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={isSearching}
                        className="px-6 py-3 rounded-xl bg-[#4ab8ff] hover:bg-[#38a4e8] text-slate-950 font-display font-black text-xs tracking-widest uppercase flex items-center justify-center gap-2 transition-all shadow-[0_0_20px_rgba(74,184,255,0.28)] disabled:opacity-60 cursor-pointer"
                      >
                        {isSearching ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Matching...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-4 h-4" /> Match
                          </>
                        )}
                      </button>
                    </div>

                    {/* Multimodal attachments + Category filter */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={imageInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => handleImagePick(e, setImageFile)}
                        />
                        <button
                          type="button"
                          onClick={() => imageInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-[#4ab8ff]" />
                          {imageFile ? 'Replace Image' : 'Attach Image'}
                        </button>

                        <input
                          ref={audioInputRef}
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={handleAudioPick}
                        />
                        <button
                          type="button"
                          onClick={() => audioInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-lg border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-xs text-slate-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <Music className="w-3.5 h-3.5 text-[#e8b84b]" />
                          {audioFile ? 'Replace Audio' : 'Attach Audio'}
                        </button>

                        {imageFile && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#4ab8ff]/10 border border-[#4ab8ff]/30 text-[11px] text-slate-200">
                            {imageFile.previewUrl && (
                              <img
                                src={imageFile.previewUrl}
                                alt={imageFile.name}
                                className="w-4 h-4 rounded object-cover"
                              />
                            )}
                            <span className="max-w-[120px] truncate">{imageFile.name}</span>
                            <button
                              type="button"
                              onClick={() => setImageFile(null)}
                              className="text-slate-400 hover:text-white cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </span>
                        )}

                        {audioFile && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#e8b84b]/10 border border-[#e8b84b]/30 text-[11px] text-slate-200">
                            <span className="max-w-[120px] truncate">{audioFile.name}</span>
                            <button
                              type="button"
                              onClick={() => setAudioFile(null)}
                              className="text-slate-400 hover:text-white cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {CATEGORIES.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setCategory(c.id);
                              if (results.length > 0 && (queryText.trim() || imageFile || audioFile)) {
                                runSearch(undefined, c.id);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-mono uppercase tracking-wider border transition-colors cursor-pointer ${
                              category === c.id
                                ? 'bg-[#30e8c0]/15 border-[#30e8c0]/50 text-[#30e8c0]'
                                : 'bg-transparent border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {c.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Sample Prompts */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {SAMPLE_QUERIES.map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => {
                            setQueryText(q);
                            runSearch(q);
                          }}
                          className="text-[11px] px-2.5 py-1 rounded-lg bg-white/[0.03] hover:bg-[#4ab8ff]/15 border border-white/10 hover:border-[#4ab8ff]/40 text-slate-300 transition-colors cursor-pointer"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </form>

                  {/* Results */}
                  {meta && (
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 border-b border-white/10 pb-2">
                      <span>
                        Ranked across {meta.indexedCount} cosmic archive entries
                      </span>
                      <span>Vector dims: {meta.dimensions}</span>
                    </div>
                  )}

                  {isSearching ? (
                    <div className="py-12 flex flex-col items-center gap-3 text-slate-400">
                      <Loader2 className="w-7 h-7 animate-spin text-[#4ab8ff]" />
                      <span className="text-xs font-mono uppercase tracking-widest">
                        Computing embeddings &amp; cosine similarity...
                      </span>
                    </div>
                  ) : results.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-white/10 rounded-xl">
                      Enter a natural language query or attach an image or audio clip to find the closest cosmic matches by meaning.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {results.map((item, idx) => (
                        <div
                          key={item.key}
                          className="rounded-xl p-4 bg-slate-950/80 border border-white/10 hover:border-[#4ab8ff]/40 transition-colors flex flex-col gap-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-3 h-3 rounded-full flex-shrink-0"
                                style={{
                                  backgroundColor: item.color,
                                  boxShadow: `0 0 10px ${item.color}`,
                                }}
                              />
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-white truncate">
                                  #{idx + 1} {item.name}
                                </div>
                                <div className="text-[10px] font-mono uppercase text-slate-400 truncate">
                                  {item.subtitle}
                                </div>
                              </div>
                            </div>

                            <span className="px-2 py-0.5 rounded-md bg-[#30e8c0]/15 border border-[#30e8c0]/40 text-[#30e8c0] font-mono text-[11px] font-bold flex-shrink-0">
                              {item.scorePercent.toFixed(1)}%
                            </span>
                          </div>

                          <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.max(4, Math.min(100, item.scorePercent))}%`,
                                background: `linear-gradient(90deg, ${item.color}, #30e8c0)`,
                              }}
                            />
                          </div>

                          <p className="text-xs text-slate-300 leading-relaxed">
                            {item.description}
                          </p>
                          <div className="text-[10px] font-mono text-slate-500 border-t border-white/5 pt-2">
                            {item.stats}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                /* Direct Multimodal Compare Mode */
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl p-4 bg-slate-950/80 border border-white/10 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono uppercase tracking-widest text-[#4ab8ff]">
                          Item A
                        </span>
                        <input
                          ref={compareImgARef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => handleImagePick(e, setCompareImageA)}
                        />
                        <button
                          type="button"
                          onClick={() => compareImgARef.current?.click()}
                          className="text-[11px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          {compareImageA ? 'Change Image' : 'Add Image'}
                        </button>
                      </div>
                      <textarea
                        value={compareTextA}
                        onChange={(e) => setCompareTextA(e.target.value)}
                        rows={4}
                        placeholder="Enter description, concept, or prompt for Item A..."
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#4ab8ff] resize-none"
                      />
                      {compareImageA?.previewUrl && (
                        <div className="flex items-center gap-2 text-xs text-slate-300">
                          <img
                            src={compareImageA.previewUrl}
                            alt="Item A"
                            className="w-12 h-12 rounded-lg object-cover border border-white/15"
                          />
                          <span className="truncate flex-1">{compareImageA.name}</span>
                          <button
                            type="button"
                            onClick={() => setCompareImageA(null)}
                            className="text-slate-400 hover:text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl p-4 bg-slate-950/80 border border-white/10 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono uppercase tracking-widest text-[#e8b84b]">
                          Item B
                        </span>
                        <input
                          ref={compareImgBRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => handleImagePick(e, setCompareImageB)}
                        />
                        <button
                          type="button"
                          onClick={() => compareImgBRef.current?.click()}
                          className="text-[11px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          {compareImageB ? 'Change Image' : 'Add Image'}
                        </button>
                      </div>
                      <textarea
                        value={compareTextB}
                        onChange={(e) => setCompareTextB(e.target.value)}
                        rows={4}
                        placeholder="Enter description, concept, or prompt for Item B..."
                        className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#e8b84b] resize-none"
                      />
                      {compareImageB?.previewUrl && (
                        <div className="flex items-center gap-2 text-xs text-slate-300">
                          <img
                            src={compareImageB.previewUrl}
                            alt="Item B"
                            className="w-12 h-12 rounded-lg object-cover border border-white/15"
                          />
                          <span className="truncate flex-1">{compareImageB.name}</span>
                          <button
                            type="button"
                            onClick={() => setCompareImageB(null)}
                            className="text-slate-400 hover:text-white cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-center">
                    <button
                      type="button"
                      onClick={runCompare}
                      disabled={isComparing}
                      className="px-6 py-3 rounded-xl bg-[#e8b84b] hover:bg-[#d9a83e] text-slate-950 font-display font-black text-xs tracking-widest uppercase flex items-center gap-2 shadow-[0_0_20px_rgba(232,184,75,0.28)] disabled:opacity-60 cursor-pointer"
                    >
                      {isComparing ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Calculating...
                        </>
                      ) : (
                        <>
                          <GitCompare className="w-4 h-4" /> Compute Cosine Similarity
                        </>
                      )}
                    </button>
                  </div>

                  {compareScore && (
                    <div className="rounded-xl p-6 bg-slate-950/90 border border-[#30e8c0]/35 text-center space-y-2">
                      <div className="text-[11px] font-mono uppercase tracking-widest text-slate-400">
                        Semantic Similarity Score
                      </div>
                      <div className="font-display font-black text-4xl text-[#30e8c0]">
                        {compareScore.scorePercent.toFixed(1)}%
                      </div>
                      <div className="max-w-md mx-auto h-2.5 bg-white/10 rounded-full overflow-hidden mt-2">
                        <div
                          className="h-full bg-gradient-to-r from-[#4ab8ff] via-[#30e8c0] to-[#e8b84b]"
                          style={{
                            width: `${Math.max(2, Math.min(100, compareScore.scorePercent))}%`,
                          }}
                        />
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 pt-1">
                        cos(&theta;) = {compareScore.similarity.toFixed(4)} &bull; {compareScore.dimensions} dimensions
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
