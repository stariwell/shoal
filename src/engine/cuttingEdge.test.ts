import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGranulationFactor,
  computeVelocitySizeMultiplier,
  mixPigmentsKubelkaMunk,
} from './pigmentMix';
import {
  applyRectPixels,
  clampPixelRect,
  createCoWEntry,
  estimateStudioMemoryStats,
  extractRectPixels,
  formatBytesCompact,
  trimHistoryPoolToBudget,
  type HistoryMemoryEntry,
} from './memoryEngine';
import { BRUSH_PRESETS, mixWetPigment } from './brush';
import {
  DEFAULT_WORKSPACE_LAYOUT,
  expandSection,
  focusLayersSection,
  isLayersFocused,
  restoreAllDockSections,
} from './workspaceLayout';
import {
  COLOR_WHEEL_MODES,
  computeWheelHarmonyNodes,
  cycleColorWheelMode,
  getTriangleVertices,
  hsvHueToRybHue,
  pointToTriangleSV,
  rybHueToHsvHue,
  svToTrianglePoint,
  wheelAngleToRotatingRingScreenAngle,
  rotatingRingTapToWheelAngle,
  rotatingRingDragToWheelAngle,
} from './colorWheel';
import { detectMobileBrowser, detectTouchDeviceMode } from './deviceDetect';
import { createDefaultLayerEffects, type Layer } from '../types/editor';

// ============================================================================
// 1. Rebelle Studio Kubelka-Munk Subtractive Pigment & Granulation Engine
// ============================================================================

test('Kubelka-Munk pigment mixing produces true natural Green from Blue + Yellow', () => {
  const ultramarineBlue = { r: 29, g: 78, b: 216 };
  const hansaYellow = { r: 250, g: 204, b: 21 };

  const mixed = mixPigmentsKubelkaMunk(ultramarineBlue, hansaYellow, 0.5);
  assert.ok(
    mixed.g > mixed.r + 25 && mixed.g > mixed.b + 20,
    `Expected green-dominant pigment mix, got rgb(${mixed.r}, ${mixed.g}, ${mixed.b})`,
  );

  // Boundary conditions preserve pure endpoint colors
  assert.deepEqual(mixPigmentsKubelkaMunk(ultramarineBlue, hansaYellow, 0), ultramarineBlue);
  assert.deepEqual(mixPigmentsKubelkaMunk(ultramarineBlue, hansaYellow, 1), hansaYellow);
});

test('Rebelle watercolor granulation pools pigment in paper valleys and thins on peaks', () => {
  assert.equal(computeGranulationFactor(0.1, 0), 1);
  assert.equal(computeGranulationFactor(0.9, 0), 1);

  const inValley = computeGranulationFactor(0.08, 0.85);
  const onPeak = computeGranulationFactor(0.92, 0.85);
  assert.ok(inValley > onPeak * 3, `Expected strong valley pooling (${inValley} vs ${onPeak})`);
  assert.ok(onPeak >= 0.12 && inValley <= 1.35);
});

test('Krita velocity-to-size tapering narrows fast flicks when negative and flares when positive', () => {
  assert.equal(computeVelocitySizeMultiplier(1.5, 0), 1);
  const slowTaper = computeVelocitySizeMultiplier(0.1, -70);
  const fastTaper = computeVelocitySizeMultiplier(2.2, -70);
  assert.ok(fastTaper < slowTaper && fastTaper < 0.65, `Expected taper on fast flick: ${fastTaper}`);

  const fastFlare = computeVelocitySizeMultiplier(2.2, 80);
  assert.ok(fastFlare > 1.4, `Expected flare on positive velocity sensitivity: ${fastFlare}`);
});

