import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBristleOffsets,
  computeImpastoLightFrame,
  computeProgressiveMixState,
  computeWatercolorDiffusionSpec,
  createInitialBristleSlots,
  stepMultiBristleSlots,
} from './brushPhysics';
import { BRUSH_PRESETS, createDefaultBrushSettings } from './brush';
import { mixPigmentsKubelkaMunk } from './pigmentMix';

test('Corel Hard-to-Mixer starts crisp and hard at stroke onset', () => {
  const start = computeProgressiveMixState({
    baseHardness: 92,
    baseWetness: 32,
    basePaintLoad: 96,
    baseSmudge: 18,
    depletionRate: 70,
    autoMixOnHold: 94,
    brushSize: 46,
    strokeDistancePx: 0,
    holdElapsedMs: 0,
    pressure: 1,
  });

  assert.equal(start.mixerPhase, 0);
  assert.equal(start.remainingLoad01, 1);
  assert.equal(start.effectiveHardness, 92);
  assert.equal(start.effectivePaintLoad, 96);
  assert.equal(start.effectiveSoften, 0);
});

test('Corel Hard-to-Mixer progressively transitions into a soft smoothing mixer as you hold and work across canvas', () => {
  const mid = computeProgressiveMixState({
    baseHardness: 92,
    baseWetness: 32,
    basePaintLoad: 96,
    baseSmudge: 18,
    depletionRate: 70,
    autoMixOnHold: 94,
    brushSize: 46,
    strokeDistancePx: 92, // 2 diameters
    holdElapsedMs: 650,
    pressure: 0.9,
  });

  const late = computeProgressiveMixState({
    baseHardness: 92,
    baseWetness: 32,
    basePaintLoad: 96,
    baseSmudge: 18,
    depletionRate: 70,
    autoMixOnHold: 94,
    brushSize: 46,
    strokeDistancePx: 220, // ~4.8 diameters of continuous scrubbing
    holdElapsedMs: 1800,
    pressure: 0.85,
  });

  // Smooth monotonic transition from crisp start -> mid blend -> full mixer
  assert.ok(mid.mixerPhase > 0.25 && mid.mixerPhase < late.mixerPhase);
  assert.ok(late.mixerPhase > 0.85, `Expected late mixerPhase > 0.85, got ${late.mixerPhase}`);
  assert.ok(late.effectiveHardness < 26, `Expected soft mixer hardness < 26, got ${late.effectiveHardness}`);
  assert.ok(late.effectiveWetness > 85, `Expected high mixer wetness > 85, got ${late.effectiveWetness}`);
  assert.ok(late.effectivePaintLoad < 12, `Expected depleted fresh paint load < 12, got ${late.effectivePaintLoad}`);
  assert.ok(late.effectiveSmudge > 70, `Expected strong mixer smudge > 70, got ${late.effectiveSmudge}`);
  assert.ok(late.effectiveSoften > 0.4, `Expected active edge softening > 0.4, got ${late.effectiveSoften}`);
});

test('Dry brushes with zero autoMixOnHold and zero depletionRate keep exact base parameters', () => {
  const dry = computeProgressiveMixState({
    baseHardness: 98,
    baseWetness: 0,
    basePaintLoad: 100,
    baseSmudge: 0,
    depletionRate: 0,
    autoMixOnHold: 0,
    brushSize: 16,
    strokeDistancePx: 400,
    holdElapsedMs: 3000,
    pressure: 1,
  });

  assert.equal(dry.mixerPhase, 0);
  assert.equal(dry.remainingLoad01, 1);
  assert.equal(dry.effectiveHardness, 98);
  assert.equal(dry.effectiveWetness, 0);
  assert.equal(dry.effectivePaintLoad, 100);
  assert.equal(dry.effectiveSmudge, 0);
  assert.equal(dry.effectiveSoften, 0);
});

test('Kubelka-Munk Mixbox pigment mixing is strictly idempotent over repeated wet dabs and tints cleanly', () => {
  const colors = [
    { r: 225, g: 29, b: 72 },   // Crimson
    { r: 250, g: 204, b: 21 },  // Hansa Yellow
    { r: 29, g: 78, b: 216 },   // Cobalt Blue
    { r: 16, g: 185, b: 129 },  // Emerald
  ];
  for (const c of colors) {
    let cur = { ...c };
    for (let i = 0; i < 30; i++) {
      cur = mixPigmentsKubelkaMunk(cur, c, 0.5);
    }
    assert.deepEqual(cur, c, `Expected zero drift mixing ${JSON.stringify(c)} with itself 30x, got ${JSON.stringify(cur)}`);
  }
  const rosePink = mixPigmentsKubelkaMunk({ r: 225, g: 29, b: 72 }, { r: 255, g: 255, b: 255 }, 0.5);
  assert.ok(rosePink.r > 200 && rosePink.b >= rosePink.g, `Expected Rose Pink from Crimson + White, got ${JSON.stringify(rosePink)}`);
});

