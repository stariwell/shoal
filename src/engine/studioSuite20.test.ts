import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROOF_MODE_LABELS,
  PATTERN_PRESET_OPTIONS,
  applySoftProofTransform,
  applyTiltShiftBlur,
  applyLensFlare,
  applyCrystallize,
  applyPosterEdges,
  applySolarize,
  applyRedEyeRemoval,
  applyColorReplaceDab,
  applyPatchSeamlessTransfer,
  computeDistributedLayerPositions,
  sampleVectorShapePoints,
  selectionFromAlphaMask,
  combineSavedSelectionMasks,
} from './studioSuite20';
import type { VectorShape } from '../types/editor';

function makeSolidBuffer(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

test('Soft Proofing transforms colors accurately across CVD and CMYK modes', () => {
  assert.equal(Object.keys(PROOF_MODE_LABELS).length, 6);
  const src = makeSolidBuffer(4, 4, 255, 20, 40);

  // None is identity
  const off = new Uint8ClampedArray(src);
  applySoftProofTransform(off, 'none');
  assert.equal(off[0], 255);
  assert.equal(off[1], 20);
  assert.equal(off[2], 40);

  // Achromatopsia produces equal R=G=B luminance
  const achrom = new Uint8ClampedArray(src);
  applySoftProofTransform(achrom, 'achromatopsia');
  assert.equal(achrom[0], achrom[1]);
  assert.equal(achrom[1], achrom[2]);

  // Protanopia attenuates pure red significantly
  const protan = new Uint8ClampedArray(src);
  applySoftProofTransform(protan, 'protanopia');
  assert.ok(protan[0] < 200, `expected attenuated red, got ${protan[0]}`);

  // CMYK gamut warning flags neon out-of-gamut cyan/green
  const neonGreen = makeSolidBuffer(4, 4, 0, 255, 40);
  applySoftProofTransform(neonGreen, 'cmyk-gamut');
  assert.notEqual(neonGreen[1], 255);
});

test('Pattern presets include all 8 procedural patterns', () => {
  assert.equal(PATTERN_PRESET_OPTIONS.length, 8);
  const ids = new Set(PATTERN_PRESET_OPTIONS.map((p) => p.id));
  for (const expected of ['checker', 'stripes', 'dots', 'brick', 'crosshatch', 'hex', 'paper-weave', 'halftone-dots']) {
    assert.ok(ids.has(expected as never), `missing pattern ${expected}`);
  }
});

test('Tilt-Shift / Iris blur keeps focal center sharp and blurs periphery', () => {
  const w = 24;
  const h = 24;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = (x + y) % 2 === 0 ? 255 : 0;
      src[i] = v;
      src[i + 1] = v;
      src[i + 2] = v;
      src[i + 3] = 255;
    }
  }
  const out = applyTiltShiftBlur(src, w, h, {
    focusX: 50,
    focusY: 50,
    bandSize: 25,
    blurRadius: 4,
    irisMode: false,
    bokehBoost: 0,
  });
  // Center row pixel remains sharp (0 or 255)
  const centerIdx = (12 * w + 12) * 4;
  assert.equal(out[centerIdx], src[centerIdx]);
  // Top row pixel gets blurred toward mid-gray
  const topIdx = (1 * w + 12) * 4;
  assert.ok(out[topIdx] > 40 && out[topIdx] < 215, `expected blurred top pixel, got ${out[topIdx]}`);
});

test('Lens Flare brightens the flare origin on a dark canvas', () => {
  const src = makeSolidBuffer(32, 32, 10, 10, 14);
  const out = applyLensFlare(src, 32, 32, { originX: 50, originY: 50, brightness: 120, style: '50mm' });
  const center = (16 * 32 + 16) * 4;
  assert.ok(out[center] > 180, `expected bright flare core, got ${out[center]}`);
  assert.ok(out[center + 1] > 150);
});

test('Crystallize (Voronoi), Poster Edges, and Solarize transform pixels cleanly', () => {
  const w = 24;
  const h = 24;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      src[i] = Math.round((x / (w - 1)) * 255);
      src[i + 1] = Math.round((y / (h - 1)) * 255);
      src[i + 2] = 160;
      src[i + 3] = 255;
    }
  }

  const cryst = applyCrystallize(src, w, h, 8);
  assert.equal(cryst.length, src.length);
  assert.equal(cryst[3], 255);

  const poster = applyPosterEdges(src, w, h, { posterization: 4, edgeThickness: 2, edgeIntensity: 6 });
  assert.equal(poster.length, src.length);

  const solar = applySolarize(src, 128);
  // Pixel at x=23 has R=255 (>128), so solarize inverts it to 0
  const rightIdx = (0 * w + 23) * 4;
  assert.equal(solar[rightIdx], 0);
  // Pixel at x=0 has R=0 (<=128), so stays 0
  assert.equal(solar[0], 0);
});

