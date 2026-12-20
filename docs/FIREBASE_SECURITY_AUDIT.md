# COSMOS — Firebase Security Audit

**Audit Date:** 2026-12-19  
**Scope:** Firebase Auth, Express authentication/App Check middleware, Cloud SQL user data layer, client auth helpers, and related legacy artifacts.

## 1. Existing Security Baseline (Before Phase 2)

- Firebase Web Auth used Google Sign-In (`signInWithPopup`) with `firebase-applet-config.json`.
- Express backend verified Bearer ID tokens with `adminAuth.verifyIdToken(token)`.
- All `/api/user/*` endpoints used `requireAuth` and derived `uid` from `req.user!.uid` (never trusting body `uid`).
- Drizzle ORM used parameterized SQL queries for `users`, `cosmos_systems`, and `user_progress`.
- Rate limiting (`createRateLimiter`) and `securityHeaders` were active on `/api/*`.
- No Firebase Admin private keys or secrets were committed to the repository.

## 2. Hardening Completed in Phase 2

| Area | Finding | Fix Applied |
| --- | --- | --- |
| **Token Pre-Validation** | Arbitrary non-JWT bearer strings hit `adminAuth.verifyIdToken()`. | Added `isPlausibleJwt()` (3 base64url segments, 20–8192 chars) in `src/middleware/auth.ts` to fail fast with `401 AUTH_INVALID`. |
| **In-Memory Token Cache** | `optionalAuth` keyed its cache by raw bearer ID token strings. | Replaced raw token keys with SHA-256 digests (`hashTokenForCache`) so raw JWTs are never stored in memory. |
| **Diagnostic Visibility** | Rejected auth tokens were not consistently logged with request IDs. | Added structured `auth_rejected`, `app_check_denied`, and `app_check_monitor_invalid` logs without logging tokens or credentials. |
| **App Check Readiness** | No App Check verification hook existed on the server. | Exported `adminAppCheck` in `src/lib/firebase-admin.ts` and mounted `appCheckMonitor` on `/api` in monitoring mode (`enforce` defaults to `false`). |
| **Ownership Error Semantics** | Cross-user `saveUserCosmos` conflict threw a generic `Error` (HTTP `500`); `deleteUserCosmos` did not distinguish missing (`404`) from foreign-owned (`403`). | Added typed `AuthorizationError` (`403 FORBIDDEN`) and `NotFoundError` (`404 NOT_FOUND`) in `src/db/users.ts`; mapped them cleanly in `server.ts`. |
| **Missing Profile Bio Update** | `POST /api/user/bio` returned `200` with `null` when no profile row existed. | Route now returns `404 NOT_FOUND` when `updateUserCadetBio` returns `null`. |
| **Data Export & Account Deletion** | No self-service data export or account deletion endpoints existed. | Added `GET /api/user/export` (`Cache-Control: no-store`, attachment header) and `DELETE /api/user/account` (transactional deletion of `user_progress`, `cosmos_systems`, and `users` scoped to `req.user!.uid`), plus client `exportMyData()` / `deleteMyAccount()` in `FirebaseContext.tsx` and `deleteCurrentFirebaseAccount()` in `src/lib/firebase.ts` (handling `auth/requires-recent-login`). |
| **Expired Token Refresh** | Client `authFetch()` did not retry once on `401 AUTH_EXPIRED`. | Updated `authFetch()` to attempt a single silent forced refresh (`getIdToken(true)`) when backend responds with `401` and `code: "AUTH_EXPIRED"`. |
| **Testable Factories** | Auth middleware was tightly coupled to singleton `adminAuth`. | Exported `createRequireAuth`, `createOptionalAuth`, and `createAppCheckMonitor` and added `src/middleware/auth.test.ts` (14 passing checks). |

## 3. Remaining Findings & Action Items

| Severity | Finding | Location | Recommended Next Step |
| --- | --- | --- | --- |
| **High** | Local demo/guest login stores plaintext `{ email, password }` JSON in `localStorage` (`cosmos_registered_users`, `cosmos_last_saved_credentials`) and allows password overwrites by sector. | `src/components/WelcomeScreen.tsx` (lines 198, 211, 265, 812–975) | Keep guest mode passwordless or migrate email/password sign-in to Firebase Auth once the Email/Password provider is enabled in Firebase Console (intentionally not modified silently to avoid breaking existing guest flows or enabling unrequested providers). |
| **Medium** | `firebase-applet-config.json` has `"recaptchaSiteKey": ""`, so Firebase App Check client SDK is not initialized and server runs in monitoring mode only. | `firebase-applet-config.json`, `src/middleware/auth.ts` | Register the web app with reCAPTCHA Enterprise in Firebase Console, populate `recaptchaSiteKey`, initialize client App Check (`initializeAppCheck`), monitor logs for legitimate traffic, then set `APP_CHECK_ENFORCE="true"`. |
| **Medium** | PostgreSQL connection pool does not explicitly configure TLS (`ssl`). | `src/db/index.ts` | Confirm whether Cloud SQL connections traverse a private proxy/VPC (e.g., Cloud SQL Auth Proxy) or require explicit `ssl: { rejectUnauthorized: true }` for public IP connections. |
| **Medium** | Email/Password auth features (registration, email verification, password reset) are not configured on Firebase Auth; only Google Sign-In is implemented. | `src/lib/firebase.ts` | If email/password accounts are desired, enable Email/Password in Firebase Console and wire `createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `sendEmailVerification`, and `sendPasswordResetEmail`. |
| **Low** | No UI buttons currently invoke `exportMyData()` or `deleteMyAccount()` (helpers are exposed on `FirebaseContext`). | `src/contexts/FirebaseContext.tsx` | Wire profile settings controls with the existing accessible `ConfirmModal` for account deletion. |
| **Low** | `cosmos_systems.user_id` and `user_progress.user_id` lack SQL `ON DELETE CASCADE`; deletion relies on `deleteUserAccount()` transaction order. | `src/db/schema.ts` | Add `onDelete: 'cascade'` in a future schema migration if convenient. |
| **Low** | Unused Supabase RLS migration file remains in repository. | `supabase/migrations/001_cosmos_rls.sql` | Remove or archive if Supabase is permanently out of scope. |
| **Info** | `adminAuth.verifyIdToken(token)` does not pass `checkRevoked: true` due to IAM constraints on Starter Tier/hosted projects. | `src/middleware/auth.ts` | Acceptable under current hosting; ID tokens expire naturally in 1 hour. Re-evaluate only if a dedicated service account with IAM Auth access is provisioned. |
| **Info** | Note on `account deletion` failure sequencing: if `DELETE /api/user/account` succeeds and client `deleteUser(user)` subsequently fails with `auth/requires-recent-login`, the DB data is already wiped while the Firebase Auth record remains until re-authentication. | `src/contexts/FirebaseContext.tsx` | Prompt re-authentication (e.g., `reauthenticateWithPopup`) *before* calling `DELETE /api/user/account` in the future profile UI. |
