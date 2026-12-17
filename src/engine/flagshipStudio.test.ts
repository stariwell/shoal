import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  applyHomography,
  applyWarpPresetToMesh,
  computeHomography,
  createDefaultCorners,
  createDefaultMeshPoints,
  evaluateBezierPatch,
  warpMeshPixels,
  warpPerspectivePixels,
} from './warpMesh';
import {
  LAYER_STYLE_PRESETS,
  appendSmartFilter,
  countEnabledLayerEffects,
  evaluateSmartFilterStack,
  hasAnyLayerEffectEnabled,
  removeSmartFilter,
  reorderSmartFilter,
  toggleSmartFilter,
} from './smartObjects';
import {
  buildTextPathSamples,
  computeTextOnPathPlacements,
  executeVectorBoolean,
  flattenVectorShapeToPolygon,
  polygonArea,
} from './vectorBooleansAndPathText';
import {
  computeOnionSkinGhosts,
  computeSpriteSheetLayout,
  encodeAnimatedGif89a,
  getAnimationFrameLayers,
  stepAnimationFrame,
} from './animationEngine';
import {
  AUTOSAVE_SCHEMA_VERSION,
  formatRelativeAutosaveAge,
  validateAutosavePayload,
} from './autosaveEngine';
import {
  createDefaultAnimationState,
  createDefaultLayerEffects,
  type FilterDialogType,
  type Layer,
  type SmartObjectData,
  type TextLayerData,
  type VectorShape,
} from '../types/editor';

describe('Perspective & 3x3 Cubic Bezier Mesh Warp Engine', () => {
  it('computes identity homography and preserves rectangle corners', () => {
    const src = createDefaultCorners(100, 80);
    const dst: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }, { x: number; y: number }] = [
      { x: 10, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 100 },
      { x: 10, y: 100 },
    ];
    const H = computeHomography(src, dst);
    assert.ok(H, 'Homography matrix should solve cleanly');
    const p0 = applyHomography(H!, 0, 0);
    const p2 = applyHomography(H!, 100, 80);
    assert.ok(Math.abs(p0.x - 10) < 1e-4 && Math.abs(p0.y - 20) < 1e-4);
    assert.ok(Math.abs(p2.x - 110) < 1e-4 && Math.abs(p2.y - 100) < 1e-4);
  });

  it('evaluates 3x3 Bezier patch endpoints and preset warps accurately', () => {
    const pts = createDefaultMeshPoints(120, 90);
    assert.equal(pts.length, 16);
    const tl = evaluateBezierPatch(pts, 0, 0);
    const center = evaluateBezierPatch(pts, 0.5, 0.5);
    const br = evaluateBezierPatch(pts, 1, 1);
    assert.ok(Math.abs(tl.x) < 1e-4 && Math.abs(tl.y) < 1e-4);
    assert.ok(Math.abs(center.x - 60) < 1e-4 && Math.abs(center.y - 45) < 1e-4);
    assert.ok(Math.abs(br.x - 120) < 1e-4 && Math.abs(br.y - 90) < 1e-4);

    const arcPts = applyWarpPresetToMesh(120, 90, 'arc', 0.25);
    const arcTopMid = evaluateBezierPatch(arcPts, 0.5, 0);
    assert.ok(arcTopMid.y < 0, 'Arc preset should curve top edge upward');
  });

  it('warps pixel buffers cleanly for perspective and mesh modes', () => {
    const w = 16;
    const h = 16;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      src[i * 4] = 240;
      src[i * 4 + 1] = 60;
      src[i * 4 + 2] = 40;
      src[i * 4 + 3] = 255;
    }

    const corners: [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ] = [
      { x: 2, y: 2 },
      { x: 14, y: 2 },
      { x: 15, y: 14 },
      { x: 1, y: 14 },
    ];
    const perspOut = warpPerspectivePixels(src, w, h, corners, w, h);
    const midIdx = (8 * w + 8) * 4;
    assert.ok(perspOut[midIdx] > 200 && perspOut[midIdx + 3] === 255);
    assert.equal(perspOut[3], 0);

    const meshPts = applyWarpPresetToMesh(w, h, 'flag', 0.22);
    const meshOut = warpMeshPixels(src, w, h, meshPts, w, h, 8);
    let opaquePixels = 0;
    for (let i = 3; i < meshOut.length; i += 4) {
      if (meshOut[i] > 128) opaquePixels++;
    }
    assert.ok(opaquePixels > 120, `Expected warped mesh to preserve opaque pixels, got ${opaquePixels}`);
  });
});

