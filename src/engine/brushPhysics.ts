import { clampByte } from './color';
import { mixPigmentsKubelkaMunk } from './pigmentMix';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface ProgressiveMixInput {
  baseHardness: number;
  baseWetness: number;
  basePaintLoad: number;
  baseSmudge: number;
  depletionRate: number;
  autoMixOnHold: number;
  brushSize: number;
  strokeDistancePx: number;
  holdElapsedMs: number;
  pressure: number;
}

export interface ProgressiveMixState {
  mixerPhase: number; // 0 (initial hard paint) -> 1 (full soft mixer)
  remainingLoad01: number; // 1 (fresh brush) -> 0 (depleted)
  effectiveHardness: number;
  effectiveWetness: number;
  effectivePaintLoad: number;
  effectiveSmudge: number;
  effectiveSoften: number; // 0..1 edge-melting soften pass strength
  depositAlphaScale: number; // 0.25..1.0 fresh pigment deposit opacity factor
}

/**
 * Corel Painter Progressive Hard-to-Mixer & Paint Depletion physics.
 * Starts crisp with full foreground load; as the artist holds down and works across
 * the canvas, paint depletes and the brush smoothly morphs into a soft, wet mixer
 * that blends underlying pigments and melts harsh edges.
 */
export function computeProgressiveMixState(input: ProgressiveMixInput): ProgressiveMixState {
  const autoMix01 = Math.max(0, Math.min(1, (input.autoMixOnHold || 0) / 100));
  const dep01 = Math.max(0, Math.min(1, (input.depletionRate || 0) / 100));

  if (autoMix01 <= 0.001 && dep01 <= 0.001) {
    return {
      mixerPhase: 0,
      remainingLoad01: 1,
      effectiveHardness: input.baseHardness,
      effectiveWetness: input.baseWetness,
      effectivePaintLoad: input.basePaintLoad,
      effectiveSmudge: input.baseSmudge,
      effectiveSoften: 0,
      depositAlphaScale: 1,
    };
  }

  const diameter = Math.max(8, input.brushSize || 24);
  const diametersTraveled = Math.max(0, input.strokeDistancePx) / diameter;
  const holdSeconds = Math.max(0, input.holdElapsedMs) / 1000;
  const pressScale = 0.72 + Math.max(0.1, Math.min(1, input.pressure || 1)) * 0.28;

  // Distance + sustained hold drive progressive transition smoothly from 0 -> 1
  const distDrive = Math.min(1, diametersTraveled / 3.8);
  const holdDrive = Math.min(1, holdSeconds / 1.45);
  const rawProgress = Math.max(0, Math.min(1, (distDrive * 0.68 + holdDrive * 0.32) * pressScale));
  // Smoothstep easing curve for tactile Painter feel
  const smoothProgress = rawProgress * rawProgress * (3 - 2 * rawProgress);

  const mixerPhase = Math.max(0, Math.min(1, smoothProgress * Math.max(0, Math.min(1, autoMix01 * 1.06))));
  const depletionFactor = Math.max(0, Math.min(1, smoothProgress * Math.max(dep01, autoMix01 * 0.92) * 1.12));
  const remainingLoad01 = Math.max(0, Math.min(1, 1 - depletionFactor));

  const targetSoftHardness = Math.min(input.baseHardness, 12);
  const effectiveHardness =
    input.baseHardness + (targetSoftHardness - input.baseHardness) * mixerPhase;

  const targetMixerWetness = Math.max(input.baseWetness, 94);
  const effectiveWetness =
    input.baseWetness + (targetMixerWetness - input.baseWetness) * mixerPhase;

  const effectivePaintLoad = Math.max(
    0,
    input.basePaintLoad * Math.pow(remainingLoad01, 1.35) * (1 - mixerPhase * 0.85),
  );

  const targetMixerSmudge = Math.max(input.baseSmudge, 84);
  const effectiveSmudge =
    input.baseSmudge + (targetMixerSmudge - input.baseSmudge) * mixerPhase;

  const effectiveSoften = mixerPhase > 0.05 ? Math.min(0.85, mixerPhase * 0.62 * autoMix01) : 0;
  const depositAlphaScale = Math.max(0.28, 1 - mixerPhase * 0.42 - (1 - remainingLoad01) * 0.22);

  return {
    mixerPhase,
    remainingLoad01,
    effectiveHardness,
    effectiveWetness,
    effectivePaintLoad,
    effectiveSmudge,
    effectiveSoften,
    depositAlphaScale,
  };
}

/**
 * Returns evenly distributed normalized lateral offsets in [-0.88, 0.88] across a brush head.
 */
export function computeBristleOffsets(slotCount: number): number[] {
  const n = Math.max(1, Math.min(15, Math.round(slotCount)));
  if (n === 1) return [0];
  const span = 0.88;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * 2 - 1;
    // Ensure exact 0 at center for odd counts
    out.push(Math.abs(t) < 1e-9 ? 0 : t * span);
  }
  return out;
}

export function createInitialBristleSlots(slotCount: number, initial: RgbColor): RgbColor[] {
  const n = Math.max(1, Math.min(15, Math.round(slotCount)));
  return Array.from({ length: n }, () => ({ r: initial.r, g: initial.g, b: initial.b }));
}

export interface StepMultiBristleInput {
  previousSlots: RgbColor[];
  sampledSlots: Array<RgbColor | null>;
  foreground: RgbColor;
  wetness01: number;
  paintLoad01: number;
  useKubelkaMunk: boolean;
  lateralBleed: number;
}

