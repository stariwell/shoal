import type { SelectionRegion } from '../types/editor';
import { clampByte, hexToRgb } from './color';

/* -------------------------------------------------------------------------- */
/* 1. SELECTION MODIFY SUITE (EXPAND / CONTRACT / FEATHER)                    */
/* -------------------------------------------------------------------------- */

/**
 * Expands (deltaPx > 0) or contracts (deltaPx < 0) a rectangular, elliptical,
 * or freehand lasso selection cleanly clamped to document dimensions.
 */
export function expandOrContractSelection(
  sel: SelectionRegion,
  deltaPx: number,
  docWidth: number,
  docHeight: number,
): SelectionRegion | null {
  const d = Math.round(deltaPx);
  if (d === 0) return { ...sel };

  if (sel.type === 'lasso' && sel.points && sel.points.length >= 3) {
    // Compute polygon centroid and scale/offset each point radially outward/inward
    let cx = 0;
    let cy = 0;
    for (const p of sel.points) {
      cx += p.x;
      cy += p.y;
    }
    cx /= sel.points.length;
    cy /= sel.points.length;

    let minX = docWidth;
    let minY = docHeight;
    let maxX = 0;
    let maxY = 0;
    const nextPts = sel.points.map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const len = Math.hypot(dx, dy);
      const nextDist = Math.max(1, len + d);
      const ratio = len > 0.001 ? nextDist / len : 1;
      const nx = Math.max(0, Math.min(docWidth, Math.round(cx + dx * ratio)));
      const ny = Math.max(0, Math.min(docHeight, Math.round(cy + dy * ratio)));
      if (nx < minX) minX = nx;
      if (nx > maxX) maxX = nx;
      if (ny < minY) minY = ny;
      if (ny > maxY) maxY = ny;
      return { x: nx, y: ny };
    });

    if (maxX - minX < 2 || maxY - minY < 2) return null;
    return {
      ...sel,
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
      points: nextPts,
    };
  }

  const nextX = Math.max(0, Math.min(docWidth - 2, Math.round(sel.x - d)));
  const nextY = Math.max(0, Math.min(docHeight - 2, Math.round(sel.y - d)));
  const nextRight = Math.max(nextX + 2, Math.min(docWidth, Math.round(sel.x + sel.width + d)));
  const nextBottom = Math.max(nextY + 2, Math.min(docHeight, Math.round(sel.y + sel.height + d)));
  const nextW = nextRight - nextX;
  const nextH = nextBottom - nextY;
  if (nextW < 2 || nextH < 2) return null;

  return {
    ...sel,
    x: nextX,
    y: nextY,
    width: nextW,
    height: nextH,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. SELECT > COLOR RANGE (PERCEPTUAL CHROMA/LUMA MATTE ENGINE)              */
/* -------------------------------------------------------------------------- */

export interface ColorRangeResult {
  /** Alpha matte 0..255 (one byte per pixel) */
  mask: Uint8Array;
  matchedCount: number;
  bounds: { x: number; y: number; width: number; height: number } | null;
}

/**
 * Computes a smooth Photoshop-style Color Range matte using weighted perceptual RGB distance.
 * - fuzziness: 0..200 (0 = near-exact match, 200 = very broad color range)
 * - Soft transition falloff eliminates jagged binary halos.
 */
export function computeColorRangeMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  targetHex: string,
  fuzziness: number,
  invert = false,
): ColorRangeResult {
  const target = hexToRgb(targetHex);
  const f = Math.max(1, Math.min(200, fuzziness));
  // Weighted redmean-like Euclidean scale: max distance ~ 441 * 1.4
  const hardRadius = f * 1.35;
  const softOuter = f * 2.15;
  const span = Math.max(1, softOuter - hardRadius);

  const mask = new Uint8Array(width * height);
  let matchedCount = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      const off = idx * 4;
      const alpha = rgba[off + 3];
      let m = 0;
      if (alpha > 4) {
        const dr = rgba[off] - target.r;
        const dg = rgba[off + 1] - target.g;
        const db = rgba[off + 2] - target.b;
        // Perceptual RGB weighting (human eye is most sensitive to green, then red, then blue)
        const dist = Math.sqrt(dr * dr * 0.30 * 3 + dg * dg * 0.59 * 3 + db * db * 0.11 * 3);
        if (dist <= hardRadius) {
          m = 255;
        } else if (dist < softOuter) {
          const t = 1 - (dist - hardRadius) / span;
          m = Math.round(t * t * (3 - 2 * t) * 255);
        }
      }
      if (invert) m = 255 - m;
      mask[idx] = m;
      if (m > 24) {
        matchedCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const bounds =
    maxX >= minX && maxY >= minY
      ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
      : null;

  return { mask, matchedCount, bounds };
}

/* -------------------------------------------------------------------------- */
/* 3. IMAGE > TRIM TRANSPARENT / UNIFORM PIXELS                               */
/* -------------------------------------------------------------------------- */

/**
 * Computes tight crop bounds for trimming transparent margins (or matching top-left corner
 * background color when `mode === 'top-left'`, e.g., trimming white borders around artwork).
 */
export function computeCompositeTrimBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  mode: 'transparent' | 'top-left' = 'transparent',
  padding = 0,
): { x: number; y: number; width: number; height: number } | null {
  const refR = rgba[0] ?? 255;
  const refG = rgba[1] ?? 255;
  const refB = rgba[2] ?? 255;
  const refA = rgba[3] ?? 0;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      const off = rowOff + x * 4;
      let keep = false;
      if (mode === 'transparent') {
        keep = rgba[off + 3] > 4;
      } else {
        const diff =
          Math.abs(rgba[off] - refR) +
          Math.abs(rgba[off + 1] - refG) +
          Math.abs(rgba[off + 2] - refB) +
          Math.abs(rgba[off + 3] - refA);
        keep = diff > 12;
      }
      if (keep) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const pad = Math.max(0, Math.round(padding));
  const x = Math.max(0, minX - pad);
  const y = Math.max(0, minY - pad);
  const right = Math.min(width, maxX + 1 + pad);
  const bottom = Math.min(height, maxY + 1 + pad);

  return {
    x,
    y,
    width: Math.max(1, right - x),
    height: Math.max(1, bottom - y),
  };
}