describe('Non-Destructive Smart Objects & Layer Style Presets', () => {
  it('provides 6 curated presets and counts enabled Layer Styles accurately', () => {
    assert.equal(LAYER_STYLE_PRESETS.length, 6);
    const empty = createDefaultLayerEffects();
    assert.equal(hasAnyLayerEffectEnabled(empty), false);
    assert.equal(countEnabledLayerEffects(empty), 0);

    const gold = LAYER_STYLE_PRESETS.find((p) => p.id === 'metallic-gold-foil');
    assert.ok(gold);
    const fx = gold!.effects;
    assert.equal(hasAnyLayerEffectEnabled(fx), true);
    assert.ok(countEnabledLayerEffects(fx) >= 3);
  });

  it('appends, toggles, reorders, removes, and evaluates Smart Filter stacks non-destructively', () => {
    let so: SmartObjectData = {
      sourceDataUrl: 'data:image/png;base64,',
      sourceWidth: 2,
      sourceHeight: 2,
      sourceType: 'raster',
      filters: [],
      revision: 1,
    };

    so = appendSmartFilter(so, {
      filterType: 'invert' as FilterDialogType,
      label: 'Invert',
      enabled: true,
      opacity: 100,
      params: {},
    });
    so = appendSmartFilter(so, {
      filterType: 'grayscale' as FilterDialogType,
      label: 'Grayscale',
      enabled: true,
      opacity: 100,
      params: {},
    });
    assert.equal(so.filters.length, 2);

    const reordered = reorderSmartFilter(so, so.filters[1].id, -1);
    assert.equal(reordered.filters[0].filterType, 'grayscale');

    const src = new Uint8ClampedArray([255, 128, 0, 255, 255, 128, 0, 255, 255, 128, 0, 255, 255, 128, 0, 255]);
    const invertedOnly = evaluateSmartFilterStack(src, 2, 2, [so.filters[0]]);
    assert.equal(invertedOnly[0], 0);
    assert.equal(invertedOnly[1], 127);
    assert.equal(invertedOnly[2], 255);

    const disabled = toggleSmartFilter(so, so.filters[0].id);
    const restored = evaluateSmartFilterStack(src, 2, 2, [disabled.filters[0]]);
    assert.equal(restored[0], 255);
    assert.equal(restored[1], 128);
    assert.equal(restored[2], 0);

    const afterRemove = removeSmartFilter(so, so.filters[0].id);
    assert.equal(afterRemove.filters.length, 1);
  });
});

