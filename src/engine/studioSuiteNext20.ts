/**
 * Shoal Studio Pro Suite — Next 20 Pro Studio Engines
 *
 * Pure, testable algorithms for:
 *  - Magnetic Lasso Sobel edge snapping
 *  - Background Eraser selective color removal with foreground protection
 *  - Gradient Map (6 artist presets + custom 3-stop ramp)
 *  - 3-Way Color Grading / Split Toning (Shadows / Midtones / Highlights)
 *  - Photo Filter (Warming 85, Cooling 80, Emerald, Sepia, Underwater + luminosity preservation)
 *  - Comic / Manga Screentone (Dots / Lines / Crosshatch / Diamond)
 *  - Anisotropic Kuwahara / Watercolor Painterly Filter
 *  - Color Harmonies (6 schemes) & Dominant Canvas Palette Extraction
 *  - Warped Typography renderer (Arc, Arch, Wave, Flag, Bulge, Rise)
 *  - Vector Boolean Path Operations (Unite / Subtract / Intersect)
 *  - Horizon Straighten angle solver
 *  - Layer Comps capture & restore
 *  - Export Scale, Trim Transparent Bounds, & Print Bleed / Crop Marks renderer
 */
import type {
  Layer,
  LayerComp,
  TextWarpStyle,
  VectorShape,
} from '../types/editor';
import { hexToRgb, hsbToRgb, rgbToHex, rgbToHsb } from './color';
import { sampleVectorShapePoints } from './studioSuite20';

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/* ─────────────────────────── 1. Magnetic Lasso Edge Snapper ─────────────────────────── */
/**
 * Finds the highest-contrast edge pixel within `searchRadius` of `(x, y)` using
 * Sobel luminance gradient magnitude, biasing slightly toward the cursor center.
 */
export function snapPointToStrongestEdge(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  searchRadius = 10,
): { x: number; y: number; edgeStrength: number } {
  const cx = Math.max(1, Math.min(width - 2, Math.round(x)));
  const cy = Math.max(1, Math.min(height - 2, Math.round(y)));
  const r = Math.max(2, Math.min(28, Math.round(searchRadius)));
  const x0 = Math.max(1, cx - r);
  const y0 = Math.max(1, cy - r);
  const x1 = Math.min(width - 2, cx + r);
  const y1 = Math.min(height - 2, cy + r);

  const lum = (px: number, py: number) => {
    const o = (py * width + px) * 4;
    return 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
  };

  let bestX = cx;
  let bestY = cy;
  let bestScore = -1;
  let bestMag = 0;

  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dist = Math.hypot(px - cx, py - cy);
      if (dist > r) continue;
      const gx =
        -lum(px - 1, py - 1) - 2 * lum(px - 1, py) - lum(px - 1, py + 1) +
        lum(px + 1, py - 1) + 2 * lum(px + 1, py) + lum(px + 1, py + 1);
      const gy =
        -lum(px - 1, py - 1) - 2 * lum(px, py - 1) - lum(px + 1, py - 1) +
        lum(px - 1, py + 1) + 2 * lum(px, py + 1) + lum(px + 1, py + 1);
      const mag = Math.hypot(gx, gy);
      // Mild proximity weight so tie-breaks hug the artist's cursor path
      const score = mag * (1 - (dist / (r + 1)) * 0.28);
      if (score > bestScore) {
        bestScore = score;
        bestMag = mag;
        bestX = px;
        bestY = py;
      }
    }
  }

  // Only snap if an actual edge exists; on flat regions stay right on cursor
  if (bestMag < 24) {
    return { x: cx, y: cy, edgeStrength: bestMag };
  }
  return { x: bestX, y: bestY, edgeStrength: bestMag };
}

/* ─────────────────────────── 2. Background Eraser Tool ─────────────────────────── */
/**
 * Erases pixels matching `sampledRgb` within `tolerance`, while optionally shielding
 * pixels close to `protectFgHex` so hair/foreground edges stay razor-clean.
 */
