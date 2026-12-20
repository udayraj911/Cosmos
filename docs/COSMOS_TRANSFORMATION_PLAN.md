# COSMOS — SC5 Transformation Plan (Climate & Space Data Explorer)

**Audit Date:** 2026-12-19  
**Goal:** Transform the existing COSMOS astronomy platform into a multidisciplinary, AI-powered scientific exploration platform fulfilling **SC5 — Climate and Space Data Explorer**, while preserving 100% of working 3D views, animations, Cloud SQL persistence, and Firebase Auth.

---

## 1. Guiding Principles

1. **Additive & backward-compatible:** Never delete or break `CosmicExplorer`, `CosmicBuilder`, `CosmicGame`, `MissionHub`, `LiveTranslatorModal`, `SmartSearchModal`, or existing `/api/user/*` endpoints.
2. **Real scientific data with provenance:** Every chart/observation comes from an allowlisted public API (with source name, URL, units, and retrieval timestamp). When an upstream API fails or times out, show a clear error/retry state — never fabricated data.
3. **Server-side AI & secrets:** All Gemini calls go through Express using `@google/genai` (`ai.interactions.create`, `store: false`, server-owned system prompts) with rate limiting, timeouts, and strict validation.
4. **Student-first clarity:** Explain scientific findings in plain, accurate language alongside interactive visualisations and uncertainty notes.
5. **Phase-gated execution:** Complete, build, test, and report one phase at a time before moving forward.

---

## 2. Target 8 Core Modules Mapping

| # | Core Module | Foundation | Role in SC5 |
| --- | --- | --- | --- |
| 1 | **Universe Explorer** | Existing `CosmicExplorer.tsx` | Preserved 3D astronomy journey + improved scientific source badges |
| 2 | **Cosmic Builder** | Existing `CosmicBuilder.tsx` | Preserved 3D solar-system sandbox + Cloud SQL saved builds |
| 3 | **Earth Lab** | **NEW** | Live climate & Earth science explorer (Open-Meteo climate/weather archive, NOAA Mauna Loa CO₂, NASA EONET natural events, USGS earthquakes) |
| 4 | **Space Lab** | **NEW** | Live space science explorer (NASA NEO asteroids, APOD, NOAA SWPC space weather Kp index / solar wind) |
| 5 | **Data Studio** | **NEW** | Interactive dataset viewer, chart comparisons, CSV/JSON upload, descriptive stats, export & provenance panel |
| 6 | **Science Library** | **NEW** (extends `data.ts`) | Multidisciplinary encyclopedia covering Climate, Earth, Environmental, Space, Astronomy, Physics, Chemistry, Biology, and Mathematics |
| 7 | **AI Science Interpreter** | **NEW** (`ai.interactions.create`) | Explains real loaded dataset values & charts in simple, scientifically accurate student language with cited sources |
| 8 | **AI Research Assistant** | Evolves `FloatingJarvis.tsx` + new view | Multidisciplinary Q&A grounded on selected dataset context, with follow-up questions and source transparency |

---

## 3. Recommended Phase-by-Phase Sequence

### Phase 0 — Repository Audit & Documentation *(Current Phase — Complete)*
- Full inventory of architecture, features, backend, security, dependencies, and baselines.
- Deliverables: `docs/COSMOS_EXISTING_ARCHITECTURE.md`, `docs/COSMOS_FEATURE_INVENTORY.md`, `docs/COSMOS_SECURITY_AUDIT.md`, `docs/COSMOS_TRANSFORMATION_PLAN.md`.

### Phase 1 — Security Remediation & Hardening
- **Files to modify:** `server.ts`, `src/components/FloatingJarvis.tsx`, `src/components/WelcomeScreen.tsx`, `src/components/HolographicBiometricLock.tsx`, `src/App.tsx`, `src/components/SectionOverlay.tsx`, `src/components/AssetRepository.ts`, `package.json` (via `install_applet_package` for safe security updates).
- **Tasks:**
  1. Remove client-supplied `systemInstruction` from `/api/chat`; replace with server-owned `mode` enum allowlist + bounded structured context.
  2. Scope `express.json` body limit (`1mb` default; larger limit only on `/api/search/*`), tighten `/api/search/compare` validation (field types & MIME allowlist).
  3. Add Origin check, concurrent-session cap, and max duration timeout to `WS /ws/translate`.
  4. Remove plaintext password storage from `localStorage` in `WelcomeScreen.tsx` / `HolographicBiometricLock.tsx` (clarify guest mode vs Google Sign-In).
  5. Fix React Rules of Hooks ordering in `src/components/SectionOverlay.tsx` and update non-functional Settings model dropdown labels.
  6. Replace broken HTTP `404` `asteroid` thumbnail URL in `src/components/AssetRepository.ts`.
  7. Update flagged direct dependencies (`vite`, `ws`) and re-run `npm audit`, build, and lint.

### Phase 2 — Real Public Scientific Data Backend
- **Files to create:** `src/server/scienceData.ts`, `src/types/science.ts`.
- **Files to modify:** `server.ts`.
- **Tasks:**
  1. Build allowlisted, cached (short TTL), timeout-protected routes using `fetchAllowlistedJson`:
     - `GET /api/data/earth/climate` (Open-Meteo historical temperature/precipitation archive by lat/lon & year range)
     - `GET /api/data/earth/co2` (NOAA GML Mauna Loa atmospheric CO₂ series)
     - `GET /api/data/earth/events` (NASA EONET active natural events)
     - `GET /api/data/earth/quakes` (USGS recent significant earthquakes GeoJSON)
     - `GET /api/data/space/neo` (NASA Near-Earth Objects feed, uses `NASA_API_KEY` or `DEMO_KEY`)
     - `GET /api/data/space/apod` (NASA Astronomy Picture of the Day)
     - `GET /api/data/space/weather` (NOAA SWPC planetary K-index / solar wind)
  2. Every response includes standardized provenance (`sourceName`, `sourceUrl`, `fetchedAt`, `units`, `caveats`).
  3. Explicit `502`/`504` error payloads when an external service is unreachable — zero fake fallback data.

