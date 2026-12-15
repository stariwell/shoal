import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAdaptivePerformanceBudget, probeGpuCapabilities } from './gpuEngine';
import {
  applyQuickSelectBrushDab,
  computeMaskBounds,
  computeSelectionStrokeMask,
  computeSubjectSelectionFromBorders,
  createMagicWandMaskSelection,
  createSelectionFromAlphaChannel,
  extractMaskBoundaryPoints,
  rasterizeSelectionToMask,
  refineSelectionMask,
} from './selectionMask';

function makeRgbaGrid(w: number, h: number, fill: [number, number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    data[i * 4] = fill[0];
    data[i * 4 + 1] = fill[1];
    data[i * 4 + 2] = fill[2];
    data[i * 4 + 3] = fill[3];
  }
  return data;
}

function paintRect(
  data: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  rgba: [number, number, number, number],
) {
  for (let y = y0; y < y0 + rh; y++) {
    for (let x = x0; x < x0 + rw; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = rgba[0];
      data[idx + 1] = rgba[1];
      data[idx + 2] = rgba[2];
      data[idx + 3] = rgba[3];
    }
  }
}

test('computeAdaptivePerformanceBudget locks mobile 60fps and scales responsibly', () => {
  const desktop = computeAdaptivePerformanceBudget({
    isMobile: false,
    performanceMode: 'adaptive',
    docWidth: 1920,
    docHeight: 1080,
    brushSize: 40,
    isHeavyPhysics: true,
  });
  const mobileAdaptive = computeAdaptivePerformanceBudget({
    isMobile: true,
    performanceMode: 'adaptive',
    docWidth: 1920,
    docHeight: 1080,
    brushSize: 80,
    isHeavyPhysics: true,
  });
  const mobileBattery = computeAdaptivePerformanceBudget({
    isMobile: true,
    performanceMode: 'battery',
    docWidth: 1920,
    docHeight: 1080,
    brushSize: 80,
    isHeavyPhysics: true,
  });

  assert.equal(desktop.previewScale, 1);
  assert.ok(mobileAdaptive.previewScale < 1);
  assert.ok(mobileAdaptive.maxDabsPerSegment < desktop.maxDabsPerSegment);
  assert.ok(mobileAdaptive.minStepPx > desktop.minStepPx);
  assert.ok(mobileBattery.previewScale <= mobileAdaptive.previewScale);
});

test('probeGpuCapabilities degrades cleanly to canvas2d in headless Node', async () => {
  const caps = await probeGpuCapabilities();
  assert.equal(caps.activeBackend, 'canvas2d');
  assert.equal(caps.webgpuSupported, false);
  assert.equal(caps.webgl2Supported, false);
});

test('createMagicWandMaskSelection creates an exact non-rectangular L-shape pixel mask', () => {
  const w = 40;
  const h = 40;
  const data = makeRgbaGrid(w, h, [255, 255, 255, 255]);
  // Paint a blue L-shape
  paintRect(data, w, 5, 5, 10, 25, [20, 80, 220, 255]);
  paintRect(data, w, 5, 20, 25, 10, [20, 80, 220, 255]);

  const { selection: sel, selectedCount } = createMagicWandMaskSelection(data, w, h, 8, 8, 25);
  assert.ok(sel);
  assert.ok(selectedCount > 200);
  assert.equal(sel.type, 'mask');
  assert.ok(sel.mask);
  assert.equal(sel.x, 5);
  assert.equal(sel.y, 5);
  assert.equal(sel.width, 25);
  assert.equal(sel.height, 25);
  // Corner outside the L-shape inside its bounding box MUST NOT be selected!
  assert.equal(sel.mask[10 * w + 25], 0);
  // Inside both arms of the L-shape MUST be selected!
  assert.equal(sel.mask[8 * w + 8], 255);
  assert.equal(sel.mask[25 * w + 25], 255);
});

test('applyQuickSelectBrushDab adds matching regions and subtracts cleanly', () => {
  const w = 64;
  const h = 48;
  const data = makeRgbaGrid(w, h, [245, 245, 245, 255]);
  // Two adjacent colored regions (red on left, blue on right)
  paintRect(data, w, 6, 8, 22, 28, [220, 40, 60, 255]);
  paintRect(data, w, 28, 8, 22, 28, [30, 90, 230, 255]);

  const { selection: addedRed } = applyQuickSelectBrushDab({
    existingMask: null,
    rgba: data,
    width: w,
    height: h,
    cx: 16,
    cy: 20,
    brushRadius: 8,
    tolerance: 30,
    mode: 'add',
  });
  assert.ok(addedRed && addedRed.mask);
  assert.equal(addedRed.mask[20 * w + 16], 255);
  assert.equal(addedRed.mask[20 * w + 38], 0);
  assert.equal(addedRed.mask[2 * w + 2], 0);

  const { selection: addedBoth } = applyQuickSelectBrushDab({
    existingMask: addedRed.mask,
    rgba: data,
    width: w,
    height: h,
    cx: 38,
    cy: 20,
    brushRadius: 8,
    tolerance: 30,
    mode: 'add',
  });
  assert.ok(addedBoth && addedBoth.mask);
  assert.equal(addedBoth.mask[20 * w + 16], 255);
  assert.equal(addedBoth.mask[20 * w + 38], 255);

  const { selection: subtractedBlue } = applyQuickSelectBrushDab({
    existingMask: addedBoth.mask,
    rgba: data,
    width: w,
    height: h,
    cx: 38,
    cy: 20,
    brushRadius: 8,
    tolerance: 30,
    mode: 'subtract',
  });
  assert.ok(subtractedBlue && subtractedBlue.mask);
  assert.equal(subtractedBlue.mask[20 * w + 38], 0);
  assert.equal(subtractedBlue.mask[20 * w + 16], 255);
});