export function applyBackgroundEraserDab(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  sampledRgb: { r: number; g: number; b: number },
  tolerance = 36,
  strength = 100,
  protectFgHex?: string,
): number {
  const rMax = Math.max(2, radius);
  const x0 = Math.max(0, Math.floor(cx - rMax));
  const y0 = Math.max(0, Math.floor(cy - rMax));
  const x1 = Math.min(width - 1, Math.ceil(cx + rMax));
  const y1 = Math.min(height - 1, Math.ceil(cy + rMax));

  const tolDist = Math.max(10, tolerance * 3.1);
  const protectRgb = protectFgHex ? hexToRgb(protectFgHex) : null;
  const protectDist = 68;
  const alphaStrength = Math.max(0.05, Math.min(1, strength / 100));
  let erased = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > rMax) continue;
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      if (a === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      if (protectRgb) {
        const fgDist = Math.hypot(r - protectRgb.r, g - protectRgb.g, b - protectRgb.b);
        if (fgDist < protectDist) continue;
      }

      const bgDist = Math.hypot(r - sampledRgb.r, g - sampledRgb.g, b - sampledRgb.b);
      if (bgDist > tolDist) continue;

      const edgeFalloff = dist > rMax * 0.7 ? 1 - (dist - rMax * 0.7) / (rMax * 0.3) : 1;
      const colorFalloff = 1 - Math.pow(bgDist / tolDist, 1.8);
      const eraseAmt = Math.min(1, edgeFalloff * colorFalloff * alphaStrength * 1.15);
      const nextA = clamp255(a * (1 - eraseAmt));
      if (nextA !== a) {
        data[i + 3] = nextA;
        erased++;
      }
    }
  }
  return erased;
}

/* ─────────────────────────── 3. Gradient Map Filter ─────────────────────────── */
export interface GradientMapPreset {
  id: string;
  name: string;
  shadow: string;
  midtone: string;
  highlight: string;
}

export const GRADIENT_MAP_PRESETS: GradientMapPreset[] = [
  { id: 'gold-indigo', name: 'Gold & Indigo', shadow: '#13163a', midtone: '#9b4d96', highlight: '#fcd34d' },
  { id: 'cyanotype', name: 'Cyanotype Print', shadow: '#081b33', midtone: '#1d6fa5', highlight: '#f0f7ff' },
  { id: 'warm-film', name: 'Warm Sepia Film', shadow: '#1c120d', midtone: '#9a6840', highlight: '#fff3db' },
  { id: 'copperplate', name: 'Copperplate Etch', shadow: '#14171c', midtone: '#b45332', highlight: '#fde6c8' },
  { id: 'infrared', name: 'Infrared Bloom', shadow: '#1a0b2e', midtone: '#e11d48', highlight: '#fef9c3' },
  { id: 'emerald-noir', name: 'Emerald Noir', shadow: '#071c17', midtone: '#15803d', highlight: '#ecfccb' },
];

export function applyGradientMap(
  data: Uint8ClampedArray,
  shadowHex: string,
  midtoneHex: string,
  highlightHex: string,
  reverse = false,
  intensity = 100,
): Uint8ClampedArray {
  const c0 = hexToRgb(reverse ? highlightHex : shadowHex);
  const c1 = hexToRgb(midtoneHex);
  const c2 = hexToRgb(reverse ? shadowHex : highlightHex);
  const mixAmt = Math.max(0, Math.min(1, intensity / 100));

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    let nr: number;
    let ng: number;
    let nb: number;
    if (lum < 0.5) {
      const t = lum * 2;
      nr = c0.r + (c1.r - c0.r) * t;
      ng = c0.g + (c1.g - c0.g) * t;
      nb = c0.b + (c1.b - c0.b) * t;
    } else {
      const t = (lum - 0.5) * 2;
      nr = c1.r + (c2.r - c1.r) * t;
      ng = c1.g + (c2.g - c1.g) * t;
      nb = c1.b + (c2.b - c1.b) * t;
    }
    data[i] = clamp255(data[i] + (nr - data[i]) * mixAmt);
    data[i + 1] = clamp255(data[i + 1] + (ng - data[i + 1]) * mixAmt);
    data[i + 2] = clamp255(data[i + 2] + (nb - data[i + 2]) * mixAmt);
  }
  return data;
}

