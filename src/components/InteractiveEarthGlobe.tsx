import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { Globe2, MapPin, AlertTriangle, RotateCcw, Calendar, Layers, ChevronDown } from 'lucide-react';
import type { EarthEventItem, EarthquakeItem, GibsLayerInfo } from '../types/science';
import { useViewport } from '../hooks/useViewport';
import { getAdaptiveDprRange } from '../utils/webglUtils';

export interface GlobeCityOption {
  id: string;
  label: string;
  lat: number;
  lon: number;
}

interface GlobeSelection {
  kind: 'city' | 'event' | 'quake';
  id: string;
  title: string;
  subtitle: string;
  lat: number;
  lon: number;
  detail: string;
  url?: string;
}

interface InteractiveEarthGlobeProps {
  cities: GlobeCityOption[];
  selectedCity: GlobeCityOption;
  onSelectCity: (city: GlobeCityOption) => void;
  gibsLayers: GibsLayerInfo[];
  gibsDate: string;
  onChangeGibsDate: (nextDate: string) => void;
  events: EarthEventItem[];
  quakes: EarthquakeItem[];
  onLoadEvents?: () => void;
  onLoadQuakes?: () => void;
  isOffline?: boolean;
}

const GLOBE_RADIUS = 1.65;

/**
 * Exact spherical projection aligned to Three.js SphereGeometry UV layout
 * and NASA Earthdata GIBS EPSG:4326 full-globe WMS imagery (BBOX=-90,-180,90,180).
 */
export function latLonToVector3(lat: number, lon: number, radius = GLOBE_RADIUS): THREE.Vector3 {
  const phi = ((lon + 180) * Math.PI) / 180;
  const theta = ((90 - lat) * Math.PI) / 180;
  const x = -radius * Math.cos(phi) * Math.sin(theta);
  const y = radius * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  return new THREE.Vector3(x, y, z);
}

interface GlobeErrorBoundaryState {
  hasError: boolean;
}

class GlobeErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  GlobeErrorBoundaryState
> {
  state: GlobeErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): GlobeErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    // Fallback UI handles non-WebGL / context-lost devices cleanly without crashing Earth Lab.
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface EarthSceneProps {
  baseLayerUrl: string | null;
  overlayLayerUrl: string | null;
  overlayOpacity: number;
  autoRotate: boolean;
  showEvents: boolean;
  showQuakes: boolean;
  cities: GlobeCityOption[];
  selectedCityId: string;
  events: EarthEventItem[];
  quakes: EarthquakeItem[];
  onPick: (sel: GlobeSelection) => void;
  onTextureState: (status: 'loading' | 'ready' | 'error', detail?: string) => void;
}

