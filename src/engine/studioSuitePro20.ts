/**
 * Shoal Studio Pro Suite — 20 Essential Studio & Procreate Engines
 *
 * Pure, deterministic, unit-tested algorithms for:
 *  1. Fade Last Filter / Stroke (Opacity + Blend Mode blending against pre-edit snapshot)
 *  2. Channel Mixer (3×3 RGB Matrix + Monochrome Film Presets)
 *  3. Selective Color (Per-hue-range CMYK sliders)
 *  4. Shadows / Highlights Recovery (Luminance-masked tonal rescue)
 *  5. Bloom / Orton Dream Glow (Procreate Bloom + photographic glow)
 *  6. Glitch / RGB Scanline Displacement (Procreate Glitch)
 *  7. Median Noise Reduction / Despeckle (Edge-preserving 3×3 / 5×5)
 *  8. Diffuse Glow / 35mm Cinema Halation
 *  9. Duotone / Tritone Print Mapping (Editorial 2-ink & 3-ink presets)
 * 10. Layer Matting (Defringe / Remove White Matte / Remove Black Matte)
 * 11. Layer Mask Operations (Invert, Reveal All, Hide All, Feather, Apply)
 * 12. Reveal All Canvas Bounds & Matte Frame Border Geometry
 * 13. 6-Way Layer Alignment (Canvas / Selection / Multi-layer)
 * 14. Snap Layers to Pixel Grid (Subpixel coordinate cleanup)
 * 15. Typographic Case Transforms (UPPER / lower / Title / Sentence)
 * 16. Luminosity Selection Masks (Highlights / Midtones / Shadows)
 * 17. Smooth Selection Mask (Gaussian/threshold edge smoothing)
 * 18. Document Statistics & Print / Ink Coverage Audit
 * 19. Configurable Canvas Grid Snapping
 * 20. Repeat Last Filter descriptor types
 */
import type { BlendMode, Layer } from '../types/editor';
import { hexToRgb } from './color';

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/* ─────────────────────────── 1. Fade Last Filter / Stroke ─────────────────────────── */
export type FadeBlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft-light' | 'luminosity' | 'color';

function blendChannel(base: number, top: number, mode: FadeBlendMode): number {
  const b = base / 255;
  const t = top / 255;
  switch (mode) {
    case 'multiply':
      return clamp255(b * t * 255);
    case 'screen':
      return clamp255((1 - (1 - b) * (1 - t)) * 255);
    case 'overlay':
      return clamp255((b < 0.5 ? 2 * b * t : 1 - 2 * (1 - b) * (1 - t)) * 255);
    case 'soft-light':
      return clamp255(((1 - 2 * t) * b * b + 2 * t * b) * 255);
    default:
      return top;
  }
}

export function fadeImageData(
  before: Uint8ClampedArray,
  after: Uint8ClampedArray,
  opacityPct: number,
  mode: FadeBlendMode = 'normal',
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(before.length);
  const alpha = Math.max(0, Math.min(1, opacityPct / 100));
  for (let i = 0; i < before.length; i += 4) {
    const br = before[i];
    const bg = before[i + 1];
    const bb = before[i + 2];
    const ba = before[i + 3];

    const ar = after[i];
    const ag = after[i + 1];
    const ab = after[i + 2];
    const aa = after[i + 3];

    let mr = ar;
    let mg = ag;
    let mb = ab;
    if (mode === 'luminosity') {
      const bLum = 0.299 * br + 0.587 * bg + 0.114 * bb;
      const aLum = 0.299 * ar + 0.587 * ag + 0.114 * ab;
      const diff = aLum - bLum;
      mr = clamp255(br + diff);
      mg = clamp255(bg + diff);
      mb = clamp255(bb + diff);
    } else if (mode === 'color') {
      const bLum = 0.299 * br + 0.587 * bg + 0.114 * bb;
      const aLum = 0.299 * ar + 0.587 * ag + 0.114 * ab;
      const diff = bLum - aLum;
      mr = clamp255(ar + diff);
      mg = clamp255(ag + diff);
      mb = clamp255(ab + diff);
    } else if (mode !== 'normal') {
      mr = blendChannel(br, ar, mode);
      mg = blendChannel(bg, ag, mode);
      mb = blendChannel(bb, ab, mode);
    }

    out[i] = clamp255(br + (mr - br) * alpha);
    out[i + 1] = clamp255(bg + (mg - bg) * alpha);
    out[i + 2] = clamp255(bb + (mb - bb) * alpha);
    out[i + 3] = clamp255(ba + (aa - ba) * alpha);
  }
  return out;
}

