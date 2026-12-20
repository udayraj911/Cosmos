import createDOMPurify from 'dompurify';

export const ALLOWED_SVG_TAGS = [
  'svg',
  'g',
  'circle',
  'ellipse',
  'rect',
  'line',
  'polyline',
  'polygon',
  'path',
  'text',
  'tspan',
  'defs',
  'linearGradient',
  'radialGradient',
  'stop',
  'clipPath',
  'title',
  'desc',
] as const;

const ALLOWED_SVG_TAG_SET = new Set<string>(
  ALLOWED_SVG_TAGS.map((t) => t.toLowerCase()),
);

const TAG_CANONICAL_NAME = new Map<string, string>(
  ALLOWED_SVG_TAGS.map((t) => [t.toLowerCase(), t]),
);

export const FORBIDDEN_SVG_TAGS = [
  'script',
  'foreignObject',
  'iframe',
  'object',
  'embed',
  'style',
  'animate',
  'animateMotion',
  'animateTransform',
  'set',
  'discard',
  'image',
  'feImage',
  'use',
  'a',
  'link',
  'meta',
  'base',
  'html',
  'head',
  'body',
  'video',
  'audio',
  'canvas',
  'form',
  'input',
  'button',
  'textarea',
  'select',
] as const;

export const ALLOWED_SVG_ATTRS = [
  'id',
  'class',
  'xmlns',
  'viewBox',
  'width',
  'height',
  'preserveAspectRatio',
  'role',
  'aria-label',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'dx',
  'dy',
  'd',
  'points',
  'fill',
  'fill-opacity',
  'fill-rule',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'opacity',
  'transform',
  'font-size',
  'font-family',
  'font-weight',
  'font-style',
  'text-anchor',
  'dominant-baseline',
  'letter-spacing',
  'offset',
  'stop-color',
  'stop-opacity',
  'gradientUnits',
  'gradientTransform',
  'clip-path',
  'clip-rule',
  'vector-effect',
] as const;

const ALLOWED_SVG_ATTR_SET = new Set<string>(
  ALLOWED_SVG_ATTRS.map((a) => a.toLowerCase()),
);

const SAFE_LOCAL_URL_RE = /^url\(\s*#[a-zA-Z][a-zA-Z0-9_-]*\s*\)$/;
const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20}|rgba?\(\s*[\d.,%\s]+\)|hsla?\(\s*[\d.,%\sdeg]+\)|none|currentColor|transparent|inherit)$/;
const SAFE_CLASS_RE = /^[a-zA-Z0-9_\s:/.-]+$/;
const UNSAFE_VALUE_RE = /javascript:|vbscript:|data:|expression\s*\(|@import|<|>|&#|\\\w/i;
const SAFE_SVG_XMLNS = 'http://www.w3.org/2000/svg';

export type SafeSvgNode =
  | { type: 'text'; value: string }
  | {
      type: 'element';
      tag: string;
      attrs: Record<string, string>;
      children: SafeSvgNode[];
    };

export function isSafeSvgAttribute(name: string, rawValue: string): boolean {
  const lowerName = name.toLowerCase();
  if (!ALLOWED_SVG_ATTR_SET.has(lowerName)) return false;
  if (lowerName.startsWith('on')) return false;
  if (lowerName === 'href' || lowerName === 'xlink:href' || lowerName === 'style') return false;

  const value = rawValue.trim();
  // Strip ASCII control chars & whitespace check for obfuscated schemes (e.g. java\nscript:)
  const compact = value.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
  if (
    compact.includes('javascript:') ||
    compact.includes('vbscript:') ||
    compact.includes('data:') ||
    compact.includes('expression(') ||
    compact.includes('@import') ||
    UNSAFE_VALUE_RE.test(value)
  ) {
    return false;
  }

  if (lowerName === 'xmlns') {
    return value === SAFE_SVG_XMLNS;
  }

  if (lowerName === 'clip-path') {
    return value === 'none' || SAFE_LOCAL_URL_RE.test(value);
  }

  if (lowerName === 'fill' || lowerName === 'stroke' || lowerName === 'stop-color') {
    return SAFE_LOCAL_URL_RE.test(value) || SAFE_COLOR_RE.test(value);
  }

  if (lowerName.includes('url(') || value.toLowerCase().includes('url(')) {
    return false;
  }

  if (lowerName === 'class') {
    return SAFE_CLASS_RE.test(value);
  }

  if (lowerName === 'id') {
    return /^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(value);
  }

  return value.length <= 2048;
}

function getPurifier(win: Window & typeof globalThis) {
  const purifier = createDOMPurify(win);
  purifier.addHook('uponSanitizeAttribute', (_node, data) => {
    const attrName = data.attrName ?? '';
    const attrValue = data.attrValue ?? '';
    if (!isSafeSvgAttribute(attrName, attrValue)) {
      data.keepAttr = false;
    }
  });
  return purifier;
}

/**
 * Sanitizes an untrusted SVG string using DOMPurify with a strict SVG-only allowlist.
 * Returns a clean SVG markup string, or empty string if no valid <svg> root remains.
 */
export function sanitizeSvgString(
  rawSvg: string,
  windowLike?: Window & typeof globalThis,
): string {
  if (typeof rawSvg !== 'string' || !rawSvg.trim()) return '';
  if (rawSvg.length > 64_000) return '';

  const win = windowLike ?? (typeof window !== 'undefined' ? window : undefined);
  if (!win) return '';

  const purifier = getPurifier(win);
  const cleaned = purifier.sanitize(rawSvg, {
    ALLOWED_TAGS: [...ALLOWED_SVG_TAGS],
    FORBID_TAGS: [...FORBIDDEN_SVG_TAGS],
    ALLOWED_ATTR: [...ALLOWED_SVG_ATTRS],
    FORBID_ATTR: ['style', 'href', 'xlink:href', 'src', 'srcset', 'formaction', 'background', 'poster'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOW_UNKNOWN_PROTOCOLS: false,
    RETURN_TRUSTED_TYPE: false,
  });

  if (typeof cleaned !== 'string' || !cleaned.trim()) return '';

  // Verify the sanitized markup parses cleanly as an SVG document with a root <svg>.
  const parser = new win.DOMParser();
  const doc = parser.parseFromString(cleaned, 'text/html');
  const rootSvg = doc.body.querySelector('svg');
  if (!rootSvg) return '';

  return rootSvg.outerHTML;
}

function domNodeToSafeNode(node: Node): SafeSvgNode | null {
  if (node.nodeType === 3) {
    const text = node.textContent ?? '';
    return text.trim() ? { type: 'text', value: text } : null;
  }

  if (node.nodeType !== 1) return null;

  const el = node as Element;
  const lowerTag = el.tagName.toLowerCase();
  if (!ALLOWED_SVG_TAG_SET.has(lowerTag)) return null;

  const canonicalTag = TAG_CANONICAL_NAME.get(lowerTag) ?? lowerTag;
  const attrs: Record<string, string> = {};

  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i];
    if (isSafeSvgAttribute(attr.name, attr.value)) {
      attrs[attr.name] = attr.value.trim();
    }
  }

  const children: SafeSvgNode[] = [];
  for (let i = 0; i < el.childNodes.length; i++) {
    const child = domNodeToSafeNode(el.childNodes[i]);
    if (child) children.push(child);
  }

  return {
    type: 'element',
    tag: canonicalTag,
    attrs,
    children,
  };
}

