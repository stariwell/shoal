import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJUSTMENT_LABELS,
  ALL_ADJUSTMENT_KINDS,
  applyAdjustmentToPixels,
  createDefaultAdjustmentData,
} from './adjustments';
import { buildSampleAbrBuffer, decodePackBitsRow, parseAbrBuffer } from './abr';
import {
  DEFAULT_WORKSPACE_LAYOUT,
  clampInspectorWidth,
  clampSectionHeight,
  clampToolbarWidth,
  computeToolbarColumns,
  sanitizeWorkspaceLayout,
  setInspectorWidthState,
  setSectionHeightState,
  setToolbarWidthState,
} from './workspaceLayout';
import { clampDirtyRect, resolveEffectiveGroupState } from './compositor';
import { applyPressureGamma, createDefaultBrushSettings } from './brush';
import type { Layer } from '../types/editor';

function makeCircularAlphaMask(width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const maxR = Math.min(cx, cy);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dist = Math.hypot(x - cx, y - cy) / Math.max(1, maxR);
      mask[y * width + x] = dist >= 1 ? 0 : Math.round((1 - dist) * 255);
    }
  }
  return mask;
}

describe('Live Non-Destructive Adjustment Layers (adjustments.ts)', () => {
  it('exposes all 11 adjustment kinds with labels and valid defaults', () => {
    assert.equal(ALL_ADJUSTMENT_KINDS.length, 11);
    for (const kind of ALL_ADJUSTMENT_KINDS) {
      assert.ok(ADJUSTMENT_LABELS[kind].length > 0);
      const data = createDefaultAdjustmentData(kind);
      assert.equal(data.kind, kind);
    }
  });

  it('transforms RGBA pixels accurately while preserving alpha across all 10 adjustment types', () => {
    const base = new Uint8ClampedArray([220, 90, 60, 200, 40, 120, 210, 128]);

    // Invert
    const inv = new Uint8ClampedArray(base);
    applyAdjustmentToPixels(inv, createDefaultAdjustmentData('invert'));
    assert.equal(inv[0], 35);
    assert.equal(inv[1], 165);
    assert.equal(inv[2], 195);
    assert.equal(inv[3], 200);
    assert.equal(inv[7], 128);

    // Brightness/Contrast (brighten)
    const bc = new Uint8ClampedArray(base);
    applyAdjustmentToPixels(bc, { ...createDefaultAdjustmentData('brightness-contrast'), brightness: 40, contrast: 20 });
    assert.ok(bc[0] > base[0]);
    assert.equal(bc[3], 200);

    // Exposure (+1 EV should significantly brighten midtone)
    const exp = new Uint8ClampedArray(base);
    applyAdjustmentToPixels(exp, { ...createDefaultAdjustmentData('exposure'), exposure: 1.0, gamma: 1.0 });
    assert.ok(exp[1] > base[1] * 1.5);
    assert.equal(exp[3], 200);

    // Hue/Saturation (full desaturation -> gray)
    const hs = new Uint8ClampedArray(base);
    applyAdjustmentToPixels(hs, { ...createDefaultAdjustmentData('hue-saturation'), saturation: -100 });
    assert.ok(Math.abs(hs[0] - hs[1]) <= 2 && Math.abs(hs[1] - hs[2]) <= 2);

    // Black & White -> equal RGB channels
    const bw = new Uint8ClampedArray(base);
    applyAdjustmentToPixels(bw, createDefaultAdjustmentData('black-and-white'));
    assert.equal(bw[0], bw[1]);
    assert.equal(bw[1], bw[2]);

    // Photo Filter (Warming increases R relative to B)
    const pf = new Uint8ClampedArray([100, 100, 100, 255]);
    applyAdjustmentToPixels(pf, { ...createDefaultAdjustmentData('photo-filter'), filterColor: '#ff8800', filterDensity: 60 });
    assert.ok(pf[0] > pf[2]);

    // Color Balance (push red, reduce blue)
    const cb = new Uint8ClampedArray([120, 120, 120, 255]);
    applyAdjustmentToPixels(cb, { ...createDefaultAdjustmentData('color-balance'), redShift: 60, blueShift: -40 });
    assert.ok(cb[0] > cb[2]);

    // Vibrance (boosts muted color)
    const vib = new Uint8ClampedArray([160, 110, 100, 255]);
    applyAdjustmentToPixels(vib, { ...createDefaultAdjustmentData('vibrance'), vibrance: 80 });
    assert.ok(vib[0] - vib[2] > 60);

    // Posterize (levels = 2 -> only 0 or 255)
    const post = new Uint8ClampedArray(base);
    applyAdjustmentToPixels(post, { ...createDefaultAdjustmentData('posterize'), levels: 2 });
    assert.ok(post[0] === 0 || post[0] === 255);
    assert.ok(post[4] === 0 || post[4] === 255);

    // Threshold (128 -> pure black or pure white)
    const thresh = new Uint8ClampedArray([30, 30, 30, 255, 220, 220, 220, 255]);
    applyAdjustmentToPixels(thresh, { ...createDefaultAdjustmentData('threshold'), threshold: 128 });
    assert.equal(thresh[0], 0);
    assert.equal(thresh[4], 255);

    // Gradient Map (dark -> shadow, bright -> highlight)
    const gm = new Uint8ClampedArray([10, 10, 10, 255, 250, 250, 250, 255]);
    applyAdjustmentToPixels(gm, {
      ...createDefaultAdjustmentData('gradient-map'),
      gradientShadow: '#0000ff',
      gradientMidtone: '#00ff00',
      gradientHighlight: '#ff0000',
    });
    assert.ok(gm[2] > gm[0]); // dark pixel mapped toward blue shadow
    assert.ok(gm[4] > gm[6]); // bright pixel mapped toward red highlight
  });
});

