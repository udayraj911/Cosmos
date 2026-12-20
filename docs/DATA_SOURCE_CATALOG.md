# COSMOS Data Source Catalog

> Official documentation verified as of December 19, 2026. All datasets remain governed by their upstream provider terms.

## Excluded Archived / Legacy Endpoints
- **Archived legacy NASA Earth API (`api.nasa.gov/planetary/earth/*`)** — Excluded. Replaced by **NASA Earthdata GIBS** (`nasa-earthdata-gibs`).
- **Retired NASA APOD endpoint (`api.nasa.gov/planetary/apod`, retired Dec 1, 2026)** — Excluded. Replaced by NASA Science keyless WordPress REST feed (`https://science.nasa.gov/wp-json/wp/v2/apod-basic`).

---

## Active Provider Registry

| Provider ID | Title | Provider | Data Type | Auth | Update Frequency | Cache TTL | License / Terms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `nasa-power-daily` | NASA POWER Daily Point | NASA LaRC POWER | `reanalysis` | Keyless | Daily rolling (2–5 day lag) | 60 min | Free Open Access — U.S. Gov Public Domain |
| `noaa-gml-co2` | Mauna Loa Annual Mean CO₂ (Single Station) | NOAA GML | `observation` | Keyless | Annually | 60 min | CC0 1.0 Universal Public Domain |
| `noaa-gml-co2-global` | Global Marine Surface Annual Mean CO₂ | NOAA GML | `observation` | Keyless | Annually | 60 min | CC0 1.0 Universal Public Domain |
| `nasa-giss-gistemp-v4` | Global Land-Ocean Temp Anomaly (GISTEMP v4) | NASA GISS | `observation` | Keyless | Monthly | 60 min | Public Domain — U.S. Government (NASA) |
| `open-meteo-era5` | Historical Weather Archive (ERA5) | Open-Meteo / ECMWF | `reanalysis` | Keyless | Daily upstream | 30 min | CC BY 4.0 / Copernicus ERA5 terms |
| `open-meteo-cmip6` | CMIP6 HighResMIP Climate Projections | Open-Meteo / CMIP6 | `model_projection` | Keyless | Static archive (1950–2050) | 60 min | CC BY 4.0 / CMIP6 open research terms |
| `nasa-earthdata-gibs` | GIBS Satellite Imagery (7 layers, WMTS/WMS EPSG:4326) | NASA EOSDIS / GIBS | `imagery` | Keyless | Daily / 8-day mosaics | 60 min | Free Open Access — U.S. Gov Public Domain |
| `nasa-eonet-events` | EONET v3 Natural Events | NASA Earth Observatory | `event_report` | Keyless | Near-real-time curated | 15 min | Free Open Access — U.S. Gov Public Domain |
| `usgs-earthquakes` | M4.5+ Earthquakes (30 days) | USGS Earthquake Hazards | `event_report` | Keyless | Minutes (cached 10 min) | 10 min | Public Domain — U.S. Government |
| `noaa-swpc-space-weather` | Planetary Kp & Solar Wind | NOAA SWPC | `observation` | Keyless | 3-hour Kp / near-real-time | 10 min | Public Domain — U.S. Government |
| `nasa-donki-space-weather` | DONKI Events (FLR, CME, GST) | NASA CCMC / SWRC | `event_report` | Keyless primary (`NASA_API_KEY` fallback) | As analyzed by SWRC | 20 min | Free Open Access — U.S. Gov Public Domain |
| `nasa-neo-feed` | Near-Earth Objects (NeoWs) | NASA JPL / CNEOS | `catalog` | Optional `NASA_API_KEY` (`DEMO_KEY`: 30/hr, 50/day) | Daily | 30 min | Free Open Access — U.S. Gov Public Domain |
| `nasa-apod` | Astronomy Picture of the Day | NASA Science | `catalog` | Keyless | Daily | 60 min | Individual image copyright may apply |
| `nasa-exoplanet-archive` | Confirmed Exoplanets (`pscomppars`) | Caltech IPAC / NASA | `composite` | Keyless | Regularly (typically weekly) | 60 min | Free Open Access — NASA / Caltech IPAC |

