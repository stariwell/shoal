/**
 * Shoal Camera Raw Engine
 * Pure RGBA pixel pipeline modeled after Adobe Camera Raw:
 * White Balance (Temp/Tint), Light (Exposure EV, Contrast, Highlights, Shadows, Whites, Blacks),
 * Presence (Texture, Clarity, Dehaze, Vibrance, Saturation),
 * Color Grading (Split Toning Shadows/Highlights),
 * Detail & Effects (Sharpening, Noise Reduction, Vignette, Film Grain).
 */

export interface CameraRawParams {
  // White Balance
  temperature: number; // -100..100
  tint: number; // -100..100
  // Light
  exposure: number; // -4..4 EV
  contrast: number; // -100..100
  highlights: number; // -100..100
  shadows: number; // -100..100
  whites: number; // -100..100
  blacks: number; // -100..100
  // Presence
  texture: number; // -100..100
  clarity: number; // -100..100
  dehaze: number; // -100..100
  vibrance: number; // -100..100
  saturation: number; // -100..100
  // Color Grading (Split Toning)
  shadowHue: number; // 0..360
  shadowSat: number; // 0..100
  highlightHue: number; // 0..360
  highlightSat: number; // 0..100
  // Detail & Effects
  sharpening: number; // 0..100
  noiseReduction: number; // 0..100
  vignette: number; // -100..100 (negative darkens edges, positive brightens)
  grain: number; // 0..100
}

export const DEFAULT_CAMERA_RAW_PARAMS: CameraRawParams = {
  temperature: 0,
  tint: 0,
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  texture: 0,
  clarity: 0,
  dehaze: 0,
  vibrance: 0,
  saturation: 0,
  shadowHue: 210,
  shadowSat: 0,
  highlightHue: 42,
  highlightSat: 0,
  sharpening: 0,
  noiseReduction: 0,
  vignette: 0,
  grain: 0,
};

export interface CameraRawPreset {
  id: string;
  name: string;
  category: 'Studio' | 'Film' | 'Cinematic' | 'Monochrome';
  params: Partial<CameraRawParams>;
}

export const CAMERA_RAW_PRESETS: CameraRawPreset[] = [
  {
    id: 'reset',
    name: 'Reset Neutral',
    category: 'Studio',
    params: { ...DEFAULT_CAMERA_RAW_PARAMS },
  },
  {
    id: 'shoal-coastal',
    name: 'Shoal Coastal',
    category: 'Studio',
    params: {
      temperature: -8,
      tint: 4,
      exposure: 0.15,
      contrast: 16,
      highlights: -22,
      shadows: 26,
      whites: 10,
      blacks: -6,
      clarity: 18,
      dehaze: 14,
      vibrance: 22,
      shadowHue: 196,
      shadowSat: 16,
      highlightHue: 44,
      highlightSat: 8,
      sharpening: 18,
    },
  },
  {
    id: 'teal-orange',
    name: 'Teal & Orange Cinema',
    category: 'Cinematic',
    params: {
      temperature: 14,
      tint: -4,
      contrast: 24,
      highlights: -28,
      shadows: 18,
      blacks: -12,
      clarity: 22,
      dehaze: 12,
      vibrance: 18,
      saturation: -6,
      shadowHue: 195,
      shadowSat: 38,
      highlightHue: 34,
      highlightSat: 30,
      vignette: -26,
    },
  },
  {
    id: 'portra-400',
    name: 'Portra 400 Warm',
    category: 'Film',
    params: {
      temperature: 16,
      tint: 6,
      exposure: 0.2,
      contrast: -6,
      highlights: -18,
      shadows: 30,
      blacks: 12,
      texture: -6,
      vibrance: 14,
      saturation: -8,
      shadowHue: 45,
      shadowSat: 10,
      highlightHue: 38,
      highlightSat: 18,
      grain: 22,
    },
  },
  {
    id: 'velvia-vivid',
    name: 'Velvia Vivid Landscape',
    category: 'Film',
    params: {
      contrast: 28,
      highlights: -14,
      shadows: 12,
      whites: 16,
      blacks: -18,
      clarity: 26,
      dehaze: 22,
      vibrance: 42,
      saturation: 18,
      sharpening: 24,
    },
  },
  {
    id: 'editorial-matte',
    name: 'Editorial Matte',
    category: 'Cinematic',
    params: {
      temperature: 6,
      contrast: -12,
      highlights: -30,
      shadows: 24,
      blacks: 28,
      clarity: 10,
      vibrance: -10,
      saturation: -18,
      shadowHue: 220,
      shadowSat: 12,
      vignette: -18,
      grain: 14,
    },
  },
  {
    id: 'noir-mono',
    name: 'Silver Noir B&W',
    category: 'Monochrome',
    params: {
      contrast: 42,
      highlights: 12,
      shadows: -16,
      whites: 20,
      blacks: -24,
      texture: 18,
      clarity: 36,
      dehaze: 18,
      saturation: -100,
      vignette: -34,
      grain: 26,
      sharpening: 22,
    },
  },
];

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hslToRgbUnit(hDeg: number): [number, number, number] {
  const h = (((hDeg % 360) + 360) % 360) / 60;
  const x = 1 - Math.abs((h % 2) - 1);
  if (h < 1) return [1, x, 0];
  if (h < 2) return [x, 1, 0];
  if (h < 3) return [0, 1, x];
  if (h < 4) return [0, x, 1];
  if (h < 5) return [x, 0, 1];
  return [1, 0, x];
}

