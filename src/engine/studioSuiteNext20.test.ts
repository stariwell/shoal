import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANVAS_PAPER_PRESETS,
  createDefaultCanvasPaperSettings,
  getCanvasPaperPreset,
  generatePaperHeightmap,
  samplePaperHeightAt,
  brushTextureToPaperPreset,
} from './paperTextures';
import {
  snapPointToStrongestEdge,
  applyBackgroundEraserDab,
  GRADIENT_MAP_PRESETS,
  applyGradientMap,
  applyColorGrading3Way,
  PHOTO_FILTER_PRESETS,
  applyPhotoFilter,
  applyComicScreentone,
  applyKuwaharaWatercolor,
  computeColorHarmonies,
  extractCanvasPalette,
  TEXT_WARP_LABELS,
  combineVectorShapesBoolean,
  computeHorizonStraightenDeg,
  captureLayerComp,
  applyLayerCompToLayers,
} from './studioSuiteNext20';
import {
  recognizeQuickShape,
  classifyProcreateMultiTouchTap,
} from './procreateFeatures';
import {
  BRUSH_PRESETS,
  subscribeCustomTipLoad,
} from './brush';
import { createDefaultLayerEffects, type Layer, type VectorShape } from '../types/editor';

function makeSolidBuffer(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    buf[i * 4] = r;
    buf[i * 4 + 1] = g;
    buf[i * 4 + 2] = b;
    buf[i * 4 + 3] = a;
  }
  return buf;
}

test('Paper textures include all 10 artist substrates with deterministic heightmaps', () => {
  assert.equal(CANVAS_PAPER_PRESETS.length, 10);
  const ids = new Set(CANVAS_PAPER_PRESETS.map((p) => p.id));
  for (const id of [
    'smooth-studio',
    'cold-press-300',
    'rough-watercolor-640',
    'fabriano-artistico',
    'arches-cotton',
    'hot-press-satin',
    'oil-canvas',
    'belgian-linen',
    'laid-pastel',
    'japanese-washi',
  ] as const) {
    assert.ok(ids.has(id), `missing preset ${id}`);
    const preset = getCanvasPaperPreset(id);
    assert.equal(preset.id, id);
  }

  const smoothDefaults = createDefaultCanvasPaperSettings('smooth-studio');
  assert.equal(smoothDefaults.coupleWithBrushes, false);
  const coldDefaults = createDefaultCanvasPaperSettings('cold-press-300');
  assert.equal(coldDefaults.coupleWithBrushes, true);

  const map = generatePaperHeightmap('fabriano-artistico', 64);
  assert.equal(map.length, 64 * 64);
  const samples = new Set<number>();
  for (let i = 0; i < 16; i++) {
    samples.add(Math.round(samplePaperHeightAt('fabriano-artistico', i * 7, i * 11, 100) * 100));
  }
  assert.ok(samples.size > 3, 'expected non-uniform tooth variation on fabriano-artistico');
  assert.equal(brushTextureToPaperPreset('washi'), 'japanese-washi');
  assert.equal(brushTextureToPaperPreset('fabriano'), 'fabriano-artistico');
});

test('Magnetic Lasso snaps toward high-contrast edges and holds cursor on flat fills', () => {
  const w = 24;
  const h = 24;
  const flat = makeSolidBuffer(w, h, 140, 140, 140);
  const noEdge = snapPointToStrongestEdge(flat, w, h, 12, 12, 6);
  assert.equal(noEdge.x, 12);
  assert.equal(noEdge.y, 12);

  // Create sharp vertical step edge at x = 15
  const stepped = makeSolidBuffer(w, h, 20, 20, 20);
  for (let y = 0; y < h; y++) {
    for (let x = 15; x < w; x++) {
      const i = (y * w + x) * 4;
      stepped[i] = 240;
      stepped[i + 1] = 240;
      stepped[i + 2] = 240;
    }
  }
  const snapped = snapPointToStrongestEdge(stepped, w, h, 12, 12, 6);
  assert.ok(snapped.x >= 14 && snapped.x <= 15, `expected snap onto step edge x=14..15, got ${snapped.x}`);
  assert.ok(snapped.edgeStrength > 100);
});