/* -------------------------------------------------------------------------- */
/* 4. PERSPECTIVE & COMPOSITION GUIDES OVERLAY ENGINE                         */
/* -------------------------------------------------------------------------- */

export type CompositionGuideType =
  | 'none'
  | 'thirds'
  | 'golden'
  | 'isometric'
  | 'perspective-1pt'
  | 'perspective-2pt';

export interface CanvasGuide {
  id: string;
  axis: 'x' | 'y';
  pos: number; // document pixels
}

export interface GuideSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  accent?: boolean;
}

export const COMPOSITION_GUIDE_OPTIONS: Array<{ id: CompositionGuideType; label: string }> = [
  { id: 'none', label: 'Off' },
  { id: 'thirds', label: 'Rule of Thirds' },
  { id: 'golden', label: 'Golden Ratio (Phi)' },
  { id: 'isometric', label: 'Isometric 30° Grid' },
  { id: 'perspective-1pt', label: '1-Point Perspective' },
  { id: 'perspective-2pt', label: '2-Point Perspective' },
];

/**
 * Generates pure document-space line segments for artist composition & perspective grids.
 */
export function computeCompositionOverlayLines(
  type: CompositionGuideType,
  docW: number,
  docH: number,
  horizonRatio = 0.45,
): GuideSegment[] {
  if (type === 'none' || docW <= 0 || docH <= 0) return [];
  const segs: GuideSegment[] = [];

  if (type === 'thirds') {
    for (const f of [1 / 3, 2 / 3]) {
      segs.push({ x1: docW * f, y1: 0, x2: docW * f, y2: docH });
      segs.push({ x1: 0, y1: docH * f, x2: docW, y2: docH * f });
    }
    return segs;
  }

  if (type === 'golden') {
    const phiA = 0.381966;
    const phiB = 0.618034;
    for (const f of [phiA, phiB]) {
      segs.push({ x1: docW * f, y1: 0, x2: docW * f, y2: docH });
      segs.push({ x1: 0, y1: docH * f, x2: docW, y2: docH * f });
    }
    // Classic golden diagonals
    segs.push({ x1: 0, y1: 0, x2: docW, y2: docH, accent: true });
    segs.push({ x1: docW, y1: 0, x2: 0, y2: docH, accent: true });
    return segs;
  }

  if (type === 'isometric') {
    const spacing = Math.max(48, Math.round(Math.min(docW, docH) / 10));
    const tan30 = Math.tan(Math.PI / 6); // ~0.57735
    // Vertical columns
    for (let x = 0; x <= docW; x += spacing) {
      segs.push({ x1: x, y1: 0, x2: x, y2: docH });
    }
    // +30 deg and -30 deg diagonals across entire canvas
    const maxOffset = docH + docW * tan30;
    for (let y0 = -docW * tan30; y0 <= maxOffset; y0 += spacing * 2 * tan30) {
      segs.push({ x1: 0, y1: y0, x2: docW, y2: y0 + docW * tan30 });
      segs.push({ x1: 0, y1: y0, x2: docW, y2: y0 - docW * tan30 });
    }
    return segs;
  }

  const horizonY = Math.max(10, Math.min(docH - 10, docH * horizonRatio));

  if (type === 'perspective-1pt') {
    const vpX = docW * 0.5;
    const vpY = horizonY;
    // Horizon line
    segs.push({ x1: 0, y1: vpY, x2: docW, y2: vpY, accent: true });
    // Vertical centerline
    segs.push({ x1: vpX, y1: 0, x2: vpX, y2: docH, accent: true });
    // 16 radial rays from vanishing point
    const rayLen = Math.hypot(docW, docH) * 1.2;
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      if (Math.abs(Math.sin(ang)) < 0.02 || Math.abs(Math.cos(ang)) < 0.02) continue;
      segs.push({
        x1: vpX,
        y1: vpY,
        x2: vpX + Math.cos(ang) * rayLen,
        y2: vpY + Math.sin(ang) * rayLen,
      });
    }
    return segs;
  }

  if (type === 'perspective-2pt') {
    const vpLeftX = docW * 0.06;
    const vpRightX = docW * 0.94;
    const vpY = horizonY;
    // Horizon line
    segs.push({ x1: 0, y1: vpY, x2: docW, y2: vpY, accent: true });
    const rayLen = Math.hypot(docW, docH) * 1.3;
    const angles = [-72, -54, -38, -24, -12, 12, 24, 38, 54, 72];
    for (const deg of angles) {
      const rad = (deg * Math.PI) / 180;
      // Rays radiating rightward from Left VP
      segs.push({
        x1: vpLeftX,
        y1: vpY,
        x2: vpLeftX + Math.cos(rad) * rayLen,
        y2: vpY + Math.sin(rad) * rayLen,
      });
      // Rays radiating leftward from Right VP
      segs.push({
        x1: vpRightX,
        y1: vpY,
        x2: vpRightX - Math.cos(rad) * rayLen,
        y2: vpY + Math.sin(rad) * rayLen,
      });
    }
    return segs;
  }

  return segs;
}

