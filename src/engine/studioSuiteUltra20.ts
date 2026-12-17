/**
 * Shoal Studio Ultra 20 — 20 Pro Studio Engines (Photoshop / Procreate / Printmaking)
 *
 * Pure, deterministic, unit-testable pixel, selection, and analytics engines:
 *  1. Glitch / RGB Channel Split & Scanline Displacement
 *  2. Bloom & Dreamy Highlight Glow
 *  3. Analog Film Halation & Organic Grain
 *  4. Dehaze & Local Atmospheric Clarity
 *  5. Polar Coordinates (Rectangular <-> Polar / Tiny Planet)
 *  6. Kaleidoscope Radial Mirror Refraction
 *  7. Median Despeckle / Salt-and-Pepper Denoise
 *  8. Woodcut / Linocut Engraving Line Art
 *  9. Duotone / Tritone Print Ink Tonal Map
 * 10. Vibrance (Skin-Tone Safe Smart Saturation)
 * 11. Auto White Balance (Gray-World + Specular White Neutralizer)
 * 12. Luminosity Mask: Highlights Selection
 * 13. Luminosity Mask: Midtones Selection
 * 14. Luminosity Mask: Shadows Selection
 * 15. Document Color, Alpha Coverage & Dynamic Range Statistics
 * 16. Layer Color Tag Palette Metadata
 * 17. Center / Fit Layer Alignment Geometry Solver
 * 18. Invert Alpha Mask Helper
 */
import { hexToRgb } from './color';
import type { LayerColorTag } from '../types/editor';

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hash1(n: number): number {
  let x = (n | 0) * 374761393;
  x = (x ^ (x >>> 13)) * 1274126177;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

/* ─────────────────────────── 1. Glitch & RGB Channel Shift ─────────────────────────── */
export interface GlitchParams {
  rgbShift: number; // 0..40 px
  sliceAmount: number; // 0..100 %
  scanlines: number; // 0..100 %
  seed?: number;
}

export function applyGlitchFilter(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  params: GlitchParams,
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const shift = Math.max(0, Math.min(60, Math.round(params.rgbShift)));
  const sliceAmt = Math.max(0, Math.min(1, params.sliceAmount / 100));
  const scanAmt = Math.max(0, Math.min(1, params.scanlines / 100));
  const seed = params.seed ?? 42;

  const bandH = Math.max(3, Math.round(height / 36));
  for (let y = 0; y < height; y++) {
    const bandIdx = Math.floor(y / bandH);
    const hVal = hash1(bandIdx * 17 + seed);
    const trigger = hVal > 1 - sliceAmt * 0.55;
    const bandOffset = trigger ? Math.round((hash1(bandIdx * 31 + seed) * 2 - 1) * width * 0.14 * sliceAmt) : 0;
    const scanMul = scanAmt > 0 && y % 2 === 1 ? 1 - scanAmt * 0.32 : 1;

    for (let x = 0; x < width; x++) {
      const dstIdx = (y * width + x) * 4;
      if (src[dstIdx + 3] === 0) continue;

      const rx = Math.max(0, Math.min(width - 1, x + bandOffset + shift));
      const gx = Math.max(0, Math.min(width - 1, x + bandOffset));
      const bx = Math.max(0, Math.min(width - 1, x + bandOffset - shift));

      const rIdx = (y * width + rx) * 4;
      const gIdx = (y * width + gx) * 4;
      const bIdx = (y * width + bx) * 4;

      data[dstIdx] = clamp255(src[rIdx] * scanMul);
      data[dstIdx + 1] = clamp255(src[gIdx + 1] * scanMul);
      data[dstIdx + 2] = clamp255(src[bIdx + 2] * scanMul);
    }
  }
  return data;
}

/* ─────────────────────────── 2. Bloom & Dreamy Highlight Glow ─────────────────────────── */
export interface BloomParams {
  threshold: number; // 0..100 (highlight cutoff %)
  radius: number; // 1..28 px
  intensity: number; // 0..150 %
}

function boxBlurRGB(
  src: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array {
  const r = Math.max(1, Math.min(32, Math.round(radius)));
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const inv = 1 / (r * 2 + 1);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let k = -r; k <= r; k++) {
      const sx = Math.max(0, Math.min(width - 1, k));
      const o = (y * width + sx) * 3;
      sr += src[o];
      sg += src[o + 1];
      sb += src[o + 2];
    }
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 3;
      tmp[dst] = sr * inv;
      tmp[dst + 1] = sg * inv;
      tmp[dst + 2] = sb * inv;
      const remX = Math.max(0, x - r);
      const addX = Math.min(width - 1, x + r + 1);
      const rO = (y * width + remX) * 3;
      const aO = (y * width + addX) * 3;
      sr += src[aO] - src[rO];
      sg += src[aO + 1] - src[rO + 1];
      sb += src[aO + 2] - src[rO + 2];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let k = -r; k <= r; k++) {
      const sy = Math.max(0, Math.min(height - 1, k));
      const o = (sy * width + x) * 3;
      sr += tmp[o];
      sg += tmp[o + 1];
      sb += tmp[o + 2];
    }
    for (let y = 0; y < height; y++) {
      const dst = (y * width + x) * 3;
      out[dst] = sr * inv;
      out[dst + 1] = sg * inv;
      out[dst + 2] = sb * inv;
      const remY = Math.max(0, y - r);
      const addY = Math.min(height - 1, y + r + 1);
      const rO = (remY * width + x) * 3;
      const aO = (addY * width + x) * 3;
      sr += tmp[aO] - tmp[rO];
      sg += tmp[aO + 1] - tmp[rO + 1];
      sb += tmp[aO + 2] - tmp[rO + 2];
    }
  }
  return out;
}

