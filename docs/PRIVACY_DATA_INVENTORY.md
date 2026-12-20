# COSMOS Privacy Data Inventory

> **Status:** Draft inventory matching the active codebase as of December 19, 2026. Intended to support legal review before public launch. Not legal advice.

## Active Architecture Summary
- **Authentication:** Firebase Authentication (Google Sign-In) + optional Firebase App Check verification.
- **Persistent Server Database:** Google Cloud SQL (PostgreSQL) via Drizzle ORM.
- **Supabase Status:** **NOT used in runtime.** (`supabase/migrations/001_cosmos_rls.sql` is an unused legacy file.)
- **Cookies & Analytics:** **None.** Zero advertising pixels, zero third-party analytics SDKs, and zero custom `document.cookie` writes.
- **AI Provider:** Google Gemini via server-side `@google/genai` SDK (`store: false` on Interactions API requests).

---

## 1. Server-Side Cloud SQL Tables (`public` schema)

| Table | Column(s) | Category | Purpose | Retention | Exportable (`/api/user/export`) | Deletable (`DELETE /api/user/account`) |
| --- | --- | --- | --- | --- | --- | --- |
| `users` | `id`, `uid`, `email`, `display_name`, `photo_url` | Identity / Registration | Firebase Auth identity sync & profile display | Until account deletion | Yes | Yes (transaction) |
| `users` | `division`, `sector`, `quote`, `created_at`, `updated_at` | User Profile | Optional onboarding / Tactical Settings profile fields | Until account deletion | Yes | Yes (transaction) |
| `cosmos_systems` | `id`, `system_id`, `user_id`, `title`, `pages_data`, `created_at`, `updated_at` | User-Generated Content | Saved Cosmos Builder solar systems & pages JSON | Until deleted by user or account deletion | Yes | Yes (transaction) |
| `user_progress` | `id`, `user_id`, `high_score`, `completed_missions`, `updated_at` | Learning Progress | Quiz / game high score and completed mission IDs | Until account deletion | Yes | Yes (transaction) |
| `user_consents` | `id`, `user_id`, `document_type`, `document_version`, `accepted_at`, `source` | Legal / Consent Record | Proof of accepted Privacy Policy & Terms versions and timestamp | Until account deletion *(legal retention requirement review pending)* | Yes | Yes (transaction; deleted prior to `users`) |

---

## 2. Browser `localStorage` Keys (Client-Side Only — Never Uploaded Automatically)

| Key / Prefix | Data Stored | Risk / Sensitivity | Cleared by "Clear Local Device Data" |
| --- | --- | --- | --- |
| `cosmos_registered_users` | Legacy demo modal signup entries (`email`, `name`, **plaintext `password`**, `sector`) | **HIGH — plaintext demo password warning** (never sent to server; document remediation in legal checklist) | Yes |
| `cosmos_last_saved_credentials` | Legacy demo autofill (`email`, **plaintext `password`**) | **HIGH — plaintext demo password warning** | Yes |
| `cosmos_registered_fingerprint_user` | Legacy simulated bioprint demo UI (`email`, `name`, no real biometric template) | Low | Yes |
| `cosmos_universe_slots_*` | Locally saved universe explorer slots | Low | Yes |
| `cosmos_active_universe_id_*` | Active universe slot ID | Low | Yes |
| `cosmos_universe_bridges_*` | Inter-universe connection preferences | Low | Yes |
| `cosmos_custom_planets_*` | User-created custom planets | Low | Yes |
| `cosmos_builder_pages` | Local Cosmos Builder drafts | Low | Yes |
| `cosmos_builder_current_page` | Active builder page index | Low | Yes |
| `knowledgeQuest_stats` | Local quiz statistics | Low | Yes |
| `kq_answer_*` | Local quiz answer selections | Low | Yes |
| `cosmos_pending_legal_consent` | Temporary pre-auth acceptance (`privacyVersion`, `termsVersion`, `acceptedAt`, `source`) until flushed to `POST /api/user/consent` | Low | Yes |

*Note: Firebase Authentication also manages its own standard browser session persistence keys/IndexedDB entries.*

---

## 3. Ephemeral Server / Network Processing (Not Saved in Cloud SQL)

| Endpoint / Feature | Data Processed | Third-Party Recipient | Persisted? |
| --- | --- | --- | --- |
| `POST /api/chat` | User question, optional dataset ref, optional persona/level | Google Gemini (`store: false`) | No |
| `POST /api/ai/interpret` | Public dataset summary & interpretation prompt | Google Gemini (`store: false`) | 15-min in-memory cache (`interpretCache`) for public datasets only |
| `POST /api/ai/science` | Topic / dataset context | Google Gemini (`store: false`) | No |
| `POST /api/search/match` | Optional text, base64 image, or audio clip | Google Gemini (`store: false`) | No |
| `POST /api/search/compare` | Two multimodal inputs (text/image/audio) | Google Gemini (`store: false`) | No |
| `WS /ws/translate` | Live PCM audio stream & target language code | Google Gemini Live Translate | No |
| Rate limiter | Client IP (bounded `trust proxy`) or Firebase UID hash/key | Optional Upstash Redis | Short expiring window only |
| Structured logs | `requestId`, `method`, `endpoint`, `httpStatus`, `durationMs`, 12-char SHA-256 `uidHash`, rate-limit events | Server stdout / host logging | Redacted via `redactSensitive()`; retention controlled by host |

---

## 4. Camera, Microphone & External Scientific APIs

| Feature / API | Data Sent Externally | Account PII Sent? |
| --- | --- | --- |
| Webcam Gesture Tracker | Processed locally in browser (MediaPipe) | No video frames uploaded |
| Voice Command Listener | Browser Speech Recognition API | Handled by browser vendor |
| NASA (APOD, EONET, NeoWs, Exoplanet Archive/Caltech) | Standard public scientific query params | No |
| NOAA (GML CO2, SWPC Space Weather) | None / public endpoints | No |
| USGS Earthquakes | Standard feed parameters | No |
| Open-Meteo Climate Archive | `lat`, `lon`, `startYear`, `endYear` | No user ID or email |
