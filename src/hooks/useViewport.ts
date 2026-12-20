import { useEffect, useState } from 'react';

export type DeviceCategory = 'mobile' | 'tablet' | 'laptop' | 'desktop';

export interface ViewportInfo {
  width: number;
  height: number;
  device: DeviceCategory;
  isMobile: boolean;
  isTablet: boolean;
  isMobileOrTablet: boolean;
  isLaptop: boolean;
  isDesktop: boolean;
  isLandscape: boolean;
  isPortrait: boolean;
  isShortLandscape: boolean;
  isCoarsePointer: boolean;
}

function readViewport(): ViewportInfo {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const height = typeof window !== 'undefined' ? window.innerHeight : 800;
  const isLandscape = width > height;
  const isShortLandscape = isLandscape && height <= 520;
  const isCoarsePointer =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;

  // Treat short landscape phones (e.g. 844x390, 932x430) as mobile so 3D HUD & bars stay compact
  const isMobile = width < 768 || (isShortLandscape && width < 960);
  const isTablet = !isMobile && width < 1180;
  const isLaptop = !isMobile && !isTablet && width < 1680;
  const isDesktop = width >= 1680;

  const device: DeviceCategory = isMobile
    ? 'mobile'
    : isTablet
      ? 'tablet'
      : isLaptop
        ? 'laptop'
        : 'desktop';

  return {
    width,
    height,
    device,
    isMobile,
    isTablet,
    isMobileOrTablet: isMobile || isTablet,
    isLaptop,
    isDesktop,
    isLandscape,
    isPortrait: !isLandscape,
    isShortLandscape,
    isCoarsePointer,
  };
}

export function useViewport(): ViewportInfo {
  const [viewport, setViewport] = useState<ViewportInfo>(readViewport);

  useEffect(() => {
    let rafId: number | null = null;
    const handleResize = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        setViewport(readViewport());
      });
    };

    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('orientationchange', handleResize, { passive: true });
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return viewport;
}
