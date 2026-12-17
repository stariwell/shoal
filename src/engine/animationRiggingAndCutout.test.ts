import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSubjectSelectionFromBorders,
  decontaminateCutoutRgba,
} from './selectionMask.ts';
import {
  analyzeAlphaSilhouette,
  applyTwoBoneIKToBones,
  autoRigFromAlphaSilhouette,
  computeDefaultBoneWeights,
  computeWorldBoneTransforms,
  deformImageWithSkeletonLBS,
  interpolateRigPoses,
  paintBoneWeight,
  parseRigFromJson,
  resetRigPose,
  serializeRigToJson,
  solveTwoBoneIK,
  weightToHeatmapRgb,
} from './riggingEngine.ts';
import {
  buildSpriteSheetAtlasJson,
  buildZipArchive,
  decodeAnimatedGif89a,
  encodeAnimatedPng,
  sliceSpriteSheetRgba,
} from './animationFormats.ts';
import { encodeAnimatedGif89a } from './animationEngine.ts';
import {
  parseSavedSharedWorkspaces,
  removeSavedSharedWorkspace,
  togglePinSavedSharedWorkspace,
  upsertSavedSharedWorkspace,
} from './sharedWorkspaces.ts';

function fillRectRgba(
  buf: Uint8ClampedArray,
  w: number,
  x0: number,
  y0: number,
  rw: number,
  rh: number,
  rgba: [number, number, number, number],
) {
  for (let y = y0; y < y0 + rh; y++) {
    for (let x = x0; x < x0 + rw; x++) {
      const o = (y * w + x) * 4;
      buf[o] = rgba[0];
      buf[o + 1] = rgba[1];
      buf[o + 2] = rgba[2];
      buf[o + 3] = rgba[3];
    }
  }
}

// ---------------------------------------------------------------------------
// 1. Upgraded Multi-Cluster CIE Lab Subject Isolator & Decontamination
// ---------------------------------------------------------------------------

test('computeSubjectSelectionFromBorders isolates subject against split two-tone backdrop (sky + grass)', () => {
  const w = 64;
  const h = 64;
  const data = new Uint8ClampedArray(w * h * 4);
  // Top half sky blue, bottom half forest green (the old single-average algorithm completely failed here!)
  fillRectRgba(data, w, 0, 0, w, 32, [135, 195, 245, 255]);
  fillRectRgba(data, w, 0, 32, w, 32, [58, 140, 62, 255]);
  // Warm terracotta subject spanning across the horizon line
  fillRectRgba(data, w, 20, 14, 24, 36, [220, 72, 48, 255]);

  const sel = computeSubjectSelectionFromBorders(data, w, h, 38);
  assert.ok(sel && sel.mask);
  // Center of subject strongly selected
  assert.ok(sel.mask[32 * w + 32] >= 240);
  // Sky & grass corners excluded cleanly
  assert.equal(sel.mask[2 * w + 2], 0);
  assert.equal(sel.mask[(h - 3) * w + (w - 3)], 0);
  assert.ok(sel.width >= 20 && sel.width <= 28);
  assert.ok(sel.height >= 32 && sel.height <= 40);
});

test('computeSubjectSelectionFromBorders preserves subject touching bottom border (portrait crop)', () => {
  const w = 64;
  const h = 64;
  const data = new Uint8ClampedArray(w * h * 4);
  fillRectRgba(data, w, 0, 0, w, h, [240, 242, 246, 255]); // studio white backdrop
  // Portrait torso touching bottom edge (y = 20..63)
  fillRectRgba(data, w, 22, 20, 20, 44, [42, 58, 128, 255]);

  const sel = computeSubjectSelectionFromBorders(data, w, h, 38);
  assert.ok(sel && sel.mask);
  // Top corners excluded
  assert.equal(sel.mask[2 * w + 2], 0);
  assert.equal(sel.mask[2 * w + (w - 3)], 0);
  // Subject preserved all the way to bottom
  assert.ok(sel.mask[40 * w + 32] >= 240);
  assert.ok(sel.mask[60 * w + 32] >= 200);
});

