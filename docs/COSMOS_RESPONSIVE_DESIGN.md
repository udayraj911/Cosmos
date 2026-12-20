# COSMOS — Universal Responsive Design Architecture

**Phase:** 11 — COSMOS Universal Responsive Design  
**Updated:** 2026-12-20

---

## 1. Unified Architecture & Device Categories

COSMOS runs as a single responsive React + Vite + Express + Three.js application without separate mobile or desktop forks. Layout, navigation density, WebGL pixel ratios, and touch interactions adapt dynamically via Tailwind responsive breakpoints paired with the runtime `useViewport()` hook (`src/hooks/useViewport.ts`).

| Category | Width / Orientation Rule (`useViewport`) | Target Viewports |
| --- | --- | --- |
| **Mobile** | `width < 768` or short landscape (`width > height && height <= 520 && width < 960`) | `360×800`, `390×844`, `430×932`, `568×320`, `844×390`, `932×430` |
| **Tablet** | `!isMobile && width < 1180` | `768×1024`, `820×1180`, `1024×768`, `1180×820` |
| **Laptop** | `!isMobile && !isTablet && width < 1680` | `1280×720`, `1366×768`, `1440×900`, `1536×864` |
| **Desktop / Ultrawide** | `width >= 1680` | `1920×1080`, `2560×1080+` |

Additional viewport signals exposed by `useViewport`:
- `isMobileOrTablet` (`isMobile || isTablet`) for touch-friendly drawers, bottom sheets, and capped DPR.
- `isLandscape`, `isPortrait`, `isShortLandscape` (`height <= 520`) for compact HUD density on landscape phones.
- `isCoarsePointer` (`matchMedia('(pointer: coarse)')`) for pointer/touch vs fine-mouse behavior.

---

## 2. Global CSS, Safe Areas & Accessibility Helpers (`src/index.css` & `index.html`)

- **Viewport Meta (`index.html`):** Includes `viewport-fit=cover` with pinch-zoom preserved (does not lock `user-scalable=no`).
- **Safe-Area Utilities:** `.pb-safe` (`env(safe-area-inset-bottom, 0px)`) and `.pt-safe` (`env(safe-area-inset-top, 0px)`) protect fixed bottom action docks, sticky composers, and top navigation on notched phones.
- **Dynamic Viewport & Overflow Guard:** Global `body` locks horizontal overflow (`overflow-x: hidden`), uses `overflow-y: auto`, and screens use `dvh` sizing where appropriate so mobile virtual keyboards and browser chrome do not clip controls.
- **Custom Cursor & Coarse Pointer Isolation:** The glowing `.custom-cursor` ring is enabled only under `@media (hover: hover) and (pointer: fine)` and hidden under `@media (hover: none), (pointer: coarse)` as well as inside `body.workspace-cursor` and `body.builder-active`.
- **Touch & Scroll Utilities:** `.touch-canvas` (`touch-action: none; user-select: none`) isolates Three.js/canvas gestures from accidental page scrolling, while `.scrollbar-hide` supports clean horizontal tab strips and mobile carousels.
- **Touch Target Discipline:** Interactive buttons, tabs, links, and selects enforce `min-h-[44px]` / `h-11` (`sm:h-9` on fine-pointer desktop where appropriate) on mobile and tablet viewports.

---

## 3. Navigation, Chrome & Entry Flow

- **Neural COSMOS Portal (`src/components/WelcomeScreen.tsx` & `src/components/RegistryBio.tsx`):** Preserves the authentication-first portal entry point across all screen sizes. Key Portal, Google Sign-In, Biometric Scan, and Telemetry Deck modals use responsive padding (`p-4 sm:p-6`), scrollable `max-h-[90dvh]` sheets, and accessible `min-h-[44px]` controls.
- **Platform Navigation (`src/components/PlatformNav.tsx`):**
  - Desktop/Laptop: persistent top bar with inline navigation links and account/utility actions.
  - Mobile/Tablet: compact top bar with a slide-over navigation drawer containing all world routes (`Explore Worlds`, `Cosmic Explorer`, `Cosmic Universe`, `Cosmic Builder`, `Earth Lab`, `Space Lab`, `Data Studio`, `Science Library`, `AI Science`), user status, and sign-out controls.
- **Floating Chrome & Modals (`src/App.tsx`, `FloatingJarvis.tsx`, `HamburgerMenu.tsx`, `LiveTranslatorModal.tsx`, `SmartSearchModal.tsx`, `HolographicBiometricLock.tsx`, `GestureTutorialWidget.tsx`, `LegalPage.tsx`):**
  - Modals scale cleanly from full-width/bottom-sheet proportions on phones (`max-w-[calc(100vw-1.5rem)]`, `max-h-[90dvh]`) to centered panels on desktop.
  - Floating J.A.R.V.I.S., Tactical Settings, Smart Search, and Live Translate docks respect safe areas and avoid overlapping primary navigation bars or short-landscape HUDs.

