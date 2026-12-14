/**
 * Artist Color Wheel Math Engine
 *
 * Powers 4 studio color wheel modes:
 * 1. `hsv-triangle` — Classic Krita/Coolorus Hue Ring + Rotating Equilateral S/V Triangle
 * 2. `hsv-square`   — Photoshop HUD/Procreate Hue Ring + Precision S/V Square
 * 3. `ryb-painter`  — Traditional Artist RYB Optical Pigment Wheel (Red↔Green, Blue↔Orange, Yellow↔Violet)
 * 4. `polar-disc`   — Full 360° Polar Hue×Saturation Disc + Value Bar + Interactive Harmony Nodes
 */

import { hsbToRgb, rgbToHex } from './color';

export type ColorWheelMode = 'hsv-triangle' | 'hsv-square' | 'ryb-painter' | 'polar-disc';

export type WheelHarmonyMode =
  | 'none'
  | 'complementary'
  | 'split-complementary'
  | 'analogous'
  | 'triadic'
  | 'tetradic';

export interface ColorWheelModeMeta {
  id: ColorWheelMode;
  label: string;
  shortLabel: string;
  description: string;
}

export const COLOR_WHEEL_MODES: ColorWheelModeMeta[] = [
  {
    id: 'hsv-triangle',
    label: 'Rotating Ring + Triangle',
    shortLabel: 'Ring+Tri',
    description: 'Stationary upright S/V triangle with rotating outer Hue ring locked to 12 o’clock apex',
  },
  {
    id: 'hsv-square',
    label: 'HSV Ring + Box',
    shortLabel: 'Ring+Box',
    description: 'Precision Photoshop HUD Hue ring with full-corner S/B square',
  },
  {
    id: 'ryb-painter',
    label: 'RYB Painter Wheel',
    shortLabel: 'RYB Paint',
    description: 'Traditional pigment wheel where Red opposes Green & Blue opposes Orange',
  },
  {
    id: 'polar-disc',
    label: 'Harmony Disc',
    shortLabel: 'Disc',
    description: 'Full polar Hue × Saturation disc with clickable live harmony reticles',
  },
];

export function cycleColorWheelMode(current: ColorWheelMode, dir: 1 | -1 = 1): ColorWheelMode {
  const idx = COLOR_WHEEL_MODES.findIndex((m) => m.id === current);
  const safeIdx = idx === -1 ? 0 : idx;
  const nextIdx = (safeIdx + dir + COLOR_WHEEL_MODES.length) % COLOR_WHEEL_MODES.length;
  return COLOR_WHEEL_MODES[nextIdx].id;
}

export function normalizeDeg(deg: number): number {
  const r = deg % 360;
  return r < 0 ? r + 360 : r;
}

/**
 * Piecewise-linear landmark pairs mapping Artist RYB Wheel Degrees -> Digital HSV Degrees.
 * Warm primaries (Red–Orange–Yellow) span 0°..120° on RYB (vs 0°..60° in HSV),
 * placing optical painter complements directly across 180°:
 * - Red (0°) ↔ Green (180° RYB = 120° HSV)
 * - Orange (60° RYB = 30° HSV) ↔ Blue (240° RYB = 240° HSV)
 * - Yellow (120° RYB = 60° HSV) ↔ Violet (300° RYB = 285° HSV)
 */
const RYB_TO_HSV_STOPS: Array<[number, number]> = [
  [0, 0],
  [60, 30],
  [120, 60],
  [180, 120],
  [240, 240],
  [300, 285],
  [360, 360],
];

export function rybHueToHsvHue(rybDeg: number): number {
  const d = normalizeDeg(rybDeg);
  for (let i = 0; i < RYB_TO_HSV_STOPS.length - 1; i++) {
    const [r0, h0] = RYB_TO_HSV_STOPS[i];
    const [r1, h1] = RYB_TO_HSV_STOPS[i + 1];
    if (d >= r0 && d <= r1) {
      const t = (d - r0) / (r1 - r0);
      return normalizeDeg(h0 + t * (h1 - h0));
    }
  }
  return d;
}

