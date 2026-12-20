# COSMOS — Security Audit Report

**Audit Date:** 2026-12-19  
**Scope:** `server.ts`, `src/server/security.ts`, `src/middleware/auth.ts`, `src/db/*`, `src/lib/*`, `src/components/*`, `.env.example`, `package.json`, `package-lock.json`

---

## 1. Executive Summary

The backend already enforces server-side Gemini API key handling, Firebase Bearer token verification on `/api/user/*`, Drizzle ORM parameterized queries, security headers, rate limiting, request timeouts, and SVG XML escaping on `CosmicGame`'s diagram template. However, the audit identified **concrete remaining risks** across client-supplied AI `systemInstruction`, unauthenticated AI/WebSocket endpoints, `localStorage` plaintext password handling in `WelcomeScreen.tsx`, and npm dependency advisories.

---

## 2. Backend Endpoint Audit (`server.ts`)

| Check Item | Current Status | Evidence / Detail |
| --- | --- | --- |
| 1. `/api/chat` implementation | Upgraded to `ai.interactions.create` (`gemini-helium`, `store: false`) | Uses 25s `withTimeout`, returns `{ text }` cleanly |
| 2. Client-supplied `systemInstruction` | **VULNERABILITY (High)** | `server.ts` still accepts `req.body?.systemInstruction` (up to 2,000 chars) from `FloatingJarvis.tsx` — any caller can override the AI's system instructions (prompt injection / misuse) |
| 3. Request body validation | **Partial (Good on existing routes)** | `asTrimmedString`, `asBoundedNumber`, `asStringArray`, length caps applied; `/api/search/compare` validates object presence but not inner `a`/`b` text/media field types or sizes beyond the global `25mb` JSON body limit |
| 4. Rate limiting | **Partial** | IP-based sliding-window limiters active on `/api` (120/min), `/api/chat` (25/min), `/api/search/*` (30/min). **Missing** on `WS /ws/translate` upgrades. In-memory Map resets on restart and is single-instance only |
| 5. Error message disclosure | **Safe** | `sendSafeError` logs details server-side and returns generic client messages without stack traces. (Note: `src/middleware/auth.ts` logs token verification errors server-side and returns generic `401`.) |
| 6. Authentication middleware | **Present on `/api/user/*` only** | `requireAuth` verifies Firebase ID tokens via `adminAuth.verifyIdToken(token)`. AI endpoints (`/api/chat`, `/api/search/*`, `/ws/translate`) are intentionally public for guest preview |
| 7. Authorization / Ownership | **Safe on active DB routes** | `getUserCosmoses`, `deleteUserCosmos`, `getUserProgressByUid`, and `saveUserCosmos` (`setWhere: eq(cosmosSystems.userId, uid)`) all scope records strictly to `req.user.uid` |
| 8. API key handling | **Safe** | `GEMINI_API_KEY`, `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` remain exclusively in server-side `process.env`. No `VITE_` secret leaks found. `firebase-applet-config.json` holds public Firebase web config identifiers only (expected for client SDK) |
| 9. CORS & security headers | **Partial** | `X-Powered-By` disabled; `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` set. `X-Frame-Options` intentionally omitted for iframe preview compatibility. No explicit `CORS` middleware configured (same-origin default); no `Content-Security-Policy` configured yet |
| 10. Request timeouts | **Good on AI routes** | `withTimeout` wraps `/api/chat` (25s), `/api/search/match` (30s), `/api/search/compare` (25s), and `fetchAllowlistedJson` defaults to 12s. `WS /ws/translate` has no idle/session max duration timeout |

---

## 3. Detailed Security Findings & Severity

### Critical / High
1. **Plaintext passwords stored in browser `localStorage` (`WelcomeScreen.tsx`, `HolographicBiometricLock.tsx`)**
   - `cosmos_registered_users` and `cosmos_last_saved_credentials` store plaintext `{ email, password }` JSON objects in `localStorage` (lines 812–988 of `WelcomeScreen.tsx`).
   - Password reset allows overwriting passwords in `localStorage` by matching a `sector` string.
   - Auto-fills `passwordInput` and `regPassword` on mount from `localStorage`.
   - **Remediation (Phase 1.5 / Auth phase):** Remove plaintext password storage from `localStorage` and route real authentication solely through Firebase Auth (or Supabase Auth if migrated), keeping guest mode explicitly passwordless.
2. **Client-controlled `systemInstruction` on `POST /api/chat` (`server.ts`, `FloatingJarvis.tsx`)**
   - Allows arbitrary external callers to replace the system prompt via JSON body.
   - **Remediation:** Move all system prompts strictly server-side using a `mode` enum allowlist (`"jarvis" | "interpreter" | "research"`) and accept only structured, size-bounded context fields (`currentLayer`, `datasetSummary`).
