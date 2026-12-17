import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BRUSH_PRESETS,
  computeDabColor,
  computePulledStringPoint,
  computeStrokeAngleDeg,
  computeTaperMultiplier,
  createDefaultBrushSettings,
  mixWetPigment,
  parseBrushPack,
  serializeBrushPack,
  type BrushPreset,
} from './brush';

describe('Brush Engine — Pure Math & Dynamics', () => {
  it('computeStrokeAngleDeg returns accurate directional angles and handles zero delta', () => {
    assert.equal(computeStrokeAngleDeg({ x: 10, y: 10 }, { x: 10, y: 10 }), 0);
    assert.equal(computeStrokeAngleDeg({ x: 0, y: 0 }, { x: 10, y: 0 }), 0);
    assert.equal(computeStrokeAngleDeg({ x: 0, y: 0 }, { x: 0, y: 10 }), 90);
    assert.equal(computeStrokeAngleDeg({ x: 0, y: 0 }, { x: 0, y: -10 }), -90);
    assert.equal(computeStrokeAngleDeg({ x: 0, y: 0 }, { x: -10, y: 0 }), 180);
  });

  it('computePulledStringPoint holds inside radius, follows tautly outside, and passes through at 0', () => {
    // 0 radius passes through directly
    assert.deepEqual(computePulledStringPoint({ x: 0, y: 0 }, { x: 25, y: 15 }, 0), { x: 25, y: 15 });

    // Inside string radius -> remains stationary
    assert.deepEqual(computePulledStringPoint({ x: 10, y: 10 }, { x: 15, y: 12 }, 10), { x: 10, y: 10 });

    // Outside radius along +X -> advances by (dist - radius)
    const next = computePulledStringPoint({ x: 0, y: 0 }, { x: 30, y: 0 }, 10);
    assert.ok(Math.abs(next.x - 20) < 1e-6);
    assert.ok(Math.abs(next.y) < 1e-6);

    // Distance between next and target must equal stringRadius
    const diag = computePulledStringPoint({ x: 0, y: 0 }, { x: 30, y: 40 }, 15);
    const remainingDist = Math.hypot(30 - diag.x, 40 - diag.y);
    assert.ok(Math.abs(remainingDist - 15) < 1e-6);
  });

  it('computeTaperMultiplier returns 1 when taper is off, tapers smoothly at ends, and peaks at 1', () => {
    assert.equal(computeTaperMultiplier(0, 0, 0), 1);
    assert.equal(computeTaperMultiplier(0.5, 0, 0), 1);
    assert.equal(computeTaperMultiplier(1, 0, 0), 1);

    const atStart = computeTaperMultiplier(0, 40, 40);
    const atMid = computeTaperMultiplier(0.5, 40, 40);
    const atEnd = computeTaperMultiplier(1, 40, 40);

    assert.ok(Math.abs(atStart - 0.15) < 1e-6);
    assert.equal(atMid, 1);
    assert.ok(Math.abs(atEnd - 0.15) < 1e-6);

    // Monotonic increase during start taper
    const q1 = computeTaperMultiplier(0.05, 50, 0);
    const q2 = computeTaperMultiplier(0.12, 50, 0);
    assert.ok(q1 > atStart && q2 > q1 && q2 <= 1);
  });

  it('computeDabColor returns exact FG when jitter is 0, blends FG/BG deterministically, and bounds HSL jitter', () => {
    const baseBrush = createDefaultBrushSettings({
      fgBgMix: 0,
      hueJitter: 0,
      saturationJitter: 0,
      brightnessJitter: 0,
    });
    assert.deepEqual(computeDabColor('#ff0000', '#0000ff', baseBrush, () => 0.5), { r: 255, g: 0, b: 0 });

    // 100% fgBgMix with rng() = 0.5 => exact midpoint between red and blue
    const fgBgBrush = createDefaultBrushSettings({ fgBgMix: 100 });
    const mid = computeDabColor('#ff0000', '#0000ff', fgBgBrush, () => 0.5);
    assert.ok(Math.abs(mid.r - 128) <= 1);
    assert.equal(mid.g, 0);
    assert.ok(Math.abs(mid.b - 128) <= 1);

    // Hue/Saturation/Brightness jitter produces valid 0..255 bytes and shifts color when rng != 0.5
    const jitterBrush = createDefaultBrushSettings({
      hueJitter: 50,
      saturationJitter: 30,
      brightnessJitter: 20,
    });
    const shifted = computeDabColor('#3b82f6', '#ffffff', jitterBrush, () => 0.9);
    assert.ok(shifted.r >= 0 && shifted.r <= 255);
    assert.ok(shifted.g >= 0 && shifted.g <= 255);
    assert.ok(shifted.b >= 0 && shifted.b <= 255);
    assert.notDeepEqual(shifted, { r: 59, g: 130, b: 246 });
  });

  it('mixWetPigment picks up wet canvas paint, replenishes with paintLoad, and ignores transparent canvas', () => {
    const fg = { r: 255, g: 0, b: 0 };
    const reservoir = { r: 255, g: 0, b: 0 };
    const blueCanvas = { r: 0, g: 0, b: 255, a: 255 };

    // High wetness + low paintLoad strongly shifts reservoir toward canvas blue
    const wetMixed = mixWetPigment(reservoir, blueCanvas, fg, 90, 10);
    assert.ok(wetMixed.b > 100, `Expected significant blue pickup, got ${wetMixed.b}`);
    assert.ok(wetMixed.r < 180, `Expected red depletion, got ${wetMixed.r}`);

    // Lower wetness picks up less canvas blue
    const drierMixed = mixWetPigment(reservoir, blueCanvas, fg, 20, 80);
    assert.ok(drierMixed.b < wetMixed.b);
    assert.ok(drierMixed.r > wetMixed.r);

    // Transparent canvas leaves pure-FG reservoir unchanged
    const transparent = { r: 0, g: 255, b: 0, a: 0 };
    const overEmpty = mixWetPigment(reservoir, transparent, fg, 80, 50);
    assert.deepEqual(overEmpty, { r: 255, g: 0, b: 0 });
  });

  it('serializeBrushPack & parseBrushPack round-trip valid custom brushes and reject bad payloads', () => {
    const custom: BrushPreset[] = [
      {
        id: 'custom-ink-1',
        name: 'Studio Manga Nib',
        category: 'Custom',
        description: 'Crisp high-contrast nib',
        isCustom: true,
        settings: createDefaultBrushSettings({ size: 18, pullString: true, taperEnd: 60 }),
      },
    ];
    const json = serializeBrushPack(custom);
    const parsed = parseBrushPack(json);
    assert.ok(parsed && parsed.length === 1);
    assert.equal(parsed[0].id, 'custom-ink-1');
    assert.equal(parsed[0].name, 'Studio Manga Nib');
    assert.equal(parsed[0].category, 'Custom');
    assert.equal(parsed[0].isCustom, true);
    assert.equal(parsed[0].settings.size, 18);
    assert.equal(parsed[0].settings.pullString, true);
    assert.equal(parsed[0].settings.taperEnd, 60);

    // Malformed & empty inputs return null
    assert.equal(parseBrushPack('not json'), null);
    assert.equal(parseBrushPack(JSON.stringify({ brushes: [] })), null);
    assert.equal(parseBrushPack(JSON.stringify({ brushes: [{ invalid: true }] })), null);
  });

  it('BRUSH_PRESETS contains all curated & Procreate presets across 11 categories with unique IDs', () => {
    assert.ok(BRUSH_PRESETS.length >= 63, `Expected at least 63 presets, got ${BRUSH_PRESETS.length}`);
    const ids = new Set(BRUSH_PRESETS.map((p) => p.id));
    assert.equal(ids.size, BRUSH_PRESETS.length);

    const categories = new Set(BRUSH_PRESETS.map((p) => p.category));
    assert.deepEqual(
      [...categories].sort(),
      [
        'Airbrushing',
        'Artistic',
        'Calligraphy',
        'Charcoal',
        'FX & Texture',
        'Inking',
        'Luminance',
        'Oil & Wet',
        'Organic',
        'Sketch',
        'Watercolor',
      ],
    );

    for (const preset of BRUSH_PRESETS) {
      const merged = createDefaultBrushSettings(preset.settings);
      assert.ok(merged.size > 0 && merged.size <= 500, `Preset ${preset.id} has invalid size`);
      assert.ok(merged.spacing >= 1 && merged.spacing <= 200, `Preset ${preset.id} has invalid spacing`);
    }
  });
});
