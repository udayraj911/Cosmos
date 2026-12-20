import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import {
  sanitizeSvgString,
  sanitizeSvgToNode,
  svgAttrToReactProp,
  type SafeSvgNode,
} from './safeSvg';
import { CosmicDiagram } from '../components/CosmicDiagram';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
const win = dom.window as unknown as Window & typeof globalThis;

function renderSafeAst(node: SafeSvgNode | null, key = 'root'): React.ReactNode {
  if (!node) return null;
  if (node.type === 'text') return node.value;

  const props: Record<string, unknown> = { key };
  for (const [attr, val] of Object.entries(node.attrs)) {
    props[svgAttrToReactProp(attr)] = val;
  }

  const children = node.children.map((child, idx) =>
    renderSafeAst(child, `${key}-${idx}`),
  );
  return React.createElement(node.tag, props, children.length > 0 ? children : undefined);
}

function runTest(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (err) {
    console.error(`FAIL ${name}`);
    throw err;
  }
}

runTest('rejects script tags regardless of casing', () => {
  const input =
    '<svg viewBox="0 0 100 100"><script>alert(1)</script><SCRIPT>evil()</SCRIPT><circle cx="50" cy="50" r="20" fill="#2266ff"/></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(!/<script/i.test(out), `script leaked: ${out}`);
    assert.ok(!/alert\(|evil\(/i.test(out), `script body leaked: ${out}`);
    assert.ok(out.includes('<circle'), `valid circle missing: ${out}`);
  }
});

runTest('strips inline event handlers across casings', () => {
  const input =
    '<svg onload="alert(1)" viewBox="0 0 100 100"><circle cx="50" cy="50" r="20" onclick="evil()" onmouseover="x()" OnFocus="y()" onanimationstart="z()" fill="#30e8c0"/></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(!/on[a-z]+=/i.test(out), `event handler leaked: ${out}`);
    assert.ok(out.includes('<circle'), `valid circle missing: ${out}`);
  }
});

runTest('rejects foreignObject and embedded HTML', () => {
  const input =
    '<svg viewBox="0 0 100 100"><foreignObject x="0" y="0" width="100" height="100"><div><img src="x" onerror="alert(1)"/>secret html</div></foreignObject><rect x="1" y="1" width="10" height="10" fill="red"/></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(!/foreignobject|<div|<img|onerror|secret html/i.test(out), `foreignObject leaked: ${out}`);
    assert.ok(out.includes('<rect'), `valid rect missing: ${out}`);
  }
});

runTest('rejects iframe, object, embed, style, and animate while preserving valid SVG line', () => {
  const input =
    '<svg viewBox="0 0 100 100"><line x1="0" y1="0" x2="100" y2="100" stroke="#fff"/><iframe src="https://evil.example"></iframe><object data="evil.swf"></object><embed src="evil.swf"/><style>body{background:url(https://evil.example/x)}</style><animate attributeName="fill" values="red;blue"/></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(
      !/iframe|object|embed|<style|<animate|evil\.example|evil\.swf|background:/i.test(out),
      `forbidden element leaked: ${out}`,
    );
    assert.ok(out.includes('<line'), `valid line missing: ${out}`);
  }
});

runTest('does not leak payloads placed after HTML5 embed breakout', () => {
  const input =
    '<svg viewBox="0 0 100 100"><embed src="evil.swf"/><style>body{background:url(https://evil.example/x)}</style><script>alert(1)</script><img src="x" onerror="alert(2)"/></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(
      !/embed|<style|<script|<img|onerror|evil\.swf|evil\.example|alert\(/i.test(out),
      `breakout payload leaked: ${out}`,
    );
  }
});

runTest('rejects javascript, vbscript, data, and obfuscated URL schemes', () => {
  const input =
    '<svg viewBox="0 0 100 100"><a href="javascript:alert(1)"><text x="5" y="15">link</text></a><circle cx="50" cy="50" r="10" fill="java\nscript:alert(1)" stroke="vbscript:msgbox(1)"/><rect x="0" y="0" width="10" height="10" fill="data:image/svg+xml;base64,PHN2Zz4="/></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(!/javascript|vbscript|data:|<a\b|href=/i.test(out), `unsafe URL leaked: ${out}`);
  }
});

runTest('rejects external href, xlink:href, image, use, and feImage references', () => {
  const input =
    '<svg viewBox="0 0 100 100" xmlns:xlink="http://www.w3.org/1999/xlink"><image href="https://evil.example/a.png" width="10" height="10"/><use xlink:href="https://evil.example/s.svg#x"/><feImage href="https://evil.example/f.png"/><circle cx="10" cy="10" r="5" fill="#4ab8ff"/></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(!/<image|<use|<feimage|xlink:href|href=|evil\.example/i.test(out), `external ref leaked: ${out}`);
    assert.ok(out.includes('<circle'), `valid circle missing: ${out}`);
  }
});

