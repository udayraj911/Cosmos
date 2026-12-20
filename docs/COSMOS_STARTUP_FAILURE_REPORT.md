# COSMOS Startup Failure Diagnostic Report

Date: 2026-12-19

## 1. Exact Root Cause

Two concrete startup/proxy issues were identified and resolved:

1. **Vite 6 Host Header Rejection (HTTP 403 Forbidden) on Proxied Preview Hostnames:**
   - When the Express + Vite development server (`localhost:3000`) received requests with the proxied preview `Host` header (`ais-dev-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app`), Vite 6 rejected the request with plain-text **HTTP 403 Forbidden**:
     `Blocked request. This host ("ais-dev-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app") is not allowed.`
   - `vite.config.ts` did not define `server.allowedHosts` for `.run.app` preview domains.
2. **Render-Blocking External `<script>` Tags in `index.html`:**
   - `three.min.js`, `@mediapipe/camera_utils`, and `@mediapipe/hands` were loaded synchronously in `<head>` without `defer`. None of them are required before React mounts (`window.THREE` is unused; MediaPipe is only read asynchronously when webcam gestures are activated). Slow or blocked CDNs could stall initial HTML parsing and leave the viewport blank.

Separately, external preview infrastructure observations:
- `https://ais-dev-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app/` returned **HTTP/2 302** redirecting to `/__cookie_check.html` (AI Studio preview auth gate) when requested outside an authenticated browser session.
- `https://ais-pre-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app/` returned **HTTP/2 404** (0 bytes), indicating the shared/published preview URL is not currently deployed or active.
- No plain-text hosting-level HTTP 429 `"Rate exceeded"` response was observed from the local server or proxy during these checks; however, any hosting-level quota occurring upstream in an authenticated browser session cannot be bypassed or verified from inside the container.

## 2. Origin Layer

- **Primary confirmed blocker:** Development server / Vite proxy configuration (`vite.config.ts` `server.allowedHosts`).
- **Secondary startup hardening:** HTML entry point (`index.html` synchronous CDN scripts).
- **Not a React crash or API startup failure:** All 11 application views and the production bundle mounted in `jsdom` with zero errors, zero `ErrorBoundary` fallbacks, and zero startup API fetches.

## 3. HTTP Status of Website Document

| Target | Status (Before Fix) | Status (After Fix) |
| --- | --- | --- |
| `http://127.0.0.1:3000/` (`Host: 127.0.0.1:3000`) | HTTP 200 (`text/html`, 1,660 B) | HTTP 200 (`text/html`) |
| `http://127.0.0.1:3000/` (`Host: ais-dev-...run.app`) | **HTTP 403 (`text/plain` Blocked request)** | **HTTP 200 (`text/html`)** |
| `http://127.0.0.1:3000/` (`Host: ais-pre-...run.app`) | Blocked by Vite default host rules | **HTTP 200 (`text/html`)** |
| `http://127.0.0.1:3000/` (`Host: evil.example`) | HTTP 403 | HTTP 403 (still blocked) |
| `http://127.0.0.1:8080/` (local nginx proxy) | HTTP 200 (`text/html`) | HTTP 200 (`text/html`) |
| `https://ais-dev-...run.app/` (unauthenticated curl) | HTTP/2 302 (`/__cookie_check.html`) | Auth-gated (requires browser session) |
| `https://ais-pre-...run.app/` | HTTP/2 404 (0 B) | Not currently published |

## 4. JavaScript, CSS, and Asset Loading Results

- Crawled **81/81** ES modules starting from `/src/main.tsx`, `/@vite/client`, and `/src/index.css`: **0 failed**.
- Pre-bundled Vite dependencies (`node_modules/.vite/deps/`): **23/23** served cleanly (including `dompurify.js`, exporting default `purify_default`).
- Compiled Tailwind CSS (`http://127.0.0.1:3000/src/index.css` and `dist/assets/index-CAHy8Hfc.css`, 183 KB): HTTP 200, no CSS rules hiding `#root` or `body`.
- Hero asset (`/src/assets/images/universe_cosmos_hero_1797668098218.jpg`): HTTP 200 (`image/jpeg`, 819,581 B).
- External CDN scripts (`three.min.js`, `camera_utils.js`, `hands.js`, Google Fonts): all HTTP 200 (~0.08–0.11s from container).

