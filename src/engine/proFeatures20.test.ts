import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGuideLayoutPositions,
  clampFloatRect,
  computeNextUntitledName,
  createDefaultFloatRect,
  pickNextActiveTabId,
} from './documentTabs';
import {
  applyAutoColor,
  applyAutoTone,
  applyBlackAndWhiteMixer,
  applyBlendIfAlpha,
  applyChannelMixer,
  applyDistortSpherize,
  applyDistortTwirl,
  applyDistortWave,
  applyEqualize,
  applyMatchColor,
  applySelectiveColor,
  applyShadowsHighlights,
  computeGrowOrSimilarSelection,
  computeRulerMeasurement,
  renderProceduralClouds,
} from './proFilters';

function makeRgba(w: number, h: number, fn: (x: number, y: number) => [number, number, number, number]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a] = fn(x, y);
      const i = (y * w + x) * 4;
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = a;
    }
  }
  return out;
}

test('computeNextUntitledName produces unique sequential Untitled document names', () => {
  assert.equal(computeNextUntitledName([]), 'Untitled-1');
  assert.equal(computeNextUntitledName(['Untitled-1']), 'Untitled-2');
  assert.equal(computeNextUntitledName(['Untitled-1', 'Untitled-2', 'Photo']), 'Untitled-3');
  assert.equal(computeNextUntitledName(['Untitled-2']), 'Untitled-1');
});

test('floating pop-out window rects cascade and clamp cleanly inside viewport bounds', () => {
  const r0 = createDefaultFloatRect(0, 1200, 800);
  const r1 = createDefaultFloatRect(1, 1200, 800);
  assert.ok(r1.x > r0.x);
  assert.ok(r1.y > r0.y);

  const clamped = clampFloatRect({ x: -50, y: 9999, width: 100, height: 100 }, 900, 600);
  assert.ok(clamped.width >= 280);
  assert.ok(clamped.height >= 220);
  assert.ok(clamped.x >= 4);
  assert.ok(clamped.y <= 600 - 64);
});

test('pickNextActiveTabId chooses adjacent visible tab when closing or minimizing active tab', () => {
  const tabs = [
    { id: 'a', windowState: 'docked' as const },
    { id: 'b', windowState: 'docked' as const },
    { id: 'c', windowState: 'minimized' as const },
    { id: 'd', windowState: 'floating' as const },
  ];
  assert.equal(pickNextActiveTabId(tabs, 'b'), 'a');
  assert.equal(pickNextActiveTabId(tabs, 'a'), 'b');
  assert.equal(pickNextActiveTabId([{ id: 'only', windowState: 'minimized' }], 'only'), null);
  assert.equal(
    pickNextActiveTabId(
      [
        { id: 'a', windowState: 'minimized' },
        { id: 'b', windowState: 'minimized' },
      ],
      'a',
    ),
    null,
  );
});

test('buildGuideLayoutPositions computes columns, rows, gutters, and margins accurately', () => {
  const guides = buildGuideLayoutPositions(1200, 900, {
    columns: 3,
    rows: 2,
    columnGutter: 20,
    rowGutter: 0,
    marginTop: 50,
    marginBottom: 50,
    marginLeft: 60,
    marginRight: 60,
  });
  const verticals = guides.filter((g) => g.axis === 'v').map((g) => g.pos);
  const horizontals = guides.filter((g) => g.axis === 'h').map((g) => g.pos);
  assert.ok(verticals.includes(60));
  assert.ok(verticals.includes(1140));
  assert.equal(verticals.length, 6);
  assert.deepEqual(horizontals, [50, 850, 450]);
});

test('applyAutoTone stretches narrow dynamic range across 0..255', () => {
  const lowContrast = makeRgba(16, 16, (x) => [80 + x * 4, 90 + x * 3, 100 + x * 2, 255]);
  const stretched = applyAutoTone(lowContrast);
  let minR = 255;
  let maxR = 0;
  for (let i = 0; i < stretched.length; i += 4) {
    if (stretched[i] < minR) minR = stretched[i];
    if (stretched[i] > maxR) maxR = stretched[i];
  }
  assert.ok(minR < 20);
  assert.ok(maxR > 235);
});