/* ─────────────────────────── 2. Channel Mixer ─────────────────────────── */
export interface ChannelMixerParams {
  monochrome: boolean;
  redInRed: number; // -200..200 (%)
  greenInRed: number;
  blueInRed: number;
  redInGreen: number;
  greenInGreen: number;
  blueInGreen: number;
  redInBlue: number;
  greenInBlue: number;
  blueInBlue: number;
  constant: number; // -100..100
}

export const CHANNEL_MIXER_PRESETS: Array<{ id: string; name: string; params: ChannelMixerParams }> = [
  {
    id: 'bw-red-filter',
    name: 'B&W Red Filter (Dramatic Sky)',
    params: {
      monochrome: true,
      redInRed: 100, greenInRed: 15, blueInRed: -15,
      redInGreen: 0, greenInGreen: 100, blueInGreen: 0,
      redInBlue: 0, greenInBlue: 0, blueInBlue: 100,
      constant: 0,
    },
  },
  {
    id: 'bw-infrared',
    name: 'B&W Infrared Foliage',
    params: {
      monochrome: true,
      redInRed: -40, greenInRed: 165, blueInRed: -25,
      redInGreen: 0, greenInGreen: 100, blueInGreen: 0,
      redInBlue: 0, greenInBlue: 0, blueInBlue: 100,
      constant: 0,
    },
  },
  {
    id: 'bw-portrait',
    name: 'B&W Portrait Skin Smooth',
    params: {
      monochrome: true,
      redInRed: 52, greenInRed: 40, blueInRed: 8,
      redInGreen: 0, greenInGreen: 100, blueInGreen: 0,
      redInBlue: 0, greenInBlue: 0, blueInBlue: 100,
      constant: 2,
    },
  },
  {
    id: 'teal-orange',
    name: 'Cinema Teal & Orange Swap',
    params: {
      monochrome: false,
      redInRed: 112, greenInRed: 12, blueInRed: -24,
      redInGreen: -6, greenInGreen: 102, blueInGreen: 4,
      redInBlue: -20, greenInBlue: 24, blueInBlue: 96,
      constant: 0,
    },
  },
];

export function applyChannelMixer(data: Uint8ClampedArray, params: ChannelMixerParams): Uint8ClampedArray {
  const cOff = (params.constant / 100) * 255;
  const rr = params.redInRed / 100;
  const gr = params.greenInRed / 100;
  const br = params.blueInRed / 100;
  const rg = params.redInGreen / 100;
  const gg = params.greenInGreen / 100;
  const bg = params.blueInGreen / 100;
  const rb = params.redInBlue / 100;
  const gb = params.greenInBlue / 100;
  const bb = params.blueInBlue / 100;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (params.monochrome) {
      const gray = clamp255(r * rr + g * gr + b * br + cOff);
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    } else {
      data[i] = clamp255(r * rr + g * gr + b * br + cOff);
      data[i + 1] = clamp255(r * rg + g * gg + b * bg + cOff);
      data[i + 2] = clamp255(r * rb + g * gb + b * bb + cOff);
    }
  }
  return data;
}

/* ─────────────────────────── 3. Selective Color ─────────────────────────── */
export type SelectiveColorTarget =
  | 'reds'
  | 'yellows'
  | 'greens'
  | 'cyans'
  | 'blues'
  | 'magentas'
  | 'whites'
  | 'neutrals'
  | 'blacks';

export interface SelectiveColorParams {
  target: SelectiveColorTarget;
  cyan: number; // -100..100
  magenta: number; // -100..100
  yellow: number; // -100..100
  black: number; // -100..100
}

