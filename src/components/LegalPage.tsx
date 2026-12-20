import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  Shield,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { ConfirmModal } from './ConfirmModal';
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_ENTITY_NAME,
  LEGAL_JURISDICTION,
  LEGAL_LAST_UPDATED,
  LEGAL_POSTAL_ADDRESS,
  PRIVACY_POLICY_VERSION,
  TERMS_VERSION,
  clearCosmosLocalData,
} from '../lib/legal';
import type { AppView } from '../types/science';

interface LegalPageProps {
  doc: 'privacy' | 'terms';
  onNavigate: (view: AppView) => void;
  onBack: () => void;
}

interface TocItem {
  id: string;
  label: string;
}

const PRIVACY_TOC: TocItem[] = [
  { id: 'overview', label: '1. Overview & Legal Scope' },
  { id: 'registration-profile', label: '2. Registration, Email & Profile Data' },
  { id: 'user-content', label: '3. Questions, Saved Work & AI Processing' },
  { id: 'device-features', label: '4. Local Storage, Camera & Microphone' },
  { id: 'technical-logs', label: '5. Technical Logs & Security Events' },
  { id: 'cookies-analytics', label: '6. Cookies & Analytics (Honest Disclosure)' },
  { id: 'service-providers', label: '7. Third-Party Providers & APIs' },
  { id: 'purposes', label: '8. Why Each Category Is Processed' },
  { id: 'retention', label: '9. Data Retention Periods' },
  { id: 'security', label: '10. Data Security Measures' },
  { id: 'rights', label: '11. Your Data Rights & Deletion' },
  { id: 'student-privacy', label: '12. Student & Youth Privacy' },
  { id: 'sharing', label: '13. Data Sharing & Changes' },
  { id: 'contact', label: '14. Contact & Legal Entity' },
];

const TERMS_TOC: TocItem[] = [
  { id: 'acceptance', label: '1. Acceptance & Draft Status' },
  { id: 'safety-disclaimer', label: '2. Scientific & Safety Disclaimer' },
  { id: 'accounts', label: '3. Accounts & Responsibilities' },
  { id: 'acceptable-use', label: '4. Acceptable Use & Prohibited Activities' },
  { id: 'ip', label: '5. Intellectual Property' },
  { id: 'datasets', label: '6. Scientific Dataset Attribution & APIs' },
  { id: 'ai-limitations', label: '7. AI Limitations & Scientific Accuracy' },
  { id: 'availability', label: '8. Service Availability & Liability' },
  { id: 'changes-termination', label: '9. Changes, Suspension & Termination' },
  { id: 'governing-law', label: '10. Governing Law & Contact' },
];