runTest('rejects unsafe CSS url() and style attrs while preserving safe local gradient fragment refs', () => {
  const input =
    '<svg viewBox="0 0 100 100"><defs><linearGradient id="safeGrad"><stop offset="0%" stop-color="#4ab8ff"/><stop offset="100%" stop-color="#30e8c0"/></linearGradient></defs><rect x="0" y="0" width="50" height="50" fill="url(#safeGrad)" style="background:url(https://evil.example/track)"/><rect x="50" y="0" width="50" height="50" fill="url(https://evil.example/evil)" clip-path="url(javascript:alert(1))"/></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(!/style=|evil\.example|javascript:/i.test(out), `unsafe CSS leaked: ${out}`);
    assert.ok(out.includes('url(#safeGrad)'), `safe local url(#safeGrad) lost: ${out}`);
    assert.ok(/lineargradient/i.test(out), `linearGradient lost: ${out}`);
  }
});

runTest('rejects non-SVG markup, disallowed xmlns, data attributes, and oversized payloads', () => {
  assert.equal(sanitizeSvgString('<div><script>alert(1)</script>hello</div>', win), '');
  assert.equal(sanitizeSvgToNode('<div>hello</div>', win), null);

  const huge = `<svg>${'<circle cx="1" cy="1" r="1"/>'.repeat(3000)}</svg>`;
  assert.equal(sanitizeSvgString(huge, win), '');

  const attrTest =
    '<svg viewBox="0 0 100 100" xmlns="http://evil.example/ns" data-payload="alert(1)"><circle cx="10" cy="10" r="5" fill="#fff" data-x="1"/></svg>';
  const clean = sanitizeSvgString(attrTest, win);
  assert.ok(!/evil\.example|data-payload|data-x/i.test(clean), `disallowed attr leaked: ${clean}`);
  assert.ok(clean.includes('<circle'), `valid circle missing: ${clean}`);
});

runTest('strips text inside forbidden style and foreignObject elements', () => {
  const input =
    '<svg viewBox="0 0 100 100"><style>*{background:red}</style><foreignObject><span>sneaky</span></foreignObject><text x="10" y="20" fill="#fff">Valid label</text></svg>';
  const clean = sanitizeSvgString(input, win);
  const rendered = renderToStaticMarkup(renderSafeAst(sanitizeSvgToNode(input, win)) as React.ReactElement);
  for (const out of [clean, rendered]) {
    assert.ok(!/background:red|sneaky|<style|foreignobject/i.test(out), `forbidden content leaked: ${out}`);
    assert.ok(out.includes('Valid label'), `valid text missing: ${out}`);
  }
});

runTest('preserves legitimate scientific sine-wave SVG diagram', () => {
  const input =
    '<svg viewBox="0 0 200 100" role="img" aria-label="Sine wave"><defs><linearGradient id="waveGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#4ab8ff"/><stop offset="100%" stop-color="#30e8c0"/></linearGradient></defs><line x1="10" y1="50" x2="190" y2="50" stroke="#64748b" stroke-width="1"/><path d="M 10 50 Q 55 10 100 50 T 190 50" fill="none" stroke="url(#waveGrad)" stroke-width="2"/><text x="10" y="15" fill="#e2e8f0" font-size="10">y = sin(x)</text></svg>';
  const ast = sanitizeSvgToNode(input, win);
  assert.ok(ast && ast.type === 'element' && ast.tag === 'svg', 'expected valid SVG root AST');
  const rendered = renderToStaticMarkup(renderSafeAst(ast) as React.ReactElement);
  assert.ok(rendered.includes('<path'), 'path missing');
  assert.ok(rendered.includes('<line'), 'line missing');
  assert.ok(rendered.includes('y = sin(x)'), 'label missing');
  assert.ok(rendered.includes('url(#waveGrad)'), 'gradient ref missing');
});

runTest('escapes structured CosmicDiagram text and sanitizes planet colors', () => {
  const specs = [
    { kind: 'earth' as const },
    {
      kind: 'planet' as const,
      name: '<script>alert(1)</script>',
      color: 'url(javascript:evil)',
      distanceLy: 4.2,
      size: 1.5,
    },
    { kind: 'black-hole' as const },
    { kind: 'wormhole' as const },
  ];

  for (const spec of specs) {
    const html = renderToStaticMarkup(React.createElement(CosmicDiagram, { diagram: spec }));
    assert.ok(!/<script/i.test(html), `raw script tag rendered: ${html}`);
    assert.ok(!/javascript:/i.test(html), `javascript URL rendered: ${html}`);
    if (spec.kind === 'planet') {
      assert.ok(html.includes('&lt;script&gt;'), `planet name not escaped: ${html}`);
      assert.ok(html.includes('#30e8c0'), `invalid color did not fall back: ${html}`);
    }
  }
});

console.log('All 12 automated SVG security tests passed.');
