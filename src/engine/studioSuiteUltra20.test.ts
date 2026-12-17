import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DUOTONE_PRESETS,
  LAYER_COLOR_TAG_META,
  LAYER_COLOR_TAG_ORDER,
  applyAutoWhiteBalance,
  applyBloomGlow,
  applyDehazeClarity,
  applyDuotoneInk,
  applyFilmHalation,
  applyGlitchFilter,
  applyKaleidoscope,
  applyMedianDespeckle,
  applyPolarCoordinates,
  applyVibrance,
  applyWoodcutEngraving,
  buildLuminositySelectionMask,
  computeDocumentPixelStats,
  computeLayerAlignmentPosition,
  invertAlphaChannelBuffer,
  nextLayerColorTag,
} from './studioSuiteUltra20';

function makeTestGradient(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      data[o] = Math.round((x / Math.max(1, width - 1)) * 255);
      data[o + 1] = Math.round((y / Math.max(1, height - 1)) * 255);
      data[o + 2] = 120;
      data[o + 3] = 255;
    }
  }
  return data;
}

describe('studioSuiteUltra20 pure engines', () => {
  it('1. applyGlitchFilter shifts RGB channels and darkens scanlines deterministically', () => {
    const w = 32;
    const h = 32;
    const base = makeTestGradient(w, h);
    const out = applyGlitchFilter(new Uint8ClampedArray(base), w, h, {
      rgbShift: 6,
      sliceAmount: 50,
      scanlines: 60,
      seed: 42,
    });
    let diffs = 0;
    for (let i = 0; i < out.length; i += 4) {
      if (out[i] !== base[i] || out[i + 1] !== base[i + 1] || out[i + 2] !== base[i + 2]) diffs++;
    }
    assert.ok(diffs > 100, 'Expected visible channel/slice differences');
  });

  it('2. applyBloomGlow brightens surrounding pixels around bright highlights', () => {
    const w = 24;
    const h = 24;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 20;
      data[i + 1] = 20;
      data[i + 2] = 20;
      data[i + 3] = 255;
    }
    // Bright white 4x4 core in center
    for (let y = 10; y < 14; y++) {
      for (let x = 10; x < 14; x++) {
        const o = (y * w + x) * 4;
        data[o] = 255;
        data[o + 1] = 255;
        data[o + 2] = 255;
      }
    }
    applyBloomGlow(data, w, h, { threshold: 50, radius: 4, intensity: 120 });
    const haloIdx = (9 * w + 11) * 4;
    assert.ok(data[haloIdx] > 25, `Expected bloom halo lift near core, got ${data[haloIdx]}`);
  });

  it('3. applyFilmHalation adds warm red-orange bleed around specular highlights', () => {
    const w = 24;
    const h = 24;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 40;
      data[i + 1] = 40;
      data[i + 2] = 40;
      data[i + 3] = 255;
    }
    for (let y = 10; y < 14; y++) {
      for (let x = 10; x < 14; x++) {
        const o = (y * w + x) * 4;
        data[o] = 255;
        data[o + 1] = 255;
        data[o + 2] = 255;
      }
    }
    applyFilmHalation(data, w, h, { halation: 100, radius: 4, grain: 0 });
    const adj = (9 * w + 11) * 4;
    assert.ok(data[adj] > data[adj + 2], 'Halation should warm red channel more than blue channel');
  });

  it('4. applyDehazeClarity boosts contrast on hazy mid-gray inputs', () => {
    const w = 16;
    const h = 16;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const v = x < 8 ? 140 : 210;
        data[o] = v;
        data[o + 1] = v;
        data[o + 2] = v;
        data[o + 3] = 255;
      }
    }
    applyDehazeClarity(data, w, h, 60, 40);
    const leftLum = data[(8 * w + 2) * 4];
    const rightLum = data[(8 * w + 13) * 4];
    assert.ok(rightLum - leftLum > 70, `Expected dehaze+clarity contrast boost, got diff ${rightLum - leftLum}`);
  });

  it('5. applyPolarCoordinates remaps coordinates in both rect-to-polar and polar-to-rect modes', () => {
    const w = 24;
    const h = 24;
    const base = makeTestGradient(w, h);
    const polar = applyPolarCoordinates(new Uint8ClampedArray(base), w, h, 'rect-to-polar');
    assert.notDeepEqual(polar, base);
    const unwrapped = applyPolarCoordinates(new Uint8ClampedArray(polar), w, h, 'polar-to-rect');
    assert.equal(unwrapped.length, base.length);
  });

  it('6. applyKaleidoscope mirrors pixels symmetrically across center', () => {
    const w = 24;
    const h = 24;
    const base = makeTestGradient(w, h);
    const out = applyKaleidoscope(new Uint8ClampedArray(base), w, h, 8, 0);
    assert.notDeepEqual(out, base);
    // Check 4-fold symmetry at equal radii (4, 0) vs (0, 4) from center (12, 12)
    const p1 = (12 * w + 16) * 4;
    const p2 = (16 * w + 12) * 4;
    assert.equal(out[p1], out[p2]);
  });

  it('7. applyMedianDespeckle removes isolated salt-and-pepper spike pixels', () => {
    const w = 9;
    const h = 9;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 100;
      data[i + 1] = 100;
      data[i + 2] = 100;
      data[i + 3] = 255;
    }
    const spike = (4 * w + 4) * 4;
    data[spike] = 255;
    data[spike + 1] = 0;
    data[spike + 2] = 255;
    applyMedianDespeckle(data, w, h, 1);
    assert.equal(data[spike], 100);
    assert.equal(data[spike + 1], 100);
    assert.equal(data[spike + 2], 100);
  });

  it('8. applyWoodcutEngraving quantizes to archival cream paper and deep charcoal ink', () => {
    const w = 20;
    const h = 20;
    const data = makeTestGradient(w, h);
    applyWoodcutEngraving(data, w, h, 5, 20, 25);
    let paperPx = 0;
    let inkPx = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] === 246) paperPx++;
      if (data[i] === 22) inkPx++;
    }
    assert.ok(paperPx > 0 && inkPx > 0);
    assert.equal(paperPx + inkPx, w * h);
  });

  it('9. applyDuotoneInk maps pure black to dark ink and pure white to highlight paper', () => {
    assert.ok(DUOTONE_PRESETS.length >= 6);
    const data = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    applyDuotoneInk(data, '#102030', '#f0e0d0', 0);
    assert.equal(data[0], 0x10);
    assert.equal(data[1], 0x20);
    assert.equal(data[2], 0x30);
    assert.equal(data[4], 0xf0);
    assert.equal(data[5], 0xe0);
    assert.equal(data[6], 0xd0);
  });

  it('10. applyVibrance boosts muted cool colors more than warm skin-like colors', () => {
    // Pixel 0: muted cool blue (100, 110, 130); Pixel 1: warm skin tone (200, 150, 120)
    const data = new Uint8ClampedArray([100, 110, 130, 255, 200, 150, 120, 255]);
    applyVibrance(data, 80, 0);
    const blueSpreadBefore = 130 - 100;
    const blueSpreadAfter = data[2] - data[0];
    assert.ok(blueSpreadAfter > blueSpreadBefore, 'Expected muted cool color saturation boost');
    // Skin tone should still stay natural (not clipped)
    assert.ok(data[4] < 245, `Skin red channel should be guarded from over-saturation, got ${data[4]}`);
  });

  it('11. applyAutoWhiteBalance neutralizes a strong warm yellow-red color cast', () => {
    const data = new Uint8ClampedArray(16 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 200;
      data[i + 1] = 160;
      data[i + 2] = 100;
      data[i + 3] = 255;
    }
    applyAutoWhiteBalance(data, 100);
    const diffRB = Math.abs(data[0] - data[2]);
    assert.ok(diffRB < 15, `Expected channels to converge toward neutral gray, got R=${data[0]} B=${data[2]}`);
  });

  it('12-14. buildLuminositySelectionMask isolates highlights, midtones, and shadows cleanly', () => {
    // 3x1 pixels: dark (15), midtone (128), highlight (245)
    const data = new Uint8ClampedArray([
      15, 15, 15, 255,
      128, 128, 128, 255,
      245, 245, 245, 255,
    ]);
    const hi = buildLuminositySelectionMask(data, 3, 1, 'highlights');
    assert.equal(hi.mask[0], 0);
    assert.ok(hi.mask[2] > 200);

    const mid = buildLuminositySelectionMask(data, 3, 1, 'midtones');
    assert.ok(mid.mask[1] > 200);
    assert.equal(mid.mask[0], 0);
    assert.equal(mid.mask[2], 0);

    const sh = buildLuminositySelectionMask(data, 3, 1, 'shadows');
    assert.ok(sh.mask[0] > 200);
    assert.equal(sh.mask[2], 0);
  });

  it('15. computeDocumentPixelStats accurately reports opacity, luminance, and RAM estimate', () => {
    // 2x2 image: 2 transparent, 1 black opaque, 1 white opaque
    const data = new Uint8ClampedArray([
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 255,
      255, 255, 255, 255,
    ]);
    const stats = computeDocumentPixelStats(data, 2, 2, 3);
    assert.equal(stats.totalPixels, 4);
    assert.equal(stats.transparentPercent, 50);
    assert.equal(stats.approxUniqueColors, 2);
    assert.equal(stats.minLuminance, 0);
    assert.equal(stats.maxLuminance, 255);
    assert.ok(stats.averageLuminance >= 126 && stats.averageLuminance <= 129);
  });

  it('16. nextLayerColorTag cycles cleanly through all layer color tags', () => {
    assert.equal(nextLayerColorTag('none'), 'red');
    assert.equal(nextLayerColorTag(LAYER_COLOR_TAG_ORDER[LAYER_COLOR_TAG_ORDER.length - 1]), 'none');
    for (const tag of LAYER_COLOR_TAG_ORDER) {
      assert.ok(LAYER_COLOR_TAG_META[tag].label.length > 0);
    }
  });

  it('17. computeLayerAlignmentPosition centers horizontally, vertically, or both', () => {
    assert.deepEqual(computeLayerAlignmentPosition(1000, 800, 200, 100, 10, 20, 'center-both'), { x: 400, y: 350 });
    assert.deepEqual(computeLayerAlignmentPosition(1000, 800, 200, 100, 10, 20, 'center-h'), { x: 400, y: 20 });
    assert.deepEqual(computeLayerAlignmentPosition(1000, 800, 200, 100, 10, 20, 'center-v'), { x: 10, y: 350 });
  });

  it('18. invertAlphaChannelBuffer flips mask alpha values cleanly', () => {
    const buf = new Uint8ClampedArray([0, 0, 0, 255, 10, 20, 30, 0, 50, 50, 50, 100]);
    invertAlphaChannelBuffer(buf);
    assert.equal(buf[3], 0);
    assert.equal(buf[7], 255);
    assert.equal(buf[11], 155);
  });
});
