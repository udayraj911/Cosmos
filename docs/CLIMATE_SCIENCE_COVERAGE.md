# COSMOS Climate & Earth Science Coverage

## Covered Climate & Earth Domains (`src/server/knowledgeBase/climateDocs.ts`)
1. **Planetary Energy Balance & Greenhouse Effect**: Solar constant ($S_0 \approx 1361\,\text{W/m}^2$), Bond albedo ($\alpha \approx 0.30$), Stefan–Boltzmann radiative equilibrium ($T_{\text{eq}} \approx 255\,\text{K}$ vs observed $\sim 288\,\text{K}$), Planck/water-vapor/ice-albedo feedbacks, and infrared vibrational absorption ($\text{CO}_2$, $\text{CH}_4$, $\text{N}_2\text{O}$, $\text{H}_2\text{O}$).
2. **Global Temperature Records & Attribution**: GISTEMP v4, HadCRUT5, NOAA NOAAGlobalTemp anomalies vs 1951–1980 or 1850–1900 baselines; tropospheric warming + stratospheric cooling fingerprint separating greenhouse gas forcing from solar variability.
3. **Atmospheric Composition & Carbon Cycle**: Keeling Curve ($\text{CO}_2$ ppm dry-air mole fraction), global marine boundary layer trends, seasonal terrestrial biosphere breathing cycle, $\delta^{13}\text{C}$ Suess effect, fossil combustion, land-use change, and ocean/land carbon sinks.
4. **Atmospheric Circulation & Climate Variability**: Hadley, Ferrel, and polar cells; Coriolis deflection; jet streams; ENSO (El Niño–Southern Oscillation), NAO, IOD, monsoons, and natural interannual noise superimposed on secular trends.
5. **Oceanography & Ocean Heat/Acidification**: $>90\%$ ocean heat content uptake, thermosteric + barystatic sea-level rise, AMOC density-driven overturning, and carbonate chemistry ($\text{H}^+$ rise, aragonite saturation drop).
6. **Cryosphere & Paleoclimate**: Arctic sea-ice amplification, Greenland/Antarctic mass balance, permafrost carbon feedback, ice-core $\text{CO}_2$/deuterium thermometer records, and Milankovitch orbital pacing.
7. **Climate Modelling & Scenarios**: CMIP6 multi-model ensembles, SSP pathways (`SSP1-2.6` to `SSP5-8.5`), linear bias correction against ERA5-Land, equilibrium climate sensitivity (ECS), and epistemic separation between historical observations, reanalysis, and model projections.
8. **Earthquakes, Plate Tectonics & Natural Hazards**: Elastic rebound, moment magnitude ($M_w$) logarithmic scaling, focal depth, USGS catalog ingestion, and wildfire/cyclone monitoring (NASA EONET v3).
9. **Hydrological Cycle & Extremes**: Clausius–Clapeyron moisture scaling ($\sim 7\%/^\circ\text{C}$), ERA5 precipitation variability, evaporation, drought indices, and event attribution methodology.
10. **Radiation Spectrum, Clouds & Aerosols**: Shortwave vs longwave cloud feedbacks, sulfate/black-carbon aerosol direct and indirect (Twomey) forcing.

## Live Agency Feeds Wired to Earth Lab & Data Studio
- NASA GISS GISTEMP v4 (`nasa-giss-gistemp-v4`)
- NOAA GML Mauna Loa & Global Marine $\text{CO}_2$ (`noaa-gml-co2`, `noaa-gml-co2-global`)
- ECMWF ERA5 Historical Reanalysis (`open-meteo-era5`)
- NASA LaRC POWER MERRA-2/CERES (`nasa-power-daily`)
- CMIP6 HighResMIP Projections (`open-meteo-cmip6`)
- NASA EONET v3 Events (`nasa-eonet-events`), NASA Earthdata GIBS WMTS, and USGS Earthquakes (`usgs-earthquakes`)
