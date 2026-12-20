import type { KnowledgeDocument } from "./types.ts";

/**
 * Curated Cross-Disciplinary Knowledge Docs connecting Climate, Earth, Solar Physics & Planetary Science (Part 2).
 */
export const CROSS_DISCIPLINARY_DOCS: KnowledgeDocument[] = [
  {
    id: "cross-solar-vs-ghg",
    title: "Solar Irradiance Cycles vs Modern Anthropogenic Global Warming",
    subject: "Cross-Disciplinary",
    topic: "Solar Activity, Energy Balance & Climate Attribution",
    category: "Climate fundamentals",
    explanation:
      "Total Solar Irradiance (TSI ≈ 1361 W/m^2) varies by only ~0.1% (~1–1.4 W/m^2 top-of-atmosphere peak-to-trough, ~0.17–0.25 W/m^2 global spherical mean) across the 11-year solar cycle and has shown no upward trend since satellite radiometry began in 1978. Therefore, solar variability CANNOT explain modern multi-decade global warming.",
    detailedContent:
      "Physical Mechanism & Vertical Fingerprint: Because incoming solar irradiance is centered at visible wavelengths (which penetrate both stratosphere and troposphere), increased solar brightness heats BOTH Earth's troposphere and stratosphere together. " +
      "In contrast, rising greenhouse gases (CO2, CH4, N2O) trap infrared heat near the surface while increasing radiative infrared emission to space from the upper atmosphere—causing simultaneous TROPOSPHERIC WARMING and STRATOSPHERIC COOLING. " +
      "Satellite TSI composites (ACRIM, PMOD, SORCE/TIM, TSIS-1) confirm flat-to-slightly-declining solar irradiance since ~1980 even as global surface temperatures (NASA GISTEMP v4) and ocean heat content rose sharply. " +
      "Scientific Precision: Always distinguish correlation from causal physical mechanism; short-term 11-year solar cycles modulate global mean temperature by at most ~0.05–0.1 C, small compared to observed >+1.1 C post-industrial warming.",
    keywords: [
      "solar irradiance",
      "tsi",
      "solar cycle",
      "global warming",
      "attribution",
      "stratospheric cooling",
      "solar activity vs climate",
      "correlation vs causation",
      "energy balance",
    ],
    equations: [
      {
        formula: "DeltaF_solar = (Delta_TSI * (1 - alpha)) / 4 ≈ (1.3 * 0.70) / 4 ≈ 0.23 W/m^2",
        variables: "Delta_TSI = peak-to-trough solar cycle ~1.3 W/m^2; Bond albedo alpha ≈ 0.30",
        assumptions: "Global spherical geometry & fixed cloud/surface albedo over the 11-year Schwabe cycle—an order of magnitude smaller than anthropogenic net radiative forcing (>+2.7 W/m^2).",
      },
    ],
    sourceOrganization: "NASA Climate / NASA Heliophysics / IPCC AR6",
    sourceUrl: "https://science.nasa.gov/climate-change/causes/",
    publishedDate: "2024-02-01",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "U.S. Government Public Domain (NASA)",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    crossLinks: ["clim-fund-energy-balance", "clim-paleo-attribution-tipping", "space-solar-physics"],
    accessScope: "public_curated",
  },
  {
    id: "cross-venus-earth-mars",
    title: "Comparative Planetary Climates: Runaway Venus, Temperate Earth & Arid Mars",
    subject: "Cross-Disciplinary",
    topic: "Comparative Planetary Atmospheres & Habitability",
    category: "Planetary science",
    explanation:
      "Venus (~464 C, 92 bar CO2), Earth (~15 C, 1 bar N2/O2 + trace CO2/H2O), and Mars (~-63 C, ~0.006 bar CO2) demonstrate how solar distance, magnetic protection, planetary gravity, volatile inventories, and carbon-silicate feedbacks govern climate evolution.",
    detailedContent:
      "Venus Runaway Greenhouse: Closer to the Sun (~0.72 AU), higher early solar flux drove moist-greenhouse H2O evaporation; water vapor amplified warming until surface oceans boiled off, ultraviolet photodissociation split H2O, and hydrogen escaped to space—leaving a ~96.5% CO2 atmosphere (~92 bar) warmer than Mercury despite high sulfuric cloud albedo (~0.76). " +
      "Mars Atmospheric Loss: Smaller mass (~0.107 M_earth) cooled its core early, shutting down a sustained global intrinsic dipole dynamo ~3.7–4.1 Gyr ago; solar wind sputtering and ion pickup (observed by NASA MAVEN) stripped much of its thicker primordial atmosphere, leaving dry river deltas and a cold thin ~6 mbar CO2 blanket. " +
      "Earth Goldilocks Buffering: At 1 AU with plate tectonics, liquid oceans, carbonate-silicate weathering thermostat, and a strong geodynamo, Earth maintains habitable surface liquid water.",
    keywords: [
      "venus greenhouse",
      "runaway greenhouse",
      "mars atmosphere loss",
      "comparative planetology",
      "maven",
      "carbonate silicate cycle",
      "planetary climate",
      "habitability",
    ],
    equations: [
      {
        formula: "T_surf = T_eq + DeltaT_greenhouse  (Venus: ~230 K + 505 K ≈ 735 K)",
        variables: "Venus high cloud albedo (~0.76) actually lowers bare T_eq below Earth's, proving extreme greenhouse optical depth drives the ~464 C surface.",
        assumptions: "Radiative-convective optically thick infrared trapping in lower Venusian atmosphere.",
      },
    ],
    sourceOrganization: "NASA Planetary Science / MAVEN / NASA Climate",
    sourceUrl: "https://science.nasa.gov/venus/",
    publishedDate: "2024-04-01",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "U.S. Government Public Domain (NASA)",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    crossLinks: ["space-exoplanets-astrobiology", "clim-ghg-aerosols"],
    accessScope: "public_curated",
  },
  {
    id: "cross-magnetosphere-protection",
    title: "Planetary Magnetosphere, Atmosphere & Protection from Solar Wind",
    subject: "Cross-Disciplinary",
    topic: "Magnetosphere–Atmosphere–Heliosphere Coupling",
    category: "Space weather",
    explanation:
      "Earth's intrinsic dipolar magnetic field deflects high-speed solar wind plasma ~10 Earth radii upstream at the bow shock and magnetopause, while our dense nitrogen-oxygen atmosphere absorbs harmful X-rays, extreme UV, and secondary cosmic-ray particle showers before they reach the surface.",
    detailedContent:
      "Magnetosphere Mechanics: Earth's outer-core liquid iron convection sustains a ~25–65 microtesla magnetic field; solar wind dynamic pressure (rho * v^2) balances magnetic pressure (B^2 / (2*mu_0)) at the magnetopause standoff distance. " +
      "Atmosphere vs Magnetosphere Nuance: A common misconception claims only a magnetic field keeps any atmosphere—Venus lacks an intrinsic dynamo yet holds a 92-bar atmosphere due to higher gravity (~8.87 m/s^2) and heavy CO2 molecular mass—though magnetospheric shielding strongly reduces light-ion polar/non-thermal sputtering escape as seen on low-gravity Mars. " +
      "Cosmic Rays & Radiocarbon: Solar magnetic activity during solar maximum strengthens the heliospheric magnetic field, slightly reducing galactic cosmic-ray flux (Forbush/11-yr modulation) and altering atmospheric cosmogenic 14C/10Be production recorded in tree rings and ice cores.",
    keywords: [
      "magnetosphere",
      "solar wind",
      "atmospheric escape",
      "cosmic rays",
      "ionosphere",
      "magnetopause",
      "mars",
      "earth magnetic field",
      "radiation shielding",
    ],
    equations: [
      {
        formula: "rho_sw * v_sw^2 = B_mp^2 / (2 * mu_0)",
        variables: "Solar wind ram pressure balances geomagnetic pressure at subsolar magnetopause (~10 R_earth typical; compresses toward ~6 R_earth during extreme CMEs)",
        assumptions: "Magnetohydrodynamic pressure balance along Earth-Sun stagnation streamline.",
      },
    ],
    sourceOrganization: "NASA Heliophysics / NOAA SWPC",
    sourceUrl: "https://science.nasa.gov/heliophysics/",
    publishedDate: "2024-03-01",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "U.S. Government Public Domain (NASA / NOAA)",
    gradeLevel: "intermediate",
    version: "1.0.0",
    status: "active",
    crossLinks: ["space-weather-ionosphere", "cross-venus-earth-mars"],
    accessScope: "public_curated",
  },
  {
    id: "cross-earth-observation-satellites",
    title: "Space-Based Earth Observation Systems & Correlation vs Causation",
    subject: "Cross-Disciplinary",
    topic: "Satellite Earth Monitoring & Scientific Causal Reasoning",
    category: "Earth science",
    explanation:
      "Earth-observing satellites (MODIS, VIIRS, GPM/IMERG, CERES, GRACE-FO, Sentinel-6, DSCOVR at L1) measure global energy imbalance, cloud cover, land surface temperature, precipitation, ice mass, and vegetation from space. Interpreting their datasets requires distinguishing statistical correlation from verified physical mechanisms and causation.",
    detailedContent:
      "Orbital Viewpoints: Low-Earth Orbit (LEO ~400–850 km) sun-synchronous satellites capture ~250 m–1 km global daily mosaics (NASA GIBS MODIS/VIIRS), whereas geostationary (GEO ~35,786 km, GOES/Meteosat) watch continuous storm evolution, and L1 (~1.5 million km sunward, DSCOVR EPIC/PlasMag) simultaneously monitors incoming solar wind AND Earth's full sunlit disk albedo. " +
      "Correlation vs Causation Standard: Two climate or astronomical time series may rise together (positive Pearson r) without one causing the other—for instance, sunspot counts over a single rising 5-year half-cycle correlate spuriously with short-term weather trends. " +
      "COSMOS enforces establishing causality only through controlled physical mechanisms, independent counterfactual fingerprints, multi-cycle coverage, and uncertainty bounds.",
    keywords: [
      "earth observation",
      "satellites",
      "gibs",
      "modis",
      "viirs",
      "ceres",
      "grace",
      "correlation vs causation",
      "pearson r",
      "scientific method",
      "dscovr",
    ],
    equations: [
      {
        formula: "r = Sum((x_i - x_bar)*(y_i - y_bar)) / sqrt(Sum(x_i - x_bar)^2 * Sum(y_i - y_bar)^2)",
        variables: "Pearson sample correlation coefficient r in [-1, +1]; measures linear co-variation ONLY, never proves causation",
        assumptions: "Sensitive to non-stationarity, shared secular trends, and outliers; time-series require detrending and physical attribution.",
      },
    ],
    sourceOrganization: "NASA Earthdata GIBS / EOSDIS",
    sourceUrl: "https://www.earthdata.nasa.gov/",
    publishedDate: "2024-07-01",
    accessDate: "2026-12-19",
    lastVerifiedDate: "2026-12-19",
    license: "U.S. Government Public Domain (NASA EOSDIS)",
    gradeLevel: "beginner",
    version: "1.0.0",
    status: "active",
    crossLinks: ["clim-mod-scenarios", "space-missions-telescopes"],
    accessScope: "public_curated",
  },
];
