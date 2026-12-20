import React, { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  auth,
  authFetch,
  deleteCurrentFirebaseAccount,
  logOut,
  signInWithGoogle as fbSignInWithGoogle,
} from '../lib/firebase';
import { extractApiErrorFields } from '../lib/apiClient';
import { clearPendingConsent, readPendingConsent } from '../lib/legal';

export interface UserProfileRecord {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  division: string | null;
  sector: string | null;
  quote: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CosmosSystemRecord {
  id: number;
  systemId: string;
  userId: string;
  title: string;
  pagesData: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface UserProgressRecord {
  id: number;
  userId: string;
  highScore: number;
  completedMissions: string | null;
  updatedAt?: string | null;
}

export interface UserConsentRecord {
  id: number;
  documentType: string;
  documentVersion: string;
  acceptedAt: string;
  source: string | null;
}

export interface StudioWorkspaceRecord {
  id: number;
  workspaceId: string;
  userId: string;
  title: string;
  datasetId: string;
  compareId: string | null;
  chartType: string;
  selectedVariable: string | null;
  selectedUnit: string | null;
  aggregation: string;
  startDate: string | null;
  endDate: string | null;
  normalizeComparison: number;
  showTrendline: number;
  showAnomalies: number;
  notes: string;
  configJson: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface StudioWorkspacePayload {
  workspaceId: string;
  title: string;
  datasetId: string;
  compareId?: string;
  chartType: 'line' | 'area' | 'bar' | 'scatter' | 'histogram' | 'map' | 'comparison';
  selectedVariable?: string;
  selectedUnit?: string;
  aggregation: 'raw' | 'monthly' | 'annual' | '5-year';
  startDate?: string;
  endDate?: string;
  normalizeComparison: boolean;
  showTrendline: boolean;
  showAnomalies: boolean;
  notes: string;
  configJson?: string;
}

interface AuthContextType {
  currentUser: FirebaseUser | null;
  userProfile: UserProfileRecord | null;
  backendVerified: boolean;
  consents: UserConsentRecord[];
  loading: boolean;
  error: string | null;
  clearError: () => void;
  signInWithGoogle: () => Promise<FirebaseUser | undefined>;
  signOut: () => Promise<void>;
  updateCadetBio: (bio: {
    division?: string;
    sector?: string;
    quote?: string;
    displayName?: string;
  }) => Promise<UserProfileRecord | undefined>;
  saveCosmos: (
    systemId: string,
    title: string,
    pagesData: string,
  ) => Promise<CosmosSystemRecord>;
  loadCosmoses: () => Promise<CosmosSystemRecord[]>;
  deleteCosmos: (systemId: string) => Promise<void>;
  saveWorkspace: (payload: StudioWorkspacePayload) => Promise<StudioWorkspaceRecord>;
  loadWorkspaces: () => Promise<StudioWorkspaceRecord[]>;
  deleteWorkspace: (workspaceId: string) => Promise<void>;
  saveProgress: (
    highScore: number,
    completedMissions?: string[],
  ) => Promise<UserProgressRecord | undefined>;
  loadProgress: () => Promise<UserProgressRecord | null>;
  loadConsents: () => Promise<UserConsentRecord[]>;
  recordConsent: (
    privacyVersion: string,
    termsVersion: string,
    source?: string,
  ) => Promise<UserConsentRecord[]>;
  exportMyData: () => Promise<Record<string, unknown>>;
  deleteMyAccount: () => Promise<void>;
}

const FirebaseContext = createContext<AuthContextType | undefined>(undefined);

export const FirebaseProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [backendVerified, setBackendVerified] = useState<boolean>(false);
  const [consents, setConsents] = useState<UserConsentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const verifyBackendSession = async (): Promise<boolean> => {
    try {
      const res = await authFetch('/api/user/session');
      if (res.status === 401) {
        return false;
      }
      if (!res.ok) {
        return false;
      }
      const data = (await res.json().catch(() => null)) as { authenticated?: boolean; uid?: string } | null;
      return Boolean(data?.authenticated && typeof data?.uid === 'string');
    } catch {
      return false;
    }
  };

  const syncInFlightRef = useRef<Map<string, Promise<UserProfileRecord>>>(new Map());
  const lastSyncedRef = useRef<{ uid: string; at: number } | null>(null);

  const fetchConsentsInternal = async (): Promise<UserConsentRecord[]> => {
    const res = await authFetch('/api/user/consent');
    if (!res.ok) return [];
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.consents)
      ? (data.consents as UserConsentRecord[])
      : Array.isArray(data)
        ? (data as UserConsentRecord[])
        : [];
    setConsents(list);
    return list;
  };

  const flushPendingConsent = async () => {
    const pending = readPendingConsent();
    if (!pending) return;
    try {
      const res = await authFetch('/api/user/consent', {
        method: 'POST',
        body: JSON.stringify({
          privacyVersion: pending.privacyVersion,
          termsVersion: pending.termsVersion,
          accepted: true,
          source: pending.source || 'registration',
        }),
      });
      if (res.ok) {
        clearPendingConsent();
        const data = await res.json().catch(() => null);
        if (Array.isArray(data?.consents)) {
          setConsents(data.consents as UserConsentRecord[]);
        }
      }
    } catch {
      // Non-fatal: pending consent remains in localStorage to retry next sync
    }
  };

  const syncProfile = async (user: FirebaseUser, force = false): Promise<UserProfileRecord | undefined> => {
    const now = Date.now();
    if (!force && lastSyncedRef.current && lastSyncedRef.current.uid === user.uid && now - lastSyncedRef.current.at < 30_000) {
      await flushPendingConsent();
      return userProfile ?? undefined;
    }

    const existing = syncInFlightRef.current.get(user.uid);
    if (existing) {
      return existing;
    }

    const promise = (async () => {
      const res = await authFetch('/api/user/sync', {
        method: 'POST',
        body: JSON.stringify({
          displayName: user.displayName || undefined,
          photoUrl: user.photoURL || undefined,
        }),
      });
      if (!res.ok) {
        const raw = await res.json().catch(() => null);
        const data = extractApiErrorFields(raw);
        if (res.status === 401 || data.code === 'AUTH_EXPIRED') {
          setError('Your session has expired. Please sign in again.');
        } else if (res.status === 429) {
          setError(data.error || 'Too many requests in a short period. Please wait a moment and try again.');
        }
        throw new Error(data.error || 'Failed to sync user profile.');
      }
      const record = (await res.json()) as UserProfileRecord;
      lastSyncedRef.current = { uid: user.uid, at: Date.now() };
      await flushPendingConsent();
      return record;
    })().finally(() => {
      syncInFlightRef.current.delete(user.uid);
    });

    syncInFlightRef.current.set(user.uid, promise);
    return promise;
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const sessionValid = await verifyBackendSession();
        if (!sessionValid) {
          lastSyncedRef.current = null;
          setCurrentUser(null);
          setUserProfile(null);
          setBackendVerified(false);
          setConsents([]);
          setError('Your session could not be verified. Please sign in again.');
          await logOut().catch(() => {});
          setLoading(false);
          return;
        }
        setCurrentUser(user);
        setBackendVerified(true);
        try {
          const profile = await syncProfile(user);
          if (profile) setUserProfile(profile);
          await fetchConsentsInternal().catch(() => []);
        } catch (err: any) {
          console.warn('Profile sync skipped:', err?.message || err);
        }
      } else {
        lastSyncedRef.current = null;
        setCurrentUser(null);
        setUserProfile(null);
        setBackendVerified(false);
        setConsents([]);
      }
      setLoading(false);
    });

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithGoogle = async () => {
    setError(null);
    try {
      const cred = await fbSignInWithGoogle();
      const user = cred.user;
      if (user) {
        const sessionValid = await verifyBackendSession();
        if (!sessionValid) {
          setBackendVerified(false);
          setCurrentUser(null);
          await logOut().catch(() => {});
          throw new Error('Backend session verification failed. Please try signing in again.');
        }
        setCurrentUser(user);
        setBackendVerified(true);
        try {
          const profile = await syncProfile(user);
          if (profile) setUserProfile(profile);
          await fetchConsentsInternal().catch(() => []);
        } catch (err: any) {
          console.warn('Profile sync skipped:', err?.message || err);
        }
      }
      return user;
    } catch (err: any) {
      const msg = err?.message || 'Sign-in failed.';
      setError(msg);
      throw err;
    }
  };

  const signOut = async () => {
    setError(null);
    try {
      await logOut();
      lastSyncedRef.current = null;
      setCurrentUser(null);
      setUserProfile(null);
      setBackendVerified(false);
      setConsents([]);
    } catch (err: any) {
      setError(err?.message || 'Sign-out failed.');
      throw err;
    }
  };

  const updateCadetBio = async (bio: {
    division?: string;
    sector?: string;
    quote?: string;
    displayName?: string;
  }) => {
    if (!currentUser) return undefined;
    try {
      const res = await authFetch('/api/user/bio', {
        method: 'POST',
        body: JSON.stringify(bio),
      });
      if (!res.ok) {
        const data = extractApiErrorFields(await res.json().catch(() => null));
        throw new Error(data.error || 'Failed to update profile.');
      }
      const updated = (await res.json()) as UserProfileRecord;
      setUserProfile(updated);
      return updated;
    } catch (err: any) {
      setError(err?.message || 'Failed to update profile.');
      throw err;
    }
  };

  const saveCosmos = async (systemId: string, title: string, pagesData: string) => {
    if (!currentUser) throw new Error('Sign in required to save cosmos builds.');
    const res = await authFetch('/api/user/cosmoses', {
      method: 'POST',
      body: JSON.stringify({ systemId, title, pagesData }),
    });
    if (!res.ok) {
      const data = extractApiErrorFields(await res.json().catch(() => null));
      throw new Error(data.error || 'Failed to save cosmos build.');
    }
    return (await res.json()) as CosmosSystemRecord;
  };

  const loadCosmoses = async (): Promise<CosmosSystemRecord[]> => {
    if (!currentUser) return [];
    const res = await authFetch('/api/user/cosmoses');
    if (!res.ok) return [];
    return (await res.json()) as CosmosSystemRecord[];
  };

  const deleteCosmos = async (systemId: string) => {
    if (!currentUser) return;
    const res = await authFetch(`/api/user/cosmoses/${encodeURIComponent(systemId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const data = extractApiErrorFields(await res.json().catch(() => null));
      throw new Error(data.error || 'Failed to delete cosmos build.');
    }
  };

  const saveWorkspace = async (payload: StudioWorkspacePayload): Promise<StudioWorkspaceRecord> => {
    if (!currentUser) throw new Error('Sign in required to save Data Studio workspaces.');
    const res = await authFetch('/api/user/workspaces', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = extractApiErrorFields(await res.json().catch(() => null));
      throw new Error(data.error || 'Failed to save Data Studio workspace.');
    }
    return (await res.json()) as StudioWorkspaceRecord;
  };

  const loadWorkspaces = async (): Promise<StudioWorkspaceRecord[]> => {
    if (!currentUser) return [];
    const res = await authFetch('/api/user/workspaces');
    if (!res.ok) {
      const data = extractApiErrorFields(await res.json().catch(() => null));
      throw new Error(data.error || 'Failed to load saved Data Studio workspaces.');
    }
    return (await res.json()) as StudioWorkspaceRecord[];
  };

  const deleteWorkspace = async (workspaceId: string) => {
    if (!currentUser) throw new Error('Sign in required to delete Data Studio workspaces.');
    const res = await authFetch(`/api/user/workspaces/${encodeURIComponent(workspaceId)}`, {
      method: 'DELETE',
    });
    if (!res.ok) {
      const data = extractApiErrorFields(await res.json().catch(() => null));
      throw new Error(data.error || 'Failed to delete Data Studio workspace.');
    }
  };

  const saveProgress = async (highScore: number, completedMissions?: string[]) => {
    if (!currentUser) return undefined;
    const res = await authFetch('/api/user/progress', {
      method: 'POST',
      body: JSON.stringify({ highScore, completedMissions }),
    });
    if (!res.ok) return undefined;
    return (await res.json()) as UserProgressRecord;
  };

  const loadProgress = async (): Promise<UserProgressRecord | null> => {
    if (!currentUser) return null;
    const res = await authFetch('/api/user/progress');
    if (!res.ok) return null;
    return (await res.json()) as UserProgressRecord | null;
  };

  const loadConsents = async (): Promise<UserConsentRecord[]> => {
    if (!currentUser) return [];
    return fetchConsentsInternal();
  };

  const recordConsent = async (
    privacyVersion: string,
    termsVersion: string,
    source = 'web_app',
  ): Promise<UserConsentRecord[]> => {
    if (!currentUser) throw new Error('Sign in required to record consent.');
    const res = await authFetch('/api/user/consent', {
      method: 'POST',
      body: JSON.stringify({
        privacyVersion,
        termsVersion,
        accepted: true,
        source,
      }),
    });
    if (!res.ok) {
      const data = extractApiErrorFields(await res.json().catch(() => null));
      throw new Error(data.error || 'Failed to record legal acceptance.');
    }
    const data = await res.json().catch(() => null);
    const list = Array.isArray(data?.consents)
      ? (data.consents as UserConsentRecord[])
      : await fetchConsentsInternal();
    setConsents(list);
    clearPendingConsent();
    return list;
  };

  const exportMyData = async (): Promise<Record<string, unknown>> => {
    if (!currentUser) throw new Error('Sign in required to export account data.');
    const res = await authFetch('/api/user/export');
    if (!res.ok) {
      const data = extractApiErrorFields(await res.json().catch(() => null));
      throw new Error(data.error || 'Failed to export account data.');
    }
    return (await res.json()) as Record<string, unknown>;
  };

  const deleteMyAccount = async (): Promise<void> => {
    if (!currentUser) throw new Error('Sign in required to delete your account.');
    setError(null);
    const res = await authFetch('/api/user/account', {
      method: 'DELETE',
    });
    if (!res.ok) {
      const data = extractApiErrorFields(await res.json().catch(() => null));
      const msg = data.error || 'Failed to delete account data.';
      setError(msg);
      throw new Error(msg);
    }
    try {
      await deleteCurrentFirebaseAccount();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Your saved data was deleted, but removing your sign-in record failed. Please sign in again and retry.';
      setError(msg);
      throw new Error(msg, { cause: err });
    }
    lastSyncedRef.current = null;
    setCurrentUser(null);
    setUserProfile(null);
    setConsents([]);
  };

  return (
    <FirebaseContext.Provider
      value={{
        currentUser,
        userProfile,
        backendVerified,
        consents,
        loading,
        error,
        clearError: () => setError(null),
        signInWithGoogle,
        signOut,
        updateCadetBio,
        saveCosmos,
        loadCosmoses,
        deleteCosmos,
        saveWorkspace,
        loadWorkspaces,
        deleteWorkspace,
        saveProgress,
        loadProgress,
        loadConsents,
        recordConsent,
        exportMyData,
        deleteMyAccount,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export const useFirebase = () => {
  const ctx = useContext(FirebaseContext);
  if (!ctx) throw new Error('useFirebase must be used within a FirebaseProvider');
  return ctx;
};