test('decontaminateCutoutRgba removes white halo spill on semi-transparent fringe pixels', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const mask = new Uint8Array(w * h);

  // Solid red interior (4..11, 4..11)
  fillRectRgba(rgba, w, 4, 4, 8, 8, [220, 20, 20, 255]);
  for (let y = 4; y < 12; y++) {
    for (let x = 4; x < 12; x++) mask[y * w + x] = 255;
  }
  // White-contaminated fringe pixel at (3, 7) with alpha 120
  const fringeIdx = 7 * w + 3;
  rgba[fringeIdx * 4] = 240;
  rgba[fringeIdx * 4 + 1] = 240;
  rgba[fringeIdx * 4 + 2] = 240;
  rgba[fringeIdx * 4 + 3] = 255;
  mask[fringeIdx] = 120;

  const cleaned = decontaminateCutoutRgba(rgba, mask, w, h, 0.9);
  // Green & blue spill channels should drop dramatically toward red interior
  assert.ok(cleaned[fringeIdx * 4 + 1] < 170);
  assert.ok(cleaned[fringeIdx * 4 + 2] < 170);
  // Solid interior pixel stays untouched
  assert.equal(cleaned[(7 * w + 7) * 4], 220);
});

// ---------------------------------------------------------------------------
// 2. 2D Skeletal Auto-Rigger, FK/2-Bone IK, Weight Painter & LBS Deformation
// ---------------------------------------------------------------------------

test('autoRigFromAlphaSilhouette fits biped, quadruped, and chain skeletons inside character bounds', () => {
  const w = 120;
  const h = 160;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Draw rough humanoid silhouette (head, torso, arms, legs)
  fillRectRgba(rgba, w, 48, 12, 24, 24, [255, 200, 180, 255]); // head
  fillRectRgba(rgba, w, 24, 38, 72, 18, [80, 120, 220, 255]); // shoulders & arms
  fillRectRgba(rgba, w, 44, 38, 32, 48, [80, 120, 220, 255]); // torso
  fillRectRgba(rgba, w, 40, 86, 14, 60, [40, 50, 80, 255]); // left leg
  fillRectRgba(rgba, w, 66, 86, 14, 60, [40, 50, 80, 255]); // right leg

  const metrics = analyzeAlphaSilhouette(rgba, w, h);
  assert.ok(metrics);
  assert.equal(metrics.minX, 24);
  assert.equal(metrics.minY, 12);

  const biped = autoRigFromAlphaSilhouette(rgba, w, h, 'lyr_char', 'biped', 10, 10);
  assert.equal(biped.bones.length, 11);
  assert.equal(biped.weights.cols, 10);
  assert.equal(biped.weights.values.length, 11 * 11 * 11);

  // Verify computeDefaultBoneWeights produces unit-normalized weights across all mesh vertices
  const recomputedWeights = computeDefaultBoneWeights(biped.bones, 0, 0, w, h, 10, 10);
  assert.equal(recomputedWeights.values.length, biped.weights.values.length);
  for (let v = 0; v < 11 * 11; v++) {
    let sum = 0;
    for (let b = 0; b < biped.bones.length; b++) {
      sum += recomputedWeights.values[v * biped.bones.length + b];
    }
    assert.ok(Math.abs(sum - 1) < 1e-4, `Vertex ${v} weight sum ${sum} != 1`);
  }

  const quad = autoRigFromAlphaSilhouette(rgba, w, h, 'lyr_char', 'quadruped', 8, 8);
  assert.equal(quad.bones.length, 9);

  const chain = autoRigFromAlphaSilhouette(rgba, w, h, 'lyr_char', 'chain', 8, 8);
  assert.equal(chain.bones.length, 6);
});

test('solveTwoBoneIK & applyTwoBoneIKToBones reach reachable target cleanly', () => {
  const solved = solveTwoBoneIK(0, 0, 50, 50, 70, 30, 1);
  const endX = solved.elbowX + Math.cos(solved.angle2) * 50;
  const endY = solved.elbowY + Math.sin(solved.angle2) * 50;
  assert.ok(Math.hypot(endX - 70, endY - 30) < 1.5);

  // Test full hierarchy update
  const rgba = new Uint8ClampedArray(120 * 160 * 4);
  fillRectRgba(rgba, 120, 30, 20, 60, 120, [200, 100, 80, 255]);
  const rig = autoRigFromAlphaSilhouette(rgba, 120, 160, 'lyr1', 'biped', 8, 8);
  const posedBones = applyTwoBoneIKToBones(rig.bones, 'l_forearm', 15, 35);
  const transforms = computeWorldBoneTransforms(posedBones);
  const forearmT = transforms.find((t) => t.id === 'l_forearm');
  assert.ok(forearmT);
  // Hand should have moved meaningfully toward target (15, 35)
  const origT = computeWorldBoneTransforms(rig.bones).find((t) => t.id === 'l_forearm')!;
  const origDist = Math.hypot(origT.worldEndX - 15, origT.worldEndY - 35);
  const newDist = Math.hypot(forearmT.worldEndX - 15, forearmT.worldEndY - 35);
  assert.ok(newDist < origDist);
});

