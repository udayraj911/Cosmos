import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  EXPLORE_WORLDS,
  clampWorldIndex,
  stepWorldIndex,
  findWorldIndexByView,
} from './worldsCatalog.ts';

function run() {
  assert.equal(EXPLORE_WORLDS.length, 8, 'Must expose all 8 primary COSMOS worlds');

  const expectedOrder = [
    ['01', 'COSMIC EXPLORER', 'explorer', '/assets/cosmos-worlds/cosmic-explorer.webp'],
    ['02', 'COSMIC UNIVERSE', 'game', '/assets/cosmos-worlds/cosmic-universe.webp'],
    ['03', 'COSMIC BUILDER', 'builder', '/assets/cosmos-worlds/cosmic-builder.webp'],
    ['04', 'EARTH LAB', 'earth-lab', '/assets/cosmos-worlds/earth-lab.webp'],
    ['05', 'SPACE LAB', 'space-lab', '/assets/cosmos-worlds/space-lab.webp'],
    ['06', 'DATA STUDIO', 'data-studio', '/assets/cosmos-worlds/data-studio.webp'],
    ['07', 'SCIENCE LIBRARY', 'science-library', '/assets/cosmos-worlds/science-library.webp'],
    ['08', 'AI SCIENCE', 'ai-science', '/assets/cosmos-worlds/ai-science.webp'],
  ] as const;

  const seenLocalSrcs = new Set<string>();
  const seenFallbackUrls = new Set<string>();

  expectedOrder.forEach(([num, title, view, localSrc], idx) => {
    const world = EXPLORE_WORLDS[idx];
    assert.equal(world.indexLabel, num);
    assert.equal(world.title, title);
    assert.equal(world.view, view);
    assert.equal(world.localSrc, localSrc);
    assert.ok(
      world.fallbackUrl.startsWith('https://') || world.fallbackUrl.startsWith('/assets/cosmos-worlds/'),
      `Expected valid fallback source for ${title}`,
    );
    assert.ok(world.description.length > 15, `Description missing for ${title}`);
    assert.ok(world.imageAlt.length > 15, `Image alt text missing for ${title}`);
    assert.equal(findWorldIndexByView(view), idx);

    assert.ok(!seenLocalSrcs.has(world.localSrc), `Duplicate localSrc: ${world.localSrc}`);
    assert.ok(!seenFallbackUrls.has(world.fallbackUrl), `Duplicate fallbackUrl: ${world.fallbackUrl}`);
    seenLocalSrcs.add(world.localSrc);
    seenFallbackUrls.add(world.fallbackUrl);

    const diskPath = path.join(process.cwd(), 'public', world.localSrc.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Local image file missing on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 10_000, `Local image file appears corrupt/too small: ${diskPath}`);
  });

  const cosmicUniverse = EXPLORE_WORLDS[1];
  assert.equal(cosmicUniverse.subtitle, 'Creator & Quiz — Hand Gesture Universe Experience');
  assert.equal(cosmicUniverse.view, 'game');

  // Earth Lab and Space Lab preserve full planetary/solar disc visibility without cropping
  assert.equal(EXPLORE_WORLDS[3].imageFit, 'contain');
  assert.equal(EXPLORE_WORLDS[4].imageFit, 'contain');

  assert.equal(clampWorldIndex(-3), 0);
  assert.equal(clampWorldIndex(99), 7);
  assert.equal(clampWorldIndex(Number.NaN), 0);
  assert.equal(stepWorldIndex(0, -1), 0);
  assert.equal(stepWorldIndex(0, 1), 1);
  assert.equal(stepWorldIndex(7, 1), 7);
  assert.equal(stepWorldIndex(3, 2), 5);
  assert.equal(findWorldIndexByView('welcome'), 0);

  console.log('worldsCatalog unit checks passed (8/8 worlds, unique assets, and local files verified)');
}

run();
