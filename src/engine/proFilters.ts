import type { LayerBlendIf, SelectionRegion } from '../types/editor';
import { hexToRgb } from './color';
import { computeMaskBounds, rasterizeSelectionToMask } from './selectionMask';

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Photoshop Image > Auto Tone:
 * Per-channel 0.5% percentile stretch for rich dynamic range.
 */
export function applyAutoTone(data: Uint8ClampedArray): Uint8ClampedArray {
  const histR = new Uint32Array(256);
  const histG = new Uint32Array(256);
  const histB = new Uint32Array(256);
  let opaqueCount = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    histR[data[i]]++;
    histG[data[i + 1]]++;
    histB[data[i + 2]]++;
    opaqueCount++;
  }
  if (opaqueCount === 0) return data;

  const clipCount = Math.max(1, Math.floor(opaqueCount * 0.005));
  const findRange = (hist: Uint32Array): [number, number] => {
    let acc = 0;
    let lo = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= clipCount) {
        lo = i;
        break;
      }
    }
    acc = 0;
    let hi = 255;
    for (let i = 255; i >= 0; i--) {
      acc += hist[i];
      if (acc >= clipCount) {
        hi = i;
        break;
      }
    }
    return hi > lo ? [lo, hi] : [0, 255];
  };

  const [rLo, rHi] = findRange(histR);
  const [gLo, gHi] = findRange(histG);
  const [bLo, bHi] = findRange(histB);

  const rScale = 255 / Math.max(1, rHi - rLo);
  const gScale = 255 / Math.max(1, gHi - gLo);
  const bScale = 255 / Math.max(1, bHi - bLo);

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = clamp255((data[i] - rLo) * rScale);
    data[i + 1] = clamp255((data[i + 1] - gLo) * gScale);
    data[i + 2] = clamp255((data[i + 2] - bLo) * bScale);
  }
  return data;
}

/**
 * Photoshop Image > Auto Color:
 * Neutralizes unwanted color cast (gray-world midtone neutralization + subtle contrast normalization).
 */
export function applyAutoColor(data: Uint8ClampedArray): Uint8ClampedArray {
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let cnt = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    sumR += data[i];
    sumG += data[i + 1];
    sumB += data[i + 2];
    cnt++;
  }
  if (cnt === 0) return data;
  const meanR = sumR / cnt;
  const meanG = sumG / cnt;
  const meanB = sumB / cnt;
  const avgGray = (meanR + meanG + meanB) / 3;
  const gainR = meanR > 1 ? Math.max(0.6, Math.min(1.6, avgGray / meanR)) : 1;
  const gainG = meanG > 1 ? Math.max(0.6, Math.min(1.6, avgGray / meanG)) : 1;
  const gainB = meanB > 1 ? Math.max(0.6, Math.min(1.6, avgGray / meanB)) : 1;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = clamp255(data[i] * gainR);
    data[i + 1] = clamp255(data[i + 1] * gainG);
    data[i + 2] = clamp255(data[i + 2] * gainB);
  }
  return data;
}

/**
 * Photoshop Image > Adjustments > Equalize:
 * Full luminance-preserving CDF histogram equalization.
 */
export function applyEqualize(data: Uint8ClampedArray): Uint8ClampedArray {
  const hist = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    const lum = Math.min(255, Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]));
    hist[lum]++;
    total++;
  }
  if (total === 0) return data;

  const lut = new Uint8Array(256);
  let cdf = 0;
  let cdfMin = 0;
  for (let i = 0; i < 256; i++) {
    cdf += hist[i];
    if (cdfMin === 0 && cdf > 0) cdfMin = cdf;
    const denom = Math.max(1, total - cdfMin);
    lut[i] = clamp255(((cdf - cdfMin) / denom) * 255);
  }

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = Math.max(1, 0.299 * r + 0.587 * g + 0.114 * b);
    const targetLum = lut[Math.min(255, Math.round(lum))];
    const ratio = targetLum / lum;
    data[i] = clamp255(r * ratio);
    data[i + 1] = clamp255(g * ratio);
    data[i + 2] = clamp255(b * ratio);
  }
  return data;
}

export interface BlackAndWhiteParams {
  reds: number; // -200..300 (default 40)
  yellows: number; // -200..300 (default 60)
  greens: number; // -200..300 (default 40)
  cyans: number; // -200..300 (default 60)
  blues: number; // -200..300 (default 20)
  magentas: number; // -200..300 (default 80)
}

/**
 * Photoshop Image > Adjustments > Black & White (6-Channel Hue-Weighted Luminance Mixer).
 */
