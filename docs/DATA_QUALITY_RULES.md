# COSMOS Data Quality Rules

Implemented in `src/server/dataEngine/quality.ts` and enforced by provider adapters.

## 1. Missing & Fill Values
- Missing tokens (`null`, `undefined`, `""`, `"NA"`, `"N/A"`, `"NaN"`, `"-"`, `"--"`, `"---"`, `"."`) are normalized to `value: null` with `qualityFlag: "MISSING_VALUE"`.
- Provider-specific fill sentinels (for example, NASA POWER's `-999` / `-999.0` or custom `header.fill_value`) are normalized to `value: null` with `qualityFlag: "MISSING_FILL_VALUE:<sentinel>"`.
- **Hard Rule:** Missing or invalid values are **never silently converted to `0`**. Chart series conversion (`observationsToScientificDataset`) omits `null` readings and appends a caveat noting how many values were skipped.

## 2. Invalid & Out-of-Range Values
- Non-numeric or non-finite values (`NaN`, `Infinity`) are set to `value: null` with `qualityFlag: "INVALID_NON_NUMERIC"` and counted in `quality.invalidValues`.
- Variable-specific physical bounds reject impossible values:
  - `T2M`: `-95` to `65 degC`
  - `T2M_MAX`: `-95` to `70 degC`
  - `T2M_MIN`: `-100` to `60 degC`
  - `ALLSKY_SFC_SW_DWN`: `0` to `16 kW-hr/m^2/day`
  - `PRECTOTCORR`: `0` to `1500 mm/day`
  - `RH2M`: `0` to `100 %`
  - `gst_kp_max`: `0` to `9 Kp`
  - `cme_speed_km_s`: `0` to `5000 km/s`
- Out-of-range values receive `qualityFlag: "OUT_OF_RANGE_LOW:<min>"` or `"OUT_OF_RANGE_HIGH:><max>"`.

## 3. Data Type Integrity (Observation vs. Reanalysis vs. Projection)
Every observation explicitly declares `dataType`:
- `observation`: Direct station/instrument readings (e.g., NOAA Mauna Loa CO₂, NOAA SWPC Kp/solar wind).
- `reanalysis`: Blended satellite/model grids (e.g., NASA POWER, Open-Meteo ERA5).
- `model_projection`: Reserved for forecast/climate projection models (never labeled as observed measurements).
- `composite`: Literature-combined catalogs (e.g., NASA Exoplanet Archive `pscomppars`).
- `event_report`: Curated event bulletins (e.g., NASA EONET, USGS earthquakes, NASA DONKI).
- `catalog`: Astronomical/reference entries (e.g., NASA NeoWs, APOD).
- `imagery`: Visual browse tiles (e.g., NASA Earthdata GIBS).

## 4. Timestamps & Timezones
- All timestamps are normalized to **UTC**:
  - `YYYYMMDD` (NASA POWER) → `YYYY-MM-DD` (UTC calendar date verified to reject impossible dates like `2026-02-30`).
  - `YYYY` (NOAA annual mean CO₂) → `YYYY`.
  - Space-delimited timestamps without offset (NOAA SWPC) → ISO 8601 UTC (`...Z`).
- Unparseable timestamps are rejected and counted in `quality.invalidValues`.

## 5. Duplicate Timestamps
- `deduplicateObservations()` keys on `(variable, observedAt, latitude, longitude)`.
- When duplicates occur, the engine increments `quality.duplicateTimestamps` and prefers a valid non-null measurement over a missing/flagged duplicate.

## 6. Empty & Partial Datasets
- **Empty / All-Missing:** Numeric time-series adapters (such as NASA POWER) fail cleanly with a descriptive error rather than returning empty arrays masked as valid or fabricating placeholder values. Event catalogs (such as NASA DONKI during quiet solar periods) explicitly return `events: []` with a warning explaining that zero events occurred in the selected date window.
- **Partial Datasets:** If some readings are missing or invalid while others remain valid, `quality.isPartial` is set to `true` and human-readable warnings are added to `quality.warnings`.

## 7. Caching & Freshness Rules
- Cache keys include dataset ID, rounded coordinates (`3` decimal places), sorted variable list, and date range.
- TTLs align with upstream update cadence (10–60 minutes).
- On upstream 429 rate limits, provider cooldowns apply and stale-while-error responses are clearly stamped with `provenance.stale: true`, `staleReason`, and `originalFetchedAt`.
- Private user identifiers are forbidden in public cache keys.