export function applyBloomGlow(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  params: BloomParams,
): Uint8ClampedArray {
  const thresh = Math.max(0, Math.min(1, params.threshold / 100));
  const gain = Math.max(0, Math.min(2, params.intensity / 100));
  const bright = new Float32Array(width * height * 3);

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    const lum = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
    if (lum > thresh) {
      const w = (lum - thresh) / Math.max(0.01, 1 - thresh);
      bright[p * 3] = data[o] * w;
      bright[p * 3 + 1] = data[o + 1] * w;
      bright[p * 3 + 2] = data[o + 2] * w;
    }
  }

  const pass1 = boxBlurRGB(bright, width, height, Math.max(1, params.radius * 0.6));
  const glow = boxBlurRGB(pass1, width, height, Math.max(1, params.radius));

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    // Screen-style bloom composite prevents harsh highlight clipping
    for (let ch = 0; ch < 3; ch++) {
      const base = data[o + ch] / 255;
      const gVal = Math.min(1, (glow[p * 3 + ch] * gain) / 255);
      data[o + ch] = clamp255((1 - (1 - base) * (1 - gVal)) * 255);
    }
  }
  return data;
}

/* ─────────────────────────── 3. Analog Film Halation & Organic Grain ─────────────────────────── */
export interface FilmHalationParams {
  halation: number; // 0..100 %
  radius: number; // 2..20 px
  grain: number; // 0..60 %
}

export function applyFilmHalation(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  params: FilmHalationParams,
): Uint8ClampedArray {
  const halAmt = Math.max(0, Math.min(1.5, params.halation / 100));
  const grainAmt = Math.max(0, Math.min(1, params.grain / 100));
  const redSpec = new Float32Array(width * height * 3);

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    const lum = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
    if (lum > 0.72) {
      const excess = (lum - 0.72) / 0.28;
      // Classic Kodak red-orange emulsion reflection bleed
      redSpec[p * 3] = 255 * excess;
      redSpec[p * 3 + 1] = 88 * excess;
      redSpec[p * 3 + 2] = 22 * excess;
    }
  }

  const halo = boxBlurRGB(redSpec, width, height, Math.max(2, params.radius));

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    const noise = grainAmt > 0 ? (hash1(p * 19 + 137) - 0.5) * 54 * grainAmt : 0;
    data[o] = clamp255(data[o] + halo[p * 3] * halAmt * 0.75 + noise);
    data[o + 1] = clamp255(data[o + 1] + halo[p * 3 + 1] * halAmt * 0.55 + noise);
    data[o + 2] = clamp255(data[o + 2] + halo[p * 3 + 2] * halAmt * 0.35 + noise);
  }
  return data;
}

