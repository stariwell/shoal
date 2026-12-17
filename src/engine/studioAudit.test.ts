import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CURSOR_STYLE_OPTIONS,
  computeLiveBrushCursorGeometry,
  isBrushCursorTool,
} from './cursorPreview';
import {
  DOCUMENT_PRESETS,
  estimateDocumentMemoryBytes,
  pixelsToUnit,
  ppiToResolution,
  resolutionToPpi,
  unitToPixels,
} from './documentUnits';
import {
  applyChromaticAberration,
  applyHalftone,
  applyHighPass,
  applyOffset,
  applyOilPaint,
  applyRadialBlur,
  applySurfaceBlur,
  applyUnsharpMask,
} from './filters';
import { createDefaultBrushSettings } from './brush';
import { DEFAULT_TABLET_SETTINGS } from './tablet';
import { DEFAULT_SHORTCUTS, findShortcutConflict } from './shortcuts';

function makeSolidRgba(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = a;
  }
  return out;
}

function makeSplitStepRgba(w: number, h: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const isRight = x >= Math.floor(w / 2);
      out[i] = isRight ? 230 : 30;
      out[i + 1] = isRight ? 180 : 40;
      out[i + 2] = isRight ? 60 : 210;
      out[i + 3] = 255;
    }
  }
  return out;
}

describe('Dynamic Brush-Shape Cursor & Drawing Tablet Tilt Engine', () => {
  it('provides 9 distinct crosshair/cursor style options including exact WYSIWYG brush imprint', () => {
    assert.equal(CURSOR_STYLE_OPTIONS.length, 9);
    const ids = new Set(CURSOR_STYLE_OPTIONS.map((o) => o.id));
    assert.equal(ids.size, 9);
    assert.ok(ids.has('brush-tip-preview'));
    assert.ok(ids.has('brush-outline'));
    assert.ok(ids.has('brush-full-crosshair'));
    assert.ok(ids.has('triangle-nib'));
    assert.ok(ids.has('diamond-reticle'));
    assert.ok(ids.has('precise-crosshair'));
  });

  it('rotates and flattens brush silhouette live when drawing tablet stylus tilts on hover', () => {
    const brush = createDefaultBrushSettings({
      size: 60,
      tipShape: 'calligraphy',
      roundness: 80,
      angle: 0,
    });
    const upright = computeLiveBrushCursorGeometry(
      brush,
      { pointerType: 'pen', pressure: 0, tiltX: 0, tiltY: 0, twist: 0, isPressed: false },
      DEFAULT_TABLET_SETTINGS,
    );
    const tilted = computeLiveBrushCursorGeometry(
      brush,
      { pointerType: 'pen', pressure: 0, tiltX: 35, tiltY: 35, twist: 0, isPressed: false },
      DEFAULT_TABLET_SETTINGS,
    );
    assert.equal(upright.radiusX, 30);
    assert.equal(tilted.radiusX, 30); // Hover shows full diameter
    assert.ok(Math.abs(tilted.angleDeg - 45) <= 1, `Expected ~45deg tilt azimuth, got ${tilted.angleDeg}`);
    assert.ok(tilted.roundness < upright.roundness, 'Tilting pen should flatten brush roundness');
    assert.ok(tilted.tiltMagnitudeDeg >= 45);
  });

  it('uses barrel twist when available and scales radius by pressure when nib is pressed', () => {
    const brush = createDefaultBrushSettings({ size: 100, angle: 10, tipShape: 'bristle', roundness: 50 });
    const pressed = computeLiveBrushCursorGeometry(
      brush,
      { pointerType: 'pen', pressure: 0.5, tiltX: 0, tiltY: 0, twist: 75, isPressed: true },
      DEFAULT_TABLET_SETTINGS,
    );
    assert.equal(pressed.angleDeg, 85);
    assert.ok(pressed.radiusX < 50 && pressed.radiusX > 20, `Expected pressure-scaled radius, got ${pressed.radiusX}`);
  });

  it('recognizes all brush and retouch tools including Sharpen and Sponge', () => {
    assert.equal(isBrushCursorTool('brush'), true);
    assert.equal(isBrushCursorTool('sharpen-tool'), true);
    assert.equal(isBrushCursorTool('sponge'), true);
    assert.equal(isBrushCursorTool('rotate-view'), false);
    assert.equal(isBrushCursorTool('move'), false);
  });
});

describe('Document Units, Resolution & Presets Engine', () => {
  it('converts accurately between px, in, cm, mm, pt, and pc at 300 PPI', () => {
    assert.equal(unitToPixels(8.5, 'in', 300), 2550);
    assert.equal(unitToPixels(11, 'in', 300), 3300);
    assert.equal(unitToPixels(210, 'mm', 300), 2480);
    assert.equal(unitToPixels(297, 'mm', 300), 3508);
    assert.equal(unitToPixels(72, 'pt', 300), 300);
    assert.equal(unitToPixels(6, 'pc', 300), 300);
    assert.ok(Math.abs(pixelsToUnit(2550, 'in', 300) - 8.5) < 0.01);
    assert.ok(Math.abs(pixelsToUnit(2480, 'mm', 300) - 210) < 0.2);
  });

  it('converts between PPI and Pixels/cm accurately', () => {
    const ppcm = ppiToResolution(300, 'ppcm');
    assert.ok(Math.abs(ppcm - 118.11) < 0.1);
    assert.ok(Math.abs(resolutionToPpi(ppcm, 'ppcm') - 300) < 0.5);
  });

  it('estimates RAM proportionally for RGB/CMYK and 8-bit/16-bit', () => {
    const rgb8 = estimateDocumentMemoryBytes(1000, 1000, 8, 'RGB');
    const rgb16 = estimateDocumentMemoryBytes(1000, 1000, 16, 'RGB');
    const cmyk8 = estimateDocumentMemoryBytes(1000, 1000, 8, 'CMYK');
    assert.equal(rgb8, 4_000_000);
    assert.equal(rgb16, 8_000_000);
    assert.equal(cmyk8, 5_000_000);
  });

  it('has valid positive dimensions for all built-in presets', () => {
    assert.ok(DOCUMENT_PRESETS.length >= 16);
    for (const p of DOCUMENT_PRESETS) {
      const wPx = unitToPixels(p.width, p.unit, p.dpi);
      const hPx = unitToPixels(p.height, p.unit, p.dpi);
      assert.ok(wPx >= 16 && wPx <= 8192, `Invalid width for ${p.id}`);
      assert.ok(hPx >= 16 && hPx <= 8192, `Invalid height for ${p.id}`);
    }
  });
});