export function applySelectiveColor(data: Uint8ClampedArray, params: SelectiveColorParams): Uint8ClampedArray {
  const dc = params.cyan / 100;
  const dm = params.magenta / 100;
  const dy = params.yellow / 100;
  const dk = params.black / 100;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const med = r + g + b - max - min;

    let weight = 0;
    switch (params.target) {
      case 'reds':
        weight = max === r ? max - med : 0;
        break;
      case 'greens':
        weight = max === g ? max - med : 0;
        break;
      case 'blues':
        weight = max === b ? max - med : 0;
        break;
      case 'cyans':
        weight = min === r ? med - min : 0;
        break;
      case 'magentas':
        weight = min === g ? med - min : 0;
        break;
      case 'yellows':
        weight = min === b ? med - min : 0;
        break;
      case 'whites':
        weight = min > 0.5 ? (min - 0.5) * 2 : 0;
        break;
      case 'blacks':
        weight = max < 0.5 ? (0.5 - max) * 2 : 0;
        break;
      case 'neutrals':
        weight = 1 - (Math.abs(max - 0.5) + Math.abs(min - 0.5));
        break;
    }

    if (weight <= 0.001) continue;
    // CMYK shifts translate inversely to RGB + black darkening
    const nr = r - weight * (dc * 0.45 + dk * 0.45);
    const ng = g - weight * (dm * 0.45 + dk * 0.45);
    const nb = b - weight * (dy * 0.45 + dk * 0.45);
    data[i] = clamp255(nr * 255);
    data[i + 1] = clamp255(ng * 255);
    data[i + 2] = clamp255(nb * 255);
  }
  return data;
}

/* ─────────────────────────── 4. Shadows / Highlights Recovery ─────────────────────────── */
export interface ShadowsHighlightsParams {
  shadowsAmount: number; // 0..100
  highlightsAmount: number; // 0..100
  tonalWidth: number; // 10..90
  colorCorrection: number; // -50..50
}

export function applyShadowsHighlights(
  data: Uint8ClampedArray,
  _width: number,
  _height: number,
  params: ShadowsHighlightsParams,
): Uint8ClampedArray {
  const sAmt = Math.max(0, Math.min(1, params.shadowsAmount / 100));
  const hAmt = Math.max(0, Math.min(1, params.highlightsAmount / 100));
  const widthExp = 1.2 + (100 - Math.max(10, Math.min(90, params.tonalWidth))) / 45;
  const satBoost = 1 + (params.colorCorrection / 100) * 0.6;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    const shadowW = Math.pow(Math.max(0, 1 - lum), widthExp) * sAmt;
    const highW = Math.pow(Math.max(0, lum), widthExp) * hAmt;

    const targetLum = Math.max(0, Math.min(1, lum + shadowW * 0.42 - highW * 0.38));
    const delta = targetLum - lum;
    let nr = r + delta;
    let ng = g + delta;
    let nb = b + delta;

    // Color saturation recovery in lifted shadows / recovered highlights
    if (satBoost !== 1 && (shadowW > 0.02 || highW > 0.02)) {
      const m = 0.299 * nr + 0.587 * ng + 0.114 * nb;
      const effSat = 1 + (satBoost - 1) * Math.min(1, shadowW + highW);
      nr = m + (nr - m) * effSat;
      ng = m + (ng - m) * effSat;
      nb = m + (nb - m) * effSat;
    }

    data[i] = clamp255(nr * 255);
    data[i + 1] = clamp255(ng * 255);
    data[i + 2] = clamp255(nb * 255);
  }
  return data;
}

/* ─────────────────────────── 5. Bloom / Orton Dream Glow (Procreate) ─────────────────────────── */
export interface BloomParams {
  threshold: number; // 0..100 (brightness cutoff)
  size: number; // 1..20 (blur spread)
  intensity: number; // 0..100
  burn: number; // 0..100 (warm highlight saturation burn)
}

function fastBoxBlurRGBA(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(1, Math.min(24, Math.round(radius)));
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const win = r * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let dx = -r; dx <= r; dx++) {
      const px = Math.max(0, Math.min(width - 1, dx));
      const o = (y * width + px) * 3;
      sr += src[o];
      sg += src[o + 1];
      sb += src[o + 2];
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 3;
      tmp[o] = sr / win;
      tmp[o + 1] = sg / win;
      tmp[o + 2] = sb / win;
      const left = Math.max(0, x - r);
      const right = Math.min(width - 1, x + r + 1);
      const lo = (y * width + left) * 3;
      const ro = (y * width + right) * 3;
      sr += src[ro] - src[lo];
      sg += src[ro + 1] - src[lo + 1];
      sb += src[ro + 2] - src[lo + 2];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let dy = -r; dy <= r; dy++) {
      const py = Math.max(0, Math.min(height - 1, dy));
      const o = (py * width + x) * 3;
      sr += tmp[o];
      sg += tmp[o + 1];
      sb += tmp[o + 2];
    }
    for (let y = 0; y < height; y++) {
      const o = (y * width + x) * 3;
      out[o] = sr / win;
      out[o + 1] = sg / win;
      out[o + 2] = sb / win;
      const top = Math.max(0, y - r);
      const bot = Math.min(height - 1, y + r + 1);
      const to = (top * width + x) * 3;
      const bo = (bot * width + x) * 3;
      sr += tmp[bo] - tmp[to];
      sg += tmp[bo + 1] - tmp[to + 1];
      sb += tmp[bo + 2] - tmp[to + 2];
    }
  }
  return out;
}