function mixRgbPair(a: RgbColor, b: RgbColor, t: number, useKM: boolean): RgbColor {
  const k = Math.max(0, Math.min(1, t));
  if (k <= 0.001) return a;
  if (k >= 0.999) return b;
  if (useKM) return mixPigmentsKubelkaMunk(a, b, k);
  return {
    r: clampByte(a.r + (b.r - a.r) * k),
    g: clampByte(a.g + (b.g - a.g) * k),
    b: clampByte(a.b + (b.b - a.b) * k),
  };
}

/**
 * Advances each independent bristle filament's pigment reservoir using optical
 * Kubelka-Munk mixing (or linear RGB), foreground replenishment, and subtle lateral bleed.
 */
export function stepMultiBristleSlots(input: StepMultiBristleInput): RgbColor[] {
  const { previousSlots, sampledSlots, foreground, wetness01, paintLoad01, useKubelkaMunk, lateralBleed } = input;
  const n = previousSlots.length;
  if (n === 0) return [];

  const pickupRate = Math.max(0, Math.min(0.85, wetness01 * 0.62));
  const replenishRate = Math.max(0, Math.min(0.65, paintLoad01 * 0.35));

  const picked: RgbColor[] = new Array(n);
  for (let i = 0; i < n; i++) {
    let cur = previousSlots[i];
    const sample = sampledSlots[i];
    if (sample) {
      cur = mixRgbPair(cur, sample, pickupRate, useKubelkaMunk);
    }
    if (replenishRate > 0.005) {
      cur = mixRgbPair(cur, foreground, replenishRate, useKubelkaMunk);
    }
    picked[i] = cur;
  }

  const bleed = Math.max(0, Math.min(0.3, lateralBleed || 0));
  if (bleed <= 0.005 || n < 3) return picked;

  const out: RgbColor[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const left = i > 0 ? picked[i - 1] : picked[i];
    const right = i < n - 1 ? picked[i + 1] : picked[i];
    const neighborAvg: RgbColor = {
      r: clampByte((left.r + right.r) * 0.5),
      g: clampByte((left.g + right.g) * 0.5),
      b: clampByte((left.b + right.b) * 0.5),
    };
    out[i] = mixRgbPair(picked[i], neighborAvg, bleed, false);
  }
  return out;
}

export interface ImpastoLightFrame {
  highlightDx: number;
  highlightDy: number;
  shadowDx: number;
  shadowDy: number;
  highlightAlpha: number;
  shadowAlpha: number;
  ridgeCount: number;
}

/**
 * Rebelle 5 directional studio 315-degree top-left key light for 3D impasto oil ridges.
 */
export function computeImpastoLightFrame(
  impastoDepth: number,
  radius: number,
  strokeAngleRad: number,
  remainingLoad01: number,
): ImpastoLightFrame {
  const depth01 = Math.max(0, Math.min(1, impastoDepth / 100));
  const loadScale = 0.25 + Math.max(0, Math.min(1, remainingLoad01)) * 0.75;
  const offset = Math.max(0.75, Math.min(3.5, radius * 0.075 * depth01));

  // Studio 315-degree key light (top-left highlight, bottom-right cast shadow)
  const lightRad = (-135 * Math.PI) / 180;
  const localAng = lightRad - strokeAngleRad * 0.15;
  const hx = Math.cos(localAng) * offset;
  const hy = Math.sin(localAng) * offset;

  const ridgeCount = Math.max(3, Math.min(9, Math.round(3 + (radius / 10) * 1.4 + depth01 * 2)));

  return {
    highlightDx: hx < 0 ? hx : -Math.abs(offset * 0.7),
    highlightDy: hy < 0 ? hy : -Math.abs(offset * 0.7),
    shadowDx: Math.abs(offset * 0.85),
    shadowDy: Math.abs(offset * 0.85),
    highlightAlpha: Math.min(0.45, depth01 * 0.36 * loadScale),
    shadowAlpha: Math.min(0.38, depth01 * 0.3 * loadScale),
    ridgeCount,
  };
}

export interface WatercolorDiffusionSpec {
  haloRadiusScale: number;
  haloAlpha: number;
  rimColor: RgbColor;
  rimAlpha: number;
}

/**
 * Rebelle 5 wet-on-wet watercolor capillary halo & darkened pigment edge rim.
 */
export function computeWatercolorDiffusionSpec(
  rgb: RgbColor,
  waterDiffusion: number,
  wetEdges: boolean,
  effectiveAlpha: number,
): WatercolorDiffusionSpec {
  const diff01 = Math.max(0, Math.min(1, waterDiffusion / 100));
  const haloRadiusScale = 1.08 + diff01 * 0.42;
  const haloAlpha = Math.max(0, Math.min(0.22, diff01 * Math.max(0.2, effectiveAlpha) * 0.34));
  const darken = wetEdges ? 0.68 : 0.84;

  return {
    haloRadiusScale,
    haloAlpha,
    rimColor: {
      r: clampByte(rgb.r * darken),
      g: clampByte(rgb.g * darken),
      b: clampByte(rgb.b * darken),
    },
    rimAlpha: wetEdges ? Math.max(0.18, Math.min(0.55, diff01 * 0.48 + effectiveAlpha * 0.22)) : 0,
  };
}