export function applyBlackAndWhiteMixer(data: Uint8ClampedArray, p: BlackAndWhiteParams): Uint8ClampedArray {
  const wR = p.reds / 100;
  const wY = p.yellows / 100;
  const wG = p.greens / 100;
  const wC = p.cyans / 100;
  const wB = p.blues / 100;
  const wM = p.magentas / 100;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const mid = r + g + b - max - min;

    let primaryW = wR;
    let secondaryW = wY;

    if (r >= g && r >= b) {
      primaryW = wR;
      secondaryW = g >= b ? wY : wM;
    } else if (g >= r && g >= b) {
      primaryW = wG;
      secondaryW = r >= b ? wY : wC;
    } else {
      primaryW = wB;
      secondaryW = r >= g ? wM : wC;
    }

    const gray = clamp255(min + (mid - min) * secondaryW + (max - mid) * primaryW);
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
  }
  return data;
}

export interface ChannelMixerParams {
  redFromR: number; // -200..200
  redFromG: number;
  redFromB: number;
  greenFromR: number;
  greenFromG: number;
  greenFromB: number;
  blueFromR: number;
  blueFromG: number;
  blueFromB: number;
  monochrome: boolean;
}

/**
 * Photoshop Image > Adjustments > Channel Mixer (3x3 RGB Matrix + Monochrome mode).
 */
export function applyChannelMixer(data: Uint8ClampedArray, p: ChannelMixerParams): Uint8ClampedArray {
  const rr = p.redFromR / 100;
  const rg = p.redFromG / 100;
  const rb = p.redFromB / 100;
  const gr = p.greenFromR / 100;
  const gg = p.greenFromG / 100;
  const gb = p.greenFromB / 100;
  const br = p.blueFromR / 100;
  const bg = p.blueFromG / 100;
  const bb = p.blueFromB / 100;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (p.monochrome) {
      const m = clamp255(r * rr + g * rg + b * rb);
      data[i] = m;
      data[i + 1] = m;
      data[i + 2] = m;
    } else {
      data[i] = clamp255(r * rr + g * rg + b * rb);
      data[i + 1] = clamp255(r * gr + g * gg + b * gb);
      data[i + 2] = clamp255(r * br + g * bg + b * bb);
    }
  }
  return data;
}

export type SelectiveColorRange =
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
  range: SelectiveColorRange;
  cyan: number; // -100..100
  magenta: number; // -100..100
  yellow: number; // -100..100
  black: number; // -100..100
}

/**
 * Photoshop Image > Adjustments > Selective Color.
 */
export function applySelectiveColor(data: Uint8ClampedArray, p: SelectiveColorParams): Uint8ClampedArray {
  const dC = p.cyan / 100;
  const dM = p.magenta / 100;
  const dY = p.yellow / 100;
  const dK = p.black / 100;
  if (dC === 0 && dM === 0 && dY === 0 && dK === 0) return data;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const mid = r + g + b - max - min;

    let weight = 0;
    switch (p.range) {
      case 'reds':
        weight = max === r ? max - mid : 0;
        break;
      case 'greens':
        weight = max === g ? max - mid : 0;
        break;
      case 'blues':
        weight = max === b ? max - mid : 0;
        break;
      case 'yellows':
        weight = min === b ? mid - min : 0;
        break;
      case 'cyans':
        weight = min === r ? mid - min : 0;
        break;
      case 'magentas':
        weight = min === g ? mid - min : 0;
        break;
      case 'whites':
        weight = min > 0.5 ? (min - 0.5) * 2 : 0;
        break;
      case 'blacks':
        weight = max < 0.5 ? (0.5 - max) * 2 : 0;
        break;
      case 'neutrals':
        weight = 1 - Math.abs(max - 0.5) - Math.abs(min - 0.5);
        weight = Math.max(0, weight);
        break;
    }

    if (weight <= 0.001) continue;
    const kShift = dK * weight;
    const nextR = r - (dC * weight + kShift) * 0.65;
    const nextG = g - (dM * weight + kShift) * 0.65;
    const nextB = b - (dY * weight + kShift) * 0.65;

    data[i] = clamp255(nextR * 255);
    data[i + 1] = clamp255(nextG * 255);
    data[i + 2] = clamp255(nextB * 255);
  }
  return data;
}

export interface ShadowsHighlightsParams {
  shadows: number; // 0..100 (lift dark shadows)
  highlights: number; // 0..100 (recover bright highlights)
  midtoneContrast: number; // -50..50
}

/**
 * Photoshop Image > Adjustments > Shadows/Highlights Recovery.
 */