export function applyBloomOrtonGlow(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  params: BloomParams,
): Uint8ClampedArray {
  const thresh = (Math.max(0, Math.min(100, params.threshold)) / 100) * 255;
  const gain = Math.max(0, Math.min(2, params.intensity / 60));
  const burnAmt = Math.max(0, Math.min(1, params.burn / 100));
  const bright = new Float32Array(width * height * 3);

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    const lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    if (lum > thresh) {
      const factor = (lum - thresh) / Math.max(1, 255 - thresh);
      bright[p * 3] = data[o] * factor;
      bright[p * 3 + 1] = data[o + 1] * factor;
      bright[p * 3 + 2] = data[o + 2] * factor;
    }
  }

  const blur1 = fastBoxBlurRGBA(bright, width, height, params.size);
  const glow = fastBoxBlurRGBA(blur1, width, height, Math.max(1, Math.round(params.size * 0.7)));

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    const gr = glow[p * 3] * gain;
    const gg = glow[p * 3 + 1] * gain;
    const gb = glow[p * 3 + 2] * gain;
    // Screen + warm highlight burn
    const sr = 255 - ((255 - data[o]) * (255 - Math.min(255, gr))) / 255;
    const sg = 255 - ((255 - data[o + 1]) * (255 - Math.min(255, gg))) / 255;
    const sb = 255 - ((255 - data[o + 2]) * (255 - Math.min(255, gb))) / 255;
    data[o] = clamp255(sr + gr * burnAmt * 0.35);
    data[o + 1] = clamp255(sg + gg * burnAmt * 0.25);
    data[o + 2] = clamp255(sb + gb * burnAmt * 0.15);
  }
  return data;
}

/* ─────────────────────────── 6. Glitch / RGB Scanline (Procreate) ─────────────────────────── */
export interface GlitchParams {
  amount: number; // 0..100 (horizontal shift magnitude)
  sliceHeight: number; // 4..64 px
  rgbSplit: number; // 0..40 px
  scanlines: number; // 0..100 (%)
  seed?: number;
}

function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function applyGlitchDisplacement(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  params: GlitchParams,
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const maxShift = Math.round((params.amount / 100) * Math.max(8, width * 0.12));
  const sliceH = Math.max(3, Math.min(80, Math.round(params.sliceHeight)));
  const rgbOff = Math.round(params.rgbSplit);
  const scanAmt = Math.max(0, Math.min(0.65, (params.scanlines / 100) * 0.45));
  const seed = params.seed ?? 17;

  for (let y = 0; y < height; y++) {
    const band = Math.floor(y / sliceH);
    const rnd = hash1(band * 13.37 + seed);
    const active = rnd > 0.36;
    const shift = active ? Math.round((hash1(band * 91.1 + seed) * 2 - 1) * maxShift) : 0;
    const scanMul = y % 2 === 1 ? 1 - scanAmt : 1;

    for (let x = 0; x < width; x++) {
      const dstIdx = (y * width + x) * 4;
      const sxR = ((x + shift + rgbOff) % width + width) % width;
      const sxG = ((x + shift) % width + width) % width;
      const sxB = ((x + shift - rgbOff) % width + width) % width;

      const idxR = (y * width + sxR) * 4;
      const idxG = (y * width + sxG) * 4;
      const idxB = (y * width + sxB) * 4;

      data[dstIdx] = clamp255(src[idxR] * scanMul);
      data[dstIdx + 1] = clamp255(src[idxG + 1] * scanMul);
      data[dstIdx + 2] = clamp255(src[idxB + 2] * scanMul);
      data[dstIdx + 3] = src[idxG + 3];
    }
  }
  return data;
}

