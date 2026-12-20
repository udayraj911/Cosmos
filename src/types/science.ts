export type AppView =
  | 'welcome'
  | 'bio'
  | 'hub'
  | 'explorer'
  | 'builder'
  | 'game'
  | 'earth-lab'
  | 'space-lab'
  | 'data-studio'
  | 'science-library'
  | 'ai-science'
  | 'privacy-policy'
  | 'terms-and-conditions';

export type PrimaryNavId =
  | 'universe'
  | 'earth-lab'
  | 'space-lab'
  | 'data-studio'
  | 'science-library'
  | 'ai-science';

export type ReadingLevel = 'middle' | 'high' | 'undergraduate';

export type KnowledgeLevel = 'beginner' | 'intermediate' | 'advanced';

export type AiScienceMode =
  | 'learn'
  | 'explain'
  | 'research'
  | 'investigate'
  | 'data_analysis'
  | 'discover';

export interface AiCitation {
  title: string;
  url: string;
  organization?: string;
  kind: 'web_grounding' | 'official_api' | 'knowledge_base';
  publishedOrVerifiedDate?: string;
}

export interface AiKnowledgeDocRef {
  docId: string;
  title: string;
  category: string;
  sourceOrganization: string;
  sourceUrl: string;
  version: string;
  lastVerifiedDate: string;
  score: number;
  matchMethod: string;
}

export interface AiScienceResponse {
  text: string;
  mode: AiScienceMode;
  readingLevel: ReadingLevel;
  knowledgeLevel: KnowledgeLevel;
  discipline: string;
  researchStatus:
    | 'web_grounded'
    | 'knowledge_and_feeds'
    | 'knowledge_only'
    | 'live_search_unavailable';
  liveSearchAttempted: boolean;
  liveSearchUnavailableReason?: string;
  citations: AiCitation[];
  knowledgeDocsUsed: AiKnowledgeDocRef[];
  liveFeedsUsed: string[];
  datasetSummary?: {
    verifiedFromServer: boolean;
    providerId?: string;
    title: string;
    sourceName: string;
    sourceUrl?: string;
    units: string;
    observedRange: string;
    limitations: string;
  };
  source?: 'knowledge_base_gemini' | 'gemini_general' | 'offline_knowledge_base' | 'offline_fallback';
  matchStrength?: 'strong' | 'partial' | 'none';
  usedOfflineFallback?: boolean;
  geminiAvailable?: boolean;
  matchedRecord?: {
    id: string;
    question: string;
    category: string;
    subcategory: string;
    difficulty: 'beginner' | 'intermediate' | 'advanced';
    verified: boolean;
    source: Array<{ name: string; url?: string }>;
    score: number;
  };
  qaRecordsUsed?: Array<{
    id: string;
    question: string;
    category: string;
    difficulty: string;
    verified: boolean;
    score: number;
  }>;
  datasetVersion?: string;
}

export interface AiQuotaStatus {
  dailyAiUsed: number;
  dailyAiLimit: number;
  dailyAiRemaining: number;
  dailyResearchUsed: number;
  dailyResearchLimit: number;
  dailyResearchRemaining: number;
  activeConcurrent: number;
  maxConcurrentPerUser: number;
  policy: {
    chatRpm: number;
    researchRpm: number;
    scienceRpm: number;
    interpretRpm: number;
    researchDailyLimit: number;
    totalDailyRequestLimit: number;
    maxConcurrentPerUser: number;
    maxInputLength: number;
    maxOutputTokens: number;
  };
  knowledgeStats: {
    activeDocuments: number;
    totalChunks: number;
    categoriesCovered: number;
  };
  qaStats?: {
    version: string;
    totalQuestions: number;
    verifiedCount: number;
    duplicateCount: number;
  };
}

export interface DatasetQueryParams {
  latitude?: number;
  longitude?: number;
  startDate?: string;
  endDate?: string;
  startYear?: number;
  endYear?: number;
  eventType?: 'FLR' | 'CME' | 'GST';
  variable?: string;
  unit?: string;
  aggregation?: 'raw' | 'monthly' | 'annual' | '5-year';
  label?: string;
}