/* ─────────────────────────── 4. Dehaze & Local Atmospheric Clarity ─────────────────────────── */
export function applyDehazeClarity(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  dehaze = 45, // -50..100
  clarity = 30, // 0..100
): Uint8ClampedArray {
  const dh = Math.max(-0.5, Math.min(1, dehaze / 100));
  const cl = Math.max(0, Math.min(1, clarity / 100));

  // Estimate atmospheric airlight from brightest 2% pixels
  let airR = 235;
  let airG = 240;
  let airB = 248;
  let maxLum = 0;
  for (let i = 0; i < data.length; i += 16) {
    if (data[i + 3] < 200) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum > maxLum) {
      maxLum = lum;
      airR = Math.max(180, data[i]);
      airG = Math.max(180, data[i + 1]);
      airB = Math.max(180, data[i + 2]);
    }
  }

  // Optional local clarity via low-pass subtraction
  let blur: Float32Array | null = null;
  if (cl > 0.01) {
    const rgb = new Float32Array(width * height * 3);
    for (let p = 0; p < width * height; p++) {
      rgb[p * 3] = data[p * 4];
      rgb[p * 3 + 1] = data[p * 4 + 1];
      rgb[p * 3 + 2] = data[p * 4 + 2];
    }
    blur = boxBlurRGB(rgb, width, height, 6);
  }

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];

    // Dark channel transmission estimate
    const dark = Math.min(r / airR, g / airG, b / airB);
    const t = Math.max(0.28, Math.min(1.4, 1 - dh * 0.72 * dark));
    let nr = (r - airR * (1 - t)) / t;
    let ng = (g - airG * (1 - t)) / t;
    let nb = (b - airB * (1 - t)) / t;

    if (blur) {
      const detailR = r - blur[p * 3];
      const detailG = g - blur[p * 3 + 1];
      const detailB = b - blur[p * 3 + 2];
      nr += detailR * cl * 0.75;
      ng += detailG * cl * 0.75;
      nb += detailB * cl * 0.75;
    }

    data[o] = clamp255(nr);
    data[o + 1] = clamp255(ng);
    data[o + 2] = clamp255(nb);
  }
  return data;
}

/* ─────────────────────────── 5. Polar Coordinates (Tiny Planet / Unwrap) ─────────────────────────── */
export function applyPolarCoordinates(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mode: 'rect-to-polar' | 'polar-to-rect' = 'rect-to-polar',
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.min(cx, cy);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sx = 0;
      let sy = 0;
      if (mode === 'rect-to-polar') {
        const dx = x - cx;
        const dy = y - cy;
        const r = Math.hypot(dx, dy);
        let ang = Math.atan2(dy, dx) + Math.PI; // [0..2PI]
        if (ang >= Math.PI * 2) ang -= Math.PI * 2;
        sx = (ang / (Math.PI * 2)) * (width - 1);
        sy = Math.min(1, r / Math.max(1, maxR)) * (height - 1);
      } else {
        const ang = (x / Math.max(1, width - 1)) * Math.PI * 2 - Math.PI;
        const r = (y / Math.max(1, height - 1)) * maxR;
        sx = cx + Math.cos(ang) * r;
        sy = cy + Math.sin(ang) * r;
      }

      const ix = Math.max(0, Math.min(width - 1, Math.round(sx)));
      const iy = Math.max(0, Math.min(height - 1, Math.round(sy)));
      const sO = (iy * width + ix) * 4;
      const dO = (y * width + x) * 4;
      data[dO] = src[sO];
      data[dO + 1] = src[sO + 1];
      data[dO + 2] = src[sO + 2];
      data[dO + 3] = src[sO + 3];
    }
  }
  return data;
}

/* ─────────────────────────── 6. Kaleidoscope Mirror Refraction ─────────────────────────── */
export function applyKaleidoscope(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  segments = 8,
  angleOffsetDeg = 0,
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const segCount = Math.max(3, Math.min(24, Math.round(segments)));
  const sector = (Math.PI * 2) / segCount;
  const rotRad = (angleOffsetDeg * Math.PI) / 180;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy);
      let ang = Math.atan2(dy, dx) - rotRad;
      ang = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const slice = Math.floor(ang / sector);
      let local = ang - slice * sector;
      if (slice % 2 === 1) local = sector - local;
      const finalAng = local + rotRad;

      const sx = Math.max(0, Math.min(width - 1, Math.round(cx + Math.cos(finalAng) * r)));
      const sy = Math.max(0, Math.min(height - 1, Math.round(cy + Math.sin(finalAng) * r)));
      const sO = (sy * width + sx) * 4;
      const dO = (y * width + x) * 4;
      data[dO] = src[sO];
      data[dO + 1] = src[sO + 1];
      data[dO + 2] = src[sO + 2];
      data[dO + 3] = src[sO + 3];
    }
  }
  return data;
}

