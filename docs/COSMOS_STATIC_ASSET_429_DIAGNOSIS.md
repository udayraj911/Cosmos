# COSMOS — Static Asset HTTP 429 Investigation Report

Date: 2026-12-19

## 1. Exact Origin of HTTP 429

**Origin: Category A — Upstream Google AI Studio preview proxy / infrastructure (`server: Google Frontend`), triggered by unbundled Vite dev-mode request bursts.**

- **Not** caused by Express middleware.
- **Not** caused by application-level rate limiting (`src/server/security.ts`).
- **Not** caused by the local Vite dev server (`localhost:3000`).
- **Not** caused by Gemini or NASA APIs (no API requests occur on initial module load).

In development mode (`NODE_ENV=development`), a single cold load of COSMOS fires **81 separate HTTP requests** for unbundled ES modules (`/src/App.tsx`, `/src/index.css`, `/src/components/*.tsx`, `/@vite/client`, `/node_modules/.vite/deps/*.js`), each served with `Cache-Control: no-cache` through the Google AI Studio preview proxy (`server: Google Frontend`). When those parallel requests hit the upstream preview proxy's per-session/per-IP request rate limit, the proxy returns HTTP 429 on individual frontend modules, leaving React unable to mount (white screen).

By contrast, the compiled production build (`dist/`) reduces the entire frontend to **2 code files** (`index-D8EE7rAK.js`, `index-CAHy8Hfc.css`) plus **3 hero images** (**5 total asset files**).

## 2. Response Headers & Body Evidence

### Local Server (`http://localhost:3000`) — Zero 429s, No Rate-Limit Headers
No `X-RateLimit-*`, `Retry-After`, or `APP_RATE_LIMIT` headers are emitted on any static or Vite module route.

Representative sample:
```http
GET /src/App.tsx HTTP/1.1
HTTP/1.1 200 OK
X-Request-Id: 152b2b50-15da-410d-97b7-ffa8d708f00d
Content-Type: text/javascript
Cache-Control: no-cache
```

### External Preview URL (`https://ais-dev-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app`)
Unauthenticated curl requests outside a browser session cannot pass the preview cookie gate, so the exact browser-session 429 response body could not be captured from inside the container:
```http
GET /src/App.tsx HTTP/2
HTTP/2 302
content-type: text/html
location: /__cookie_check.html?return_url=https%3A%2F%2Fais-dev-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app%2Fsrc%2FApp.tsx
server: Google Frontend
```
*(In an authenticated browser session, DevTools is the only layer that can capture the upstream `Google Frontend` 429 response headers and body directly.)*

## 3. Direct Local Server Test Results (`http://localhost:3000`)

| Path | Status | Content-Type | Size | Time |
| --- | --- | --- | --- | --- |
| `/` | **HTTP 200** | `text/html` | 1,678 B | 14.8 ms |
| `/src/App.tsx` | **HTTP 200** | `text/javascript` | 199,639 B | 5.8 ms |
| `/src/index.css` | **HTTP 200** | `text/javascript` | 259,158 B | 7.5 ms |
| `/src/components/EarthLab.tsx` | **HTTP 200** | `text/javascript` | 109,280 B | 4.8 ms |
| `/src/components/DataStudio.tsx` | **HTTP 200** | `text/javascript` | 79,883 B | 4.2 ms |
| `/src/components/AiScience.tsx` | **HTTP 200** | `text/javascript` | 78,392 B | 7.5 ms |
| `/src/components/ScienceLibrary.tsx` | **HTTP 200** | `text/javascript` | 38,224 B | 2.6 ms |
| `/src/components/ErrorBoundary.tsx` | **HTTP 200** | `text/javascript` | 10,919 B | 2.2 ms |

Full crawl of dev-mode static graph: **81/81 HTTP 200**, **0 failures**.

## 4. Exact Preview Hostname Test Results (`Host: ais-dev-vu4t7mwarwitur56ucygq6-202311673748.asia-southeast1.run.app` → `127.0.0.1:3000`)

