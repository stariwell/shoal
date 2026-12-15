import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STUDIO_USER_SETTINGS,
  computeAlignedLayerOffset,
  computePlacedLayerRect,
  findOpaqueContentBounds,
  resolveDroppedFileAction,
  sanitizeStudioUserSettings,
} from './layerImport';

test('computePlacedLayerRect fits oversized images proportionally and centers small assets cleanly', () => {
  // Large 4000x2000 photo into 1920x1080 doc -> scales to 1920x960 centered vertically
  const fitLarge = computePlacedLayerRect(4000, 2000, 1920, 1080, 'fit');
  assert.deepEqual(fitLarge, { x: 0, y: 60, width: 1920, height: 960 });

  // Small 400x300 icon into 1920x1080 doc -> stays 400x300 centered
  const fitSmall = computePlacedLayerRect(400, 300, 1920, 1080, 'fit');
  assert.deepEqual(fitSmall, { x: 760, y: 390, width: 400, height: 300 });

  // Fill mode scales portrait 600x1200 to cover 1200x800 -> 1200x2400 centered
  const fillPortrait = computePlacedLayerRect(600, 1200, 1200, 800, 'fill');
  assert.deepEqual(fillPortrait, { x: 0, y: -800, width: 1200, height: 2400 });

  // Original mode preserves exact 1:1 dimensions centered
  const orig = computePlacedLayerRect(2400, 1600, 1920, 1080, 'original');
  assert.deepEqual(orig, { x: -240, y: -260, width: 2400, height: 1600 });
});

test('resolveDroppedFileAction routes brushes, Place-as-Layer, and Open-as-Document accurately', () => {
  assert.equal(resolveDroppedFileAction('oil_pack.abr', 'auto', 'place-layer'), 'import-brushes');
  assert.equal(resolveDroppedFileAction('my_set.shoalbrush', 'place-layer', 'open-document'), 'import-brushes');
  assert.equal(resolveDroppedFileAction('portrait.png', 'auto', 'place-layer'), 'place-layer');
  assert.equal(resolveDroppedFileAction('artwork.psd', 'auto', 'place-layer'), 'place-layer');
  assert.equal(resolveDroppedFileAction('artwork.png', 'open-document', 'place-layer'), 'open-document');
  assert.equal(resolveDroppedFileAction('project.shoal', 'auto', 'place-layer'), 'open-document');
  assert.equal(resolveDroppedFileAction('project.shoal', 'place-layer', 'open-document'), 'place-layer');
});

test('findOpaqueContentBounds and computeAlignedLayerOffset align placed layers to all 6 canvas anchors', () => {
  const W = 20;
  const H = 20;
  const buf = new Uint8ClampedArray(W * H * 4);
  // Paint a 4x6 opaque rectangle at x=[5..8], y=[3..8]
  for (let y = 3; y < 9; y++) {
    for (let x = 5; x < 9; x++) {
      const i = (y * W + x) * 4;
      buf[i] = 255;
      buf[i + 3] = 255;
    }
  }
  const bounds = findOpaqueContentBounds(buf, W, H);
  assert.deepEqual(bounds, { minX: 5, minY: 3, maxX: 9, maxY: 9 });

  assert.deepEqual(computeAlignedLayerOffset(bounds!, { x: 0, y: 0 }, 100, 100, 'left'), { x: -5, y: 0 });
  assert.deepEqual(computeAlignedLayerOffset(bounds!, { x: 0, y: 0 }, 100, 100, 'right'), { x: 91, y: 0 });
  assert.deepEqual(computeAlignedLayerOffset(bounds!, { x: 0, y: 0 }, 100, 100, 'center-h'), { x: 43, y: 0 });
  assert.deepEqual(computeAlignedLayerOffset(bounds!, { x: 0, y: 0 }, 100, 100, 'top'), { x: 0, y: -3 });
  assert.deepEqual(computeAlignedLayerOffset(bounds!, { x: 0, y: 0 }, 100, 100, 'bottom'), { x: 0, y: 91 });
  assert.deepEqual(computeAlignedLayerOffset(bounds!, { x: 0, y: 0 }, 100, 100, 'center-v'), { x: 0, y: 44 });
});

test('sanitizeStudioUserSettings enforces valid defaults and clamps RAM budget safely', () => {
  assert.deepEqual(sanitizeStudioUserSettings(null), DEFAULT_STUDIO_USER_SETTINGS);
  assert.deepEqual(
    sanitizeStudioUserSettings({
      defaultDropBehavior: 'open-document',
      placeScaleMode: 'fill',
      historyRamBudgetMb: 9999,
      mobileHandedness: 'left',
      mobileEdgeSliders: false,
    }),
    {
      defaultDropBehavior: 'open-document',
      placeScaleMode: 'fill',
      historyRamBudgetMb: 512,
      mobileHandedness: 'left',
      mobileEdgeSliders: false,
      gpuBackendPreference: 'auto',
      mobilePerformanceMode: 'adaptive',
    },
  );
  assert.equal(sanitizeStudioUserSettings({ historyRamBudgetMb: 12 }).historyRamBudgetMb, 64);
});