/* ─────────────────────────── 7. Median Despeckle / Denoise ─────────────────────────── */
export function applyMedianDespeckle(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 1, // 1 = 3x3, 2 = 5x5
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const r = Math.max(1, Math.min(3, Math.round(radius)));
  const maxWin = (r * 2 + 1) * (r * 2 + 1);
  const rBuf = new Uint8Array(maxWin);
  const gBuf = new Uint8Array(maxWin);
  const bBuf = new Uint8Array(maxWin);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dO = (y * width + x) * 4;
      if (src[dO + 3] === 0) continue;
      let count = 0;
      for (let dy = -r; dy <= r; dy++) {
        const py = Math.max(0, Math.min(height - 1, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const px = Math.max(0, Math.min(width - 1, x + dx));
          const o = (py * width + px) * 4;
          rBuf[count] = src[o];
          gBuf[count] = src[o + 1];
          bBuf[count] = src[o + 2];
          count++;
        }
      }
      const mid = count >> 1;
      rBuf.subarray(0, count).sort();
      gBuf.subarray(0, count).sort();
      bBuf.subarray(0, count).sort();
      data[dO] = rBuf[mid];
      data[dO + 1] = gBuf[mid];
      data[dO + 2] = bBuf[mid];
    }
  }
  return data;
}

/* ─────────────────────────── 8. Woodcut / Linocut Engraving ─────────────────────────── */
export function applyWoodcutEngraving(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  lineSpacing = 6,
  angleDeg = 25,
  contrast = 25,
): Uint8ClampedArray {
  const sp = Math.max(3, Math.min(18, lineSpacing));
  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const cMul = Math.pow((contrast + 100) / 100, 1.3);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (data[o + 3] === 0) continue;
      let lum = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
      lum = Math.max(0, Math.min(1, (lum - 0.5) * cMul + 0.5));
      const v = x * sinA + y * cosA;
      const u = x * cosA - y * sinA;
      // Subtle organic wood-grain wave modulation
      const wave = Math.sin(u * 0.04) * 1.4;
      const groove = Math.abs((((v + wave) / sp) % 1 + 1) % 1 - 0.5) * 2;
      const isPaper = lum > groove;
      // Archival cream paper + deep charcoal woodblock ink
      data[o] = isPaper ? 246 : 22;
      data[o + 1] = isPaper ? 241 : 20;
      data[dIdx(o, 2)] = isPaper ? 230 : 24;
    }
  }
  return data;
}

function dIdx(base: number, offset: number): number {
  return base + offset;
}

/* ─────────────────────────── 9. Duotone / Tritone Print Ink ─────────────────────────── */
export interface DuotonePreset {
  id: string;
  name: string;
  inkDark: string;
  inkLight: string;
}

export const DUOTONE_PRESETS: DuotonePreset[] = [
  { id: 'prussian-cream', name: 'Prussian Cyanotype', inkDark: '#0b2545', inkLight: '#f7f3e8' },
  { id: 'crimson-gold', name: 'Crimson & Gold', inkDark: '#5b0e2d', inkLight: '#ffd97d' },
  { id: 'emerald-ivory', name: 'Emerald Litho', inkDark: '#063b2b', inkLight: '#eef7e8' },
  { id: 'cobalt-coral', name: 'Cobalt & Coral', inkDark: '#162470', inkLight: '#ff9b85' },
  { id: 'sepia-rag', name: 'Warm Sepia Rag', inkDark: '#2c1810', inkLight: '#f5e6cc' },
  { id: 'plum-mint', name: 'Plum & Mint', inkDark: '#2d1247', inkLight: '#bbf7d0' },
];

