import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBrightnessContrast,
  applyGaussianBlur,
  applyGrayscale,
  applyHueSaturation,
  applyInvert,
  applyLevels,
  applyPixelate,
  applyPosterize,
  applySharpen,
  applyThreshold,
  computeHistogram,
} from './filters';
import { hexToRgb, hslToRgb, hsbToRgb, rgbToCmyk, rgbToHex, rgbToHsb, rgbToHsl } from './color';

test('color space conversions round-trip accurately', () => {
  const rgb = hexToRgb('#31a8ff');
  assert.deepEqual(rgb, { r: 49, g: 168, b: 255 });
  assert.equal(rgbToHex(rgb.r, rgb.g, rgb.b), '#31a8ff');

  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const backFromHsl = hslToRgb(hsl.h, hsl.s, hsl.l);
  assert.ok(Math.abs(backFromHsl.r - rgb.r) <= 4);
  assert.ok(Math.abs(backFromHsl.g - rgb.g) <= 4);
  assert.ok(Math.abs(backFromHsl.b - rgb.b) <= 4);

  const hsb = rgbToHsb(rgb.r, rgb.g, rgb.b);
  const backFromHsb = hsbToRgb(hsb.h, hsb.s, hsb.b);
  assert.ok(Math.abs(backFromHsb.r - rgb.r) <= 4);

  const cmyk = rgbToCmyk(0, 0, 0);
  assert.deepEqual(cmyk, { c: 0, m: 0, y: 0, k: 100 });
});

test('invert and grayscale filters transform RGB while preserving alpha', () => {
  const px = new Uint8ClampedArray([255, 0, 0, 255, 0, 128, 255, 180]);
  const inv = applyInvert(px);
  assert.deepEqual(Array.from(inv), [0, 255, 255, 255, 255, 127, 0, 180]);

  const gray = applyGrayscale(px);
  assert.equal(gray[0], gray[1]);
  assert.equal(gray[1], gray[2]);
  assert.equal(gray[3], 255);
  assert.equal(gray[7], 180);
});

test('brightness/contrast, levels, threshold, and posterize clamp within 0..255', () => {
  const px = new Uint8ClampedArray([40, 120, 200, 255]);
  const bright = applyBrightnessContrast(px, 50, 20);
  assert.ok(bright[1] > px[1]);

  const lvl = applyLevels(px, 40, 1.0, 200);
  assert.equal(lvl[0], 0);
  assert.equal(lvl[2], 255);

  const thr = applyThreshold(new Uint8ClampedArray([20, 20, 20, 255, 220, 220, 220, 255]), 128);
  assert.equal(thr[0], 0);
  assert.equal(thr[4], 255);

  const post = applyPosterize(new Uint8ClampedArray([100, 140, 240, 255]), 2);
  assert.deepEqual(Array.from(post), [0, 255, 255, 255]);
});

test('gaussian blur, sharpen, pixelate, and hue/saturation operate cleanly on 2D buffers', () => {
  // 4x4 checkerboard image
  const w = 4, h = 4;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const v = (x + y) % 2 === 0 ? 255 : 0;
      data[idx] = v; data[idx + 1] = v; data[idx + 2] = v; data[idx + 3] = 255;
    }
  }

  const blurred = applyGaussianBlur(data, w, h, 1);
  // Center pixel should be smoothed away from extremes
  assert.ok(blurred[(1 * w + 1) * 4] < 255 && blurred[(1 * w + 1) * 4] > 0);

  const pixelated = applyPixelate(data, w, h, 2);
  assert.equal(pixelated[0], pixelated[4]); // Same 2x2 block average

  const sharpened = applySharpen(blurred, w, h, 50);
  assert.equal(sharpened.length, data.length);

  const shifted = applyHueSaturation(new Uint8ClampedArray([255, 0, 0, 255]), 120, 0, 0);
  assert.ok(shifted[1] > 200 && shifted[0] < 30); // Red shifted +120deg -> Green
});

test('histogram counts pixel bins accurately', () => {
  const data = new Uint8ClampedArray([
    10, 20, 30, 255,
    10, 20, 30, 255,
    200, 200, 200, 255,
    50, 50, 50, 0, // transparent pixel ignored
  ]);
  const hist = computeHistogram(data, 1);
  assert.equal(hist.r[10], 2);
  assert.equal(hist.g[20], 2);
  assert.equal(hist.b[30], 2);
  assert.equal(hist.r[200], 1);
  assert.equal(hist.r[50], 0);
});