test('Krita & Rebelle master brush presets exist with configured optical & velocity physics', () => {
  const impasto = BRUSH_PRESETS.find((p) => p.id === 'rebelle-impasto-oil');
  const wc = BRUSH_PRESETS.find((p) => p.id === 'rebelle-granulating-wc');
  const smudge = BRUSH_PRESETS.find((p) => p.id === 'krita-color-smudge');
  const inker = BRUSH_PRESETS.find((p) => p.id === 'krita-speed-inker');

  assert.ok(impasto && impasto.settings.pigmentMix === true && (impasto.settings.impastoDepth ?? 0) >= 60);
  assert.ok(wc && wc.settings.pigmentMix === true && (wc.settings.granulation ?? 0) >= 60);
  assert.ok(smudge && smudge.settings.pigmentMix === true && (smudge.settings.wetness ?? 0) >= 60);
  assert.ok(inker && (inker.settings.velocitySize ?? 0) < 0);

  const wetGreen = mixWetPigment(
    { r: 29, g: 78, b: 216 },
    { r: 250, g: 204, b: 21, a: 255 },
    { r: 29, g: 78, b: 216 },
    95,
    10,
    true,
  );
  assert.ok(wetGreen.g > wetGreen.r && wetGreen.g > wetGreen.b);
});

// ============================================================================
// 2. RAM-Friendly Copy-on-Write (CoW) History & Pixel Patch Compression
// ============================================================================

test('clampPixelRect safely clips bounding rectangles to canvas extents', () => {
  assert.deepEqual(clampPixelRect({ x: -10, y: 5, width: 50, height: 40 }, 100, 100), {
    x: 0,
    y: 5,
    width: 40,
    height: 40,
  });
  assert.equal(clampPixelRect({ x: 120, y: 10, width: 20, height: 20 }, 100, 100), null);
});

test('extractRectPixels + applyRectPixels performs lossless sub-rect round-trip', () => {
  const W = 8;
  const H = 8;
  const buf = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < buf.length; i++) buf[i] = (i * 17) % 256;

  const rect = { x: 2, y: 3, width: 4, height: 3 };
  const snapshot = extractRectPixels(buf, W, rect);
  const originalCopy = new Uint8ClampedArray(buf);

  // Overwrite pixels inside the rect
  for (let y = rect.y; y < rect.y + rect.height; y++) {
    for (let x = rect.x; x < rect.x + rect.width; x++) {
      const idx = (y * W + x) * 4;
      buf[idx] = 255;
      buf[idx + 1] = 0;
      buf[idx + 2] = 0;
      buf[idx + 3] = 255;
    }
  }

  applyRectPixels(buf, W, rect, snapshot);
  assert.deepEqual(buf, originalCopy);
});

test('createCoWEntry shares untouched canvas references (0 extra bytes) and clones only mutated layers', () => {
  // Minimal DOM canvas stub so cloneCanvas works in Node unit tests
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({ drawImage: () => {} }),
    }),
  };

  try {
    const makeStubCanvas = (w: number, h: number) =>
      ({
        width: w,
        height: h,
        getContext: () => ({ drawImage: () => {} }),
      }) as unknown as HTMLCanvasElement;

    const bgLayer: Layer = {
      id: 'bg',
      name: 'Background',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: 1000,
      height: 1000,
      canvas: makeStubCanvas(1000, 1000),
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    const paintLayer: Layer = {
      ...bgLayer,
      id: 'paint',
      name: 'Paint',
      canvas: makeStubCanvas(1000, 1000),
    };

    const entry1 = createCoWEntry('h1', [paintLayer, bgLayer], null, null);
    assert.equal(entry1.estimatedBytes, 2 * 1000 * 1000 * 4);

    // Mutate ONLY 'paint'; 'bg' must share the exact same canvasRef with 0 extra bytes!
    const entry2 = createCoWEntry('h2', [paintLayer, bgLayer], new Set(['paint']), entry1);
    assert.equal(entry2.estimatedBytes, 1000 * 1000 * 4);
    assert.equal(entry2.layersMeta?.[1].canvasRef, entry1.layersMeta?.[1].canvasRef);
    assert.notEqual(entry2.layersMeta?.[0].canvasRef, entry1.layersMeta?.[0].canvasRef);

    // Non-pixel reorder mutation allocates 0 bytes!
    const entry3 = createCoWEntry('h3', [bgLayer, paintLayer], new Set([]), entry2);
    assert.equal(entry3.estimatedBytes, 0);

    const stats = estimateStudioMemoryStats([bgLayer, paintLayer], [entry1, entry2, entry3]);
    assert.ok(stats.savedByCoWPercent >= 40, `Expected CoW RAM savings >= 40%, got ${stats.savedByCoWPercent}%`);
  } finally {
    (globalThis as { document?: unknown }).document = prevDoc;
  }
});