export function applyDuotoneInk(
  data: Uint8ClampedArray,
  inkDarkHex: string,
  inkLightHex: string,
  contrast = 10,
): Uint8ClampedArray {
  const c0 = hexToRgb(inkDarkHex);
  const c1 = hexToRgb(inkLightHex);
  const gamma = Math.pow(2, -contrast / 100);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const rawLum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    const t = Math.max(0, Math.min(1, Math.pow(rawLum, gamma)));
    data[i] = clamp255(c0.r + (c1.r - c0.r) * t);
    data[i + 1] = clamp255(c0.g + (c1.g - c0.g) * t);
    data[i + 2] = clamp255(c0.b + (c1.b - c0.b) * t);
  }
  return data;
}

/* ─────────────────────────── 10. Vibrance (Skin-Safe Smart Saturation) ─────────────────────────── */
export function applyVibrance(
  data: Uint8ClampedArray,
  vibrance = 40, // -100..100
  saturation = 0, // -100..100
): Uint8ClampedArray {
  const vib = Math.max(-1, Math.min(1, vibrance / 100));
  const sat = Math.max(-1, Math.min(1, saturation / 100));

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const avg = (r + g + b) / 3;
    const currentSat = max > 0 ? (max - min) / max : 0;

    // Detect warm skin-tone range (R > G > B) and attenuate positive vibrance boost softly
    const isSkinLike = r > g && g > b && r - b > 15 && r > 80;
    const skinGuard = isSkinLike && vib > 0 ? 0.45 : 1.0;

    // Vibrance selectively boosts lower-saturation pixels far more than already-vivid pixels
    const amt = vib * (1 - currentSat) * skinGuard + sat;

    data[i] = clamp255(r + (r - avg) * amt);
    data[i + 1] = clamp255(g + (g - avg) * amt);
    data[i + 2] = clamp255(b + (b - avg) * amt);
  }
  return data;
}

/* ─────────────────────────── 11. Auto White Balance (Gray-World Neutralizer) ─────────────────────────── */
export function applyAutoWhiteBalance(data: Uint8ClampedArray, strength = 85): Uint8ClampedArray {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let count = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    sumR += data[i];
    sumG += data[i + 1];
    sumB += data[i + 2];
    count++;
  }
  if (count === 0) return data;

  const avgR = Math.max(1, sumR / count);
  const avgG = Math.max(1, sumG / count);
  const avgB = Math.max(1, sumB / count);
  const gray = (avgR + avgG + avgB) / 3;

  const mix = Math.max(0, Math.min(1, strength / 100));
  const gainR = 1 + (Math.max(0.55, Math.min(1.85, gray / avgR)) - 1) * mix;
  const gainG = 1 + (Math.max(0.55, Math.min(1.85, gray / avgG)) - 1) * mix;
  const gainB = 1 + (Math.max(0.55, Math.min(1.85, gray / avgB)) - 1) * mix;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = clamp255(data[i] * gainR);
    data[i + 1] = clamp255(data[i + 1] * gainG);
    data[i + 2] = clamp255(data[i + 2] * gainB);
  }
  return data;
}

/* ─────────────────────────── 12-14. Luminosity Mask Selection Engine ─────────────────────────── */
export type LuminosityRangeKind = 'highlights' | 'midtones' | 'shadows';