test('Background Eraser removes matching background while shielding protected foreground color', () => {
  const w = 16;
  const h = 16;
  const buf = makeSolidBuffer(w, h, 220, 225, 230); // light sky background
  // Paint protected warm crimson hair pixels at (8,8) and (9,8)
  for (const px of [8, 9]) {
    const i = (8 * w + px) * 4;
    buf[i] = 200;
    buf[i + 1] = 35;
    buf[i + 2] = 45;
  }

  const erased = applyBackgroundEraserDab(
    buf,
    w,
    h,
    8,
    8,
    5,
    { r: 220, g: 225, b: 230 },
    40,
    100,
    '#c8232d',
  );
  assert.ok(erased > 10);
  // Sky pixel at (6, 8) should be erased
  assert.equal(buf[(8 * w + 6) * 4 + 3], 0);
  // Protected foreground pixel at (8, 8) stays fully opaque
  assert.equal(buf[(8 * w + 8) * 4 + 3], 255);
});

test('Gradient Map, 3-Way Color Grading, Photo Filter, Screentone, and Kuwahara filters execute cleanly', () => {
  assert.equal(GRADIENT_MAP_PRESETS.length, 6);
  assert.equal(PHOTO_FILTER_PRESETS.length, 8);

  const gradBuf = makeSolidBuffer(8, 8, 250, 250, 250);
  applyGradientMap(gradBuf, '#101030', '#904080', '#fcd34d', false, 100);
  assert.ok(gradBuf[0] > 230 && gradBuf[2] < 110, 'highlight mapped toward warm gold');

  const gradeBuf = makeSolidBuffer(8, 8, 30, 30, 30);
  applyColorGrading3Way(gradeBuf, {
    shadowsHex: '#00aaff',
    midtonesHex: '#808080',
    highlightsHex: '#ffaa00',
    shadowsAmount: 90,
    midtonesAmount: 0,
    highlightsAmount: 0,
    balance: 0,
  });
  assert.ok(gradeBuf[2] > gradeBuf[0], 'shadow grading pushed dark tones toward cyan/blue');

  const photoBuf = makeSolidBuffer(8, 8, 180, 180, 180);
  applyPhotoFilter(photoBuf, '#ec8a00', 60, true);
  assert.ok(photoBuf[0] > photoBuf[2], 'warming filter increased red over blue');

  const toneBuf = makeSolidBuffer(16, 16, 60, 60, 60);
  applyComicScreentone(toneBuf, 16, 16, {
    pattern: 'dots',
    frequency: 6,
    angleDeg: 30,
    contrast: 20,
    mono: true,
  });
  assert.ok(toneBuf[0] === 18 || toneBuf[0] === 248);

  const kuwaBuf = makeSolidBuffer(12, 12, 120, 160, 200);
  applyKuwaharaWatercolor(kuwaBuf, 12, 12, 2, 25);
  assert.equal(kuwaBuf[0], 120);
  assert.equal(kuwaBuf[3], 255);
});

