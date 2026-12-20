import assert from 'node:assert/strict';
import {
  getUrlForView,
  isProtectedView,
  isPublicLegalView,
  isValidProtectedRedirectTarget,
  parseRequestedRoute,
  resolveAuthGate,
  resolveTelemetryDeckAction,
} from './authGuard.ts';
import type { AppView } from '../types/science';

const PROTECTED_WORLDS: AppView[] = [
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
];

// 1. All 8 world views + hub + bio must be classified as protected
for (const view of PROTECTED_WORLDS) {
  assert.equal(isProtectedView(view), true, `${view} must be protected`);
  assert.equal(isPublicLegalView(view), false, `${view} is not a legal page`);
}

// Public views must not be marked protected
assert.equal(isProtectedView('welcome'), false);
assert.equal(isProtectedView('privacy-policy'), false);
assert.equal(isProtectedView('terms-and-conditions'), false);
assert.equal(isPublicLegalView('privacy-policy'), true);
assert.equal(isPublicLegalView('terms-and-conditions'), true);

// 2. Route parsing covers root, hash routes, direct path routes, and legal paths
assert.deepEqual(parseRequestedRoute('/', ''), { requestedView: 'welcome', isRootEntry: true });
assert.deepEqual(parseRequestedRoute('/', '#'), { requestedView: 'welcome', isRootEntry: true });
assert.deepEqual(parseRequestedRoute('/', '#welcome'), { requestedView: 'welcome', isRootEntry: false });
assert.deepEqual(parseRequestedRoute('/', '#earth-lab'), { requestedView: 'earth-lab', isRootEntry: false });
assert.deepEqual(parseRequestedRoute('/', '#universe/game'), { requestedView: 'game', isRootEntry: false });
assert.deepEqual(parseRequestedRoute('/', '#universe/explorer'), { requestedView: 'explorer', isRootEntry: false });
assert.deepEqual(parseRequestedRoute('/', '#universe/builder'), { requestedView: 'builder', isRootEntry: false });
assert.deepEqual(parseRequestedRoute('/earth-lab', ''), { requestedView: 'earth-lab', isRootEntry: false });
assert.deepEqual(parseRequestedRoute('/ai-science/', ''), { requestedView: 'ai-science', isRootEntry: false });
assert.deepEqual(parseRequestedRoute('/privacy-policy', ''), { requestedView: 'privacy-policy', isRootEntry: false });
assert.deepEqual(parseRequestedRoute('/terms-and-conditions', ''), {
  requestedView: 'terms-and-conditions',
  isRootEntry: false,
});

// 3. Test 1 (Entry-point): Unauthenticated user opening root URL sees Neural COSMOS Portal
const unauthRoot = resolveAuthGate({
  requestedView: 'welcome',
  isRootEntry: true,
  authLoading: false,
  isAuthenticated: false,
  pendingRedirectView: null,
});
assert.equal(unauthRoot.status, 'allow');
assert.equal(unauthRoot.effectiveView, 'welcome');

// 4. Direct URL / Back-button protection: Unauthenticated user entering any protected URL is redirected to Portal
for (const view of PROTECTED_WORLDS) {
  const decision = resolveAuthGate({
    requestedView: view,
    isRootEntry: false,
    authLoading: false,
    isAuthenticated: false,
    pendingRedirectView: null,
  });
  assert.equal(decision.status, 'redirect', `${view} must redirect unauthenticated user`);
  assert.equal(decision.effectiveView, 'welcome');
  assert.equal(decision.nextPendingRedirectView, view);
  assert.equal(decision.shouldSyncUrl, true);
}

// 5. While Firebase auth state is loading, protected routes show checking state without mounting
const loadingProtected = resolveAuthGate({
  requestedView: 'space-lab',
  isRootEntry: false,
  authLoading: true,
  isAuthenticated: false,
  pendingRedirectView: null,
});
assert.equal(loadingProtected.status, 'checking');
assert.equal(loadingProtected.nextPendingRedirectView, 'space-lab');