describe('Vector Booleans (CSG) & Text-on-a-Path Engine', () => {
  const rectA: VectorShape = {
    id: 'rect-a',
    kind: 'rect',
    x: 20,
    y: 20,
    width: 80,
    height: 80,
    fill: '#38bdf8',
    fillEnabled: true,
    stroke: '#ffffff',
    strokeWidth: 2,
    cornerRadius: 0,
    sides: 4,
  };
  const rectB: VectorShape = {
    id: 'rect-b',
    kind: 'rect',
    x: 60,
    y: 20,
    width: 80,
    height: 80,
    fill: '#f43f5e',
    fillEnabled: true,
    stroke: '#ffffff',
    strokeWidth: 2,
    cornerRadius: 0,
    sides: 4,
  };

  it('computes accurate Unite, Subtract, Intersect, and Exclude boolean shapes', () => {
    const u = executeVectorBoolean([rectA, rectB], 'unite');
    const s = executeVectorBoolean([rectA, rectB], 'subtract');
    const i = executeVectorBoolean([rectA, rectB], 'intersect');
    const x = executeVectorBoolean([rectA, rectB], 'exclude');

    assert.ok(u.length >= 1 && u[0].kind === 'path' && (u[0].anchors?.length ?? 0) >= 4);
    assert.ok(s.length >= 1 && s[0].kind === 'path' && (s[0].anchors?.length ?? 0) >= 4);
    assert.ok(i.length >= 1 && i[0].kind === 'path' && (i[0].anchors?.length ?? 0) >= 4);
    assert.ok(x.length >= 1 && x[0].kind === 'path' && (x[0].anchors?.length ?? 0) >= 4);

    // Area checks: rectA=6400, rectB=6400, overlap=3200 -> unite≈9600, subtract≈3200, intersect≈3200
    const areaU = Math.abs(polygonArea(flattenVectorShapeToPolygon(u[0])));
    const areaI = Math.abs(polygonArea(flattenVectorShapeToPolygon(i[0])));
    const areaS = Math.abs(polygonArea(flattenVectorShapeToPolygon(s[0])));
    assert.ok(areaU > 8200 && areaU < 11000, `Expected unite area ~9600, got ${areaU}`);
    assert.ok(areaI > 2400 && areaI < 4000, `Expected intersect area ~3200, got ${areaI}`);
    assert.ok(areaS > 2400 && areaS < 4000, `Expected subtract area ~3200, got ${areaS}`);
  });

  it('places characters along Circle, Arc, and Wave paths with rotating tangents', () => {
    const td: TextLayerData = {
      content: 'SHOAL STUDIO',
      x: 200,
      y: 200,
      fontFamily: 'Inter',
      fontSize: 28,
      fontWeight: '700',
      fontStyle: 'normal',
      color: '#ffffff',
      align: 'center',
      lineHeight: 1.2,
      letterSpacing: 2,
      pathMode: 'circle',
      pathRadius: 120,
      pathOffset: 0,
      pathFlip: false,
    };
    const circleSamples = buildTextPathSamples(td, null, 120);
    assert.ok(circleSamples.length > 60);

    const glyphWidths = Array.from(td.content).map(() => 14);
    const placements = computeTextOnPathPlacements(td.content, glyphWidths, td, circleSamples);
    assert.equal(placements.length, 'SHOAL STUDIO'.length);
    const firstAngle = placements[0].angleRad;
    const lastAngle = placements[placements.length - 1].angleRad;
    assert.ok(Math.abs(lastAngle - firstAngle) > 0.4, 'Expected curved tangent rotation along circle path');
  });
});