export function applyShadowsHighlights(data: Uint8ClampedArray, p: ShadowsHighlightsParams): Uint8ClampedArray {
  const sAmt = p.shadows / 100;
  const hAmt = p.highlights / 100;
  const mAmt = p.midtoneContrast / 100;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let r = data[i] / 255;
    let g = data[i + 1] / 255;
    let b = data[i + 2] / 255;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    const shadowWeight = Math.pow(1 - lum, 2.2);
    const highlightWeight = Math.pow(lum, 2.2);
    const lift = sAmt * shadowWeight * 0.55 - hAmt * highlightWeight * 0.52;

    r += lift;
    g += lift;
    b += lift;

    if (mAmt !== 0) {
      const midWeight = 4 * lum * (1 - lum);
      const factor = 1 + mAmt * 0.65 * midWeight;
      r = 0.5 + (r - 0.5) * factor;
      g = 0.5 + (g - 0.5) * factor;
      b = 0.5 + (b - 0.5) * factor;
    }

    data[i] = clamp255(r * 255);
    data[i + 1] = clamp255(g * 255);
    data[i + 2] = clamp255(b * 255);
  }
  return data;
}

/**
 * Photoshop Image > Adjustments > Match Color:
 * Transfers statistical color mean & variance from `sourceData` onto `targetData`.
 */
export function applyMatchColor(
  targetData: Uint8ClampedArray,
  sourceData: Uint8ClampedArray,
  opts: { luminance?: number; colorIntensity?: number; fade?: number } = {},
): Uint8ClampedArray {
  const lumGain = (opts.luminance ?? 100) / 100;
  const satGain = (opts.colorIntensity ?? 100) / 100;
  const blend = 1 - Math.max(0, Math.min(1, (opts.fade ?? 0) / 100));

  const stats = (arr: Uint8ClampedArray) => {
    let n = 0;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (let i = 0; i < arr.length; i += 4) {
      if (arr[i + 3] < 16) continue;
      sr += arr[i];
      sg += arr[i + 1];
      sb += arr[i + 2];
      n++;
    }
    if (n === 0) return { mr: 128, mg: 128, mb: 128, dr: 1, dg: 1, db: 1 };
    const mr = sr / n;
    const mg = sg / n;
    const mb = sb / n;
    let vr = 0;
    let vg = 0;
    let vb = 0;
    for (let i = 0; i < arr.length; i += 4) {
      if (arr[i + 3] < 16) continue;
      vr += (arr[i] - mr) ** 2;
      vg += (arr[i + 1] - mg) ** 2;
      vb += (arr[i + 2] - mb) ** 2;
    }
    return {
      mr,
      mg,
      mb,
      dr: Math.max(8, Math.sqrt(vr / n)),
      dg: Math.max(8, Math.sqrt(vg / n)),
      db: Math.max(8, Math.sqrt(vb / n)),
    };
  };

  const tS = stats(targetData);
  const sS = stats(sourceData);

  for (let i = 0; i < targetData.length; i += 4) {
    if (targetData[i + 3] === 0) continue;
    const r0 = targetData[i];
    const g0 = targetData[i + 1];
    const b0 = targetData[i + 2];

    let nr = ((r0 - tS.mr) * (sS.dr / tS.dr) * satGain + sS.mr) * lumGain;
    let ng = ((g0 - tS.mg) * (sS.dg / tS.dg) * satGain + sS.mg) * lumGain;
    let nb = ((b0 - tS.mb) * (sS.db / tS.db) * satGain + sS.mb) * lumGain;

    nr = r0 + (nr - r0) * blend;
    ng = g0 + (ng - g0) * blend;
    nb = b0 + (nb - b0) * blend;

    targetData[i] = clamp255(nr);
    targetData[i + 1] = clamp255(ng);
    targetData[i + 2] = clamp255(nb);
  }
  return targetData;
}

function sampleBilinear(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  sx: number,
  sy: number,
  out: Uint8ClampedArray,
  dstIdx: number,
): void {
  const cx = Math.max(0, Math.min(w - 1, sx));
  const cy = Math.max(0, Math.min(h - 1, sy));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  out[dstIdx] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
  out[dstIdx + 1] = Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11);
  out[dstIdx + 2] = Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11);
  out[dstIdx + 3] = Math.round(src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11);
}

/**
 * Filter > Distort > Spherize / Pinch (amount: -100 pinch .. +100 bulge).
 */
