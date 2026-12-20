let cachedSoftwareWebGL: boolean | null = null;

/**
 * Detects software WebGL rasterizers (e.g., SwiftShader, llvmpipe) so 3D scenes
 * can cap pixel ratio and keep frame times interactive on mobile/low-GPU devices.
 */
export function detectSoftwareWebGL(): boolean {
  if (cachedSoftwareWebGL !== null) return cachedSoftwareWebGL;
  if (typeof document === 'undefined') {
    cachedSoftwareWebGL = false;
    return false;
  }

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) {
      cachedSoftwareWebGL = true;
      return true;
    }

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');

    cachedSoftwareWebGL = /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(
      renderer,
    );
    return cachedSoftwareWebGL;
  } catch {
    cachedSoftwareWebGL = false;
    return false;
  }
}

export function getAdaptivePixelRatio(isMobileOrTablet: boolean): number {
  if (typeof window === 'undefined') return 1;
  if (detectSoftwareWebGL()) return 1;
  const raw = window.devicePixelRatio || 1;
  return Math.min(raw, isMobileOrTablet ? 1.5 : 2);
}

export function getAdaptiveDprRange(isMobileOrTablet: boolean): [number, number] {
  if (detectSoftwareWebGL()) return [1, 1];
  return [1, isMobileOrTablet ? 1.5 : 2];
}

export function getTouchDistance(
  t1: { clientX: number; clientY: number },
  t2: { clientX: number; clientY: number },
): number {
  const dx = t1.clientX - t2.clientX;
  const dy = t1.clientY - t2.clientY;
  return Math.hypot(dx, dy);
}