/* ─────────────────────────── 4. 3-Way Color Grading / Split Toning ─────────────────────────── */
export interface ColorGradingParams {
  shadowsHex: string;
  midtonesHex: string;
  highlightsHex: string;
  shadowsAmount: number; // 0..100
  midtonesAmount: number; // 0..100
  highlightsAmount: number; // 0..100
  balance: number; // -100..100 (shifts shadow/highlight crossover)
}

export function applyColorGrading3Way(
  data: Uint8ClampedArray,
  params: ColorGradingParams,
): Uint8ClampedArray {
  const sRgb = hexToRgb(params.shadowsHex);
  const mRgb = hexToRgb(params.midtonesHex);
  const hRgb = hexToRgb(params.highlightsHex);
  const sAmt = Math.max(0, Math.min(1, params.shadowsAmount / 100)) * 0.55;
  const mAmt = Math.max(0, Math.min(1, params.midtonesAmount / 100)) * 0.45;
  const hAmt = Math.max(0, Math.min(1, params.highlightsAmount / 100)) * 0.55;
  const shift = (params.balance / 100) * 0.25;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = Math.max(0, Math.min(1, (0.299 * r + 0.587 * g + 0.114 * b) / 255 + shift));

    const wShadow = Math.pow(1 - lum, 2.0) * sAmt;
    const wMid = Math.max(0, 1 - Math.abs(lum - 0.5) * 2.2) * mAmt;
    const wHigh = Math.pow(lum, 2.0) * hAmt;

    // Preserve perceived luminance while tinting chromaticity cleanly
    const sr = (sRgb.r - 128) * wShadow;
    const sg = (sRgb.g - 128) * wShadow;
    const sb = (sRgb.b - 128) * wShadow;

    const mr = (mRgb.r - 128) * wMid;
    const mg = (mRgb.g - 128) * wMid;
    const mb = (mRgb.b - 128) * wMid;

    const hr = (hRgb.r - 128) * wHigh;
    const hg = (hRgb.g - 128) * wHigh;
    const hb = (hRgb.b - 128) * wHigh;

    data[i] = clamp255(r + sr + mr + hr);
    data[i + 1] = clamp255(g + sg + mg + hg);
    data[i + 2] = clamp255(b + sb + mb + hb);
  }
  return data;
}

/* ─────────────────────────── 5. Photo Filter (Optical Lens Gels) ─────────────────────────── */
export const PHOTO_FILTER_PRESETS: Array<{ id: string; name: string; hex: string }> = [
  { id: 'warming-85', name: 'Warming Filter (85)', hex: '#ec8a00' },
  { id: 'warming-81', name: 'Warming Filter (81)', hex: '#ebb113' },
  { id: 'cooling-80', name: 'Cooling Filter (80)', hex: '#006dff' },
  { id: 'cooling-82', name: 'Cooling Filter (82)', hex: '#00b5ff' },
  { id: 'sepia', name: 'Archival Sepia', hex: '#ac7a33' },
  { id: 'emerald', name: 'Deep Emerald', hex: '#008d4c' },
  { id: 'underwater', name: 'Underwater Cyan', hex: '#00c2b1' },
  { id: 'violet', name: 'Twilight Violet', hex: '#7c3aed' },
];

export function applyPhotoFilter(
  data: Uint8ClampedArray,
  hex: string,
  density = 35,
  preserveLuminosity = true,
): Uint8ClampedArray {
  const f = hexToRgb(hex);
  const d = Math.max(0, Math.min(1, density / 100));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const origLum = 0.299 * r + 0.587 * g + 0.114 * b;

    // Optical gelatin transmission filter (multiply blend with filter gel)
    let nr = r * (1 - d) + ((r * f.r) / 255) * d;
    let ng = g * (1 - d) + ((g * f.g) / 255) * d;
    let nb = b * (1 - d) + ((b * f.b) / 255) * d;

    if (preserveLuminosity) {
      const newLum = 0.299 * nr + 0.587 * ng + 0.114 * nb;
      if (newLum > 1e-3) {
        const ratio = origLum / newLum;
        nr *= ratio;
        ng *= ratio;
        nb *= ratio;
      }
    }

    data[i] = clamp255(nr);
    data[i + 1] = clamp255(ng);
    data[i + 2] = clamp255(nb);
  }
  return data;
}