export interface DataProvenance {
  sourceName: string;
  sourceUrl: string;
  fetchedAt: string;
  units: string;
  caveats?: string;
  cadence?: string;
  cached?: boolean;
  stale?: boolean;
  staleReason?: string;
  originalFetchedAt?: string;
}

export interface SeriesPoint {
  x: string;
  y: number;
  secondaryY?: number;
  label?: string;
}

export interface ScientificDataset {
  id: string;
  providerId?: string;
  datasetRef?: string;
  queryParams?: DatasetQueryParams;
  title: string;
  discipline:
    | 'Climate Science'
    | 'Earth Science'
    | 'Space Weather'
    | 'Astronomy'
    | 'Planetary Science'
    | 'Uploaded Data';
  description: string;
  xLabel: string;
  yLabel: string;
  yUnit: string;
  secondaryLabel?: string;
  secondaryUnit?: string;
  points: SeriesPoint[];
  provenance: DataProvenance;
}

export interface EarthEventItem {
  id: string;
  title: string;
  category: string;
  date: string;
  coordinates?: [number, number];
  sourceUrl?: string;
}

export interface EarthquakeItem {
  id: string;
  place: string;
  magnitude: number;
  depthKm: number;
  time: string;
  coordinates?: [number, number]; // [lon, lat]
  url?: string;
}

export interface NeoObjectItem {
  id: string;
  name: string;
  closeApproachDate: string;
  diameterMinKm: number;
  diameterMaxKm: number;
  velocityKmS: number;
  missDistanceKm: number;
  missDistanceLunar?: number | null;
  missDistanceAu?: number | null;
  absoluteMagnitudeH?: number | null;
  orbitingBody?: string;
  potentiallyHazardous: boolean;
  nasaUrl?: string;
}

export type ExoplanetQueryMode = 'recent' | 'earth_sized' | 'temperate_screen';

export interface ExoplanetItem {
  name: string;
  hostStar: string;
  discoveryYear: number;
  discoveryMethod: string;
  orbitalPeriodDays: number | null;
  radiusEarth: number | null;
  massEarth?: number | null;
  equilibriumTempK?: number | null;
  insolationFluxEarth?: number | null;
  stellarTempK?: number | null;
  spectralType?: string | null;
  distanceParsec: number | null;
}

export interface SpaceTimelineItem {
  id: string;
  date: string;
  category: 'FLR' | 'CME' | 'GST' | 'NEO' | 'EXOPLANET' | 'APOD';
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl?: string;
}

export interface ApodItem {
  title: string;
  date: string;
  explanation: string;
  url: string;
  hdurl?: string;
  permalink?: string;
  alt?: string;
  mediaType: string;
  copyright?: string;
}

export interface DetectedAnomalyDetail {
  x: string;
  value: number;
  zScore: number;
  method: string;
  direction: 'high' | 'low';
  reason: string;
}

export interface AiInterpretationResult {
  summary: string;
  variablesAndAxes: string;
  unitsAndScale: string;
  statisticalAnomalies: string;
  keyFindings: string[];
  studentAnalogy: string;
  whyItMatters: string;
  limitations: string;
  suggestedQuestions: string[];
  verifiedFromServer?: boolean;
  serverSourceName?: string;
  serverSourceUrl?: string;
  serverUnits?: string;
  serverObservedRange?: string;
  serverAnomalyCount?: number;
  serverDetectedAnomalies?: DetectedAnomalyDetail[];
  serverAxes?: {
    xLabel: string;
    yLabel: string;
    chartType?: string;
    aggregation?: string;
  };
  cached?: boolean;
}

export interface AiDatasetContext {
  datasetId?: string;
  providerId?: string;
  datasetRef?: string;
  queryParams?: DatasetQueryParams;
  title: string;
  discipline: string;
  units: string;
  xLabel?: string;
  yLabel?: string;
  sourceName: string;
  pointCount: number;
  summaryStats: string;
  anomalySummary?: string;
  samplePoints: string;
}

