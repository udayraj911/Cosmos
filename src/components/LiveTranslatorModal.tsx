import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Languages,
  Mic,
  MicOff,
  X,
  Volume2,
  AlertCircle,
  Loader2,
  Trash2,
  Radio,
} from 'lucide-react';
import { playSynthBeep } from '../utils/audio';

interface LiveTranslatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TranscriptEntry {
  id: string;
  role: 'input' | 'output';
  text: string;
  timestamp: string;
}

const TARGET_LANGUAGES = [
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'zh', label: 'Chinese (Mandarin)' },
  { code: 'hi', label: 'Hindi' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'ar', label: 'Arabic' },
  { code: 'it', label: 'Italian' },
  { code: 'ru', label: 'Russian' },
  { code: 'nl', label: 'Dutch' },
  { code: 'tr', label: 'Turkish' },
  { code: 'pl', label: 'Polish' },
  { code: 'vi', label: 'Vietnamese' },
  { code: 'th', label: 'Thai' },
  { code: 'id', label: 'Indonesian' },
  { code: 'sv', label: 'Swedish' },
  { code: 'uk', label: 'Ukrainian' },
  { code: 'en', label: 'English' },
];

const PRESET_VOICES = [
  { id: '', label: 'Mirror Speaker Voice (Default)' },
  { id: 'Kore', label: 'Kore (Balanced)' },
  { id: 'Zephyr', label: 'Zephyr (Bright)' },
  { id: 'Puck', label: 'Puck (Expressive)' },
  { id: 'Charon', label: 'Charon (Deep)' },
  { id: 'Fenrir', label: 'Fenrir (Warm)' },
];

function float32ToInt16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const floats = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    floats[i] = view.getInt16(i * 2, true) / 32768;
  }
  return floats;
}

