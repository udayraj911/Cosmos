# COSMOS — Firebase Architecture

**Audit Date:** 2026-12-19  
**Firebase Project ID:** `diesel-camera-l0bnn`  
**Config File:** `firebase-applet-config.json`

## 1. Active vs. Unused Services

COSMOS uses a **hybrid architecture**: **Firebase Authentication** for identity paired with **Cloud SQL (PostgreSQL)** via `drizzle-orm` + `pg` for persistent application data. It does **not** store application records in Firestore, Realtime Database, Firebase Storage, or Supabase.

| Service | Status in COSMOS | Verified Evidence |
| --- | --- | --- |
| **Firebase Authentication** | **Active** (Google Sign-In) | `src/lib/firebase.ts` (`signInWithPopup` with `GoogleAuthProvider`), `src/contexts/FirebaseContext.tsx`, `src/middleware/auth.ts` (`adminAuth.verifyIdToken`). |
| **Firebase Admin SDK** | **Active** (Token & App Check verification only) | `src/lib/firebase-admin.ts` initializes `adminAuth` and `adminAppCheck` with `projectId: firebaseConfig.projectId`. |
| **Firebase App Check** | **Monitoring Mode (Server Ready, Client Unconfigured)** | Server middleware `appCheckMonitor` is mounted on `/api` in monitoring mode (`APP_CHECK_ENFORCE` defaults to false). `firebase-applet-config.json` has `"recaptchaSiteKey": ""`, so the client SDK is **not** initialized. |
| **Cloud SQL (PostgreSQL)** | **Active Primary Database** | `src/db/index.ts`, `src/db/schema.ts`, `src/db/users.ts`. Stores `users`, `cosmos_systems`, and `user_progress`. |
| **Cloud Firestore** | **Not Used in Code** | `firebase-applet-config.json` lists `firestoreDatabaseId` (`ai-studio-cosmos-886eb9b0-4142-4ddc-9d3c-fdf405cf6259`), but there are zero `firebase/firestore` / `getFirestore` imports and no `firestore.rules` or `firebase.json` in the repo. |
| **Firebase Realtime Database** | **Not Used** | Zero `firebase/database` / `getDatabase` imports. |
| **Firebase Storage** | **Not Used** | `storageBucket` is listed in `firebase-applet-config.json`, but there are zero `firebase/storage` / `getStorage` imports and no `storage.rules`. |
| **Cloud Functions** | **Not Used** | Zero `firebase/functions` imports and no functions directory. |
| **Supabase** | **Not Used (Legacy SQL File Only)** | Zero Supabase SDK imports; `supabase/migrations/001_cosmos_rls.sql` exists as an unused reference migration. |

## 2. Authentication & Data Flow

1. **Client Sign-In (`src/lib/firebase.ts`, `src/contexts/FirebaseContext.tsx`):**
   - Users sign in via Google (`signInWithPopup`).
   - Session persistence uses the default Firebase Web Auth browser persistence.
   - `onAuthStateChanged` triggers `POST /api/user/sync` with a Bearer ID token (deduplicated per user for 30 seconds).
   - `authFetch()` attaches `Authorization: Bearer <idToken>` and retries once with `getIdToken(true)` if the backend returns `401` with `code: "AUTH_EXPIRED"`.
   - `exportMyData()` calls `GET /api/user/export`.
   - `deleteMyAccount()` calls `DELETE /api/user/account` (deletes PostgreSQL records inside a transaction), then calls client-side `deleteUser(user)` (handles `auth/requires-recent-login`).
2. **Express Middleware (`src/middleware/auth.ts`, `server.ts`):**
   - `optionalAuth` runs on `/api/*` so signed-in users receive per-UID rate-limit buckets; repeated valid tokens are cached for up to 60 seconds keyed by **SHA-256 digest** (raw tokens are never stored in memory).
   - `appCheckMonitor` runs on `/api/*` in monitoring mode (`enforce = process.env.APP_CHECK_ENFORCE === 'true'`). It validates `X-Firebase-AppCheck` when present without blocking requests until enforcement is explicitly enabled.
   - `requireAuth` protects every `/api/user/*` endpoint: validates Bearer header presence, checks JWT structure (`isPlausibleJwt`), calls `adminAuth.verifyIdToken(token)`, verifies `decoded.uid`, and attaches `req.user`.
3. **Database Layer (`src/db/schema.ts`, `src/db/users.ts`):**
   - All queries are parameterized via Drizzle ORM.
   - `users` (`uid` unique, `email`, `display_name`, `photo_url`, `division`, `sector`, `quote`, timestamps)
   - `cosmos_systems` (`system_id` unique, `user_id` → `users.uid`, `title`, `pages_data`, timestamps)
   - `user_progress` (`user_id` unique → `users.uid`, `high_score`, `completed_missions`, `updated_at`)
   - Note: Foreign keys on `cosmos_systems.user_id` and `user_progress.user_id` do not define `ON DELETE CASCADE`; therefore `deleteUserAccount(uid)` explicitly deletes child tables before `users` inside `db.transaction(...)`.

## 3. Admin SDK IAM Constraints

Google-hosted/Starter Tier projects may not grant IAM permissions for privileged Admin Auth methods. Therefore, COSMOS intentionally avoids:
- `adminAuth.deleteUser(...)`
- `adminAuth.getUser(...)`
- `adminAuth.revokeRefreshTokens(...)`
- `adminAuth.verifyIdToken(token, true)` (revocation checks)

Account deletion splits responsibilities cleanly: the server deletes PostgreSQL rows scoped to `req.user!.uid`, and the client deletes its own Firebase Auth user via `deleteUser(user)`.

## 4. Environment Variables

| Variable | Scope | Purpose |
| --- | --- | --- |
| `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Server-only | Cloud SQL (PostgreSQL) connection pool (`src/db/index.ts`). |
| `GEMINI_API_KEY` | Server-only | Gemini API access. |
| `NASA_API_KEY` | Server-only (optional) | NASA scientific APIs (falls back to `DEMO_KEY`). |
| `APP_URL` | Server-only | Runtime hosting URL / Vite allowed host derivation. |
| `ALLOWED_PREVIEW_HOSTS` | Server-only (optional) | Comma-separated exact Vite preview hostnames. |
| `APP_CHECK_ENFORCE` | Server-only (optional) | Set to `"true"` only after configuring a real reCAPTCHA site key and client App Check initialization. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Server-only (optional) | Distributed rate-limit backend (in-memory fallback). |

Firebase Web configuration lives in `firebase-applet-config.json` (public client identifiers only; no private service account key is stored in the repository).