// Legal pages stay accessible even while Firebase auth is loading or unauthenticated
const unauthLegal = resolveAuthGate({
  requestedView: 'privacy-policy',
  isRootEntry: false,
  authLoading: true,
  isAuthenticated: false,
  pendingRedirectView: 'earth-lab',
});
assert.equal(unauthLegal.status, 'allow');
assert.equal(unauthLegal.effectiveView, 'privacy-policy');
assert.equal(unauthLegal.nextPendingRedirectView, 'earth-lab');

// 6. Signing in redirects to preserved protected destination (e.g. Earth Lab)
const postLoginPreserved = resolveAuthGate({
  requestedView: 'welcome',
  isRootEntry: false,
  authLoading: false,
  isAuthenticated: true,
  pendingRedirectView: 'earth-lab',
});
assert.equal(postLoginPreserved.status, 'redirect');
assert.equal(postLoginPreserved.effectiveView, 'earth-lab');
assert.equal(postLoginPreserved.nextPendingRedirectView, null);

// Explicitly opening #welcome while authenticated without pendingRedirectView allows Telemetry Deck access
const explicitPortalWhileSignedIn = resolveAuthGate({
  requestedView: 'welcome',
  isRootEntry: false,
  authLoading: false,
  isAuthenticated: true,
  pendingRedirectView: null,
});
assert.equal(explicitPortalWhileSignedIn.status, 'allow');
assert.equal(explicitPortalWhileSignedIn.effectiveView, 'welcome');

// 7. Authenticated refresh on protected page or root URL loads directly
const authRefreshLab = resolveAuthGate({
  requestedView: 'data-studio',
  isRootEntry: false,
  authLoading: false,
  isAuthenticated: true,
  pendingRedirectView: null,
});
assert.equal(authRefreshLab.status, 'allow');
assert.equal(authRefreshLab.effectiveView, 'data-studio');

const authRoot = resolveAuthGate({
  requestedView: 'welcome',
  isRootEntry: true,
  authLoading: false,
  isAuthenticated: true,
  pendingRedirectView: null,
});
assert.equal(authRoot.status, 'redirect');
assert.equal(authRoot.effectiveView, 'hub');

// 8. Telemetry Deck long-press auth checks (Sections 8 & 10)
assert.equal(
  resolveTelemetryDeckAction({ authLoading: true, isAuthenticated: false, hasSignedOutSession: false }),
  'checking',
);
assert.equal(
  resolveTelemetryDeckAction({ authLoading: false, isAuthenticated: false, hasSignedOutSession: false }),
  'prompt_signup',
);
assert.equal(
  resolveTelemetryDeckAction({ authLoading: false, isAuthenticated: false, hasSignedOutSession: true }),
  'open_signin',
);
assert.equal(
  resolveTelemetryDeckAction({ authLoading: false, isAuthenticated: true, hasSignedOutSession: false }),
  'allow_enter',
);
assert.equal(
  resolveTelemetryDeckAction({ authLoading: false, isAuthenticated: true, hasSignedOutSession: true }),
  'allow_enter',
);

// 9. Redirect target validator rejects public/unknown views
assert.equal(isValidProtectedRedirectTarget('earth-lab'), true);
assert.equal(isValidProtectedRedirectTarget('game'), true);
assert.equal(isValidProtectedRedirectTarget('welcome'), false);
assert.equal(isValidProtectedRedirectTarget('privacy-policy'), false);
assert.equal(isValidProtectedRedirectTarget('unknown'), false);

// 10. URL formatter preserves hash and legal path canonical URLs
assert.equal(getUrlForView('welcome'), '/#welcome');
assert.equal(getUrlForView('hub'), '/#worlds');
assert.equal(getUrlForView('game'), '/#universe/game');
assert.equal(getUrlForView('privacy-policy'), '/privacy-policy');

console.log('authGuard tests passed (all protected routes, Telemetry Deck checks, and auth states verified)');