describe('Native Adobe .ABR Binary Brush Parser (abr.ts)', () => {
  it('decodes PackBits RLE rows with literal and repeat runs', () => {
    // 0x02 => 3 literal bytes (10, 20, 30), 0xFE (-2 => 3 repeats of 99)
    const encoded = new Uint8Array([0x02, 10, 20, 30, 0xfe, 99]);
    const dst = new Uint8Array(6);
    decodePackBitsRow(encoded, 0, encoded.length, dst, 0, 6);
    assert.deepEqual(Array.from(dst), [10, 20, 30, 99, 99, 99]);
  });

  it('round-trips uncompressed raw ABR v6 brushes cleanly', () => {
    const mask = makeCircularAlphaMask(16, 16);
    const buf = buildSampleAbrBuffer(mask, 16, 16, false);
    const brushes = parseAbrBuffer(buf);
    assert.equal(brushes.length, 1);
    const tip = brushes[0];
    assert.equal(tip.width, 16);
    assert.equal(tip.height, 16);
    assert.equal(tip.rgba.length, 16 * 16 * 4);
    // Center pixel should have strong alpha, corner should be 0
    assert.ok(tip.rgba[(8 * 16 + 8) * 4 + 3] > 180);
    assert.equal(tip.rgba[3], 0);
  });

  it('round-trips PackBits RLE compressed ABR v6 brushes cleanly', () => {
    const mask = makeCircularAlphaMask(20, 20);
    const buf = buildSampleAbrBuffer(mask, 20, 20, true);
    const brushes = parseAbrBuffer(buf);
    assert.equal(brushes.length, 1);
    const tip = brushes[0];
    assert.equal(tip.width, 20);
    assert.equal(tip.height, 20);
    assert.ok(tip.rgba[(10 * 20 + 10) * 4 + 3] > 180);
    assert.equal(tip.rgba[3], 0);
  });

  it('returns empty array safely for malformed or unsupported buffers', () => {
    assert.deepEqual(parseAbrBuffer(new ArrayBuffer(4)), []);
    const garbage = new Uint8Array(32).fill(0x55);
    assert.deepEqual(parseAbrBuffer(garbage.buffer), []);
  });
});

