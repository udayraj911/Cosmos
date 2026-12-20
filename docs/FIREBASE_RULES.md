# COSMOS — Database Authorization & Rules

**Audit Date:** 2026-12-19

## 1. Why There Is No Active `firestore.rules` File

Although `firebase-applet-config.json` includes a `firestoreDatabaseId` (`ai-studio-cosmos-886eb9b0-4142-4ddc-9d3c-fdf405cf6259`), **COSMOS does not use Cloud Firestore, Realtime Database, or Firebase Storage in application code**. There are:
- Zero `firebase/firestore`, `firebase/database`, or `firebase/storage` imports in `src/` or `server.ts`.
- No `firestore.rules`, `storage.rules`, or `firebase.json` files in the repository.

Because the primary database is **Cloud SQL (PostgreSQL)** accessed exclusively through the Express backend, **the Firestore Emulator does not apply** to COSMOS's live data path. Instead, authorization rules are enforced in Express middleware and Drizzle ORM queries (`src/middleware/auth.ts`, `server.ts`, `src/db/users.ts`).

> If Cloud Firestore or Firebase Storage is ever added later, deploy strict deny-by-default security rules (`allow read, write: if false;` unless `request.auth != null && request.auth.uid == userId`) before storing any client-accessible data.

## 2. Active Server-Side Authorization Rules (Cloud SQL)

Every `/api/user/*` endpoint enforces the following rules:

| Endpoint | Auth Middleware | Identity Source | Ownership & Field Validation |
| --- | --- | --- | --- |
| `POST /api/user/sync` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | `email` from verified token; `displayName` bounded (120 chars); `photoUrl` restricted to `http(s)://` (500 chars). Upserts only `users.uid == req.user!.uid`. |
| `POST /api/user/bio` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | Explicit allowlist (`division`, `sector`, `quote`, `displayName`) with length bounds. Updates only `users.uid == req.user!.uid`. Returns `404 NOT_FOUND` if profile does not exist. |
| `GET /api/user/cosmoses` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | `WHERE cosmos_systems.user_id = req.user!.uid`. |
| `POST /api/user/cosmoses` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | Validates `systemId` (≤120 chars), `title` (≤120 chars), `pagesData` (string ≤2 MB). `onConflictDoUpdate` includes `setWhere: eq(cosmosSystems.userId, uid)` and throws `403 FORBIDDEN` if another user owns `systemId`. |
| `DELETE /api/user/cosmoses/:systemId` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | Checks existing row owner first: returns `404 NOT_FOUND` if absent, `403 FORBIDDEN` if owned by another user, otherwise deletes `WHERE system_id = ? AND user_id = req.user!.uid`. |
| `GET /api/user/progress` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | `WHERE user_progress.user_id = req.user!.uid`. |
| `POST /api/user/progress` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | Bounds `highScore` (`0..10_000_000` int) and `completedMissions` (max 200 strings, ≤100 chars each). Upserts only `user_progress.user_id = req.user!.uid`. |
| `GET /api/user/export` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | Exports only the caller's own `users`, `cosmos_systems`, and `user_progress` rows. Sets `Cache-Control: no-store` and attachment header. |
| `DELETE /api/user/account` | `requireAuth`, `userApiLimiter` | `req.user!.uid` | Deletes `user_progress`, `cosmos_systems`, and `users` strictly for `req.user!.uid` inside a single SQL transaction. Client then calls Firebase `deleteUser(user)`. |

**Privilege-escalation prevention:** None of the `/api/user/*` endpoints accept `uid`, `userId`, `role`, or `isAdmin` from `req.body`, `req.params`, or `req.query`. This invariant is checked automatically by `src/middleware/auth.test.ts`.

## 3. Firebase Console Configuration Checklist

### App Check Enrollment (Before Enabling Enforcement)
1. In Firebase Console → **App Check**, register the web app with **reCAPTCHA Enterprise**.
2. Add the site key to `firebase-applet-config.json` (`"recaptchaSiteKey"`).
3. Initialize `initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(...), isTokenAutoRefreshEnabled: true })` in `src/lib/firebase.ts`.
4. Send the token in the `X-Firebase-AppCheck` header from `authFetch()`.
5. Keep `APP_CHECK_ENFORCE` unset (monitoring mode) while reviewing `app_check_monitor_invalid` logs.
6. Set `APP_CHECK_ENFORCE="true"` only after verifying legitimate client traffic passes. App Check is **not** a replacement for Firebase Auth, ownership checks, or rate limiting.

### Optional: Email/Password Authentication (If Requested Later)
1. Enable **Email/Password** in Firebase Console → **Authentication → Sign-in method**.
2. Configure authorized domains and email templates for **Email address verification** and **Password reset**.
3. Replace plaintext `localStorage` credential handling in `src/components/WelcomeScreen.tsx` with Firebase Auth calls.
