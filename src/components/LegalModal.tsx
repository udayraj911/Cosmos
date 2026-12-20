import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, FileText, X } from 'lucide-react';

export type LegalTab = 'privacy' | 'terms';

interface LegalModalProps {
  isOpen: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  isOpen,
  initialTab = 'privacy',
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);

  React.useEffect(() => {
    if (isOpen) setActiveTab(initialTab);
  }, [isOpen, initialTab]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[1400] bg-[#020512]/88 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[85vh] rounded-2xl border border-[#4ab8ff]/35 bg-[#04091b]/95 shadow-[0_0_50px_rgba(74,184,255,0.18)] flex flex-col overflow-hidden text-left"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                {activeTab === 'privacy' ? (
                  <Shield className="w-5 h-5 text-[#30e8c0]" />
                ) : (
                  <FileText className="w-5 h-5 text-[#4ab8ff]" />
                )}
                <div>
                  <h2 className="font-display font-black text-sm tracking-[3px] uppercase text-white">
                    {activeTab === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
                  </h2>
                  <p className="text-[10px] font-mono text-slate-400">
                    COSMOS — Climate &amp; Space Data Explorer (SC5)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                aria-label="Close legal dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-white/10 px-6 gap-2 bg-slate-950/40">
              <button
                type="button"
                onClick={() => setActiveTab('privacy')}
                className={`py-2.5 px-4 text-[11px] font-display font-bold uppercase tracking-widest border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'privacy'
                    ? 'border-[#30e8c0] text-[#30e8c0]'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('terms')}
                className={`py-2.5 px-4 text-[11px] font-display font-bold uppercase tracking-widest border-b-2 transition-colors cursor-pointer ${
                  activeTab === 'terms'
                    ? 'border-[#4ab8ff] text-[#4ab8ff]'
                    : 'border-transparent text-slate-400 hover:text-white'
                }`}
              >
                Terms of Service
              </button>
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto space-y-5 text-xs text-slate-300 leading-relaxed font-sans custom-scroll">
              {activeTab === 'privacy' ? (
                <>
                  <section className="space-y-1.5">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#30e8c0]">
                      1. Information We Collect
                    </h3>
                    <p>
                      When you sign in with Google, COSMOS stores your basic profile (display name,
                      email address, avatar URL, and optional cadet bio), your saved Cosmic Builder
                      projects, and your learning progress so they persist across sessions. Guest
                      exploration stores temporary workspace preferences in your browser&apos;s local
                      storage only.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#30e8c0]">
                      2. Camera &amp; Microphone Permissions
                    </h3>
                    <p>
                      Webcam access is optional and used exclusively in your browser for hand-gesture
                      controls. Microphone access is optional and used only when you actively launch
                      voice commands or Live Translation, streaming audio through our server bridge
                      strictly for real-time translation.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#30e8c0]">
                      3. Scientific Data &amp; AI Processing
                    </h3>
                    <p>
                      Prompts sent to the AI assistant, Smart Search, or Science Interpreter are
                      processed server-side using managed AI services without exposing service keys
                      in the browser. Single-turn queries are sent in stateless mode and are not
                      retained as training profiles by COSMOS.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#30e8c0]">
                      4. Data Security &amp; Retention
                    </h3>
                    <p>
                      Protected account endpoints verify your sign-in token on every request and
                      scope all saved builds and progress strictly to your user ID. You may delete
                      saved cosmic builds or clear local browser data at any time.
                    </p>
                  </section>
                </>
              ) : (
                <>
                  <section className="space-y-1.5">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#4ab8ff]">
                      1. Educational Purpose
                    </h3>
                    <p>
                      COSMOS is an educational scientific exploration platform built to help students
                      understand climate, Earth, space, physics, chemistry, biology, and mathematics
                      using interactive 3D visualisations and verified public scientific datasets.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#4ab8ff]">
                      2. Data Provenance &amp; Accuracy
                    </h3>
                    <p>
                      Real observational datasets retrieved from public agencies (such as NOAA, NASA,
                      Open-Meteo, and USGS) display their source and retrieval timestamp. AI-written
                      explanations are learning aids and should be cross-checked against the cited
                      primary scientific source for formal research or grading.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#4ab8ff]">
                      3. Acceptable Use &amp; Rate Limits
                    </h3>
                    <p>
                      Please use the platform respectfully. Automated scraping, abusing AI endpoints,
                      uploading harmful content, or attempting to bypass authentication or rate limits
                      is not permitted. API rate limits protect shared educational availability.
                    </p>
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#4ab8ff]">
                      4. Availability &amp; External Services
                    </h3>
                    <p>
                      Public third-party scientific APIs may occasionally be unavailable or rate
                      limited. When an external dataset cannot be reached, COSMOS reports the outage
                      clearly instead of presenting fabricated data as real observations.
                    </p>
                  </section>
                </>
              )}

              <p className="text-[10px] font-mono text-slate-500 pt-2 border-t border-white/10">
                Last updated: December 2026
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