describe('Everyday Photoshop Filters Suite', () => {
  it('High Pass outputs neutral 128 on flat regions and isolates edges', () => {
    const flat = makeSolidRgba(16, 16, 90, 140, 210);
    const hpFlat = applyHighPass(flat, 16, 16, 3);
    assert.equal(hpFlat[0], 128);
    assert.equal(hpFlat[1], 128);
    assert.equal(hpFlat[2], 128);

    const step = makeSplitStepRgba(24, 16);
    const hpStep = applyHighPass(step, 24, 16, 3);
    // At the step boundary x=12, bright side should exceed 128 and dark side x=11 should be below 128
    const leftEdge = hpStep[(8 * 24 + 11) * 4];
    const rightEdge = hpStep[(8 * 24 + 12) * 4];
    assert.ok(leftEdge < 120 && rightEdge > 136, `Expected edge contrast around 128, got ${leftEdge}/${rightEdge}`);
  });

  it('Radial Blur (spin & zoom) blends along radial paths without NaN or alpha corruption', () => {
    const step = makeSplitStepRgba(20, 20);
    const zoom = applyRadialBlur(step, 20, 20, 40, 'zoom');
    const spin = applyRadialBlur(step, 20, 20, 40, 'spin');
    assert.equal(zoom.length, step.length);
    assert.equal(spin.length, step.length);
    assert.equal(zoom[3], 255);
    assert.equal(spin[3], 255);
  });

  it('Surface Blur preserves strong step edges while smoothing subtle differences', () => {
    const step = makeSplitStepRgba(20, 12);
    const out = applySurfaceBlur(step, 20, 12, 3, 25);
    // High-contrast edge (diff ~180 >> threshold 25) should remain crisp
    const left = out[(6 * 20 + 9) * 4];
    const right = out[(6 * 20 + 10) * 4];
    assert.ok(right - left > 170, `Expected crisp edge preserved, got diff ${right - left}`);
  });

  it('Halftone generates dot pattern contrast in monochrome and color modes', () => {
    const mid = makeSolidRgba(24, 24, 120, 120, 120);
    const mono = applyHalftone(mid, 24, 24, 6, 45, true);
    let darkCount = 0;
    let lightCount = 0;
    for (let i = 0; i < mono.length; i += 4) {
      if (mono[i] < 100) darkCount++;
      else lightCount++;
    }
    assert.ok(darkCount > 0 && lightCount > 0, 'Monochrome halftone must produce both ink dots and paper');
  });

  it('Chromatic Aberration shifts red and blue channels horizontally while keeping green fixed', () => {
    const step = makeSplitStepRgba(24, 8);
    const out = applyChromaticAberration(step, 24, 8, 3, 0);
    // At x=10 (just left of step at x=12): R samples x=13 (230), G stays x=10 (40), B samples x=7 (210)
    const idx = (4 * 24 + 10) * 4;
    assert.equal(out[idx], 230);
    assert.equal(out[idx + 1], 40);
    assert.equal(out[idx + 2], 210);
  });

  it('Oil Paint preserves flat regions and runs cleanly on edges', () => {
    const flat = makeSolidRgba(12, 12, 77, 133, 201);
    const out = applyOilPaint(flat, 12, 12, 2);
    assert.equal(out[0], 77);
    assert.equal(out[1], 133);
    assert.equal(out[2], 201);
  });

  it('Offset performs exact seamless toroidal wrap-around', () => {
    const src = new Uint8ClampedArray(4 * 4 * 4);
    // Put a unique red pixel at (0, 0)
    src[0] = 255;
    src[3] = 255;
    const wrapped = applyOffset(src, 4, 4, 2, 1);
    // Should now be at (2, 1)
    const dstIdx = (1 * 4 + 2) * 4;
    assert.equal(wrapped[dstIdx], 255);
    assert.equal(wrapped[0], 0);
  });

  it('Unsharp Mask respects threshold and boosts edge contrast', () => {
    const step = makeSplitStepRgba(20, 12);
    const sharp = applyUnsharpMask(step, 20, 12, 150, 2, 0);
    const rightAtEdge = sharp[(6 * 20 + 10) * 4];
    assert.ok(rightAtEdge >= 230, 'Bright side of step edge should be boosted');
  });

  it('keeps zero keyboard shortcut conflicts across all default shortcuts', () => {
    for (const binding of DEFAULT_SHORTCUTS) {
      const conflict = findShortcutConflict(DEFAULT_SHORTCUTS, binding.action, binding);
      assert.equal(conflict, null, `Shortcut conflict for ${binding.action}: collides with ${conflict?.action}`);
    }
  });
});