export function applyDistortSpherize(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
): Uint8ClampedArray {
  if (amount === 0) return data;
  const src = new Uint8ClampedArray(data);
  const cx = width / 2;
  const cy = height / 2;
  const rx = Math.max(1, width / 2);
  const ry = Math.max(1, height / 2);
  const k = Math.max(-1, Math.min(1, amount / 100));

  for (let y = 0; y < height; y++) {
    const ny = (y - cy) / ry;
    for (let x = 0; x < width; x++) {
      const nx = (x - cx) / rx;
      const r = Math.hypot(nx, ny);
      const dstIdx = (y * width + x) * 4;
      if (r >= 1 || r < 1e-5) continue;

      const warpedR =
        k > 0
          ? r * (1 - k) + ((2 / Math.PI) * Math.asin(r)) * k * 0.72 + Math.pow(r, 1 + k * 0.85) * (1 - 0.72) * k
          : Math.pow(r, 1 / (1 + Math.abs(k) * 1.4));
      const scale = warpedR / r;
      sampleBilinear(src, width, height, cx + nx * scale * rx, cy + ny * scale * ry, data, dstIdx);
    }
  }
  return data;
}

/**
 * Filter > Distort > Twirl (angleDeg: -720..720, radiusPct: 10..100).
 */
export function applyDistortTwirl(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  angleDeg: number,
  radiusPct = 85,
): Uint8ClampedArray {
  if (angleDeg === 0) return data;
  const src = new Uint8ClampedArray(data);
  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.max(1, (Math.min(width, height) / 2) * (Math.max(10, Math.min(100, radiusPct)) / 100));
  const maxRad = (angleDeg * Math.PI) / 180;

  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dist = Math.hypot(dx, dy);
      if (dist >= maxR || dist < 1e-5) continue;
      const factor = 1 - dist / maxR;
      const theta = Math.atan2(dy, dx) + maxRad * factor * factor;
      const sx = cx + Math.cos(theta) * dist;
      const sy = cy + Math.sin(theta) * dist;
      sampleBilinear(src, width, height, sx, sy, data, (y * width + x) * 4);
    }
  }
  return data;
}

/**
 * Filter > Distort > Wave (sinusoidal horizontal + vertical wave displacement).
 */
export function applyDistortWave(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amplitude: number,
  wavelength: number,
  phaseDeg = 0,
): Uint8ClampedArray {
  if (amplitude === 0) return data;
  const src = new Uint8ClampedArray(data);
  const wl = Math.max(8, wavelength);
  const freq = (Math.PI * 2) / wl;
  const phase = (phaseDeg * Math.PI) / 180;

  for (let y = 0; y < height; y++) {
    const shiftX = Math.sin(y * freq + phase) * amplitude;
    for (let x = 0; x < width; x++) {
      const shiftY = Math.cos(x * freq + phase) * amplitude * 0.5;
      sampleBilinear(src, width, height, x + shiftX, y + shiftY, data, (y * width + x) * 4);
    }
  }
  return data;
}

/**
 * Filter > Render > Clouds & Difference Clouds:
 * Seamless multi-octave value-noise fBm interpolated between Foreground and Background colors.
 */
export function renderProceduralClouds(
  width: number,
  height: number,
  fgHex: string,
  bgHex: string,
  seed = 1337,
  differenceMode = false,
  existingData?: Uint8ClampedArray,
): Uint8ClampedArray {
  const data = existingData ? new Uint8ClampedArray(existingData) : new Uint8ClampedArray(width * height * 4);
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  const hash = (ix: number, iy: number, s: number) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(s, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const smoothNoise = (x: number, y: number, s: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, s);
    const b = hash(ix + 1, iy, s);
    const c = hash(ix, iy + 1, s);
    const d = hash(ix + 1, iy + 1, s);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };

  const baseFreq = 5 / Math.max(64, Math.min(width, height));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let val = 0;
      let amp = 0.5;
      let freq = baseFreq;
      let norm = 0;
      for (let oct = 0; oct < 5; oct++) {
        val += smoothNoise(x * freq, y * freq, seed + oct * 97) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2.04;
      }
      const t = Math.max(0, Math.min(1, (val / norm - 0.18) / 0.64));
      const cr = Math.round(bg.r + (fg.r - bg.r) * t);
      const cg = Math.round(bg.g + (fg.g - bg.g) * t);
      const cb = Math.round(bg.b + (fg.b - bg.b) * t);
      const idx = (y * width + x) * 4;
      if (differenceMode) {
        data[idx] = Math.abs(data[idx] - cr);
        data[idx + 1] = Math.abs(data[idx + 1] - cg);
        data[idx + 2] = Math.abs(data[idx + 2] - cb);
        data[idx + 3] = Math.max(data[idx + 3], 255);
      } else {
        data[idx] = cr;
        data[idx + 1] = cg;
        data[idx + 2] = cb;
        data[idx + 3] = 255;
      }
    }
  }
  return data;
}

