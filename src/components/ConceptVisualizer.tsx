import React, { useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';

export type VisualModelId =
  | 'kepler'
  | 'ohms_law'
  | 'snell'
  | 'ph_scale'
  | 'greenhouse_forcing'
  | 'half_life'
  | 'normal_dist'
  | 'transit_depth';

interface ConceptVisualizerProps {
  modelId: VisualModelId;
}

export const ConceptVisualizer: React.FC<ConceptVisualizerProps> = ({ modelId }) => {
  const [a, setA] = useState(1.52); // AU (Mars default)
  const [voltage, setVoltage] = useState(12);
  const [resistance, setResistance] = useState(6);
  const [theta1, setTheta1] = useState(40);
  const [n2, setN2] = useState(1.5); // glass
  const [ph, setPh] = useState(8.1); // modern ocean surface approx
  const [co2, setCo2] = useState(425); // ppm
  const [halfLife, setHalfLife] = useState(5);
  const [sigma, setSigma] = useState(1.0);
  const [rpSolar, setRpSolar] = useState(1.0); // Earth radii
  const [rStarSolar, setRStarSolar] = useState(1.0); // Solar radii

  const header = (title: string, subtitle: string) => (
    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
      <div className="flex items-center gap-2">
        <SlidersHorizontal className="w-4 h-4 text-[#30e8c0]" />
        <div>
          <h4 className="text-sm font-semibold text-[#f0ead8]">{title}</h4>
          <p className="text-[11px] text-slate-400">{subtitle}</p>
        </div>
      </div>
      <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 px-2 py-0.5 rounded bg-amber-500/10 border border-amber-400/30">
        Interactive Equation Model
      </span>
    </div>
  );

  if (modelId === 'kepler') {
    const periodYr = Math.sqrt(a * a * a);
    const pts = Array.from({ length: 40 }, (_, i) => {
      const au = 0.3 + (i / 39) * 9.7;
      const t = Math.sqrt(au * au * au);
      const x = 35 + ((au - 0.3) / 9.7) * 285;
      const y = 130 - (t / Math.sqrt(1000)) * 105;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
    const curX = 35 + ((a - 0.3) / 9.7) * 285;
    const curY = 130 - (periodYr / Math.sqrt(1000)) * 105;

    return (
      <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-4">
        {header('Kepler’s Third Law (Sun-Mass Star)', 'T² = a³ (T in Earth years, a in Astronomical Units)')}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div className="space-y-2 text-xs">
            <label className="block text-slate-300">
              Semi-major axis <span className="font-mono text-[#30e8c0]">{a.toFixed(2)} AU</span>
              <input type="range" min={0.3} max={10} step={0.05} value={a} onChange={(e) => setA(Number(e.target.value))} className="w-full accent-[#30e8c0] mt-1" />
            </label>
            <p className="font-mono text-sm text-[#f0ead8]">
              Orbital Period T ≈ <span className="text-[#e8b84b] font-semibold">{periodYr.toFixed(2)} years</span> ({(periodYr * 365.25).toFixed(0)} days)
            </p>
            <p className="text-[11px] text-slate-400">Reference points: Mercury ~0.39 AU, Earth 1.00 AU, Mars ~1.52 AU, Jupiter ~5.20 AU.</p>
          </div>
          <svg viewBox="0 0 340 150" className="w-full h-36 bg-slate-950/60 rounded-lg border border-white/10" role="img" aria-label="Kepler third law curve">
            <line x1="35" y1="130" x2="320" y2="130" stroke="#475569" strokeWidth="1" />
            <line x1="35" y1="20" x2="35" y2="130" stroke="#475569" strokeWidth="1" />
            <path d={pts} fill="none" stroke="#30e8c0" strokeWidth="2.2" />
            <circle cx={curX} cy={curY} r="5" fill="#e8b84b" />
            <text x="175" y="146" fill="#94a3b8" fontSize="10" textAnchor="middle">Semi-major axis a (AU)</text>
            <text x="12" y="75" fill="#94a3b8" fontSize="10" transform="rotate(-90 12 75)" textAnchor="middle">Period (yr)</text>
          </svg>
        </div>
      </div>
    );
  }

  if (modelId === 'ohms_law') {
    const current = voltage / resistance;
    const power = voltage * current;
    return (
      <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-4">
        {header('Ohm’s Law & Electrical Power', 'I = V / R   and   P = V · I')}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-3">
            <label className="block text-slate-300">
              Voltage V = <span className="font-mono text-[#30e8c0]">{voltage} V</span>
              <input type="range" min={1} max={24} step={1} value={voltage} onChange={(e) => setVoltage(Number(e.target.value))} className="w-full accent-[#30e8c0] mt-1" />
            </label>
            <label className="block text-slate-300">
              Resistance R = <span className="font-mono text-[#4ab8ff]">{resistance} Ω</span>
              <input type="range" min={1} max={50} step={1} value={resistance} onChange={(e) => setResistance(Number(e.target.value))} className="w-full accent-[#4ab8ff] mt-1" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3 font-mono">
            <div className="rounded-lg bg-white/5 border border-white/10 p-3">
              <div className="text-[10px] text-slate-400">CURRENT (I)</div>
              <div className="text-xl text-[#30e8c0] font-semibold mt-1">{current.toFixed(2)} A</div>
            </div>
            <div className="rounded-lg bg-white/5 border border-white/10 p-3">
              <div className="text-[10px] text-slate-400">POWER (P)</div>
              <div className="text-xl text-[#e8b84b] font-semibold mt-1">{power.toFixed(1)} W</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (modelId === 'snell') {
    const rad1 = (theta1 * Math.PI) / 180;
    const sin2 = Math.min(1, Math.sin(rad1) / n2);
    const theta2 = (Math.asin(sin2) * 180) / Math.PI;
    const rad2 = (theta2 * Math.PI) / 180;
    const cx = 170;
    const cy = 75;
    const len = 64;
    const ix = cx - Math.sin(rad1) * len;
    const iy = cy - Math.cos(rad1) * len;
    const tx = cx + Math.sin(rad2) * len;
    const ty = cy + Math.cos(rad2) * len;
    return (
      <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-4">
        {header('Snell’s Law of Refraction', 'n₁ · sin(θ₁) = n₂ · sin(θ₂) with air n₁ = 1.00')}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center text-xs">
          <div className="space-y-3">
            <label className="block text-slate-300">
              Angle of incidence θ₁ = <span className="font-mono text-[#e8b84b]">{theta1}°</span>
              <input type="range" min={5} max={80} step={1} value={theta1} onChange={(e) => setTheta1(Number(e.target.value))} className="w-full accent-[#e8b84b] mt-1" />
            </label>
            <label className="block text-slate-300">
              Medium refractive index n₂ = <span className="font-mono text-[#4ab8ff]">{n2.toFixed(2)}</span>
              <input type="range" min={1.0} max={2.42} step={0.02} value={n2} onChange={(e) => setN2(Number(e.target.value))} className="w-full accent-[#4ab8ff] mt-1" />
            </label>
            <p className="font-mono text-sm text-[#f0ead8]">
              Refracted angle θ₂ = <span className="text-[#30e8c0] font-semibold">{theta2.toFixed(1)}°</span>
            </p>
            <p className="text-[11px] text-slate-400">Water ≈ 1.33 · Glass ≈ 1.50 · Diamond ≈ 2.42</p>
          </div>
          <svg viewBox="0 0 340 150" className="w-full h-36 bg-slate-950/60 rounded-lg border border-white/10" role="img" aria-label="Refraction ray diagram">
            <rect x="0" y="75" width="340" height="75" fill="#1e3a5f" opacity="0.45" />
            <line x1="0" y1="75" x2="340" y2="75" stroke="#94a3b8" strokeWidth="1" />
            <line x1="170" y1="10" x2="170" y2="140" stroke="#64748b" strokeDasharray="4 4" strokeWidth="1" />
            <line x1={ix} y1={iy} x2={cx} y2={cy} stroke="#e8b84b" strokeWidth="2.5" />
            <line x1={cx} y1={cy} x2={tx} y2={ty} stroke="#30e8c0" strokeWidth="2.5" />
            <text x="10" y="20" fill="#cbd5e1" fontSize="10">Air (n₁ = 1.00)</text>
            <text x="10" y="138" fill="#93c5fd" fontSize="10">Medium (n₂ = {n2.toFixed(2)})</text>
          </svg>
        </div>
      </div>
    );
  }

  if (modelId === 'ph_scale') {
    const hConc = Math.pow(10, -ph);
    const label = ph < 6.5 ? 'Acidic' : ph > 7.5 ? 'Basic (Alkaline)' : 'Near Neutral';
    return (
      <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-4">
        {header('Logarithmic pH Scale', 'pH = −log₁₀[H⁺] · Each 1.0 change is a 10× shift in acidity')}
        <div className="space-y-3 text-xs">
          <div className="h-4 rounded-full bg-gradient-to-r from-rose-500 via-emerald-400 to-indigo-500 relative">
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-6 rounded bg-white border border-slate-900"
              style={{ left: `${(ph / 14) * 100}%` }}
            />
          </div>
          <label className="block text-slate-300">
            pH = <span className="font-mono text-[#30e8c0] font-semibold">{ph.toFixed(1)}</span> ({label})
            <input type="range" min={0} max={14} step={0.1} value={ph} onChange={(e) => setPh(Number(e.target.value))} className="w-full accent-[#30e8c0] mt-1" />
          </label>
          <p className="font-mono text-slate-200">
            [H⁺] ≈ <span className="text-[#e8b84b]">{hConc.toExponential(2)} mol/L</span> · Ocean surface dropped ~0.1 pH (~26% more H⁺) since pre-industrial times.
          </p>
        </div>
      </div>
    );
  }

  if (modelId === 'greenhouse_forcing') {
    const forcing = 5.35 * Math.log(co2 / 280);
    const pathD = Array.from({ length: 40 }, (_, i) => {
      const c = 280 + (i / 39) * 520;
      const f = 5.35 * Math.log(c / 280);
      const x = 35 + ((c - 280) / 520) * 285;
      const y = 128 - (f / 6.0) * 102;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
    const curX = 35 + ((co2 - 280) / 520) * 285;
    const curY = 128 - (forcing / 6.0) * 102;
    return (
      <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-4">
        {header('CO₂ Radiative Forcing Approximation', 'ΔF ≈ 5.35 · ln(C / 280) W/m² (IPCC AR6 approximation)')}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center text-xs">
          <div className="space-y-2">
            <label className="block text-slate-300">
              Atmospheric CO₂: <span className="font-mono text-[#30e8c0]">{co2} ppm</span>
              <input type="range" min={280} max={800} step={5} value={co2} onChange={(e) => setCo2(Number(e.target.value))} className="w-full accent-[#30e8c0] mt-1" />
            </label>
            <p className="font-mono text-sm text-[#f0ead8]">
              ΔF ≈ <span className="text-[#e8b84b] font-semibold">+{forcing.toFixed(2)} W/m²</span> vs. 280 ppm
            </p>
            <p className="text-[11px] text-slate-400">280 ppm ≈ pre-industrial baseline · ~425 ppm ≈ 2025 NOAA global mean · 560 ppm = doubling (≈ 3.7 W/m²).</p>
          </div>
          <svg viewBox="0 0 340 150" className="w-full h-36 bg-slate-950/60 rounded-lg border border-white/10" role="img" aria-label="CO2 radiative forcing curve">
            <line x1="35" y1="128" x2="320" y2="128" stroke="#475569" strokeWidth="1" />
            <line x1="35" y1="20" x2="35" y2="128" stroke="#475569" strokeWidth="1" />
            <path d={pathD} fill="none" stroke="#f59e0b" strokeWidth="2.2" />
            <circle cx={curX} cy={curY} r="5" fill="#30e8c0" />
            <text x="175" y="145" fill="#94a3b8" fontSize="10" textAnchor="middle">CO₂ (ppm)</text>
            <text x="12" y="75" fill="#94a3b8" fontSize="10" transform="rotate(-90 12 75)" textAnchor="middle">W/m²</text>
          </svg>
        </div>
      </div>
    );
  }

  if (modelId === 'half_life') {
    const pathD = Array.from({ length: 40 }, (_, i) => {
      const t = (i / 39) * 30;
      const frac = Math.pow(0.5, t / halfLife);
      const x = 35 + (t / 30) * 285;
      const y = 128 - frac * 102;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
    const remAt10 = Math.pow(0.5, 10 / halfLife) * 100;
    return (
      <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-4">
        {header('Exponential Radioactive Decay', 'N(t) = N₀ · (1/2)^(t / t½)')}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center text-xs">
          <div className="space-y-2">
            <label className="block text-slate-300">
              Half-life t½ = <span className="font-mono text-[#30e8c0]">{halfLife} units</span>
              <input type="range" min={1} max={20} step={0.5} value={halfLife} onChange={(e) => setHalfLife(Number(e.target.value))} className="w-full accent-[#30e8c0] mt-1" />
            </label>
            <p className="font-mono text-sm text-[#f0ead8]">
              Remaining at t = 10: <span className="text-[#e8b84b] font-semibold">{remAt10.toFixed(1)}%</span>
            </p>
          </div>
          <svg viewBox="0 0 340 150" className="w-full h-36 bg-slate-950/60 rounded-lg border border-white/10" role="img" aria-label="Exponential decay curve">
            <line x1="35" y1="128" x2="320" y2="128" stroke="#475569" strokeWidth="1" />
            <line x1="35" y1="20" x2="35" y2="128" stroke="#475569" strokeWidth="1" />
            <path d={pathD} fill="none" stroke="#b070ff" strokeWidth="2.2" />
            <text x="175" y="145" fill="#94a3b8" fontSize="10" textAnchor="middle">Elapsed time (t)</text>
          </svg>
        </div>
      </div>
    );
  }

  if (modelId === 'normal_dist') {
    const pathD = Array.from({ length: 60 }, (_, i) => {
      const z = -4 + (i / 59) * 8;
      const pdf = (1 / (sigma * Math.sqrt(2 * Math.PI))) * Math.exp(-0.5 * Math.pow(z / sigma, 2));
      const x = 35 + ((z + 4) / 8) * 285;
      const y = 128 - Math.min(1, pdf / 0.85) * 102;
      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
    return (
      <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-4">
        {header('Normal (Gaussian) Distribution', 'f(x) = (1 / σ√(2π)) · exp(−(x − μ)² / 2σ²)')}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center text-xs">
          <div className="space-y-2">
            <label className="block text-slate-300">
              Standard deviation σ = <span className="font-mono text-[#4ab8ff]">{sigma.toFixed(2)}</span>
              <input type="range" min={0.5} max={2.5} step={0.05} value={sigma} onChange={(e) => setSigma(Number(e.target.value))} className="w-full accent-[#4ab8ff] mt-1" />
            </label>
            <p className="text-[11px] text-slate-300">
              Empirical rule: ~68% within ±1σ, ~95% within ±2σ, ~99.7% within ±3σ of the mean μ.
            </p>
          </div>
          <svg viewBox="0 0 340 150" className="w-full h-36 bg-slate-950/60 rounded-lg border border-white/10" role="img" aria-label="Normal distribution curve">
            <line x1="35" y1="128" x2="320" y2="128" stroke="#475569" strokeWidth="1" />
            <path d={pathD} fill="none" stroke="#4ab8ff" strokeWidth="2.2" />
            <text x="175" y="145" fill="#94a3b8" fontSize="10" textAnchor="middle">x − μ (mean = 0)</text>
          </svg>
        </div>
      </div>
    );
  }

  // transit_depth
  const rpOverRstar = (rpSolar * 6371) / (rStarSolar * 696340);
  const depthPpm = rpOverRstar * rpOverRstar * 1_000_000;
  const dipPx = Math.min(72, Math.max(4, (depthPpm / 10000) * 70));
  const lcPath = `M 20 40 L 110 40 L 125 ${40 + dipPx} L 215 ${40 + dipPx} L 230 40 L 320 40`;
  return (
    <div className="rounded-xl border border-white/10 bg-[#020512]/80 p-4 space-y-4">
      {header('Exoplanet Transit Light Curve', 'Transit Depth ΔF / F ≈ (R_planet / R_star)²')}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center text-xs">
        <div className="space-y-2.5">
          <label className="block text-slate-300">
            Planet Radius = <span className="font-mono text-[#30e8c0]">{rpSolar.toFixed(1)} R⊕</span>
            <input type="range" min={0.5} max={12} step={0.5} value={rpSolar} onChange={(e) => setRpSolar(Number(e.target.value))} className="w-full accent-[#30e8c0] mt-1" />
          </label>
          <label className="block text-slate-300">
            Host Star Radius = <span className="font-mono text-[#e8b84b]">{rStarSolar.toFixed(2)} R☉</span>
            <input type="range" min={0.2} max={2.0} step={0.05} value={rStarSolar} onChange={(e) => setRStarSolar(Number(e.target.value))} className="w-full accent-[#e8b84b] mt-1" />
          </label>
          <p className="font-mono text-sm text-[#f0ead8]">
            Depth ≈ <span className="text-[#4ab8ff] font-semibold">{depthPpm.toFixed(0)} ppm</span> ({(depthPpm / 10000).toFixed(4)}%)
          </p>
        </div>
        <svg viewBox="0 0 340 140" className="w-full h-36 bg-slate-950/60 rounded-lg border border-white/10" role="img" aria-label="Exoplanet transit light curve">
          <path d={lcPath} fill="none" stroke="#e8b84b" strokeWidth="2.4" />
          <text x="170" y="130" fill="#94a3b8" fontSize="10" textAnchor="middle">Time during transit</text>
          <text x="20" y="25" fill="#cbd5e1" fontSize="10">Star Brightness (normalized)</text>
        </svg>
      </div>
    </div>
  );
};

export default ConceptVisualizer;
