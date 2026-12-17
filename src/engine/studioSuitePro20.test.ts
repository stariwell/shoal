import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fadeImageData,
  CHANNEL_MIXER_PRESETS,
  applyChannelMixer,
  applySelectiveColor,
  applyShadowsHighlights,
  applyBloomOrtonGlow,
  applyGlitchDisplacement,
  applyMedianNoiseReduction,
  applyDiffuseHalation,
  DUOTONE_PRESETS,
  applyDuotoneTritone,
  applyLayerMatting,
  applyLayerMaskPixels,
  computeRevealAllBounds,
  computeLayerAlignments,
  snapLayerCoordsToPixelGrid,
  transformTextCase,
  buildLuminositySelectionMask,
  smoothAlphaSelectionMask,
  computeDocumentPrintAudit,
  snapPointToCanvasGrid,
} from './studioSuitePro20';

function makeSolid(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

test('1. Fade Last Filter blends before/after buffers across opacity and blend modes', () => {
  const before = makeSolid(4, 4, 100, 100, 100);
  const after = makeSolid(4, 4, 200, 200, 200);
  const half = fadeImageData(before, after, 50, 'normal');
  assert.equal(half[0], 150);
  const zero = fadeImageData(before, after, 0, 'normal');
  assert.equal(zero[0], 100);
  const mult = fadeImageData(makeSolid(2, 2, 200, 200, 200), makeSolid(2, 2, 128, 128, 128), 100, 'multiply');
  assert.ok(mult[0] < 120, `expected darkened multiply fade, got ${mult[0]}`);
});

test('2 & 3. Channel Mixer and Selective Color transform RGB accurately', () => {
  assert.equal(CHANNEL_MIXER_PRESETS.length, 4);
  const rgb = makeSolid(4, 4, 240, 20, 20);
  applyChannelMixer(rgb, CHANNEL_MIXER_PRESETS[0].params);
  assert.equal(rgb[0], rgb[1]);
  assert.equal(rgb[1], rgb[2]);
  assert.ok(rgb[0] > 200, 'red filter keeps red bright in monochrome');

  const redPatch = makeSolid(4, 4, 230, 30, 30);
  applySelectiveColor(redPatch, { target: 'reds', cyan: 80, magenta: 0, yellow: 0, black: 0 });
  assert.ok(redPatch[0] < 200, `adding cyan to reds should reduce red channel, got ${redPatch[0]}`);
});

test('4 & 5. Shadows/Highlights recovery and Procreate Bloom Glow transform tones cleanly', () => {
  const dark = makeSolid(8, 8, 25, 25, 25);
  applyShadowsHighlights(dark, 8, 8, { shadowsAmount: 80, highlightsAmount: 0, tonalWidth: 50, colorCorrection: 10 });
  assert.ok(dark[0] > 55, `expected shadow lift > 55, got ${dark[0]}`);

  const bloomBuf = makeSolid(16, 16, 10, 10, 10);
  // Bright star at center (8, 8)
  const cIdx = (8 * 16 + 8) * 4;
  bloomBuf[cIdx] = 255;
  bloomBuf[cIdx + 1] = 250;
  bloomBuf[cIdx + 2] = 240;
  applyBloomOrtonGlow(bloomBuf, 16, 16, { threshold: 50, size: 3, intensity: 90, burn: 20 });
  const neighbor = (8 * 16 + 9) * 4;
  assert.ok(bloomBuf[neighbor] > 12, `expected bright halo bleeding into neighbor, got ${bloomBuf[neighbor]}`);
});

test('6, 7, 8 & 9. Glitch, Median Despeckle, Cinema Halation, and Duotone/Tritone work cleanly', () => {
  // Glitch shifts vertical stripe horizontally
  const glitch = makeSolid(32, 32, 0, 0, 0);
  for (let y = 0; y < 32; y++) {
    const i = (y * 32 + 16) * 4;
    glitch[i] = 255;
    glitch[i + 1] = 255;
    glitch[i + 2] = 255;
  }
  applyGlitchDisplacement(glitch, 32, 32, { amount: 80, sliceHeight: 4, rgbSplit: 3, scanlines: 30, seed: 42 });
  assert.equal(glitch.length, 32 * 32 * 4);

  // Median strips single bright noise speckle on dark background
  const noisy = makeSolid(9, 9, 20, 20, 20);
  const sp = (4 * 9 + 4) * 4;
  noisy[sp] = 255;
  noisy[sp + 1] = 255;
  noisy[sp + 2] = 255;
  applyMedianNoiseReduction(noisy, 9, 9, 1);
  assert.equal(noisy[sp], 20);

  // Halation adds warm red glow around bright highlight
  const hal = makeSolid(16, 16, 20, 20, 20);
  for (let y = 7; y <= 8; y++) {
    for (let x = 7; x <= 8; x++) {
      const i = (y * 16 + x) * 4;
      hal[i] = 255;
      hal[i + 1] = 255;
      hal[i + 2] = 255;
    }
  }
  applyDiffuseHalation(hal, 16, 16, { threshold: 70, radius: 2, strength: 100 });
  const haloPx = (7 * 16 + 9) * 4;
  assert.ok(hal[haloPx] > hal[haloPx + 2], 'cinema halation adds warmer red than blue');

  // Duotone / Tritone
  assert.equal(DUOTONE_PRESETS.length, 5);
  const duo = makeSolid(4, 4, 128, 128, 128);
  applyDuotoneTritone(duo, '#162044', '#f45d48', '#fff2ec', 0);
  assert.ok(duo[0] > 200 && duo[2] < 120, 'midtone maps to risograph coral ink2');
});

test('10 & 11. Layer Matting removes white matte fringe and Mask Ops invert/apply cleanly', () => {
  // Semi-transparent red pixel premultiplied over white (a=128 -> R=255, G=127, B=127)
  const fringe = makeSolid(4, 4, 255, 127, 127, 128);
  const fixed = applyLayerMatting(fringe, 4, 4, 'remove-white-matte');
  assert.equal(fixed, 16);
  assert.ok(fringe[1] < 15, `expected white matte green channel stripped near 0, got ${fringe[1]}`);

  const mask = makeSolid(2, 2, 255, 255, 255, 255);
  applyLayerMaskPixels(mask, 'invert');
  assert.equal(mask[0], 0);
  const layer = makeSolid(2, 2, 200, 100, 50, 255);
  applyLayerMaskPixels(mask, 'apply-to-layer', layer);
  assert.equal(layer[3], 0);
});

test('12, 13, 14 & 15. Reveal All, 6-Way Layer Align, Pixel Snap, and Type Case work', () => {
  const rev = computeRevealAllBounds(100, 100, [
    { x: -20, y: 10, width: 150, height: 110, visible: true },
  ]);
  assert.equal(rev.changed, true);
  assert.equal(rev.offsetX, 20);
  assert.equal(rev.width, 150);
  assert.equal(rev.height, 120);

  const aligned = computeLayerAlignments(
    [{ id: 'l1', x: 5, y: 8, width: 40, height: 20 }],
    { x: 0, y: 0, width: 200, height: 100 },
    'center-x',
  );
  assert.equal(aligned[0].x, 80);

  const snapped = snapLayerCoordsToPixelGrid([{ id: 'l1', x: 12.6, y: 4.2 }]);
  assert.equal(snapped[0].x, 13);
  assert.equal(snapped[0].y, 4);

  assert.equal(transformTextCase('hello world', 'upper'), 'HELLO WORLD');
  assert.equal(transformTextCase('HELLO WORLD', 'title'), 'Hello World');
  assert.equal(transformTextCase('HELLO. WORLD!', 'sentence'), 'Hello. World!');
});

test('16, 17, 18 & 19. Luminosity Selection, Smooth Selection, Print Audit, and Grid Snap', () => {
  // Top half dark, bottom half bright
  const img = new Uint8ClampedArray(8 * 8 * 4);
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i = (y * 8 + x) * 4;
      const v = y < 4 ? 20 : 240;
      img[i] = v;
      img[i + 1] = v;
      img[i + 2] = v;
      img[i + 3] = 255;
    }
  }
  const hiMask = buildLuminositySelectionMask(img, 8, 8, 'highlights');
  assert.equal(hiMask[0], 0);
  assert.ok(hiMask[7 * 8 + 4] > 200);

  const shMask = buildLuminositySelectionMask(img, 8, 8, 'shadows');
  assert.ok(shMask[0] > 200);
  assert.equal(shMask[7 * 8 + 4], 0);

  const smoothed = smoothAlphaSelectionMask(hiMask, 8, 8, 1);
  assert.equal(smoothed.length, 64);

  const audit = computeDocumentPrintAudit(
    1800,
    1200,
    300,
    [
      { type: 'raster', visible: true, width: 1800, height: 1200 },
      { type: 'text', visible: true, width: 400, height: 100 },
    ],
    img,
  );
  assert.equal(audit.widthInches, 6);
  assert.equal(audit.heightInches, 4);
  assert.equal(audit.totalLayers, 2);
  assert.equal(audit.opaqueCoveragePct, 100);

  const gridPt = snapPointToCanvasGrid(43, 61, 32, 2);
  assert.deepEqual(gridPt, { x: 48, y: 64 });
});