### Phase 3 — Navigation Upgrade, Earth Lab & Space Lab UI
- **Files to create:** `src/components/EarthLab.tsx`, `src/components/SpaceLab.tsx`, `src/components/DataChart.tsx` (lightweight reusable SVG/canvas chart or evaluate chart library), `src/components/ProvenanceBadge.tsx`.
- **Files to modify:** `src/App.tsx`, `src/components/MissionHub.tsx`, `src/components/RegistryBio.tsx`.
- **Tasks:**
  1. Add hash/URL state synchronization so deep links & refresh work cleanly while keeping default entry intact.
  2. Expand `MissionHub` with clean cards for Earth Lab, Space Lab, Data Studio, Science Library, AI Science Interpreter, and AI Research Assistant alongside existing Universe Explorer, Cosmic Builder, and Cosmic Game.
  3. Implement Earth Lab & Space Lab with loading skeletons, empty states, error/retry states, interactive charts, and clear provenance badges.

### Phase 4 — Data Studio & Multidisciplinary Science Library
- **Files to create:** `src/components/DataStudio.tsx`, `src/components/ScienceLibrary.tsx`, `src/data/scienceLibraryData.ts`, `src/utils/datasetStats.ts`.
- **Files to modify:** `src/lib/cosmicEmbeddings.ts`, `src/App.tsx`, `src/components/MissionHub.tsx`.
- **Tasks:**
  1. Build Data Studio: load any live Earth/Space dataset **or** upload local CSV/JSON (validated client-side with size cap), compute real descriptive stats (min, max, mean, median, linear trend), compare series, export JSON/CSV summary.
  2. Build Science Library spanning Climate, Earth, Environmental, Space, Astronomy, Physics, Chemistry, Biology, and Mathematics with source references.
  3. Extend Smart Search (`gemini-embedding-2`) to index Science Library entries alongside the astronomy catalog.

### Phase 5 — AI Science Interpreter & AI Research Assistant
- **Files to create:** `src/components/AiInterpreter.tsx`, `src/components/ResearchAssistant.tsx`.
- **Files to modify:** `server.ts`, `src/components/FloatingJarvis.tsx`, `src/components/EarthLab.tsx`, `src/components/SpaceLab.tsx`, `src/components/DataStudio.tsx`.
- **Tasks:**
  1. Add server-side `POST /api/ai/interpret` (uses `ai.interactions.create`, `gemini-helium`, `store: false`, server-owned prompt, structured JSON output: `summary`, `keyFindings`, `studentAnalogy`, `whyItMatters`, `limitations`, `suggestedQuestions`).
  2. Add server-side `POST /api/ai/research` with validated dataset context, source citation rules, and reading-level toggle (`Middle School`, `High School`, `Undergraduate`).
  3. Add one-click **"Explain with AI"** button in Earth Lab, Space Lab, and Data Studio.

### Phase 6 — Persistence, Quiz Sync, Automated Tests & Supabase Readiness
- **Files to modify:** `src/db/schema.ts`, `src/db/users.ts`, `server.ts`, `src/components/KnowledgeQuest.tsx`, `src/components/CosmicGame.tsx` (replace remaining SVG template string with declarative React JSX).
- **Files to create:** `tests/` (unit tests for validators, stats helpers, CSV parser, API error handling), `docs/MANUAL_SETUP.md`.
- **Tasks:**
  1. Add `dataset_bookmarks` and `ai_analyses` tables to active Cloud SQL schema (matching `supabase/migrations/001_cosmos_rls.sql`), apply via Drizzle/Cloud SQL, and wire Save/Load UI.
  2. Sync `KnowledgeQuest` XP & scores to `/api/user/progress` when signed in, and add Climate/Earth/STEM question tracks.
  3. Add automated unit/smoke tests and run full regression checks across all 8 modules.
  4. Document optional Supabase migration steps clearly for external deployment.

---

## 4. Files Requiring Modification vs Creation Summary

- **High-priority existing files to modify (Phase 1):** `server.ts`, `src/components/FloatingJarvis.tsx`, `src/components/WelcomeScreen.tsx`, `src/components/HolographicBiometricLock.tsx`, `src/components/SectionOverlay.tsx`, `src/components/AssetRepository.ts`, `src/App.tsx`.
- **Existing files to extend in later phases:** `src/components/MissionHub.tsx`, `src/components/RegistryBio.tsx`, `src/lib/cosmicEmbeddings.ts`, `src/db/schema.ts`, `src/db/users.ts`, `src/components/KnowledgeQuest.tsx`, `src/components/CosmicGame.tsx`.
- **Existing files to preserve untouched:** `src/components/CosmicExplorer.tsx` (3D core), `src/components/CosmicBuilder.tsx` (3D core), `src/components/LiveTranslatorModal.tsx`, `src/components/SmartSearchModal.tsx`, `src/components/LegalModal.tsx`, `src/index.css` (global scenery).