/**
 * Applies Photoshop Layer Blend If ("This Layer" dark/light luminance knockout with smooth split-slider feathering).
 */
export function applyBlendIfAlpha(data: Uint8ClampedArray, blendIf: LayerBlendIf): void {
  if (!blendIf.enabled) return;
  const bMin = Math.max(0, Math.min(255, blendIf.blackMin));
  const bMax = Math.max(bMin, Math.min(255, blendIf.blackMax));
  const wMax = Math.max(0, Math.min(255, blendIf.whiteMax));
  const wMin = Math.max(0, Math.min(wMax, blendIf.whiteMin));
  if (bMin === 0 && bMax === 0 && wMin === 255 && wMax === 255) return;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    let factor = 1;
    if (lum <= bMin && bMin > 0) {
      factor = 0;
    } else if (lum < bMax && bMax > bMin) {
      factor = Math.min(factor, (lum - bMin) / (bMax - bMin));
    }
    if (lum >= wMax && wMax < 255) {
      factor = 0;
    } else if (lum > wMin && wMax > wMin) {
      factor = Math.min(factor, (wMax - lum) / (wMax - wMin));
    }
    if (factor < 1) {
      data[i + 3] = Math.round(a * Math.max(0, factor));
    }
  }
}

/**
 * Select > Grow (contiguous expansion) & Select > Similar (global document match)
 * based on the average RGB color inside the current selection.
 */
export function computeGrowOrSimilarSelection(
  sel: SelectionRegion,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
  mode: 'grow' | 'similar',
): SelectionRegion | null {
  const base = rasterizeSelectionToMask(sel, width, height);
  const total = width * height;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let cnt = 0;
  for (let i = 0; i < total; i++) {
    if (base[i] >= 128) {
      const o = i * 4;
      sumR += rgba[o];
      sumG += rgba[o + 1];
      sumB += rgba[o + 2];
      cnt++;
    }
  }
  if (cnt === 0) return null;
  const avgR = sumR / cnt;
  const avgG = sumG / cnt;
  const avgB = sumB / cnt;
  const tolSq = Math.pow(Math.max(4, tolerance) * 1.8, 2);

  const out = new Uint8Array(base);
  const matches = (idx: number) => {
    const o = idx * 4;
    if (rgba[o + 3] < 16) return false;
    const dr = rgba[o] - avgR;
    const dg = rgba[o + 1] - avgG;
    const db = rgba[o + 2] - avgB;
    return dr * dr + dg * dg + db * db <= tolSq;
  };

  if (mode === 'similar') {
    for (let i = 0; i < total; i++) {
      if (out[i] < 128 && matches(i)) out[i] = 255;
    }
  } else {
    const visited = new Uint8Array(total);
    const stack = new Int32Array(total);
    let sp = 0;
    for (let i = 0; i < total; i++) {
      if (base[i] >= 128) {
        visited[i] = 1;
        stack[sp++] = i;
      }
    }
    const pushIf = (nIdx: number) => {
      if (visited[nIdx]) return;
      visited[nIdx] = 1;
      if (matches(nIdx)) {
        out[nIdx] = 255;
        stack[sp++] = nIdx;
      }
    };
    while (sp > 0) {
      const idx = stack[--sp];
      const x = idx % width;
      const y = (idx - x) / width;
      if (x > 0) pushIf(idx - 1);
      if (x + 1 < width) pushIf(idx + 1);
      if (y > 0) pushIf(idx - width);
      if (y + 1 < height) pushIf(idx + width);
    }
  }

  const bounds = computeMaskBounds(out, width, height);
  if (!bounds) return null;
  return {
    type: 'mask',
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    mask: out,
    maskWidth: width,
    maskHeight: height,
    inverted: false,
  };
}

/**
 * Ruler Measure Tool math: exact delta X, delta Y, Euclidean distance, angle, and horizon straighten correction!
 */
export function computeRulerMeasurement(x1: number, y1: number, x2: number, y2: number): {
  dx: number;
  dy: number;
  distance: number;
  angleDeg: number;
  straightenDeg: number;
} {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const distance = Math.hypot(dx, dy);
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  // Shortest rotation to make this line horizontal (0°/180°) or vertical (±90°)
  const mod90 = ((angleDeg % 90) + 90) % 90;
  const straightenDeg = mod90 > 45 ? 90 - mod90 : -mod90;
  return {
    dx: Math.round(dx * 10) / 10,
    dy: Math.round(dy * 10) / 10,
    distance: Math.round(distance * 10) / 10,
    angleDeg: Math.round(angleDeg * 10) / 10,
    straightenDeg: Math.round(straightenDeg * 10) / 10,
  };
}
