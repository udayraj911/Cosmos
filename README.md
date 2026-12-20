# COSMOS 2.0

**Explore. Understand. Discover.**

COSMOS 2.0 is a full-stack scientific exploration, climate intelligence, space observation, and 3D universe learning platform built with React, Three.js, Express, Drizzle ORM, Cloud SQL (PostgreSQL), Firebase Authentication, and server-side Google Gemini (`@google/genai`).

Designed for students, educators, and live SC5 demonstrations, COSMOS preserves its original interactive 3D universe explorer and custom cosmos builder alongside a structured Scientific Data Engine connecting directly to 14 verified public NASA, NOAA, USGS, and Open-Meteo data providers.

---

## Key Modules

1. **Universe Explorer (3D)** (`/` -> Explore mode)
   - Interactive Three.js / React Three Fiber 3D solar system, planetary moons, Saturn rings, binary orbit systems, Three-Body simulation, black hole visualization, and galaxy view.
   - Supports keyboard/mouse orbit controls, optional webcam MediaPipe hand-gesture navigation (`WebcamGestureTracker`), section overlays, object inspector, and cosmic diagrams.
2. **Cosmic Builder & Cosmic Game**
   - Build and customize star systems, orbital radii, moons, and planetary configurations with local/authenticated cloud saves (`cosmos_systems`).
   - Interactive space mission quiz/game (`CosmicGame`) paired with mission progress tracking (`user_progress`) and floating **JARVIS** assistant (`FloatingJarvis`) plus real-time audio translation modal (`LiveTranslatorModal`).
3. **Earth Lab**
   - **Global Temperature Explorer**: NASA GISS GISTEMP v4 global temperature anomalies (1880–present vs. 1951–1980 baseline) kept strictly distinct from local meteorological series.
   - **Local Climate & Reanalysis**: NASA POWER daily surface meteorology/solar irradiance and Open-Meteo ERA5 historical annual trends for user-selected coordinates, plus Open-Meteo CMIP6 HighResMIP future climate model projections (1950–2050, clearly separated into historical simulation `<= 2024` and modeled projections `>= 2025`).
   - **CO₂ Explorer**: NOAA Global Monitoring Laboratory (GML) Mauna Loa Observatory annual mean (1959–present) and Globally Averaged Marine Surface annual mean (1979–present) in `ppm`.
   - **Satellite Imagery & Live Events**: NASA Earthdata GIBS WMTS/WMS EPSG:4326 layers (Blue Marble, MODIS/VIIRS True Color, IMERG Precipitation, NDVI, Land Surface Temp, Cloud Fraction), NASA EONET v3 natural events, and USGS M4.5+ earthquakes.
4. **Space Lab**
   - **Solar Activity & Space Weather**: NOAA SWPC planetary K-index & solar wind speed plus NASA DONKI solar flares (`FLR`), coronal mass ejections (`CME`), and geomagnetic storms (`GST`).
   - **Near-Earth Objects**: NASA JPL NeoWs 48-hour close-approach feed with diameter ranges, relative velocity, miss distance, and non-alarmist orbital hazard context.
   - **Exoplanet Explorer**: NASA Exoplanet Archive (`pscomppars` TAP service) across featured/recent, Earth-sized, and shortest-period worlds.
   - **Astronomy Picture of the Day (APOD)** & unified chronological **Space Timeline**.
5. **Data Studio**
   - Browse the 14-provider scientific registry, filter by date range/variables/aggregation, inspect computed descriptive statistics (mean, median, min, max, standard deviation, % change, linear slope, anomalies), and render safe SVG line, area, bar, histogram, scatter, and comparison charts.
   - **Unit-Safe Comparison Engine**: Blocks invalid raw overlay of mismatched units (e.g., `°C` vs `ppm`) unless 0–100% min-max normalization is enabled, and attaches correlation-is-not-causation safeguards alongside Pearson `r` calculation.
   - **Saved Workspaces**: Authenticated users can save and reload chart configurations and notes to Cloud SQL (`studio_workspaces`).
   - **Explain This Graph**: Calls `/api/ai/interpret` on server-verified dataset statistics and anomalies to explain charts without inventing missing values.