/* ─────────────────────────── 7. Median Noise Reduction / Despeckle ─────────────────────────── */
export function applyMedianNoiseReduction(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 1,
): Uint8ClampedArray {
  const r = Math.max(1, Math.min(2, Math.round(radius)));
  const src = new Uint8ClampedArray(data);
  const kSize = (r * 2 + 1) * (r * 2 + 1);
  const rs = new Uint8Array(kSize);
  const gs = new Uint8Array(kSize);
  const bs = new Uint8Array(kSize);
  const mid = kSize >> 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4;
      if (src[dst + 3] === 0) continue;
      let k = 0;
      for (let dy = -r; dy <= r; dy++) {
        const py = Math.max(0, Math.min(height - 1, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const px = Math.max(0, Math.min(width - 1, x + dx));
          const o = (py * width + px) * 4;
          rs[k] = src[o];
          gs[k] = src[o + 1];
          bs[k] = src[o + 2];
          k++;
        }
      }
      rs.sort();
      gs.sort();
      bs.sort();
      data[dst] = rs[mid];
      data[dst + 1] = gs[mid];
      data[dst + 2] = bs[mid];
    }
  }
  return data;
}

/* ─────────────────────────── 8. Diffuse Glow / 35mm Cinema Halation ─────────────────────────── */
export interface HalationParams {
  threshold: number; // 40..95
  radius: number; // 2..16
  strength: number; // 0..100
  warmthHex?: string; // default cinema red-orange '#ff4418'
}

export function applyDiffuseHalation(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  params: HalationParams,
): Uint8ClampedArray {
  const thresh = (Math.max(20, Math.min(98, params.threshold)) / 100) * 255;
  const tint = hexToRgb(params.warmthHex || '#ff4418');
  const strength = Math.max(0, Math.min(1.5, params.strength / 70));
  const mask = new Float32Array(width * height * 3);

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    const lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    if (lum > thresh) {
      const f = (lum - thresh) / Math.max(1, 255 - thresh);
      mask[p * 3] = tint.r * f;
      mask[p * 3 + 1] = tint.g * f;
      mask[p * 3 + 2] = tint.b * f;
    }
  }

  const halo = fastBoxBlurRGBA(mask, width, height, params.radius);
  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    // Halation subtly wraps around edges of highlights without overblowing pure white cores
    const lum = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
    const edgeWeight = Math.max(0.25, 1 - lum * 0.55) * strength;
    data[o] = clamp255(data[o] + halo[p * 3] * edgeWeight);
    data[o + 1] = clamp255(data[o + 1] + halo[p * 3 + 1] * edgeWeight);
    data[o + 2] = clamp255(data[o + 2] + halo[p * 3 + 2] * edgeWeight);
  }
  return data;
}

/* ─────────────────────────── 9. Duotone / Tritone Print Filter ─────────────────────────── */
export interface DuotonePreset {
  id: string;
  name: string;
  ink1: string;
  ink2: string;
  ink3?: string;
}

export const DUOTONE_PRESETS: DuotonePreset[] = [
  { id: 'noir-gold', name: 'Warm Noir + Ochre Gold', ink1: '#151218', ink2: '#d99b38', ink3: '#fff5df' },
  { id: 'indigo-coral', name: 'Deep Indigo + Risograph Coral', ink1: '#162044', ink2: '#f45d48', ink3: '#fff2ec' },
  { id: 'forest-cream', name: 'Botanical Forest + Cream', ink1: '#0e291e', ink2: '#559c72', ink3: '#f7f3e3' },
  { id: 'cyan-magenta', name: 'Editorial Cyan + Magenta', ink1: '#1a0f2e', ink2: '#00a8e8', ink3: '#ffe3f1' },
  { id: 'silver-selenium', name: 'Selenium Darkroom Print', ink1: '#18141c', ink2: '#7a7284', ink3: '#f4f2f7' },
];

export function applyDuotoneTritone(
  data: Uint8ClampedArray,
  ink1Hex: string,
  ink2Hex: string,
  ink3Hex?: string,
  contrast = 10,
): Uint8ClampedArray {
  const c1 = hexToRgb(ink1Hex);
  const c2 = hexToRgb(ink2Hex);
  const c3 = ink3Hex ? hexToRgb(ink3Hex) : null;
  const gamma = Math.pow(2, -contrast / 100);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const rawLum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
    const t = Math.max(0, Math.min(1, Math.pow(rawLum, gamma)));
    if (c3) {
      if (t < 0.5) {
        const u = t * 2;
        data[i] = clamp255(c1.r + (c2.r - c1.r) * u);
        data[i + 1] = clamp255(c1.g + (c2.g - c1.g) * u);
        data[i + 2] = clamp255(c1.b + (c2.b - c1.b) * u);
      } else {
        const u = (t - 0.5) * 2;
        data[i] = clamp255(c2.r + (c3.r - c2.r) * u);
        data[i + 1] = clamp255(c2.g + (c3.g - c2.g) * u);
        data[i + 2] = clamp255(c2.b + (c3.b - c2.b) * u);
      }
    } else {
      data[i] = clamp255(c1.r + (c2.r - c1.r) * t);
      data[i + 1] = clamp255(c1.g + (c2.g - c1.g) * t);
      data[i + 2] = clamp255(c1.b + (c2.b - c1.b) * t);
    }
  }
  return data;
}

