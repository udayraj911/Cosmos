# COSMOS — Existing Architecture Audit

**Audit Date:** 2026-12-19  
**Repository Reference:** `https://github.com/udayraj911/Cosmos` (AI Studio Build workspace snapshot)  
**Target Transformation:** SC5 — Climate and Space Data Explorer

---

## 1. Repository & Version Control Baseline

- **Git status:** This workspace does **not** contain a `.git` directory (`fatal: not a git repository`). No local commit history, branches, or tags are available inside the container. Safe rollback relies on AI Studio snapshots or initializing/syncing a branch externally before major multi-phase refactors.
- **Total source volume (measured):** `22,072` lines across `server.ts` and `src/**/*.{ts,tsx,css}` (50 files).
- **Top-level layout:**
  - `package.json`, `package-lock.json`, `bun.lock`, `tsconfig.json`, `vite.config.ts`
  - `index.html`, `metadata.json`, `.env.example`, `.gitignore`, `firebase-applet-config.json`
  - `server.ts` (Express + Vite dev middleware + static prod host + WebSocket bridge)
  - `supabase/migrations/001_cosmos_rls.sql` (optional RLS reference blueprint; not connected)
  - `src/` (`App.tsx`, `main.tsx`, `index.css`, `types.ts`, `data.ts`, `quizData.ts`, `components/`, `contexts/`, `db/`, `hooks/`, `lib/`, `middleware/`, `server/`, `services/`, `utils/`)
  - `assets/.aistudio/` (no local image assets bundled; external Unsplash URLs live in `src/components/AssetRepository.ts`)

---

## 2. Technology Stack

| Layer | Technology / Library | Notes |
| --- | --- | --- |
| Frontend framework | React `^19.0.1` + TypeScript `~5.8.2` | SPA entry via `src/main.tsx` wrapped in `<FirebaseProvider>` |
| Build tool | Vite `^6.2.3` + `@vitejs/plugin-react` `^5.0.4` | Dev server mounted as middleware inside `server.ts` (`hmr` disabled via `DISABLE_HMR`) |
| Styling | Tailwind CSS `^4.1.14` (`@tailwindcss/vite`) | Global animations/glassmorphism/scanlines in `src/index.css` |
| Motion & Icons | `motion` `^12.23.24`, `lucide-react` `^0.546.0` | AnimatePresence transitions & UI iconography |
| 3D rendering (dual stack) | Three.js CDN `r128` (`window.THREE`) **and** npm `three` `^0.184.0` + `@react-three/fiber` `^9.6.1` + `@react-three/drei` `^10.7.7` | `WelcomeScreen`, `MissionHub`, `CosmicExplorer`, and `CosmicGame` use CDN `window.THREE`; `CosmicBuilder` uses R3F/drei with npm `three` |
| Gesture tracking | MediaPipe Camera Utils & Hands (CDN scripts in `index.html`) | Used by `WebcamGestureTracker.tsx` with virtual simulator fallback |
| Backend server | Express `^4.21.2` + `http` + `ws` `^8.23.4` (`tsx` in dev, `esbuild` CJS bundle `dist/server.cjs` in prod) | Serves port `3000` on `0.0.0.0` |
| AI SDK | `@google/genai` `^2.4.0` | Server-side only (`ai.interactions.create`, `ai.models.embedContent`, `liveAi.live.connect`) |
| Database (active) | Cloud SQL for PostgreSQL + `pg` `^8.23.1` + `drizzle-orm` `^0.45.4` + `drizzle-kit` `^0.31.11` | Configured via `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME` |
| Authentication (active) | Firebase Auth (`firebase` `^13.5.1`) + Admin verification (`firebase-admin` `^14.7.0`) | Google Sign-In popup; Bearer ID tokens verified in `src/middleware/auth.ts` |
| Database (reference only) | Supabase SQL migration (`supabase/migrations/001_cosmos_rls.sql`) | Blueprint only; `@supabase/supabase-js` is **not** installed |

---

## 3. Navigation & Routing Architecture

There is **no URL router** (`react-router` is not installed). View switching is state-driven inside `src/App.tsx`:

```ts
const [view, setView] = useState<'welcome' | 'bio' | 'hub' | 'explorer' | 'game' | 'builder'>('welcome');
```

- **Layer 1 (`welcome` / `bio`):** `WelcomeScreen` (auth portal + 3D hyperspace canvas) → `RegistryBio` (profile setup form).
- **Layer 2 (`hub`):** `MissionHub` (3-card launcher for `explorer`, `game`, and `builder`, plus inline voice auth modal).
- **Layer 3 (`explorer` / `game` / `builder`):**
  - `CosmicExplorer` — 6-level internal enum (`COSMOS_SPHERE`, `MULTIVERSE`, `GALAXIES`, `SOLAR_SYSTEMS`, `PLANET_VIEW`, `PHENOMENA`) driven by `ExplorationLevel`.
  - `CosmicGame` — 4 internal tabs (`jarvis`, `builder`, `spacetime`, `quiz` / `KnowledgeQuest`).
  - `CosmicBuilder` — R3F 3D canvas + SVG overlay + multi-page workspace + Cloud SQL `Saved Builds` modal.
- **Persistent global chrome (in `App.tsx`):**
  - Fixed starfield (`STARS_LAYER_1/2/3`), `.supernova-shockwave`, 3 nebula glow layers, 40 `DUST_PARTICLES`, vignette overlay, custom cursor.
  - `GestureTutorialWidget`, draggable air-gesture/voice module (`currentLayer >= 2`), `FloatingJarvis` (hidden on `game`), bottom-left Settings deck (`isSettingsOpen` with `LegalModal` links), bottom-right quick dock (`Smart Search` & `Live Translate`).