## 5. React Mounting Results

- **Production bundle (`dist/assets/index-D8EE7rAK.js`)** evaluated in `jsdom`: mounted cleanly (`98,235` chars HTML, `0` console/runtime errors, `0` startup fetches).
- **All 11 hash views** (`#welcome`, `#bio`, `#universe`, `#universe/explorer`, `#universe/builder`, `#universe/game`, `#earth-lab`, `#space-lab`, `#data-studio`, `#science-library`, `#ai-science`) mounted cleanly in `jsdom` with `0` errors and `0` `ErrorBoundary` fallbacks.
- **Simulated HTTP 429 on `#earth-lab`:** Returned structured `APP_RATE_LIMIT` with `Retry-After: 12`; navigation (`Universe`, `Space Lab`, `Data Studio`, `AI Science`) remained visible, the rate-limit banner displayed cleanly, `ErrorBoundary` did not trigger, and console errors remained `0`.

## 6. Files Modified

- `vite.config.ts` — Added `server.allowedHosts: ['.run.app', 'localhost', '127.0.0.1']` so proxied AI Studio / Cloud Run hostnames pass Vite 6 host validation while untrusted hosts stay blocked.
- `index.html` — Added `defer` to the three external CDN `<script>` tags (`three.min.js`, `camera_utils.js`, `hands.js`).
- `docs/COSMOS_STARTUP_FAILURE_REPORT.md` — Created this diagnostic report.

No features, routes, visual elements, backgrounds, starfields, 3D scenes, Firebase auth, Gemini integration, database code, or rate limiters were removed or modified.

## 7. Fixes Implemented

1. Whitelisted `.run.app`, `localhost`, and `127.0.0.1` in Vite 6 `server.allowedHosts` (safer than `allowedHosts: true`).
2. Deferred non-essential CDN `<script>` tags in `index.html` so React mounts immediately without blocking on external CDNs.
3. Restarted the dev server and verified proxied host acceptance and untrusted host rejection.

## 8. Build Results

- `compile_applet` (Vite production build + `esbuild` server bundle): **passed**.
- `lint_applet` (`tsc --noEmit`): **passed with zero errors**.

## 9. Runtime & Backend API Test Results

- `GET /api/health` → **HTTP 200** (`{"status":"ok","service":"cosmos-sc5-api",...}`)
- `POST /api/chat` (`"Say OK in one word."`) → **HTTP 200** (`{"text":"OK"}`)
- `GET /api/data/earth/co2` → **HTTP 200** (NOAA Mauna Loa CO₂)
- `GET /api/data/earth/climate` → **HTTP 200** (Open-Meteo archive)
- `GET /api/data/earth/events` → **HTTP 200** (NASA EONET)
- `GET /api/data/earth/quakes` → **HTTP 200** (USGS)
- `GET /api/data/space/apod` → **HTTP 200** (NASA APOD)
- `GET /api/data/space/weather` → **HTTP 200** (NOAA SWPC)
- `GET /api/data/space/neo` → **HTTP 200** (NASA NeoWs)
- `GET /api/data/space/exoplanets` → **HTTP 200** (NASA Exoplanet Archive)
- `src/components/ConfirmModal.test.ts` → **9/9 passed**
- `src/utils/safeSvg.test.ts` → **12/12 passed**

## 10. Remaining Blockers & Manual Verification Needed

- **No headless browser in container:** Chromium/Playwright/Puppeteer is not installed in this environment, so visual rendering, WebGL shaders, live animations, interactive navigation clicks, and authenticated browser cookies could not be inspected in a real browser.
- **Shared preview URL (`ais-pre-...run.app`):** Returns HTTP 404 until published/shared from AI Studio.
- **Manual check recommended:** Open the authenticated dev preview URL in your browser and confirm the full COSMOS welcome screen, navigation, Universe/Cosmic Builder 3D scenes, Earth Lab, Space Lab, Data Studio, and AI Science load cleanly. If your browser still displays a plain-text `"Rate exceeded"` before `index.html` loads, that response originates from the upstream hosting/preview proxy quota rather than the COSMOS application code.