6. **Science Library & AI Science**
   - Structured curated scientific knowledge base covering climate physics, radiative forcing, carbon cycle, orbital mechanics, stellar evolution, and exoplanet detection, searchable via `/api/knowledge/search` and `/api/knowledge/sources`.
   - Dedicated **AI Science** research workspace supporting concise Q&A and deep structured synthesis (`POST /api/ai/science`) grounded against verified source citations.
7. **Legal, Privacy & Account Controls**
   - Public `/privacy-policy` and `/terms-and-conditions` pages accessible from the site footer (`SiteFooter`) and authentication/registration modal (`LegalModal`).
   - Consent audit tracking (`user_consents`), JSON user data export (`GET /api/user/export`), and full account deletion (`DELETE /api/user/account`).

---

## Scientific Data Engine & Source Registry

COSMOS enforces strict provider-adapter normalization (`src/server/dataEngine/`). Missing upstream values (such as NASA GISS `***` or NASA POWER `-999`) are preserved as `null` rather than coerced to zero, and every dataset carries provenance metadata (`dataType`, attribution, official documentation URL, and limitations).

| Provider ID | Title | Domain | Data Type | License |
| --- | --- | --- | --- | --- |
| `nasa-power-daily` | NASA POWER Daily Point Meteorology & Solar Energy | Climate | `reanalysis` | NASA Public Domain |
| `noaa-gml-co2` | Atmospheric CO₂ — Mauna Loa Observatory Annual Mean | Climate | `observation` | NOAA Public Domain (CC0 1.0) |
| `noaa-gml-co2-global` | Atmospheric CO₂ — Globally Averaged Marine Surface | Climate | `observation` | NOAA Public Domain (CC0 1.0) |
| `open-meteo-era5` | Open-Meteo Historical Weather Archive (ERA5) | Climate | `reanalysis` | CC BY 4.0 / Copernicus ERA5 |
| `nasa-giss-gistemp-v4` | NASA GISS Surface Temperature Analysis (GISTEMP v4) | Climate | `observation` | NASA Public Domain |
| `open-meteo-cmip6` | Open-Meteo Climate Change API (CMIP6 HighResMIP) | Climate | `model_projection` | CC BY 4.0 / CMIP6 Open Research |
| `nasa-earthdata-gibs` | NASA Earthdata GIBS Satellite Imagery (WMTS/WMS) | Earth | `imagery` | NASA EOSDIS Public Domain |
| `nasa-eonet-events` | NASA EONET v3 Natural Events Tracker | Earth | `event_report` | NASA Public Domain |
| `usgs-earthquakes` | USGS M4.5+ Earthquakes (Past 30 Days) | Earth | `event_report` | USGS Public Domain |
| `noaa-swpc-space-weather` | NOAA SWPC Planetary K-Index & Solar Wind Speed | Space | `observation` | NOAA Public Domain |
| `nasa-donki-space-weather` | NASA DONKI Space Weather Events (`FLR`, `CME`, `GST`) | Space | `event_report` | NASA Public Domain |
| `nasa-neo-feed` | NASA JPL Near-Earth Objects (`NeoWs` Feed) | Space | `catalog` | NASA Public Domain (`NASA_API_KEY` optional) |
| `nasa-apod` | NASA Astronomy Picture of the Day (`science.nasa.gov` feed) | Astronomy | `catalog` | Per-image credit / NASA |
| `nasa-exoplanet-archive` | NASA Exoplanet Archive (`pscomppars` TAP) | Astronomy | `composite` | NASA / Caltech IPAC Open Access |

> **Retired API Policy**: COSMOS explicitly avoids archived `api.nasa.gov/planetary/earth/*` (replaced by `nasa-earthdata-gibs`) and `api.nasa.gov/planetary/apod` (replaced by `science.nasa.gov/wp-json/wp/v2/apod-basic`). Interactive 3D orbital views in Universe Explorer / Cosmic Builder are educational simulations and are distinguished from observed datasets.

---

## Architecture & Tech Stack