/* ─────────────────────────── 6. Comic / Manga Screentone Filter ─────────────────────────── */
export type ScreentonePattern = 'dots' | 'lines' | 'crosshatch' | 'diamond';

export interface ComicScreentoneParams {
  pattern: ScreentonePattern;
  frequency: number; // cell size in px (4..24)
  angleDeg: number; // 0..90
  contrast: number; // -50..80
  mono: boolean;
}

export function applyComicScreentone(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  params: ComicScreentoneParams,
): Uint8ClampedArray {
  const cell = Math.max(4, Math.min(28, params.frequency));
  const rad = (params.angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const cFactor = Math.pow((params.contrast + 100) / 100, 1.4);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;

      const rx = (x * cosA - y * sinA) / cell;
      const ry = (x * sinA + y * cosA) / cell;
      const fx = ((rx % 1) + 1) % 1 - 0.5;
      const fy = ((ry % 1) + 1) % 1 - 0.5;

      let threshold = 0.5;
      if (params.pattern === 'dots') {
        threshold = Math.min(1, Math.hypot(fx, fy) * 1.414);
      } else if (params.pattern === 'lines') {
        threshold = Math.abs(fy) * 2;
      } else if (params.pattern === 'crosshatch') {
        threshold = Math.min(Math.abs(fx) * 2, Math.abs(fy) * 2);
      } else {
        // diamond
        threshold = Math.min(1, (Math.abs(fx) + Math.abs(fy)) * 1.15);
      }

      if (params.mono) {
        let lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
        lum = Math.max(0, Math.min(1, (lum - 0.5) * cFactor + 0.5));
        const ink = lum < threshold ? 18 : 248;
        data[i] = ink;
        data[i + 1] = ink;
        data[i + 2] = ink;
      } else {
        for (let ch = 0; ch < 3; ch++) {
          let v = data[i + ch] / 255;
          v = Math.max(0, Math.min(1, (v - 0.5) * cFactor + 0.5));
          data[i + ch] = v < threshold ? Math.round(data[i + ch] * 0.22) : Math.min(255, Math.round(data[i + ch] * 1.18 + 38));
        }
      }
    }
  }
  return data;
}

/* ─────────────────────────── 7. Watercolor / Kuwahara Painterly Filter ─────────────────────────── */
/**
 * Edge-preserving Kuwahara painterly abstraction: evaluates 4 overlapping quadrants
 * around every pixel and replaces it with the mean color of the lowest-variance quadrant,
 * creating crisp, clean watercolor / gouache brush regions without muddying edges!
 */
export function applyKuwaharaWatercolor(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 3,
  edgeDarken = 20,
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const rad = Math.max(1, Math.min(7, Math.round(radius)));
  const edgeAmt = Math.max(0, Math.min(1, edgeDarken / 100));

  const quadrants: Array<[number, number, number, number]> = [
    [-rad, 0, -rad, 0],
    [0, rad, -rad, 0],
    [-rad, 0, 0, rad],
    [0, rad, 0, rad],
  ];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (src[idx + 3] === 0) continue;

      let bestVar = Infinity;
      let bestR = src[idx];
      let bestG = src[idx + 1];
      let bestB = src[idx + 2];
      let maxVar = 0;

      for (let q = 0; q < 4; q++) {
        const [x0, x1, y0, y1] = quadrants[q];
        let sR = 0;
        let sG = 0;
        let sB = 0;
        let sL = 0;
        let sL2 = 0;
        let cnt = 0;

        for (let dy = y0; dy <= y1; dy++) {
          const py = Math.max(0, Math.min(height - 1, y + dy));
          for (let dx = x0; dx <= x1; dx++) {
            const px = Math.max(0, Math.min(width - 1, x + dx));
            const o = (py * width + px) * 4;
            const r = src[o];
            const g = src[o + 1];
            const b = src[o + 2];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            sR += r;
            sG += g;
            sB += b;
            sL += lum;
            sL2 += lum * lum;
            cnt++;
          }
        }
        const meanL = sL / cnt;
        const variance = Math.max(0, sL2 / cnt - meanL * meanL);
        if (variance > maxVar) maxVar = variance;
        if (variance < bestVar) {
          bestVar = variance;
          bestR = sR / cnt;
          bestG = sG / cnt;
          bestB = sB / cnt;
        }
      }

      // Optional subtle watercolor capillary pigment rim along high-contrast edges
      const rim = edgeAmt > 0 ? Math.min(0.32, (Math.sqrt(maxVar) / 90) * edgeAmt) : 0;
      data[idx] = clamp255(bestR * (1 - rim));
      data[idx + 1] = clamp255(bestG * (1 - rim));
      data[idx + 2] = clamp255(bestB * (1 - rim));
    }
  }
  return data;
}