/**
 * Sanitizes an untrusted SVG string with DOMPurify and converts the sanitized DOM tree
 * into a strict typed AST suitable for pure React rendering (no dangerouslySetInnerHTML).
 */
export function sanitizeSvgToNode(
  rawSvg: string,
  windowLike?: Window & typeof globalThis,
): SafeSvgNode | null {
  const win = windowLike ?? (typeof window !== 'undefined' ? window : undefined);
  if (!win) return null;

  const cleanSvg = sanitizeSvgString(rawSvg, win);
  if (!cleanSvg) return null;

  const parser = new win.DOMParser();
  const doc = parser.parseFromString(cleanSvg, 'image/svg+xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) return null;

  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') return null;

  return domNodeToSafeNode(root);
}

const SVG_ATTR_TO_REACT: Record<string, string> = {
  class: 'className',
  'aria-label': 'aria-label',
  viewbox: 'viewBox',
  preserveaspectratio: 'preserveAspectRatio',
  'fill-opacity': 'fillOpacity',
  'fill-rule': 'fillRule',
  'stroke-width': 'strokeWidth',
  'stroke-opacity': 'strokeOpacity',
  'stroke-dasharray': 'strokeDasharray',
  'stroke-dashoffset': 'strokeDashoffset',
  'stroke-linecap': 'strokeLinecap',
  'stroke-linejoin': 'strokeLinejoin',
  'stroke-miterlimit': 'strokeMiterlimit',
  'font-size': 'fontSize',
  'font-family': 'fontFamily',
  'font-weight': 'fontWeight',
  'font-style': 'fontStyle',
  'text-anchor': 'textAnchor',
  'dominant-baseline': 'dominantBaseline',
  'letter-spacing': 'letterSpacing',
  'stop-color': 'stopColor',
  'stop-opacity': 'stopOpacity',
  gradientunits: 'gradientUnits',
  gradienttransform: 'gradientTransform',
  'clip-path': 'clipPath',
  'clip-rule': 'clipRule',
  'vector-effect': 'vectorEffect',
};

export function svgAttrToReactProp(attrName: string): string {
  const lower = attrName.toLowerCase();
  return SVG_ATTR_TO_REACT[lower] ?? attrName;
}