test('trimHistoryPoolToBudget evicts oldest entries to enforce RAM cap while keeping minKeep', () => {
  const pool = new Map<string, HistoryMemoryEntry>();
  const ids = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
  for (const id of ids) {
    pool.set(id, { id, kind: 'cow-full', estimatedBytes: 10 * 1024 * 1024 });
  }
  const kept = trimHistoryPoolToBudget(pool, ids, 32 * 1024 * 1024, 3);
  assert.deepEqual(kept, ['h4', 'h5', 'h6']);
  assert.equal(pool.size, 3);
  assert.equal(pool.has('h1'), false);
  assert.equal(formatBytesCompact(512), '512 B');
  assert.equal(formatBytesCompact(2048), '2.0 KB');
  assert.equal(formatBytesCompact(5 * 1024 * 1024), '5.0 MB');
});

// ============================================================================
// 3. Right-Hand Panel Minimize & Focus Layers Mode
// ============================================================================

test('focusLayersSection compacts top/mid panels so Layers dominates, and restoreAllDockSections restores them', () => {
  const base = {
    ...DEFAULT_WORKSPACE_LAYOUT,
    sectionHeights: { 'layers-history': 260 },
  };
  assert.equal(isLayersFocused(base), false);

  const focused = focusLayersSection(base);
  assert.equal(isLayersFocused(focused), true);
  assert.equal(focused.collapsedSections['navigator-color'], true);
  assert.equal(focused.collapsedSections['inspector-brush'], true);
  assert.equal(focused.collapsedSections['layers-history'], false);
  assert.equal(focused.sectionHeights?.['layers-history'], undefined);

  const expandedColor = expandSection(focused, 'navigator-color');
  assert.equal(expandedColor.collapsedSections['navigator-color'], false);
  assert.equal(isLayersFocused(expandedColor), false);

  const restored = restoreAllDockSections(focused);
  assert.equal(restored.collapsedSections['navigator-color'], false);
  assert.equal(restored.collapsedSections['inspector-brush'], false);
  assert.equal(restored.collapsedSections['layers-history'], false);
  assert.equal(isLayersFocused(restored), false);
});

test('Default PC workspace shows Navigator and Layers expanded with Properties/Brushes neatly minimized', () => {
  assert.equal(Boolean(DEFAULT_WORKSPACE_LAYOUT.collapsedSections['navigator-color']), false);
  assert.equal(Boolean(DEFAULT_WORKSPACE_LAYOUT.collapsedSections['inspector-brush']), true);
  assert.equal(Boolean(DEFAULT_WORKSPACE_LAYOUT.collapsedSections['layers-history']), false);
});

// ============================================================================
// 4. 4-Mode Artist Color Wheel Math (HSV Tri / HSV Box / RYB Painter / Disc)
// ============================================================================

test('cycleColorWheelMode loops cleanly through all 4 artist wheel modes forward and backward', () => {
  assert.equal(COLOR_WHEEL_MODES.length, 4);
  let mode = COLOR_WHEEL_MODES[0].id;
  const visited = [mode];
  for (let i = 0; i < 4; i++) {
    mode = cycleColorWheelMode(mode, 1);
    visited.push(mode);
  }
  assert.equal(visited[0], visited[4]);
  assert.equal(new Set(visited.slice(0, 4)).size, 4);
  assert.equal(cycleColorWheelMode('hsv-triangle', -1), 'polar-disc');
});