/**
 * Fast separable box blur on single-channel Float32Array (luminance).
 */
function boxBlurLuma(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(1, Math.min(24, Math.round(radius)));
  const temp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const inv = 1 / (r * 2 + 1);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = src[row] * (r + 1);
    for (let x = 1; x <= r; x++) {
      sum += src[row + Math.min(width - 1, x)];
    }
    for (let x = 0; x < width; x++) {
      temp[row + x] = sum * inv;
      const addIdx = Math.min(width - 1, x + r + 1);
      const subIdx = Math.max(0, x - r);
      sum += src[row + addIdx] - src[row + subIdx];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = temp[x] * (r + 1);
    for (let y = 1; y <= r; y++) {
      sum += temp[Math.min(height - 1, y) * width + x];
    }
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum * inv;
      const addY = Math.min(height - 1, y + r + 1);
      const subY = Math.max(0, y - r);
      sum += temp[addY * width + x] - temp[subY * width + x];
    }
  }

  return dst;
}

/**
 * Computes Adobe Camera Raw-style Auto Tone & White Balance parameters from RGBA data.
 */
export function computeAutoCameraRaw(data: Uint8ClampedArray): CameraRawParams {
  const hist = new Uint32Array(256);
  let total = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b));
    hist[lum]++;
    sumR += r;
    sumG += g;
    sumB += b;
    total++;
  }

  if (total === 0) return { ...DEFAULT_CAMERA_RAW_PARAMS };

  const findPercentile = (p: number): number => {
    const target = total * p;
    let acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i];
      if (acc >= target) return i;
    }
    return 255;
  };

  const p02 = findPercentile(0.02);
  const p50 = findPercentile(0.5);
  const p98 = findPercentile(0.98);

  const avgR = sumR / total;
  const avgG = sumG / total;
  const avgB = sumB / total;
  const avgAll = (avgR + avgG + avgB) / 3 || 1;

  // Mild grey-world white balance correction
  const tempCorr = Math.max(-28, Math.min(28, Math.round(((avgB - avgR) / avgAll) * 35)));
  const tintCorr = Math.max(-20, Math.min(20, Math.round(((avgG - (avgR + avgB) * 0.5) / avgAll) * -35)));

  // Exposure aims median around 124
  const evCorr = Math.max(-1.2, Math.min(1.2, Number((((124 - p50) / 128) * 0.75).toFixed(2))));
  // Expand compressed dynamic range
  const spread = Math.max(1, p98 - p02);
  const contrastCorr = Math.max(-10, Math.min(35, Math.round(((220 - spread) / 220) * 42)));
  const highlightsCorr = p98 > 235 ? -22 : p98 < 185 ? 15 : -8;
  const shadowsCorr = p02 < 22 ? 22 : p02 > 60 ? -12 : 10;
  const blacksCorr = p02 > 30 ? -Math.min(24, Math.round((p02 - 20) * 0.5)) : 0;
  const whitesCorr = p98 < 225 ? Math.min(24, Math.round((235 - p98) * 0.4)) : 0;

  return {
    ...DEFAULT_CAMERA_RAW_PARAMS,
    temperature: tempCorr,
    tint: tintCorr,
    exposure: evCorr,
    contrast: contrastCorr,
    highlights: highlightsCorr,
    shadows: shadowsCorr,
    whites: whitesCorr,
    blacks: blacksCorr,
    clarity: 12,
    vibrance: 16,
    sharpening: 14,
  };
}

/**
 * Applies the full Camera Raw pipeline to an RGBA pixel array.
 * Returns a new Uint8ClampedArray without mutating `src`.
 */