export function hsvHueToRybHue(hsvDeg: number): number {
  const d = normalizeDeg(hsvDeg);
  for (let i = 0; i < RYB_TO_HSV_STOPS.length - 1; i++) {
    const [r0, h0] = RYB_TO_HSV_STOPS[i];
    const [r1, h1] = RYB_TO_HSV_STOPS[i + 1];
    if (d >= h0 && d <= h1) {
      const t = (d - h0) / (h1 - h0);
      return normalizeDeg(r0 + t * (r1 - r0));
    }
  }
  return d;
}

/**
 * Converts a visual wheel angle (0° at top / 12 o'clock, clockwise) into HSV hue degrees.
 */
export function wheelAngleToHsvHue(angleDeg: number, mode: ColorWheelMode): number {
  const norm = normalizeDeg(angleDeg);
  return mode === 'ryb-painter' ? rybHueToHsvHue(norm) : norm;
}

/**
 * Converts an HSV hue degree into visual wheel angle (0° at top / 12 o'clock, clockwise).
 */
export function hsvHueToWheelAngle(hsvHue: number, mode: ColorWheelMode): number {
  const norm = normalizeDeg(hsvHue);
  return mode === 'ryb-painter' ? hsvHueToRybHue(norm) : norm;
}

/**
 * In stationary-triangle mode, the outer Hue ring rotates so that `activeWheelAngle`
 * always sits at 12 o'clock (0° screen angle), kissing the pure-hue apex of the fixed triangle.
 * Returns the screen angle (0° = top, clockwise) where a given `wheelAngleDeg` is drawn.
 */
export function wheelAngleToRotatingRingScreenAngle(
  wheelAngleDeg: number,
  activeWheelAngleDeg: number,
): number {
  return normalizeDeg(wheelAngleDeg - activeWheelAngleDeg);
}

/**
 * Resolves a quick tap on the rotating Hue ring at `pointerScreenDeg` (0° = top, clockwise)
 * into the hue wheel angle visually located under the pointer.
 */
export function rotatingRingTapToWheelAngle(
  pointerScreenDeg: number,
  activeWheelAngleDeg: number,
): number {
  return normalizeDeg(pointerScreenDeg + activeWheelAngleDeg);
}

/**
 * Computes the updated active wheel angle when the user physically spins the rotating Hue ring
 * from `startPointerScreenDeg` to `currentPointerScreenDeg` like a precision color dial.
 */
export function rotatingRingDragToWheelAngle(
  startWheelAngleDeg: number,
  startPointerScreenDeg: number,
  currentPointerScreenDeg: number,
): number {
  let delta = currentPointerScreenDeg - startPointerScreenDeg;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return normalizeDeg(startWheelAngleDeg - delta);
}

export interface Point2D {
  x: number;
  y: number;
}

export interface TriangleVertices {
  /** Pure saturated hue vertex (S=100, V=100) */
  hue: Point2D;
  /** Pure white vertex (S=0, V=100) */
  white: Point2D;
  /** Pure black vertex (S=0, V=0) */
  black: Point2D;
}

/**
 * Computes the 3 equilateral triangle vertices inscribed in circle (cx, cy, radius).
 * `wheelAngleDeg = 0` places the pure hue vertex at 12 o'clock (-90° in standard radians).
 */
export function getTriangleVertices(
  cx: number,
  cy: number,
  radius: number,
  wheelAngleDeg: number,
): TriangleVertices {
  const radHue = ((wheelAngleDeg - 90) * Math.PI) / 180;
  const radWhite = radHue + (2 * Math.PI) / 3;
  const radBlack = radHue + (4 * Math.PI) / 3;
  return {
    hue: { x: cx + Math.cos(radHue) * radius, y: cy + Math.sin(radHue) * radius },
    white: { x: cx + Math.cos(radWhite) * radius, y: cy + Math.sin(radWhite) * radius },
    black: { x: cx + Math.cos(radBlack) * radius, y: cy + Math.sin(radBlack) * radius },
  };
}