test('paintBoneWeight updates target bone weights while preserving unit normalization', () => {
  const rgba = new Uint8ClampedArray(100 * 100 * 4);
  fillRectRgba(rgba, 100, 20, 20, 60, 60, [255, 0, 0, 255]);
  const rig = autoRigFromAlphaSilhouette(rgba, 100, 100, 'lyr1', 'chain', 8, 8);
  const boneCount = rig.bones.length;

  const beforeCenter = rig.weights.values[(4 * 9 + 4) * boneCount + 0];
  const painted = paintBoneWeight(rig.weights, boneCount, 0, 50, 50, 40, 0.8, 'add');
  const afterCenter = painted.values[(4 * 9 + 4) * boneCount + 0];
  assert.ok(afterCenter > beforeCenter);

  // Sum must still equal 1.0 at painted vertex
  let sum = 0;
  for (let b = 0; b < boneCount; b++) sum += painted.values[(4 * 9 + 4) * boneCount + b];
  assert.ok(Math.abs(sum - 1) < 1e-4);

  const [r, g, b] = weightToHeatmapRgb(1.0);
  assert.ok(r > 200 && g < 80 && b < 80);
});

test('deformImageWithSkeletonLBS, interpolateRigPoses, and .rig.json round-trip cleanly', () => {
  const w = 64;
  const h = 64;
  const rgba = new Uint8ClampedArray(w * h * 4);
  fillRectRgba(rgba, w, 24, 10, 16, 44, [40, 180, 255, 255]);

  const rig = autoRigFromAlphaSilhouette(rgba, w, h, 'lyr_char', 'chain', 8, 8);
  // Rotate top chain link 45 deg
  const posed = {
    ...rig,
    bones: rig.bones.map((b, i) => (i === 3 ? { ...b, poseRotation: Math.PI / 4 } : b)),
  };
  const deformed = deformImageWithSkeletonLBS(rgba, w, h, posed);
  let nonEmpty = 0;
  for (let i = 3; i < deformed.length; i += 4) if (deformed[i] > 20) nonEmpty++;
  assert.ok(nonEmpty > 300, 'Deformed character should retain opaque pixel mass');

  // Interpolate halfway between bind and posed
  const midBones = interpolateRigPoses(resetRigPose(rig.bones), posed.bones, 0.5);
  assert.ok(Math.abs(midBones[3].poseRotation - Math.PI / 8) < 1e-4);

  // JSON round-trip
  const json = serializeRigToJson(posed, 'Hero', w, h);
  const restored = parseRigFromJson(json, 'lyr_new');
  assert.ok(restored);
  assert.equal(restored.bones.length, posed.bones.length);
  assert.equal(restored.layerId, 'lyr_new');
  assert.ok(Math.abs(restored.bones[3].poseRotation - posed.bones[3].poseRotation) < 0.01);
});

// ---------------------------------------------------------------------------
// 3. Animation Formats: APNG Encoder, GIF89a Decoder, Sprite Sheet & ZIP
// ---------------------------------------------------------------------------

