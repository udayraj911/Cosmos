import type { ReadingLevel } from '../types/science';
import type { VisualModelId } from '../components/ConceptVisualizer';

export type ScienceDiscipline =
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'Earth and Environment'
  | 'Mathematics'
  | 'Astronomy';

export interface LibraryEquation {
  label: string;
  expression: string;
  meaning: string;
}

export interface LibraryReference {
  title: string;
  publisher: string;
  url: string;
}

export interface LibraryEntry {
  id: string;
  title: string;
  subtopic: string;
  discipline: ScienceDiscipline;
  level: ReadingLevel;
  simpleExplanation: string;
  detailedExplanation: string;
  importantConcepts: string[];
  equations: LibraryEquation[];
  realWorldApplications: string;
  visualModelId?: VisualModelId;
  targetView: 'earth-lab' | 'space-lab' | 'data-studio' | 'explorer';
  targetLabel: string;
  references: LibraryReference[];
  followUpQuestions: string[];
}

export const SCIENCE_DISCIPLINES: ScienceDiscipline[] = [
  'Physics',
  'Chemistry',
  'Biology',
  'Earth and Environment',
  'Mathematics',
  'Astronomy',
];

export const SCIENCE_LIBRARY_ENTRIES: LibraryEntry[] = [
  // ===================== PHYSICS (8) =====================
  {
    id: 'phys-mechanics',
    title: 'Classical Mechanics & Newton’s Laws',
    subtopic: 'Mechanics',
    discipline: 'Physics',
    level: 'high',
    simpleExplanation: 'Mechanics studies how forces cause objects to stay still, speed up, slow down, or curve in their paths.',
    detailedExplanation: 'Newtonian mechanics links mass, net force, and acceleration (F = ma) alongside conservation of momentum and mechanical energy to predict motion from falling objects to planetary orbits.',
    importantConcepts: ['Inertia', 'Net force & acceleration', 'Conservation of momentum', 'Kinetic & potential energy', 'Torque'],
    equations: [
      { label: 'Newton’s Second Law', expression: 'F_net = m · a', meaning: 'Net force (N) equals mass (kg) times acceleration (m/s²).' },
      { label: 'Kepler’s Third Law', expression: 'T² = (4π² / GM) · a³', meaning: 'Orbital period squared is proportional to semi-major axis cubed.' },
    ],
    realWorldApplications: 'Spacecraft trajectory design, bridge engineering, vehicle safety crumple zones, and satellite orbit maintenance.',
    visualModelId: 'kepler',
    targetView: 'explorer',
    targetLabel: 'Open 3D Universe Explorer',
    references: [
      { title: 'University Physics Vol. 1', publisher: 'OpenStax', url: 'https://openstax.org/details/books/university-physics-volume-1' },
      { title: 'Basics of Space Flight', publisher: 'NASA JPL', url: 'https://science.nasa.gov/learn/basics-of-space-flight/' },
    ],
    followUpQuestions: ['How does conservation of momentum explain rocket propulsion?', 'Why do astronauts appear weightless in orbit?'],
  },
  {
    id: 'phys-electromagnetism',
    title: 'Electromagnetism & Maxwell’s Framework',
    subtopic: 'Electromagnetism',
    discipline: 'Physics',
    level: 'high',
    simpleExplanation: 'Moving electric charges create magnetic fields, and changing magnetic fields generate electric currents.',
    detailedExplanation: 'Maxwell’s equations unify electricity and magnetism, showing that oscillating electric and magnetic fields propagate through vacuum as electromagnetic waves at the speed of light c.',
    importantConcepts: ['Electric potential', 'Ohm’s law', 'Magnetic induction', 'Faraday’s law', 'Electromagnetic waves'],
    equations: [
      { label: 'Ohm’s Law', expression: 'V = I · R', meaning: 'Voltage (V) equals current (A) times resistance (Ω).' },
      { label: 'Wave Speed', expression: 'c = λ · f', meaning: 'Speed of light equals wavelength times frequency.' },
    ],
    realWorldApplications: 'Electric motors, power grids, radio astronomy telescopes, MRI scanners, and solar weather magnetometers.',
    visualModelId: 'ohms_law',
    targetView: 'space-lab',
    targetLabel: 'Inspect Geomagnetic Field in Space Lab',
    references: [
      { title: 'University Physics Vol. 2', publisher: 'OpenStax', url: 'https://openstax.org/details/books/university-physics-volume-2' },
    ],
    followUpQuestions: ['How do solar storms induce currents in Earth’s power grids?', 'What determines whether a material is a conductor or insulator?'],
  },
  {
    id: 'phys-optics',
    title: 'Optics, Refraction & Spectroscopy',
    subtopic: 'Optics',
    discipline: 'Physics',
    level: 'middle',
    simpleExplanation: 'Optics explains how light bounces off mirrors, bends through glass and water, and splits into colors.',
    detailedExplanation: 'Light changes phase speed when moving between materials of different refractive indices, bending according to Snell’s law. Diffraction gratings separate wavelengths so astronomers can measure chemical elements remotely.',
    importantConcepts: ['Reflection', 'Refraction', 'Snell’s law', 'Diffraction', 'Focal length'],
    equations: [
      { label: 'Snell’s Law', expression: 'n₁ · sin(θ₁) = n₂ · sin(θ₂)', meaning: 'Relates incidence and refraction angles across two media.' },
    ],
    realWorldApplications: 'Eyeglasses, camera lenses, fiber-optic internet cables, JWST mirror optics, and atmospheric spectroscopy.',
    visualModelId: 'snell',
    targetView: 'space-lab',
    targetLabel: 'View Astronomy Photo in Space Lab',
    references: [
      { title: 'Geometric Optics', publisher: 'OpenStax', url: 'https://openstax.org/details/books/university-physics-volume-3' },
    ],
    followUpQuestions: ['Why does a straw appear bent in a glass of water?', 'How do telescopes focus faint starlight?'],
  },
  {
    id: 'phys-thermodynamics',
    title: 'Thermodynamics & Heat Transfer',
    subtopic: 'Thermodynamics',
    discipline: 'Physics',
    level: 'high',
    simpleExplanation: 'Thermodynamics tracks how energy moves as heat and work—and why heat naturally flows from hot to cold.',
    detailedExplanation: 'The four laws of thermodynamics establish conservation of energy (First Law) and the increase of total entropy in spontaneous processes (Second Law).',
    importantConcepts: ['Temperature vs. heat', 'Entropy', 'Specific heat capacity', 'Conduction, convection, radiation', 'Carnot efficiency'],
    equations: [
      { label: 'First Law', expression: 'ΔU = Q − W', meaning: 'Internal energy change equals heat added minus work done by the system.' },
      { label: 'Stefan-Boltzmann Law', expression: 'j* = σ · T⁴', meaning: 'Radiated flux of a blackbody grows with the fourth power of temperature.' },
    ],
    realWorldApplications: 'Engines, refrigerators, power plants, Earth’s planetary energy balance, and stellar surface temperature measurements.',
    targetView: 'earth-lab',
    targetLabel: 'Explore Earth Energy & Temperature',
    references: [
      { title: 'Thermodynamics', publisher: 'MIT OpenCourseWare', url: 'https://ocw.mit.edu/' },
      { title: 'NIST Reference on Constants', publisher: 'NIST', url: 'https://physics.nist.gov/cuu/Constants/' },
    ],
    followUpQuestions: ['Why can’t a heat engine ever be 100% efficient?', 'How does Stefan-Boltzmann law help measure star temperatures?'],
  },
  {
    id: 'phys-quantum',
    title: 'Quantum Physics & Quantized Energy',
    subtopic: 'Quantum physics',
    discipline: 'Physics',
    level: 'undergraduate',
    simpleExplanation: 'At atomic scales, light and matter come in tiny discrete packets and behave like probability waves.',
    detailedExplanation: 'Quantum mechanics replaces deterministic trajectories with wavefunctions whose squared amplitude gives measurement probability. Atomic electrons occupy discrete energy levels, producing sharp spectral lines.',
    importantConcepts: ['Wave-particle duality', 'Photon energy', 'Uncertainty principle', 'Superposition', 'Quantum tunneling'],
    equations: [
      { label: 'Photon Energy', expression: 'E = h · f = hc / λ', meaning: 'Relates photon energy to frequency f and wavelength λ.' },
      { label: 'Heisenberg Principle', expression: 'Δx · Δp ≥ ħ / 2', meaning: 'Fundamental trade-off between position and momentum precision.' },
    ],
    realWorldApplications: 'Transistors, LEDs, solar cells, atomic clocks for GPS, lasers, and stellar hydrogen fusion via tunneling.',
    targetView: 'space-lab',
    targetLabel: 'Explore Solar Physics in Space Lab',
    references: [
      { title: 'Quantum Mechanics', publisher: 'OpenStax', url: 'https://openstax.org/details/books/university-physics-volume-3' },
    ],
    followUpQuestions: ['How does quantum tunneling allow the Sun to shine?', 'What is the difference between an orbit and an atomic orbital?'],
  },
  {
    id: 'phys-relativity',
    title: 'Special & General Relativity',
    subtopic: 'Relativity',
    discipline: 'Physics',
    level: 'undergraduate',
    simpleExplanation: 'Einstein showed that space and time depend on motion and gravity—fast-moving clocks tick slower, and mass curves spacetime.',
    detailedExplanation: 'Special relativity enforces a constant vacuum speed of light for all inertial observers, yielding time dilation and E = mc². General relativity models gravity as spacetime curvature.',
    importantConcepts: ['Invariant speed of light', 'Time dilation', 'Mass-energy equivalence', 'Spacetime curvature', 'Gravitational lensing'],
    equations: [
      { label: 'Mass-Energy Equivalence', expression: 'E = m · c²', meaning: 'Rest mass m corresponds to enormous rest energy E.' },
      { label: 'Lorentz Factor', expression: 'γ = 1 / √(1 − v²/c²)', meaning: 'Scales time dilation and length contraction at relativistic speeds.' },
    ],
    realWorldApplications: 'GPS satellites must correct both special and general relativistic clock drift (~38 microseconds/day), plus gravitational wave astronomy.',
    targetView: 'explorer',
    targetLabel: 'View Black Holes in 3D Explorer',
    references: [
      { title: 'Einstein’s General Relativity', publisher: 'NASA Science', url: 'https://science.nasa.gov/universe/black-holes/' },
    ],
    followUpQuestions: ['Why do GPS satellites need relativistic time corrections?', 'How does gravitational lensing reveal dark matter?'],
  },
  {
    id: 'phys-particle',
    title: 'Particle Physics & the Standard Model',
    subtopic: 'Particle physics',
    discipline: 'Physics',
    level: 'undergraduate',
    simpleExplanation: 'Everything visible in the universe is built from fundamental particles like quarks and electrons held together by force carriers.',
    detailedExplanation: 'The Standard Model classifies matter fermions (quarks and leptons), force-carrying gauge bosons (photons, gluons, W/Z bosons), and the Higgs boson responsible for elementary particle masses.',
    importantConcepts: ['Quarks & leptons', 'Fundamental forces', 'Antimatter', 'Higgs mechanism', 'Cosmic rays'],
    equations: [
      { label: 'Natural Units Energy', expression: 'E² = (pc)² + (mc²)²', meaning: 'Full relativistic energy-momentum relation used in particle accelerators.' },
    ],
    realWorldApplications: 'PET medical imaging (positron emission), proton therapy for cancer, high-energy detector electronics, and cosmic ray studies.',
    targetView: 'space-lab',
    targetLabel: 'Check Solar Particles in Space Lab',
    references: [
      { title: 'The Standard Model', publisher: 'CERN', url: 'https://home.cern/science/physics/standard-model' },
    ],
    followUpQuestions: ['What particles make up a proton and a neutron?', 'How do particle physicists detect neutrinos?'],
  },
  {
    id: 'phys-astrophysics',
    title: 'Astrophysics & Stellar Structure',
    subtopic: 'Astrophysics',
    discipline: 'Physics',
    level: 'high',
    simpleExplanation: 'Astrophysics applies laboratory physics—gravity, nuclear fusion, light, and plasma—to explain stars, planets, and galaxies.',
    detailedExplanation: 'Main-sequence stars balance inward gravitational collapse against outward thermal and radiation pressure generated by hydrogen fusion in their cores (hydrostatic equilibrium).',
    importantConcepts: ['Hydrostatic equilibrium', 'Luminosity & flux', 'Inverse-square law', 'Nuclear fusion', 'Spectroscopy'],
    equations: [
      { label: 'Inverse-Square Flux', expression: 'F = L / (4π · d²)', meaning: 'Observed brightness decreases with distance squared.' },
    ],
    realWorldApplications: 'Measuring distances across the universe, predicting solar storms, and modeling exoplanet equilibrium temperatures.',
    targetView: 'space-lab',
    targetLabel: 'Inspect Host Star Data in Space Lab',
    references: [
      { title: 'Imagine the Universe!', publisher: 'NASA Goddard', url: 'https://imagine.gsfc.nasa.gov/' },
    ],
    followUpQuestions: ['How do astronomers calculate a star’s temperature from its color?', 'What keeps a star from collapsing under its own gravity?'],
  },

  // ===================== CHEMISTRY (7) =====================
  {
    id: 'chem-atomic',
    title: 'Atomic Structure & the Periodic Table',
    subtopic: 'Atomic structure',
    discipline: 'Chemistry',
    level: 'middle',
    simpleExplanation: 'Atoms consist of a tiny dense nucleus of protons and neutrons surrounded by electrons arranged in energy shells.',
    detailedExplanation: 'Atomic number Z defines the chemical element. Repeating patterns of valence electron configuration organize the periodic table into groups with similar chemical reactivity.',
    importantConcepts: ['Protons, neutrons, electrons', 'Isotopes', 'Valence electrons', 'Electronegativity', 'Ionization energy'],
    equations: [
      { label: 'Mass Number', expression: 'A = Z + N', meaning: 'Total nucleons equal protons Z plus neutrons N.' },
    ],
    realWorldApplications: 'Radiocarbon dating of ancient fossils, medical isotopes, semiconductor doping (silicon), and flame/spectral identification.',
    visualModelId: 'half_life',
    targetView: 'data-studio',
    targetLabel: 'Analyze Decay Curves in Data Studio',
    references: [
      { title: 'Chemistry 2e', publisher: 'OpenStax', url: 'https://openstax.org/details/books/chemistry-2e' },
      { title: 'Atomic Spectra Database', publisher: 'NIST', url: 'https://www.nist.gov/pml/atomic-spectra-database' },
    ],
    followUpQuestions: ['What makes isotopes of the same element behave differently?', 'Why are noble gases generally unreactive?'],
  },
  {
    id: 'chem-bonding',
    title: 'Chemical Bonding & Molecular Geometry',
    subtopic: 'Chemical bonding',
    discipline: 'Chemistry',
    level: 'high',
    simpleExplanation: 'Atoms stick together by sharing electrons (covalent), transferring electrons (ionic), or pooling electrons (metallic).',
    detailedExplanation: 'Bond polarity depends on electronegativity differences. VSEPR theory predicts 3D molecular shape, which strongly influences solubility, boiling point, and infrared absorption (like CO₂ and H₂O).',
    importantConcepts: ['Ionic vs. covalent bonds', 'Hydrogen bonding', 'Polarity', 'VSEPR geometry', 'Intermolecular forces'],
    equations: [
      { label: 'Dipole Moment', expression: 'μ = q · d', meaning: 'Charge separation times bond distance.' },
    ],
    realWorldApplications: 'Water’s unusually high heat capacity, DNA base-pairing via hydrogen bonds, polymer strength, and greenhouse gas absorption.',
    targetView: 'earth-lab',
    targetLabel: 'Inspect CO₂ Levels in Earth Lab',
    references: [
      { title: 'Chemical Bonding', publisher: 'OpenStax Chemistry 2e', url: 'https://openstax.org/details/books/chemistry-2e' },
    ],
    followUpQuestions: ['Why does ice float on liquid water?', 'Why does CO₂ absorb infrared light while N₂ and O₂ mostly do not?'],
  },
  {
    id: 'chem-organic',
    title: 'Organic Chemistry & Carbon Frameworks',
    subtopic: 'Organic chemistry',
    discipline: 'Chemistry',
    level: 'high',
    simpleExplanation: 'Organic chemistry focuses on carbon-based molecules, which form chains, rings, and functional groups essential to life.',
    detailedExplanation: 'Carbon’s four valence bonds allow diverse stable structures including alkanes, alcohols, carboxylic acids, carbohydrates, lipids, amino acids, and nucleic acids.',
    importantConcepts: ['Functional groups', 'Isomers', 'Hydrocarbons', 'Polymers', 'Combustion'],
    equations: [
      { label: 'Methane Combustion', expression: 'CH₄ + 2O₂ → CO₂ + 2H₂O', meaning: 'Complete oxidation of methane releases energy, CO₂, and water.' },
    ],
    realWorldApplications: 'Pharmaceuticals, biodegradable plastics, fuels, agriculture, and prebiotic astrobiology studies of meteorites.',
    targetView: 'earth-lab',
    targetLabel: 'View Atmospheric CO₂ Trends',
    references: [
      { title: 'Organic Chemistry', publisher: 'OpenStax', url: 'https://openstax.org/details/books/organic-chemistry' },
    ],
    followUpQuestions: ['Why is carbon uniquely suited to build complex biomolecules?', 'How do structural isomers differ in properties?'],
  },
  {
    id: 'chem-inorganic',
    title: 'Inorganic Chemistry & Minerals',
    subtopic: 'Inorganic chemistry',
    discipline: 'Chemistry',
    level: 'high',
    simpleExplanation: 'Inorganic chemistry studies metals, salts, silicates, minerals, and gases that make up rocks, planetary cores, and atmospheres.',
    detailedExplanation: 'Transition metal coordination complexes explain pigment colors, industrial catalysts, and oxygen transport in hemoglobin.',
    importantConcepts: ['Coordination complexes', 'Crystal lattices', 'Silicate minerals', 'Oxidation states', 'Catalysts'],
    equations: [
      { label: 'Rusting (Iron Oxidation)', expression: '4Fe + 3O₂ + xH₂O → 2Fe₂O₃·xH₂O', meaning: 'Slow oxidation responsible for Mars’ reddish iron oxide dust.' },
    ],
    realWorldApplications: 'Catalytic converters, stainless steel alloys, battery cathodes, ceramics, and planetary geology.',
    targetView: 'explorer',
    targetLabel: 'Compare Rocky Planets in Explorer',
    references: [
      { title: 'Periodic Table & Inorganic Data', publisher: 'NIST WebBook', url: 'https://webbook.nist.gov/chemistry/' },
    ],
    followUpQuestions: ['Why is Mars red while Earth looks blue?', 'How do catalysts lower activation energy?'],
  },
  {
    id: 'chem-physical',
    title: 'Physical Chemistry, Gas Laws & Acid-Base Balance',
    subtopic: 'Physical chemistry',
    discipline: 'Chemistry',
    level: 'undergraduate',
    simpleExplanation: 'Physical chemistry combines physics and chemistry to describe how pressure, temperature, acidity, and energy govern matter.',
    detailedExplanation: 'Equations of state such as the ideal gas law link pressure, volume, and temperature, while chemical thermodynamics determines reaction spontaneity via Gibbs free energy.',
    importantConcepts: ['Ideal gas law', 'Enthalpy & Gibbs energy', 'Chemical equilibrium', 'pH & buffers', 'Reaction kinetics'],
    equations: [
      { label: 'Ideal Gas Law', expression: 'P · V = n · R · T', meaning: 'Links gas pressure, volume, moles, and Kelvin temperature.' },
      { label: 'Ocean Carbonate Buffer', expression: 'CO₂ + H₂O ⇌ H₂CO₃ ⇌ H⁺ + HCO₃⁻', meaning: 'Dissolved CO₂ lowers seawater pH.' },
    ],
    realWorldApplications: 'Ocean acidification monitoring, atmospheric pressure modeling, refrigeration cycles, and industrial reactor design.',
    visualModelId: 'ph_scale',
    targetView: 'earth-lab',
    targetLabel: 'Connect to CO₂ Data in Earth Lab',
    references: [
      { title: 'Ocean Acidification', publisher: 'NOAA', url: 'https://www.noaa.gov/education/resource-collections/ocean-coasts/ocean-acidification' },
    ],
    followUpQuestions: ['How does rising atmospheric CO₂ lower ocean pH?', 'What does a negative Gibbs free energy ΔG tell us?'],
  },
  {
    id: 'chem-reactions',
    title: 'Chemical Reactions & Stoichiometry',
    subtopic: 'Chemical reactions',
    discipline: 'Chemistry',
    level: 'middle',
    simpleExplanation: 'Chemical reactions rearrange atoms into new substances while conserving total mass—no atoms are created or destroyed.',
    detailedExplanation: 'Balanced equations express exact mole ratios between reactants and products. Reaction rates depend on concentration, temperature, surface area, and catalysts.',
    importantConcepts: ['Law of conservation of mass', 'Mole concept', 'Limiting reactant', 'Exothermic vs. endothermic', 'Activation energy'],
    equations: [
      { label: 'Photosynthesis Summary', expression: '6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂', meaning: 'Converts inorganic carbon and water into glucose and oxygen.' },
    ],
    realWorldApplications: 'Water purification, baking, medicine synthesis, combustion efficiency, and global carbon-cycle accounting.',
    targetView: 'data-studio',
    targetLabel: 'Model Linear Rates in Data Studio',
    references: [
      { title: 'Stoichiometry', publisher: 'Khan Academy', url: 'https://www.khanacademy.org/science/chemistry' },
    ],
    followUpQuestions: ['Why must chemical equations always be balanced?', 'How does temperature affect reaction rate?'],
  },
  {
    id: 'chem-electro',
    title: 'Electrochemistry & Batteries',
    subtopic: 'Electrochemistry',
    discipline: 'Chemistry',
    level: 'high',
    simpleExplanation: 'Electrochemistry converts between chemical energy and electrical energy by transferring electrons in redox reactions.',
    detailedExplanation: 'Galvanic cells drive electrons spontaneously from an oxidized anode to a reduced cathode; electrolytic cells use external electricity to drive non-spontaneous reactions like splitting water.',
    importantConcepts: ['Oxidation & reduction (redox)', 'Anode & cathode', 'Cell potential', 'Electrolysis', 'Corrosion prevention'],
    equations: [
      { label: 'Nernst Relationship (Conceptual)', expression: 'ΔG° = −n · F · E°_cell', meaning: 'Links standard cell voltage to Gibbs free energy.' },
    ],
    realWorldApplications: 'Lithium-ion batteries for phones and electric vehicles, solar-powered water electrolysis, and spacecraft fuel cells.',
    targetView: 'earth-lab',
    targetLabel: 'Inspect NASA Solar Irradiance',
    references: [
      { title: 'Electrochemistry', publisher: 'OpenStax Chemistry 2e', url: 'https://openstax.org/details/books/chemistry-2e' },
    ],
    followUpQuestions: ['What happens inside a lithium-ion battery when it charges?', 'How does corrosion relate to electrochemistry?'],
  },

  // ===================== BIOLOGY (6) =====================
  {
    id: 'bio-cell',
    title: 'Cell Biology & Cellular Energy',
    subtopic: 'Cell biology',
    discipline: 'Biology',
    level: 'middle',
    simpleExplanation: 'Every living organism is built from one or more cells—tiny membrane-bound units that process energy, nutrients, and information.',
    detailedExplanation: 'Prokaryotic cells lack a membrane-bound nucleus, whereas eukaryotic cells contain specialized organelles such as mitochondria (ATP respiration) and chloroplasts (photosynthesis in plants/algae).',
    importantConcepts: ['Cell membrane', 'Mitochondria & chloroplasts', 'ATP energy currency', 'Mitosis & meiosis', 'Homeostasis'],
    equations: [
      { label: 'Aerobic Respiration', expression: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + ATP', meaning: 'Extracts usable chemical energy from glucose.' },
    ],
    realWorldApplications: 'Antibiotics targeting bacterial cell walls, cancer research, vaccine development, and bioenergy studies.',
    targetView: 'earth-lab',
    targetLabel: 'Explore Vegetation (NDVI) on Globe',
    references: [
      { title: 'Biology 2e', publisher: 'OpenStax', url: 'https://openstax.org/details/books/biology-2e' },
    ],
    followUpQuestions: ['How do plant cells differ from animal cells?', 'Why are mitochondria called the powerhouse of the cell?'],
  },
  {
    id: 'bio-genetics',
    title: 'Genetics & Inheritance',
    subtopic: 'Genetics',
    discipline: 'Biology',
    level: 'high',
    simpleExplanation: 'Genetics explains how traits pass from parents to offspring through DNA sequences packaged into chromosomes.',
    detailedExplanation: 'Mendelian segregation, dominance, recombination, and polygenic interactions explain hereditary variation. Mutations introduce new alleles on which natural selection can act.',
    importantConcepts: ['DNA & chromosomes', 'Genes & alleles', 'Genotype vs. phenotype', 'Mutations', 'Punnett squares'],
    equations: [
      { label: 'Hardy-Weinberg Equilibrium', expression: 'p² + 2pq + q² = 1', meaning: 'Baseline allele frequency model in an ideal non-evolving population.' },
    ],
    realWorldApplications: 'Crop breeding, hereditary disease screening, conservation genetics, and forensic identification.',
    targetView: 'data-studio',
    targetLabel: 'Analyze Distribution Stats',
    references: [
      { title: 'Talking Glossary of Genomic Terms', publisher: 'NIH / NHGRI', url: 'https://www.genome.gov/genetics-glossary' },
    ],
    followUpQuestions: ['What is the difference between a dominant and a recessive allele?', 'Why do siblings inherit different combinations of traits?'],
  },
  {
    id: 'bio-evolution',
    title: 'Evolution & Natural Selection',
    subtopic: 'Evolution',
    discipline: 'Biology',
    level: 'high',
    simpleExplanation: 'Over generations, heritable traits that help organisms survive and reproduce become more common in a population.',
    detailedExplanation: 'Evolution integrates mutation, natural selection, genetic drift, and gene flow—supported independently by fossils, comparative anatomy, biogeography, and DNA sequencing.',
    importantConcepts: ['Natural selection', 'Variation & heritability', 'Adaptation', 'Speciation', 'Phylogenetic trees'],
    equations: [
      { label: 'Evolutionary Fitness', expression: 'Relative reproductive success', meaning: 'Traits raising surviving offspring share increase over generations.' },
    ],
    realWorldApplications: 'Tracking antibiotic resistance, seasonal influenza vaccine updates, biodiversity conservation, and agriculture.',
    targetView: 'earth-lab',
    targetLabel: 'Explore Earth Environmental Change',
    references: [
      { title: 'Understanding Evolution', publisher: 'UC Berkeley', url: 'https://evolution.berkeley.edu/' },
    ],
    followUpQuestions: ['How does antibiotic resistance demonstrate natural selection?', 'Why does evolution act on populations rather than individuals?'],
  },
  {
    id: 'bio-ecology',
    title: 'Ecology & Biosphere Interactions',
    subtopic: 'Ecology',
    discipline: 'Biology',
    level: 'middle',
    simpleExplanation: 'Ecology studies how living organisms interact with one another and with water, sunlight, soil, and climate.',
    detailedExplanation: 'Energy flows unidirectionally through food webs (losing heat at each trophic level), whereas chemical elements like carbon, nitrogen, and phosphorus recycle continuously.',
    importantConcepts: ['Food webs & trophic levels', 'Biomes', 'Carbon & nitrogen cycles', 'Carrying capacity', 'Keystone species'],
    equations: [
      { label: 'Trophic Energy Transfer', expression: '≈ 10% transferred per level', meaning: 'Most energy at each level is used in metabolism or lost as heat.' },
    ],
    realWorldApplications: 'Forest management, coral reef protection, fishery quotas, and satellite NDVI vegetation monitoring.',
    targetView: 'earth-lab',
    targetLabel: 'Inspect NASA NDVI Vegetation Layer',
    references: [
      { title: 'Earth Observatory — Biosphere', publisher: 'NASA', url: 'https://earthobservatory.nasa.gov/' },
    ],
    followUpQuestions: ['Why are there fewer top predators than plants in an ecosystem?', 'What is a keystone species?'],
  },
  {
    id: 'bio-molecular',
    title: 'Molecular Biology & Gene Expression',
    subtopic: 'Molecular biology',
    discipline: 'Biology',
    level: 'undergraduate',
    simpleExplanation: 'Cells copy instructions from DNA into RNA and translate that code into proteins that carry out almost every biological task.',
    detailedExplanation: 'The central dogma describes DNA replication, transcription to mRNA, and ribosomal translation into folded amino-acid polymers regulated by epigenetic and transcriptional controls.',
    importantConcepts: ['DNA double helix', 'Transcription & mRNA', 'Translation & ribosomes', 'Enzymes', 'Gene regulation'],
    equations: [
      { label: 'Information Flow', expression: 'DNA → mRNA → Protein', meaning: 'Triplet codons specify amino acids during translation.' },
    ],
    realWorldApplications: 'mRNA vaccines, CRISPR gene editing research, enzyme engineering, and diagnostic PCR testing.',
    targetView: 'data-studio',
    targetLabel: 'Analyze Scientific Data in Data Studio',
    references: [
      { title: 'Molecular Biology', publisher: 'NIH / NCBI Bookshelf', url: 'https://www.ncbi.nlm.nih.gov/books/' },
    ],
    followUpQuestions: ['How does an mRNA vaccine instruct cells to make a harmless viral protein?', 'What determines a protein’s 3D shape?'],
  },
  {
    id: 'bio-physiology',
    title: 'Human Physiology & Homeostasis',
    subtopic: 'Human physiology',
    discipline: 'Biology',
    level: 'high',
    simpleExplanation: 'Organ systems work together to keep body temperature, blood oxygen, pH, and hydration within safe operating limits.',
    detailedExplanation: 'Negative feedback loops regulate the nervous, endocrine, cardiovascular, respiratory, and renal systems to stabilize internal conditions despite external environmental stress.',
    importantConcepts: ['Negative feedback', 'Cardiorespiratory transport', 'Immune defense', 'Nervous signaling', 'Thermoregulation'],
    equations: [
      { label: 'Cardiac Output', expression: 'CO = HR × SV', meaning: 'Heart rate (beats/min) times stroke volume (L/beat).' },
    ],
    realWorldApplications: 'Spaceflight medicine (microgravity bone loss), heat-stress safety thresholds during heatwaves, and clinical diagnostics.',
    targetView: 'earth-lab',
    targetLabel: 'Check Heat Extremes in Earth Lab',
    references: [
      { title: 'Anatomy & Physiology 2e', publisher: 'OpenStax', url: 'https://openstax.org/details/books/anatomy-and-physiology-2e' },
    ],
    followUpQuestions: ['How does the human body adapt to microgravity in orbit?', 'Why is high humidity dangerous during extreme heat?'],
  },

  // ===================== EARTH AND ENVIRONMENT (6) =====================
  {
    id: 'env-climate-systems',
    title: 'Climate Systems & Radiative Forcing',
    subtopic: 'Climate systems',
    discipline: 'Earth and Environment',
    level: 'high',
    simpleExplanation: 'Earth’s climate is shaped by incoming sunlight, heat-trapping greenhouse gases, oceans, ice sheets, clouds, and land surfaces.',
    detailedExplanation: 'When greenhouse gas concentrations increase, Earth temporarily emits less infrared energy to space than it absorbs, causing a positive radiative imbalance that warms land and oceans until a new equilibrium is reached.',
    importantConcepts: ['Greenhouse effect', 'Albedo feedback', 'Global anomaly vs. local weather', 'Carbon cycle', 'Climate models'],
    equations: [
      { label: 'CO₂ Radiative Forcing', expression: 'ΔF ≈ 5.35 · ln(C / C₀) W/m²', meaning: 'Approximate forcing change relative to reference CO₂ C₀.' },
    ],
    realWorldApplications: 'Global temperature tracking (NASA GISS GISTEMP v4), drought planning, and CMIP6 climate pathway projections.',
    visualModelId: 'greenhouse_forcing',
    targetView: 'earth-lab',
    targetLabel: 'Open Global Anomaly in Earth Lab',
    references: [
      { title: 'AR6 Climate Change Reports', publisher: 'IPCC', url: 'https://www.ipcc.ch/assessment-report/ar6/' },
      { title: 'GISTEMP v4 Surface Temp', publisher: 'NASA GISS', url: 'https://data.giss.nasa.gov/gistemp/' },
    ],
    followUpQuestions: ['Why is ice-albedo feedback called a positive feedback loop?', 'How do global temperature anomalies differ from local forecasts?'],
  },
  {
    id: 'env-atmosphere',
    title: 'Atmosphere Composition & Layers',
    subtopic: 'Atmosphere',
    discipline: 'Earth and Environment',
    level: 'middle',
    simpleExplanation: 'Earth’s air is mostly nitrogen (78%) and oxygen (21%), plus tiny amounts of trace gases like argon, CO₂, and water vapor that drive weather and climate.',
    detailedExplanation: 'Thermal structure divides the atmosphere into troposphere (weather), stratosphere (ozone UV shield), mesosphere, thermosphere (auroras), and exosphere.',
    importantConcepts: ['Troposphere & stratosphere', 'Ozone layer', 'Barometric pressure', 'Water cycle', 'Greenhouse trace gases'],
    equations: [
      { label: 'Atmospheric Dry Composition', expression: '78.1% N₂ · 20.9% O₂ · 0.93% Ar · ~0.04% CO₂', meaning: 'Trace CO₂ strongly affects infrared energy balance.' },
    ],
    realWorldApplications: 'Aviation routing, weather forecasting, ozone hole recovery monitoring, and Mauna Loa CO₂ measurements.',
    targetView: 'earth-lab',
    targetLabel: 'Explore CO₂ Explorer in Earth Lab',
    references: [
      { title: 'Global Monitoring Laboratory', publisher: 'NOAA', url: 'https://gml.noaa.gov/ccgg/trends/' },
    ],
    followUpQuestions: ['Why is stratospheric ozone helpful while ground-level ozone is a pollutant?', 'Why does air pressure decrease with altitude?'],
  },
  {
    id: 'env-oceans',
    title: 'Oceans, Circulation & Heat Storage',
    subtopic: 'Oceans',
    discipline: 'Earth and Environment',
    level: 'high',
    simpleExplanation: 'Oceans cover ~71% of Earth, absorbing most of the planet’s excess heat and redistributing warmth globally via currents.',
    detailedExplanation: 'Surface wind-driven gyres and deep density-driven thermohaline circulation move heat and nutrients worldwide. Oceans also dissolve roughly a quarter of human CO₂ emissions, altering pH.',
    importantConcepts: ['Thermohaline circulation', 'ENSO (El Niño / La Niña)', 'Sea-level rise', 'Thermal expansion', 'Ocean acidification'],
    equations: [
      { label: 'Thermal Heat Storage', expression: 'Q = m · c · ΔT', meaning: 'Water’s high specific heat makes oceans Earth’s primary thermal buffer.' },
    ],
    realWorldApplications: 'Hurricane intensity forecasting, coastal sea-level planning, marine fisheries, and satellite sea-surface temperature monitoring.',
    targetView: 'earth-lab',
    targetLabel: 'View Global Blue Marble Ocean Globe',
    references: [
      { title: 'Ocean Facts & Education', publisher: 'NOAA', url: 'https://oceanservice.noaa.gov/' },
    ],
    followUpQuestions: ['How does El Niño alter rainfall around the Pacific?', 'Why does warming water cause sea level to rise even without melting ice?'],
  },
  {
    id: 'env-geology',
    title: 'Geology, Plate Tectonics & Earthquakes',
    subtopic: 'Geology',
    discipline: 'Earth and Environment',
    level: 'high',
    simpleExplanation: 'Earth’s outer crust is broken into giant shifting plates that build mountains, trigger volcanoes, and cause earthquakes.',
    detailedExplanation: 'Elastic strain builds along convergent, divergent, and transform boundaries until rocks rupture, releasing seismic P-waves and S-waves measured by global seismometer networks.',
    importantConcepts: ['Lithospheric plates', 'Subduction zones', 'Rock cycle', 'Moment magnitude', 'Volcanism'],
    equations: [
      { label: 'Seismic Energy Scaling', expression: 'ΔM = +1.0 ⇒ ~31.6× energy', meaning: 'Moment magnitude is a logarithmic scale.' },
    ],
    realWorldApplications: 'Earthquake-resistant building codes, volcanic ash warnings for aviation, and locating mineral & geothermal resources.',
    targetView: 'earth-lab',
    targetLabel: 'Inspect Live USGS Earthquakes',
    references: [
      { title: 'Earthquake Hazards Program', publisher: 'USGS', url: 'https://earthquake.usgs.gov/' },
    ],
    followUpQuestions: ['Why do most large earthquakes cluster along the Pacific Ring of Fire?', 'How do seismologists locate an earthquake epicenter?'],
  },
  {
    id: 'env-biodiversity',
    title: 'Biodiversity & Ecosystem Resilience',
    subtopic: 'Biodiversity',
    discipline: 'Earth and Environment',
    level: 'middle',
    simpleExplanation: 'Biodiversity covers the variety of genes, species, and habitats on Earth—helping ecosystems recover from drought, disease, and change.',
    detailedExplanation: 'Higher functional diversity stabilizes pollination, clean water filtration, soil fertility, and carbon storage across terrestrial and marine biomes.',
    importantConcepts: ['Genetic, species, ecosystem diversity', 'Habitat fragmentation', 'Invasive species', 'Ecosystem services', 'Conservation'],
    equations: [
      { label: 'Species-Area Relation', expression: 'S = c · A^z', meaning: 'Larger habitat areas generally support more species.' },
    ],
    realWorldApplications: 'Protected wildlife corridors, satellite deforestation monitoring, sustainable agriculture, and medical drug discovery.',
    targetView: 'earth-lab',
    targetLabel: 'Observe Vegetation & Fires on Globe',
    references: [
      { title: 'Earth Observatory', publisher: 'NASA', url: 'https://earthobservatory.nasa.gov/' },
    ],
    followUpQuestions: ['How does habitat fragmentation affect wildlife populations?', 'Why are wetlands valuable for flood protection?'],
  },
  {
    id: 'env-change',
    title: 'Environmental Change & Sustainable Decisions',
    subtopic: 'Environmental change',
    discipline: 'Earth and Environment',
    level: 'high',
    simpleExplanation: 'Scientists track land-use change, air quality, water stress, and extreme weather over decades to separate natural swings from human impacts.',
    detailedExplanation: 'Combining long-term surface monitoring, satellite imagery, and model projections helps quantify uncertainty and evaluate mitigation (cutting emissions) and adaptation (resilience planning).',
    importantConcepts: ['Deforestation & land cover', 'Urban heat island', 'Climate projections vs. observations', 'Mitigation & adaptation', 'Data uncertainty'],
    equations: [
      { label: 'Net Carbon Balance', expression: 'ΔC_atm = Emissions − Ocean Sink − Land Sink', meaning: 'Roughly half of CO₂ emissions stay airborne over years to decades.' },
    ],
    realWorldApplications: 'Clean energy planning (NASA POWER solar data), coastal flood resilience, wildfire response, and environmental policy evaluation.',
    targetView: 'earth-lab',
    targetLabel: 'Explore CMIP6 Projections in Earth Lab',
    references: [
      { title: 'Climate Change Knowledge Portal', publisher: 'NASA Science', url: 'https://science.nasa.gov/climate-change/' },
    ],
    followUpQuestions: ['Why do climate projections show a range instead of a single number?', 'How does NASA POWER support solar panel planning?'],
  },

  // ===================== MATHEMATICS (5) =====================
  {
    id: 'math-algebra',
    title: 'Algebra, Functions & Scaling Relationships',
    subtopic: 'Algebra',
    discipline: 'Mathematics',
    level: 'middle',
    simpleExplanation: 'Algebra uses symbols to express patterns and rules so you can solve for unknown quantities in science and everyday life.',
    detailedExplanation: 'Linear, quadratic, exponential, and logarithmic functions model growth rates, inverse-square gravity, pH scales, and radioactive decay.',
    importantConcepts: ['Variables & functions', 'Slope & intercept', 'Exponents & logarithms', 'Systems of equations', 'Inverse relationships'],
    equations: [
      { label: 'Linear Model', expression: 'y = m·x + b', meaning: 'Constant rate of change m starting from intercept b.' },
      { label: 'Quadratic Formula', expression: 'x = (−b ± √(b² − 4ac)) / 2a', meaning: 'Solves ax² + bx + c = 0.' },
    ],
    realWorldApplications: 'Calculating travel times, unit conversions, Richter/moment magnitude scales, and trend lines in Earth Lab.',
    targetView: 'data-studio',
    targetLabel: 'Fit Linear Trends in Data Studio',
    references: [
      { title: 'Algebra & Functions', publisher: 'Khan Academy', url: 'https://www.khanacademy.org/math/algebra' },
    ],
    followUpQuestions: ['When should scientists use a logarithmic scale instead of a linear scale?', 'What does the slope of a temperature trend line represent?'],
  },
  {
    id: 'math-calculus',
    title: 'Calculus: Rates of Change & Accumulation',
    subtopic: 'Calculus',
    discipline: 'Mathematics',
    level: 'undergraduate',
    simpleExplanation: 'Calculus measures instantaneous speed of change (derivatives) and total accumulated quantity over time (integrals).',
    detailedExplanation: 'The Fundamental Theorem of Calculus connects differentiation and integration. Differential equations describe orbital dynamics, population growth, heat diffusion, and climate energy balance.',
    importantConcepts: ['Limits', 'Derivatives', 'Integrals', 'Fundamental theorem', 'Differential equations'],
    equations: [
      { label: 'Derivative Definition', expression: 'f′(x) = lim_{h→0} [f(x+h) − f(x)] / h', meaning: 'Instantaneous rate of change.' },
      { label: 'Definite Integral', expression: '∫ₐᵇ f(x) dx', meaning: 'Accumulated area / total change over interval [a, b].' },
    ],
    realWorldApplications: 'Rocket guidance, computing total rainfall from hourly rates, modeling radioactive decay, and weather/climate numerical simulation.',
    targetView: 'data-studio',
    targetLabel: 'Inspect Time-Series Rates in Data Studio',
    references: [
      { title: 'Calculus Vol. 1', publisher: 'OpenStax', url: 'https://openstax.org/details/books/calculus-volume-1' },
    ],
    followUpQuestions: ['How does a derivative differ from an average rate of change?', 'Why do weather models rely on differential equations?'],
  },
  {
    id: 'math-geometry',
    title: 'Geometry, Trigonometry & Spherical Coordinates',
    subtopic: 'Geometry',
    discipline: 'Mathematics',
    level: 'middle',
    simpleExplanation: 'Geometry measures shapes, angles, areas, volumes, and positions on flat planes and curved spheres like Earth.',
    detailedExplanation: 'Trigonometry relates angles and side ratios (sine, cosine, tangent), enabling astronomers to compute star distances via parallax and map satellite pixels to latitude/longitude.',
    importantConcepts: ['Angles & triangles', 'Sine, cosine, tangent', 'Circle & sphere geometry', 'Latitude & longitude', 'Parallax'],
    equations: [
      { label: 'Distance via Parallax', expression: 'd (pc) = 1 / p (arcsec)', meaning: 'Closer stars shift more noticeably across Earth’s orbit.' },
      { label: 'Sphere Surface Area', expression: 'A = 4π · r²', meaning: 'Used for planetary surfaces and radiation spreading.' },
    ],
    realWorldApplications: '3D globe projections (EPSG:4326), GPS trilateration, telescope mirror design, and asteroid close-approach geometry.',
    targetView: 'earth-lab',
    targetLabel: 'Explore 3D Earth Coordinates',
    references: [
      { title: 'Geometry & Trigonometry', publisher: 'Khan Academy', url: 'https://www.khanacademy.org/math/geometry' },
    ],
    followUpQuestions: ['How do astronomers use parallax to measure distances to nearby stars?', 'Why do flat world maps distort Greenland’s size?'],
  },
  {
    id: 'math-probability',
    title: 'Probability & Scientific Uncertainty',
    subtopic: 'Probability',
    discipline: 'Mathematics',
    level: 'high',
    simpleExplanation: 'Probability quantifies how likely an event is—helping scientists communicate risk honestly instead of pretending to predict the future perfectly.',
    detailedExplanation: 'Conditional probability and Bayes’ theorem update prior beliefs when new observations arrive, forming the foundation of diagnostic testing, forecasting, and ensemble climate modeling.',
    importantConcepts: ['Sample space', 'Independent events', 'Conditional probability', 'Expected value', 'Normal distribution'],
    equations: [
      { label: 'Bayes’ Theorem', expression: 'P(A|B) = [P(B|A) · P(A)] / P(B)', meaning: 'Updates event probability given new evidence B.' },
    ],
    realWorldApplications: 'Rain chance forecasts, asteroid impact probability corridors, medical test reliability, and quantum measurement outcomes.',
    visualModelId: 'normal_dist',
    targetView: 'earth-lab',
    targetLabel: 'View Multi-Model Spread in Earth Lab',
    references: [
      { title: 'Engineering Statistics Handbook', publisher: 'NIST', url: 'https://www.itl.nist.gov/div898/handbook/' },
    ],
    followUpQuestions: ['What does a 30% chance of rain actually mean?', 'Why do climate models report uncertainty ranges?'],
  },
  {
    id: 'math-statistics',
    title: 'Statistics, Regression & Data Literacy',
    subtopic: 'Statistics',
    discipline: 'Mathematics',
    level: 'high',
    simpleExplanation: 'Statistics turns noisy measurements into honest summaries—showing averages, spread, trends, and whether a pattern could be coincidence.',
    detailedExplanation: 'Summary measures (mean, median, standard deviation) paired with ordinary least-squares regression and residual analysis let researchers quantify trends without mistaking correlation for causation.',
    importantConcepts: ['Mean vs. median', 'Standard deviation', 'Linear regression & R²', 'Outliers & missing data', 'Correlation ≠ causation'],
    equations: [
      { label: 'Coefficient of Determination', expression: 'R² = 1 − (SS_res / SS_tot)', meaning: 'Fraction of variance explained by the fitted line.' },
    ],
    realWorldApplications: 'Evaluating clinical trials, climate trend detection, error bars in NOAA CO₂ records, and COSMOS Data Studio analytics.',
    targetView: 'data-studio',
    targetLabel: 'Compute Regression Stats in Data Studio',
    references: [
      { title: 'Introductory Statistics 2e', publisher: 'OpenStax', url: 'https://openstax.org/details/books/introductory-statistics-2e' },
    ],
    followUpQuestions: ['When is median a better summary than mean?', 'Why does correlation not automatically prove causation?'],
  },

  // ===================== ASTRONOMY (6) =====================
  {
    id: 'astro-solar-system',
    title: 'Our Solar System & Small Bodies',
    subtopic: 'Solar system',
    discipline: 'Astronomy',
    level: 'middle',
    simpleExplanation: 'Our solar system holds the Sun, four rocky inner planets, four giant outer planets, moons, asteroids, and comets orbiting under gravity.',
    detailedExplanation: 'Planetary composition varies with distance from the early Sun’s frost line. Near-Earth objects (asteroids and comets) preserve ancient building blocks from 4.6 billion years ago.',
    importantConcepts: ['Terrestrial vs. giant planets', 'Astronomical Unit (AU)', 'Asteroid belt & Kuiper belt', 'Near-Earth Objects (NEO)', 'Solar wind'],
    equations: [
      { label: '1 Astronomical Unit', expression: '1 AU ≈ 149,597,870.7 km', meaning: 'Standard reference distance inside the solar system.' },
    ],
    realWorldApplications: 'Planetary defense tracking (NASA JPL NeoWs), Mars rover missions, and comparative planetology.',
    targetView: 'space-lab',
    targetLabel: 'Track Near-Earth Objects in Space Lab',
    references: [
      { title: 'Solar System Exploration', publisher: 'NASA Science', url: 'https://science.nasa.gov/solar-system/' },
      { title: 'Center for Near-Earth Object Studies', publisher: 'NASA JPL', url: 'https://cneos.jpl.nasa.gov/' },
    ],
    followUpQuestions: ['Why are inner planets rocky while outer planets are gas/ice giants?', 'How do scientists track Near-Earth asteroids?'],
  },
  {
    id: 'astro-stars',
    title: 'Stars, Fusion & Stellar Life Cycles',
    subtopic: 'Stars',
    discipline: 'Astronomy',
    level: 'high',
    simpleExplanation: 'Stars are giant spheres of glowing plasma powered by nuclear fusion, living for millions to trillions of years depending on mass.',
    detailedExplanation: 'The Hertzsprung-Russell diagram plots luminosity versus surface temperature. Low-mass stars end as white dwarfs, while massive stars undergo core-collapse supernovae leaving neutron stars or black holes.',
    importantConcepts: ['Spectral classes (OBAFGKM)', 'H-R diagram', 'Main sequence fusion', 'Supernovae', 'White dwarfs & neutron stars'],
    equations: [
      { label: 'Luminosity Relation', expression: 'L = 4π · R² · σ · T⁴', meaning: 'Stellar power depends on radius squared and temperature to the fourth power.' },
    ],
    realWorldApplications: 'Origin of heavy elements (carbon, oxygen, iron), classifying exoplanet host stars, and solar flare forecasting.',
    targetView: 'space-lab',
    targetLabel: 'Monitor Solar Activity in Space Lab',
    references: [
      { title: 'Stars', publisher: 'NASA Science', url: 'https://science.nasa.gov/universe/stars/' },
    ],
    followUpQuestions: ['Why do massive blue stars burn out faster than small red dwarfs?', 'How are elements heavier than iron created?'],
  },
  {
    id: 'astro-galaxies',
    title: 'Galaxies, Structure & Dark Matter',
    subtopic: 'Galaxies',
    discipline: 'Astronomy',
    level: 'high',
    simpleExplanation: 'Galaxies are immense gravitationally bound islands of stars, gas, dust, and dark matter—from spirals like the Milky Way to giant ellipticals.',
    detailedExplanation: 'Flat galaxy rotation curves and gravitational lensing provide strong evidence that visible matter accounts for only a small fraction of a galaxy’s total gravitational mass.',
    importantConcepts: ['Spiral, elliptical, irregular', 'Milky Way', 'Rotation curves', 'Dark matter halos', 'Galaxy mergers'],
    equations: [
      { label: 'Circular Orbital Speed', expression: 'v = √(G · M(<r) / r)', meaning: 'Flat speeds at large r imply unseen mass beyond visible stars.' },
    ],
    realWorldApplications: 'Mapping large-scale cosmic structure with Hubble, JWST, Gaia, and Euclid.',
    targetView: 'explorer',
    targetLabel: 'Explore Galaxy Views in 3D Explorer',
    references: [
      { title: 'Galaxies', publisher: 'NASA Science', url: 'https://science.nasa.gov/universe/galaxies/' },
    ],
    followUpQuestions: ['What evidence suggests most matter in galaxies is dark matter?', 'Where is the Solar System located in the Milky Way?'],
  },
  {
    id: 'astro-cosmology',
    title: 'Cosmology & the Expanding Universe',
    subtopic: 'Cosmology',
    discipline: 'Astronomy',
    level: 'undergraduate',
    simpleExplanation: 'Cosmology studies the origin, expansion, composition, and large-scale evolution of the entire universe.',
    detailedExplanation: 'Distant galaxies show redshift proportional to distance (Hubble-Lemaître law), consistent with an expanding universe originating ~13.8 billion years ago and leaving behind the Cosmic Microwave Background.',
    importantConcepts: ['Cosmic expansion & redshift', 'Cosmic Microwave Background', 'Big Bang nucleosynthesis', 'Dark energy', 'Cosmological distance ladder'],
    equations: [
      { label: 'Hubble-Lemaître Law', expression: 'v ≈ H₀ · d', meaning: 'Approximate recession velocity of distant galaxies.' },
    ],
    realWorldApplications: 'Precision timing and redshift spectroscopy across deep-sky surveys like JWST and Planck.',
    targetView: 'space-lab',
    targetLabel: 'View Latest NASA APOD Feature',
    references: [
      { title: 'Universe & Cosmology', publisher: 'NASA Science', url: 'https://science.nasa.gov/universe/' },
    ],
    followUpQuestions: ['What is the Cosmic Microwave Background?', 'Why is redshift caused by expanding space rather than a classic Doppler shift?'],
  },
  {
    id: 'astro-exoplanets',
    title: 'Exoplanets & Detection Methods',
    subtopic: 'Exoplanets',
    discipline: 'Astronomy',
    level: 'high',
    simpleExplanation: 'Exoplanets are planets orbiting other stars, discovered mainly by watching tiny dips in starlight (transits) or gentle stellar wobbles.',
    detailedExplanation: 'Combining transit depth (radius) and radial velocity (mass) yields bulk density to distinguish rocky worlds from gas giants. Equilibrium temperature alone cannot confirm habitability or life.',
    importantConcepts: ['Transit method', 'Radial velocity', 'Bulk density', 'Insolation flux', 'Biosignature caution'],
    equations: [
      { label: 'Transit Depth', expression: 'ΔF / F ≈ (R_planet / R_star)²', meaning: 'Larger planets block a greater fraction of starlight.' },
    ],
    realWorldApplications: 'Live catalog exploration with NASA’s Exoplanet Archive and atmospheric spectroscopy by JWST.',
    visualModelId: 'transit_depth',
    targetView: 'space-lab',
    targetLabel: 'Open Exoplanet Explorer in Space Lab',
    references: [
      { title: 'NASA Exoplanet Archive', publisher: 'Caltech IPAC', url: 'https://exoplanetarchive.ipac.caltech.edu/' },
    ],
    followUpQuestions: ['Why can’t equilibrium temperature alone prove an exoplanet is habitable?', 'Why do transit surveys find many hot Jupiters easily?'],
  },
  {
    id: 'astro-black-holes',
    title: 'Black Holes & Event Horizons',
    subtopic: 'Black holes',
    discipline: 'Astronomy',
    level: 'high',
    simpleExplanation: 'A black hole is a region where gravity is so strong that nothing—not even light—can escape beyond its event horizon.',
    detailedExplanation: 'Stellar-mass black holes form from massive star collapse; supermassive black holes sit in galactic centers. Accretion disks glow intensely in X-rays, and merging black holes emit gravitational waves.',
    importantConcepts: ['Event horizon', 'Schwarzschild radius', 'Accretion disks', 'Spaghettification (tidal forces)', 'Gravitational waves'],
    equations: [
      { label: 'Schwarzschild Radius', expression: 'r_s = 2GM / c²', meaning: 'Event horizon radius of a non-rotating mass M.' },
    ],
    realWorldApplications: 'Event Horizon Telescope radio interferometry imaging (M87*, Sgr A*) and LIGO/Virgo gravitational-wave detections.',
    targetView: 'explorer',
    targetLabel: 'Inspect Black Hole in 3D Explorer',
    references: [
      { title: 'Black Holes', publisher: 'NASA Science', url: 'https://science.nasa.gov/universe/black-holes/' },
      { title: 'Gravitational Waves', publisher: 'LIGO Lab', url: 'https://www.ligo.caltech.edu/' },
    ],
    followUpQuestions: ['Does a black hole suck in everything like a vacuum cleaner?', 'How can astronomers detect an object that emits no light?'],
  },
];