- **Frontend**: React 19, TypeScript, Vite 6, Tailwind CSS v4 (`@tailwindcss/vite`), Three.js, `@react-three/fiber`, `@react-three/drei`, `motion`, `lucide-react`, `dompurify`.
- **Backend**: Express (`server.ts`) serving Vite middleware in development and `dist/server.cjs` + static assets in production, plus WebSocket proxy (`/ws/translate`) for live audio translation.
- **Database & Auth**:
  - **Authentication**: Firebase Authentication (`firebase` client SDK + `firebase-admin` server token verification via `Authorization: Bearer <idToken>`).
  - **Persistence**: Cloud SQL PostgreSQL via `pg` and Drizzle ORM (`drizzle-orm/node-postgres`), configured via `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, and `SQL_DB_NAME`.
  - **Tables** (`src/db/schema.ts`): `users`, `cosmos_systems`, `user_progress`, `user_consents`, `studio_workspaces`.
  - *Note on `/supabase/migrations/`*: Reference SQL RLS migration files exist in `supabase/migrations/` for compatibility documentation, **not** as an active runtime dependency. Active persistence uses Firebase Auth + Cloud SQL PostgreSQL with Drizzle user-UID scoping.
- **AI**: Server-side `@google/genai` (`GEMINI_API_KEY` kept strictly on the server; never exposed to client bundles).

---

## Security Controls

- **Authentication & User Isolation**: All `/api/user/*` endpoints require a verified Firebase ID token (`requireAuth`) and filter every DB read/write/delete by the verified `req.user.uid`.
- **Origin & Header Hardening**: Strict CORS origin checks on `/api/*` (`403 CORS_DENIED` on untrusted origins), `X-Powered-By` disabled, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, and strict `Permissions-Policy`.
- **Input Validation & SSRF Protection**: Zod validation rejects oversized or malformed payloads and blocks forbidden client keys (`systemInstruction`, `tools`, `safetySettings`, etc.) with `400 FORBIDDEN_INPUT_FIELD`. External fetches go through curated provider adapters and host allowlists (`src/server/security.ts`).
- **Rate Limiting & Quotas**: Per-IP and per-user rate limits across AI endpoints (`AI_CHAT_RPM`, `AI_SCIENCE_RPM`, `AI_RESEARCH_RPM`, `AI_INTERPRET_RPM`), daily request/token caps, and concurrency limits. Defaults to an in-memory store on single instances; supports distributed Upstash Redis when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are configured.
- **Safe Rendering**: Inline SVG/chart elements and HTML sanitization use `safeSvg` utilities and `DOMPurify`.

---

## Environment Variables

Copy `.env.example` and configure your runtime environment:

### Required in Production / Full-Stack Runtime
| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Server-side Google Gemini API key (`@google/genai`) |
| `SQL_HOST` | Cloud SQL PostgreSQL host |
| `SQL_USER` | Cloud SQL PostgreSQL username |
| `SQL_PASSWORD` | Cloud SQL PostgreSQL password |
| `SQL_DB_NAME` | Cloud SQL PostgreSQL database name |
| `APP_URL` | Hosted application URL (used for CORS allowlist & self-links) |

### Optional Configuration
| Variable | Default / Fallback | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Express server port |
| `NASA_API_KEY` | `DEMO_KEY` (30 req/hr, 50 req/day) | Higher quotas for NASA NeoWs & DONKI fallback |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | In-memory limiter | Distributed rate limits & AI daily quotas across replicas |
| `APP_CHECK_ENFORCE` | `false` (monitoring mode) | Enforce Firebase App Check tokens on sensitive routes |
| `VITE_FIREBASE_APPCHECK_RECAPTCHA_SITE_KEY` | Unset | Client reCAPTCHA v3 key for Firebase App Check |
| `ALLOWED_CORS_ORIGINS` | `APP_URL` | Comma-separated exact origins allowed on `/api/*` |
| `ALLOWED_PREVIEW_HOSTS` | Unset | Exact Vite preview host allowlist |
| `TRUST_PROXY_HOPS` | `1` | Bounded proxy hops for IP rate limiting |
| `AI_*` policy variables | See `.env.example` | RPM, concurrency, token, and daily budget limits |

---

## Installation & Scripts

```bash
# Install dependencies
npm install

# Run development server (Express + Vite middleware on port 3000)
npm run dev

# Type-check TypeScript across client and server
npm run lint

# Build production frontend (dist/) and bundled server (dist/server.cjs)
npm run build

# Start production server
npm start
```

### Unit Test Suites
Unit tests run directly with `tsx`:
```bash
npx tsx src/middleware/auth.test.ts
npx tsx src/server/security.test.ts
npx tsx src/server/intelligenceSecurity.test.ts
npx tsx src/server/dataEngine/engine.test.ts
npx tsx src/server/knowledgeBase/knowledge.test.ts
npx tsx src/utils/dataStudioAnalytics.test.ts
npx tsx src/utils/safeSvg.test.ts
npx tsx src/components/ConfirmModal.test.ts
```

---

## API Endpoints Overview

- **Health & Knowledge**: `GET /api/health`, `GET /api/knowledge/sources`, `GET /api/knowledge/search`, `POST /api/search/match`, `POST /api/search/compare`
- **AI Endpoints**: `GET /api/ai/status`, `POST /api/chat`, `POST /api/ai/science`, `POST /api/ai/interpret`, `WS /ws/translate`
- **Scientific Data Engine**: `GET /api/engine/providers`, `GET /api/engine/datasets/:providerId`, `GET /api/engine/imagery/gibs`
- **Earth & Climate**: `GET /api/data/earth/global-anomaly`, `GET /api/data/earth/power`, `GET /api/data/earth/climate`, `GET /api/data/earth/projections`, `GET /api/data/earth/co2`, `GET /api/data/earth/co2/global`, `GET /api/data/earth/events`, `GET /api/data/earth/quakes`
- **Space & Astronomy**: `GET /api/data/space/weather`, `GET /api/data/space/donki`, `GET /api/data/space/neo`, `GET /api/data/space/apod`, `GET /api/data/space/exoplanets`, `GET /api/data/space/timeline`
- **Authenticated User Data** (`Authorization: Bearer <Firebase ID Token>`):
  - `POST /api/user/sync`, `POST /api/user/bio`
  - `GET / POST / DELETE /api/user/cosmoses`
  - `GET / POST / DELETE /api/user/workspaces`
  - `GET / POST /api/user/progress`
  - `GET / POST /api/user/consent`
  - `GET /api/user/export`, `DELETE /api/user/account`

---

## SC5 Hackathon Demo Flow

- **Step A — 3D Universe**: Open `/` -> Enter **Explore Universe**, rotate 3D planets/moons/black hole, switch to **Cosmic Builder** and adjust planetary orbits.
- **Step B — Earth Lab**: Navigate to **Earth Lab** -> Compare **NASA GISS GISTEMP v4** global anomaly (`1880–present`) against **NOAA GML CO₂** (`ppm`), inspect **NASA GIBS** satellite layers, **NASA EONET** events, and **USGS** earthquakes.
- **Step C — Space Lab**: Open **Space Lab** -> View **NOAA SWPC** Kp index & solar wind, **NASA DONKI** solar flares/CMEs, **NASA NeoWs** close-approach asteroids, **NASA Exoplanet Archive** worlds, and **NASA APOD**.
- **Step D — Data Studio**: Open **Data Studio** -> Load `nasa-giss-gistemp-v4`, inspect descriptive stats & anomaly points, compare with `noaa-gml-co2-global` using 0–100% normalization (observing Pearson `r` with correlation caveats), and run **Explain This Graph** (`/api/ai/interpret`).
- **Step E — AI Science & JARVIS**: Ask an Earth or astrophysics question in **AI Science** (`POST /api/ai/science`) and toggle **JARVIS** (`POST /api/chat`).
- **Step F — Science Library**: Browse and filter authoritative curriculum topics backed by `/api/knowledge/search`.
- **Step G — Privacy & Account Controls**: Visit `/privacy-policy` and `/terms-and-conditions` via the footer, sign in with Google (Firebase Auth), save a Data Studio workspace or custom cosmos, and inspect **Export Data** / **Delete Account**.

---

## Documentation Index

Additional architecture, security, data quality, and legal audits live in `/docs/`:
- `COSMOS_EXISTING_ARCHITECTURE.md`, `SCIENTIFIC_DATA_ARCHITECTURE.md`, `COSMOS_SCIENCE_KNOWLEDGE_ARCHITECTURE.md`
- `SCIENTIFIC_SOURCE_REGISTRY.md`, `DATA_SOURCE_CATALOG.md`, `DATA_QUALITY_RULES.md`, `SCIENTIFIC_ACCURACY_POLICY.md`
- `SECURITY_IMPLEMENTATION.md`, `COSMOS_SECURITY_AUDIT.md`, `FIREBASE_SECURITY_AUDIT.md`, `RATE_LIMIT_POLICY.md`, `AI_RATE_LIMIT_POLICY.md`
- `PRIVACY_DATA_INVENTORY.md`, `LEGAL_REVIEW_CHECKLIST.md`