test('applyAutoColor neutralizes heavy color cast', () => {
  const warmCast = makeRgba(12, 12, (x, y) => [180 + (x % 30), 120 + (y % 20), 60 + (x % 15), 255]);
  const balanced = applyAutoColor(warmCast);
  let rSum = 0;
  let bSum = 0;
  const n = 144;
  for (let i = 0; i < balanced.length; i += 4) {
    rSum += balanced[i];
    bSum += balanced[i + 2];
  }
  const avgDiffBefore = Math.abs(190 - 67);
  const avgDiffAfter = Math.abs(rSum / n - bSum / n);
  assert.ok(avgDiffAfter < avgDiffBefore);
});

test('applyEqualize spreads compressed luminance distribution', () => {
  const dark = makeRgba(16, 16, (x, y) => [20 + ((x + y) % 30), 20 + ((x + y) % 30), 20 + ((x + y) % 30), 255]);
  const eq = applyEqualize(dark);
  let maxL = 0;
  for (let i = 0; i < eq.length; i += 4) {
    if (eq[i] > maxL) maxL = eq[i];
  }
  assert.ok(maxL > 200);
});

test('applyBlackAndWhiteMixer applies 6-channel hue weights into grayscale', () => {
  const redBlue = makeRgba(4, 1, (x) => (x < 2 ? [240, 20, 20, 255] : [20, 20, 240, 255]));
  const bw = applyBlackAndWhiteMixer(redBlue, {
    reds: 150,
    yellows: 60,
    greens: 40,
    cyans: 60,
    blues: -20,
    magentas: 80,
  });
  assert.equal(bw[0], bw[1]);
  assert.equal(bw[1], bw[2]);
  assert.ok(bw[0] > bw[8]);
});

test('applyChannelMixer supports 3x3 RGB channel swaps and monochrome output', () => {
  const px = new Uint8ClampedArray([200, 50, 10, 255]);
  const swapped = applyChannelMixer(new Uint8ClampedArray(px), {
    redFromR: 0, redFromG: 0, redFromB: 100,
    greenFromR: 0, greenFromG: 100, greenFromB: 0,
    blueFromR: 100, blueFromG: 0, blueFromB: 0,
    monochrome: false,
  });
  assert.equal(swapped[0], 10);
  assert.equal(swapped[1], 50);
  assert.equal(swapped[2], 200);

  const mono = applyChannelMixer(new Uint8ClampedArray(px), {
    redFromR: 50, redFromG: 50, redFromB: 0,
    greenFromR: 0, greenFromG: 100, greenFromB: 0,
    blueFromR: 0, blueFromG: 0, blueFromB: 100,
    monochrome: true,
  });
  assert.equal(mono[0], mono[1]);
  assert.equal(mono[1], mono[2]);
});

test('applySelectiveColor targets reds without altering pure blues', () => {
  const px = new Uint8ClampedArray([230, 30, 30, 255, 20, 30, 230, 255]);
  const out = applySelectiveColor(px, { range: 'reds', cyan: 80, magenta: 0, yellow: 0, black: 0 });
  assert.ok(out[0] < 230);
  assert.equal(out[4], 20);
  assert.equal(out[6], 230);
});

test('applyShadowsHighlights lifts dark shadows and recovers bright highlights', () => {
  const px = new Uint8ClampedArray([25, 25, 25, 255, 240, 240, 240, 255]);
  const out = applyShadowsHighlights(px, { shadows: 70, highlights: 60, midtoneContrast: 0 });
  assert.ok(out[0] > 25);
  assert.ok(out[4] < 240);
});

test('applyMatchColor transfers color statistics from a warm source onto a cool target', () => {
  const target = makeRgba(8, 8, (x) => [40 + x * 4, 80 + x * 4, 180 + x * 4, 255]);
  const source = makeRgba(8, 8, (x) => [210 + x * 2, 130 + x * 2, 50 + x * 2, 255]);
  const matched = applyMatchColor(new Uint8ClampedArray(target), source, { luminance: 100, colorIntensity: 100, fade: 0 });
  assert.ok(matched[0] > target[0]);
  assert.ok(matched[2] < target[2]);
});