test('Multi-bristle pigment carry keeps independent left/right filament colors and mixes optically via Kubelka-Munk', () => {
  const offsets = computeBristleOffsets(7);
  assert.equal(offsets.length, 7);
  assert.ok(offsets[0] < -0.7 && offsets[6] > 0.7);
  assert.equal(offsets[3], 0);

  const yellow = { r: 250, g: 204, b: 21 };
  const cobaltBlue = { r: 29, g: 78, b: 216 };
  const crimson = { r: 225, g: 29, b: 72 };

  let slots = createInitialBristleSlots(7, yellow);
  // Left bristles touch Cobalt Blue, center touches Blue/Yellow boundary, right touches Crimson
  const sampled = [cobaltBlue, cobaltBlue, cobaltBlue, yellow, crimson, crimson, crimson];
  for (let step = 0; step < 3; step++) {
    slots = stepMultiBristleSlots({
      previousSlots: slots,
      sampledSlots: sampled,
      foreground: yellow,
      wetness01: 0.85,
      paintLoad01: 0.25,
      useKubelkaMunk: true,
      lateralBleed: 0.12,
    });
  }

  // Left side (Yellow + Cobalt Blue via Kubelka-Munk) turns greenish (green > red)
  assert.ok(slots[1].g > slots[1].r, `Expected Kubelka-Munk left bristles green > red, got ${JSON.stringify(slots[1])}`);
  // Right side (Yellow + Crimson) stays warm orange-red (red > blue && red > left.r)
  assert.ok(slots[5].r > slots[5].b && slots[5].r > slots[1].r + 50, `Expected independent warm right bristles, got ${JSON.stringify(slots[5])}`);
});

test('Rebelle 5 directional impasto light frame produces studio 315-degree highlight and opposing shadow scaled by load', () => {
  const full = computeImpastoLightFrame(84, 26, 0, 1);
  const depleted = computeImpastoLightFrame(84, 26, 0, 0.2);

  assert.ok(full.highlightDx < 0 && full.highlightDy < 0, 'Key light should highlight top-left');
  assert.ok(full.shadowDx > 0 && full.shadowDy > 0, 'Cast shadow should fall bottom-right');
  assert.ok(full.highlightAlpha > depleted.highlightAlpha, 'Depleted paint should flatten impasto relief');
  assert.ok(full.ridgeCount >= 3 && full.ridgeCount <= 9);
});

test('Rebelle 5 watercolor diffusion computes expanded bloom halo and darkened capillary edge rim', () => {
  const spec = computeWatercolorDiffusionSpec({ r: 40, g: 130, b: 210 }, 76, true, 0.6);
  assert.ok(spec.haloRadiusScale > 1.25);
  assert.ok(spec.haloAlpha > 0.05 && spec.haloAlpha <= 0.22);
  assert.ok(spec.rimColor.b < 210 && spec.rimColor.g < 130, 'Capillary rim should darken pigment');
  assert.ok(spec.rimAlpha > 0.15);
});

test('All built-in BRUSH_PRESETS including Corel Hard-to-Mixer and Rebelle 5 presets have unique IDs and valid ranges', () => {
  const ids = new Set<string>();
  for (const p of BRUSH_PRESETS) {
    assert.ok(!ids.has(p.id), `Duplicate brush preset ID: ${p.id}`);
    ids.add(p.id);
    const full = createDefaultBrushSettings(p.settings);
    assert.ok(full.size >= 1 && full.size <= 300);
    assert.ok(full.hardness >= 0 && full.hardness <= 100);
    assert.ok((full.autoMixOnHold ?? 0) >= 0 && (full.autoMixOnHold ?? 0) <= 100);
    assert.ok((full.depletionRate ?? 0) >= 0 && (full.depletionRate ?? 0) <= 100);
    assert.ok((full.bristleStreaks ?? 0) >= 0 && (full.bristleStreaks ?? 0) <= 100);
    assert.ok((full.waterDiffusion ?? 0) >= 0 && (full.waterDiffusion ?? 0) <= 100);
  }

  // Verify flagship Corel & Rebelle 5 presets exist with expected physical capabilities
  const hardToMixer = BRUSH_PRESETS.find((p) => p.id === 'corel-hard-to-mixer');
  assert.ok(hardToMixer, 'corel-hard-to-mixer preset must exist');
  assert.ok((hardToMixer.settings.hardness ?? 0) >= 85, 'Hard-to-Mixer must start hard');
  assert.ok((hardToMixer.settings.autoMixOnHold ?? 0) >= 80, 'Hard-to-Mixer must have high autoMixOnHold');

  const rebelleOil = BRUSH_PRESETS.find((p) => p.id === 'rebelle-impasto-oil');
  assert.ok(rebelleOil && rebelleOil.settings.pigmentMix && (rebelleOil.settings.impastoDepth ?? 0) >= 75);

  const rebelleWc = BRUSH_PRESETS.find((p) => p.id === 'rebelle-granulating-wc');
  assert.ok(rebelleWc && rebelleWc.settings.wetEdges && (rebelleWc.settings.waterDiffusion ?? 0) >= 65);
});
