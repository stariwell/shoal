import type { BrushSettings } from '../types/editor';

export type PressureCurve = 'soft' | 'linear' | 'firm';

export type ApplePencilDoubleTapAction =
  | 'eraser'
  | 'quickmenu'
  | 'eyedropper'
  | 'undo'
  | 'last-tool'
  | 'none';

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
  /** Procreate-style Apple Pencil Only mode: touch never paints, fingers only pan/zoom/gestures */
  applePencilOnly?: boolean;
  /** Broad-side tilt shading (graphite/charcoal/pastel widens naturally when stylus tilts past 28°) */
  tiltShading?: boolean;
  /** Apple Pencil Hover preview (live brush outline + tilt azimuth before nib contacts glass) */
  applePencilHover?: boolean;
  /** Apple Pencil 2 Double-Tap / Apple Pencil Pro Squeeze / barrel button action */
  applePencilDoubleTap?: ApplePencilDoubleTapAction;
  /** Low-latency 120Hz ProMotion predicted stylus points hint */
  predictedStrokes?: boolean;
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
  applePencilOnly: false,
  tiltShading: true,
  applePencilHover: true,
  applePencilDoubleTap: 'eraser',
  predictedStrokes: true,
};

export interface StylusSample {
  x: number;
  y: number;
  pressure: number; // 0..1
  tiltX: number; // -90..90 deg
  tiltY: number; // -90..90 deg
  twist: number; // 0..359 deg (Apple Pencil Pro Barrel Roll)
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
  /** 0..1 broad-side Apple Pencil tilt shading factor */
  tiltShadingFactor: number;
}

export interface ApplePencilTiltMetrics {
  /** Combined tilt magnitude in degrees (0 = upright, ~70+ = nearly flat) */
  tiltMagDeg: number;
  /** Altitude angle above the glass in degrees (90 = upright, 0 = flat) */
  altitudeDeg: number;
  /** Azimuth orientation around the nib in degrees (0..360) */
  azimuthDeg: number;
  /** Normalized 0..1 broad-side shading factor (activates smoothly above 28° tilt) */
  shadingFactor: number;
}

/**
 * Computes Apple Pencil altitude, azimuth, and broad-side tilt shading factor from W3C PointerEvent tiltX/tiltY.
 */
export function computeApplePencilTiltShading(tiltX: number, tiltY: number): ApplePencilTiltMetrics {
  const tx = Number.isFinite(tiltX) ? tiltX : 0;
  const ty = Number.isFinite(tiltY) ? tiltY : 0;
  const tiltMagDeg = Math.min(89, Math.hypot(tx, ty));
  const altitudeDeg = Math.max(1, 90 - tiltMagDeg);
  const azimuthDeg = tiltMagDeg > 1 ? (((Math.atan2(ty, tx) * 180) / Math.PI) % 360 + 360) % 360 : 0;
  const shadingFactor = Math.max(0, Math.min(1, (tiltMagDeg - 28) / 40));
  return { tiltMagDeg, altitudeDeg, azimuthDeg, shadingFactor };
}

/**
 * Resolves the studio command for Apple Pencil 2 Double-Tap / Apple Pencil Pro Squeeze / barrel switch.
 */
export function resolveApplePencilDoubleTapAction(
  action: ApplePencilDoubleTapAction | undefined,
  currentTool: string,
  previousTool = 'brush',
):
  | { kind: 'tool'; tool: string }
  | { kind: 'quickmenu' }
  | { kind: 'undo' }
  | { kind: 'none' } {
  const mode = action ?? 'eraser';
  if (mode === 'none') return { kind: 'none' };
  if (mode === 'quickmenu') return { kind: 'quickmenu' };
  if (mode === 'undo') return { kind: 'undo' };
  if (mode === 'eyedropper') {
    return { kind: 'tool', tool: currentTool === 'eyedropper' ? previousTool || 'brush' : 'eyedropper' };
  }
  if (mode === 'last-tool') {
    const target = previousTool && previousTool !== currentTool ? previousTool : 'brush';
    return { kind: 'tool', tool: target };
  }
  // Default 'eraser': toggle cleanly between eraser and previous drawing tool
  if (currentTool === 'eraser') {
    return { kind: 'tool', tool: previousTool && previousTool !== 'eraser' ? previousTool : 'brush' };
  }
  return { kind: 'tool', tool: 'eraser' };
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
 * Determines whether an incoming pointer event should be rejected by palm rejection or Apple Pencil Only mode.
 * When either palmRejection or applePencilOnly is enabled, raw touch input does not paint
 * (leaving touch exclusively for pan/zoom/rotate/Procreate multi-touch gestures while stylus 'pen' and 'mouse' paint normally).
 */
export function shouldRejectPalm(pointerType: string, settings: TabletSettings): boolean {
  return (settings.palmRejection || Boolean(settings.applePencilOnly)) && pointerType === 'touch';
}

/**
 * Detects the inverted stylus eraser nib (Pointer Events spec: button === 5 or buttons & 32).
 */
export function isStylusEraserEnd(sample: Pick<StylusSample, 'pointerType' | 'buttons' | 'button'>): boolean {
  if (sample.pointerType !== 'pen') return false;
  return sample.button === 5 || (sample.buttons & 32) === 32;
}

/**
 * Computes effective per-dab brush dynamics from a tablet / Apple Pencil sample.
 * Supports pressure curves, Apple Pencil Pro Barrel Roll (twist), tilt azimuth,
 * calligraphic roundness flattening, and broad-side tilt shading.
 * Mouse events behave deterministically at full brush size.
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

  let sizeMult = isPen && settings.pressureSize ? minSizeRatio + (1 - minSizeRatio) * curvedP : 1;
  let opacityMult = isPen && settings.pressureOpacity ? minOpacityRatio + (1 - minOpacityRatio) * curvedP : 1;
  const flowMult = isPen && settings.pressureFlow ? 0.35 + 0.65 * curvedP : 1;

  let angle = brush.angle;
  let roundness = brush.roundness;
  let tiltShadingFactor = 0;

  if (isPen) {
    const tilt = computeApplePencilTiltShading(sample.tiltX || 0, sample.tiltY || 0);
    if (settings.tiltAngle) {
      if (sample.twist > 0) {
        // Apple Pencil Pro Barrel Roll takes priority when present
        angle = ((brush.angle + sample.twist) % 360 + 360) % 360;
      } else if (tilt.tiltMagDeg > 4) {
        angle = ((brush.angle + tilt.azimuthDeg) % 360 + 360) % 360;
      }
    }
    if (settings.tiltRoundness && tilt.tiltMagDeg > 6) {
      // Tilting stylus flattens roundness for natural shading/calligraphy
      const tiltRatio = Math.min(1, tilt.tiltMagDeg / 65);
      roundness = Math.max(15, Math.round(brush.roundness * (1 - tiltRatio * 0.65)));
    }
    if (settings.tiltShading !== false && tilt.shadingFactor > 0) {
      tiltShadingFactor = tilt.shadingFactor;
      // Broad-side Apple Pencil shading gently expands tip footprint & softens density like real graphite/charcoal
      sizeMult *= 1 + tilt.shadingFactor * 1.15;
      opacityMult *= 1 - tilt.shadingFactor * 0.28;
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
    tiltShadingFactor,
  };
}