export type ScientificDataType =
  | 'observation'
  | 'reanalysis'
  | 'model_projection'
  | 'composite'
  | 'event_report'
  | 'catalog'
  | 'imagery';

export interface ScientificObservation {
  datasetId: string;
  source: string;
  variable: string;
  value: number | null;
  unit: string;
  observedAt: string;
  latitude: number | null;
  longitude: number | null;
  retrievedAt: string;
  dataType: ScientificDataType;
  qualityFlag: string | null;
  uncertainty?: number | null;
  metadata?: Record<string, unknown>;
}

export interface DataQualityReport {
  totalRawRecords: number;
  validObservations: number;
  missingValues: number;
  invalidValues: number;
  duplicateTimestamps: number;
  timezone: string;
  spatialResolution: string;
  fillValueRules: string[];
  datasetUpdatedAt: string | null;
  isPartial: boolean;
  warnings: string[];
}

export interface DataSourceRegistryEntry {
  id: string;
  title: string;
  provider: string;
  domain: 'earth' | 'climate' | 'space' | 'astronomy';
  officialSourceUrl: string;
  officialDocsUrl: string;
  variableDescription: string;
  variables: string[];
  unit: string;
  geographicCoverage: string;
  temporalCoverage: string;
  spatialResolution: string;
  updateFrequency: string;
  cacheTtlMs: number;
  authRequired: boolean;
  authEnvVar?: string;
  license: string;
  attribution: string;
  limitations: string;
  dataType: ScientificDataType;
  status: 'active' | 'key_optional' | 'metadata_only';
  replacesLegacy?: string;
}

export interface NormalizedDatasetResponse {
  datasetId: string;
  metadata: DataSourceRegistryEntry;
  observations: ScientificObservation[];
  quality: DataQualityReport;
  provenance: DataProvenance;
  legacyDataset?: ScientificDataset;
}

export interface DonkiEventItem {
  id: string;
  type: 'FLR' | 'CME' | 'GST';
  title: string;
  observedAt: string;
  classification?: string;
  peakTime?: string;
  speedKmS?: number | null;
  maxKpIndex?: number | null;
  note?: string;
  sourceUrl?: string;
}

export type GibsLayerCategory =
  | 'base'
  | 'true_color'
  | 'precipitation'
  | 'vegetation'
  | 'temperature'
  | 'cloud';

export interface GibsLayerInfo {
  layerId: string;
  title: string;
  description: string;
  date: string;
  format: 'jpg' | 'png';
  tileMatrixSet: string;
  projection: 'EPSG:4326';
  resolution: string;
  category?: GibsLayerCategory;
  satelliteProduct?: string;
  temporalResolution?: string;
  legendHint?: string;
  wmsGlobeUrl?: string;
  wmtsUrlTemplate: string;
  previewTileUrl: string;
  officialDocsUrl: string;
  attribution: string;
  license: string;
}

export interface ClimateProjectionAnnualPoint {
  year: string;
  isProjection: boolean;
  tempMeanC: number | null;
  tempMinC: number | null;
  tempMaxC: number | null;
  precipSumMm: number | null;
  modelSpreadMinC: number | null;
  modelSpreadMaxC: number | null;
  byModel: Record<string, { tempMeanC: number | null; precipSumMm: number | null }>;
}

export interface ClimateProjectionResponse {
  datasetId: string;
  metadata: DataSourceRegistryEntry;
  location: { label: string; latitude: number; longitude: number };
  models: string[];
  scenarioLabel: string;
  biasCorrection: string;
  historicalCutoffYear: number;
  startYear: number;
  endYear: number;
  annual: ClimateProjectionAnnualPoint[];
  uncertaintyNote: string;
  quality: DataQualityReport;
  provenance: DataProvenance;
  legacyDataset: ScientificDataset;
}

