import assert from "node:assert/strict";
import { buildScienceCacheKey } from "./cache.ts";
import {
  deduplicateObservations,
  normalizeNumericValue,
  normalizeUtcTimestamp,
  observationsToScientificDataset,
} from "./quality.ts";
import { listDataSources } from "./registry.ts";
import { normalizeNasaPowerPayload, validatePowerDateRange } from "./adapters/nasaPower.ts";
import { buildGibsImageryCatalog } from "./adapters/nasaGibs.ts";
import { parseGistempCsv } from "./adapters/nasaGistemp.ts";
import { parseNoaaGlobalCo2Text } from "./adapters/noaaGlobalCo2.ts";
import {
  normalizeClimateModels,
  parseClimateProjectionPayload,
} from "./adapters/climateProjections.ts";
import type { ScientificObservation } from "../../types/science.ts";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${name}`);
    console.error(err);
  }
}

test("normalizeNumericValue preserves missing/fill (-999) as null and never converts to 0", () => {
  const fill = normalizeNumericValue(-999, { fillValues: [-999] });
  assert.equal(fill.value, null);
  assert.equal(fill.category, "missing");
  assert.equal(fill.qualityFlag, "MISSING_FILL_VALUE:-999");

  const nullRes = normalizeNumericValue(null);
  assert.equal(nullRes.value, null);
  assert.equal(nullRes.category, "missing");

  const emptyStr = normalizeNumericValue("   ");
  assert.equal(emptyStr.value, null);
  assert.equal(emptyStr.category, "missing");

  const nanStr = normalizeNumericValue("invalid");
  assert.equal(nanStr.value, null);
  assert.equal(nanStr.category, "invalid");

  const outOfRange = normalizeNumericValue(999, { min: -90, max: 65 });
  assert.equal(outOfRange.value, null);
  assert.equal(outOfRange.category, "invalid");

  const zero = normalizeNumericValue(0, { fillValues: [-999], min: -90, max: 65 });
  assert.equal(zero.value, 0);
  assert.equal(zero.category, "valid");
  assert.equal(zero.qualityFlag, null);
});

test("normalizeUtcTimestamp handles YYYYMMDD, YYYY-MM-DD, YYYY, UTC space strings, and rejects invalid dates", () => {
  assert.equal(normalizeUtcTimestamp("20260115"), "2026-01-15");
  assert.equal(normalizeUtcTimestamp("2026-02-30"), null);
  assert.equal(normalizeUtcTimestamp("2025"), "2025");
  assert.equal(normalizeUtcTimestamp("2026-12-19 06:00:00.000"), "2026-12-19T06:00:00.000Z");
  assert.equal(normalizeUtcTimestamp("not-a-date"), null);
});

test("deduplicateObservations prefers valid non-null readings and counts duplicates", () => {
  const base: Omit<ScientificObservation, "value" | "qualityFlag"> = {
    datasetId: "test-ds",
    source: "Test Provider",
    variable: "T2M",
    unit: "degC",
    observedAt: "2026-01-01",
    latitude: 28.6,
    longitude: 77.2,
    retrievedAt: "2026-01-02T00:00:00.000Z",
    dataType: "reanalysis",
  };
  const { observations, duplicateCount } = deduplicateObservations([
    { ...base, value: null, qualityFlag: "MISSING_FILL_VALUE:-999" },
    { ...base, value: 18.5, qualityFlag: null },
  ]);
  assert.equal(duplicateCount, 1);
  assert.equal(observations.length, 1);
  assert.equal(observations[0].value, 18.5);
});

test("buildScienceCacheKey is deterministic and blocks private user keys", () => {
  const a = buildScienceCacheKey({
    datasetId: "nasa-power-daily",
    latitude: 28.6139,
    longitude: 77.209,
    variables: ["T2M", "ALLSKY_SFC_SW_DWN"],
    startDate: "20250101",
    endDate: "20250110",
  });
  const b = buildScienceCacheKey({
    datasetId: "nasa-power-daily",
    latitude: 28.6139,
    longitude: 77.209,
    variables: ["ALLSKY_SFC_SW_DWN", "T2M"],
    startDate: "20250101",
    endDate: "20250110",
  });
  assert.equal(a, b);
  assert.throws(() =>
    buildScienceCacheKey({
      datasetId: "test",
      extra: { userId: "secret-uid" },
    }),
  );
  assert.throws(() =>
    buildScienceCacheKey({
      datasetId: "test",
      extra: { email: "user@example.com" },
    }),
  );
});

test("normalizeNasaPowerPayload handles -999 fill values, builds quality report, and skips nulls in chart series", () => {
  const res = normalizeNasaPowerPayload(
    {
      geometry: { coordinates: [77.209, 28.6139, 210] },
      header: { fill_value: -999, time_standard: "UTC", end: "20250103" },
      parameters: {
        T2M: { units: "C" },
        ALLSKY_SFC_SW_DWN: { units: "kW-hr/m^2/day" },
      },
      properties: {
        parameter: {
          T2M: {
            "20250101": 14.2,
            "20250102": -999,
            "20250103": 15.8,
          },
          ALLSKY_SFC_SW_DWN: {
            "20250101": 3.4,
            "20250102": 3.8,
            "20250103": 999, // out-of-range invalid
          },
        },
      },
    },
    {
      latitude: 28.6139,
      longitude: 77.209,
      parameters: ["T2M", "ALLSKY_SFC_SW_DWN"],
      sourceUrl: "https://power.larc.nasa.gov/api/temporal/daily/point",
      fetchedAt: "2026-12-19T00:00:00.000Z",
      locationLabel: "New Delhi",
    },
  );

  assert.equal(res.quality.totalRawRecords, 6);
  assert.equal(res.quality.validObservations, 4);
  assert.equal(res.quality.missingValues, 1);
  assert.equal(res.quality.invalidValues, 1);
  assert.equal(res.quality.isPartial, true);

  const missingTemp = res.observations.find((o) => o.variable === "T2M" && o.observedAt === "2025-01-02");
  assert.equal(missingTemp?.value, null);
  assert.equal(missingTemp?.qualityFlag, "MISSING_FILL_VALUE:-999");

  // Chart series must omit the missing day instead of inserting 0.
  assert.equal(res.legacyDataset?.points.length, 2);
  assert.ok(res.legacyDataset?.points.every((p) => p.y !== 0));
});

test("normalizeNasaPowerPayload throws when payload is malformed or contains zero valid readings", () => {
  assert.throws(() =>
    normalizeNasaPowerPayload(
      {},
      {
        latitude: 0,
        longitude: 0,
        parameters: ["T2M"],
        sourceUrl: "https://power.larc.nasa.gov/",
        fetchedAt: "2026-12-19T00:00:00.000Z",
      },
    ),
  );
  assert.throws(() =>
    normalizeNasaPowerPayload(
      { properties: { parameter: { T2M: { "20250101": -999 } } } },
      {
        latitude: 0,
        longitude: 0,
        parameters: ["T2M"],
        sourceUrl: "https://power.larc.nasa.gov/",
        fetchedAt: "2026-12-19T00:00:00.000Z",
      },
    ),
  );
});

test("validatePowerDateRange enforces 1981 start, ordering, non-future end, and 2-year cap", () => {
  assert.throws(() => validatePowerDateRange("19790101", "19790110"));
  assert.throws(() => validatePowerDateRange("20250110", "20250101"));
  assert.throws(() => validatePowerDateRange("20990101", "20990102"));
  assert.throws(() => validatePowerDateRange("20200101", "20230101"));
  validatePowerDateRange("20250101", "20250201");
});

test("buildGibsImageryCatalog validates 7 verified layers, WMS globe URLs, and dates without archived Earth API", () => {
  const cat = buildGibsImageryCatalog("2025-12-01");
  assert.equal(cat.layers.length, 7);
  assert.ok(cat.layers.every((l) => l.wmtsUrlTemplate.startsWith("https://gibs.earthdata.nasa.gov/")));
  assert.ok(cat.layers.every((l) => l.wmsGlobeUrl?.includes("BBOX=-90,-180,90,180")));
  assert.ok(cat.replacesLegacyEndpoint.includes("archived"));
  assert.throws(() => buildGibsImageryCatalog("2025-12-01", "Unknown_Layer"));
  assert.throws(() => buildGibsImageryCatalog("1990-01-01"));
  assert.throws(() => buildGibsImageryCatalog("not-a-date"));
});

test("data source registry contains full transparency metadata and excludes archived legacy Earth API as active endpoint", () => {
  const providers = listDataSources();
  assert.ok(providers.length >= 10);
  for (const p of providers) {
    assert.ok(p.id && p.title && p.provider && p.officialSourceUrl && p.officialDocsUrl);
    assert.ok(p.variableDescription && p.unit && p.geographicCoverage && p.temporalCoverage);
    assert.ok(p.updateFrequency && p.license && p.attribution && p.limitations);
    assert.equal(p.officialSourceUrl.includes("api.nasa.gov/planetary/earth"), false);
    assert.equal(p.officialSourceUrl.includes("api.nasa.gov/planetary/apod"), false);
  }
});

test("observationsToScientificDataset preserves provenance caveat for skipped missing values", () => {
  const ds = observationsToScientificDataset({
    id: "t",
    title: "Test",
    discipline: "Climate Science",
    description: "Desc",
    xLabel: "Date",
    primaryVariable: "T2M",
    primaryLabel: "Temp",
    primaryUnit: "degC",
    observations: [
      {
        datasetId: "t",
        source: "Test",
        variable: "T2M",
        value: 20,
        unit: "degC",
        observedAt: "2025-01-01",
        latitude: 0,
        longitude: 0,
        retrievedAt: "2025-01-02T00:00:00.000Z",
        dataType: "reanalysis",
        qualityFlag: null,
      },
      {
        datasetId: "t",
        source: "Test",
        variable: "T2M",
        value: null,
        unit: "degC",
        observedAt: "2025-01-02",
        latitude: 0,
        longitude: 0,
        retrievedAt: "2025-01-02T00:00:00.000Z",
        dataType: "reanalysis",
        qualityFlag: "MISSING_FILL_VALUE:-999",
      },
    ],
    provenance: {
      sourceName: "Test",
      sourceUrl: "https://example.org",
      fetchedAt: "2025-01-02T00:00:00.000Z",
      units: "degC",
    },
    quality: {
      totalRawRecords: 2,
      validObservations: 1,
      missingValues: 1,
      invalidValues: 0,
      duplicateTimestamps: 0,
      timezone: "UTC",
      spatialResolution: "0.5°",
      fillValueRules: ["-999 -> null"],
      datasetUpdatedAt: null,
      isPartial: true,
      warnings: [],
    },
  });
  assert.equal(ds.points.length, 1);
  assert.ok(ds.provenance.caveats?.includes("never replaced with zero") || ds.provenance.caveats?.includes("omitted"));
});

test("parseGistempCsv converts *** missing sentinel to null (never 0) and preserves observation metadata", () => {
  const sampleCsv = [
    "Land-Ocean: Global Means",
    "Year,Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec,J-D,D-N,DJF,MAM,JJA,SON",
    "2024,1.25,1.43,1.39,1.32,1.16,1.23,1.20,1.30,1.21,1.34,1.29,1.26,1.28,1.29,1.35,1.29,1.24,1.28",
    "2025,1.37,1.25,1.36,1.24,1.07,1.06,1.02,1.17,1.24,1.19,1.21,1.05,1.19,1.20,1.29,1.22,1.08,1.21",
    "2026,1.08,1.23,1.30,1.16,1.13,1.17,1.24,1.44,1.39,1.54,1.72,***,***,1.29,1.12,1.20,1.29,1.55",
  ].join("\n");
  const res = parseGistempCsv(
    sampleCsv,
    "https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv",
    "2026-12-19T00:00:00.000Z",
  );
  assert.equal(res.metadata.dataType, "observation");
  assert.equal(res.quality.totalRawRecords, 3);
  assert.equal(res.quality.validObservations, 2);
  assert.equal(res.quality.missingValues, 1);
  const incomplete = res.observations.find((o) => o.observedAt === "2026");
  assert.equal(incomplete?.value, null);
  assert.equal(incomplete?.qualityFlag, "MISSING_INCOMPLETE_YEAR");
  assert.equal(res.legacyDataset?.points.length, 2);
});

test("parseNoaaGlobalCo2Text parses global marine surface CO2 with uncertainty distinct from Mauna Loa", () => {
  const sample = [
    "# NOAA Global Marine Surface Annual Mean CO2",
    "2023   419.35     0.10",
    "2024   422.79     0.09",
    "2025   425.63     0.05",
    "2026    50.00     0.10", // invalid out-of-range
  ].join("\n");
  const res = parseNoaaGlobalCo2Text(
    sample,
    "https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_gl.txt",
    "2026-12-19T00:00:00.000Z",
  );
  assert.equal(res.datasetId, "noaa-gml-co2-global");
  assert.equal(res.metadata.dataType, "observation");
  assert.equal(res.quality.validObservations, 3);
  assert.equal(res.quality.invalidValues, 1);
  assert.equal(res.observations.find((o) => o.observedAt === "2025")?.uncertainty, 0.05);
});

test("parseClimateProjectionPayload strictly tags model_projection and separates historical sim vs future", () => {
  assert.throws(() => normalizeClimateModels(["NOT_A_MODEL"]));
  const models = normalizeClimateModels(["EC_Earth3P_HR", "MPI_ESM1_2_XR"]);
  const times: string[] = [];
  const t1: number[] = [];
  const t2: number[] = [];
  const p1: number[] = [];
  const p2: number[] = [];
  for (let d = 0; d < 120; d++) {
    const mm = String(Math.floor(d / 30) + 1).padStart(2, "0");
    const dd = String((d % 28) + 1).padStart(2, "0");
    times.push(`2024-${mm}-${dd}`);
    t1.push(24.0);
    t2.push(25.0);
    p1.push(2.0);
    p2.push(3.0);
  }
  for (let d = 0; d < 120; d++) {
    const mm = String(Math.floor(d / 30) + 1).padStart(2, "0");
    const dd = String((d % 28) + 1).padStart(2, "0");
    times.push(`2030-${mm}-${dd}`);
    t1.push(25.5);
    t2.push(26.5);
    p1.push(2.2);
    p2.push(3.2);
  }

  const res = parseClimateProjectionPayload(
    {
      daily: {
        time: times,
        temperature_2m_mean_EC_Earth3P_HR: t1,
        temperature_2m_mean_MPI_ESM1_2_XR: t2,
        precipitation_sum_EC_Earth3P_HR: p1,
        precipitation_sum_MPI_ESM1_2_XR: p2,
      },
    },
    {
      latitude: 28.6139,
      longitude: 77.209,
      startYear: 2024,
      endYear: 2030,
      models,
      label: "New Delhi",
      sourceUrl: "https://climate-api.open-meteo.com/v1/climate",
      fetchedAt: "2026-12-19T00:00:00.000Z",
    },
  );
  assert.equal(res.metadata.dataType, "model_projection");
  assert.equal(res.annual.length, 2);
  assert.equal(res.annual[0].isProjection, false);
  assert.equal(res.annual[1].isProjection, true);
  assert.equal(res.annual[0].modelSpreadMinC, 24);
  assert.equal(res.annual[0].modelSpreadMaxC, 25);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
