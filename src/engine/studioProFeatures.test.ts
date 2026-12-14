import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GRADIENT_MAP_PRESETS,
  buildGradientMapLut,
  computeColorRangeMask,
  computeCompositionOverlayLines,
  computeCompositeTrimBounds,
  expandOrContractSelection,
} from './studioProFeatures';

describe('Selection Modify Suite (Expand / Contract)', () => {
  it('expands and contracts rectangular selections clamped to canvas bounds', () => {
    const expanded = expandOrContractSelection(
      { type: 'rect', x: 50, y: 50, width: 100, height: 80 },
      10,
      400,
      300,
    );
    assert.deepEqual(expanded, { type: 'rect', x: 40, y: 40, width: 120, height: 100 });

    const contracted = expandOrContractSelection(
      { type: 'rect', x: 50, y: 50, width: 100, height: 80 },
      -10,
      400,
      300,
    );
    assert.deepEqual(contracted, { type: 'rect', x: 60, y: 60, width: 80, height: 60 });
  });

  it('expands freehand lasso polygon outward around centroid', () => {
    const expanded = expandOrContractSelection(
      {
        type: 'lasso',
        x: 90,
        y: 90,
        width: 20,
        height: 20,
        points: [
          { x: 90, y: 90 },
          { x: 110, y: 90 },
          { x: 110, y: 110 },
          { x: 90, y: 110 },
        ],
      },
      10,
      400,
      400,
    );
    assert.ok(expanded && expanded.width > 20 && expanded.height > 20);
  });
});

describe('Select > Color Range Perceptual Matte Engine', () => {
  it('isolates matching green pixels cleanly and computes tight bounds', () => {
    const w = 10;
    const h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const off = (y * w + x) * 4;
        if (x >= 3 && x <= 6 && y >= 2 && y <= 5) {
          rgba[off] = 20;
          rgba[off + 1] = 220;
          rgba[off + 2] = 60;
          rgba[off + 3] = 255;
        } else {
          rgba[off] = 220;
          rgba[off + 1] = 30;
          rgba[off + 2] = 40;
          rgba[off + 3] = 255;
        }
      }
    }
    const res = computeColorRangeMask(rgba, w, h, '#14dc3c', 40, false);
    assert.equal(res.matchedCount, 16);
    assert.deepEqual(res.bounds, { x: 3, y: 2, width: 4, height: 4 });
    assert.equal(res.mask[3 * w + 4], 255);
    assert.equal(res.mask[0], 0);
  });
});

describe('Image > Trim Transparent & Border Pixels', () => {
  it('computes exact tight bounds around opaque pixels and optional padding', () => {
    const w = 30;
    const h = 20;
    const rgba = new Uint8ClampedArray(w * h * 4);
    const setPx = (x: number, y: number) => {
      const off = (y * w + x) * 4;
      rgba[off] = 10;
      rgba[off + 1] = 20;
      rgba[off + 2] = 30;
      rgba[off + 3] = 255;
    };
    setPx(5, 4);
    setPx(22, 15);
    assert.deepEqual(computeCompositeTrimBounds(rgba, w, h, 'transparent', 0), {
      x: 5,
      y: 4,
      width: 18,
      height: 12,
    });
    assert.deepEqual(computeCompositeTrimBounds(rgba, w, h, 'transparent', 2), {
      x: 3,
      y: 2,
      width: 22,
      height: 16,
    });
  });
});

describe('Composition & Perspective Guides + Gradient Map LUT', () => {
  it('generates guide segments for all 5 non-empty overlay modes', () => {
    assert.equal(computeCompositionOverlayLines('none', 1920, 1080).length, 0);
    assert.equal(computeCompositionOverlayLines('thirds', 1920, 1080).length, 4);
    assert.equal(computeCompositionOverlayLines('golden', 1920, 1080).length, 6);
    assert.ok(computeCompositionOverlayLines('isometric', 1920, 1080).length > 20);
    assert.ok(computeCompositionOverlayLines('perspective-1pt', 1920, 1080).length >= 12);
    assert.ok(computeCompositionOverlayLines('perspective-2pt', 1920, 1080).length >= 18);
  });

  it('builds smooth 256-entry RGB Gradient Map LUT matching shadow, midtone, and highlight stops', () => {
    assert.ok(GRADIENT_MAP_PRESETS.length >= 6);
    const lut = buildGradientMapLut('#000000', '#ff0000', '#ffffff');
    assert.equal(lut.length, 256 * 3);
    // Index 0 -> pure black
    assert.deepEqual([lut[0], lut[1], lut[2]], [0, 0, 0]);
    // Index 128 -> ~pure red
    assert.ok(lut[128 * 3] >= 250 && lut[128 * 3 + 1] <= 5 && lut[128 * 3 + 2] <= 5);
    // Index 255 -> pure white
    assert.deepEqual([lut[255 * 3], lut[255 * 3 + 1], lut[255 * 3 + 2]], [255, 255, 255]);
  });
});