test('encodeAnimatedPng writes valid PNG signature and acTL/fcTL/IDAT/fdAT/IEND chunks', () => {
  const w = 16;
  const h = 16;
  const f1 = new Uint8ClampedArray(w * h * 4);
  const f2 = new Uint8ClampedArray(w * h * 4);
  fillRectRgba(f1, w, 2, 2, 8, 8, [255, 0, 0, 255]);
  fillRectRgba(f2, w, 6, 6, 8, 8, [0, 128, 255, 200]);

  const bytes = encodeAnimatedPng(
    w,
    h,
    [
      { rgba: f1, delayMs: 80 },
      { rgba: f2, delayMs: 80 },
    ],
    0,
  );
  // PNG signature check
  assert.deepEqual(Array.from(bytes.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  const ascii = new TextDecoder('latin1').decode(bytes);
  assert.ok(ascii.includes('IHDR'));
  assert.ok(ascii.includes('acTL'));
  assert.ok(ascii.includes('fcTL'));
  assert.ok(ascii.includes('IDAT'));
  assert.ok(ascii.includes('fdAT'));
  assert.ok(ascii.includes('IEND'));
});

test('decodeAnimatedGif89a round-trips multi-frame encodeAnimatedGif89a accurately', () => {
  const w = 16;
  const h = 16;
  const f1 = new Uint8ClampedArray(w * h * 4);
  const f2 = new Uint8ClampedArray(w * h * 4);
  fillRectRgba(f1, w, 0, 0, w, h, [255, 0, 0, 255]);
  fillRectRgba(f2, w, 0, 0, w, h, [0, 200, 60, 255]);

  const gifBytes = encodeAnimatedGif89a(w, h, [
    { rgba: f1, delayCs: 10 },
    { rgba: f2, delayCs: 12 },
  ]);
  const decoded = decodeAnimatedGif89a(gifBytes);
  assert.ok(decoded);
  assert.equal(decoded.width, w);
  assert.equal(decoded.height, h);
  assert.equal(decoded.frames.length, 2);
  assert.equal(decoded.frames[0].delayCs, 10);
  assert.equal(decoded.frames[1].delayCs, 12);
  // Frame 0 is red, Frame 1 is green
  assert.ok(decoded.frames[0].rgba[0] > 180 && decoded.frames[0].rgba[1] < 60);
  assert.ok(decoded.frames[1].rgba[1] > 140 && decoded.frames[1].rgba[0] < 60);
});

test('buildSpriteSheetAtlasJson, sliceSpriteSheetRgba, and buildZipArchive produce valid artifacts', () => {
  const atlasText = buildSpriteSheetAtlasJson('walk', 'walk_sheet.png', 32, 32, 4, 1, 4, 12);
  const atlas = JSON.parse(atlasText);
  assert.equal(Object.keys(atlas.frames).length, 4);
  assert.equal(atlas.meta.fps, 12);

  // Slice 64x32 sheet into 2x1 frames
  const sheet = new Uint8ClampedArray(64 * 32 * 4);
  fillRectRgba(sheet, 64, 0, 0, 32, 32, [255, 40, 40, 255]);
  fillRectRgba(sheet, 64, 32, 0, 32, 32, [40, 40, 255, 255]);
  const sliced = sliceSpriteSheetRgba(sheet, 64, 32, 2, 1);
  assert.equal(sliced.frameWidth, 32);
  assert.equal(sliced.frameHeight, 32);
  assert.equal(sliced.frames.length, 2);
  assert.equal(sliced.frames[0][0], 255);
  assert.equal(sliced.frames[1][2], 255);

  // ZIP archive header + EOCD validation
  const zip = buildZipArchive([
    { name: 'atlas.json', data: new TextEncoder().encode(atlasText) },
    { name: 'frame_001.bin', data: new Uint8Array([1, 2, 3, 4]) },
  ]);
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  assert.equal(dv.getUint32(0, true), 0x04034b50); // Local File Header
  assert.equal(dv.getUint32(zip.length - 22, true), 0x06054b50); // EOCD
  assert.equal(dv.getUint16(zip.length - 12, true), 2); // 2 entries
});

// ---------------------------------------------------------------------------
// 4. Saved Shared Workspaces Registry
// ---------------------------------------------------------------------------

test('saved shared workspaces upsert, pin sorting, removal, and JSON parsing work deterministically', () => {
  let list = upsertSavedSharedWorkspace([], {
    code: 'ab12-cd34',
    name: 'Brand Sprint',
    displayName: 'Alex',
    role: 'host',
    visitedAt: '2026-01-01T10:00:00.000Z',
  });
  list = upsertSavedSharedWorkspace(list, {
    code: 'EF56-GH78',
    name: 'Character Sheet',
    displayName: 'Alex',
    role: 'member',
    visitedAt: '2026-01-02T10:00:00.000Z',
  });
  assert.equal(list.length, 2);
  // Most recent first
  assert.equal(list[0].code, 'EF56-GH78');
  assert.equal(list[1].code, 'AB12-CD34');

  // Pin older room -> moves to top
  list = togglePinSavedSharedWorkspace(list, 'AB12-CD34');
  assert.equal(list[0].code, 'AB12-CD34');
  assert.equal(list[0].pinned, true);

  // Round-trip parse
  const parsed = parseSavedSharedWorkspaces(JSON.stringify(list));
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].code, 'AB12-CD34');

  // Remove room
  list = removeSavedSharedWorkspace(list, 'EF56-GH78');
  assert.equal(list.length, 1);
  assert.equal(list[0].code, 'AB12-CD34');
});

