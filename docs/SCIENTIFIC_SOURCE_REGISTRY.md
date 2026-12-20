# COSMOS Authoritative Scientific Source Registry

All external scientific data feeds and curated reference citations in COSMOS resolve through `src/server/knowledgeBase/sourceRegistry.ts` and `src/server/dataEngine/registry.ts`. Every URL uses `https://` and includes institutional ownership, cadence, and licensing metadata.

| ID | Organization | Focus Area | Official URL | Update Cadence |
|---|---|---|---|---|
| `nasa-science` | NASA | Earth, Space, Planetary & Astrophysics Science | `https://science.nasa.gov/` | Continuous |
| `nasa-giss-gistemp` | NASA GISS | GISTEMP v4 Global Surface Temp Anomalies | `https://data.giss.nasa.gov/gistemp/` | Monthly |
| `nasa-power` | NASA LaRC | POWER Agroclimatology & Solar Irradiance | `https://power.larc.nasa.gov/` | Daily (~2–3d lag) |
| `nasa-donki` | NASA CCMC | Space Weather DONKI (FLR, CME, GST) | `https://kauai.ccmc.gsfc.nasa.gov/DONKI/` | Near real-time |
| `nasa-neows` | NASA JPL / CNEOS | Near-Earth Objects & Planetary Defense | `https://cneos.jpl.nasa.gov/` | Continuous |
| `nasa-exoplanet-archive` | Caltech IPAC / NASA | Confirmed Exoplanet Parameters (`pscomppars`) | `https://exoplanetarchive.ipac.caltech.edu/` | Weekly |
| `nasa-eonet` | NASA Earth Observatory | EONET v3 Natural Events Feed | `https://eonet.gsfc.nasa.gov/` | Hourly |
| `nasa-earthdata-gibs` | NASA EOSDIS / GIBS | Global Satellite Observation Tiles | `https://nasa-gibs.github.io/gibs-api-docs/` | Daily |
| `noaa-gml` | NOAA GML | Atmospheric $\text{CO}_2$ & Greenhouse Gases | `https://gml.noaa.gov/ccgg/trends/` | Monthly / Annual |
| `noaa-swpc` | NOAA SWPC | Planetary Kp Index & L1 Solar Wind | `https://www.swpc.noaa.gov/` | 1–3 hour cadence |
| `noaa-ncei` | NOAA NCEI | Global Climate Monitoring & Normals | `https://www.ncei.noaa.gov/` | Monthly |
| `ipcc-ar6` | IPCC | AR6 WG1/WG2/WG3 Climate Assessment | `https://www.ipcc.ch/assessment-report/ar6/` | Assessment cycle |
| `wmo-climate` | WMO | State of the Global Climate Reports | `https://wmo.int/` | Annual |
| `usgs-earthquake` | USGS | Earthquake Hazards Catalog (M4.5+) | `https://earthquake.usgs.gov/` | Real-time (5 min) |
| `esa-science` | ESA | Euclid, Gaia, JWST & Swarm Missions | `https://www.esa.int/Science_Exploration` | Continuous |
| `open-meteo-era5` | ECMWF / Open-Meteo | ERA5 Reanalysis & CMIP6 Climate API | `https://open-meteo.com/` | Daily / Archive |
| `iau-astronomy` | IAU | Astronomical Standards & Nomenclature | `https://www.iau.org/` | Ongoing |

## Integrity Rules
- External URLs surfaced in AI responses are validated as `https://` citations originating either from official backend adapters, curated knowledge records, or Gemini `google_search` `url_citation` annotations.
- Model generation is prohibited from inventing URLs or attributing claims to unverified blogs.