/* ─────────────────────────── 10. Layer Matting (Defringe / Remove Matte) ─────────────────────────── */
export type LayerMattingMode = 'defringe' | 'remove-white-matte' | 'remove-black-matte';

export function applyLayerMatting(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  mode: LayerMattingMode,
): number {
  let fixed = 0;
  const src = new Uint8ClampedArray(data);

  if (mode === 'remove-white-matte' || mode === 'remove-black-matte') {
    const matte = mode === 'remove-white-matte' ? 255 : 0;
    for (let i = 0; i < data.length; i += 4) {
      const a = src[i + 3];
      if (a <= 2 || a >= 253) continue;
      const af = a / 255;
      // Un-premultiply color blended against white/black background matte
      data[i] = clamp255((src[i] - matte * (1 - af)) / af);
      data[i + 1] = clamp255((src[i + 1] - matte * (1 - af)) / af);
      data[i + 2] = clamp255((src[i + 2] - matte * (1 - af)) / af);
      fixed++;
    }
    return fixed;
  }

  // Defringe: replace semi-transparent edge pixel RGB with average of nearby fully opaque interior pixels
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = src[i + 3];
      if (a <= 2 || a >= 245) continue;
      let sR = 0;
      let sG = 0;
      let sB = 0;
      let cnt = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const py = y + dy;
        if (py < 0 || py >= height) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const px = x + dx;
          if (px < 0 || px >= width) continue;
          const o = (py * width + px) * 4;
          if (src[o + 3] >= 245) {
            sR += src[o];
            sG += src[o + 1];
            sB += src[o + 2];
            cnt++;
          }
        }
      }
      if (cnt > 0) {
        data[i] = clamp255(sR / cnt);
        data[i + 1] = clamp255(sG / cnt);
        data[i + 2] = clamp255(sB / cnt);
        fixed++;
      }
    }
  }
  return fixed;
}

/* ─────────────────────────── 11. Layer Mask Pixel Operations ─────────────────────────── */
export type LayerMaskOp = 'invert' | 'reveal-all' | 'hide-all' | 'apply-to-layer';

export function applyLayerMaskPixels(
  maskData: Uint8ClampedArray,
  op: LayerMaskOp,
  layerData?: Uint8ClampedArray,
): void {
  if (op === 'invert') {
    for (let i = 0; i < maskData.length; i += 4) {
      const v = 255 - maskData[i];
      maskData[i] = v;
      maskData[i + 1] = v;
      maskData[i + 2] = v;
      maskData[i + 3] = 255;
    }
  } else if (op === 'reveal-all') {
    for (let i = 0; i < maskData.length; i += 4) {
      maskData[i] = 255;
      maskData[i + 1] = 255;
      maskData[i + 2] = 255;
      maskData[i + 3] = 255;
    }
  } else if (op === 'hide-all') {
    for (let i = 0; i < maskData.length; i += 4) {
      maskData[i] = 0;
      maskData[i + 1] = 0;
      maskData[i + 2] = 0;
      maskData[i + 3] = 255;
    }
  } else if (op === 'apply-to-layer' && layerData) {
    const len = Math.min(maskData.length, layerData.length);
    for (let i = 0; i < len; i += 4) {
      const lum = (0.299 * maskData[i] + 0.587 * maskData[i + 1] + 0.114 * maskData[i + 2]) / 255;
      const mAlpha = (maskData[i + 3] / 255) * lum;
      layerData[i + 3] = clamp255(layerData[i + 3] * mAlpha);
    }
  }
}

