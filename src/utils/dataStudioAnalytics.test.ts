import assert from 'node:assert/strict';
import {
  aggregateSeries,
  buildHistogramBins,
  checkDatasetCompatibility,
  computeDescriptiveStats,
  convertUnitValue,
  escapeCsvFormulaSafe,
  exportStudioCsv,
  exportStudioMarkdown,
  filterPointsByDate,
  recommendChartTypes,
} from './dataStudioAnalytics.ts';
import type { ScientificDataset, SeriesPoint } from '../types/science.ts';

function runTests() {
  // 1. Descriptive stats exact math
  const pts: SeriesPoint[] = [
    { x: '2018', y: 10 },
    { x: '2019', y: 12 },
    { x: '2020', y: 14 },
    { x: '2021', y: 16 },
    { x: '2022', y: 18 },
    { x: '2023', y: 50 }, // clear high outlier
  ];
  const stats = computeDescriptiveStats(pts, 'ppm');
  assert.ok(stats);
  assert.equal(stats.count, 6);
  assert.equal(stats.min, 10);
  assert.equal(stats.max, 50);
  assert.equal(stats.median, 15);
  assert.ok(Math.abs(stats.mean - 20) < 1e-6);
  assert.ok(stats.stdDev > 14);
  assert.equal(stats.netChange, 40);
  assert.ok(stats.percentChange !== null && Math.abs(stats.percentChange - 400) < 1e-6);
  assert.ok(stats.anomalies.some((a) => a.x === '2023'));

  // 2. Anomaly temperature percentage change omission & anomaly unit conversion (never +273.15 / +32)
  const anomStats = computeDescriptiveStats(
    [
      { x: '1951', y: -0.05 },
      { x: '1980', y: 0.25 },
      { x: '2024', y: 1.28 },
    ],
    '°C anomaly (vs 1951–1980)',
  );
  assert.ok(anomStats);
  assert.equal(anomStats.percentChange, null);
  assert.match(anomStats.percentChangeOmittedReason ?? '', /anomal(y|ies)/i);
  assert.ok(Math.abs(convertUnitValue(1.0, '°C anomaly', '°F anomaly') - 1.8) < 1e-9);
  assert.ok(Math.abs(convertUnitValue(1.0, '°C anomaly', 'K anomaly') - 1.0) < 1e-9);
  assert.ok(Math.abs(convertUnitValue(20, 'degC', '°F') - 68) < 1e-9);
  assert.ok(Math.abs(convertUnitValue(0, 'degC', 'K') - 273.15) < 1e-9);

  // 3. Date filter validation (start > end error + valid slicing)
  const invalidFilter = filterPointsByDate(pts, '2023-01-01', '2020-01-01');
  assert.ok(invalidFilter.error);
  assert.equal(invalidFilter.points.length, 0);

  const validFilter = filterPointsByDate(pts, '2019', '2022');
  assert.equal(validFilter.error, null);
  assert.equal(validFilter.points.length, 4);

  // 4. Temporal aggregation
  const monthlyRaw: SeriesPoint[] = [
    { x: '2024-01-02', y: 10 },
    { x: '2024-01-15', y: 20 },
    { x: '2024-02-04', y: 30 },
  ];
  const monthlyAgg = aggregateSeries(monthlyRaw, 'monthly');
  assert.equal(monthlyAgg.length, 2);
  assert.equal(monthlyAgg[0].x, '2024-01');
  assert.equal(monthlyAgg[0].y, 15);

  // 5. Histogram bins sum back to total points
  const bins = buildHistogramBins(pts, 4);
  const totalInBins = bins.reduce((acc, b) => acc + b.count, 0);
  assert.equal(totalInBins, pts.length);

  // 6. Dataset compatibility verification (unit mismatch blocks raw scale; model vs obs warns)
  const compatMismatch = checkDatasetCompatibility({
    primaryTitle: 'Atmospheric CO2',
    primaryUnit: 'ppm',
    primaryPoints: pts,
    primaryMeta: {
      geographicCoverage: 'Global marine surface',
      updateFrequency: 'Annually',
      dataType: 'observation',
    },
    secondaryTitle: 'Delhi Temperature',
    secondaryUnit: 'degC',
    secondaryPoints: pts.map((p) => ({ ...p, y: p.y + 5 })),
    secondaryMeta: {
      geographicCoverage: 'Point location (New Delhi)',
      updateFrequency: 'Daily',
      dataType: 'model_projection',
    },
  });
  assert.equal(compatMismatch.compatibleForRawScale, false);
  assert.equal(compatMismatch.unitStatus, 'incompatible');
  assert.ok(compatMismatch.warnings.length >= 3);
  assert.ok(compatMismatch.pearsonR !== null && compatMismatch.pearsonR > 0.99);

  // Zero-overlap withholds Pearson r
  const zeroOverlap = checkDatasetCompatibility({
    primaryTitle: 'Series A',
    primaryUnit: 'ppm',
    primaryPoints: pts,
    secondaryTitle: 'Series B',
    secondaryUnit: 'ppm',
    secondaryPoints: [{ x: '1900', y: 290 }],
  });
  assert.equal(zeroOverlap.overlapCount, 0);
  assert.equal(zeroOverlap.pearsonR, null);

  // 7. Formula-injection safe CSV & provenance-rich Markdown export
  assert.equal(escapeCsvFormulaSafe('=CMD("calc")'), '"\'=CMD(""calc"")"');
  assert.equal(escapeCsvFormulaSafe('+1+1'), "'+1+1");
  assert.equal(escapeCsvFormulaSafe('-0.42'), '-0.42');

  const sampleDs: ScientificDataset = {
    id: 'test-ds',
    title: 'Test CO2 Series',
    discipline: 'Climate Science',
    description: 'Unit test series',
    xLabel: 'Year',
    yLabel: 'CO2',
    yUnit: 'ppm',
    points: pts,
    provenance: {
      sourceName: 'NOAA GML',
      sourceUrl: 'https://gml.noaa.gov/ccgg/trends/',
      fetchedAt: '2026-12-20T00:00:00.000Z',
      units: 'ppm',
      caveats: 'Background marine boundary layer',
    },
  };
  const csv = exportStudioCsv({
    dataset: sampleDs,
    unit: 'ppm',
    aggregation: 'raw',
    points: pts,
    stats,
  });
  assert.match(csv, /# Source: NOAA GML/);
  assert.match(csv, /https:\/\/gml\.noaa\.gov\/ccgg\/trends\//);
  assert.match(csv, /ANOMALY/);

  const md = exportStudioMarkdown({
    dataset: sampleDs,
    unit: 'ppm',
    aggregation: 'raw',
    chartType: 'line',
    points: pts,
    stats,
  });
  assert.match(md, /NOAA GML/);
  assert.match(md, /never establishes causation/i);

  const recs = recommendChartTypes(sampleDs, false, false, 'observation');
  assert.ok(recs.find((r) => r.type === 'line')?.recommended);
  assert.equal(recs.find((r) => r.type === 'map')?.suitable, false);

  console.log('All Data Studio analytics tests passed.');
}

runTests();
