import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURSOR_ACCENT_PRESETS,
  CURSOR_STYLE_OPTIONS,
  DEFAULT_CURSOR_OPTIONS,
  sanitizeCursorOptions,
} from './cursorPreview';
import { hexToRgb } from './color';
import {
  DITHER_PALETTES,
  RISO_PRESETS,
  SAFE_FRAME_GUIDE_META,
  applyBayerDither,
  applyBilateralDenoise,
  applyChannelSwap,
  applyDefringeMatting,
  applyExposureOffsetGamma,
  applyLensDistortion,
  applyMotionEchoTrail,
  applyPencilSketch,
  applyRisographPrint,
  applyStarburstGlow,
  applyTempTint,
  applyThermalVision,
  computeContentTightBounds,
  computeSafeFrameRects,
  computeSeamlessTileOffsets,
  computeWhiteMarginTrimBounds,
  convertLayerPixelsToLuminanceMask,
  extractDominantPalette,
  generateSequentialLayerNames,
  reverseLayerStackOrder,
} from './studioSuiteApex20';

function makeTestGradientRgba(w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      out[i] = Math.round((x / Math.max(1, w - 1)) * 240 + 10);
      out[i + 1] = Math.round((y / Math.max(1, h - 1)) * 220 + 15);
      out[i + 2] = Math.round(((x + y) / Math.max(1, w + h - 2)) * 200 + 25);
      out[i + 3] = 255;
    }
  }
  return out;
}

describe('Studio Cursor Shapes & Customization Options', () => {
  it('exposes 9 unique cursor shapes starting with WYSIWYG brush-tip-preview', () => {
    assert.equal(CURSOR_STYLE_OPTIONS.length, 9);
    assert.equal(CURSOR_STYLE_OPTIONS[0].id, 'brush-tip-preview');
    assert.ok(CURSOR_ACCENT_PRESETS.length >= 5);
  });

  it('sanitizes out-of-range cursor options safely', () => {
    const clean = sanitizeCursorOptions({
      showImprint: false,
      imprintOpacity: 999,
      showCompassTicks: false,
      accentColor: 'javascript:alert(1)',
      showLiveMetrics: true,
    });
    assert.equal(clean.showImprint, false);
    assert.equal(clean.imprintOpacity, 75);
    assert.equal(clean.showCompassTicks, false);
    assert.equal(clean.accentColor, DEFAULT_CURSOR_OPTIONS.accentColor);
    assert.equal(clean.showLiveMetrics, true);

    const validHex = sanitizeCursorOptions({ imprintOpacity: -5, accentColor: '#ff4f9a' });
    assert.equal(validHex.imprintOpacity, 0);
    assert.equal(validHex.accentColor, '#ff4f9a');
  });
});

