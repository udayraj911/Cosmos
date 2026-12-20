import { getDataSourceById } from "../registry.ts";
import { normalizeUtcTimestamp } from "../quality.ts";
import type { DataSourceRegistryEntry, GibsLayerCategory, GibsLayerInfo } from "../../../types/science.ts";

interface GibsLayerDefinition {
  layerId: string;
  title: string;
  description: string;
  category: GibsLayerCategory;
  satelliteProduct: string;
  temporalResolution: string;
  legendHint: string;
  format: "jpg" | "png";
  tileMatrixSet: string;
  resolution: string;
  defaultZoom: number;
  defaultRow: number;
  defaultCol: number;
  usesDate: boolean;
}

const GIBS_ALLOWLISTED_LAYERS: readonly GibsLayerDefinition[] = [
  {
    layerId: "BlueMarble_ShadedRelief_Bathymetry",
    title: "NASA Blue Marble — Shaded Relief & Bathymetry",
    description: "Global land relief and ocean bathymetry composite basemap used as an honest geographic reference under satellite overlays.",
    category: "base",
    satelliteProduct: "MODIS Blue Marble Next Generation",
    temporalResolution: "Static reference composite",
    legendHint: "Brown/tan = elevated terrain · Deep blue = deep ocean trenches · Light blue = continental shelves",
    format: "jpg",
    tileMatrixSet: "500m",
    resolution: "500 m",
    defaultZoom: 0,
    defaultRow: 0,
    defaultCol: 0,
    usesDate: false,
  },
  {
    layerId: "MODIS_Terra_CorrectedReflectance_TrueColor",
    title: "MODIS Terra — True Color Satellite Mosaic",
    description: "Daily global natural-color satellite mosaic captured by NASA Terra/MODIS (bands 1-4-3). Shows clouds, snow, deserts, and vegetation.",
    category: "true_color",
    satelliteProduct: "Terra / MODIS (MOD09GA)",
    temporalResolution: "Daily rolling mosaic (~1 day lag)",
    legendHint: "White = clouds or snow/ice · Green = vegetated land · Tan = arid deserts · Dark blue = ocean water",
    format: "jpg",
    tileMatrixSet: "250m",
    resolution: "250 m",
    defaultZoom: 0,
    defaultRow: 0,
    defaultCol: 0,
    usesDate: true,
  },
  {
    layerId: "VIIRS_SNPP_CorrectedReflectance_TrueColor",
    title: "VIIRS SNPP — True Color Satellite Mosaic",
    description: "Daily global true-color imagery from the Suomi NPP Visible Infrared Imaging Radiometer Suite.",
    category: "true_color",
    satelliteProduct: "Suomi NPP / VIIRS",
    temporalResolution: "Daily rolling mosaic (~1 day lag)",
    legendHint: "Natural-color daylight reflectance. Dark black stripes indicate orbital swath gaps.",
    format: "jpg",
    tileMatrixSet: "250m",
    resolution: "250 m",
    defaultZoom: 0,
    defaultRow: 0,
    defaultCol: 0,
    usesDate: true,
  },
  {
    layerId: "IMERG_Precipitation_Rate",
    title: "GPM IMERG — Precipitation Rate",
    description: "Global satellite precipitation rate overlay produced from the GPM constellation.",
    category: "precipitation",
    satelliteProduct: "GPM Constellation / IMERG",
    temporalResolution: "Sub-daily / daily browse mosaic",
    legendHint: "Blue/teal = light rain · Yellow/orange = moderate rain · Red/magenta = heavy rainfall",
    format: "png",
    tileMatrixSet: "2km",
    resolution: "~0.1° (~10 km)",
    defaultZoom: 0,
    defaultRow: 0,
    defaultCol: 0,
    usesDate: true,
  },
  {
    layerId: "MODIS_Terra_NDVI_8Day",
    title: "MODIS Terra — Vegetation Index (NDVI, 8-Day)",
    description: "Normalized Difference Vegetation Index highlighting plant canopy greenness and photosynthetic activity across land surfaces.",
    category: "vegetation",
    satelliteProduct: "Terra / MODIS (MOD13Q1 8-Day)",
    temporalResolution: "8-day composite",
    legendHint: "Light brown/beige = barren/sparse vegetation · Yellow-green = grassland · Deep green = dense forest",
    format: "png",
    tileMatrixSet: "250m",
    resolution: "250 m",
    defaultZoom: 0,
    defaultRow: 0,
    defaultCol: 0,
    usesDate: true,
  },
  {
    layerId: "MODIS_Terra_Land_Surface_Temp_Day",
    title: "MODIS Terra — Land Surface Temperature (Day)",
    description: "Daytime infrared land surface skin temperature (not air temperature measured at 2 m height).",
    category: "temperature",
    satelliteProduct: "Terra / MODIS (MOD11A1)",
    temporalResolution: "Daily clear-sky pass",
    legendHint: "Purple/blue = sub-freezing · Cyan/green = cool · Yellow/orange = warm · Red = very hot surface",
    format: "png",
    tileMatrixSet: "1km",
    resolution: "1 km",
    defaultZoom: 0,
    defaultRow: 0,
    defaultCol: 0,
    usesDate: true,
  },
  {
    layerId: "MODIS_Terra_Cloud_Fraction_Day",
    title: "MODIS Terra — Daytime Cloud Fraction",
    description: "Fraction of sky covered by clouds observed during Terra daytime overpasses.",
    category: "cloud",
    satelliteProduct: "Terra / MODIS (MOD08_D3)",
    temporalResolution: "Daily global grid",
    legendHint: "Dark/transparent = clear sky (0%) · Light grey to bright white = partial to overcast cloud cover (100%)",
    format: "png",
    tileMatrixSet: "2km",
    resolution: "2 km (browse tile) / ~1° source grid",
    defaultZoom: 0,
    defaultRow: 0,
    defaultCol: 0,
    usesDate: true,
  },
] as const;