---

## 4. Backend & API Surface (`server.ts`, 470 lines)

| Method & Path | Auth | Rate Limiter | Purpose | External Dependency |
| --- | --- | --- | --- | --- |
| `GET /api/health` | Public | `generalApiLimiter` (120/min) | Liveness check (no secrets/DB probe) | None |
| `POST /api/chat` | Public | `aiApiLimiter` (25/min) | J.A.R.V.I.S. AI chat via `ai.interactions.create` (`gemini-helium`, `store: false`, 25s timeout) | Gemini API |
| `POST /api/search/match` | Public | `searchApiLimiter` (30/min) | Multimodal cosine-similarity catalog search (`gemini-embedding-2`, 30s timeout) | Gemini API |
| `POST /api/search/compare` | Public | `searchApiLimiter` (30/min) | Pairwise multimodal cosine similarity (`gemini-embedding-2`, 25s timeout) | Gemini API |
| `POST /api/user/sync` | `requireAuth` (Firebase ID token) | `generalApiLimiter` | Upserts authenticated user in Cloud SQL `users` | Cloud SQL + Firebase Admin |
| `POST /api/user/bio` | `requireAuth` | `generalApiLimiter` | Updates `division`, `sector`, `quote`, `displayName` | Cloud SQL + Firebase Admin |
| `GET /api/user/cosmoses` | `requireAuth` | `generalApiLimiter` | Lists caller's saved `cosmos_systems` | Cloud SQL + Firebase Admin |
| `POST /api/user/cosmoses` | `requireAuth` | `generalApiLimiter` | Upserts build scoped to `req.user.uid` (`setWhere`) | Cloud SQL + Firebase Admin |
| `DELETE /api/user/cosmoses/:systemId` | `requireAuth` | `generalApiLimiter` | Deletes build scoped by `userId` and `systemId` | Cloud SQL + Firebase Admin |
| `GET /api/user/progress` | `requireAuth` | `generalApiLimiter` | Reads caller's `user_progress` | Cloud SQL + Firebase Admin |
| `POST /api/user/progress` | `requireAuth` | `generalApiLimiter` | Upserts caller's `highScore` & `completedMissions` | Cloud SQL + Firebase Admin |
| `WS /ws/translate` | Public (unauthenticated) | None on WS upgrade | Real-time speech translation bridge (`gemini-4-live-translate`, `v1beta`) | Gemini Live API |

---

## 5. Database Schema (Active Cloud SQL PostgreSQL)

Defined in `src/db/schema.ts`:
- `users` (`id`, `uid` unique, `email`, `display_name`, `photo_url`, `division`, `sector`, `quote`, `created_at`, `updated_at`)
- `cosmos_systems` (`id`, `system_id` unique, `user_id` FK → `users.uid`, `title`, `pages_data` text JSON, `created_at`, `updated_at`)
- `user_progress` (`id`, `user_id` unique FK → `users.uid`, `high_score`, `completed_missions` text JSON, `updated_at`)

Connection pool (`src/db/index.ts`) reads `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME` with `max: 10`, `connectionTimeoutMillis: 15000`, and no startup connection probe. Drizzle Kit config (`src/db/drizzle.config.ts`) reads `SQL_ADMIN_USER` / `SQL_ADMIN_PASSWORD` with `ssl: false`.

---

## 6. Deployment Configuration & Baseline Commands

- **Scripts (`package.json`):**
  - `npm run dev`: `tsx server.ts`
  - `npm run build`: `vite build && esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs`
  - `npm start`: `node dist/server.cjs`
  - `npm run preview`: `vite preview`
  - `npm run lint`: `tsc --noEmit`
  - **No `test` script exists.** No unit/integration/E2E test framework (Vitest/Jest/Playwright) is installed.
- **Last verified baseline status:**
  - `compile_applet` (`npm run build`): **Pass**
  - `lint_applet` (`tsc --noEmit`): **Pass**
  - Runtime HTTP checks on `http://localhost:3000`: `/` (`200`), `/api/health` (`200`), empty validation checks (`400`), unauthenticated `/api/user/cosmoses` (`401`).
  - External asset check: `asteroid` image URL in `src/components/AssetRepository.ts` returns HTTP `404` externally; the other 5 Unsplash URLs return `200`.

---

## 7. Key Architectural Constraints & Observations

1. **Dual Three.js versions** (`window.THREE` r128 from CDN vs bundled `three@0.184.0`) create maintenance overhead and potential offline/CDN fragility.
2. **Large monolithic components:** `CosmicGame.tsx` (2,723 lines), `CosmicExplorer.tsx` (2,487 lines), `WelcomeScreen.tsx` (2,242 lines), and `CosmicBuilder.tsx` (1,804 lines) bundle UI, state, physics, and rendering together.
3. **No URL routing:** Refreshing the browser always resets the user back to `welcome`. Deep-linking to Earth Lab, Space Lab, Data Studio, etc. will benefit from hash or History-API routing while preserving backward compatibility.
4. **No live public scientific dataset routes yet:** Current `src/data.ts` and `src/quizData.ts` hold curated static arrays only. No NOAA, NASA, Open-Meteo, or USGS API integrations exist yet (only the allowlisted `fetchAllowlistedJson` helper in `src/server/security.ts`).
5. **Unused legacy files:** `BlackHole.tsx`, `CelestialBodyComponent.tsx`, `useCollisionSystem.ts`, `useOrbitalAnimation.ts`, and `useLongPress.ts` are not imported by any active component.
6. **React Hooks rule violation:** `src/components/SectionOverlay.tsx` invokes `useOrbitControls(...)` inside conditionally rendered IIFEs (lines 115 and 237), which risks runtime hook-order errors if `selectedObject` toggles.