test('Color Harmonies, Canvas Palette Extraction, Text Warp Labels, and Vector Booleans work', () => {
  const comp = computeColorHarmonies('#ff0000', 'complementary');
  assert.equal(comp.length, 4);
  assert.equal(computeColorHarmonies('#3b82f6', 'analogous').length, 5);
  assert.equal(computeColorHarmonies('#3b82f6', 'triadic').length, 4);
  assert.equal(computeColorHarmonies('#3b82f6', 'split-comp').length, 4);
  assert.equal(computeColorHarmonies('#3b82f6', 'tetradic').length, 4);
  assert.equal(computeColorHarmonies('#3b82f6', 'monochromatic').length, 5);

  // Build 2-color image buffer
  const img = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < 16 * 16; i++) {
    const firstHalf = i < 128;
    img[i * 4] = firstHalf ? 230 : 20;
    img[i * 4 + 1] = firstHalf ? 40 : 190;
    img[i * 4 + 2] = firstHalf ? 40 : 220;
    img[i * 4 + 3] = 255;
  }
  const palette = extractCanvasPalette(img, 16, 16, 4);
  assert.equal(palette.length, 2);

  assert.equal(Object.keys(TEXT_WARP_LABELS).length, 7);

  const rectA: VectorShape = {
    id: 'a',
    kind: 'rect',
    x: 0,
    y: 0,
    width: 60,
    height: 60,
    fill: '#ff0000',
    stroke: '#000000',
    strokeWidth: 2,
    fillEnabled: true,
    cornerRadius: 0,
    sides: 4,
  };
  const rectB: VectorShape = {
    ...rectA,
    id: 'b',
    x: 30,
    y: 0,
  };
  const united = combineVectorShapesBoolean(rectA, rectB, 'unite');
  assert.ok(united !== null && united.width > 75);
  const subtracted = combineVectorShapesBoolean(rectA, rectB, 'subtract');
  assert.ok(subtracted !== null && subtracted.width < 45);
  const intersected = combineVectorShapesBoolean(rectA, rectB, 'intersect');
  assert.ok(intersected !== null && intersected.x >= 25 && intersected.width < 40);
});

test('Horizon Straighten solver and Layer Comps capture/apply state accurately', () => {
  const deg = computeHorizonStraightenDeg({ x: 0, y: 0 }, { x: 100, y: 100 });
  assert.equal(deg, -45);
  const flatDeg = computeHorizonStraightenDeg({ x: 10, y: 50 }, { x: 110, y: 50 });
  assert.equal(flatDeg, 0);

  const layers: Layer[] = [
    {
      id: 'l1',
      name: 'Sky',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      canvas: null as unknown as HTMLCanvasElement,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    },
  ];
  const comp = captureLayerComp('Daylight', layers);
  const mutated: Layer[] = [{ ...layers[0], visible: false, opacity: 35, x: 42 }];
  const restored = applyLayerCompToLayers(mutated, comp);
  assert.equal(restored[0].visible, true);
  assert.equal(restored[0].opacity, 100);
  assert.equal(restored[0].x, 0);
});

test('Procreate QuickShape recognition, multi-touch tap classifier, and brush preset library', () => {
  // Straight line
  const linePts = Array.from({ length: 12 }, (_, i) => ({ x: 10 + i * 12, y: 20 + i * 0.2 }));
  const line = recognizeQuickShape(linePts);
  assert.equal(line?.kind, 'line');

  // Circle
  const circlePts = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 35) * Math.PI * 2;
    return { x: 100 + Math.cos(a) * 50, y: 100 + Math.sin(a) * 50 };
  });
  const circle = recognizeQuickShape(circlePts);
  assert.equal(circle?.kind, 'circle');

  // Rectangle
  const rectPts = [
    ...Array.from({ length: 8 }, (_, i) => ({ x: i * 10, y: 0 })),
    ...Array.from({ length: 8 }, (_, i) => ({ x: 70, y: i * 10 })),
    ...Array.from({ length: 8 }, (_, i) => ({ x: 70 - i * 10, y: 70 })),
    ...Array.from({ length: 8 }, (_, i) => ({ x: 0, y: 70 - i * 10 })),
  ];
  const rect = recognizeQuickShape(rectPts);
  assert.equal(rect?.kind, 'rectangle');

  assert.equal(classifyProcreateMultiTouchTap(2, 120, 6), 'undo');
  assert.equal(classifyProcreateMultiTouchTap(3, 140, 8), 'redo');
  assert.equal(classifyProcreateMultiTouchTap(2, 500, 5), null);
  assert.equal(classifyProcreateMultiTouchTap(2, 100, 40), null);

  assert.ok(BRUSH_PRESETS.length >= 20);
  const categories = new Set(BRUSH_PRESETS.map((b) => b.category));
  assert.ok(categories.has('Watercolor'));
  assert.ok(categories.has('Inking'));
  assert.equal(typeof subscribeCustomTipLoad, 'function');
});