describe('Workspace Edge-Drag Resizing State (workspaceLayout.ts)', () => {
  it('clamps toolbar width, inspector width, and dock section heights to ergonomic bounds', () => {
    assert.equal(clampToolbarWidth(10), 34);
    assert.equal(clampToolbarWidth(999), 136);
    assert.equal(clampToolbarWidth(72.6), 73);

    assert.equal(clampInspectorWidth(100), 220);
    assert.equal(clampInspectorWidth(900), 540);
    assert.equal(clampInspectorWidth(340), 340);

    assert.equal(clampSectionHeight(20), 110);
    assert.equal(clampSectionHeight(900), 560);
    assert.equal(clampSectionHeight(250), 250);
  });

  it('computes 1, 2, or 3 toolbar columns cleanly based on dragged width', () => {
    assert.equal(computeToolbarColumns(44), 1);
    assert.equal(computeToolbarColumns(66), 2);
    assert.equal(computeToolbarColumns(112), 3);
  });

  it('updates and sanitizes persisted dimensions safely', () => {
    let layout = setToolbarWidthState(DEFAULT_WORKSPACE_LAYOUT, 110);
    layout = setInspectorWidthState(layout, 410);
    layout = setSectionHeightState(layout, 'navigator-color', 280);

    assert.equal(layout.toolbarWidth, 110);
    assert.equal(layout.inspectorWidth, 410);
    assert.equal(layout.sectionHeights['navigator-color'], 280);

    const sanitized = sanitizeWorkspaceLayout({
      ...layout,
      toolbarWidth: 9999,
      inspectorWidth: -50,
      sectionHeights: { 'navigator-color': 9999 },
    });
    assert.equal(sanitized.toolbarWidth, 136);
    assert.equal(sanitized.inspectorWidth, 220);
    assert.equal(sanitized.sectionHeights['navigator-color'], 560);
  });
});

describe('Compositor Dirty-Rect & Layer Group Inheritance (compositor.ts)', () => {
  it('clamps dirty rects inside document dimensions and returns null when empty', () => {
    assert.deepEqual(clampDirtyRect({ x: -10, y: 5, width: 50, height: 40 }, 100, 100), {
      x: 0,
      y: 5,
      width: 40,
      height: 40,
    });
    assert.equal(clampDirtyRect({ x: 200, y: 200, width: 20, height: 20 }, 100, 100), null);
    assert.equal(clampDirtyRect(undefined, 100, 100), null);
  });

  it('propagates visibility and multiplicative opacity through nested Layer Groups', () => {
    const groupA = { id: 'gA', type: 'group', visible: true, opacity: 50 } as Layer;
    const groupB = { id: 'gB', type: 'group', visible: true, opacity: 50, parentId: 'gA' } as Layer;
    const child = { id: 'c1', type: 'raster', visible: true, opacity: 100, parentId: 'gB' } as Layer;
    const byId = new Map<string, Layer>([
      ['gA', groupA],
      ['gB', groupB],
      ['c1', child],
    ]);

    const state = resolveEffectiveGroupState(child, byId);
    assert.equal(state.visible, true);
    assert.ok(Math.abs(state.opacityMult - 0.25) < 0.001);

    groupA.visible = false;
    const hiddenState = resolveEffectiveGroupState(child, byId);
    assert.equal(hiddenState.visible, false);
  });
});

describe('Brush Pressure Gamma Curve & Dual Brush Defaults (brush.ts)', () => {
  it('maps stylus pressure with customizable gamma curve while preserving 0 and 1 endpoints', () => {
    assert.equal(applyPressureGamma(0, 0.5), 0);
    assert.equal(applyPressureGamma(1, 2.2), 1);
    assert.equal(applyPressureGamma(0.5, 1.0), 0.5);
    assert.ok(applyPressureGamma(0.3, 0.5) > 0.3);
    assert.ok(applyPressureGamma(0.3, 2.0) < 0.3);
  });

  it('initializes Dual Brush and pressureGamma defaults cleanly', () => {
    const defaults = createDefaultBrushSettings();
    assert.equal(defaults.dualBrushEnabled, false);
    assert.equal(defaults.pressureGamma, 1.0);
    assert.ok((defaults.dualBrushScale ?? 0) > 0);
  });
});