test('Spherize, Twirl, and Wave geometric distortions displace pixels cleanly', () => {
  const grid = makeRgba(24, 24, (x, y) => ((x + y) % 4 === 0 ? [255, 255, 255, 255] : [10, 20, 30, 255]));
  const sph = applyDistortSpherize(new Uint8ClampedArray(grid), 24, 24, 75);
  const tw = applyDistortTwirl(new Uint8ClampedArray(grid), 24, 24, 140, 90);
  const wv = applyDistortWave(new Uint8ClampedArray(grid), 24, 24, 6, 12, 0);
  assert.equal(sph.length, grid.length);
  assert.equal(tw.length, grid.length);
  assert.equal(wv.length, grid.length);

  const diffCount = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
    let c = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i]) c++;
    return c;
  };
  assert.ok(diffCount(grid, sph) > 5);
  assert.ok(diffCount(grid, tw) > 5);
  assert.ok(diffCount(grid, wv) > 5);
});

test('renderProceduralClouds generates Clouds and Difference Clouds between FG and BG colors', () => {
  const clouds = renderProceduralClouds(32, 32, '#102030', '#f0e0d0', 42, false);
  assert.equal(clouds.length, 32 * 32 * 4);
  let minV = 255;
  let maxV = 0;
  for (let i = 0; i < clouds.length; i += 4) {
    if (clouds[i] < minV) minV = clouds[i];
    if (clouds[i] > maxV) maxV = clouds[i];
    assert.equal(clouds[i + 3], 255);
  }
  assert.ok(maxV - minV > 20);

  const diff = renderProceduralClouds(32, 32, '#ffffff', '#000000', 42, true, clouds);
  assert.equal(diff.length, clouds.length);
});

test('applyBlendIfAlpha knocks out dark shadows and bright highlights non-destructively', () => {
  const px = new Uint8ClampedArray([
    10, 10, 10, 255,
    128, 128, 128, 255,
    250, 250, 250, 255,
  ]);
  applyBlendIfAlpha(px, { enabled: true, blackMin: 40, blackMax: 40, whiteMin: 220, whiteMax: 220 });
  assert.equal(px[3], 0);
  assert.equal(px[7], 255);
  assert.equal(px[11], 0);
});

test('computeGrowOrSimilarSelection expands contiguous regions for Grow and global regions for Similar', () => {
  const strip = makeRgba(10, 1, (x) => (x < 3 || (x >= 5 && x <= 6) ? [220, 20, 20, 255] : [20, 20, 220, 255]));
  const seed = new Uint8Array(10);
  seed[0] = 255;
  const seedSel = {
    type: 'mask' as const,
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    mask: seed,
    maskWidth: 10,
    maskHeight: 1,
  };

  const grown = computeGrowOrSimilarSelection(seedSel, strip, 10, 1, 25, 'grow');
  assert.ok(grown && grown.mask);
  assert.equal(grown.mask[0], 255);
  assert.equal(grown.mask[1], 255);
  assert.equal(grown.mask[2], 255);
  assert.equal(grown.mask[3], 0);
  assert.equal(grown.mask[5], 0);

  const similar = computeGrowOrSimilarSelection(seedSel, strip, 10, 1, 25, 'similar');
  assert.ok(similar && similar.mask);
  assert.equal(similar.mask[0], 255);
  assert.equal(similar.mask[2], 255);
  assert.equal(similar.mask[5], 255);
  assert.equal(similar.mask[6], 255);
  assert.equal(similar.mask[3], 0);
});

test('computeRulerMeasurement returns exact dx, dy, distance, angle, and straighten delta', () => {
  const m = computeRulerMeasurement(10, 20, 110, 20);
  assert.equal(m.dx, 100);
  assert.equal(m.dy, 0);
  assert.ok(Math.abs(m.distance - 100) < 0.01);
  assert.ok(Math.abs(m.angleDeg) < 0.01);
  assert.ok(Math.abs(m.straightenDeg) < 0.01);

  const tilted = computeRulerMeasurement(0, 0, 100, 10);
  assert.ok(tilted.angleDeg > 5);
  assert.ok(Math.abs(tilted.straightenDeg + tilted.angleDeg) < 0.05);
});