/* ─────────────────────────── 12. Reveal All Canvas Bounds ─────────────────────────── */
export function computeRevealAllBounds(
  docWidth: number,
  docHeight: number,
  layers: Array<{ x: number; y: number; width: number; height: number; visible?: boolean }>,
): { offsetX: number; offsetY: number; width: number; height: number; changed: boolean } {
  let minX = 0;
  let minY = 0;
  let maxX = docWidth;
  let maxY = docHeight;
  for (const l of layers) {
    if (l.visible === false) continue;
    if (l.x < minX) minX = Math.floor(l.x);
    if (l.y < minY) minY = Math.floor(l.y);
    if (l.x + l.width > maxX) maxX = Math.ceil(l.x + l.width);
    if (l.y + l.height > maxY) maxY = Math.ceil(l.y + l.height);
  }
  const offsetX = -minX;
  const offsetY = -minY;
  const width = Math.max(1, maxX - minX);
  const height = Math.max(1, maxY - minY);
  return {
    offsetX,
    offsetY,
    width,
    height,
    changed: offsetX !== 0 || offsetY !== 0 || width !== docWidth || height !== docHeight,
  };
}

/* ─────────────────────────── 13. 6-Way Layer Alignment ─────────────────────────── */
export type LayerAlignmentKind = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom';

export function computeLayerAlignments(
  items: Array<{ id: string; x: number; y: number; width: number; height: number }>,
  bounds: { x: number; y: number; width: number; height: number },
  alignment: LayerAlignmentKind,
): Array<{ id: string; x: number; y: number }> {
  return items.map((item) => {
    let nx = item.x;
    let ny = item.y;
    switch (alignment) {
      case 'left':
        nx = Math.round(bounds.x);
        break;
      case 'center-x':
        nx = Math.round(bounds.x + (bounds.width - item.width) / 2);
        break;
      case 'right':
        nx = Math.round(bounds.x + bounds.width - item.width);
        break;
      case 'top':
        ny = Math.round(bounds.y);
        break;
      case 'center-y':
        ny = Math.round(bounds.y + (bounds.height - item.height) / 2);
        break;
      case 'bottom':
        ny = Math.round(bounds.y + bounds.height - item.height);
        break;
    }
    return { id: item.id, x: nx, y: ny };
  });
}

/* ─────────────────────────── 14. Snap Layers to Pixel Grid ─────────────────────────── */
export function snapLayerCoordsToPixelGrid<T extends { x: number; y: number }>(layers: T[]): T[] {
  return layers.map((l) => ({ ...l, x: Math.round(l.x), y: Math.round(l.y) }));
}

/* ─────────────────────────── 15. Typographic Case Transforms ─────────────────────────── */
export type TextCaseMode = 'upper' | 'lower' | 'title' | 'sentence';

export function transformTextCase(text: string, mode: TextCaseMode): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text
        .toLowerCase()
        .replace(/\b([a-z])/g, (m) => m.toUpperCase());
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, (m) => m.toUpperCase());
  }
}

/* ─────────────────────────── 16. Luminosity Selection Masks ─────────────────────────── */
export type LuminosityBand = 'highlights' | 'midtones' | 'shadows';

export function buildLuminositySelectionMask(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  band: LuminosityBand,
): Uint8Array {
  const mask = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (rgba[o + 3] < 8) continue;
    const lum = (0.299 * rgba[o] + 0.587 * rgba[o + 1] + 0.114 * rgba[o + 2]) / 255;
    let w = 0;
    if (band === 'highlights') {
      w = lum > 0.5 ? (lum - 0.5) * 2 : 0;
    } else if (band === 'shadows') {
      w = lum < 0.5 ? (0.5 - lum) * 2 : 0;
    } else {
      w = Math.max(0, 1 - Math.abs(lum - 0.5) * 2.4);
    }
    mask[p] = clamp255(w * 255);
  }
  return mask;
}

/* ─────────────────────────── 17. Smooth Selection Mask ─────────────────────────── */
export function smoothAlphaSelectionMask(
  mask: Uint8Array,
  width: number,
  height: number,
  radius = 2,
): Uint8Array {
  const r = Math.max(1, Math.min(8, Math.round(radius)));
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = -r; dy <= r; dy++) {
        const py = y + dy;
        if (py < 0 || py >= height) continue;
        for (let dx = -r; dx <= r; dx++) {
          const px = x + dx;
          if (px < 0 || px >= width) continue;
          sum += mask[py * width + px];
          cnt++;
        }
      }
      const avg = sum / Math.max(1, cnt);
      out[y * width + x] = avg >= 127 ? 255 : avg >= 64 ? clamp255((avg - 64) * 4) : 0;
    }
  }
  return out;
}