/* -------------------------------------------------------------------------- */
/* 5. GRADIENT MAP COLOR GRADING & CONCEPT ART LUT ENGINE                     */
/* -------------------------------------------------------------------------- */

export interface GradientMapPreset {
  id: string;
  name: string;
  shadow: string;
  midtone: string;
  highlight: string;
}

export const GRADIENT_MAP_PRESETS: GradientMapPreset[] = [
  { id: 'cinema-teal', name: 'Cinema Teal & Amber', shadow: '#0b1e2d', midtone: '#2c7a7b', highlight: '#ffcf7d' },
  { id: 'noir-silver', name: 'Noir Silver Gelatin', shadow: '#09090b', midtone: '#71717a', highlight: '#fafafa' },
  { id: 'cyber-neon', name: 'Cyberpunk Magenta', shadow: '#120826', midtone: '#c026d3', highlight: '#22d3ee' },
  { id: 'warm-sepia', name: 'Archival Sepia', shadow: '#1c120c', midtone: '#9a6b42', highlight: '#f6e7cb' },
  { id: 'sunset-gold', name: 'Golden Hour Painter', shadow: '#261439', midtone: '#e14d54', highlight: '#fde047' },
  { id: 'thermal-ir', name: 'Thermal Infrared', shadow: '#0f0c29', midtone: '#ef4444', highlight: '#fef08a' },
  { id: 'botanical', name: 'Botanical Emerald', shadow: '#071a14', midtone: '#10b981', highlight: '#ecfccb' },
];

/**
 * Builds a 256×3 Uint8Array RGB lookup table mapping grayscale luminance (0..255)
 * smoothly across Shadow (0.0) -> Midtone (0.5) -> Highlight (1.0).
 */
export function buildGradientMapLut(
  shadowHex: string,
  midtoneHex: string,
  highlightHex: string,
): Uint8Array {
  const s = hexToRgb(shadowHex || '#0b1e2d');
  const m = hexToRgb(midtoneHex || '#2c7a7b');
  const h = hexToRgb(highlightHex || '#ffcf7d');
  const lut = new Uint8Array(256 * 3);

  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let r: number;
    let g: number;
    let b: number;
    if (t <= 0.5) {
      const k = t * 2;
      r = s.r + (m.r - s.r) * k;
      g = s.g + (m.g - s.g) * k;
      b = s.b + (m.b - s.b) * k;
    } else {
      const k = (t - 0.5) * 2;
      r = m.r + (h.r - m.r) * k;
      g = m.g + (h.g - m.g) * k;
      b = m.b + (h.b - m.b) * k;
    }
    lut[i * 3] = clampByte(r);
    lut[i * 3 + 1] = clampByte(g);
    lut[i * 3 + 2] = clampByte(b);
  }
  return lut;
}
