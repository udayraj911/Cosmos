# COSMOS — Backend Security Implementation (Phase 3)

**Updated:** 2026-12-19  
**Stack:** Express + TypeScript (`server.ts`), Zod validation, Firebase Admin Auth (Bearer tokens), Cloud SQL (PostgreSQL via Drizzle ORM), Gemini API (`@google/genai`), optional Upstash Redis REST rate limiting.

> **Important Note on Authentication Stack:**  
> This repository uses **Firebase Authentication** (`firebase-admin` Bearer ID-token verification) paired with **Cloud SQL (PostgreSQL)** — **not** Supabase. Phase 3 preserves and integrates the Phase 2 Firebase Auth verification middleware without introducing a second authentication provider.

## 1. Key Controls Implemented

### A. Server-Controlled System Instructions & Prompt-Injection Defense
- `src/server/validation.ts` defines `FORBIDDEN_CLIENT_INSTRUCTION_KEYS` (`systemInstruction`, `system_instruction`, `systemPrompt`, `developerInstruction`, `tools`, `toolConfig`, `model`, `apiKey`, `role`, `isAdmin`, `uid`, `userId`).
- Any client request attempting to pass these fields to `/api/chat`, `/api/ai/interpret`, `/api/ai/science`, or `/api/user/*` mutations is immediately rejected with **HTTP `400 FORBIDDEN_INPUT_FIELD`**.
- `buildServerChatSystemInstruction(mode, readingLevel)` builds prompts exclusively on the server with explicit anti-injection rules.
- Untrusted user text, sandbox summaries, and dataset contexts are wrapped inside XML-like delimiter tags (`<user_message>`, `<sandbox_context>`, `<dataset_context>`) with closing-tag neutralization via `wrapUntrustedData()`.
- Discipline values on `/api/ai/science` pass through `resolveSafeDiscipline()` (server-side allowlist map) so free-form user input is never interpolated into `system_instruction`.
- Optional `datasetRef` identifiers on `/api/chat` and `/api/ai/science` are validated against `ALLOWED_DATASET_REFS` and loaded server-side.

### B. Strict Input Validation & Route-Scoped Body Limits
- Every `/api/*` endpoint validates inputs with strict Zod schemas (`.strict()` rejects unexpected keys):
  - `/api/chat`: `message` (1–4000 chars), optional `mode`, `conversationId`, `readingLevel`, `datasetRef`, bounded `context`.
  - `/api/ai/interpret` & `/api/ai/science`: bounded strings, reading-level enums, safe `datasetRef`.
  - `/api/data/earth/climate`: finite `lat` (`-85..85`), `lon` (`-180..180`), integer years (`1950..2025`, `endYear >= startYear`, max 75-year span), optional `label`.
  - Static public dataset routes (`/co2`, `/events`, `/quakes`, `/weather`, `/neo`, `/apod`, `/exoplanets`): `emptyQuerySchema` rejects unexpected query params.
  - `/api/search/match` & `/api/search/compare`: base64 charset and size checks plus strict image/audio MIME allowlists (`image/svg+xml` rejected).
  - `/api/user/*`: bounded profile fields, safe `systemId` regex, `pagesData` ≤ 2 MB, bounded integer `highScore`.
- Route-scoped `express.json()` limits replace the previous global 25 MB limit:
  - Default `/api/*`: **128 KB**
  - `/api/user/cosmoses`: **2.5 MB**
  - `/api/search/*`: **12 MB**

### C. AI API Safety (Timeouts, Retries, Output Validation)
- `GEMINI_API_KEY` remains strictly server-side (`process.env.GEMINI_API_KEY`).
- Outbound Gemini calls use `withTimeout()` (25–30s) and bounded `withRetry()` (`maxAttempts: 2`, exponential backoff + jitter; never retries auth, validation, or daily quota exhaustion).
- `/api/ai/interpret` validates parsed JSON output against `interpretOutputSchema` before caching or returning.
- `/api/chat` and `/api/ai/science` verify non-empty string output and enforce a `MAX_AI_OUTPUT_CHARS` cap (`12,000`).

### D. Centralized Error Handling & Secure Logging
- All API error responses use a single structured envelope (`buildErrorEnvelope`):
  ```json
  {
    "success": false,
    "error": {
      "code": "INTERNAL_SERVER_ERROR",
      "message": "Something went wrong. Please try again.",
      "requestId": "..."
    }
  }
  ```
- Unmatched `/api/*` paths return JSON `404 NOT_FOUND`.
- `centralErrorHandler` translates oversized bodies (`413 PAYLOAD_TOO_LARGE`), malformed JSON (`400 INVALID_JSON`), `ApiAppError`, `AuthorizationError`/`NotFoundError`, and unhandled exceptions (`500 INTERNAL_SERVER_ERROR`) without exposing stack traces, paths, SQL errors, or provider secrets.
- `redactSensitive()` masks PostgreSQL URLs, passwords, API keys, Bearer tokens, App Check headers, and stack paths before logs are written.

### E. Headers, CORS, Proxy Trust, and WebSocket Hardening
- `app.disable("x-powered-by")` and `app.set("trust proxy", parseTrustedProxyHops(process.env.TRUST_PROXY_HOPS, 1))` (integer `0..3`, never boolean `true`).
- Explicit exact-origin CORS allowlist (`createCorsMiddleware()`) on `/api/*` — never uses `*`. Untrusted cross-origin requests receive `403 CORS_DENIED`.
- Security headers: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-XSS-Protection: 0`, `X-DNS-Prefetch-Control: off`, `X-Download-Options: noopen`, `X-Permitted-Cross-Domain-Policies: none`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Permissions-Policy`, and `Strict-Transport-Security` in production/HTTPS.
- Auth is Bearer-token based (no session cookies, avoiding cookie CSRF complexity).
- `/ws/translate` enforces Origin allowlist checks on upgrade, `maxPayload: 256 KB`, per-IP connection rate limit (`15/min`), BCP-47 query validation, audio chunk length cap, and generic error messages to clients.

## 2. Dependency Audit Summary

A read-only `npm audit --omit=dev --audit-level=high` flagged transitive packages (`body-parser`, `browserslist`, `cross-spawn`, `esbuild`, `nanoid`, `postcss`, `baseline-browser-mapping`, `fflate`, `protobufjs`). No breaking blind `npm audit fix` was executed automatically; review targeted upgrades separately and re-test builds before deploying.