---

## 4. World Selector & 3D Simulation Modules

- **Explore Worlds (`src/components/ExploreWorlds.tsx`):** Maintains the exact 8-world sequence (`01 Cosmic Explorer` through `08 AI Science`, with `02 Cosmic Universe` between Explorer and Builder). Supports responsive horizontal scroll-snap cards on mobile/tablet (`touch-pan-x` / `snap-x`), wheel-to-horizontal navigation on desktop, and responsive typography/card widths bounded for `2560px+` ultrawide displays.
- **Adaptive 3D Rendering (`src/utils/webglUtils.ts`):**
  - `detectSoftwareWebGL()` inspects the WebGL renderer string (`SwiftShader`, `llvmpipe`, `softpipe`, Microsoft Basic Render) and caps pixel ratio at `1` under software rasterization.
  - `getAdaptivePixelRatio(isMobileOrTablet)` caps hardware DPR at `1.5` on mobile/tablet and `2` on laptop/desktop.
  - `getAdaptiveDprRange(isMobileOrTablet)` feeds `@react-three/fiber` `<Canvas dpr={...}>`.
  - `getTouchDistance()` computes Euclidean pinch distances for multi-touch 3D zoom.
- **3D & Gesture Workspaces (`CosmicExplorer.tsx`, `DetailsSidebar.tsx`, `ObjectInspector.tsx`, `SectionOverlay.tsx`, `CosmicBuilder.tsx`, `CosmicGame.tsx`, `KnowledgeQuest.tsx`, `InteractiveEarthGlobe.tsx`):**
  - Single-finger drag orbits camera/globe; two-finger pinch zooms smoothly (`touch-canvas`); vertical page scroll stays isolated when interacting outside the canvas.
  - Heavy sidebars (`DetailsSidebar`, `ObjectInspector`, Builder property inspectors) collapse into toggleable bottom/side drawers on `<lg` screens so the 3D viewport stays unobstructed even on `360×800` and `568×320`.

---

## 5. Scientific Labs, Interactive Charts, Library & AI Workspace

- **Adaptive SVG Charts (`src/components/DataChart.tsx` & `src/components/DataStudioChart.tsx`):**
  - `ResizeObserver` measures container width dynamically and selects a compact `460` SVG `viewBox` width below `520px` (with tighter margins and reduced X-axis tick density) or `760` on wider layouts.
  - `DataStudioChart` keeps an equirectangular `760` coordinate space specifically when `chartType === 'map'` so static `CONTINENT_PATHS` remain geographically aligned across all container widths.
  - Both chart engines support unified mouse, pointer, and touch scrubbing (`onPointerDown`, `onPointerMove`, `onTouchStart`, `onTouchMove` with `touch-pan-y` for vertical page scroll compatibility) plus tap-to-inspect map markers.
- **Earth Lab & Space Lab (`src/components/EarthLab.tsx`, `src/components/SpaceLab.tsx`):**
  - Responsive hero heights (`h-[190px] sm:h-[260px] lg:h-[300px]`), horizontally scrollable `min-h-[44px]` tab bars, stacking filter grids (`grid-cols-1 sm:grid-cols-3`), and automatic conversion from multi-column desktop data tables (`hidden md:block`) into mobile stacked cards (`md:hidden`) for Seismic Events, Near-Earth Objects, and Exoplanets.
- **Data Studio (`src/components/DataStudio.tsx`):**
  - On `<lg` screens, the dataset/saved-workspace catalog collapses into an expandable `"Browse Datasets & Saved Workspaces"` drawer (closed by default so charts, summary statistics, and **Explain This Graph** lead immediately on phones and tablets; auto-closes upon loading a dataset).
  - Summary metrics reflow smoothly (`grid-cols-2 sm:grid-cols-4 xl:grid-cols-8`).
- **Science Library (`src/components/ScienceLibrary.tsx`):**
  - Uses a `<lg` master-detail flow: topic list first, transitioning to the article reader with a sticky `← All Topics` (`min-h-[44px]`) return bar on selection, while keeping the side-by-side 12-column desktop split on `lg+`.
- **AI Science (`src/components/AiScience.tsx`):**
  - Persists multi-session chat history in `localStorage` (`cosmos_ai_sessions_v1`) with `New Chat`, session switching, and delete actions in a desktop sidebar / `<lg` collapsible history drawer (`showHistoryDrawer`).
  - Horizontally scrollable mode strip (`min-h-[44px]`), auto-scrolling `55dvh` message thread, and sticky bottom prompt composer (`pb-safe`) that remains reachable when the on-screen keyboard opens.