export function applyCameraRaw(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  params: CameraRawParams,
): Uint8ClampedArray {
  const pixelCount = width * height;
  const out = new Uint8ClampedArray(src.length);

  // Fast check: if everything is default, copy directly
  const isNoop =
    params.temperature === 0 &&
    params.tint === 0 &&
    params.exposure === 0 &&
    params.contrast === 0 &&
    params.highlights === 0 &&
    params.shadows === 0 &&
    params.whites === 0 &&
    params.blacks === 0 &&
    params.texture === 0 &&
    params.clarity === 0 &&
    params.dehaze === 0 &&
    params.vibrance === 0 &&
    params.saturation === 0 &&
    params.shadowSat === 0 &&
    params.highlightSat === 0 &&
    params.sharpening === 0 &&
    params.noiseReduction === 0 &&
    params.vignette === 0 &&
    params.grain === 0;

  if (isNoop) {
    out.set(src);
    return out;
  }

  // Precompute spatial luminance maps if local adjustments are active
  const needsSpatial =
    params.clarity !== 0 || params.texture !== 0 || params.sharpening > 0 || params.noiseReduction > 0;
  let lumaOrig: Float32Array | null = null;
  let lumaFine: Float32Array | null = null;
  let lumaCoarse: Float32Array | null = null;

  if (needsSpatial) {
    lumaOrig = new Float32Array(pixelCount);
    for (let i = 0, p = 0; i < src.length; i += 4, p++) {
      lumaOrig[p] = (0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2]) / 255;
    }
    if (params.texture !== 0 || params.sharpening > 0 || params.noiseReduction > 0) {
      lumaFine = boxBlurLuma(lumaOrig, width, height, 2);
    }
    if (params.clarity !== 0) {
      const clarityRadius = Math.max(4, Math.min(18, Math.round(Math.min(width, height) * 0.015)));
      lumaCoarse = boxBlurLuma(lumaOrig, width, height, clarityRadius);
    }
  }

  const expMul = Math.pow(2, params.exposure);
  const tempFactor = params.temperature / 100;
  const tintFactor = params.tint / 100;
  const rWb = 1 + tempFactor * 0.28 + tintFactor * 0.1;
  const gWb = 1 - tintFactor * 0.18;
  const bWb = 1 - tempFactor * 0.28 + tintFactor * 0.1;

  const contrastK = params.contrast / 100;
  const highlightsK = params.highlights / 100;
  const shadowsK = params.shadows / 100;
  const whitesK = params.whites / 100;
  const blacksK = params.blacks / 100;
  const dehazeK = params.dehaze / 100;
  const textureK = (params.texture / 100) * 0.65;
  const clarityK = (params.clarity / 100) * 0.75;
  const sharpenK = (params.sharpening / 100) * 1.1;
  const denoiseK = (params.noiseReduction / 100) * 0.85;
  const vibranceK = params.vibrance / 100;
  const satK = 1 + params.saturation / 100;
  const vigK = params.vignette / 100;
  const grainK = (params.grain / 100) * 0.14;

  const [shR, shG, shB] = hslToRgbUnit(params.shadowHue);
  const [hiR, hiG, hiB] = hslToRgbUnit(params.highlightHue);
  const shAmt = (params.shadowSat / 100) * 0.28;
  const hiAmt = (params.highlightSat / 100) * 0.28;

  const cx = width * 0.5;
  const cy = height * 0.5;
  const invMaxR2 = 1 / (cx * cx + cy * cy + 1e-6);

  for (let y = 0; y < height; y++) {
    const dy = y - cy;
    const dy2 = dy * dy;
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const i = p * 4;
      const a = src[i + 3];
      if (a === 0) {
        out[i] = 0;
        out[i + 1] = 0;
        out[i + 2] = 0;
        out[i + 3] = 0;
        continue;
      }

      // 1. Normalize 0..1, White Balance & Exposure (EV)
      let r = (src[i] / 255) * rWb * expMul;
      let g = (src[i + 1] / 255) * gWb * expMul;
      let b = (src[i + 2] / 255) * bWb * expMul;

      // Soft highlight roll-off above 1.0 before tonal zone shaping
      r = r > 1 ? 1 + (r - 1) / (1 + (r - 1) * 1.6) : r;
      g = g > 1 ? 1 + (g - 1) / (1 + (g - 1) * 1.6) : g;
      b = b > 1 ? 1 + (b - 1) / (1 + (b - 1) * 1.6) : b;

      // 2. Dehaze (atmospheric dark-channel restoration & micro-contrast)
      if (dehazeK !== 0) {
        const minC = Math.min(r, g, b);
        const airlight = 0.88;
        if (dehazeK > 0) {
          const t = Math.max(0.28, 1 - dehazeK * 0.65 * Math.min(1, minC));
          r = (r - airlight * (1 - t) * 0.42) / t;
          g = (g - airlight * (1 - t) * 0.42) / t;
          b = (b - airlight * (1 - t) * 0.42) / t;
        } else {
          const haze = -dehazeK * 0.45;
          r = r * (1 - haze) + 0.82 * haze;
          g = g * (1 - haze) + 0.85 * haze;
          b = b * (1 - haze) + 0.9 * haze;
        }
      }

      // 3. Tone Recovery: Highlights, Shadows, Whites, Blacks
      const lum = clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b);
      let toneDelta = 0;
      if (highlightsK !== 0) {
        const hiMask = lum * lum;
        toneDelta += highlightsK * hiMask * 0.36;
      }
      if (shadowsK !== 0) {
        const shMask = (1 - lum) * (1 - lum);
        toneDelta += shadowsK * shMask * 0.38;
      }
      if (whitesK !== 0) {
        const whMask = lum * lum * lum;
        toneDelta += whitesK * whMask * 0.34;
      }
      if (blacksK !== 0) {
        const blMask = (1 - lum) * (1 - lum) * (1 - lum);
        toneDelta += blacksK * blMask * 0.34;
      }
      if (toneDelta !== 0) {
        r += toneDelta;
        g += toneDelta;
        b += toneDelta;
      }

      // 4. Parametric S-Curve Contrast
      if (contrastK !== 0) {
        const applyContrast = (c: number) => {
          const clamped = clamp01(c);
          const s = clamped - 0.5;
          const curved = clamped + contrastK * s * (1 - 4 * s * s) * 0.85;
          return curved;
        };
        r = applyContrast(r);
        g = applyContrast(g);
        b = applyContrast(b);
      }

      // 5. Spatial Detail: Clarity (midtone local contrast), Texture, Sharpening, Denoise
      if (needsSpatial && lumaOrig) {
        const origL = lumaOrig[p];
        let detailDelta = 0;

        if (lumaCoarse && clarityK !== 0) {
          const midWeight = 4 * origL * (1 - origL); // peaks at midtones
          detailDelta += (origL - lumaCoarse[p]) * clarityK * (0.45 + 0.55 * midWeight);
        }
        if (lumaFine) {
          const fineDiff = origL - lumaFine[p];
          if (textureK !== 0) {
            detailDelta += fineDiff * textureK;
          }
          if (sharpenK > 0) {
            detailDelta += fineDiff * sharpenK;
          }
          if (denoiseK > 0) {
            // Edge-preserving luminance denoise: smooth small noise fluctuations, preserve strong edges
            const absDiff = Math.abs(fineDiff);
            if (absDiff < 0.08) {
              const blend = (1 - absDiff / 0.08) * denoiseK;
              detailDelta -= fineDiff * blend;
            }
          }
        }
        if (detailDelta !== 0) {
          r += detailDelta;
          g += detailDelta;
          b += detailDelta;
        }
      }

      // 6. Vibrance (smart skin-safe saturation) & Global Saturation
      r = clamp01(r);
      g = clamp01(g);
      b = clamp01(b);

      if (vibranceK !== 0 || params.saturation !== 0) {
        const curLum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const curSat = maxC - minC;

        let effectiveSat = satK;
        if (vibranceK !== 0) {
          // Skin-tone protection (warm R > G > B region gets gentler boost)
          const isSkinLike = r > g && g > b && r - b > 0.06;
          const skinDamp = isSkinLike ? 0.55 : 1.0;
          const mutedBoost = (1 - curSat) * vibranceK * 0.85 * skinDamp;
          effectiveSat *= Math.max(0, 1 + mutedBoost);
        }

        r = curLum + (r - curLum) * effectiveSat;
        g = curLum + (g - curLum) * effectiveSat;
        b = curLum + (b - curLum) * effectiveSat;
      }

      // 7. Color Grading (Split Toning for Shadows & Highlights)
      if (shAmt > 0 || hiAmt > 0) {
        const curLum = clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b);
        if (shAmt > 0) {
          const w = (1 - curLum) * (1 - curLum) * shAmt;
          r = r * (1 - w) + shR * w;
          g = g * (1 - w) + shG * w;
          b = b * (1 - w) + shB * w;
        }
        if (hiAmt > 0) {
          const w = curLum * curLum * hiAmt;
          r = r * (1 - w) + hiR * w;
          g = g * (1 - w) + hiG * w;
          b = b * (1 - w) + hiB * w;
        }
      }

      // 8. Post-Crop Vignette
      if (vigK !== 0) {
        const dx = x - cx;
        const dist2 = (dx * dx + dy2) * invMaxR2;
        const vigFactor = Math.max(0, 1 + vigK * dist2 * 0.92);
        r *= vigFactor;
        g *= vigFactor;
        b *= vigFactor;
      }

      // 9. Deterministic Film Grain
      if (grainK > 0) {
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const n = (hash - Math.floor(hash) - 0.5) * 2 * grainK;
        r += n;
        g += n;
        b += n;
      }

      out[i] = clamp255(Math.round(r * 255));
      out[i + 1] = clamp255(Math.round(g * 255));
      out[i + 2] = clamp255(Math.round(b * 255));
      out[i + 3] = a;
    }
  }

  return out;
}
