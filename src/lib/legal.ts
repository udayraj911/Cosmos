export const PRIVACY_POLICY_VERSION = '2026-12-19-draft-v1';
export const TERMS_VERSION = '2026-12-19-draft-v1';

export const LEGAL_EFFECTIVE_DATE = '[EFFECTIVE DATE — PENDING LEGAL REVIEW]';
export const LEGAL_LAST_UPDATED = 'December 19, 2026 (Draft)';
export const LEGAL_ENTITY_NAME = '[LEGAL ENTITY NAME]';
export const LEGAL_CONTACT_EMAIL = '[PRIVACY/LEGAL CONTACT EMAIL]';
export const LEGAL_POSTAL_ADDRESS = '[POSTAL ADDRESS]';
export const LEGAL_JURISDICTION = '[GOVERNING JURISDICTION — PENDING LEGAL REVIEW]';

export const PENDING_CONSENT_STORAGE_KEY = 'cosmos_pending_legal_consent';

export interface PendingConsentRecord {
  privacyVersion: string;
  termsVersion: string;
  acceptedAt: string;
  source: string;
}

export function savePendingConsent(source: string): void {
  try {
    const payload: PendingConsentRecord = {
      privacyVersion: PRIVACY_POLICY_VERSION,
      termsVersion: TERMS_VERSION,
      acceptedAt: new Date().toISOString(),
      source,
    };
    localStorage.setItem(PENDING_CONSENT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy mode failures
  }
}

export function readPendingConsent(): PendingConsentRecord | null {
  try {
    const raw = localStorage.getItem(PENDING_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingConsentRecord>;
    if (
      typeof parsed.privacyVersion === 'string' &&
      typeof parsed.termsVersion === 'string' &&
      typeof parsed.acceptedAt === 'string'
    ) {
      return {
        privacyVersion: parsed.privacyVersion,
        termsVersion: parsed.termsVersion,
        acceptedAt: parsed.acceptedAt,
        source: typeof parsed.source === 'string' ? parsed.source : 'registration',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPendingConsent(): void {
  try {
    localStorage.removeItem(PENDING_CONSENT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

// Clear all COSMOS-managed localStorage keys without touching unrelated origin keys.
export function clearCosmosLocalData(): number {
  let removed = 0;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith('cosmos_') ||
          key.startsWith('knowledgeQuest_') ||
          key.startsWith('kq_answer_'))
      ) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      localStorage.removeItem(key);
      removed += 1;
    }
  } catch {
    // Ignore
  }
  return removed;
}