/* ─────────────────────────── 8. Color Harmonies & Canvas Palette Extractor ─────────────────────────── */
export type ColorHarmonyScheme =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-comp'
  | 'tetradic'
  | 'monochromatic';

export function computeColorHarmonies(baseHex: string, scheme: ColorHarmonyScheme): string[] {
  const { r, g, b } = hexToRgb(baseHex);
  const { h, s, b: v } = rgbToHsb(r, g, b);
  const wrapH = (deg: number) => ((deg % 360) + 360) % 360;
  const make = (nh: number, ns = s, nv = v) => {
    const rgb = hsbToRgb(wrapH(nh), Math.max(0, Math.min(100, ns)), Math.max(0, Math.min(100, nv)));
    return rgbToHex(rgb.r, rgb.g, rgb.b);
  };

  switch (scheme) {
    case 'complementary':
      return [make(h), make(h, s * 0.65, Math.min(100, v + 18)), make(h + 180), make(h + 180, s * 0.75, Math.max(15, v - 18))];
    case 'analogous':
      return [make(h - 30), make(h - 15), make(h), make(h + 15), make(h + 30)];
    case 'triadic':
      return [make(h), make(h + 120), make(h + 240), make(h + 120, s * 0.55, Math.min(100, v + 15))];
    case 'split-comp':
      return [make(h), make(h + 150), make(h + 210), make(h, s * 0.5, Math.min(100, v + 20))];
    case 'tetradic':
      return [make(h), make(h + 90), make(h + 180), make(h + 270)];
    case 'monochromatic':
      return [
        make(h, Math.min(100, s * 0.35), Math.min(100, Math.max(85, v + 30))),
        make(h, s * 0.7, Math.min(100, v + 14)),
        make(h, s, v),
        make(h, Math.min(100, s + 10), Math.max(25, v - 22)),
        make(h, Math.min(100, s + 12), Math.max(12, v - 42)),
      ];
  }
}

/**
 * Extracts `count` distinct dominant colors from an RGBA image buffer using
 * fast 4-bit quantized histogram bucketing + perceptual farthest-color selection.
 */
export function extractCanvasPalette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  count = 8,
): string[] {
  const totalPixels = width * height;
  const stride = Math.max(1, Math.floor(totalPixels / 12000));
  const buckets = new Map<number, { r: number; g: number; b: number; n: number }>();

  for (let p = 0; p < totalPixels; p += stride) {
    const o = p * 4;
    if (data[o + 3] < 120) continue;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const prev = buckets.get(key);
    if (prev) {
      prev.r += r;
      prev.g += g;
      prev.b += b;
      prev.n++;
    } else {
      buckets.set(key, { r, g, b, n: 1 });
    }
  }

  const sorted = Array.from(buckets.values())
    .sort((a, b) => b.n - a.n)
    .map((b) => ({
      r: Math.round(b.r / b.n),
      g: Math.round(b.g / b.n),
      b: Math.round(b.b / b.n),
      n: b.n,
    }));

  const picked: Array<{ r: number; g: number; b: number }> = [];
  for (const cand of sorted) {
    if (picked.length >= count) break;
    const tooClose = picked.some((p) => Math.hypot(p.r - cand.r, p.g - cand.g, p.b - cand.b) < 42);
    if (!tooClose) picked.push(cand);
  }
  // Fill remaining slots with lower distance threshold if artwork is monochromatic
  if (picked.length < count) {
    for (const cand of sorted) {
      if (picked.length >= count) break;
      const tooClose = picked.some((p) => Math.hypot(p.r - cand.r, p.g - cand.g, p.b - cand.b) < 16);
      if (!tooClose) picked.push(cand);
    }
  }
  return picked.map((c) => rgbToHex(c.r, c.g, c.b));
}

