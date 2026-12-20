# COSMOS Space & Astronomy Coverage

## Covered Space Science & Astronomy Domains (`src/server/knowledgeBase/spaceDocs.ts`)
1. **Solar Physics & Activity**: Proton-proton chain, photosphere/chromosphere/corona structure, differential rotation, Babcock dynamo, 11-year Schwabe sunspot cycle, active regions, X-class flares, coronal mass ejections (CMEs), and Parker spiral solar wind.
2. **Space Weather & Geomagnetism**: Substorms, Dungey cycle magnetic reconnection, geomagnetic indices (Kp 0–9, Dst, G1–G5, R1–R5, S1–S5 scales), aurora oval dynamics, thermospheric drag on satellites, GNSS scintillation, and geomagnetically induced currents (GICs).
3. **Near-Earth Objects & Planetary Defense**: Keplerian orbital elements, Apollo/Amor/Aten/Atira orbit classes, H-magnitude albedo-dependent diameter estimates, Torino/Palermo scales, PHA geometry criteria (MOID ≤ 0.05 AU, H ≤ 22) vs impact probability, and kinetic deflection (DART).
4. **Exoplanet Discovery & Characterization**: Radial velocity Doppler wobble, transit photometry ($\Delta F \approx (R_p/R_\star)^2$), transit timing variations, direct imaging coronagraphy, microlensing, transmission spectroscopy, and equilibrium temperature vs atmospheric greenhouse uncertainty.
5. **Planetary Systems & Comparative Planetology**: Terrestrial vs gas/ice giant formation, frost line, dwarf planets, tidal heating (Io/Europa/Enceladus), ring Roche limits, and planetary atmospheres.
6. **Stars, Stellar Evolution & Supernovae**: Hertzsprung–Russell diagram, hydrostatic equilibrium, nuclear burning stages, Chandrasekhar limit ($1.4\,M_\odot$), white dwarfs, planetary nebulae, neutron stars, pulsars, and Type Ia vs core-collapse supernovae.
7. **Compact Objects & High-Energy Astrophysics**: Schwarzschild radius ($r_s = 2GM/c^2$), Kerr spin, accretion disks, relativistic jets, gravitational waves ($LIGO/Virgo$ strain), and tidal disruption events.
8. **Galaxies, Dark Matter & Large-Scale Structure**: Hubble–de Vaucouleurs morphologies, flat rotation curves, NFW dark matter halos, baryon acoustic oscillations (BAO), galaxy clusters, and gravitational lensing.
9. **Cosmology & Fundamental Physics**: Friedmann expansion, Hubble tension ($H_0$ from CMB vs distance ladder), CMB anisotropies, Big Bang nucleosynthesis, accelerated expansion / $\Lambda$CDM, and gravitational redshift.
10. **Astrobiology & Habitability**: Conservative vs optimistic circumstellar habitable zones, biosignature disequilibrium pairs vs abiotic false positives, extremophiles, and evidence standards prohibiting unverified life claims.

## Cross-Disciplinary Integration (`crossDisciplinaryDocs.ts`)
- Solar wind coupling to Earth's magnetosphere and radiation belts.
- Earth observation satellites (CERES, GRACE-FO, Sentinel, Landsat, GIBS) and solar-vs-greenhouse attribution.
- Live backend feeds wired to Space Lab: NOAA SWPC Kp & Solar Wind, NASA DONKI (FLR/CME/GST), NASA JPL NeoWs, Caltech IPAC Exoplanet Archive (`pscomppars`), and NASA APOD.