---

## Official Documentation & Source URLs
- **NASA POWER Daily Point:** `https://power.larc.nasa.gov/api/temporal/daily/point` — Docs: `https://power.larc.nasa.gov/docs/services/api/temporal/daily/`
- **NOAA GML CO₂ (Mauna Loa):** `https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.txt` — Docs: `https://gml.noaa.gov/ccgg/trends/data.html`
- **NOAA GML CO₂ (Global Marine Surface):** `https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_gl.txt` — Docs: `https://gml.noaa.gov/ccgg/trends/gl_data.html`
- **NASA GISS GISTEMP v4:** `https://data.giss.nasa.gov/gistemp/tabledata_v4/GLB.Ts+dSST.csv` — Docs: `https://data.giss.nasa.gov/gistemp/`
- **Open-Meteo ERA5:** `https://archive-api.open-meteo.com/v1/archive` — Docs: `https://open-meteo.com/en/docs/historical-weather-api`
- **Open-Meteo CMIP6 HighResMIP:** `https://climate-api.open-meteo.com/v1/climate` — Docs: `https://open-meteo.com/en/docs/climate-api`
- **NASA Earthdata GIBS:** `https://gibs.earthdata.nasa.gov/wmts/epsg4326/best` & `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi` — Docs: `https://nasa-gibs.github.io/gibs-api-docs/`
- **NASA EONET v3:** `https://eonet.gsfc.nasa.gov/api/v3/events` — Docs: `https://eonet.gsfc.nasa.gov/docs/v3`
- **USGS GeoJSON:** `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_month.geojson` — Docs: `https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php`
- **NOAA SWPC:** `https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json` — Docs: `https://www.swpc.noaa.gov/products/planetary-k-index`
- **NASA DONKI (CCMC primary):** `https://ccmc.gsfc.nasa.gov/DONKI-API/get/{FLR|CME|GST}` (fallback: `https://api.nasa.gov/DONKI/{type}`) — Docs: `https://api.nasa.gov/`
- **NASA NeoWs:** `https://api.nasa.gov/neo/rest/v1/feed` — Docs: `https://api.nasa.gov/`
- **NASA APOD:** `https://science.nasa.gov/wp-json/wp/v2/apod-basic` — Docs: `https://science.nasa.gov/apod/`
- **NASA Exoplanet Archive:** `https://exoplanetarchive.ipac.caltech.edu/TAP/sync` — Docs: `https://exoplanetarchive.ipac.caltech.edu/docs/TAP/usingTAP.html`

## Attribution Requirements
- **NASA POWER:** *"The data was obtained from the NASA Langley Research Center (LaRC) Prediction of Worldwide Energy Resource (POWER) Project funded through the NASA Earth Science/Applied Science Program."*
- **NASA GISS GISTEMP v4:** *"GISTEMP Team, NASA Goddard Institute for Space Studies (data.giss.nasa.gov/gistemp/)."*
- **NOAA GML CO₂:** *"Dr. Xin Lan, NOAA/GML (gml.noaa.gov/ccgg/trends/) and Dr. Ralph Keeling, Scripps Institution of Oceanography (scrippsco2.ucsd.edu)."*
- **Open-Meteo ERA5 & CMIP6:** *"Weather & climate projection data by Open-Meteo.com using ECMWF ERA5 reanalysis and CMIP6 HighResMIP models."*
- **NASA Earthdata GIBS:** *"Imagery provided by NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Observing System Data and Information System (EOSDIS)."*
- **NASA Exoplanet Archive:** *"This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with NASA."*
- **Endorsement notice:** Government/scientific agency data use never implies agency endorsement of COSMOS.