/**
 * Maps HSB Saturation [0..100] and Value/Brightness [0..100] to a 2D point inside the equilateral triangle.
 * Barycentric weights: wHue = s * v, wWhite = (1 - s) * v, wBlack = 1 - v.
 */
export function svToTrianglePoint(s: number, v: number, verts: TriangleVertices): Point2D {
  const sn = Math.max(0, Math.min(1, s / 100));
  const vn = Math.max(0, Math.min(1, v / 100));
  const wHue = sn * vn;
  const wWhite = (1 - sn) * vn;
  const wBlack = 1 - vn;
  return {
    x: verts.hue.x * wHue + verts.white.x * wWhite + verts.black.x * wBlack,
    y: verts.hue.y * wHue + verts.white.y * wWhite + verts.black.y * wBlack,
  };
}

/**
 * Maps a 2D pointer position to clamped (S, V) ∈ [0..100] using barycentric coordinates
 * with clean clamping onto the triangle boundary when dragging outside edges.
 */
export function pointToTriangleSV(px: number, py: number, verts: TriangleVertices): { s: number; v: number } {
  const { hue: A, white: B, black: C } = verts;
  const denom = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
  if (Math.abs(denom) < 1e-6) return { s: 0, v: 0 };

  let wHue = ((B.y - C.y) * (px - C.x) + (C.x - B.x) * (py - C.y)) / denom;
  let wWhite = ((C.y - A.y) * (px - C.x) + (A.x - C.x) * (py - C.y)) / denom;
  let wBlack = 1 - wHue - wWhite;

  // Clamp barycentric weights cleanly onto simplex (w >= 0, sum = 1)
  if (wHue < 0) wHue = 0;
  if (wWhite < 0) wWhite = 0;
  if (wBlack < 0) wBlack = 0;
  const sum = wHue + wWhite + wBlack;
  if (sum <= 1e-6) return { s: 0, v: 0 };
  wHue /= sum;
  wWhite /= sum;
  wBlack /= sum;

  const vn = Math.max(0, Math.min(1, wHue + wWhite));
  const sn = vn > 1e-5 ? Math.max(0, Math.min(1, wHue / vn)) : 0;
  return {
    s: Math.round(sn * 100),
    v: Math.round(vn * 100),
  };
}

export interface HarmonyWheelNode {
  wheelAngleDeg: number;
  hsvHue: number;
  hex: string;
  isPrimary: boolean;
}

const HARMONY_OFFSETS: Record<WheelHarmonyMode, number[]> = {
  none: [0],
  complementary: [0, 180],
  'split-complementary': [0, 150, 210],
  analogous: [-30, 0, 30],
  triadic: [0, 120, 240],
  tetradic: [0, 90, 180, 270],
};

/**
 * Computes wheel harmony nodes (respecting RYB optical complements when in `ryb-painter` mode!).
 */
export function computeWheelHarmonyNodes(
  hsvHue: number,
  sat: number,
  val: number,
  harmony: WheelHarmonyMode,
  mode: ColorWheelMode,
): HarmonyWheelNode[] {
  const baseWheelAngle = hsvHueToWheelAngle(hsvHue, mode);
  const offsets = HARMONY_OFFSETS[harmony] || [0];
  return offsets.map((offset) => {
    const wheelAngleDeg = normalizeDeg(baseWheelAngle + offset);
    const nodeHsvHue = wheelAngleToHsvHue(wheelAngleDeg, mode);
    const rgb = hsbToRgb(nodeHsvHue, sat, val);
    return {
      wheelAngleDeg,
      hsvHue: Math.round(nodeHsvHue),
      hex: rgbToHex(rgb.r, rgb.g, rgb.b),
      isPrimary: offset === 0,
    };
  });
}
