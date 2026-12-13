import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCameraRaw,
  computeAutoCameraRaw,
  DEFAULT_CAMERA_RAW_PARAMS,
} from './cameraRaw';
import { applyCurves, buildCurveLut, DEFAULT_CURVES_STATE } from './curves';
import { contentAwareFill } from './inpaint';

test('Camera Raw: neutral default params preserve RGBA pixels identically', () => {
  const src = new Uint8ClampedArray([
    120, 80, 200, 255,
    40, 180, 90, 128,
    0, 0, 0, 0,
    250, 240, 230, 255,
  ]);
  const out = applyCameraRaw(src, 2, 2, DEFAULT_CAMERA_RAW_PARAMS);
  assert.deepEqual(Array.from(out), Array.from(src));
});

test('Camera Raw: Exposure +1 EV brightens midtone pixels while preserving alpha', () => {
  const src = new Uint8ClampedArray([100, 100, 100, 200]);
  const out = applyCameraRaw(src, 1, 1, { ...DEFAULT_CAMERA_RAW_PARAMS, exposure: 1.0 });
  assert.ok(out[0] > 170, `Expected brightened red > 170, got ${out[0]}`);
  assert.equal(out[3], 200);
});

test('Camera Raw: Warm temperature increases red and lowers blue; Saturation -100 desaturates', () => {
  const src = new Uint8ClampedArray([120, 120, 120, 255]);
  const warm = applyCameraRaw(src, 1, 1, { ...DEFAULT_CAMERA_RAW_PARAMS, temperature: 60 });
  assert.ok(warm[0] > warm[2] + 20, 'Warm temperature should increase R relative to B');

  const colorSrc = new Uint8ClampedArray([220, 90, 40, 255]);
  const mono = applyCameraRaw(colorSrc, 1, 1, { ...DEFAULT_CAMERA_RAW_PARAMS, saturation: -100 });
  assert.equal(mono[0], mono[1]);
  assert.equal(mono[1], mono[2]);
});

test('Camera Raw: computeAutoCameraRaw lifts underexposed images and pulls back overexposed images', () => {
  const darkBuf = new Uint8ClampedArray(4 * 16);
  const brightBuf = new Uint8ClampedArray(4 * 16);
  for (let i = 0; i < 64; i += 4) {
    darkBuf[i] = 32;
    darkBuf[i + 1] = 35;
    darkBuf[i + 2] = 40;
    darkBuf[i + 3] = 255;

    brightBuf[i] = 230;
    brightBuf[i + 1] = 228;
    brightBuf[i + 2] = 225;
    brightBuf[i + 3] = 255;
  }
  const autoDark = computeAutoCameraRaw(darkBuf);
  const autoBright = computeAutoCameraRaw(brightBuf);
  assert.ok(autoDark.exposure > 0, `Expected positive EV for dark image, got ${autoDark.exposure}`);
  assert.ok(autoBright.exposure < 0, `Expected negative EV for bright image, got ${autoBright.exposure}`);
});

test('Curves: Fritsch-Carlson monotone spline LUT produces identity, S-curve monotonicity, and per-channel edits', () => {
  const idLut = buildCurveLut([
    { x: 0, y: 0 },
    { x: 255, y: 255 },
  ]);
  assert.equal(idLut[0], 0);
  assert.equal(idLut[128], 128);
  assert.equal(idLut[255], 255);

  const sLut = buildCurveLut([
    { x: 0, y: 0 },
    { x: 64, y: 40 },
    { x: 192, y: 215 },
    { x: 255, y: 255 },
  ]);
  for (let i = 1; i < 256; i++) {
    assert.ok(sLut[i] >= sLut[i - 1], `Expected monotone non-decreasing LUT at index ${i}`);
  }
  assert.ok(sLut[64] <= 42 && sLut[192] >= 213);

  // Per-channel red boost leaves green & blue unchanged
  const px = new Uint8ClampedArray([100, 100, 100, 255]);
  const curved = applyCurves(px, {
    ...DEFAULT_CURVES_STATE,
    r: [
      { x: 0, y: 0 },
      { x: 100, y: 180 },
      { x: 255, y: 255 },
    ],
  });
  assert.equal(curved[0], 180);
  assert.equal(curved[1], 100);
  assert.equal(curved[2], 100);
});

test('Content-Aware Fill: removes masked red object and blends seamlessly with surrounding background', () => {
  const w = 16;
  const h = 16;
  const src = new Uint8ClampedArray(w * h * 4);
  const mask = new Uint8Array(w * h);

  // Fill background with uniform ocean teal (30, 140, 180)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const i = p * 4;
      const inBlemish = x >= 6 && x <= 9 && y >= 6 && y <= 9;
      if (inBlemish) {
        src[i] = 240;
        src[i + 1] = 20;
        src[i + 2] = 20;
        src[i + 3] = 255;
        mask[p] = 1;
      } else {
        src[i] = 30;
        src[i + 1] = 140;
        src[i + 2] = 180;
        src[i + 3] = 255;
        mask[p] = 0;
      }
    }
  }

  const out = contentAwareFill(src, w, h, mask);
  // Center of former red blemish should now match surrounding ocean teal closely
  const centerIdx = (7 * w + 7) * 4;
  assert.ok(Math.abs(out[centerIdx] - 30) <= 5, `Expected R≈30, got ${out[centerIdx]}`);
  assert.ok(Math.abs(out[centerIdx + 1] - 140) <= 5, `Expected G≈140, got ${out[centerIdx + 1]}`);
  assert.ok(Math.abs(out[centerIdx + 2] - 180) <= 5, `Expected B≈180, got ${out[centerIdx + 2]}`);
  // Corner outside mask must remain untouched
  assert.equal(out[0], 30);
  assert.equal(out[1], 140);
  assert.equal(out[2], 180);
});
