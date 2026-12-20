import type { AppView } from '../types/science';

export const VIEW_TO_HASH: Record<AppView, string> = {
  welcome: '#welcome',
  bio: '#bio',
  hub: '#worlds',
  explorer: '#universe/explorer',
  builder: '#universe/builder',
  game: '#universe/game',
  'earth-lab': '#earth-lab',
  'space-lab': '#space-lab',
  'data-studio': '#data-studio',
  'science-library': '#science-library',
  'ai-science': '#ai-science',
  'privacy-policy': '#privacy-policy',
  'terms-and-conditions': '#terms-and-conditions',
};

export const LEGAL_PATH_TO_VIEW: Record<string, AppView> = {
  '/privacy-policy': 'privacy-policy',
  '/terms-and-conditions': 'terms-and-conditions',
};

export const VIEW_TO_LEGAL_PATH: Partial<Record<AppView, string>> = {
  'privacy-policy': '/privacy-policy',
  'terms-and-conditions': '/terms-and-conditions',
};

export const PUBLIC_VIEWS: ReadonlySet<AppView> = new Set<AppView>([
  'welcome',
  'privacy-policy',
  'terms-and-conditions',
]);

export const PROTECTED_VIEWS: ReadonlySet<AppView> = new Set<AppView>([
  'hub',
  'bio',
  'explorer',
  'game',
  'builder',
  'earth-lab',
  'space-lab',
  'data-studio',
  'science-library',
  'ai-science',
]);

export const HASH_TO_VIEW = new Map<string, AppView>([
  ...(Object.entries(VIEW_TO_HASH) as Array<[AppView, string]>).map(
    ([v, h]) => [h, v] as [string, AppView],
  ),
  ['#universe', 'hub'],
  ['#explore-worlds', 'hub'],
  ['#cosmic-explorer', 'explorer'],
  ['#cosmic-universe', 'game'],
  ['#cosmic-builder', 'builder'],
]);

export const PATH_TO_VIEW = new Map<string, AppView>([
  ['/welcome', 'welcome'],
  ['/worlds', 'hub'],
  ['/explore-worlds', 'hub'],
  ['/universe', 'hub'],
  ['/universe/explorer', 'explorer'],
  ['/cosmic-explorer', 'explorer'],
  ['/universe/game', 'game'],
  ['/cosmic-universe', 'game'],
  ['/universe/builder', 'builder'],
  ['/cosmic-builder', 'builder'],
  ['/earth-lab', 'earth-lab'],
  ['/space-lab', 'space-lab'],
  ['/data-studio', 'data-studio'],
  ['/science-library', 'science-library'],
  ['/ai-science', 'ai-science'],
  ['/bio', 'bio'],
]);

export const PENDING_REDIRECT_STORAGE_KEY = 'cosmos_pending_redirect_view';

export function isPublicLegalView(view: AppView): boolean {
  return view === 'privacy-policy' || view === 'terms-and-conditions';
}

export function isProtectedView(view: AppView): boolean {
  return PROTECTED_VIEWS.has(view);
}

export function isValidProtectedRedirectTarget(value: unknown): value is AppView {
  return typeof value === 'string' && PROTECTED_VIEWS.has(value as AppView);
}

export interface ParsedRoute {
  requestedView: AppView;
  isRootEntry: boolean;
}

export function parseRequestedRoute(pathname: string, hash: string): ParsedRoute {
  const normalizedPath = (pathname || '/').replace(/\/+$/, '').toLowerCase() || '/';
  const normalizedHash = (hash || '').trim().toLowerCase();

  const legalPathView = LEGAL_PATH_TO_VIEW[normalizedPath];
  if (legalPathView) {
    return { requestedView: legalPathView, isRootEntry: false };
  }

  if (normalizedHash && normalizedHash !== '#') {
    const hashView = HASH_TO_VIEW.get(normalizedHash);
    if (hashView) {
      return { requestedView: hashView, isRootEntry: false };
    }
  }

  if (normalizedPath !== '/') {
    const pathView = PATH_TO_VIEW.get(normalizedPath);
    if (pathView) {
      return { requestedView: pathView, isRootEntry: false };
    }
  }

  // Root URL ("/", "", or "#") defaults to Neural COSMOS Portal with root-entry flag
  // so unauthenticated visitors see the Portal and authenticated users enter COSMOS.
  return {
    requestedView: 'welcome',
    isRootEntry: normalizedPath === '/' && (!normalizedHash || normalizedHash === '#'),
  };
}