export function buildLuminositySelectionMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  range: LuminosityRangeKind,
): { mask: Uint8Array; bounds: { x: number; y: number; width: number; height: number } | null; pixelCount: number } {
  const mask = new Uint8Array(width * height);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let pixelCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const o = p * 4;
      if (data[o + 3] < 8) continue;
      const lum = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;

      let weight = 0;
      if (range === 'highlights') {
        weight = lum <= 0.55 ? 0 : Math.min(1, (lum - 0.55) / 0.35);
      } else if (range === 'shadows') {
        weight = lum >= 0.45 ? 0 : Math.min(1, (0.45 - lum) / 0.35);
      } else {
        // Midtones bell curve peaked at lum = 0.5
        const d = Math.abs(lum - 0.5);
        weight = d >= 0.38 ? 0 : 1 - d / 0.38;
      }

      const v = clamp255(weight * 255);
      if (v > 12) {
        mask[p] = v;
        pixelCount++;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  return {
    mask,
    bounds: maxX >= minX && maxY >= minY ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
    pixelCount,
  };
}

/* ─────────────────────────── 15. Document Color & Pixel Analytics ─────────────────────────── */
export interface DocumentPixelStats {
  totalPixels: number;
  opaquePixels: number;
  transparentPercent: number;
  approxUniqueColors: number;
  averageLuminance: number; // 0..255
  minLuminance: number;
  maxLuminance: number;
  estimatedRamMB: number;
}

export function computeDocumentPixelStats(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  layerCount = 1,
): DocumentPixelStats {
  const totalPixels = Math.max(1, width * height);
  const stride = Math.max(1, Math.floor(totalPixels / 50000));
  const colorBuckets = new Set<number>();
  let sampled = 0;
  let opaqueSampled = 0;
  let lumSum = 0;
  let minLum = 255;
  let maxLum = 0;

  for (let p = 0; p < totalPixels; p += stride) {
    const o = p * 4;
    sampled++;
    const a = data[o + 3];
    if (a > 12) {
      opaqueSampled++;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      // 5-bit quantized color key (~32k perceptual bins)
      colorBuckets.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lumSum += lum;
      if (lum < minLum) minLum = lum;
      if (lum > maxLum) maxLum = lum;
    }
  }

  const opaqueRatio = sampled > 0 ? opaqueSampled / sampled : 0;
  const opaquePixels = Math.round(totalPixels * opaqueRatio);
  const transparentPercent = Number(((1 - opaqueRatio) * 100).toFixed(1));
  const averageLuminance = opaqueSampled > 0 ? Math.round(lumSum / opaqueSampled) : 0;
  const estimatedRamMB = Number(((width * height * 4 * Math.max(1, layerCount + 1)) / (1024 * 1024)).toFixed(2));

  return {
    totalPixels,
    opaquePixels,
    transparentPercent,
    approxUniqueColors: colorBuckets.size,
    averageLuminance,
    minLuminance: opaqueSampled > 0 ? Math.round(minLum) : 0,
    maxLuminance: opaqueSampled > 0 ? Math.round(maxLum) : 0,
    estimatedRamMB,
  };
}

/* ─────────────────────────── 16. Layer Color Tag Palette ─────────────────────────── */
export const LAYER_COLOR_TAG_META: Record<LayerColorTag, { label: string; hex: string }> = {
  none: { label: 'None', hex: 'transparent' },
  red: { label: 'Red', hex: '#ef4444' },
  orange: { label: 'Orange', hex: '#f97316' },
  yellow: { label: 'Yellow', hex: '#eab308' },
  green: { label: 'Green', hex: '#22c55e' },
  blue: { label: 'Blue', hex: '#38bdf8' },
  violet: { label: 'Violet', hex: '#a855f7' },
  gray: { label: 'Gray', hex: '#94a3b8' },
};

export const LAYER_COLOR_TAG_ORDER: LayerColorTag[] = ['none', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'gray'];

export function nextLayerColorTag(current?: LayerColorTag): LayerColorTag {
  const idx = LAYER_COLOR_TAG_ORDER.indexOf(current || 'none');
  return LAYER_COLOR_TAG_ORDER[(idx + 1) % LAYER_COLOR_TAG_ORDER.length];
}

/* ─────────────────────────── 17. Center / Fit Layer Alignment Solver ─────────────────────────── */
export function computeLayerAlignmentPosition(
  docWidth: number,
  docHeight: number,
  layerWidth: number,
  layerHeight: number,
  currentX: number,
  currentY: number,
  mode: 'center-both' | 'center-h' | 'center-v',
): { x: number; y: number } {
  const cx = Math.round((docWidth - layerWidth) / 2);
  const cy = Math.round((docHeight - layerHeight) / 2);
  if (mode === 'center-h') return { x: cx, y: currentY };
  if (mode === 'center-v') return { x: currentX, y: cy };
  return { x: cx, y: cy };
}

/* ─────────────────────────── 18. Invert Layer Mask Alpha ─────────────────────────── */
export function invertAlphaChannelBuffer(data: Uint8ClampedArray): Uint8ClampedArray {
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 255;
    data[i + 1] = 255;
    data[i + 2] = 255;
    data[i + 3] = 255 - data[i + 3];
  }
  return data;
}