test('RYB Painter Wheel bijection maps optical complements accurately (Red↔Green, Blue↔Orange)', () => {
  // RYB 0° Red -> HSV 0°; RYB 180° Green -> HSV 120°; RYB 60° Orange -> HSV 30°; RYB 240° Blue -> HSV 240°
  assert.equal(rybHueToHsvHue(0), 0);
  assert.equal(rybHueToHsvHue(60), 30);
  assert.equal(rybHueToHsvHue(120), 60);
  assert.equal(rybHueToHsvHue(180), 120);
  assert.equal(rybHueToHsvHue(240), 240);

  // Round-trip bijection accuracy across all 360 degrees
  for (let deg = 0; deg < 360; deg += 15) {
    const back = hsvHueToRybHue(rybHueToHsvHue(deg));
    assert.ok(Math.abs(back - deg) < 0.01, `Expected RYB round-trip ${deg}, got ${back}`);
  }

  // Complementary of Blue (240°) in RYB Painter mode must be Artist Orange (HSV 30°)!
  const rybNodes = computeWheelHarmonyNodes(240, 90, 90, 'complementary', 'ryb-painter');
  assert.equal(rybNodes.length, 2);
  assert.equal(rybNodes[1].hsvHue, 30);
});

test('Equilateral S/V triangle barycentric projection round-trips interior colors and clamps outside drags', () => {
  const verts = getTriangleVertices(100, 100, 70, 45);
  const pt = svToTrianglePoint(72, 84, verts);
  const recovered = pointToTriangleSV(pt.x, pt.y, verts);
  assert.ok(Math.abs(recovered.s - 72) <= 1 && Math.abs(recovered.v - 84) <= 1);

  // Dragging far outside triangle must clamp cleanly to [0..100]
  const clamped = pointToTriangleSV(500, -300, verts);
  assert.ok(clamped.s >= 0 && clamped.s <= 100 && clamped.v >= 0 && clamped.v <= 100);
});

test('Rotating outer Hue Ring keeps selected hue pinned at 12 o’clock above stationary S/V triangle', () => {
  // Active hue always sits at 12 o'clock (screen angle 0°)
  assert.equal(wheelAngleToRotatingRingScreenAngle(120, 120), 0);
  assert.equal(wheelAngleToRotatingRingScreenAngle(180, 120), 60);
  assert.equal(wheelAngleToRotatingRingScreenAngle(60, 120), 300);

  // Tapping 3 o'clock (90° CW from 12 o'clock) selects hue +90°
  assert.equal(rotatingRingTapToWheelAngle(90, 120), 210);
  // Tapping 12 o'clock keeps active hue unchanged
  assert.equal(rotatingRingTapToWheelAngle(0, 210), 210);

  // Dragging ring clockwise by +30° brings the hue that was 30° counter-clockwise up to 12 o'clock
  assert.equal(rotatingRingDragToWheelAngle(120, 10, 40), 90);
  // Wrap-around across 350° -> 10° (+20° CW) reduces active hue by 20°
  assert.equal(rotatingRingDragToWheelAngle(120, 350, 10), 100);
});

// ============================================================================
// 5. Mobile & Touch Browser Auto-Detection
// ============================================================================

test('detectMobileBrowser accurately distinguishes phones (portrait & landscape), tablets, and desktop', () => {
  // Narrow mobile viewport
  assert.equal(
    detectMobileBrowser({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
      width: 390,
      height: 844,
      coarsePointer: true,
      maxTouchPoints: 5,
    }),
    true,
  );
  // iPhone rotated to landscape (width 844 > 768, still detected via Mobile UA!)
  assert.equal(
    detectMobileBrowser({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      width: 844,
      height: 390,
      coarsePointer: true,
      maxTouchPoints: 5,
    }),
    true,
  );
  // Standard desktop Chrome
  assert.equal(
    detectMobileBrowser({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
      width: 1440,
      height: 900,
      coarsePointer: false,
      maxTouchPoints: 0,
    }),
    false,
  );
});

test('detectTouchDeviceMode distinguishes phone, tablet (iPad / touch), and desktop accurately', () => {
  assert.equal(
    detectTouchDeviceMode({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      width: 390,
      height: 844,
      coarsePointer: true,
      maxTouchPoints: 5,
    }),
    'phone',
  );
  // Modern iPadOS reports Macintosh UA with maxTouchPoints > 1 and coarse pointer
  assert.equal(
    detectTouchDeviceMode({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      width: 1180,
      height: 820,
      coarsePointer: true,
      maxTouchPoints: 5,
    }),
    'tablet',
  );
  assert.equal(
    detectTouchDeviceMode({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
      width: 1440,
      height: 900,
      coarsePointer: false,
      maxTouchPoints: 0,
    }),
    'desktop',
  );
});