/* ─────────────────────────── 9. Warped Typography Renderer ─────────────────────────── */
export const TEXT_WARP_LABELS: Record<TextWarpStyle, string> = {
  none: 'None',
  arc: 'Arc',
  arch: 'Arch',
  wave: 'Wave',
  flag: 'Flag',
  bulge: 'Bulge',
  rise: 'Rise',
};

/**
 * Renders a single line of warped typography per-character along smooth parametric paths
 * (Arc, Arch, Wave, Flag, Bulge, Rise) with customizable bend strength (-100..100).
 */
export function drawWarpedTextLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  originX: number,
  originY: number,
  fontSize: number,
  align: 'left' | 'center' | 'right',
  letterSpacing: number,
  warpStyle: TextWarpStyle,
  warpBend = 35,
): void {
  if (!line || warpStyle === 'none' || Math.abs(warpBend) < 0.5) {
    ctx.fillText(line, originX, originY);
    return;
  }

  const chars = Array.from(line);
  const widths = chars.map((ch) => ctx.measureText(ch).width + letterSpacing);
  const totalW = Math.max(1, widths.reduce((a, b) => a + b, 0) - letterSpacing);
  const startX = align === 'center' ? originX - totalW / 2 : align === 'right' ? originX - totalW : originX;
  const bendNorm = Math.max(-1, Math.min(1, warpBend / 100));
  const amp = fontSize * 1.4 * bendNorm;

  ctx.save();
  ctx.textAlign = 'center';
  let cursor = 0;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = widths[i];
    const midX = cursor + (cw - letterSpacing) * 0.5;
    // Normalized position u in [-1, 1]
    const u = (midX / totalW) * 2 - 1;

    let dy = 0;
    let rot = 0;
    let scaleY = 1;

    if (warpStyle === 'arc') {
      dy = -(1 - u * u) * amp;
      rot = (2 * u * amp) / Math.max(fontSize, totalW * 0.55);
    } else if (warpStyle === 'arch') {
      dy = -(1 - u * u) * amp;
      rot = 0; // Arch keeps glyphs upright while elevating along a parabola
    } else if (warpStyle === 'wave') {
      dy = Math.sin(u * Math.PI) * amp * 0.75;
      rot = (Math.cos(u * Math.PI) * Math.PI * amp * 0.5) / Math.max(fontSize, totalW);
    } else if (warpStyle === 'flag') {
      dy = Math.sin(u * Math.PI) * amp * 0.85;
      rot = 0;
    } else if (warpStyle === 'bulge') {
      scaleY = Math.max(0.45, 1 + (1 - u * u) * bendNorm * 0.75);
      dy = -(scaleY - 1) * fontSize * 0.35;
    } else if (warpStyle === 'rise') {
      dy = -u * amp * 0.65;
      rot = 0;
    }

    ctx.save();
    ctx.translate(startX + midX, originY + dy);
    if (rot !== 0) ctx.rotate(rot);
    if (scaleY !== 1) ctx.scale(1, scaleY);
    ctx.fillText(ch, 0, 0);
    ctx.restore();

    cursor += cw;
  }

  ctx.restore();
}

/* ─────────────────────────── 10. Vector Boolean Path Operations ─────────────────────────── */
export type VectorBooleanOp = 'unite' | 'subtract' | 'intersect';

