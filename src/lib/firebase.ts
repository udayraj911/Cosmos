import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  deleteUser,
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export async function getCurrentUserIdToken(forceRefresh = false): Promise<string> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  return user.getIdToken(forceRefresh);
}

export async function deleteCurrentFirebaseAccount(): Promise<void> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in to delete their account.');
  }
  try {
    await deleteUser(user);
  } catch (error: unknown) {
    const code = (error as { code?: string })?.code;
    if (code === 'auth/requires-recent-login') {
      throw new Error(
        'For your security, please sign out and sign back in before deleting your account.',
      );
    }
    throw error;
  }
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = await getCurrentUserIdToken(false);
  const buildHeaders = (bearer: string) => {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${bearer}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    return headers;
  };

  const response = await fetch(input, { ...init, headers: buildHeaders(token) });

  // Attempt one silent token refresh if the backend reports an expired ID token.
  if (response.status === 401) {
    const cloned = response.clone();
    const payload = (await cloned.json().catch(() => null)) as {
      code?: string;
      error?: { code?: string } | string;
    } | null;
    const errCode =
      (payload?.error && typeof payload.error === 'object' ? payload.error.code : undefined) ??
      payload?.code;
    if (errCode === 'AUTH_EXPIRED') {
      const refreshedToken = await getCurrentUserIdToken(true);
      return fetch(input, { ...init, headers: buildHeaders(refreshedToken) });
    }
  }

  return response;
}