3. **NPM Dependency Vulnerabilities (`npm audit --json` baseline)**
   - **15 total advisories:** `3 critical`, `6 high`, `5 moderate`, `1 low`.
   - **Direct dependencies flagged:** `vite` (`critical`, fix available) and `ws` (`high`, fix available).
   - **Transitive dependencies flagged:** `cross-spawn` (`critical`), `proxy-addr` (`critical`), `body-parser` (`high`), `browserslist` (`high`), `nanoid` (`high`), `postcss` (`high`), `source-map-js` (`high`), `baseline-browser-mapping` (`moderate`), `fflate` (`moderate`), `protobufjs` (`moderate`), `qs` (`moderate`), `semver` (`moderate`), `esbuild` (`low`).
   - **Remediation:** Test targeted upgrades of direct dependencies (`vite`, `ws`, `express` chain) in a dedicated hardening step, verifying build/dev server stability afterward.

### Medium
4. **Unauthenticated & uncapped `WS /ws/translate` bridge (`server.ts`)**
   - No rate limit, max concurrent session cap, Origin header check, or idle timeout on WebSocket upgrades to the billed Gemini Live translation API.
   - **Remediation:** Validate `Origin` header matches allowed host, enforce per-IP connection limit + max session duration, and validate max audio frame size.
5. **Global `25mb` JSON body limit (`server.ts`)**
   - Applied globally to every Express route including `/api/user/*` and `/api/chat`.
   - **Remediation:** Lower global JSON limit to `1mb` and apply a higher limit only on `/api/search/*` (for base64 image/audio uploads).
6. **Non-functional Settings UI displaying deprecated model names (`src/App.tsx`)**
   - Dropdown shows `Gemini 2.0 Flash` and `Gemini 1.5 Pro` (not connected to backend, which uses `gemini-helium`).
   - **Remediation:** Update display labels to reflect actual active capabilities or wire to an allowlisted server-side model selector.
7. **Database TLS configuration in `src/db/drizzle.config.ts`**
   - `ssl: false` is set for the private Cloud SQL connection; acceptable only inside private VPC/proxy networking — must be enabled when connecting over public networks (e.g., Supabase).

### Low / Informational
8. **Supabase & RLS Status**
   - `@supabase/supabase-js` is **not installed** and no live Supabase connection exists.
   - Active database is **Cloud SQL (PostgreSQL)** with application-layer authorization (`req.user.uid` checks in `src/db/users.ts`) — PostgreSQL-level RLS is **not** enabled on Cloud SQL tables.
   - Reference file `supabase/migrations/001_cosmos_rls.sql` defines complete RLS policies for all 5 target tables if a Supabase project is connected later.
9. **Simulated Biometric Lock (`HolographicBiometricLock.tsx`)**
   - Currently bypassed (`isBiometricVerified` defaults to `true` in `App.tsx`). Should be clearly documented as a visual effect rather than real biometric security.
10. **Strict input validation on `/api/search/compare`**
    - Validate `a` and `b` field shapes, MIME-type allowlists (`image/png`, `image/jpeg`, `image/webp`, `audio/*`), and decoded base64 byte lengths.
11. **Missing `Content-Security-Policy` header**
    - Add a carefully tuned report-only or frame-compatible CSP once CDN dependencies (Three.js, MediaPipe, Google Fonts, scientific APIs) are finalized.
12. **Client-side `dangerouslySetInnerHTML` (`src/components/CosmicGame.tsx`)**
    - Currently escapes `newObj.name` via inline XML entity escaping. Long-term best practice is replacing the template string with declarative React JSX `<svg>` elements.

---

## 4. Environment Variable Audit

| Variable | Location | Exposure | Purpose |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | Server `process.env` | Server-only | Gemini API (`interactions`, `embedContent`, `live`) |
| `APP_URL` | Server `process.env` | Server-only | Hosted app URL |
| `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` | Server `process.env` | Server-only | Active Cloud SQL runtime pool |
| `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD` | CLI/migration `process.env` | Server-only | Drizzle Kit schema push |
| `NASA_API_KEY` | `.env.example` (optional, unset) | Server-only | Optional higher-rate-limit NASA API key |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | `.env.example` (optional, unset) | Server-only / reference | Optional future Supabase migration |
| `firebase-applet-config.json` | Bundled client + server | Public Firebase web config | Firebase Auth initialization (`projectId: diesel-camera-l0bnn`) |

No hardcoded private API keys, database passwords, or service-role secrets were found in `src/` or `server.ts`.