test('refineSelectionMask supports expand, contract, and smooth feathering', () => {
  const w = 40;
  const h = 40;
  const baseSel = { type: 'rect' as const, x: 12, y: 12, width: 16, height: 16 };

  const expanded = refineSelectionMask(baseSel, w, h, { expandPx: 3, featherPx: 0, smoothPx: 0 });
  assert.ok(expanded && expanded.mask);
  const expBounds = computeMaskBounds(expanded.mask, w, h);
  assert.ok(expBounds);
  assert.ok(expBounds.width >= 20 && expBounds.height >= 20);

  const contracted = refineSelectionMask(baseSel, w, h, { expandPx: -3, featherPx: 0, smoothPx: 0 });
  assert.ok(contracted && contracted.mask);
  const conBounds = computeMaskBounds(contracted.mask, w, h);
  assert.ok(conBounds);
  assert.ok(conBounds.width <= 12 && conBounds.height <= 12);

  const feathered = refineSelectionMask(baseSel, w, h, { expandPx: 0, featherPx: 4, smoothPx: 1 });
  assert.ok(feathered && feathered.mask);
  let partialCount = 0;
  for (let i = 0; i < feathered.mask.length; i++) {
    if (feathered.mask[i] > 0 && feathered.mask[i] < 255) partialCount++;
  }
  assert.ok(partialCount > 20, 'Feathering should produce smooth anti-aliased intermediate alpha values');
});

test('extractMaskBoundaryPoints finds perimeter points of a pixel mask', () => {
  const w = 30;
  const h = 30;
  const mask = rasterizeSelectionToMask({ type: 'ellipse', x: 6, y: 6, width: 18, height: 18 }, w, h);
  const pts = extractMaskBoundaryPoints(mask, w, h);
  assert.ok(pts.length >= 20);
  for (let i = 0; i < pts.length; i += 2) {
    assert.ok(pts[i] >= 5 && pts[i] <= 24);
    assert.ok(pts[i + 1] >= 5 && pts[i + 1] <= 24);
  }
});

test('computeSubjectSelectionFromBorders isolates foreground subject from solid and gradient backdrops', () => {
  const w = 48;
  const h = 48;
  // Smooth sky-blue gradient background
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      data[idx] = 200 + Math.round((y / h) * 30);
      data[idx + 1] = 215 + Math.round((x / w) * 20);
      data[idx + 2] = 240;
      data[idx + 3] = 255;
    }
  }
  // Vivid crimson subject centered in frame
  paintRect(data, w, 14, 12, 20, 24, [190, 28, 45, 255]);

  const sel = computeSubjectSelectionFromBorders(data, w, h, 38);
  assert.ok(sel && sel.mask);
  assert.equal(sel.type, 'mask');
  // Center of subject selected
  assert.equal(sel.mask[24 * w + 24], 255);
  // Backdrop corners excluded
  assert.equal(sel.mask[1 * w + 1], 0);
  assert.equal(sel.mask[(h - 2) * w + (w - 2)], 0);
  assert.ok(sel.width >= 18 && sel.width <= 24);
  assert.ok(sel.height >= 22 && sel.height <= 28);
});

test('computeSelectionStrokeMask creates hollow inside, center, and outside outlines', () => {
  const w = 48;
  const h = 48;
  const baseSel = { type: 'rect' as const, x: 14, y: 14, width: 20, height: 20 };

  const inside = computeSelectionStrokeMask(baseSel, w, h, 4, 'inside');
  const center = computeSelectionStrokeMask(baseSel, w, h, 4, 'center');
  const outside = computeSelectionStrokeMask(baseSel, w, h, 4, 'outside');

  assert.ok(inside.bounds && center.bounds && outside.bounds);
  // Hollow center of the 20x20 box must NOT be stroked in any mode!
  assert.equal(inside.mask[24 * w + 24], 0);
  assert.equal(center.mask[24 * w + 24], 0);
  assert.equal(outside.mask[24 * w + 24], 0);

  // Inside stays within [14..33]
  assert.ok(inside.bounds.x >= 14 && inside.bounds.width <= 20);
  assert.equal(inside.mask[15 * w + 24], 255);
  assert.equal(inside.mask[12 * w + 24], 0);

  // Outside extends beyond [14..33] and leaves interior clear
  assert.ok(outside.bounds.x < 14 && outside.bounds.width > 20);
  assert.equal(outside.mask[12 * w + 24], 255);
  assert.equal(outside.mask[15 * w + 24], 0);

  // Center straddles the boundary
  assert.equal(center.mask[13 * w + 24], 255);
  assert.equal(center.mask[15 * w + 24], 255);
});

test('createSelectionFromAlphaChannel loads exact layer alpha silhouette', () => {
  const w = 32;
  const h = 32;
  const data = makeRgbaGrid(w, h, [0, 0, 0, 0]);
  paintRect(data, w, 6, 8, 12, 10, [40, 120, 255, 255]);

  const sel = createSelectionFromAlphaChannel(data, w, h, 16);
  assert.ok(sel && sel.mask);
  assert.equal(sel.x, 6);
  assert.equal(sel.y, 8);
  assert.equal(sel.width, 12);
  assert.equal(sel.height, 10);
  assert.equal(sel.mask[10 * w + 10], 255);
  assert.equal(sel.mask[2 * w + 2], 0);
});
