import type { AppView } from '../types/science';

export type WorldId =
  | 'cosmic-explorer'
  | 'cosmic-universe'
  | 'cosmic-builder'
  | 'earth-lab'
  | 'space-lab'
  | 'data-studio'
  | 'science-library'
  | 'ai-science';

export interface WorldCatalogEntry {
  id: WorldId;
  indexLabel: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  modeTag: string;
  accentHex: string;
  view: AppView;
  localSrc: string;
  fallbackUrl: string;
  imageAlt: string;
  imageFit: 'cover' | 'contain';
  imagePosition: string;
}

export const EXPLORE_WORLDS: readonly WorldCatalogEntry[] = [
  {
    id: 'cosmic-explorer',
    indexLabel: '01',
    title: 'COSMIC EXPLORER',
    subtitle: '3D Universe & Relativistic Navigation',
    description: 'Explore planets, galaxies, stars, black holes and the universe.',
    category: 'Interactive 3D Simulation',
    modeTag: '6 Scale Levels',
    accentHex: '#4ab8ff',
    view: 'explorer',
    localSrc: '/assets/cosmos-worlds/cosmic-explorer.webp',
    fallbackUrl: 'https://science.nasa.gov/wp-content/uploads/2023/07/49812591788-5432805837-o.png',
    imageAlt: 'Deep-space nebula photograph showing NGC 2014 and NGC 2020 stellar nurseries captured by Hubble',
    imageFit: 'cover',
    imagePosition: '50% 50%',
  },
  {
    id: 'cosmic-universe',
    indexLabel: '02',
    title: 'COSMIC UNIVERSE',
    subtitle: 'Creator & Quiz — Hand Gesture Universe Experience',
    description: 'Create, explore and interact with your own universe through intuitive hand gestures.',
    category: 'Creator & Quiz — Hand Gesture Universe Experience',
    modeTag: 'Gestures · Creation · Quiz',
    accentHex: '#b070ff',
    view: 'game',
    localSrc: '/assets/cosmos-worlds/cosmic-universe.webp',
    fallbackUrl: '/assets/cosmos-worlds/cosmic-universe.webp',
    imageAlt: 'Human hand performing an open-palm gesture beneath a glowing holographic spiral galaxy and planetary orbits in a dark laboratory',
    imageFit: 'cover',
    imagePosition: '50% 45%',
  },
  {
    id: 'cosmic-builder',
    indexLabel: '03',
    title: 'COSMIC BUILDER',
    subtitle: 'Orbital & Gravity Sandbox',
    description: 'Create celestial objects, build planetary systems and experiment with physics.',
    category: '3D Physics Sandbox',
    modeTag: 'Cloud System Saves',
    accentHex: '#30e8c0',
    view: 'builder',
    localSrc: '/assets/cosmos-worlds/cosmic-builder.webp',
    fallbackUrl: 'https://science.nasa.gov/wp-content/uploads/2023/06/solar-system-model.jpg',
    imageAlt: 'NASA solar system planetary model illustrating planets and orbital paths in space',
    imageFit: 'cover',
    imagePosition: '50% 42%',
  },
  {
    id: 'earth-lab',
    indexLabel: '04',
    title: 'EARTH LAB',
    subtitle: 'Climate, Atmosphere & Oceans',
    description:
      "Explore climate science, atmospheric conditions, CO2, rainfall, oceans and Earth's environmental systems.",
    category: 'NASA & NOAA Observations',
    modeTag: 'GISTEMP · GML · GIBS',
    accentHex: '#38bdf8',
    view: 'earth-lab',
    localSrc: '/assets/cosmos-worlds/earth-lab.webp',
    fallbackUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/The_Blue_Marble_%28remastered%29.jpg/1280px-The_Blue_Marble_%28remastered%29.jpg',
    imageAlt: 'NASA Apollo 17 Blue Marble photograph of spherical Earth with blue oceans, clouds, and continents against deep space',
    imageFit: 'contain',
    imagePosition: '50% 50%',
  },
  {
    id: 'space-lab',
    indexLabel: '05',
    title: 'SPACE LAB',
    subtitle: 'Heliophysics, NEOs & Exoplanets',
    description: 'Investigate solar activity, solar flares, space weather, exoplanets and astronomical observations.',
    category: 'Space Weather & Catalogs',
    modeTag: 'SWPC · DONKI · IPAC',
    accentHex: '#e8b84b',
    view: 'space-lab',
    localSrc: '/assets/cosmos-worlds/space-lab.webp',
    fallbackUrl:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/db/Sun_-_Flare_-_20140824.jpg/1280px-Sun_-_Flare_-_20140824.jpg',
    imageAlt: 'NASA Solar Dynamics Observatory ultraviolet photograph capturing bright solar flares across the Sun',
    imageFit: 'contain',
    imagePosition: '50% 50%',
  },
  {
    id: 'data-studio',
    indexLabel: '06',
    title: 'DATA STUDIO',
    subtitle: 'Visualisation & Statistical Analysis',
    description: 'Explore real scientific datasets, generate graphs and analyse measurements.',
    category: '14-Provider Data Engine',
    modeTag: 'Charts · Statistics · Filters',
    accentHex: '#30e8c0',
    view: 'data-studio',
    localSrc: '/assets/cosmos-worlds/data-studio.webp',
    fallbackUrl:
      'https://images.unsplash.com/photo-1666875753105-c63a6f3bdc86?auto=format&fit=crop&fm=jpg&ixid=NHwxMjA3fDA%3D&ixlib=rb-4.1.0&q=60&w=3000',
    imageAlt: 'Scientific data analysis and graphical charts visualization showing bars, trends, and distributions',
    imageFit: 'cover',
    imagePosition: '50% 50%',
  },
  {
    id: 'science-library',
    indexLabel: '07',
    title: 'SCIENCE LIBRARY',
    subtitle: 'Curated Scientific Reference',
    description: 'Explore physics, chemistry, biology, mathematics, astronomy and other scientific disciplines.',
    category: 'Multidisciplinary Knowledge',
    modeTag: 'STEM Encyclopedia',
    accentHex: '#e8b84b',
    view: 'science-library',
    localSrc: '/assets/cosmos-worlds/science-library.webp',
    fallbackUrl:
      'https://images.unsplash.com/photo-1766297246931-7b861269dab0?auto=format&fit=crop&fm=jpg&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&ixlib=rb-4.1.0&q=60&w=3000',
    imageAlt: 'Researcher examining a specimen through a laboratory microscope in a scientific research facility',
    imageFit: 'cover',
    imagePosition: '50% 24%',
  },
  {
    id: 'ai-science',
    indexLabel: '08',
    title: 'AI SCIENCE',
    subtitle: 'Grounded Scientific Intelligence',
    description: 'Research scientific questions, interpret datasets and understand scientific discoveries through AI.',
    category: 'Citation-Grounded Synthesis',
    modeTag: 'Gemini + Verified Feeds',
    accentHex: '#4ab8ff',
    view: 'ai-science',
    localSrc: '/assets/cosmos-worlds/ai-science.webp',
    fallbackUrl:
      'https://images.unsplash.com/photo-1655635949348-953b0e3c140a?auto=format&fit=crop&fm=jpg&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&ixlib=rb-4.1.0&q=60&w=3000',
    imageAlt: 'Scientific AI visualization showing connected knowledge lattice nodes and golden molecular branching structures',
    imageFit: 'cover',
    imagePosition: '50% 50%',
  },
] as const;

export function clampWorldIndex(index: number, total: number = EXPLORE_WORLDS.length): number {
  if (total <= 0) return 0;
  if (!Number.isFinite(index)) return 0;
  return Math.max(0, Math.min(total - 1, Math.trunc(index)));
}

export function stepWorldIndex(
  current: number,
  delta: number,
  total: number = EXPLORE_WORLDS.length,
): number {
  return clampWorldIndex(current + delta, total);
}

export function findWorldIndexByView(view: AppView): number {
  const idx = EXPLORE_WORLDS.findIndex((w) => w.view === view);
  return idx >= 0 ? idx : 0;
}