export const LegalPage: React.FC<LegalPageProps> = ({ doc, onNavigate, onBack }) => {
  const { currentUser, userProfile, consents, exportMyData, deleteMyAccount, recordConsent, updateCadetBio } =
    useFirebase();

  const [actionBusy, setActionBusy] = useState<'export' | 'delete-account' | 'clear-local' | 'consent' | 'profile' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [confirmClearLocalOpen, setConfirmClearLocalOpen] = useState(false);
  const [confirmDeleteAccountOpen, setConfirmDeleteAccountOpen] = useState(false);
  const [editDisplayName, setEditDisplayName] = useState(userProfile?.displayName || currentUser?.displayName || '');
  const [editSector, setEditSector] = useState(userProfile?.sector || '');
  const [showProfileEditor, setShowProfileEditor] = useState(false);

  const isPrivacy = doc === 'privacy';
  const accent = isPrivacy ? 'text-[#30e8c0]' : 'text-[#4ab8ff]';
  const toc = isPrivacy ? PRIVACY_TOC : TERMS_TOC;

  const latestConsentByType = useMemo(() => {
    const privacy = consents.find((c) => c.documentType === 'privacy_policy');
    const terms = consents.find((c) => c.documentType === 'terms_and_conditions');
    return { privacy, terms };
  }, [consents]);

  const handleLinkSwitch = (e: React.MouseEvent<HTMLAnchorElement>, target: AppView) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setFeedback(null);
    onNavigate(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExportData = async () => {
    setActionBusy('export');
    setFeedback(null);
    try {
      const data = await exportMyData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cosmos-personal-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        kind: 'ok',
        text: 'Your Cloud SQL account data, saved systems, progress, and consent records were downloaded as JSON.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to export account data right now.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleConfirmClearLocal = () => {
    setConfirmClearLocalOpen(false);
    setActionBusy('clear-local');
    const removed = clearCosmosLocalData();
    setActionBusy(null);
    setFeedback({
      kind: 'ok',
      text: `Cleared ${removed} COSMOS local browser storage item(s) on this device.`,
    });
  };

  const handleConfirmDeleteAccount = async () => {
    setConfirmDeleteAccountOpen(false);
    setActionBusy('delete-account');
    setFeedback(null);
    try {
      await deleteMyAccount();
      clearCosmosLocalData();
      setFeedback({
        kind: 'ok',
        text: 'Your account, Cloud SQL records, and local workspace data have been permanently deleted.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Account deletion did not complete.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleRecordCurrentConsent = async () => {
    setActionBusy('consent');
    setFeedback(null);
    try {
      await recordConsent(PRIVACY_POLICY_VERSION, TERMS_VERSION, 'legal_page');
      setFeedback({
        kind: 'ok',
        text: `Recorded your acceptance of Privacy Policy ${PRIVACY_POLICY_VERSION} and Terms ${TERMS_VERSION}.`,
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to save consent record.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleSaveProfileCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBusy('profile');
    setFeedback(null);
    try {
      await updateCadetBio({
        displayName: editDisplayName.trim(),
        sector: editSector.trim(),
      });
      setShowProfileEditor(false);
      setFeedback({
        kind: 'ok',
        text: 'Your profile details were updated in Cloud SQL.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to update profile.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  return (
    <div className="relative z-10 min-h-[100dvh] w-full text-slate-200 pt-16 sm:pt-20 pb-24 px-4 sm:px-6 lg:px-8 print:bg-white print:text-black print:pt-4">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/15 bg-slate-950/70 hover:bg-slate-900 text-xs font-mono uppercase tracking-wider text-slate-200 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to COSMOS</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/privacy-policy"
              onClick={(e) => handleLinkSwitch(e, 'privacy-policy')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider border transition-colors ${
                isPrivacy
                  ? 'border-[#30e8c0]/60 bg-[#30e8c0]/15 text-[#30e8c0]'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
              }`}
            >
              Privacy Policy
            </a>
            <a
              href="/terms-and-conditions"
              onClick={(e) => handleLinkSwitch(e, 'terms-and-conditions')}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider border transition-colors ${
                !isPrivacy
                  ? 'border-[#4ab8ff]/60 bg-[#4ab8ff]/15 text-[#4ab8ff]'
                  : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25'
              }`}
            >
              Terms &amp; Conditions
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono uppercase tracking-wider border border-white/10 bg-white/[0.03] text-slate-300 hover:text-white hover:border-white/25 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Print</span>
            </button>
          </div>
        </div>

        {/* Draft Legal Review Banner */}
        <div
          role="note"
          className="rounded-2xl border border-amber-400/40 bg-amber-950/30 p-4 sm:p-5 flex items-start gap-3"
        >
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1 text-xs sm:text-sm leading-relaxed">
            <p className="font-semibold text-amber-200 uppercase tracking-wide text-xs">
              Draft Document — Pending Human &amp; Qualified Legal Review
            </p>
            <p className="text-amber-100/90">
              This page honestly describes how the current COSMOS codebase handles data and third-party
              services. It is a working draft containing bracketed placeholders (such as{' '}
              <span className="font-mono">{LEGAL_ENTITY_NAME}</span>) and does not constitute legal
              advice or guarantee regulatory compliance. It must be reviewed and approved by qualified
              legal counsel before public launch.
            </p>
          </div>
        </div>

        {/* Document Header */}
        <header className="rounded-2xl border border-white/10 bg-slate-950/80 backdrop-blur-md p-6 sm:p-8 space-y-3">
          <div className="flex items-center gap-3">
            {isPrivacy ? (
              <Shield className="w-7 h-7 text-[#30e8c0]" aria-hidden="true" />
            ) : (
              <FileText className="w-7 h-7 text-[#4ab8ff]" aria-hidden="true" />
            )}
            <h1 className="text-2xl sm:text-3xl font-display font-black tracking-wide text-white">
              {isPrivacy ? 'Privacy Policy' : 'Terms and Conditions'}
            </h1>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs font-mono text-slate-400">
            <span>
              Version: <strong className={accent}>{isPrivacy ? PRIVACY_POLICY_VERSION : TERMS_VERSION}</strong>
            </span>
            <span>Last Updated: {LEGAL_LAST_UPDATED}</span>
            <span>Effective Date: {LEGAL_EFFECTIVE_DATE}</span>
          </div>
        </header>

        {/* Main Content Layout with Table of Contents */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
          <details className="lg:hidden rounded-2xl border border-white/10 bg-slate-950/75 p-4 print:hidden">
            <summary className="text-xs font-mono uppercase tracking-widest text-slate-300 cursor-pointer list-none flex items-center justify-between min-h-[36px]">
              <span>On This Page ({toc.length} sections)</span>
              <span className="text-[#30e8c0]">Toggle</span>
            </summary>
            <nav aria-label="Document sections" className="space-y-1 mt-3 pt-2 border-t border-white/10">
              {toc.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="block text-xs text-slate-300 hover:text-white leading-snug py-2 px-2 rounded-lg hover:bg-white/5 transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </details>

          <aside className="hidden lg:block lg:col-span-1 lg:sticky lg:top-24 rounded-2xl border border-white/10 bg-slate-950/75 p-4 print:hidden">
            <h2 className="text-[11px] font-mono uppercase tracking-widest text-slate-400 mb-3">
              On This Page
            </h2>
            <nav aria-label="Document sections" className="space-y-1.5">
              {toc.map((item) => (
                <a
                  key={item.id}
                  href={`#${item.id}`}
                  className="block text-xs text-slate-300 hover:text-white leading-snug py-1 px-2 rounded-lg hover:bg-white/5 transition-colors"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </aside>

          <main className="lg:col-span-3 space-y-6 text-sm leading-relaxed text-slate-300">
            {feedback && (
              <div
                role="status"
                className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                  feedback.kind === 'ok'
                    ? 'border-[#30e8c0]/40 bg-[#30e8c0]/10 text-[#9bf5df]'
                    : 'border-red-500/40 bg-red-950/40 text-red-200'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{feedback.text}</span>
              </div>
            )}

            {isPrivacy ? (
              <PrivacyPolicyBody
                currentUser={Boolean(currentUser)}
                userProfileEmail={currentUser?.email || null}
                userDisplayName={userProfile?.displayName || currentUser?.displayName || null}
                userSector={userProfile?.sector || null}
                latestPrivacyConsent={latestConsentByType.privacy?.acceptedAt || null}
                latestTermsConsent={latestConsentByType.terms?.acceptedAt || null}
                latestPrivacyVersion={latestConsentByType.privacy?.documentVersion || null}
                actionBusy={actionBusy}
                showProfileEditor={showProfileEditor}
                editDisplayName={editDisplayName}
                editSector={editSector}
                onEditDisplayName={setEditDisplayName}
                onEditSector={setEditSector}
                onToggleProfileEditor={() => {
                  setEditDisplayName(userProfile?.displayName || currentUser?.displayName || '');
                  setEditSector(userProfile?.sector || '');
                  setShowProfileEditor((v) => !v);
                }}
                onSaveProfile={handleSaveProfileCorrection}
                onExportData={handleExportData}
                onOpenClearLocal={() => setConfirmClearLocalOpen(true)}
                onOpenDeleteAccount={() => setConfirmDeleteAccountOpen(true)}
                onRecordConsent={handleRecordCurrentConsent}
              />
            ) : (
              <TermsBody />
            )}
          </main>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmClearLocalOpen}
        title="Clear Local COSMOS Browser Data?"
        description="This removes COSMOS workspace data saved on this device, including locally saved universes, quiz scores, builder drafts, and legacy demo registration entries. It does not delete your signed-in Cloud SQL account."
        confirmLabel="Clear Local Data"
        cancelLabel="Cancel"
        variant="danger"
        onCancel={() => setConfirmClearLocalOpen(false)}
        onConfirm={handleConfirmClearLocal}
      />

      <ConfirmModal
        isOpen={confirmDeleteAccountOpen}
        title="Permanently Delete Account & Data?"
        description="This permanently deletes your COSMOS profile, saved Cosmos Builder systems, quiz progress, and consent records from Cloud SQL, deletes your Firebase Authentication sign-in record, and clears COSMOS local browser data on this device. This action cannot be undone."
        confirmLabel="Delete Account Permanently"
        cancelLabel="Cancel"
        variant="danger"
        onCancel={() => setConfirmDeleteAccountOpen(false)}
        onConfirm={() => {
          void handleConfirmDeleteAccount();
        }}
      />
    </div>
  );
};

interface PrivacyBodyProps {
  currentUser: boolean;
  userProfileEmail: string | null;
  userDisplayName: string | null;
  userSector: string | null;
  latestPrivacyConsent: string | null;
  latestTermsConsent: string | null;
  latestPrivacyVersion: string | null;
  actionBusy: string | null;
  showProfileEditor: boolean;
  editDisplayName: string;
  editSector: string;
  onEditDisplayName: (v: string) => void;
  onEditSector: (v: string) => void;
  onToggleProfileEditor: () => void;
  onSaveProfile: (e: React.FormEvent) => void;
  onExportData: () => void;
  onOpenClearLocal: () => void;
  onOpenDeleteAccount: () => void;
  onRecordConsent: () => void;
}

const SectionCard: React.FC<{ id: string; title: string; children: React.ReactNode }> = ({
  id,
  title,
  children,
}) => (
  <section
    id={id}
    className="scroll-mt-24 rounded-2xl border border-white/10 bg-slate-950/75 p-5 sm:p-6 space-y-3"
  >
    <h2 className="text-lg font-display font-bold text-white tracking-wide">{title}</h2>
    <div className="space-y-2.5 text-sm text-slate-300 leading-relaxed">{children}</div>
  </section>
);

const PrivacyPolicyBody: React.FC<PrivacyBodyProps> = ({
  currentUser,
  userProfileEmail,
  userDisplayName,
  userSector,
  latestPrivacyConsent,
  latestTermsConsent,
  latestPrivacyVersion,
  actionBusy,
  showProfileEditor,
  editDisplayName,
  editSector,
  onEditDisplayName,
  onEditSector,
  onToggleProfileEditor,
  onSaveProfile,
  onExportData,
  onOpenClearLocal,
  onOpenDeleteAccount,
  onRecordConsent,
}) => (
  <>
    <SectionCard id="overview" title="1. Overview & Honest Architecture Summary">
      <p>
        COSMOS (&ldquo;we&rdquo;, &ldquo;our&rdquo;, operated by <strong className="text-white">{LEGAL_ENTITY_NAME}</strong>)
        is an educational science exploration application. This policy explains what data COSMOS
        actually collects, stores, sends to third parties, and lets you export or delete.
      </p>
      <p>
        <strong className="text-white">Infrastructure accuracy note:</strong> COSMOS uses{' '}
        <strong className="text-[#30e8c0]">Firebase Authentication (Google Sign-In)</strong> for
        account sign-in and <strong className="text-[#30e8c0]">Google Cloud SQL (PostgreSQL)</strong>{' '}
        for persistent server-side account data. COSMOS does <strong className="text-white">not</strong>{' '}
        use Supabase in its active runtime (an unused legacy migration file may exist in the source
        repository and is not connected to any live backend).
      </p>
    </SectionCard>

    <SectionCard id="registration-profile" title="2. Information Collected During Registration & Profile Setup">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong className="text-white">Google Sign-In / Firebase Authentication:</strong> Unique user
          ID (UID), email address, display name, and Google profile photo URL (when provided).
        </li>
        <li>
          <strong className="text-white">Optional COSMOS Profile Fields:</strong> Display name,
          division, sector, and quote that you enter or update during onboarding or in settings.
        </li>
        <li>
          <strong className="text-white">Consent Records:</strong> Document type
          (<code className="text-xs font-mono">privacy_policy</code> or{' '}
          <code className="text-xs font-mono">terms_and_conditions</code>), document version,
          acceptance timestamp, and signup source (stored in Cloud SQL table{' '}
          <code className="text-xs font-mono">user_consents</code>).
        </li>
        <li>
          <strong className="text-amber-200">Legacy Local Demo Form Notice:</strong> The welcome modal
          includes an offline demo signup/signin tab and a simulated bioprint lock that write entries
          only to your browser&apos;s <code className="text-xs font-mono">localStorage</code> (including
          demo email/password entries in plain text under{' '}
          <code className="text-xs font-mono">cosmos_registered_users</code> and{' '}
          <code className="text-xs font-mono">cosmos_last_saved_credentials</code>). Those entries are{' '}
          <strong className="text-white">not transmitted to COSMOS servers</strong>. Do not enter real
          or reused passwords into that local demo form. Use Google Sign-In for authenticated cloud
          accounts.
        </li>
      </ul>
    </SectionCard>

    <SectionCard id="user-content" title="3. User-Generated Questions, Saved Work & AI Conversations">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong className="text-white">Saved Cosmos Builder Systems &amp; Progress:</strong> When
          signed in with Google, your saved universe titles, serialized builder page JSON, game high
          scores, and completed mission IDs are stored in Cloud SQL (
          <code className="text-xs font-mono">cosmos_systems</code> and{' '}
          <code className="text-xs font-mono">user_progress</code>).
        </li>
        <li>
          <strong className="text-white">Saved Charts &amp; Preferences:</strong> Workspace drafts,
          custom planets, universe slots, and quiz stats are stored locally in browser{' '}
          <code className="text-xs font-mono">localStorage</code>.
        </li>
        <li>
          <strong className="text-white">User-Generated Questions &amp; AI Conversations:</strong>{' '}
          Questions you submit to chat (<code className="text-xs font-mono">/api/chat</code>), dataset
          interpretation (<code className="text-xs font-mono">/api/ai/interpret</code>), AI Science
          explanations (<code className="text-xs font-mono">/api/ai/science</code>), and Smart Search (
          <code className="text-xs font-mono">/api/search/match</code>,{' '}
          <code className="text-xs font-mono">/api/search/compare</code>) are sent through our server to
          Google Gemini for generating a response. COSMOS sets <code className="text-xs font-mono">store: false</code>{' '}
          on Interactions API calls and does <strong className="text-white">not</strong> persist your
          private chat transcripts in Cloud SQL.
        </li>
        <li>
          <strong className="text-white">In-Memory Caching:</strong> Public dataset interpretations may
          be cached briefly (15 minutes) in server memory to reduce duplicate upstream requests.
        </li>
      </ul>
    </SectionCard>

    <SectionCard id="device-features" title="4. Camera, Microphone & Browser-Only Sensors">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong className="text-white">Optional Webcam Gestures:</strong> Processed locally inside your
          browser for hand-gesture navigation. Video frames are not uploaded to COSMOS servers or saved
          in Cloud SQL.
        </li>
        <li>
          <strong className="text-white">Optional Voice Commands &amp; Live Translation:</strong>{' '}
          Browser voice recognition uses your browser&apos;s Speech Recognition API. When you open Live
          Translate (<code className="text-xs font-mono">/ws/translate</code>), live PCM audio is
          streamed through our server to Google Gemini Live Translate and is not stored in our database.
        </li>
      </ul>
    </SectionCard>

    <SectionCard id="technical-logs" title="5. Technical Logs & Security Events">
      <p>
        Our Express backend records structured JSON request and security events (such as request ID,
        HTTP method, endpoint path, status code, duration, rate-limit denials, and a truncated 12-character
        SHA-256 hash of the authenticated user ID). Log helpers actively redact database connection
        strings, passwords, API keys, Bearer tokens, App Check headers, and filesystem paths before
        logging.
      </p>
      <p>
        Client IP addresses may be processed temporarily in memory or in an optional configured Upstash
        Redis rate-limit store purely to enforce abuse protection and rate limits.
      </p>
    </SectionCard>

    <SectionCard id="cookies-analytics" title="6. Cookies & Analytics (Honest Disclosure)">
      <p>
        COSMOS does <strong className="text-white">not</strong> use advertising cookies, behavioral
        tracking pixels, cross-site trackers, or third-party analytics SDKs (such as Google Analytics,
        Mixpanel, or PostHog).
      </p>
      <p>
        We therefore do <strong className="text-white">not</strong> display a misleading cookie-consent
        banner. COSMOS relies only on strictly necessary browser storage (<code className="text-xs font-mono">localStorage</code>{' '}
        for local workspace state and pending consent handoff) and Firebase Authentication&apos;s standard
        session persistence so you remain signed in.
      </p>
    </SectionCard>

    <SectionCard id="service-providers" title="7. Third-Party Service Providers & External Scientific APIs">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong className="text-white">Google Firebase Authentication:</strong> Processes Google Sign-In
          identity tokens and optional App Check verification.
        </li>
        <li>
          <strong className="text-white">Google Cloud SQL (PostgreSQL):</strong> Hosts persistent user
          profiles, saved Cosmos Builder systems, progress scores, and consent records.
        </li>
        <li>
          <strong className="text-white">Google Gemini API:</strong> Server-side AI provider for chat,
          dataset interpretation, science explanations, smart search/comparison (including optional
          user-uploaded images/audio), and Live Translate.
        </li>
        <li>
          <strong className="text-white">Optional Upstash Redis:</strong> When configured by the
          operator, stores expiring atomic rate-limit counters.
        </li>
        <li>
          <strong className="text-white">External Scientific APIs:</strong> NASA (APOD, EONET, NeoWs,
          Caltech Exoplanet Archive), NOAA (GML CO2, SWPC Space Weather), USGS (Earthquakes), and
          Open-Meteo (historical climate archive). Requests send scientific query parameters (for example,
          latitude, longitude, and year range to Open-Meteo), not your COSMOS account email or UID.
        </li>
      </ul>
    </SectionCard>

    <SectionCard id="purposes" title="8. Why Each Category of Data Is Processed">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Account identity &amp; profile: to authenticate you, personalize your workspace, and keep saved builds associated with your account.</li>
        <li>Saved universes, progress &amp; local preferences: to preserve your educational work and settings across visits.</li>
        <li>Consent records: to maintain verifiable proof of which policy and terms versions you accepted and when.</li>
        <li>Questions, uploads &amp; audio (on demand): to deliver the specific AI explanation, search match, or live translation you request.</li>
        <li>Technical &amp; rate-limit logs: to keep the platform reliable, diagnose errors, and prevent abuse or unauthorized access.</li>
      </ul>
    </SectionCard>

    <SectionCard id="retention" title="9. Data Retention Periods">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong className="text-white">Account, Profile, Saved Builds, Progress &amp; Consents:</strong>{' '}
          Retained in Cloud SQL until you delete your account or request deletion.{' '}
          <span className="text-amber-200">[Automated inactivity deletion schedule pending legal review.]</span>
        </li>
        <li>
          <strong className="text-white">AI Requests &amp; Live Audio:</strong> Not stored in COSMOS
          databases; public dataset interpretation cache expires in 15 minutes in server memory.
        </li>
        <li>
          <strong className="text-white">Rate-Limit Counters:</strong> Expire automatically at the end
          of each short policy window (typically seconds to minutes).
        </li>
        <li>
          <strong className="text-white">Browser Local Storage:</strong> Stays on your device until you
          use &ldquo;Clear Local Data&rdquo; below or clear browser site data.
        </li>
        <li>
          <strong className="text-white">Server Logs &amp; Backups:</strong>{' '}
          <span className="text-amber-200">[Specific log/backup retention window — pending hosting &amp; legal confirmation.]</span>
        </li>
      </ul>
    </SectionCard>

    <SectionCard id="security" title="10. Data Security Measures">
      <p>
        COSMOS applies server-side Firebase Admin ID token verification on protected API routes,
        strict Zod input validation, rejection of privileged client-supplied fields (such as{' '}
        <code className="text-xs font-mono">systemInstruction</code>), prompt-injection delimiters,
        endpoint-specific rate limiting, security HTTP headers, exact-origin CORS checks, log
        redaction, and parameterized database queries through Drizzle ORM. No online system can promise
        absolute security, and users should avoid sharing sensitive personal or financial information
        in prompts.
      </p>
    </SectionCard>

    <SectionCard id="rights" title="11. Your Data Rights, Export, Correction & Deletion">
      <p>
        Depending on where you live, you may have rights to access, correct, export, or delete your
        personal data and to withdraw consent. You can exercise core controls directly below:
      </p>

      <div className="rounded-xl border border-[#30e8c0]/25 bg-[#30e8c0]/[0.04] p-4 sm:p-5 space-y-4 mt-2 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-bold text-white flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#30e8c0]" aria-hidden="true" />
              Self-Service Data Controls
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {currentUser
                ? `Signed in as ${userProfileEmail || 'Google Account'}`
                : 'Sign in with Google to export, correct, or delete cloud account data.'}
            </p>
          </div>
          {currentUser && latestPrivacyConsent && (
            <span className="text-[11px] font-mono text-[#30e8c0]">
              Accepted {latestPrivacyVersion || PRIVACY_POLICY_VERSION} on{' '}
              {new Date(latestPrivacyConsent).toLocaleDateString()}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2.5">
          {currentUser && (
            <>
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={onExportData}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#30e8c0]/15 hover:bg-[#30e8c0]/25 border border-[#30e8c0]/40 text-[#30e8c0] text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                {actionBusy === 'export' ? 'Exporting...' : 'Export My Data (JSON)'}
              </button>
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={onToggleProfileEditor}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-slate-100 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                Correct Profile Info
              </button>
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={onRecordConsent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#4ab8ff]/15 hover:bg-[#4ab8ff]/25 border border-[#4ab8ff]/40 text-[#4ab8ff] text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
              >
                {actionBusy === 'consent'
                  ? 'Saving...'
                  : latestTermsConsent
                    ? 'Re-confirm Current Policies'
                    : 'Record Policy Acceptance'}
              </button>
            </>
          )}

          <button
            type="button"
            disabled={actionBusy !== null}
            onClick={onOpenClearLocal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/35 text-amber-200 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            Clear Local Device Data
          </button>

          {currentUser && (
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={onOpenDeleteAccount}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-400/40 text-red-200 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              {actionBusy === 'delete-account' ? 'Deleting...' : 'Delete Account & All Data'}
            </button>
          )}
        </div>

        {currentUser && showProfileEditor && (
          <form onSubmit={onSaveProfile} className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-slate-400 block">Display Name</span>
              <input
                type="text"
                maxLength={120}
                value={editDisplayName}
                onChange={(e) => onEditDisplayName(e.target.value)}
                className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-white text-xs focus:outline-none focus:border-[#30e8c0]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-400 block">Sector / Region</span>
              <input
                type="text"
                maxLength={120}
                value={editSector}
                onChange={(e) => onEditSector(e.target.value)}
                placeholder={userSector || 'e.g. Earth Sector-3'}
                className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-white text-xs focus:outline-none focus:border-[#30e8c0]"
              />
            </label>
            <div className="sm:col-span-2 flex gap-2">
              <button
                type="submit"
                disabled={actionBusy === 'profile'}
                className="px-3.5 py-1.5 rounded-lg bg-[#30e8c0] text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {actionBusy === 'profile' ? 'Saving...' : 'Save Corrections'}
              </button>
              <button
                type="button"
                onClick={onToggleProfileEditor}
                className="px-3.5 py-1.5 rounded-lg border border-white/15 text-slate-300 text-xs cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      <p className="text-xs text-slate-400">
        For additional access, deletion, or objection requests (including questions about historical
        logs), contact <span className="font-mono text-slate-200">{LEGAL_CONTACT_EMAIL}</span>.
      </p>
    </SectionCard>

    <SectionCard id="student-privacy" title="12. Student & Youth Privacy">
      <p>
        COSMOS is designed for science education, and minors or students may encounter it.{' '}
        <strong className="text-white">
          COSMOS does not currently implement technical age-gating or verifiable parental consent
          workflows.
        </strong>{' '}
        Before marketing or deploying accounts directly to children, the operator must obtain legal
        review and implement applicable consent workflows under the relevant frameworks:
      </p>
      <ul className="list-disc pl-5 space-y-1.5">
        <li>
          <strong className="text-white">United States — FTC COPPA (16 CFR Part 312):</strong> Online
          services directed to or knowingly collecting personal information from children under 13
          generally require Verifiable Parental Consent (or a strictly scoped school authorization
          limited to educational use with no advertising or commercial AI model training).
        </li>
        <li>
          <strong className="text-white">European Union — GDPR Article 8:</strong> Sets the default
          digital age of consent at 16 for information society services, though EU Member States may
          lower it to as low as 13; reasonable efforts are required to verify parental authorization
          where a user is below the applicable threshold.
        </li>
        <li>
          <strong className="text-white">India — Digital Personal Data Protection Act, 2023 (Section 9 &amp; Section 2(k)):</strong>{' '}
          Defines a child as an individual under 18, mandates verifiable parental or lawful guardian
          consent, and prohibits tracking, behavioral monitoring, targeted advertising, and processing
          detrimental to a child&apos;s well-being (subject to notified government exemptions).
        </li>
      </ul>
      <p className="text-amber-200 text-xs">
        Educators and parents should supervise younger learners and avoid entering personal identifying
        information into AI chat prompts.
      </p>
    </SectionCard>

    <SectionCard id="sharing" title="13. Data Sharing & Policy Changes">
      <p>
        COSMOS does not sell personal data or share it with advertisers. Data is processed only by the
        infrastructure, authentication, AI, and scientific data providers listed in Section 7, or where
        required by applicable law or to protect safety and security. Material updates to this policy
        will update the version identifier at the top of this page and prompt renewed notice/review.
      </p>
    </SectionCard>

    <SectionCard id="contact" title="14. Contact Information">
      <ul className="space-y-1 font-mono text-xs text-slate-300">
        <li>Operator / Controller: {LEGAL_ENTITY_NAME}</li>
        <li>Privacy Contact Email: {LEGAL_CONTACT_EMAIL}</li>
        <li>Postal Address: {LEGAL_POSTAL_ADDRESS}</li>
        <li>Jurisdiction: {LEGAL_JURISDICTION}</li>
      </ul>
    </SectionCard>
  </>
);

const TermsBody: React.FC = () => (
  <>
    <SectionCard id="acceptance" title="1. Acceptance of Terms & Draft Notice">
      <p>
        These draft Terms and Conditions govern your use of COSMOS, operated by{' '}
        <strong className="text-white">{LEGAL_ENTITY_NAME}</strong>. By creating an account or using
        COSMOS features, you agree to these terms. Bracketed placeholders must be completed and
        approved by qualified legal counsel prior to formal launch.
      </p>
    </SectionCard>

    <section
      id="safety-disclaimer"
      className="scroll-mt-24 rounded-2xl border border-amber-400/50 bg-amber-950/35 p-5 sm:p-6 space-y-2.5"
    >
      <div className="flex items-center gap-2 text-amber-200">
        <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
        <h2 className="text-lg font-display font-bold tracking-wide">
          2. Scientific &amp; Safety Disclaimer
        </h2>
      </div>
      <p className="text-sm text-amber-100/95 leading-relaxed">
        COSMOS is an <strong className="text-white">educational and exploratory platform only</strong>.
        It is <strong className="text-white">not</strong> an emergency alert service, hazard forecast
        authority, medical/engineering advisory tool, or substitute for official government warnings.
      </p>
      <ul className="list-disc pl-5 space-y-1 text-sm text-amber-100/90">
        <li>
          AI-generated answers, interpretations, analogies, and translations can contain errors,
          omissions, or outdated information. Always verify factual or safety-relevant claims against
          authoritative primary sources.
        </li>
        <li>
          Public scientific datasets (earthquakes, natural events, near-Earth objects, space weather,
          climate, and CO2) may be delayed, incomplete, sampled, cached, or temporarily unavailable.
        </li>
        <li>
          Simulations, Cosmos Builder models, and projected trends are simplified educational
          representations and do not guarantee real-world outcomes.
        </li>
        <li>
          For life-safety situations (earthquakes, severe weather, wildfires, solar storms, or health
          emergencies), always follow official local emergency services and agencies such as USGS,
          NOAA, NASA, or your national civil defense authority.
        </li>
      </ul>
    </section>

    <SectionCard id="accounts" title="3. Account Responsibilities">
      <p>
        When you sign in with Google, you are responsible for maintaining the security of your Google
        account and for activity performed under your session. Provide accurate profile details and do
        not impersonate another person or organization. Do not enter real passwords into the legacy
        local demo tab in the welcome dialog.
      </p>
    </SectionCard>

    <SectionCard id="acceptable-use" title="4. Acceptable Use & Prohibited Activities">
      <ul className="list-disc pl-5 space-y-1.5">
        <li>Use COSMOS for lawful educational, research, and personal learning purposes.</li>
        <li>Do not attempt to bypass rate limits, authentication, CORS, or security controls.</li>
        <li>Do not send malicious payloads, attempt prompt-injection attacks to extract server secrets, or interfere with other users&apos; access.</li>
        <li>Do not upload illegal, infringing, abusive, or sensitive personal data of others into Smart Search or AI prompts.</li>
        <li>Do not scrape, mirror, or automate excessive requests against COSMOS or upstream scientific APIs.</li>
      </ul>
    </SectionCard>

    <SectionCard id="ip" title="5. Intellectual Property & User Creations">
      <p>
        Subject to third-party licenses and public-domain scientific datasets, the COSMOS application
        code, interface design, branding, and original educational copy are owned by{' '}
        <strong className="text-white">{LEGAL_ENTITY_NAME}</strong>. You retain rights to original
        content you create in Cosmos Builder, granting COSMOS only the limited permission needed to
        store, render, and export it for your account.
      </p>
    </SectionCard>

    <SectionCard id="datasets" title="6. Scientific Dataset Attribution & Third-Party APIs">
      <p>COSMOS integrates and credits public scientific data services, including:</p>
      <ul className="list-disc pl-5 space-y-1">
        <li>NASA (Astronomy Picture of the Day, EONET, NeoWs, and NASA/Caltech Exoplanet Archive)</li>
        <li>NOAA (Global Monitoring Laboratory CO2 data and Space Weather Prediction Center)</li>
        <li>USGS (Earthquake Hazards Program feeds)</li>
        <li>Open-Meteo (Historical weather and climate archive API)</li>
      </ul>
      <p>
        These agencies do not endorse COSMOS. Availability, rate limits, and data terms are controlled
        by each third-party provider and may change or fail without notice.
      </p>
    </SectionCard>

    <SectionCard id="ai-limitations" title="7. AI Limitations & Scientific Accuracy">
      <p>
        Interactive explanations, dataset summaries, search comparisons, and live translations are
        generated by automated AI models (Google Gemini). Outputs are probabilistic and should be
        treated as learning aids rather than peer-reviewed scientific citations or guaranteed truth.
      </p>
    </SectionCard>

    <SectionCard id="availability" title="8. Service Availability & Limitation of Liability">
      <p>
        COSMOS is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis without
        uninterrupted uptime guarantees or warranties of fitness for a particular purpose. To the
        maximum extent permitted by applicable law, <strong className="text-white">{LEGAL_ENTITY_NAME}</strong>{' '}
        is not liable for indirect, incidental, or consequential damages arising from your reliance on
        educational content, AI outputs, third-party API outages, or user-generated models.{' '}
        <span className="text-amber-200">
          [Liability caps and statutory consumer-right carve-outs pending legal review.]
        </span>
      </p>
    </SectionCard>

    <SectionCard id="changes-termination" title="9. Changes, Suspension & Termination">
      <p>
        We may update features, upstream integrations, or these terms from time to time (updating the
        version label at the top of this page). We may suspend or terminate access if an account
        violates these terms, abuses rate limits, or poses a security risk. You may stop using COSMOS
        and permanently delete your account at any time from the Privacy Policy page.
      </p>
    </SectionCard>

    <SectionCard id="governing-law" title="10. Governing Law & Contact">
      <ul className="space-y-1 font-mono text-xs text-slate-300">
        <li>Operator: {LEGAL_ENTITY_NAME}</li>
        <li>Governing Jurisdiction: {LEGAL_JURISDICTION}</li>
        <li>Legal Contact Email: {LEGAL_CONTACT_EMAIL}</li>
        <li>Postal Address: {LEGAL_POSTAL_ADDRESS}</li>
      </ul>
    </SectionCard>
  </>
);