export const LiveTranslatorModal: React.FC<LiveTranslatorModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [targetLang, setTargetLang] = useState('es');
  const [voiceName, setVoiceName] = useState('');
  const [echoTarget, setEchoTarget] = useState(false);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [isModelSpeaking, setIsModelSpeaking] = useState(false);
  const [inputTranscripts, setInputTranscripts] = useState<TranscriptEntry[]>([]);
  const [outputTranscripts, setOutputTranscripts] = useState<TranscriptEntry[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isLiveRef = useRef(false);
  const inputScrollRef = useRef<HTMLDivElement>(null);
  const outputScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (inputScrollRef.current) {
      inputScrollRef.current.scrollTop = inputScrollRef.current.scrollHeight;
    }
  }, [inputTranscripts]);

  useEffect(() => {
    if (outputScrollRef.current) {
      outputScrollRef.current.scrollTop = outputScrollRef.current.scrollHeight;
    }
  }, [outputTranscripts]);

  const stopPlaybackQueue = useCallback(() => {
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    activeSourcesRef.current.clear();
    if (outputAudioCtxRef.current) {
      nextStartTimeRef.current = outputAudioCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsModelSpeaking(false);
  }, []);

  const stopSession = useCallback(() => {
    isLiveRef.current = false;
    setMicLevel(0);
    stopPlaybackQueue();

    if (processorRef.current) {
      try {
        processorRef.current.onaudioprocess = null;
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    if (outputAudioCtxRef.current) {
      outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
    }

    if (wsRef.current) {
      try {
        if (
          wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING
        ) {
          wsRef.current.close();
        }
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
  }, [stopPlaybackQueue]);

  useEffect(() => {
    if (!isOpen) {
      stopSession();
    }
    return () => {
      stopSession();
    };
  }, [isOpen, stopSession]);

  const scheduleAudioChunk = useCallback((base64Pcm: string) => {
    const ctx = outputAudioCtxRef.current;
    if (!ctx) return;

    const floatData = base64PcmToFloat32(base64Pcm);
    if (floatData.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, floatData.length, 24000);
    audioBuffer.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const startTime = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
    nextStartTimeRef.current = startTime + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setIsModelSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsModelSpeaking(false);
      }
    };

    source.start(startTime);
  }, []);

  const appendTranscript = (
    setter: React.Dispatch<React.SetStateAction<TranscriptEntry[]>>,
    role: 'input' | 'output',
    chunk: string
  ) => {
    const trimmed = chunk;
    if (!trimmed) return;
    setter((prev) => {
      const now = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      if (prev.length === 0) {
        return [{ id: `${role}-${Date.now()}`, role, text: trimmed.trimStart(), timestamp: now }];
      }
      const last = prev[prev.length - 1];
      // Append smoothly to current utterance until it grows too long
      if (last.text.length < 240) {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: last.text + trimmed,
          timestamp: now,
        };
        return updated;
      }
      return [
        ...prev,
        { id: `${role}-${Date.now()}`, role, text: trimmed.trimStart(), timestamp: now },
      ];
    });
  };

  const startSession = async () => {
    setErrorMsg(null);
    setStatus('connecting');
    playSynthBeep(523.25, 0.1, 'sine', 0.07);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      mediaStreamRef.current = stream;
    } catch (err: any) {
      const msg =
        err?.name === 'NotAllowedError'
          ? 'Microphone permission denied. Please allow microphone access in your browser to use Live Translation.'
          : err?.message || 'Unable to access microphone.';
      setErrorMsg(msg);
      setStatus('error');
      return;
    }

    try {
      // 16kHz input capture context & 24kHz model output playback context
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await inputCtx.resume();
      await outputCtx.resume();

      inputAudioCtxRef.current = inputCtx;
      outputAudioCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const params = new URLSearchParams({
        targetLanguageCode: targetLang,
        echoTargetLanguage: String(echoTarget),
      });
      if (voiceName) {
        params.set('voiceName', voiceName);
      }

      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/translate?${params.toString()}`);
      wsRef.current = ws;

      ws.onopen = () => {
        isLiveRef.current = true;
        setStatus('live');
        playSynthBeep(659.25, 0.12, 'sine', 0.08);

        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        sourceNodeRef.current = source;
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (!isLiveRef.current || ws.readyState !== WebSocket.OPEN) return;
          const samples = e.inputBuffer.getChannelData(0);

          let sumSq = 0;
          for (let i = 0; i < samples.length; i++) {
            sumSq += samples[i] * samples[i];
          }
          const rms = Math.sqrt(sumSq / samples.length);
          setMicLevel(Math.min(1, rms * 8));

          const base64 = float32ToInt16Base64(samples);
          ws.send(JSON.stringify({ audio: base64 }));
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'inputTranscript' && msg.text) {
            appendTranscript(setInputTranscripts, 'input', msg.text);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            appendTranscript(setOutputTranscripts, 'output', msg.text);
          } else if (msg.type === 'audio' && msg.data) {
            scheduleAudioChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
          } else if (msg.type === 'error') {
            setErrorMsg(msg.message || 'Live translation session error.');
            setStatus('error');
            stopSession();
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        if (isLiveRef.current) {
          setErrorMsg('WebSocket connection error during live translation.');
          setStatus('error');
          stopSession();
        }
      };

      ws.onclose = (evt) => {
        if (isLiveRef.current) {
          isLiveRef.current = false;
          if (evt.code !== 1000 && evt.code !== 1005) {
            setErrorMsg(evt.reason || `Translation stream closed (code ${evt.code}).`);
            setStatus('error');
          } else {
            setStatus('idle');
          }
          stopSession();
        }
      };
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to start live translation session.');
      setStatus('error');
      stopSession();
    }
  };

  const selectedLangLabel =
    TARGET_LANGUAGES.find((l) => l.code === targetLang)?.label ?? targetLang;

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
            className="glass-panel w-full max-w-3xl max-h-[92dvh] rounded-2xl border border-[#30e8c0]/35 bg-[#04091b]/95 shadow-[0_0_60px_rgba(48,232,192,0.16)] flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#30e8c0]/15 border border-[#30e8c0]/40 flex items-center justify-center text-[#30e8c0] shrink-0">
                  <Languages className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-black text-xs sm:text-sm md:text-base tracking-[2px] sm:tracking-[3px] text-white uppercase truncate">
                    Universal Translator
                  </h2>
                  <p className="text-[10px] sm:text-[11px] font-mono text-slate-400 truncate">
                    Real-time speech-to-speech interpretation across 70+ languages
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopSession();
                  onClose();
                }}
                className="p-2.5 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                aria-label="Close Live Translator"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-5 flex-1">
              {/* Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-widest text-slate-400 block">
                    Target Language
                  </label>
                  <select
                    value={targetLang}
                    disabled={status === 'live' || status === 'connecting'}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white font-sans focus:outline-none focus:border-[#30e8c0] disabled:opacity-50 cursor-pointer"
                  >
                    {TARGET_LANGUAGES.map((lang) => (
                      <option key={lang.code} value={lang.code}>
                        {lang.label} ({lang.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] font-mono uppercase tracking-widest text-slate-400 block">
                    Output Voice
                  </label>
                  <select
                    value={voiceName}
                    disabled={status === 'live' || status === 'connecting'}
                    onChange={(e) => setVoiceName(e.target.value)}
                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white font-sans focus:outline-none focus:border-[#30e8c0] disabled:opacity-50 cursor-pointer"
                  >
                    {PRESET_VOICES.map((v) => (
                      <option key={v.id || 'mirror'} value={v.id}>
                        {v.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Echo toggle + Start/Stop */}
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-white/[0.03] border border-white/10">
                <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={echoTarget}
                    disabled={status === 'live' || status === 'connecting'}
                    onChange={(e) => setEchoTarget(e.target.checked)}
                    className="accent-[#30e8c0] w-4 h-4 cursor-pointer"
                  />
                  <span>Also repeat speech already in {selectedLangLabel}</span>
                </label>

                <div className="flex items-center gap-2">
                  {(inputTranscripts.length > 0 || outputTranscripts.length > 0) && (
                    <button
                      type="button"
                      onClick={() => {
                        setInputTranscripts([]);
                        setOutputTranscripts([]);
                      }}
                      className="px-3 py-2.5 rounded-xl border border-white/15 text-slate-300 hover:text-white hover:bg-white/5 text-xs font-mono uppercase flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Clear
                    </button>
                  )}

                  {status === 'live' ? (
                    <button
                      type="button"
                      onClick={() => {
                        playSynthBeep(330, 0.12, 'sine', 0.06);
                        stopSession();
                      }}
                      className="px-5 py-2.5 rounded-xl bg-red/20 hover:bg-red/30 border border-red/60 text-white font-display font-black text-xs tracking-widest uppercase flex items-center gap-2 transition-all cursor-pointer"
                    >
                      <MicOff className="w-4 h-4" /> Stop Interpreting
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={startSession}
                      disabled={status === 'connecting'}
                      className="px-5 py-2.5 rounded-xl bg-[#30e8c0] hover:bg-[#24cfa8] text-slate-950 font-display font-black text-xs tracking-widest uppercase flex items-center gap-2 transition-all shadow-[0_0_20px_rgba(48,232,192,0.3)] disabled:opacity-60 cursor-pointer"
                    >
                      {status === 'connecting' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Connecting...
                        </>
                      ) : (
                        <>
                          <Mic className="w-4 h-4" /> Start Live Translation
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Error Banner */}
              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red/10 border border-red/35 text-red-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
              )}

              {/* Live Audio Level Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4 px-3.5 sm:px-4 py-3 rounded-xl bg-slate-950/70 border border-white/10">
                <div className="flex items-center gap-2 sm:min-w-[140px]">
                  <Radio
                    className={`w-4 h-4 ${
                      status === 'live' ? 'text-[#30e8c0] animate-pulse' : 'text-slate-500'
                    }`}
                  />
                  <span className="text-[11px] font-mono uppercase tracking-wider text-slate-300">
                    {status === 'live'
                      ? 'Mic Live (16kHz)'
                      : status === 'connecting'
                      ? 'Opening Bridge...'
                      : 'Standby'}
                  </span>
                </div>

                <div className="w-full sm:flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#30e8c0] via-[#4ab8ff] to-[#e8b84b] transition-all duration-75"
                    style={{ width: `${status === 'live' ? Math.max(4, micLevel * 100) : 0}%` }}
                  />
                </div>

                <div className="flex items-center gap-1.5 sm:min-w-[130px] sm:justify-end">
                  <Volume2
                    className={`w-4 h-4 ${
                      isModelSpeaking ? 'text-[#e8b84b] animate-pulse' : 'text-slate-600'
                    }`}
                  />
                  <span className="text-[11px] font-mono uppercase text-slate-400">
                    {isModelSpeaking ? 'Speaking (24kHz)' : 'Audio Ready'}
                  </span>
                </div>
              </div>

              {/* Dual Live Transcripts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-white/10 bg-slate-950/75 p-4 flex flex-col h-56">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[#4ab8ff]">
                      Original Speech
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">Auto-Detect</span>
                  </div>
                  <div ref={inputScrollRef} className="flex-1 overflow-y-auto space-y-2 pr-1">
                    {inputTranscripts.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        Speak into your microphone after starting the session to see your live transcript here.
                      </p>
                    ) : (
                      inputTranscripts.map((entry) => (
                        <div key={entry.id} className="text-sm text-slate-200 leading-relaxed">
                          <span className="text-[10px] font-mono text-slate-500 mr-2">
                            {entry.timestamp}
                          </span>
                          {entry.text}
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[#30e8c0]/25 bg-slate-950/75 p-4 flex flex-col h-56">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/10">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[#30e8c0]">
                      Translated Output
                    </span>
                    <span className="text-[10px] font-mono text-[#e8b84b]">
                      {selectedLangLabel}
                    </span>
                  </div>
                  <div ref={outputScrollRef} className="flex-1 overflow-y-auto space-y-2 pr-1">
                    {outputTranscripts.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">
                        Translated speech audio plays automatically and captions appear here in real time.
                      </p>
                    ) : (
                      outputTranscripts.map((entry) => (
                        <div key={entry.id} className="text-sm text-[#f0ead8] leading-relaxed">
                          <span className="text-[10px] font-mono text-[#30e8c0]/70 mr-2">
                            {entry.timestamp}
                          </span>
                          {entry.text}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