/* ─────────────────────────── 18. Document Statistics & Print Audit ─────────────────────────── */
export interface DocumentPrintAudit {
  widthPx: number;
  heightPx: number;
  dpi: number;
  widthInches: number;
  heightInches: number;
  widthCm: number;
  heightCm: number;
  megapixels: number;
  totalLayers: number;
  visibleLayers: number;
  byType: Record<string, number>;
  estimatedRamMb: number;
  opaqueCoveragePct: number;
  outOfCmykGamutPct: number;
  peakInkCoveragePct: number;
}

export function computeDocumentPrintAudit(
  docWidth: number,
  docHeight: number,
  dpi: number,
  layers: Array<Pick<Layer, 'type' | 'visible' | 'width' | 'height' | 'maskCanvas'>>,
  compositeRgba?: Uint8ClampedArray | null,
): DocumentPrintAudit {
  const safeDpi = Math.max(36, dpi || 300);
  const byType: Record<string, number> = { raster: 0, vector: 0, text: 0, adjustment: 0, group: 0 };
  let ramBytes = docWidth * docHeight * 4; // composite buffer
  let visibleLayers = 0;

  for (const l of layers) {
    byType[l.type] = (byType[l.type] || 0) + 1;
    if (l.visible) visibleLayers++;
    if (l.type === 'raster') {
      ramBytes += Math.max(1, l.width) * Math.max(1, l.height) * 4;
    }
    if (l.maskCanvas) {
      ramBytes += docWidth * docHeight * 4;
    }
  }

  let opaqueCount = 0;
  let sampledCount = 0;
  let outOfGamut = 0;
  let maxInk = 0;

  if (compositeRgba && compositeRgba.length >= 4) {
    const totalPx = Math.floor(compositeRgba.length / 4);
    const stride = Math.max(1, Math.floor(totalPx / 16000));
    for (let p = 0; p < totalPx; p += stride) {
      const o = p * 4;
      sampledCount++;
      const a = compositeRgba[o + 3];
      if (a > 8) {
        opaqueCount++;
        const r = compositeRgba[o] / 255;
        const g = compositeRgba[o + 1] / 255;
        const b = compositeRgba[o + 2] / 255;
        const k = 1 - Math.max(r, g, b);
        const denom = Math.max(0.001, 1 - k);
        const c = (1 - r - k) / denom;
        const m = (1 - g - k) / denom;
        const y = (1 - b - k) / denom;
        const inkPct = (c + m + y + k) * 100;
        if (inkPct > maxInk) maxInk = inkPct;
        // Highly saturated electric greens/cyans/magentas warn CMYK gamut clipping
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
        if (sat > 0.85 && maxC > 0.78 && (g > 0.75 || b > 0.82)) {
          outOfGamut++;
        }
      }
    }
  }

  const widthInches = Number((docWidth / safeDpi).toFixed(2));
  const heightInches = Number((docHeight / safeDpi).toFixed(2));
  return {
    widthPx: docWidth,
    heightPx: docHeight,
    dpi: safeDpi,
    widthInches,
    heightInches,
    widthCm: Number((widthInches * 2.54).toFixed(2)),
    heightCm: Number((heightInches * 2.54).toFixed(2)),
    megapixels: Number(((docWidth * docHeight) / 1_000_000).toFixed(2)),
    totalLayers: layers.length,
    visibleLayers,
    byType,
    estimatedRamMb: Number((ramBytes / (1024 * 1024)).toFixed(1)),
    opaqueCoveragePct: sampledCount > 0 ? Number(((opaqueCount / sampledCount) * 100).toFixed(1)) : 0,
    outOfCmykGamutPct: opaqueCount > 0 ? Number(((outOfGamut / opaqueCount) * 100).toFixed(1)) : 0,
    peakInkCoveragePct: Math.min(400, Math.round(maxInk)),
  };
}

/* ─────────────────────────── 19. Configurable Grid Snapping ─────────────────────────── */
export function snapPointToCanvasGrid(
  x: number,
  y: number,
  gridSizePx: number,
  subdivisions = 1,
): { x: number; y: number } {
  const step = Math.max(2, gridSizePx / Math.max(1, subdivisions));
  return {
    x: Math.round(x / step) * step,
    y: Math.round(y / step) * step,
  };
}

/* ─────────────────────────── 20. Repeat Last Filter Descriptor ─────────────────────────── */
export interface LastFilterRecord {
  label: string;
  kind: 'quick' | 'dialog';
  filterType: string;
  params?: Record<string, unknown>;
}

export interface FadeSessionSnapshot {
  layerId: string;
  label: string;
  beforeDataUrl: string;
  blendMode: BlendMode;
}
