import type { BrushSettings } from '../types/editor';

export type PressureCurve = 'soft' | 'linear' | 'firm';

export interface TabletSettings {
  pressureSize: boolean;
  pressureOpacity: boolean;
  pressureFlow: boolean;
  tiltAngle: boolean;
  tiltRoundness: boolean;
  palmRejection: boolean;
  pressureCurve: PressureCurve;
  minSizePercent: number; // 1-100
  minOpacityPercent: number; // 1-100
}

export const DEFAULT_TABLET_SETTINGS: TabletSettings = {
  pressureSize: true,
  pressureOpacity: false,
  pressureFlow: true,
  tiltAngle: true,
  tiltRoundness: true,
  palmRejection: false,
  pressureCurve: 'linear',
  minSizePercent: 12,
  minOpacityPercent: 25,
};

export interface StylusSample {
  x: number;
  y: number;
  pressure: number; // 0..1
  tiltX: number; // -90..90 deg
  tiltY: number; // -90..90 deg
  twist: number; // 0..359 deg
  pointerType: string; // 'pen' | 'mouse' | 'touch'
  buttons: number;
  button?: number;
}

export interface EffectiveBrushDynamics {
  size: number;
  opacity: number;
  flow: number;
  angle: number;
  roundness: number;
  isEraserEnd: boolean;
  normalizedPressure: number;
}

/**
 * Applies a gamma pressure curve (soft = easier heavy stroke, firm = requires harder press).
 */
export function applyPressureCurve(rawPressure: number, curve: PressureCurve): number {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(rawPressure) ? rawPressure : 1));
  if (curve === 'soft') return Math.pow(clamped, 0.65);
  if (curve === 'firm') return Math.pow(clamped, 1.55);
  return clamped;
}

/**
 * Determines whether an incoming pointer event should be rejected by palm rejection.
 * When palm rejection is enabled, raw touch input does not paint (leaving touch for pan/zoom
 * while stylus 'pen' and 'mouse' paint normally).
 */
export function shouldRejectPalm(pointerType: string, settings: TabletSettings): boolean {
  return settings.palmRejection && pointerType === 'touch';
}

/**
 * Detects the inverted stylus eraser nib (Pointer Events spec: button === 5 or buttons & 32).
 */
export function isStylusEraserEnd(sample: Pick<StylusSample, 'pointerType' | 'buttons' | 'button'>): boolean {
  if (sample.pointerType !== 'pen') return false;
  return sample.button === 5 || (sample.buttons & 32) === 32;
}

/**
 * Computes effective per-dab brush dynamics from a tablet / stylus sample.
 * Mouse events (pressure === 0 or 0.5 default without pen) behave deterministically at full brush size.
 */
export function computeStylusDynamics(
  brush: BrushSettings,
  sample: StylusSample,
  settings: TabletSettings,
): EffectiveBrushDynamics {
  const isPen = sample.pointerType === 'pen';
  const rawP = isPen
    ? Math.max(0.02, Math.min(1, sample.pressure > 0 ? sample.pressure : 0.5))
    : 1;
  const curvedP = isPen ? applyPressureCurve(rawP, settings.pressureCurve) : 1;

  const minSizeRatio = Math.max(0.01, Math.min(1, settings.minSizePercent / 100));
  const minOpacityRatio = Math.max(0.01, Math.min(1, settings.minOpacityPercent / 100));

  const sizeMult = isPen && settings.pressureSize ? minSizeRatio + (1 - minSizeRatio) * curvedP : 1;
  const opacityMult = isPen && settings.pressureOpacity ? minOpacityRatio + (1 - minOpacityRatio) * curvedP : 1;
  const flowMult = isPen && settings.pressureFlow ? 0.35 + 0.65 * curvedP : 1;

  let angle = brush.angle;
  let roundness = brush.roundness;

  if (isPen) {
    const tiltMag = Math.hypot(sample.tiltX || 0, sample.tiltY || 0);
    if (settings.tiltAngle) {
      if (sample.twist > 0) {
        angle = (brush.angle + sample.twist) % 360;
      } else if (tiltMag > 4) {
        const tiltDeg = (Math.atan2(sample.tiltY, sample.tiltX) * 180) / Math.PI;
        angle = ((brush.angle + tiltDeg) % 360 + 360) % 360;
      }
    }
    if (settings.tiltRoundness && tiltMag > 6) {
      // Tilting stylus flattens roundness for natural shading/calligraphy
      const tiltRatio = Math.min(1, tiltMag / 65);
      roundness = Math.max(15, Math.round(brush.roundness * (1 - tiltRatio * 0.65)));
    }
  }

  return {
    size: Math.max(1, brush.size * sizeMult),
    opacity: Math.max(1, Math.min(100, brush.opacity * opacityMult)),
    flow: Math.max(1, Math.min(100, brush.flow * flowMult)),
    angle,
    roundness,
    isEraserEnd: isStylusEraserEnd(sample),
    normalizedPressure: curvedP,
  };
}
