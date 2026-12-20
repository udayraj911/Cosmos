# COSMOS — Feature Inventory Audit

**Audit Date:** 2026-12-19  
**Classification Legend:**
- **PRESERVE** — Fully working and should remain intact.
- **IMPROVE** — Working, but needs enhancement for SC5, reliability, security, or UX.
- **REFACTOR** — Needs structural/architectural cleanup (without losing functionality).
- **BUILD** — Does not exist yet and must be developed for SC5.
- **REMOVE** — Dead/unused or technically obsolete (only remove after explicit user approval).

---

## 1. Existing Modules & Features

| Feature | Existing Files | Current Functionality | Status | Action |
| --- | --- | --- | --- | --- |
| Global Cosmic Scenery (Starfield, Supernova, Nebula, Dust) | `src/App.tsx`, `src/index.css` | Fixed 3-layer parallax starfield, `.supernova-shockwave`, 3 nebula blurs, 40 floating dust particles, vignette, scanlines | Working (restored across all views) | **PRESERVE** |
| Entry Gateway & Auth Portal | `src/components/WelcomeScreen.tsx` (2,242 lines) | 3D hyperspace canvas, 4 animated background modes, Google Sign-In popup, guest entry, localStorage credential forms & simulated biometric/touch scan | Working (contains insecure localStorage plaintext password fallback) | **IMPROVE** |
| Cadet Bio Registration | `src/components/RegistryBio.tsx` (240 lines) | Displays capabilities overview & cadet bio form; persists bio to Cloud SQL when signed in | Working | **IMPROVE** (broaden wording beyond astronomy to multidisciplinary science) |
| Mission Hub Launcher | `src/components/MissionHub.tsx` (737 lines) | 3-card mission selector (`explorer`, `game`, `builder`), rotating Three.js galaxy background, keyboard arrows, optional voice auth modal | Working | **IMPROVE** (expand cleanly into SC5 hub supporting all 8 core modules) |
| Universe Explorer (3D) | `src/components/CosmicExplorer.tsx` (2,487 lines), `src/data.ts`, `src/utils/textures.ts` | 6-level Three.js r128 explorer (Cosmos Sphere, Multiverse, Galaxies, Solar Systems, Planet View, Phenomena), drag-rotation, planet-grab orbits, relativity clocks, cinematic tour, codex | Working (zero-dimension canvas fallback fixed; uses static `data.ts` & CDN `window.THREE`) | **PRESERVE** (later **IMPROVE** provenance tags & scientific sourcing) |
| Cosmic Builder (3D Sandbox) | `src/components/CosmicBuilder.tsx` (1,804 lines), `ThreeBody.tsx`, `OrbitRing.tsx`, `OrbitSystem.tsx`, `BinaryOrbitSystem.tsx`, `DetailsSidebar.tsx`, `ObjectInspector.tsx`, `HamburgerMenu.tsx`, `SectionOverlay.tsx` | R3F 3D scene + SVG overlay, multi-page creation, undo/redo, physics collision mode, Cloud SQL Save/Load/Delete builds modal | Working (transparent root wrapper restored; `SectionOverlay.tsx` has conditional hook call risk) | **PRESERVE** / **IMPROVE** (`SectionOverlay.tsx` hook safety) |
| Asset Repository (External Thumbnails) | `src/components/AssetRepository.ts` (8 lines) | 6 Unsplash thumbnail URLs used in `HamburgerMenu.tsx` and `SectionOverlay.tsx` | Partially broken (`asteroid` URL returns HTTP `404`) | **IMPROVE** (replace broken `404` URL or provide local fallback) |
| Cosmic Universe Game / Creator | `src/components/CosmicGame.tsx` (2,723 lines), `src/lib/cosmicKnowledge.ts` | 4 tabs: JARVIS simulated builder chat (with SVG diagrams), planetary slot builder, spacetime bridge manager, Knowledge Quest launcher | Working (XSS entity escaping added to `svgDiagram`) | **PRESERVE** / **REFACTOR** (long-term split of 2,723-line file) |
| Knowledge Quest (Quiz) | `src/components/KnowledgeQuest.tsx` (453 lines), `src/quizData.ts` (998 lines) | 50+ space quiz questions, XP & rank progression persisted in `localStorage` | Working (disconnected from Cloud SQL `/api/user/progress`) | **IMPROVE** (sync XP/scores to DB + add climate/Earth/STEM quizzes) |
| Floating J.A.R.V.I.S. AI Companion | `src/components/FloatingJarvis.tsx` (623 lines), `server.ts` (`/api/chat`) | Draggable floating chat calling `/api/chat` (`gemini-helium`, stateless) + natural-language builder command triggers | Working (server accepts client `systemInstruction` — needs hardening) | **IMPROVE** (move system prompt control server-side, expand to multidisciplinary tutor) |
| Smart Search & Match | `src/components/SmartSearchModal.tsx` (688 lines), `src/lib/cosmicEmbeddings.ts`, `server.ts` (`/api/search/*`) | Multimodal semantic search & pairwise cosine similarity using `gemini-embedding-2` | Working (indexes only static astronomy catalog) | **IMPROVE** (extend index to climate/Earth/science datasets & library entries) |
| Live Speech Translation | `src/components/LiveTranslatorModal.tsx` (654 lines), `server.ts` (`/ws/translate`) | WebSocket bridge to `gemini-4-live-translate` (`v1beta`), 16kHz PCM mic in / 24kHz PCM out, 20 languages, live transcripts | Working (WS upgrade lacks auth & rate limiting) | **PRESERVE** / **IMPROVE** (add WS connection cap & origin check) |
| Hand Gesture & Voice Control | `src/components/WebcamGestureTracker.tsx` (1,244 lines), `GestureTutorialWidget.tsx`, `src/services/handScrollService.ts` | MediaPipe Hands webcam tracking + virtual gesture simulator + Web Speech API voice commands | Working (optional permissions) | **PRESERVE** |
| Holographic Biometric Lock | `src/components/HolographicBiometricLock.tsx` (401 lines) | Simulated biometric lock screen backed by `localStorage` (currently bypassed by default `isBiometricVerified = true`) | Dormant / cosmetic | **IMPROVE** (label clearly as simulated or remove reliance for real auth) |
| Unified Settings Deck | `src/App.tsx` | Profile display, Google Sign-In button, gesture guide, AI/JARVIS sliders, sign-out, Privacy & Terms links | Working (note: AI model & temperature sliders are UI-only and not wired to `/api/chat`) | **IMPROVE** (wire or remove misleading non-functional model selector showing deprecated `Gemini 2.0 Flash` / `1.5 Pro` labels) |
| Legal Pages (Privacy & Terms) | `src/components/LegalModal.tsx` (204 lines) | Privacy Policy and Terms of Service tabs inside modal | Working (just added) | **PRESERVE** |
| Cloud SQL + Firebase Auth Backend | `src/db/*`, `src/lib/firebase*.ts`, `src/middleware/auth.ts`, `src/contexts/FirebaseContext.tsx`, `server.ts` | Real Google Sign-In, Bearer ID token verification, PostgreSQL tables (`users`, `cosmos_systems`, `user_progress`) | Working | **PRESERVE** |
| Server Security Layer | `src/server/security.ts` (257 lines) | Security headers, sliding-window rate limiter, input validators, XML escaping, allowlisted HTTPS fetcher with timeout, safe error helper | Working | **PRESERVE** / **IMPROVE** (add strict origin check on WS + server-owned AI system prompts) |
| Unused / Legacy Components | `BlackHole.tsx`, `CelestialBodyComponent.tsx`, `useCollisionSystem.ts`, `useOrbitalAnimation.ts`, `useLongPress.ts` | Not imported anywhere in active app | Dead code | **REMOVE** (only after explicit approval) |

