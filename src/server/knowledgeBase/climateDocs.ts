import type { KnowledgeDocument } from "./types.ts";

/**
 * Curated Climate & Earth Science Knowledge Corpus (Part 1A: All 11 Subject Areas).
 */
export const CLIMATE_KNOWLEDGE_DOCS: KnowledgeDocument[] = [
  {
    id: "clim-fund-energy-balance",
    title: "Weather vs Climate & Earth's Radiative Energy Balance",
    subject: "Climate & Earth",
    topic: "Climate Fundamentals & Radiative Equilibrium",
    category: "Climate fundamentals",
    explanation:
      "Weather is short-term atmospheric state (hours to weeks), while climate is statistical distribution over 30+ years (WMO baseline). Planetary temperature is set by incoming absorbed solar shortwave radiation (~240 W/m^2 after ~0.30 Bond albedo) balancing outgoing terrestrial longwave infrared radiation.",
    detailedContent:
      "At equilibrium, Earth's effective radiating temperature without an atmosphere is ~255 K (-18 C), whereas observed global mean surface temperature averages ~288 K (+15 C) because greenhouse gases absorb upward thermal infrared photons and re-emit them in all directions, elevating the effective emission altitude. " +
      "Earth's Energy Imbalance (EEI) is positive when radiative forcing adds more absorbed solar or trapped infrared energy than escapes to space. " +
      "Positive feedbacks amplify perturbations: the Clausius-Clapeyron water-vapor feedback (~+1.6 W/m^2/K), ice-albedo feedback (melting bright snow/sea ice exposes dark ocean/land, increasing absorbed solar energy), and lapse-rate/cloud net adjustments. " +
      "Negative feedbacks stabilize climate: primarily the Planck response (warmer bodies radiate energy proportional to T^4, yielding roughly -3.2 W/m^2/K) plus enhanced rock chemical weathering over geologic timescales. " +
      "Crucial scientific rule: local daily weather extremes are regional meteorological fluctuations and must never be conflated with long-term global climate trends without multi-decade statistical aggregation.",
    keywords: [
      "weather vs climate",
      "energy balance",
      "radiative forcing",
      "planetary albedo",
      "climate feedbacks",
      "water vapor feedback",
      "ice albedo feedback",
      "planck feedback",
      "earth energy imbalance",
      "stefan boltzmann",
    ],
    equations: [
      {
        formula: "F_in = S_0 * (1 - alpha) / 4 = sigma * T_e^4",
        variables: "S_0 ≈ 1361 W/m^2 (TSI), alpha ≈ 0.30 (Bond albedo), sigma = 5.670e-8 W/m^2/K^4, T_e ≈ 255 K",
        assumptions: "Spherical blackbody emission averaged over Earth's surface (factor of 4 from pi*R^2 cross-section over 4*pi*R^2 surface area); excludes atmospheric greenhouse effect.",
      },
      {
        formula: "N = F - lambda * DeltaT",
        variables: "N = net top-of-atmosphere energy imbalance (W/m^2), F = effective radiative forcing (W/m^2), lambda = net climate feedback parameter (W/m^2/K), DeltaT = global mean surface temp anomaly (K)",
        assumptions: "Linearized global forcing-response framework useful over decades to centuries; assumes state-independent feedback parameter lambda.",
      },
    ],
    sourceOrganization: "NASA Climate / IPCC AR6 WGI",
    sourceUrl: "https://science.nasa.gov/climate-change/causes/",
    publishedDate: "2021-08-09",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "U.S. Government Public Domain (NASA) / IPCC Attribution",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    crossLinks: ["cross-solar-vs-ghg", "clim-mod-scenarios"],
    accessScope: "public_curated",
  },
  {
    id: "clim-atmos-structure-circulation",
    title: "Atmospheric Layers, Composition, Circulation Cells & Coriolis",
    subject: "Climate & Earth",
    topic: "Atmospheric Structure & General Circulation",
    category: "Atmospheric science",
    explanation:
      "Dry air comprises ~78.08% N2, 20.95% O2, 0.93% Ar, and trace radiatively active gases (CO2 ~420+ ppm, CH4, N2O, O3), plus variable H2O (0–4%). Differential solar heating and Earth's rotation organize global winds into Hadley, Ferrel, and Polar cells alongside jet streams.",
    detailedContent:
      "Thermal structure divides the atmosphere into the troposphere (0–8 to 16 km, weather and convection, temperature decreases with altitude at environmental lapse rate ~6.5 K/km), stratosphere (~12–50 km, ozone UV absorption creates temperature inversion and suppresses vertical mixing), mesosphere (50–85 km, coldest layer at mesopause), and thermosphere (85+ km, solar EUV/X-ray absorption). " +
      "Earth's rotation deflects poleward upper-air flow rightward in the Northern Hemisphere and leftward in the Southern Hemisphere (Coriolis effect), splitting pole-to-equator thermal transport into three meridional cells per hemisphere: thermally direct Hadley cells (0°–30°, trade winds and subtropical dry belts), thermally indirect Ferrel cells (30°–60°, mid-latitude westerlies and baroclinic cyclones), and Polar cells (60°–90°). " +
      "Subtropical and polar-front jet streams form along sharp horizontal temperature gradients via thermal wind balance. " +
      "Diagnostic fingerprint: increasing greenhouse gases warm the troposphere while cooling the stratosphere because infrared emission from upper stratospheric CO2 escapes readily to space.",
    keywords: [
      "troposphere",
      "stratosphere",
      "mesosphere",
      "thermosphere",
      "ozone",
      "hadley cell",
      "ferrel cell",
      "polar cell",
      "coriolis",
      "jet stream",
      "stratospheric cooling",
    ],
    equations: [
      {
        formula: "f = 2 * Omega * sin(phi)",
        variables: "f = Coriolis parameter (s^-1), Omega = 7.292e-5 rad/s (Earth angular velocity), phi = latitude",
        assumptions: "Horizontal thin-shell approximation; vanishes at the equator (phi = 0).",
      },
    ],
    sourceOrganization: "NOAA Climate / WMO",
    sourceUrl: "https://www.climate.gov/",
    publishedDate: "2023-05-01",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "CC0 / Public Domain (NOAA)",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    crossLinks: ["clim-ghg-aerosols", "space-weather-ionosphere"],
    accessScope: "public_curated",
  },
  {
    id: "clim-ghg-aerosols",
    title: "Greenhouse Gases, Aerosols, Radiative Forcing & GWP",
    subject: "Climate & Earth",
    topic: "Greenhouse Gases vs Aerosols vs Water Vapor Feedback",
    category: "Atmospheric science",
    explanation:
      "Long-lived greenhouse gases (CO2, CH4, N2O, halogenated gases) trap outgoing thermal infrared photons and drive positive radiative forcing. Atmospheric aerosols scatter sunlight (net cooling) and modify clouds, partially masking greenhouse warming with shorter ~days-to-weeks residence times.",
    detailedContent:
      "CO2 (atmospheric perturbation lifetime spanning centuries to millennia across fast and slow sinks) dominates anthropogenic effective radiative forcing (~+2.16 W/m^2 vs 1750 per IPCC AR6). " +
      "CH4 (~11.8 yr perturbation lifetime, high 20-year and 100-year Global Warming Potential ~27–30 for non-fossil or ~29.8 fossil over 100 yr) and N2O (~109 yr lifetime, GWP100 ~273) act strongly per molecule. " +
      "Water vapor (H2O) is Earth's single strongest natural greenhouse contributor in total watts, YET it acts predominantly as a fast feedback (~9 day residence time governed by Clausius-Clapeyron saturation vapor pressure e_s(T)) rather than an independent long-term forcing agent. " +
      "Aerosols (sulfates, nitrates, sea salt, mineral dust, black carbon) exert direct scattering/absorption cooling (except light-absorbing black carbon) and indirect cloud-albedo/lifetime effects (Twomey effect), yielding an overall negative radiative forcing (~ -1.1 W/m^2 combined uncertainty range).",
    keywords: [
      "co2",
      "methane",
      "nitrous oxide",
      "halocarbons",
      "gwp",
      "radiative forcing",
      "aerosols",
      "water vapor feedback",
      "clausius clapeyron",
      "greenhouse effect",
    ],
    equations: [
      {
        formula: "DeltaF_CO2 ≈ 5.35 * ln(C / C_0)",
        variables: "DeltaF_CO2 = stratospheric-adjusted radiative forcing (W/m^2), C = current CO2 ppm, C_0 ≈ 278 ppm pre-industrial",
        assumptions: "Logarithmic scaling approximation valid over typical Quaternary-to-high-emissions CO2 ranges.",
      },
    ],
    sourceOrganization: "IPCC AR6 WGI / NOAA GML",
    sourceUrl: "https://gml.noaa.gov/ccgg/trends/",
    publishedDate: "2021-08-09",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "U.S. Government Public Domain / IPCC Attribution",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    crossLinks: ["cross-venus-earth-mars", "clim-cycles-carbon-nitrogen-water"],
    accessScope: "public_curated",
  },
  {
    id: "clim-cycles-carbon-nitrogen-water",
    title: "Biogeochemical Cycles: Carbon, Nitrogen & Global Water Cycle",
    subject: "Climate & Earth",
    topic: "Carbon, Nitrogen & Hydrological Cycles",
    category: "Earth science",
    explanation:
      "Fast biological and ocean air-sea carbon exchanges cycle hundreds of PgC/yr naturally, while fossil combustion (~10 PgC/yr) transfers geologically sequestered carbon into the active atmosphere-ocean-biosphere system. Warming intensifies the hydrological cycle via ~7%/K saturated vapor scaling.",
    detailedContent:
      "Carbon Cycle: Earth's slow cycle (silicate weathering, carbonate sedimentation, volcanism) operates over 10^5–10^7 years; the fast cycle links atmosphere, land vegetation/soils, and surface ocean over seasons to centuries. Oceans and land biospheres absorb roughly half of anthropogenic CO2 emissions, leaving the remaining airborne fraction accumulating in the atmosphere (Mauna Loa & NOAA global marine surface records). " +
      "Nitrogen Cycle: Haber-Bosch fixation and fossil combustion have roughly doubled reactive nitrogen fluxes globally, causing terrestrial/aquatic eutrophication and N2O emissions (both a potent greenhouse gas and stratospheric ozone-depleting agent). " +
      "Water Cycle: Global mean precipitation scales slowly (~2–3%/K constrained by atmospheric energy budget), while extreme short-duration precipitation scales closer to Clausius-Clapeyron (~6–7%/K), amplifying both heavy rainfall events and evaporative soil drying.",
    keywords: [
      "carbon cycle",
      "nitrogen cycle",
      "water cycle",
      "hydrological cycle",
      "mauna loa",
      "ocean carbon sink",
      "airborne fraction",
      "weathering",
      "eutrophication",
    ],
    equations: [
      {
        formula: "d(ln e_s)/dT = L_v / (R_v * T^2) ≈ 0.068 K^-1 near 288 K",
        variables: "e_s = saturation vapor pressure (Pa), L_v ≈ 2.5e6 J/kg, R_v = 461.5 J/kg/K, T = temperature (K)",
        assumptions: "Ideal water vapor behavior and constant latent heat of vaporization over moderate temperature ranges.",
      },
    ],
    sourceOrganization: "NASA Earth Observatory / IPCC AR6",
    sourceUrl: "https://earthobservatory.nasa.gov/features/CarbonCycle",
    publishedDate: "2011-06-16",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "NASA Earth Observatory Free Use",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    accessScope: "public_curated",
  },
  {
    id: "clim-oceanography-circulation-slr",
    title: "Ocean Heat Uptake, AMOC, Ocean Acidification & Sea Level Rise",
    subject: "Climate & Earth",
    topic: "Physical & Chemical Oceanography",
    category: "Oceanography",
    explanation:
      "Earth's oceans absorb over 90% of excess planetary heat and roughly a quarter of anthropogenic CO2. Warming drives thermosteric expansion alongside land-ice melt to raise global mean sea level, while dissolved CO2 forms carbonic acid and lowers pH by ~0.1 units (~30% acidity rise).",
    detailedContent:
      "Wind stress drives gyres and western boundary currents (e.g., Gulf Stream, Kuroshio), while density gradients (temperature + salinity, thermohaline circulation) power the Atlantic Meridional Overturning Circulation (AMOC), transporting warm salty upper water northward where cooling triggers deep-water formation. " +
      "IPCC AR6 assesses with high confidence that AMOC is very likely to weaken over the 21st century (though abrupt collapse before 2100 has low confidence). " +
      "Ocean Acidification: CO2 + H2O <-> H2CO3 <-> H+ + HCO3-. Excess H+ reacts with carbonate ions (CO3^2-) to form bicarbonate, reducing aragonite/calcite saturation states critical for corals, pteropods, and shellfish. " +
      "Sea Level Rise: Two primary drivers—thermosteric expansion (~35–45%) and barystatic mass addition from mountain glaciers plus Greenland and Antarctic ice sheets (~55–65%), observed via tide gauges and TOPEX/Jason/Sentinel-6 satellite altimetry. Regional sea level varies due to currents and glacial isostatic adjustment.",
    keywords: [
      "oceanography",
      "ocean heat content",
      "amoc",
      "thermohaline circulation",
      "ocean acidification",
      "sea level rise",
      "thermal expansion",
      "carbonate chemistry",
    ],
    equations: [
      {
        formula: "CO2(aq) + H2O + CO3^2- <-> 2 HCO3^-",
        variables: "Dissolved CO2 consumes carbonate ion (CO3^2-) and elevates proton concentration ([H+], lowering pH = -log10[H+])",
        assumptions: "Equilibrium inorganic marine carbonate buffering at typical surface ocean salinity (~35 PSU).",
      },
    ],
    sourceOrganization: "NOAA Climate / IPCC AR6 WGI Ch.9",
    sourceUrl: "https://www.climate.gov/",
    publishedDate: "2021-08-09",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "CC0 / IPCC Attribution",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    accessScope: "public_curated",
  },
  {
    id: "clim-cryosphere-ice-permafrost",
    title: "Cryosphere Dynamics: Sea Ice, Ice Sheets & Permafrost Carbon",
    subject: "Climate & Earth",
    topic: "Cryosphere & Polar Feedbacks",
    category: "Earth science",
    explanation:
      "Floating sea ice decline amplifies Arctic warming (~2–4x global rate) via ice-albedo feedback without directly raising sea level, whereas melting grounded land ice sheets (Greenland & Antarctica) and mountain glaciers directly add ocean water mass.",
    detailedContent:
      "Arctic vs Antarctic Sea Ice: Arctic summer minimum sea ice extent has shrunk by ~40% since 1979 satellite passive microwave records began; Antarctic sea ice exhibits stronger seasonal swing, wind-driven variability, and recent record lows after 2016—highlighting hemispheric asymmetries in ocean stratification and Southern Ocean upwelling. " +
      "Ice Sheets: Greenland mass loss is driven by both surface meltwater runoff and marine-terminating outlet glacier speedup, monitored gravimetrically by GRACE / GRACE-FO. West Antarctic Ice Sheet faces Marine Ice Sheet Instability (MISI) where bedrock slopes downward inland (e.g., Thwaites and Pine Island glaciers). " +
      "Permafrost: Frozen northern soils store ~1,400–1,600 Pg of organic carbon. Thaw unlocks microbial decomposition into CO2 (aerobic) and CH4 (anaerobic wetlands), representing a positive biogeochemical feedback.",
    keywords: [
      "cryosphere",
      "arctic sea ice",
      "antarctic sea ice",
      "greenland ice sheet",
      "antarctica",
      "permafrost",
      "arctic amplification",
      "grace",
      "glaciers",
    ],
    equations: [
      {
        formula: "Delta_SL_equiv ≈ V_ice * (rho_ice / rho_water) / A_ocean",
        variables: "V_ice = grounded land ice volume lost (m^3), rho_ice ≈ 917 kg/m^3, rho_water ≈ 1025 kg/m^3, A_ocean ≈ 3.62e14 m^2",
        assumptions: "Excludes floating sea ice/ice shelves (Archimedes principle: already displacing ocean mass); ignores regional gravitational/rotational geoid fingerprints.",
      },
    ],
    sourceOrganization: "NASA Climate / NSIDC / IPCC AR6",
    sourceUrl: "https://science.nasa.gov/climate-change/evidence/",
    publishedDate: "2024-03-01",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "U.S. Government Public Domain (NASA)",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    accessScope: "public_curated",
  },
  {
    id: "clim-variability-extremes",
    title: "Climate Variability & Extremes: ENSO, IOD, MJO, Monsoons & Storms",
    subject: "Climate & Earth",
    topic: "Internal Climate Variability & Extreme Events",
    category: "Atmospheric science",
    explanation:
      "Coupled ocean-atmosphere oscillations—ENSO (2–7 yr tropical Pacific), IOD (Indian Ocean), MJO (30–60 day intraseasonal wave), and monsoon systems—redistribute heat and rainfall naturally, modulating year-to-year regional weather atop anthropogenic warming.",
    detailedContent:
      "ENSO: El Niño features weakened trade winds, eastward warm Kelvin wave propagation, deeper eastern Pacific thermocline, suppressed upwelling off Peru, and temporary positive global surface anomaly spikes; La Niña reverses these gradients with stronger Walker circulation. " +
      "Indian Ocean Dipole (IOD) and Madden-Julian Oscillation (MJO) interact with Asian-Australian monsoons and tropical cyclogenesis. " +
      "Extremes under warming: Shifting the mean temperature distribution nonlinearly multiplies the tail frequency of severe heatwaves. Higher ocean heat content + saturated air increase tropical cyclone peak intensity and rainfall rates (even when overall storm frequency shows uncertain/mixed projected changes). Extreme event attribution studies compare counterfactual worlds (without anthropogenic forcing) against factual ensembles.",
    keywords: [
      "enso",
      "el nino",
      "la nina",
      "iod",
      "mjo",
      "monsoons",
      "heatwaves",
      "drought",
      "floods",
      "tropical cyclones",
      "attribution",
    ],
    equations: [
      {
        formula: "SST_anomaly_Nino3.4 = T(lat -5..+5, lon 170W..120W) - T_climatology_30yr",
        variables: "ONI 3-month running mean threshold >= +0.5 C (El Nino) or <= -0.5 C (La Nina)",
        assumptions: "NOAA operational Oceanic Nino Index centered 30-year rolling climatology.",
      },
    ],
    sourceOrganization: "NOAA Climate / WMO",
    sourceUrl: "https://www.climate.gov/",
    publishedDate: "2024-06-01",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "CC0 Public Domain (NOAA)",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    accessScope: "public_curated",
  },
  {
    id: "clim-paleo-attribution-tipping",
    title: "Paleoclimate Archives, Attribution & Tipping Elements",
    subject: "Climate & Earth",
    topic: "Paleoclimate, Climate Attribution & Tipping Points",
    category: "Earth science",
    explanation:
      "Antarctic and Greenland ice cores preserve trapped ancient air bubbles back ~800,000 years, showing tight coupling between orbital Milankovitch cycles, CO2 feedbacks, and ice ages—while proving modern warming speed (~10x post-ice-age rate) and stratospheric cooling uniquely match greenhouse gas forcing.",
    detailedContent:
      "Proxies: Oxygen/deuterium isotope ratios (d18O, dD) in ice cores and marine foraminifera trace paleotemperature and ice volume; tree rings, speleothems, and corals resolve Holocene variability. " +
      "Milankovitch Cycles (eccentricity ~100/400 kyr, obliquity ~41 kyr, precession ~21–23 kyr) initiate glacial-interglacial pacing, amplified strongly by CO2 solubility/circulation feedbacks and ice-albedo changes. " +
      "Climate Attribution separates solar, volcanic, aerosol, and GHG signals: solar brightening would warm both troposphere and stratosphere, whereas observations show lower-stratospheric cooling + tropospheric warming + greater night/winter/Arctic warming. " +
      "Tipping Elements (Greenland/West Antarctic ice sheets, AMOC, Amazon rainforest dieback, coral reefs, permafrost): subsystems with threshold nonlinearities and multi-decadal-to-millennial commitments—requiring transparent discussion of uncertainty and confidence levels.",
    keywords: [
      "paleoclimate",
      "ice cores",
      "milankovitch",
      "climate attribution",
      "tipping points",
      "tipping elements",
      "greenhouse fingerprint",
      "coral reefs",
    ],
    equations: [
      {
        formula: "d18O = ((18O/16O)_sample / (18O/16O)_standard - 1) * 1000 (permil)",
        variables: "Stable oxygen isotope ratio anomaly calibrated to VSMOW/VPDB standards",
        assumptions: "Temperature-dependent fractionation during evaporation/condensation and biogenic carbonate precipitation.",
      },
    ],
    sourceOrganization: "NASA Climate Evidence / IPCC AR6",
    sourceUrl: "https://science.nasa.gov/climate-change/evidence/",
    publishedDate: "2023-03-20",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "U.S. Government Public Domain / IPCC Attribution",
    gradeLevel: "advanced",
    version: "1.0.0",
    status: "active",
    crossLinks: ["cross-solar-vs-ghg"],
    accessScope: "public_curated",
  },
  {
    id: "clim-mod-scenarios",
    title: "Climate Models (GCM/ESM), CMIP6 SSPs, Observations vs Reanalysis vs Projections",
    subject: "Climate & Earth",
    topic: "Climate Modelling & Data Classification",
    category: "Climate modelling",
    explanation:
      "General Circulation and Earth System Models solve Navier-Stokes fluid dynamics, radiative transfer, and biogeochemistry on 3D grids. Scientific rigor requires separating direct observations (thermometers/GML), gridded reanalysis (ERA5), historical simulations, and SSP scenario projections.",
    detailedContent:
      "1) Direct Observations: In-situ weather stations, ocean Argo floats, tide gauges, Mauna Loa analyzers, and GISTEMP surface composites. Subject to spatial coverage bias, station moves, and instrument calibration. " +
      "2) Reanalysis (e.g., ECMWF ERA5, NASA MERRA-2): Combines past observations with an unchanging weather-prediction data assimilation physics model to yield gap-free 3D atmospheric variables—highly valuable regionally, but NOT raw point thermometer readings. " +
      "3) Historical Simulations (e.g., CMIP6 1850–2014/2024): Free-running coupled Earth System Models driven by observed historical forcings (GHGs, aerosols, solar, volcanoes) to test skill against climate statistics (not exact daily weather dates). " +
      "4) Future Projections (CMIP6 SSP1-1.9, SSP1-2.6, SSP2-4.5, SSP3-7.0, SSP5-8.5): Conditional pathways depending on human emissions, socioeconomics, internal climate variability, and inter-model parameterizations (sub-grid cloud microphysics and convection).",
    keywords: [
      "climate models",
      "gcm",
      "esm",
      "cmip6",
      "ssp",
      "reanalysis",
      "era5",
      "observations vs projections",
      "downscaling",
      "bias correction",
      "uncertainty",
    ],
    equations: [
      {
        formula: "dV/dt + 2*Omega x V = -(1/rho)*grad(p) + g + F_friction",
        variables: "V = 3D wind/current velocity vector, p = pressure, rho = density, g = gravity, F = sub-grid mixing/drag",
        assumptions: "Rotating-frame Navier-Stokes momentum equation solved numerically on discretized latitude-longitude/icosahedral grids.",
      },
    ],
    sourceOrganization: "IPCC AR6 / Open-Meteo CMIP6 & ERA5",
    sourceUrl: "https://www.ipcc.ch/assessment-report/ar6/",
    publishedDate: "2021-08-09",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "IPCC Attribution / CC BY 4.0",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    accessScope: "public_curated",
  },
  {
    id: "clim-env-impacts-solutions",
    title: "Environmental Impacts, Ecosystem Stress & Science-Based Mitigation/Adaptation",
    subject: "Climate & Earth",
    topic: "Climate Impacts, Mitigation & Adaptation Solutions",
    category: "Environmental science",
    explanation:
      "Every increment of global warming escalates ecological and human risks—coral mass bleaching, agricultural yield shifts, water scarcity, and extreme heat stress. IPCC WGIII shows rapid decarbonization, clean grids, electrification, methane abatement, and coastal/urban adaptation markedly reduce cumulative warming and damages.",
    detailedContent:
      "Impacts: Warm-water coral reefs face ~70–90% loss at 1.5 °C and >99% at 2.0 °C due to marine heatwaves + ocean acidification. Poleward range shifts, soil moisture deficits in dry subtropics, and wet-bulb heat stress thresholds threaten food security, freshwater glaciers, and public health. " +
      "Mitigation levers: (a) Power-sector decarbonization (solar PV, wind, nuclear, geothermal, hydro) paired with grid storage & transmission; (b) End-use electrification (heat pumps, EVs, rail); (c) Industrial hydrogen/low-carbon materials & cement/steel process shifts; (d) Rapid CH4 leak repair and agricultural nutrient/manure optimization; (e) Protecting primary forests, peatlands, and mangroves (natural carbon sinks cannot substitute for fossil cuts). " +
      "Adaptation: Early-warning weather radar, heat-resilient urban green canopy/cool roofs, coastal wetland restoration, drought-tolerant crops.",
    keywords: [
      "climate impacts",
      "coral bleaching",
      "agriculture",
      "water stress",
      "mitigation",
      "decarbonization",
      "renewable energy",
      "methane reduction",
      "adaptation",
      "carbon budget",
    ],
    equations: [
      {
        formula: "DeltaT_peak ≈ TCRE * Sum(E_CO2)",
        variables: "TCRE ≈ 1.65 C per 1000 PgC (or ~0.45 C per 1000 GtCO2) Transient Climate Response to Cumulative CO2 Emissions",
        assumptions: "Near-linear proportionality between cumulative net CO2 emissions and peak global warming (IPCC AR6 ~1.0–2.3 C per 1000 PgC likely range).",
      },
    ],
    sourceOrganization: "IPCC AR6 WGII & WGIII / NASA Climate",
    sourceUrl: "https://www.ipcc.ch/",
    publishedDate: "2022-04-04",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "IPCC Attribution / U.S. Government Public Domain",
    gradeLevel: "beginner",
    version: "1.0.0",
    status: "active",
    accessScope: "public_curated",
  },
];