| Path | Status | Content-Type | Size | Time |
| --- | --- | --- | --- | --- |
| `/` | **HTTP 200** | `text/html` | 1,678 B | 11.2 ms |
| `/src/App.tsx` | **HTTP 200** | `text/javascript` | 199,639 B | 5.7 ms |
| `/src/index.css` | **HTTP 200** | `text/javascript` | 259,158 B | 3.1 ms |
| `/src/components/EarthLab.tsx` | **HTTP 200** | `text/javascript` | 109,280 B | 7.7 ms |

*Interpretation: **Case A** — Local and preview-Host-header requests directly to the Express+Vite server return HTTP 200 with zero rate-limit headers; 429 occurs only when traffic passes through the external Google AI Studio preview proxy.*

## 5. Middleware Order & Request-Storm Audit

- **`server.ts` global middleware (lines 63–65):** `securityHeaders`, `requestIdMiddleware`, `express.json`. No rate limiter is registered globally.
- **Auth middleware (line 68):** `app.use("/api", optionalAuth)` — scoped strictly to `/api`.
- **Rate limiters (lines 70–125, applied per route lines 134–830):** Every `createRateLimiter(...)` instance (`healthLimiter`, `aiChatLimiter`, `aiResearchLimiter`, `aiInterpretLimiter`, `searchApiLimiter`, `climateDataLimiter`, `spaceDataLimiter`, `userApiLimiter`) is attached exclusively to `/api/*` endpoints.
- **Vite dev middleware / static assets (lines 844–859):** `app.use(vite.middlewares)` in development and `express.static(distPath)` in production have **zero** rate limiters ahead of them.
- **Running processes:** Exactly **1** server instance (`tsx server.ts` → `node pid 9495` + `esbuild pid 9508`) alongside platform `nginx`. No duplicate Vite instances.
- **Reload / storm checks in `src/`:** Zero `location.reload()` calls and zero manual `import.meta.hot` loops found.
- **HMR env note:** `DISABLE_HMR` is currently `<unset>` inside the shell environment (platform docs note HMR is disabled in AI Studio previews via `DISABLE_HMR=true`). Note that `/@vite/client` is still injected in dev mode; no code edits were made to disable HMR blindly.

## 6. Files Modified

- **No application source, server, middleware, rate-limiter, auth, or `vite.config.ts` files were modified**, because the local server and Vite middleware are completely healthy and already correctly scoped.
- Created `docs/COSMOS_STATIC_ASSET_429_DIAGNOSIS.md`.

## 7. Build, TypeScript, and Unit Test Results

- `compile_applet` (Vite production build + `esbuild` server bundle): **passed** (`dist/` contains **2** JS/CSS bundles + **3** images = **5** total assets).
- `lint_applet` (`tsc --noEmit`): **passed with zero errors**.
- `src/components/ConfirmModal.test.ts`: **9/9 passed**.
- `src/utils/safeSvg.test.ts`: **12/12 passed**.

## 8. Exact Remaining Blocker & Recommended Recovery Steps

- **Blocker:** Upstream Google AI Studio preview proxy (`server: Google Frontend`) throttling the ~81-request unbundled Vite dev-mode burst with HTTP 429 inside the browser preview.
- **Next steps (no code hacks required):**
  1. **Wait briefly and hard-refresh** the dev preview once the upstream proxy window resets, avoiding repeated rapid reloads.
  2. **Use the published / production build** (via AI Studio Publish) — serves only **2 bundled code files + 3 images** instead of 81 unbundled `.tsx` modules, eliminating the dev-mode request burst altogether.
  3. **Verify the exact 429 headers in Chrome DevTools** (Network tab → click `/src/App.tsx` → Headers & Response): confirm `server: Google Frontend` and inspect `retry-after`. If persistent during normal single reloads, report those headers (redacting cookies/tokens) to Google AI Studio preview support.