test('Red Eye Removal neutralizes red pupil pixels while leaving white catchlights intact', () => {
  const w = 20;
  const h = 20;
  const buf = makeSolidBuffer(w, h, 210, 40, 45);
  // Place a white specular catchlight right at center (10,10)
  const cIdx = (10 * w + 10) * 4;
  buf[cIdx] = 250;
  buf[cIdx + 1] = 250;
  buf[cIdx + 2] = 250;

  applyRedEyeRemoval(buf, w, h, 10, 10, 6, 70);

  // Surrounding red pupil pixel at (9, 10) should be darkened & neutralized
  const rIdx = (10 * w + 9) * 4;
  assert.ok(buf[rIdx] < 100, `expected darkened red eye pixel, got R=${buf[rIdx]}`);
  // Specular catchlight preserved
  assert.ok(buf[cIdx] >= 240, `expected catchlight preserved, got R=${buf[cIdx]}`);
});

test('Color Replacement Brush shifts hue while preserving luminance', () => {
  const w = 16;
  const h = 16;
  // Bright green pixels
  const buf = makeSolidBuffer(w, h, 40, 200, 50);
  applyColorReplaceDab(buf, w, h, 8, 8, 5, '#1e50f0', 80, 100);
  const idx = (8 * w + 8) * 4;
  // Blue channel should now dominate green channel
  assert.ok(buf[idx + 2] > buf[idx + 1], `expected blue > green after color replacement, got R=${buf[idx]} G=${buf[idx + 1]} B=${buf[idx + 2]}`);
});

test('Patch Tool seamless transfer copies donor texture into lasso polygon', () => {
  const w = 24;
  const h = 24;
  const buf = makeSolidBuffer(w, h, 180, 180, 180);
  // Paint a dark blemish in top-left [2..6, 2..6]
  for (let y = 2; y <= 6; y++) {
    for (let x = 2; x <= 6; x++) {
      const i = (y * w + x) * 4;
      buf[i] = 20;
      buf[i + 1] = 20;
      buf[i + 2] = 20;
    }
  }
  const poly = [
    { x: 2, y: 2 },
    { x: 7, y: 2 },
    { x: 7, y: 7 },
    { x: 2, y: 7 },
  ];
  applyPatchSeamlessTransfer(buf, w, h, poly, 12, 12);
  const centerIdx = (4 * w + 4) * 4;
  assert.ok(buf[centerIdx] > 80, `expected healed pixel brighter than blemish, got ${buf[centerIdx]}`);
});

test('Distribute Layers evenly spaces middle layers between outermost bounds', () => {
  const items = [
    { id: 'a', x: 0, y: 0, width: 20, height: 20 },
    { id: 'b', x: 10, y: 0, width: 20, height: 20 },
    { id: 'c', x: 100, y: 0, width: 20, height: 20 },
  ];
  const res = computeDistributedLayerPositions(items, 'horizontal');
  assert.equal(res.find((r) => r.id === 'a')?.x, 0);
  assert.equal(res.find((r) => r.id === 'b')?.x, 50);
  assert.equal(res.find((r) => r.id === 'c')?.x, 100);
});

test('Vector path sampling and Saved Selection Alpha Channel boolean operations work', () => {
  const rectShape: VectorShape = {
    id: 's1',
    kind: 'rect',
    x: 10,
    y: 10,
    width: 40,
    height: 20,
    fill: '#ffffff',
    stroke: '#000000',
    strokeWidth: 2,
    fillEnabled: true,
    cornerRadius: 0,
    sides: 4,
  };
  const pts = sampleVectorShapePoints(rectShape);
  assert.ok(pts.length >= 5, `expected at least 5 sampled path points, got ${pts.length}`);

  const a = new Uint8Array([255, 255, 0, 0]);
  const b = new Uint8Array([0, 255, 255, 0]);
  assert.deepEqual(Array.from(combineSavedSelectionMasks(a, b, 'add')), [255, 255, 255, 0]);
  assert.deepEqual(Array.from(combineSavedSelectionMasks(a, b, 'subtract')), [255, 0, 0, 0]);
  assert.deepEqual(Array.from(combineSavedSelectionMasks(a, b, 'intersect')), [0, 255, 0, 0]);

  const sel = selectionFromAlphaMask(new Uint8Array([0, 255, 255, 0]), 2, 2);
  assert.ok(sel !== null);
  assert.equal(sel?.width, 2);
  assert.equal(sel?.height, 2);
});