---

## 2. Missing SC5 Target Capabilities (To Build)

| Feature | Existing Files | Current Functionality | Status | Action |
| --- | --- | --- | --- | --- |
| **Earth Lab** (Climate & Earth Science) | None | Not implemented (`fetchAllowlistedJson` helper exists) | Missing | **BUILD** — Live Open-Meteo climate/weather archive, NOAA Mauna Loa CO₂ trend, NASA EONET natural events, USGS earthquakes with charts, provenance, timeout/empty/error states |
| **Space Lab** (Live Space Data) | None | Not implemented (static `data.ts` only) | Missing | **BUILD** — Live NASA NEO (Near-Earth Objects), APOD, NOAA SWPC space weather (Kp index / solar wind), exoplanet reference with source timestamps |
| **Data Studio** (Interactive Dataset Explorer) | None | Not implemented | Missing | **BUILD** — Student-friendly chart viewer, dataset comparison, CSV/JSON upload with schema validation, summary statistics, provenance panel, export |
| **Science Library** (Multidisciplinary) | Partial (`src/data.ts` astronomy only) | Only astronomy catalog exists | Incomplete | **BUILD** — Structured library spanning Climate, Earth, Environmental, Space, Astronomy, Physics, Chemistry, Biology, and Mathematics with source citations |
| **AI Science Interpreter** | None | `/api/chat` exists for general chat only | Missing | **BUILD** — Server-side Gemini (`ai.interactions.create`) endpoint that explains **real loaded dataset values** in plain student-friendly language with uncertainty & source citations |
| **AI Research Assistant** | Partial (`FloatingJarvis.tsx`) | Space-station chat only; not grounded on loaded datasets | Incomplete | **BUILD** — Dedicated multidisciplinary research assistant with dataset context injection, citation requirements, and follow-up question suggestions |
| **Dataset Bookmarks & Saved Analyses (DB)** | Reference SQL only (`supabase/migrations/001_cosmos_rls.sql`) | Active Cloud SQL schema does not yet have `dataset_bookmarks` or `ai_analyses` tables | Missing in live DB | **BUILD** (Phase 5/6) |
| **URL Routing / Deep Linking** | None (`view` React state in `App.tsx`) | Refresh always returns to `welcome` | Missing | **BUILD** (lightweight hash/history sync without breaking existing views) |
| **Automated Test Suite** | None | No `test` script or test runner in `package.json` | Missing | **BUILD** (unit tests for validators, scientific parsers, stats helpers, API error handling) |
| **Supabase Client/Auth Integration** | `supabase/migrations/001_cosmos_rls.sql` (SQL blueprint only) | No `@supabase/supabase-js` installed or configured; live backend uses Cloud SQL + Firebase Auth | Not configured | **BUILD** (optional — only if user chooses to migrate off Cloud SQL + Firebase Auth) |