function ptInPolygon(px: number, py: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/**
 * Performs boolean Unite, Subtract, or Intersect on two VectorShapes by rasterizing
 * onto a compact local grid and tracing the exact resulting closed contour into an editable VectorShape path.
 */
export function combineVectorShapesBoolean(
  shapeA: VectorShape,
  shapeB: VectorShape,
  op: VectorBooleanOp,
): VectorShape | null {
  const polyA = sampleVectorShapePoints(shapeA, 28);
  const polyB = sampleVectorShapePoints(shapeB, 28);
  if (polyA.length < 3 || polyB.length < 3) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of [...polyA, ...polyB]) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  const spanX = Math.max(4, maxX - minX);
  const spanY = Math.max(4, maxY - minY);
  const gridW = Math.min(180, Math.max(36, Math.round(spanX / 2)));
  const gridH = Math.min(180, Math.max(36, Math.round(spanY / 2)));
  const pad = 2;
  const W = gridW + pad * 2;
  const H = gridH + pad * 2;
  const mask = new Uint8Array(W * H);

  let count = 0;
  for (let gy = 0; gy < gridH; gy++) {
    const wy = minY + ((gy + 0.5) / gridH) * spanY;
    for (let gx = 0; gx < gridW; gx++) {
      const wx = minX + ((gx + 0.5) / gridW) * spanX;
      const inA = ptInPolygon(wx, wy, polyA);
      const inB = ptInPolygon(wx, wy, polyB);
      const keep = op === 'unite' ? inA || inB : op === 'subtract' ? inA && !inB : inA && inB;
      if (keep) {
        mask[(gy + pad) * W + (gx + pad)] = 1;
        count++;
      }
    }
  }
  if (count < 4) return null;

  // Moore-Neighbor boundary trace for clean outer contour
  let sx = -1;
  let sy = -1;
  outer: for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (mask[y * W + x] === 1) {
        sx = x;
        sy = y;
        break outer;
      }
    }
  }
  if (sx < 0) return null;

  const dirs = [
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
  ];
  const contour: Array<{ x: number; y: number }> = [];
  let cx = sx;
  let cy = sy;
  let dir = 0;
  const maxSteps = W * H * 2;

  for (let step = 0; step < maxSteps; step++) {
    contour.push({
      x: minX + ((cx - pad) / gridW) * spanX,
      y: minY + ((cy - pad) / gridH) * spanY,
    });
    let found = false;
    const startDir = (dir + 5) % 8;
    for (let k = 0; k < 8; k++) {
      const d = (startDir + k) % 8;
      const nx = cx + dirs[d][0];
      const ny = cy + dirs[d][1];
      if (nx >= 0 && nx < W && ny >= 0 && ny < H && mask[ny * W + nx] === 1) {
        cx = nx;
        cy = ny;
        dir = d;
        found = true;
        break;
      }
    }
    if (!found || (cx === sx && cy === sy && step > 3)) break;
  }

  if (contour.length < 4) return null;
  // Subsample evenly to ~36 clean editable Bezier/polygon anchors
  const stride = Math.max(1, Math.floor(contour.length / 42));
  const anchors = [];
  let rMinX = Infinity;
  let rMinY = Infinity;
  let rMaxX = -Infinity;
  let rMaxY = -Infinity;
  for (let i = 0; i < contour.length; i += stride) {
    const pt = contour[i];
    anchors.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10 });
    if (pt.x < rMinX) rMinX = pt.x;
    if (pt.y < rMinY) rMinY = pt.y;
    if (pt.x > rMaxX) rMaxX = pt.x;
    if (pt.y > rMaxY) rMaxY = pt.y;
  }

  return {
    id: `bool_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    kind: 'path',
    x: rMinX,
    y: rMinY,
    width: Math.max(1, rMaxX - rMinX),
    height: Math.max(1, rMaxY - rMinY),
    fill: shapeA.fill,
    fillEnabled: shapeA.fillEnabled,
    stroke: shapeA.stroke,
    strokeWidth: shapeA.strokeWidth,
    cornerRadius: 0,
    sides: anchors.length,
    anchors,
    closed: true,
  };
}

/* ─────────────────────────── 11. Horizon Straighten Angle Solver ─────────────────────────── */
/**
 * Given a ruler line drawn along a crooked horizon (or vertical wall), computes the
 * smallest corrective rotation angle in degrees (`-45°..+45°`) to make it perfectly level.
 */
export function computeHorizonStraightenDeg(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  if (Math.hypot(dx, dy) < 2) return 0;
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  // Fold into [-45, 45] so near-horizontal aligns horizontally and near-vertical aligns vertically
  while (deg > 45) deg -= 90;
  while (deg < -45) deg += 90;
  return Number((-deg).toFixed(2));
}

/* ─────────────────────────── 12. Layer Comps Helpers ─────────────────────────── */
export function captureLayerComp(name: string, layers: Layer[]): LayerComp {
  const layerStates: LayerComp['layerStates'] = {};
  for (const l of layers) {
    layerStates[l.id] = {
      visible: l.visible,
      opacity: l.opacity,
      x: l.x,
      y: l.y,
    };
  }
  return {
    id: `comp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'Comp',
    createdAt: new Date().toISOString(),
    layerStates,
  };
}

