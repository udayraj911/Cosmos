# COSMOS Scientific Data Architecture

## Purpose
COSMOS centralizes public scientific data access inside a **server-side provider-adapter engine** (`src/server/dataEngine/`) rather than calling external APIs directly from React components. This ensures consistent validation, caching, SSRF host allowlisting, rate-limit protection, attribution, and honest error states across **Earth Lab**, **Space Lab**, **Data Studio**, and **AI Science**.

## Layer Diagram

```text
React UI (EarthLab, SpaceLab, DataStudio, AiScience)
        │  calls /api/engine/* and /api/data/* via apiClient.ts
        ▼
Express API Layer (server.ts)
        │  Zod input validation · rate limiting · structured safe errors
        ▼
Scientific Data Engine Orchestrator (src/server/dataEngine/engine.ts)
        ├── Provider Registry (registry.ts)
        ├── Public-Only Cache Layer (cache.ts → scienceData.ts getCachedScience)
        ├── Quality & Normalization Engine (quality.ts)
        └── Provider Adapters (adapters/*)
                ├── nasaPower.ts        (NASA LaRC POWER Daily Point — keyless)
                ├── nasaDonki.ts        (NASA CCMC DONKI FLR/CME/GST + api.nasa.gov fallback)
                ├── nasaGibs.ts         (NASA Earthdata GIBS WMTS EPSG:4326 imagery)
                └── existingAdapters.ts (wraps NOAA GML, Open-Meteo, NOAA SWPC,
                                         NASA EONET, USGS, NASA NeoWs, NASA Exoplanet Archive)
        │  fetchAllowlistedJson / fetchAllowlistedText (SSRF allowlist, timeout)
        ▼
Official Public Scientific Data Providers
```

## Module Responsibilities

| File | Responsibility |
| --- | --- |
| `src/types/science.ts` | Standardized `ScientificObservation`, `DataQualityReport`, `DataSourceRegistryEntry`, `NormalizedDatasetResponse`, `DonkiEventItem`, `GibsLayerInfo` |
| `src/server/dataEngine/registry.ts` | Authoritative catalog of verified providers, docs URLs, units, coverage, update schedules, licenses, citations, and limitations |
| `src/server/dataEngine/cache.ts` | Deterministic cache keys (`buildScienceCacheKey`) built strictly from dataset/location/variables/date range; rejects private user keys (`userId`, `uid`, `email`, `token`, etc.) |
| `src/server/dataEngine/quality.ts` | Missing/fill sentinel handling (e.g., `-999 → null`), bounds checks, UTC timestamp normalization, deduplication, quality reporting, and chart-series conversion |
| `src/server/dataEngine/adapters/nasaPower.ts` | Verified end-to-end NASA POWER daily point adapter |
| `src/server/dataEngine/adapters/nasaDonki.ts` | NASA DONKI space weather events adapter (`FLR`, `CME`, `GST`) |
| `src/server/dataEngine/adapters/nasaGibs.ts` | NASA Earthdata GIBS WMTS EPSG:4326 imagery layer catalog replacing archived legacy NASA Earth API |
| `src/server/dataEngine/adapters/existingAdapters.ts` | Non-breaking wrappers normalizing existing COSMOS scientific loaders |
| `src/server/dataEngine/engine.ts` | Single orchestration interface (`fetchNormalizedDataset`, `getEngineCatalogSummary`) |

## HTTP API Endpoints

- `GET /api/engine/providers` — Returns full provider registry and list of excluded legacy APIs.
- `GET /api/engine/datasets/:providerId` — Unified normalized dataset endpoint returning `{ datasetId, metadata, observations, quality, provenance, legacyDataset? }`.
- `GET /api/engine/imagery/gibs?date=YYYY-MM-DD&layer=...` — Validated NASA Earthdata GIBS WMTS EPSG:4326 tile URLs and metadata.
- `GET /api/data/earth/power?lat=...&lon=...&start=...&end=...&parameters=...` — Direct convenience endpoint for NASA POWER Daily Point.
- `GET /api/data/space/donki?type=FLR|CME|GST&startDate=...&endDate=...` — Direct convenience endpoint for NASA DONKI events.
- All 8 pre-existing `/api/data/earth/*` and `/api/data/space/*` endpoints remain unchanged for backward compatibility.

## Standardized Observation Schema

```json
{
  "datasetId": "nasa-power-daily",
  "source": "NASA Langley Research Center (LaRC) — POWER Project",
  "variable": "T2M",
  "value": null,
  "unit": "degC",
  "observedAt": "2025-01-02",
  "latitude": 28.6139,
  "longitude": 77.209,
  "retrievedAt": "2026-12-19T00:00:00.000Z",
  "dataType": "reanalysis",
  "qualityFlag": "MISSING_FILL_VALUE:-999"
}
```

## Security Safeguards
- All outbound HTTP calls pass through `fetchAllowlistedJson` / `fetchAllowlistedText` restricted to `ALLOWED_SCIENCE_HOSTS` in `src/server/security.ts`.
- Public cache keys explicitly throw if any private identifier (`uid`, `userId`, `email`, `token`, `authorization`, `cookie`, `session`, `password`, `apiKey`) is supplied.
- Upstream API failures return safe, structured error envelopes (`src/server/diagnostics.ts`) — **no fabricated fallback observations** are ever returned.
- API keys (`NASA_API_KEY`) stay strictly server-side in `process.env`.