export interface GibsCatalogResponse {
  metadata: DataSourceRegistryEntry;
  date: string;
  projection: "EPSG:4326";
  replacesLegacyEndpoint: string;
  layers: GibsLayerInfo[];
  retrievedAt: string;
}

/**
 * Returns validated NASA Earthdata GIBS WMTS & WMS EPSG:4326 imagery layer descriptors.
 * Replaces NASA's archived legacy Earth API (api.nasa.gov/planetary/earth/*).
 */
export function buildGibsImageryCatalog(requestedDate?: string, layerFilter?: string): GibsCatalogResponse {
  const meta = getDataSourceById("nasa-earthdata-gibs")!;

  // Default to 2 days ago UTC so even 1–2 day lagged global composites (LST, NDVI, IMERG) are complete.
  const defaultUtc = new Date(Date.now() - 2 * 24 * 60 * 60_000).toISOString().slice(0, 10);
  let safeDate = defaultUtc;
  if (requestedDate) {
    const normalized = normalizeUtcTimestamp(requestedDate);
    if (!normalized || !/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
      throw new Error(`Invalid GIBS imagery date "${requestedDate}". Expected YYYY-MM-DD.`);
    }
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (normalized > todayUtc) {
      throw new Error("GIBS imagery date cannot be in the future.");
    }
    if (normalized < "2000-02-24") {
      throw new Error("MODIS/GIBS daily imagery starts on 2000-02-24.");
    }
    safeDate = normalized;
  }

  const filtered = layerFilter
    ? GIBS_ALLOWLISTED_LAYERS.filter((l) => l.layerId === layerFilter)
    : [...GIBS_ALLOWLISTED_LAYERS];

  if (layerFilter && filtered.length === 0) {
    throw new Error(
      `Unsupported GIBS layer "${layerFilter}". Allowed: ${GIBS_ALLOWLISTED_LAYERS.map((l) => l.layerId).join(", ")}.`,
    );
  }

  const layers: GibsLayerInfo[] = filtered.map((layer) => {
    const wmtsUrlTemplate =
      `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/${layer.layerId}/default/${safeDate}/${layer.tileMatrixSet}/{TileMatrix}/{TileRow}/{TileCol}.${layer.format}`;
    const previewTileUrl =
      `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/${layer.layerId}/default/${safeDate}/${layer.tileMatrixSet}/${layer.defaultZoom}/${layer.defaultRow}/${layer.defaultCol}.${layer.format}`;
    const timeQuery = layer.usesDate ? `&TIME=${safeDate}` : "";
    const wmsGlobeUrl =
      `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=${layer.layerId}&STYLES=&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=1024&HEIGHT=512&FORMAT=image/png${timeQuery}`;
    return {
      layerId: layer.layerId,
      title: layer.title,
      description: layer.description,
      date: safeDate,
      format: layer.format,
      tileMatrixSet: layer.tileMatrixSet,
      projection: "EPSG:4326",
      resolution: layer.resolution,
      category: layer.category,
      satelliteProduct: layer.satelliteProduct,
      temporalResolution: layer.temporalResolution,
      legendHint: layer.legendHint,
      wmsGlobeUrl,
      wmtsUrlTemplate,
      previewTileUrl,
      officialDocsUrl: meta.officialDocsUrl,
      attribution: meta.attribution,
      license: meta.license,
    };
  });

  return {
    metadata: meta,
    date: safeDate,
    projection: "EPSG:4326",
    replacesLegacyEndpoint: "api.nasa.gov/planetary/earth/* (archived by NASA)",
    layers,
    retrievedAt: new Date().toISOString(),
  };
}