export function applyLayerCompToLayers(layers: Layer[], comp: LayerComp): Layer[] {
  return layers.map((l) => {
    const st = comp.layerStates[l.id];
    if (!st) return l;
    return { ...l, visible: st.visible, opacity: st.opacity, x: st.x, y: st.y };
  });
}

/* ─────────────────────────── 13. Export Scale, Trim & Print Crop Marks ─────────────────────────── */
export interface ExportPrintOptions {
  scale: number; // 0.5 | 1 | 2 | 3
  trimTransparent: boolean;
  cropMarks: boolean;
  bleedPx: number;
}

export function renderExportWithScaleAndMarks(
  source: HTMLCanvasElement,
  opts: ExportPrintOptions,
): HTMLCanvasElement {
  let sx = 0;
  let sy = 0;
  let sw = source.width;
  let sh = source.height;

  if (opts.trimTransparent) {
    const sctx = source.getContext('2d', { willReadFrequently: true });
    if (sctx) {
      const d = sctx.getImageData(0, 0, source.width, source.height).data;
      let minX = source.width;
      let minY = source.height;
      let maxX = -1;
      let maxY = -1;
      for (let y = 0; y < source.height; y++) {
        for (let x = 0; x < source.width; x++) {
          if (d[(y * source.width + x) * 4 + 3] > 2) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX >= minX && maxY >= minY) {
        sx = minX;
        sy = minY;
        sw = maxX - minX + 1;
        sh = maxY - minY + 1;
      }
    }
  }

  const sc = Math.max(0.25, Math.min(4, opts.scale || 1));
  const scaledW = Math.max(1, Math.round(sw * sc));
  const scaledH = Math.max(1, Math.round(sh * sc));
  const margin = opts.cropMarks ? Math.max(24, Math.round((opts.bleedPx || 18) * sc) + 18) : 0;

  const out = document.createElement('canvas');
  out.width = scaledW + margin * 2;
  out.height = scaledH + margin * 2;
  const ctx = out.getContext('2d');
  if (!ctx) return source;

  if (opts.cropMarks) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, sx, sy, sw, sh, margin, margin, scaledW, scaledH);

  if (opts.cropMarks) {
    const markLen = Math.min(margin - 6, 18);
    const gap = 5;
    ctx.strokeStyle = '#111111';
    ctx.lineWidth = Math.max(1, sc);
    const drawCorner = (cx: number, cy: number, dx: number, dy: number) => {
      ctx.beginPath();
      ctx.moveTo(cx + dx * gap, cy);
      ctx.lineTo(cx + dx * (gap + markLen), cy);
      ctx.moveTo(cx, cy + dy * gap);
      ctx.lineTo(cx, cy + dy * (gap + markLen));
      ctx.stroke();
    };
    drawCorner(margin, margin, -1, -1);
    drawCorner(margin + scaledW, margin, 1, -1);
    drawCorner(margin, margin + scaledH, -1, 1);
    drawCorner(margin + scaledW, margin + scaledH, 1, 1);
  }

  return out;
}
