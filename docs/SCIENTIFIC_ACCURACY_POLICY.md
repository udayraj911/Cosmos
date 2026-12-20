# COSMOS Scientific Accuracy & Anti-Hallucination Policy

## Core Scientific Standards
1. **Strict Evidence Classification**: COSMOS requires both backend pipelines and AI explanations to distinguish explicitly between:
   - **Direct Instrumental Observations** (e.g., NOAA Mauna Loa dry-air mole fraction, GISTEMP station+SST anomalies, NOAA SWPC Kp, NASA DONKI records).
   - **Atmospheric Reanalysis** (e.g., ECMWF ERA5, NASA POWER MERRA-2/CERES gridded assimilations).
   - **Climate Model Historical Simulations & Future Projections** (e.g., CMIP6 HighResMIP 2025–2050 scenarios, which are conditional physics projections rather than observations or weather forecasts).
   - **Scientific Hypotheses & Theoretical Models** (marked speculative until empirically verified).
2. **Attribution & Non-Causation Discipline**:
   - Modern post-industrial warming trends must not be attributed to Total Solar Irradiance (TSI) variability; satellite TSI measurements show flat-to-slightly declining decadal irradiance while stratospheric cooling + tropospheric warming uniquely fingerprint anthropogenic greenhouse-gas forcing.
   - Correlation ($r$, $R^2$) between compared series in Data Studio never establishes causation without physical mechanism and confounding control.
3. **Planetary Defense & Exoplanet Caution**:
   - Near-Earth Object label **PHA** (Potentially Hazardous Asteroid: MOID $\le 0.05\,\text{AU}$, $H \le 22$) describes orbital proximity geometry over centuries, not an impact prediction.
   - Exoplanet habitable-zone insolation or Earth-like radius ($R \le 2\,R_\oplus$) does not establish atmospheric composition, surface liquid water, or extraterrestrial life.
4. **Honest Gaps, Missing Values & Uncertainty**:
   - Sentinel values (`-999`, `***`, missing archive fields) remain `null` and are never zero-filled or interpolated cleanly away.
   - When live web search is unavailable (`live_search_unavailable`) or an uploaded CSV/JSON comes from a user's browser (`upload-*`), COSMOS discloses this explicitly instead of presenting local or unverified data as NASA/NOAA truth.
   - Every response reports verified `https://` citations only and states explicit uncertainties and limitations.