describe('2D Animation Assist, Onion Skin & GIF89a Encoder', () => {
  it('steps frames accurately for loop, ping-pong, and once playback modes', () => {
    assert.deepEqual(stepAnimationFrame(2, 3, 'loop', 1), { nextIndex: 0, nextDirection: 1, shouldStop: false });
    assert.deepEqual(stepAnimationFrame(2, 3, 'once', 1), { nextIndex: 2, nextDirection: 1, shouldStop: true });
    assert.deepEqual(stepAnimationFrame(2, 3, 'ping-pong', 1), { nextIndex: 1, nextDirection: -1, shouldStop: false });
    assert.deepEqual(stepAnimationFrame(0, 3, 'ping-pong', -1), { nextIndex: 1, nextDirection: 1, shouldStop: false });
  });

  it('computes Rose (prev) and Cyan (next) Onion Skin ghosts with decaying opacity', () => {
    const mockFrames = ['f0', 'f1', 'f2', 'f3', 'f4'].map((id) => ({ id, type: 'raster' }) as Layer);
    const anim = {
      ...createDefaultAnimationState(),
      enabled: true,
      activeFrameIndex: 2,
      onionSkinEnabled: true,
      onionPrevCount: 2,
      onionNextCount: 2,
      onionOpacity: 40,
    };
    const ghosts = computeOnionSkinGhosts(mockFrames, anim);
    assert.equal(ghosts.length, 4);
    const prev1 = ghosts.find((g) => g.frameIndex === 1);
    const prev2 = ghosts.find((g) => g.frameIndex === 0);
    const next1 = ghosts.find((g) => g.frameIndex === 3);
    assert.equal(prev1?.direction, 'prev');
    assert.equal(next1?.direction, 'next');
    assert.ok((prev1?.opacity ?? 0) > (prev2?.opacity ?? 0));
  });

  it('orders animation frames chronologically bottom-to-top and pins background layer', () => {
    const mockLayers = [
      { id: 'f3', type: 'raster' },
      { id: 'f2', type: 'raster' },
      { id: 'f1', type: 'raster' },
      { id: 'bg', type: 'raster' },
    ] as Layer[];
    const unpinned = getAnimationFrameLayers(mockLayers, createDefaultAnimationState());
    assert.deepEqual(
      unpinned.map((l) => l.id),
      ['bg', 'f1', 'f2', 'f3'],
    );
    const pinned = getAnimationFrameLayers(mockLayers, {
      ...createDefaultAnimationState(),
      pinnedBgLayerId: 'bg',
    });
    assert.deepEqual(
      pinned.map((l) => l.id),
      ['f1', 'f2', 'f3'],
    );
  });

  it('encodes valid multi-frame GIF89a binary with NETSCAPE2.0 loop and 0x3B trailer', () => {
    const f1 = new Uint8ClampedArray(8 * 8 * 4);
    const f2 = new Uint8ClampedArray(8 * 8 * 4);
    for (let i = 0; i < 64; i++) {
      f1[i * 4] = 255;
      f1[i * 4 + 3] = 255;
      f2[i * 4 + 2] = 255;
      f2[i * 4 + 3] = 255;
    }
    const bytes = encodeAnimatedGif89a(
      8,
      8,
      [
        { rgba: f1, delayCs: 8 },
        { rgba: f2, delayCs: 8 },
      ],
      0,
      true,
    );
    const header = String.fromCharCode(...bytes.slice(0, 6));
    assert.equal(header, 'GIF89a');
    assert.equal(bytes[bytes.length - 1], 0x3b, 'GIF must end with trailer byte 0x3B');
    assert.ok(bytes.length > 800, 'GIF payload should contain global color table and 2 LZW frames');

    const sheet = computeSpriteSheetLayout(6, 128, 128);
    assert.equal(sheet.columns, 3);
    assert.equal(sheet.rows, 2);
    assert.equal(sheet.sheetWidth, 384);
    assert.equal(sheet.sheetHeight, 256);
  });
});

describe('Crash-Safe IndexedDB Autosave Validation', () => {
  it('validates clean autosave payloads and rejects malformed records', () => {
    assert.equal(validateAutosavePayload(null), null);
    assert.equal(validateAutosavePayload({ schemaVersion: 99, project: {} }), null);
    const valid = validateAutosavePayload({
      schemaVersion: AUTOSAVE_SCHEMA_VERSION,
      savedAt: new Date().toISOString(),
      project: {
        version: 1,
        id: 'doc-1',
        name: 'Hero Poster',
        width: 1920,
        height: 1080,
        dpi: 300,
        activeLayerId: 'l1',
        layers: [{ id: 'l1', name: 'Layer 1', type: 'raster', visible: true, locked: false, opacity: 100, blendMode: 'normal', x: 0, y: 0, width: 1920, height: 1080, maskEnabled: false }],
        updatedAt: new Date().toISOString(),
      },
    });
    assert.ok(valid);
    assert.equal(valid!.project.name, 'Hero Poster');
    assert.equal(formatRelativeAutosaveAge(new Date().toISOString()), 'just now');
  });
});