export interface AuthGateInput {
  requestedView: AppView;
  isRootEntry: boolean;
  authLoading: boolean;
  isAuthenticated: boolean;
  pendingRedirectView: AppView | null;
}

export interface AuthGateDecision {
  status: 'checking' | 'allow' | 'redirect';
  effectiveView: AppView;
  nextPendingRedirectView: AppView | null;
  shouldSyncUrl: boolean;
}

export function resolveAuthGate(input: AuthGateInput): AuthGateDecision {
  const {
    requestedView,
    isRootEntry,
    authLoading,
    isAuthenticated,
    pendingRedirectView,
  } = input;

  // Legal documents remain publicly readable regardless of authentication state.
  if (isPublicLegalView(requestedView)) {
    return {
      status: 'allow',
      effectiveView: requestedView,
      nextPendingRedirectView: pendingRedirectView,
      shouldSyncUrl: false,
    };
  }

  // While Firebase verifies session via onAuthStateChanged, show loading gate
  // before rendering any protected views or redirecting root visitors.
  if (authLoading) {
    return {
      status: 'checking',
      effectiveView: requestedView,
      nextPendingRedirectView: isProtectedView(requestedView)
        ? requestedView
        : pendingRedirectView,
      shouldSyncUrl: false,
    };
  }

  // Unauthenticated users must stay on Neural COSMOS Portal and never mount protected routes.
  if (!isAuthenticated) {
    if (isProtectedView(requestedView)) {
      return {
        status: 'redirect',
        effectiveView: 'welcome',
        nextPendingRedirectView: requestedView,
        shouldSyncUrl: true,
      };
    }

    return {
      status: 'allow',
      effectiveView: 'welcome',
      nextPendingRedirectView: pendingRedirectView,
      shouldSyncUrl: false,
    };
  }

  // Authenticated users landing on root ("/") or returning from login redirect to preserved destination or Explore Worlds.
  if (requestedView === 'welcome') {
    if (pendingRedirectView && isProtectedView(pendingRedirectView)) {
      return {
        status: 'redirect',
        effectiveView: pendingRedirectView,
        nextPendingRedirectView: null,
        shouldSyncUrl: true,
      };
    }
    if (isRootEntry) {
      return {
        status: 'redirect',
        effectiveView: 'hub',
        nextPendingRedirectView: null,
        shouldSyncUrl: true,
      };
    }
    return {
      status: 'allow',
      effectiveView: 'welcome',
      nextPendingRedirectView: null,
      shouldSyncUrl: false,
    };
  }

  // Authenticated users accessing any protected view are allowed cleanly.
  if (isRootEntry) {
    return {
      status: 'redirect',
      effectiveView: 'hub',
      nextPendingRedirectView: null,
      shouldSyncUrl: true,
    };
  }

  return {
    status: 'allow',
    effectiveView: requestedView,
    nextPendingRedirectView: null,
    shouldSyncUrl: false,
  };
}

export type TelemetryDeckAction =
  | 'checking'
  | 'prompt_signup'
  | 'open_signin'
  | 'allow_enter';

export interface TelemetryDeckActionInput {
  authLoading: boolean;
  isAuthenticated: boolean;
  hasSignedOutSession: boolean;
}

export function resolveTelemetryDeckAction(
  input: TelemetryDeckActionInput,
): TelemetryDeckAction {
  if (input.authLoading) {
    return 'checking';
  }
  if (input.isAuthenticated) {
    return 'allow_enter';
  }
  if (input.hasSignedOutSession) {
    return 'open_signin';
  }
  return 'prompt_signup';
}

export function getUrlForView(view: AppView): string {
  const legalPath = VIEW_TO_LEGAL_PATH[view];
  return legalPath ? legalPath : `/${VIEW_TO_HASH[view]}`;
}