// ---------------------------------------------------------------------------
// 5. Robustness & Adversarial Edge-Case Tests
// ---------------------------------------------------------------------------

test('robustness: Subject Isolator handles blank/fully-transparent and >360px high-res buffers safely', () => {
  const blank = new Uint8ClampedArray(64 * 64 * 4);
  assert.equal(computeSubjectSelectionFromBorders(blank, 64, 64, 38), null);

  // Uniform opaque canvas with no distinct foreground should return null cleanly
  const flat = new Uint8ClampedArray(48 * 48 * 4);
  fillRectRgba(flat, 48, 0, 0, 48, 48, [120, 140, 160, 255]);
  assert.equal(computeSubjectSelectionFromBorders(flat, 48, 48, 38), null);

  // Large buffer (>360px triggers downsampling + bilateral upsampling path)
  const bigW = 420;
  const bigH = 420;
  const big = new Uint8ClampedArray(bigW * bigH * 4);
  fillRectRgba(big, bigW, 0, 0, bigW, bigH, [245, 245, 248, 255]);
  fillRectRgba(big, bigW, 130, 100, 160, 220, [210, 48, 36, 255]);
  const sel = computeSubjectSelectionFromBorders(big, bigW, bigH, 38);
  assert.ok(sel && sel.mask);
  assert.equal(sel.mask.length, bigW * bigH);
  assert.ok(sel.mask[210 * bigW + 210] >= 200);
  assert.equal(sel.mask[4 * bigW + 4], 0);
});

test('robustness: Auto-Rigger, IK solver, and Weight Painter handle empty layers, unreachable targets, and corrupt JSON safely', () => {
  const emptyRgba = new Uint8ClampedArray(64 * 64 * 4);
  assert.equal(analyzeAlphaSilhouette(emptyRgba, 64, 64), null);
  // Even on a completely blank layer, autoRigFromAlphaSilhouette falls back to center bounds without throwing
  const fallbackRig = autoRigFromAlphaSilhouette(emptyRgba, 64, 64, 'blank', 'biped', 6, 6);
  assert.equal(fallbackRig.bones.length, 11);

  // Unreachable IK target beyond sum of bone lengths clamps smoothly toward target without NaN
  const clamped = solveTwoBoneIK(0, 0, 40, 40, 1000, 0, 1);
  assert.ok(Number.isFinite(clamped.angle1) && Number.isFinite(clamped.angle2));
  assert.ok(Math.abs(clamped.angle1) < 0.15);

  // Subtract/smooth painting never produces negative weights or NaN
  const paintedSub = paintBoneWeight(fallbackRig.weights, fallbackRig.bones.length, 0, 32, 32, 30, 1.0, 'subtract');
  const paintedSmooth = paintBoneWeight(paintedSub, fallbackRig.bones.length, 0, 32, 32, 30, 0.9, 'smooth');
  for (let i = 0; i < paintedSmooth.values.length; i++) {
    assert.ok(Number.isFinite(paintedSmooth.values[i]) && paintedSmooth.values[i] >= 0 && paintedSmooth.values[i] <= 1.0001);
  }

  // Malformed .rig.json inputs return null cleanly
  assert.equal(parseRigFromJson('not json', 'lyr1'), null);
  assert.equal(parseRigFromJson(JSON.stringify({ version: 99, bones: [] }), 'lyr1'), null);
  assert.equal(parseRigFromJson(JSON.stringify({ schema: 'shoal-rig-v1', bones: [] }), 'lyr1'), null);
});

test('robustness: Animation decoders and Saved Shared Workspaces handle malformed/corrupt inputs safely', () => {
  assert.equal(decodeAnimatedGif89a(new Uint8Array([])), null);
  assert.equal(decodeAnimatedGif89a(new TextEncoder().encode('NOT_A_GIF_HEADER_12345678')), null);

  // Corrupted or non-array workspace storage parses safely to []
  assert.deepEqual(parseSavedSharedWorkspaces('{bad json'), []);
  assert.deepEqual(parseSavedSharedWorkspaces(JSON.stringify([{ bad: true }, { code: '' }])), []);
  // Toggle/remove unknown code is an immutable no-op
  const initial = upsertSavedSharedWorkspace([], {
    code: 'ROOM-1234',
    name: 'Studio',
    displayName: 'Alex',
    role: 'host',
  });
  assert.equal(togglePinSavedSharedWorkspace(initial, 'UNKNOWN').length, 1);
  assert.equal(removeSavedSharedWorkspace(initial, 'UNKNOWN').length, 1);
});