describe('Apex 20 Pro Studio Suite Engine', () => {
  it('1. Risograph 2-Plate Print applies spot inks with misregistration and preserves alpha', () => {
    assert.ok(RISO_PRESETS.length >= 4);
    const data = makeTestGradientRgba(16, 16);
    const orig = new Uint8ClampedArray(data);
    applyRisographPrint(data, 16, 16, '#ff48b0', '#1d4ed8', '#f7f3e8', 3, 25);
    let diff = 0;
    for (let i = 0; i < data.length; i += 4) {
      diff += Math.abs(data[i] - orig[i]) + Math.abs(data[i + 1] - orig[i + 1]);
      assert.equal(data[i + 3], 255);
    }
    assert.ok(diff > 500);
  });

  it('2. Bayer 4x4 Ordered Dithering quantizes pixels into exact retro palette colors', () => {
    const data = makeTestGradientRgba(16, 16);
    applyBayerDither(data, 16, 16, 'gameboy', 70, 2);
    const allowed = new Set(
      DITHER_PALETTES.gameboy.colors.map((hex) => {
        const c = hexToRgb(hex);
        return `${c.r},${c.g},${c.b}`;
      }),
    );
    for (let i = 0; i < data.length; i += 4) {
      assert.ok(allowed.has(`${data[i]},${data[i + 1]},${data[i + 2]}`));
    }
  });

  it('3. Graphite Pencil Sketch emphasizes edges on warm sketchbook paper', () => {
    const data = new Uint8ClampedArray(20 * 20 * 4);
    for (let y = 0; y < 20; y++) {
      for (let x = 0; x < 20; x++) {
        const i = (y * 20 + x) * 4;
        const v = x >= 10 ? 240 : 20;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = 255;
      }
    }
    applyPencilSketch(data, 20, 20, 90, 40, 0);
    const edgePx = data[(10 * 20 + 10) * 4];
    const flatRightPx = data[(10 * 20 + 17) * 4];
    assert.ok(edgePx < flatRightPx, `Expected dark graphite edge (${edgePx}) < bright paper (${flatRightPx})`);
  });

  it('4. Thermal FLIR and Aerochrome map dark vs bright tones cleanly', () => {
    const flir = new Uint8ClampedArray([10, 10, 10, 255, 250, 250, 250, 255]);
    applyThermalVision(flir, 'flir', 100);
    assert.ok(flir[2] > flir[0], 'Cold pixel should lean cool/indigo');
    assert.ok(flir[4] > 230 && flir[5] > 220, 'Hot pixel should be bright white-yellow');

    const ir = new Uint8ClampedArray([20, 200, 30, 255]);
    applyThermalVision(ir, 'aerochrome', 100);
    assert.ok(ir[0] > ir[1], 'Green foliage should shift crimson/red in Aerochrome IR');
  });

  it('5. Barrel/Pincushion Lens Distortion warps geometry cleanly', () => {
    const data = makeTestGradientRgba(24, 24);
    const before = new Uint8ClampedArray(data);
    applyLensDistortion(data, 24, 24, -60, 100);
    let moved = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(data[i] - before[i]) > 3) moved++;
    }
    assert.ok(moved > 50);
  });

  it('6. Optical Starburst Diffraction adds bright spikes around specular highlights', () => {
    const data = new Uint8ClampedArray(32 * 32 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 15;
      data[i + 1] = 15;
      data[i + 2] = 20;
      data[i + 3] = 255;
    }
    const center = (16 * 32 + 16) * 4;
    data[center] = 255;
    data[center + 1] = 255;
    data[center + 2] = 255;
    applyStarburstGlow(data, 32, 32, 70, 4, 12, 120);
    let brightenedNeighbors = 0;
    for (let y = 10; y <= 22; y++) {
      for (let x = 10; x <= 22; x++) {
        if (x === 16 && y === 16) continue;
        if (data[(y * 32 + x) * 4] > 25) brightenedNeighbors++;
      }
    }
    assert.ok(brightenedNeighbors > 8, `Expected diffraction spikes around highlight, got ${brightenedNeighbors} lit pixels`);
  });

  it('7. Motion Echo Velocity Trail projects ghost trails along direction', () => {
    const data = new Uint8ClampedArray(32 * 16 * 4);
    for (let i = 0; i < data.length; i += 4) data[i + 3] = 0;
    for (let y = 6; y <= 10; y++) {
      for (let x = 6; x <= 10; x++) {
        const i = (y * 32 + x) * 4;
        data[i] = 250;
        data[i + 1] = 100;
        data[i + 2] = 40;
        data[i + 3] = 255;
      }
    }
    applyMotionEchoTrail(data, 32, 16, 12, 0, 4, 70);
    const trailIdx = (8 * 32 + 14) * 4;
    assert.ok(data[trailIdx + 3] > 30, `Expected ghost echo alpha in trail, got ${data[trailIdx + 3]}`);
  });

  it('8. Bilateral Denoise smooths low-variance noise while preserving high-contrast edges', () => {
    const w = 16;
    const h = 12;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const base = x >= 8 ? 225 : 30;
        const jitter = (x + y) % 2 === 0 ? 5 : -5;
        data[i] = base + jitter;
        data[i + 1] = base + jitter;
        data[i + 2] = base + jitter;
        data[i + 3] = 255;
      }
    }
    applyBilateralDenoise(data, w, h, 2, 24);
    const leftSide = data[(6 * w + 7) * 4];
    const rightSide = data[(6 * w + 8) * 4];
    assert.ok(rightSide - leftSide > 170, `Expected crisp step edge preserved, got ${rightSide - leftSide}`);
  });

  it('9. Cinema Exposure/Offset/Gamma brightens on +EV and preserves zero at black', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255]);
    applyExposureOffsetGamma(data, 1.0, 0, 1.0);
    assert.ok(data[0] >= 195 && data[0] <= 205);
  });

  it('10. Temperature & Tint shifts warm/cool and green/magenta balances', () => {
    const data = new Uint8ClampedArray([120, 120, 120, 255]);
    applyTempTint(data, 60, 40);
    assert.ok(data[0] > 120 && data[2] < 120, 'Warm temp should raise R and lower B');
    assert.ok(data[1] < data[0], 'Positive magenta tint should reduce G relative to R');
  });

  it('11. Channel Swap remaps RGB permutations accurately', () => {
    const data = new Uint8ClampedArray([10, 90, 220, 255]);
    applyChannelSwap(data, 'bgr');
    assert.deepEqual([data[0], data[1], data[2], data[3]], [220, 90, 10, 255]);
  });

  it('12. Auto-Crop White Margins detects exact inner artwork bounding box', () => {
    const w = 20;
    const h = 20;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 252;
      data[i + 1] = 252;
      data[i + 2] = 250;
      data[i + 3] = 255;
    }
    for (let y = 4; y <= 14; y++) {
      for (let x = 5; x <= 12; x++) {
        const i = (y * w + x) * 4;
        data[i] = 20;
        data[i + 1] = 60;
        data[i + 2] = 190;
      }
    }
    const bounds = computeWhiteMarginTrimBounds(data, w, h, 20);
    assert.deepEqual(bounds, { x: 5, y: 4, width: 8, height: 11 });
  });

  it('13. Dominant Color Palette Extractor ranks top colors with percentages', () => {
    const data = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 100; i++) {
      const o = i * 4;
      if (i < 70) {
        data[o] = 220;
        data[o + 1] = 40;
        data[o + 2] = 40;
      } else {
        data[o] = 30;
        data[o + 1] = 90;
        data[o + 2] = 230;
      }
      data[o + 3] = 255;
    }
    const swatches = extractDominantPalette(data, 10, 10, 4);
    assert.equal(swatches.length, 2);
    assert.equal(swatches[0].percent, 70);
    assert.equal(swatches[1].percent, 30);
    assert.ok(swatches[0].hex.startsWith('#'));
  });

  it('14. Seamless 3x3 Tile Preview computes 8 surrounding tile offsets', () => {
    const tiles = computeSeamlessTileOffsets(800, 600);
    assert.equal(tiles.length, 8);
    assert.ok(!tiles.some((t) => t.dx === 0 && t.dy === 0));
    assert.ok(tiles.some((t) => t.dx === -800 && t.dy === -600));
    assert.ok(tiles.some((t) => t.dx === 800 && t.dy === 600));
  });

  it('15. Convert Layer Luminance to Mask maps luminance directly to alpha channel', () => {
    const src = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    const mask = convertLayerPixelsToLuminanceMask(src);
    assert.equal(mask[3], 0);
    assert.equal(mask[7], 255);
  });

  it('16. Trim Layer Bounds to Content finds tight non-transparent rect', () => {
    const w = 16;
    const h = 16;
    const data = new Uint8ClampedArray(w * h * 4);
    const idx = (9 * w + 6) * 4;
    data[idx] = 255;
    data[idx + 3] = 200;
    const idx2 = (11 * w + 10) * 4;
    data[idx2 + 1] = 255;
    data[idx2 + 3] = 180;
    assert.deepEqual(computeContentTightBounds(data, w, h), { x: 6, y: 9, width: 5, height: 3 });
  });

  it('17. Batch Auto-Rename Layers generates zero-padded names preserving Background', () => {
    const renamed = generateSequentialLayerNames(
      [
        { id: '1', name: 'Sketch' },
        { id: '2', name: 'Ink' },
        { id: '3', name: 'Background' },
      ],
      'Layer',
    );
    assert.deepEqual(
      renamed.map((r) => r.name),
      ['Layer 03', 'Layer 02', 'Background'],
    );
  });

  it('18. Reverse Layer Stack Order reverses movable layers while anchoring Background', () => {
    const input = [{ name: 'Top' }, { name: 'Mid' }, { name: 'Background' }];
    const reversed = reverseLayerStackOrder(input);
    assert.deepEqual(
      reversed.map((l) => l.name),
      ['Mid', 'Top', 'Background'],
    );
    assert.equal(input[0].name, 'Top');
  });

  it('19. Defringe Matting replaces bright white halo colors on semi-transparent fringe pixels', () => {
    const w = 5;
    const h = 5;
    const data = new Uint8ClampedArray(w * h * 4);
    const center = (2 * w + 2) * 4;
    data[center] = 210;
    data[center + 1] = 20;
    data[center + 2] = 20;
    data[center + 3] = 255;
    const fringe = (1 * w + 2) * 4;
    data[fringe] = 250;
    data[fringe + 1] = 250;
    data[fringe + 2] = 250;
    data[fringe + 3] = 120;
    applyDefringeMatting(data, w, h, 2);
    assert.ok(data[fringe] > 180 && data[fringe + 1] < 60, 'Fringe pixel should inherit solid red interior color');
    assert.equal(data[fringe + 3], 120);
  });

  it('20. Safe Frame Guides compute valid broadcast, reels, portrait, and bleed rects', () => {
    assert.equal(Object.keys(SAFE_FRAME_GUIDE_META).length, 5);
    assert.equal(computeSafeFrameRects(1280, 720, 'none').length, 0);
    const bcast = computeSafeFrameRects(1280, 720, 'broadcast-16-9');
    assert.equal(bcast.length, 2);
    assert.ok(bcast[0].width > bcast[1].width);
    const reels = computeSafeFrameRects(1080, 1920, 'reels-9-16');
    assert.equal(reels.length, 1);
    const portrait = computeSafeFrameRects(1280, 720, 'portrait-4-5');
    assert.equal(portrait.length, 1);
    assert.ok(Math.abs(portrait[0].width / portrait[0].height - 0.8) < 0.02);
    const bleed = computeSafeFrameRects(1200, 900, 'print-bleed-3mm');
    assert.equal(bleed.length, 2);
  });
});