const EarthScene: React.FC<EarthSceneProps> = ({
  baseLayerUrl,
  overlayLayerUrl,
  overlayOpacity,
  autoRotate,
  showEvents,
  showQuakes,
  cities,
  selectedCityId,
  events,
  quakes,
  onPick,
  onTextureState,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const [baseTex, setBaseTex] = useState<THREE.Texture | null>(null);
  const [overlayTex, setOverlayTex] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!baseLayerUrl) {
      setBaseTex(null);
      return;
    }
    let cancelled = false;
    onTextureState('loading');
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      baseLayerUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        setBaseTex((prev) => {
          prev?.dispose();
          return tex;
        });
        if (!overlayLayerUrl) onTextureState('ready');
      },
      undefined,
      () => {
        if (!cancelled) {
          setBaseTex(null);
          onTextureState('error', 'NASA GIBS base map imagery could not be loaded right now.');
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [baseLayerUrl, overlayLayerUrl, onTextureState]);

  useEffect(() => {
    if (!overlayLayerUrl) {
      setOverlayTex((prev) => {
        prev?.dispose();
        return null;
      });
      if (baseLayerUrl) onTextureState('ready');
      return;
    }
    let cancelled = false;
    onTextureState('loading');
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      overlayLayerUrl,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        setOverlayTex((prev) => {
          prev?.dispose();
          return tex;
        });
        onTextureState('ready');
      },
      undefined,
      () => {
        if (!cancelled) {
          setOverlayTex(null);
          onTextureState(
            'error',
            'Selected NASA GIBS satellite overlay failed to load for this date. Try another date.',
          );
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [overlayLayerUrl, baseLayerUrl, onTextureState]);

  useEffect(() => {
    return () => {
      baseTex?.dispose();
      overlayTex?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFrame((_, delta) => {
    if (autoRotate && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.08;
    }
  });

  const cityMarkers = useMemo(
    () =>
      cities.map((c) => ({
        city: c,
        pos: latLonToVector3(c.lat, c.lon, GLOBE_RADIUS + 0.03),
      })),
    [cities],
  );

  const eventMarkers = useMemo(
    () =>
      events
        .filter((e) => e.coordinates && e.coordinates.length === 2)
        .map((e) => ({
          event: e,
          lon: e.coordinates![0],
          lat: e.coordinates![1],
          pos: latLonToVector3(e.coordinates![1], e.coordinates![0], GLOBE_RADIUS + 0.035),
        })),
    [events],
  );

  const quakeMarkers = useMemo(
    () =>
      quakes
        .filter((q) => q.coordinates && q.coordinates.length === 2)
        .map((q) => ({
          quake: q,
          lon: q.coordinates![0],
          lat: q.coordinates![1],
          pos: latLonToVector3(q.coordinates![1], q.coordinates![0], GLOBE_RADIUS + 0.035),
          size: Math.min(0.06, Math.max(0.022, (q.magnitude - 3.5) * 0.015)),
        })),
    [quakes],
  );

  return (
    <>
      <ambientLight intensity={1.05} />
      <directionalLight position={[5, 3, 5]} intensity={1.2} />
      <directionalLight position={[-5, -2, -4]} intensity={0.45} color="#7db9ff" />
      <Stars radius={50} depth={30} count={1400} factor={2.5} fade speed={0.4} />

      <group ref={groupRef}>
        {/* Real NASA Blue Marble / GIBS EPSG:4326 Earth base sphere (neutral slate if imagery fails — never fake data) */}
        <mesh>
          <sphereGeometry args={[GLOBE_RADIUS, 64, 48]} />
          <meshStandardMaterial
            map={baseTex ?? undefined}
            color={baseTex ? '#ffffff' : '#0f203c'}
            roughness={0.85}
            metalness={0.05}
          />
        </mesh>

        {/* Subtle geographic latitude/longitude reference graticule */}
        <mesh>
          <sphereGeometry args={[GLOBE_RADIUS + 0.004, 24, 12]} />
          <meshBasicMaterial
            color="#30e8c0"
            wireframe
            transparent
            opacity={baseTex ? 0.07 : 0.22}
            depthWrite={false}
          />
        </mesh>

        {/* Selected NASA GIBS satellite overlay */}
        {overlayTex && (
          <mesh>
            <sphereGeometry args={[GLOBE_RADIUS + 0.01, 64, 48]} />
            <meshStandardMaterial
              map={overlayTex}
              transparent
              opacity={overlayOpacity}
              depthWrite={false}
              roughness={0.9}
            />
          </mesh>
        )}

        {/* Thin atmospheric limb glow */}
        <mesh>
          <sphereGeometry args={[GLOBE_RADIUS + 0.045, 48, 32]} />
          <meshBasicMaterial
            color="#4ab8ff"
            transparent
            opacity={0.08}
            side={THREE.BackSide}
            depthWrite={false}
          />
        </mesh>

        {/* Selectable climate station / city pins */}
        {cityMarkers.map(({ city, pos }) => {
          const isSelected = city.id === selectedCityId;
          return (
            <mesh
              key={city.id}
              position={pos}
              onClick={(e) => {
                e.stopPropagation();
                onPick({
                  kind: 'city',
                  id: city.id,
                  title: city.label,
                  subtitle: 'Climate Explorer Location Pin',
                  lat: city.lat,
                  lon: city.lon,
                  detail:
                    'Selected as your active location across Earth Lab Temperature, Precipitation, NASA POWER, and CMIP6 Projections.',
                });
              }}
            >
              <sphereGeometry args={[isSelected ? 0.052 : 0.036, 16, 16]} />
              <meshStandardMaterial
                color={isSelected ? '#30e8c0' : '#4ab8ff'}
                emissive={isSelected ? '#30e8c0' : '#1d4ed8'}
                emissiveIntensity={isSelected ? 0.9 : 0.4}
              />
            </mesh>
          );
        })}

        {/* Real NASA EONET Natural Events */}
        {showEvents &&
          eventMarkers.map(({ event, lat, lon, pos }) => (
            <mesh
              key={event.id}
              position={pos}
              onClick={(e) => {
                e.stopPropagation();
                onPick({
                  kind: 'event',
                  id: event.id,
                  title: event.title,
                  subtitle: `NASA EONET · ${event.category}`,
                  lat,
                  lon,
                  detail: `Reported date: ${event.date}. Curated ongoing natural event from NASA Earth Observatory.`,
                  url: event.sourceUrl,
                });
              }}
            >
              <octahedronGeometry args={[0.04, 0]} />
              <meshStandardMaterial color="#f59e0b" emissive="#d97706" emissiveIntensity={0.65} />
            </mesh>
          ))}

        {/* Real USGS M4.5+ Earthquakes */}
        {showQuakes &&
          quakeMarkers.map(({ quake, lat, lon, pos, size }) => (
            <mesh
              key={quake.id}
              position={pos}
              onClick={(e) => {
                e.stopPropagation();
                onPick({
                  kind: 'quake',
                  id: quake.id,
                  title: `M ${quake.magnitude.toFixed(1)} — ${quake.place}`,
                  subtitle: 'USGS Earthquake Hazards Program',
                  lat,
                  lon,
                  detail: `Depth: ${quake.depthKm.toFixed(1)} km · Origin: ${quake.time}.`,
                  url: quake.url,
                });
              }}
            >
              <sphereGeometry args={[size, 12, 12]} />
              <meshStandardMaterial color="#f43f5e" emissive="#e11d48" emissiveIntensity={0.75} />
            </mesh>
          ))}
      </group>

      <OrbitControls
        enablePan={false}
        minDistance={2.3}
        maxDistance={6.2}
        enableDamping
        dampingFactor={0.06}
      />
    </>
  );
};

export const InteractiveEarthGlobe: React.FC<InteractiveEarthGlobeProps> = ({
  cities,
  selectedCity,
  onSelectCity,
  gibsLayers,
  gibsDate,
  onChangeGibsDate,
  events,
  quakes,
  onLoadEvents,
  onLoadQuakes,
  isOffline = false,
}) => {
  const viewport = useViewport();
  const [selectedLayerId, setSelectedLayerId] = useState<string>('MODIS_Terra_CorrectedReflectance_TrueColor');
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.88);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [showEvents, setShowEvents] = useState<boolean>(true);
  const [showQuakes, setShowQuakes] = useState<boolean>(true);
  const [mobileControlsOpen, setMobileControlsOpen] = useState<boolean>(false);
  const [textureStatus, setTextureStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [textureMessage, setTextureMessage] = useState<string | null>(null);
  const [picked, setPicked] = useState<GlobeSelection | null>(null);

  const baseLayer = useMemo(
    () => gibsLayers.find((l) => l.layerId === 'BlueMarble_ShadedRelief_Bathymetry') ?? null,
    [gibsLayers],
  );

  const activeOverlayLayer = useMemo(() => {
    if (selectedLayerId === 'none' || selectedLayerId === 'BlueMarble_ShadedRelief_Bathymetry') return null;
    return gibsLayers.find((l) => l.layerId === selectedLayerId) ?? null;
  }, [gibsLayers, selectedLayerId]);

  const activeDisplayLayer = activeOverlayLayer ?? baseLayer;
  const maxDate = new Date().toISOString().slice(0, 10);

  const handlePick = (sel: GlobeSelection) => {
    setPicked(sel);
    if (sel.kind === 'city') {
      const match = cities.find((c) => c.id === sel.id);
      if (match) onSelectCity(match);
    }
  };

  const handleTextureState = React.useCallback((status: 'loading' | 'ready' | 'error', detail?: string) => {
    setTextureStatus(status);
    setTextureMessage(detail ?? null);
  }, []);

  const webglFallback = (
    <div className="h-[440px] flex flex-col items-center justify-center p-6 text-center bg-[#03091a] rounded-xl border border-white/10 space-y-3">
      <Globe2 className="w-10 h-10 text-[#30e8c0]" />
      <h3 className="text-base font-semibold text-[#f0ead8]">Interactive 3D View Unavailable</h3>
      <p className="text-xs text-slate-400 max-w-md">
        Your browser or device could not initialize WebGL for the 3D globe. You can still select locations
        below and inspect all real NASA GIBS imagery, EONET events, and USGS earthquakes in the tabs.
      </p>
      <div className="flex flex-wrap justify-center gap-2 pt-2">
        {cities.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelectCity(c)}
            className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
              c.id === selectedCity.id
                ? 'border-[#30e8c0] bg-[#30e8c0]/15 text-[#30e8c0]'
                : 'border-white/15 bg-white/5 text-slate-300'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Control Toolbar (collapsible on mobile so the 3D globe stays front-and-center) */}
      <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 lg:hidden">
          <span className="text-xs font-medium text-[#f0ead8] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#30e8c0]" /> Globe Layers & Markers
          </span>
          <button
            type="button"
            onClick={() => setMobileControlsOpen((o) => !o)}
            className="min-h-[40px] px-3 rounded-lg border border-white/15 bg-white/5 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            {mobileControlsOpen ? 'Hide Controls' : 'Configure'}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${mobileControlsOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>

        <div className={`${mobileControlsOpen ? 'grid' : 'hidden lg:grid'} grid-cols-1 lg:grid-cols-12 gap-3`}>
        <div className="lg:col-span-5 space-y-1.5">
          <label htmlFor="globe-layer-select" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Layers className="w-3.5 h-3.5 text-[#30e8c0]" /> NASA Earthdata GIBS Satellite Layer
          </label>
          <select
            id="globe-layer-select"
            value={selectedLayerId}
            onChange={(e) => setSelectedLayerId(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg bg-[#050b1d] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#30e8c0]"
          >
            <option value="none">Base Relief Only — Blue Marble Bathymetry</option>
            {gibsLayers
              .filter((l) => l.layerId !== 'BlueMarble_ShadedRelief_Bathymetry')
              .map((l) => (
                <option key={l.layerId} value={l.layerId}>
                  {l.title}
                </option>
              ))}
          </select>
        </div>

        <div className="lg:col-span-3 space-y-1.5">
          <label htmlFor="globe-date-input" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Calendar className="w-3.5 h-3.5 text-[#4ab8ff]" /> Imagery Date (UTC)
          </label>
          <input
            id="globe-date-input"
            type="date"
            min="2000-02-24"
            max={maxDate}
            value={gibsDate}
            onChange={(e) => {
              if (e.target.value) onChangeGibsDate(e.target.value);
            }}
            className="w-full min-h-[44px] px-3 rounded-lg bg-[#050b1d] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#30e8c0]"
          />
        </div>

        <div className="lg:col-span-4 space-y-1.5">
          <label htmlFor="globe-city-select" className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <MapPin className="w-3.5 h-3.5 text-[#30e8c0]" /> Synced Location Pin
          </label>
          <select
            id="globe-city-select"
            value={selectedCity.id}
            onChange={(e) => {
              const found = cities.find((c) => c.id === e.target.value);
              if (found) onSelectCity(found);
            }}
            className="w-full min-h-[44px] px-3 rounded-lg bg-[#050b1d] border border-white/15 text-xs text-[#f0ead8] focus:outline-none focus:border-[#30e8c0]"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label} ({c.lat.toFixed(1)}°, {c.lon.toFixed(1)}°)
              </option>
            ))}
          </select>
        </div>

        {/* Toggles row */}
        <div className="lg:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/8 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-1.5 min-h-[36px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showEvents}
                onChange={(e) => {
                  setShowEvents(e.target.checked);
                  if (e.target.checked && events.length === 0) onLoadEvents?.();
                }}
                className="accent-amber-400"
              />
              <span className="inline-block w-2.5 h-2.5 rounded-sm bg-amber-400" />
              NASA EONET Events ({events.filter((e) => e.coordinates).length})
            </label>
            <label className="inline-flex items-center gap-1.5 min-h-[36px] text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showQuakes}
                onChange={(e) => {
                  setShowQuakes(e.target.checked);
                  if (e.target.checked && quakes.length === 0) onLoadQuakes?.();
                }}
                className="accent-rose-500"
              />
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-rose-500" />
              USGS M4.5+ Quakes ({quakes.filter((q) => q.coordinates).length})
            </label>
            <label className="inline-flex items-center gap-2 min-h-[36px] text-slate-300">
              <span>Overlay Opacity</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={overlayOpacity}
                onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                disabled={!activeOverlayLayer}
                className="w-24 accent-[#30e8c0] disabled:opacity-40"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {autoRotate ? 'Pause Spin' : 'Resume Spin'}
          </button>
        </div>
        </div>
      </div>

      {/* Main 3D Globe + Side Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <div className="xl:col-span-8 relative rounded-2xl border border-white/10 bg-[#020512] overflow-hidden h-[300px] sm:h-[380px] lg:min-h-[460px] touch-canvas">
          <GlobeErrorBoundary fallback={webglFallback}>
            <Canvas
              camera={{ position: [0, 0.9, 4.4], fov: 42 }}
              dpr={getAdaptiveDprRange(viewport.isMobileOrTablet)}
              className="touch-canvas"
            >
              <color attach="background" args={['#020512']} />
              <EarthScene
                baseLayerUrl={baseLayer?.wmsGlobeUrl ?? null}
                overlayLayerUrl={activeOverlayLayer?.wmsGlobeUrl ?? null}
                overlayOpacity={overlayOpacity}
                autoRotate={autoRotate}
                showEvents={showEvents}
                showQuakes={showQuakes}
                cities={cities}
                selectedCityId={selectedCity.id}
                events={events}
                quakes={quakes}
                onPick={handlePick}
                onTextureState={handleTextureState}
              />
            </Canvas>
          </GlobeErrorBoundary>

          {/* Compact honest overlay badge */}
          <div className="pointer-events-none absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-md bg-black/65 border border-white/15 text-slate-200">
              Drag/pinch to rotate & zoom · Tap pins
            </span>
            {isOffline ? (
              <span className="px-2.5 py-1 rounded-md bg-amber-950/85 border border-amber-400/40 text-amber-200 inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Offline mode
              </span>
            ) : textureStatus === 'loading' ? (
              <span className="px-2.5 py-1 rounded-md bg-black/65 border border-[#30e8c0]/40 text-[#30e8c0]">
                Loading NASA GIBS EPSG:4326…
              </span>
            ) : textureStatus === 'error' ? (
              <span className="px-2.5 py-1 rounded-md bg-rose-950/85 border border-rose-400/40 text-rose-200 inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> Imagery unavailable
              </span>
            ) : null}
          </div>

          {textureMessage && textureStatus === 'error' && (
            <div className="absolute bottom-3 left-3 right-3 rounded-lg bg-rose-950/90 border border-rose-400/40 px-3 py-2 text-xs text-rose-100">
              {textureMessage} Real geographic pins and coordinates remain active.
            </div>
          )}
        </div>

        {/* Info panel + Legend */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          <div className="rounded-2xl border border-white/10 bg-[#050b1d]/85 p-4 space-y-2.5 flex-1">
            <h3 className="text-sm font-semibold text-[#f0ead8]">Active Satellite Layer</h3>
            {activeDisplayLayer ? (
              <div className="space-y-2 text-xs">
                <div className="text-[#30e8c0] font-medium">{activeDisplayLayer.title}</div>
                <p className="text-slate-300 leading-relaxed">{activeDisplayLayer.description}</p>
                <div className="pt-2 border-t border-white/10 space-y-1 font-mono text-[11px] text-slate-400">
                  <div>Product: <span className="text-slate-200">{activeDisplayLayer.satelliteProduct ?? 'NASA GIBS'}</span></div>
                  <div>Resolution: <span className="text-slate-200">{activeDisplayLayer.resolution}</span></div>
                  <div>Cadence: <span className="text-slate-200">{activeDisplayLayer.temporalResolution ?? 'Daily'}</span></div>
                  <div>Date (UTC): <span className="text-slate-200">{activeDisplayLayer.layerId === 'BlueMarble_ShadedRelief_Bathymetry' ? 'Static reference composite' : activeDisplayLayer.date}</span></div>
                </div>
                {activeDisplayLayer.legendHint && (
                  <div className="rounded-lg bg-white/5 border border-white/10 p-2.5 text-[11px] text-slate-200">
                    <span className="font-semibold text-[#e8b84b]">Legend: </span>
                    {activeDisplayLayer.legendHint}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-400">Loading NASA Earthdata GIBS layer catalog…</p>
            )}
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#050b1d]/85 p-4 space-y-2 text-xs">
            <h3 className="text-sm font-semibold text-[#f0ead8]">Selected Pin Details</h3>
            {picked ? (
              <div className="space-y-1">
                <div className="font-medium text-[#30e8c0]">{picked.title}</div>
                <div className="text-[11px] text-slate-400">{picked.subtitle}</div>
                <div className="font-mono text-[11px] text-slate-300">
                  {picked.lat.toFixed(2)}° {picked.lat >= 0 ? 'N' : 'S'}, {Math.abs(picked.lon).toFixed(2)}° {picked.lon >= 0 ? 'E' : 'W'}
                </div>
                <p className="text-slate-300 leading-relaxed pt-1">{picked.detail}</p>
                {picked.url && /^https?:\/\//i.test(picked.url) && (
                  <a
                    href={picked.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-[#4ab8ff] hover:underline pt-1"
                  >
                    Open official source record →
                  </a>
                )}
              </div>
            ) : (
              <div className="space-y-1 text-slate-300">
                <div className="font-medium text-[#30e8c0]">{selectedCity.label}</div>
                <div className="font-mono text-[11px] text-slate-400">
                  {selectedCity.lat.toFixed(2)}°, {selectedCity.lon.toFixed(2)}°
                </div>
                <p className="text-slate-400 leading-relaxed">
                  Click any teal city pin, amber NASA EONET event, or rose USGS earthquake marker on the globe to inspect its real coordinates and details.
                </p>
              </div>
            )}
            <div className="pt-2 border-t border-white/8 flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-mono text-slate-400">
              <span>● Teal = Active city</span>
              <span>● Blue = City pin</span>
              <span>◆ Amber = EONET event</span>
              <span>● Rose = USGS M4.5+</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InteractiveEarthGlobe;
