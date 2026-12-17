/**
 * Shoal Studio Apex 20 — 20 Additional Pro Studio Engines (Printmaking, Cinema, Photography, Design)
 *
 * Pure, deterministic, zero-DOM, 100% unit-testable pixel, color, layout & layer engines:
 *  1. Risograph 2-Plate Spot Ink Misregistration Print
 *  2. Ordered 4×4 Bayer Matrix Dithering (1-Bit, GameBoy, CGA, Sepia, Studio 8)
 *  3. Graphite Pencil Sketch & Cross-Hatch Engraving
 *  4. Thermal FLIR & Kodak Aerochrome False-Color Infrared
 *  5. Optical Lens Distortion Correction (Barrel / Pincushion)
 *  6. Anamorphic Optical Starburst / Diffraction Spikes (4/6/8-Point)
 *  7. Directional Motion Echo Trail (Ghost Velocity Copies)
 *  8. Edge-Preserving Bilateral Skin & Surface Denoise
 *  9. Cinema ASC CDL Exposure (EV Stops) / Offset / Gamma
 * 10. Kelvin Color Temperature & Green/Magenta Tint
 * 11. RGB Color Channel Swap / Permute (RBG, GBR, BGR, BRG, GRB)
 * 12. Auto-Crop White / Paper Margin Bounds Detector
 * 13. Dominant Color Palette Extractor (Top-K Quantized Swatches)
 * 14. Seamless 3×3 Tile Preview Layout Solver
 * 15. Convert Layer Pixels to Grayscale Luminance Mask Buffer
 * 16. Trim Layer Bounds Tightly to Opaque Content Solver
 * 17. Batch Sequential Layer Renamer
 * 18. Reverse Layer Stack Z-Order Solver
 * 19. Matting Defringe (1–4px Cutout Halo Remover)
 * 20. Broadcast 16:9, 9:16 Reels, 4:5 Portrait & 3mm Print Bleed Safe-Frame Geometry
 */
import { hexToRgb, rgbToHex } from './color';
import type { SafeFrameGuide } from '../types/editor';

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function hash1(n: number): number {
  let x = (n | 0) * 374761393;
  x = (x ^ (x >>> 13)) * 1274126177;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967295;
}

/* ─────────────────────────── 1. Risograph 2-Plate Spot Ink Print ─────────────────────────── */
export interface RisoPreset {
  id: string;
  name: string;
  inkA: string;
  inkB: string;
  paper: string;
}

export const RISO_PRESETS: RisoPreset[] = [
  { id: 'fluo-cobalt', name: 'Fluo Pink + Cobalt', inkA: '#ff48b0', inkB: '#1d4ed8', paper: '#f7f3e8' },
  { id: 'crimson-teal', name: 'Crimson + Teal', inkA: '#e11d48', inkB: '#0f766e', paper: '#f5f1e6' },
  { id: 'sunflower-navy', name: 'Sunflower + Navy', inkA: '#f59e0b', inkB: '#1e3a8a', paper: '#faf6ee' },
  { id: 'coral-forest', name: 'Coral + Forest', inkA: '#f97316', inkB: '#14532d', paper: '#f4efe6' },
];

export function applyRisographPrint(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  inkAHex = '#ff48b0',
  inkBHex = '#1d4ed8',
  paperHex = '#f7f3e8',
  misalignPx = 4,
  grainPct = 28,
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const cA = hexToRgb(inkAHex);
  const cB = hexToRgb(inkBHex);
  const cP = hexToRgb(paperHex);
  const shift = Math.max(0, Math.min(20, Math.round(misalignPx)));
  const grain = Math.max(0, Math.min(1, grainPct / 100));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (src[o + 3] === 0) continue;

      const ax = Math.max(0, Math.min(width - 1, x - shift));
      const ay = Math.max(0, Math.min(height - 1, y - Math.floor(shift * 0.5)));
      const bx = Math.max(0, Math.min(width - 1, x + shift));
      const by = Math.max(0, Math.min(height - 1, y + Math.floor(shift * 0.5)));

      const aO = (ay * width + ax) * 4;
      const bO = (by * width + bx) * 4;

      // Plate A driven by warm/magenta luminance deficit; Plate B by cool/deep shadow density
      const lumA = (0.5 * src[aO] + 0.35 * src[aO + 1] + 0.15 * src[aO + 2]) / 255;
      const lumB = (0.15 * src[bO] + 0.35 * src[bO + 1] + 0.5 * src[bO + 2]) / 255;

      const noise = grain > 0 ? (hash1(y * 7919 + x * 104729) - 0.5) * 0.32 * grain : 0;
      const densA = Math.max(0, Math.min(1, (1 - lumA) * 1.15 + noise));
      const densB = Math.max(0, Math.min(1, (1 - lumB) * 1.15 - noise * 0.8));

      // Multiplicative soy-ink overprint on warm archival paper
      const rA = 1 - densA * (1 - cA.r / 255);
      const gA = 1 - densA * (1 - cA.g / 255);
      const bA = 1 - densA * (1 - cA.b / 255);

      const rB = 1 - densB * (1 - cB.r / 255);
      const gB = 1 - densB * (1 - cB.g / 255);
      const bB = 1 - densB * (1 - cB.b / 255);

      data[o] = clamp255(cP.r * rA * rB);
      data[o + 1] = clamp255(cP.g * gA * gB);
      data[o + 2] = clamp255(cP.b * bA * bB);
    }
  }
  return data;
}

/* ─────────────────────────── 2. Ordered 4×4 Bayer Matrix Dithering ─────────────────────────── */
export type DitherPaletteId = '1bit' | 'gameboy' | 'cga' | 'sepia4' | 'studio8';

export const DITHER_PALETTES: Record<DitherPaletteId, { name: string; colors: string[] }> = {
  '1bit': { name: '1-Bit Print Ink', colors: ['#111318', '#f5f4ef'] },
  gameboy: { name: 'Handheld 4-Tone', colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
  cga: { name: 'Retro CGA 4-Color', colors: ['#0d0d14', '#55ffff', '#ff55ff', '#ffffff'] },
  sepia4: { name: 'Archival Sepia 4', colors: ['#231710', '#6b472f', '#ba9068', '#f5e8d0'] },
  studio8: {
    name: 'Studio 8-Color',
    colors: ['#0f172a', '#ef4444', '#f59e0b', '#22c55e', '#0ea5e9', '#8b5cf6', '#f472b6', '#f8fafc'],
  },
};

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function applyBayerDither(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  paletteId: DitherPaletteId = 'gameboy',
  spread = 55, // 0..100
  pixelScale = 2, // 1..6
): Uint8ClampedArray {
  const pal = (DITHER_PALETTES[paletteId] || DITHER_PALETTES.gameboy).colors.map(hexToRgb);
  const sp = Math.max(0, Math.min(1, spread / 100)) * 96;
  const sc = Math.max(1, Math.min(8, Math.round(pixelScale)));

  for (let y = 0; y < height; y++) {
    const by = Math.floor(y / sc) & 3;
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (data[o + 3] === 0) continue;
      const bx = Math.floor(x / sc) & 3;
      const thresh = (BAYER_4X4[by][bx] / 16 - 0.5) * sp;
      const tr = data[o] + thresh;
      const tg = data[o + 1] + thresh;
      const tb = data[o + 2] + thresh;

      let best = pal[0];
      let bestDist = Infinity;
      for (let k = 0; k < pal.length; k++) {
        const c = pal[k];
        const dr = tr - c.r;
        const dg = tg - c.g;
        const db = tb - c.b;
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      data[o] = best.r;
      data[o + 1] = best.g;
      data[o + 2] = best.b;
    }
  }
  return data;
}

/* ─────────────────────────── 3. Graphite Pencil Sketch & Cross-Hatch ─────────────────────────── */
export function applyPencilSketch(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strokeWeight = 50, // 10..100
  hatching = 45, // 0..100
  colorTint = 15, // 0..100 (0 = pure graphite, 100 = colored pencil)
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const lum = new Float32Array(width * height);
  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    lum[p] = (0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2]) / 255;
  }

  const edgeGain = 0.6 + (Math.max(10, Math.min(100, strokeWeight)) / 100) * 2.2;
  const hatchAmt = Math.max(0, Math.min(1, hatching / 100));
  const tintAmt = Math.max(0, Math.min(1, colorTint / 100));

  for (let y = 0; y < height; y++) {
    const y0 = Math.max(0, y - 1);
    const y2 = Math.min(height - 1, y + 1);
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (src[o + 3] === 0) continue;
      const x0 = Math.max(0, x - 1);
      const x2 = Math.min(width - 1, x + 1);

      const gx =
        -lum[y0 * width + x0] +
        lum[y0 * width + x2] -
        2 * lum[y * width + x0] +
        2 * lum[y * width + x2] -
        lum[y2 * width + x0] +
        lum[y2 * width + x2];
      const gy =
        -lum[y0 * width + x0] -
        2 * lum[y0 * width + x] -
        lum[y0 * width + x2] +
        lum[y2 * width + x0] +
        2 * lum[y2 * width + x] +
        lum[y2 * width + x2];

      const edge = Math.min(1, Math.hypot(gx, gy) * edgeGain);
      const curLum = lum[y * width + x];

      // Diagonal hatching in shadows + cross-hatching in deep shadows
      let hatch = 0;
      if (hatchAmt > 0 && curLum < 0.72) {
        const d1 = (x + y) % 5 === 0 ? 1 : 0;
        const d2 = curLum < 0.36 && (x - y + 4096) % 5 === 0 ? 1 : 0;
        hatch = Math.max(d1 * (0.72 - curLum) * 1.2, d2 * (0.4 - curLum) * 1.6) * hatchAmt;
      }

      const paperGrain = (hash1(y * 3571 + x * 139) - 0.5) * 0.06;
      const tone = Math.max(0.08, Math.min(1, 0.96 - edge * 0.88 - hatch * 0.55 + paperGrain));

      // Warm sketchbook paper base (#f7f4ec) tinted by graphite/color
      const gr = 247 * tone;
      const gg = 244 * tone;
      const gb = 236 * tone;

      data[o] = clamp255(gr * (1 - tintAmt) + src[o] * tone * tintAmt);
      data[o + 1] = clamp255(gg * (1 - tintAmt) + src[o + 1] * tone * tintAmt);
      data[o + 2] = clamp255(gb * (1 - tintAmt) + src[o + 2] * tone * tintAmt);
    }
  }
  return data;
}

/* ─────────────────────────── 4. Thermal FLIR & Infrared False-Color ─────────────────────────── */
export type ThermalMode = 'flir' | 'aerochrome';

export function applyThermalVision(
  data: Uint8ClampedArray,
  mode: ThermalMode = 'flir',
  intensity = 100, // 0..100
): Uint8ClampedArray {
  const mix = Math.max(0, Math.min(1, intensity / 100));
  // FLIR ironbow 5-stop scientific gradient
  const stops: Array<[number, number, number]> =
    mode === 'flir'
      ? [
          [12, 8, 42],
          [110, 20, 145],
          [225, 62, 48],
          [252, 196, 38],
          [255, 255, 240],
        ]
      : [
          // Kodak Aerochrome infrared: dark indigo shadows, crimson foliage, warm amber highlights
          [18, 28, 72],
          [155, 22, 68],
          [235, 62, 108],
          [250, 178, 128],
          [255, 246, 232],
        ];

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const t =
      mode === 'aerochrome'
        ? Math.max(0, Math.min(1, (0.25 * data[i] + 0.65 * data[i + 1] + 0.1 * data[i + 2]) / 255))
        : Math.max(0, Math.min(1, (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255));
    const scaled = t * (stops.length - 1);
    const idx = Math.min(stops.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const c0 = stops[idx];
    const c1 = stops[idx + 1];

    const tr = c0[0] + (c1[0] - c0[0]) * frac;
    const tg = c0[1] + (c1[1] - c0[1]) * frac;
    const tb = c0[2] + (c1[2] - c0[2]) * frac;

    data[i] = clamp255(data[i] * (1 - mix) + tr * mix);
    data[i + 1] = clamp255(data[i + 1] * (1 - mix) + tg * mix);
    data[i + 2] = clamp255(data[i + 2] * (1 - mix) + tb * mix);
  }
  return data;
}

/* ─────────────────────────── 5. Optical Lens Distortion (Barrel / Pincushion) ─────────────────────────── */
export function applyLensDistortion(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount = 35, // -100 (pincushion) .. +100 (barrel/fisheye)
  edgeScale = 100, // 70..130 %
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const cx = width * 0.5;
  const cy = height * 0.5;
  const maxR = Math.max(1, Math.hypot(cx, cy));
  const k = (Math.max(-100, Math.min(100, amount)) / 100) * 0.65;
  const zoom = Math.max(0.5, Math.min(1.6, edgeScale / 100));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = (x - cx) / maxR;
      const ny = (y - cy) / maxR;
      const r2 = nx * nx + ny * ny;
      const factor = (1 + k * r2) / zoom;
      const sx = Math.round(cx + nx * factor * maxR);
      const sy = Math.round(cy + ny * factor * maxR);
      const dO = (y * width + x) * 4;
      if (sx < 0 || sx >= width || sy < 0 || sy >= height) {
        data[dO] = 0;
        data[dO + 1] = 0;
        data[dO + 2] = 0;
        data[dO + 3] = 0;
      } else {
        const sO = (sy * width + sx) * 4;
        data[dO] = src[sO];
        data[dO + 1] = src[sO + 1];
        data[dO + 2] = src[sO + 2];
        data[dO + 3] = src[sO + 3];
      }
    }
  }
  return data;
}

/* ─────────────────────────── 6. Optical Starburst / Anamorphic Diffraction Spikes ─────────────────────────── */
export function applyStarburstGlow(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 78, // 40..98 %
  points: 4 | 6 | 8 = 6,
  lengthPx = 24, // 6..60
  intensity = 85, // 10..150 %
): Uint8ClampedArray {
  const threshVal = (Math.max(40, Math.min(98, threshold)) / 100) * 255;
  const len = Math.max(4, Math.min(64, Math.round(lengthPx)));
  const gain = Math.max(0, Math.min(2, intensity / 100));
  const halfPts = points / 2;

  const accum = new Float32Array(width * height * 3);
  const dirs: Array<[number, number]> = [];
  for (let p = 0; p < halfPts; p++) {
    const ang = (p * Math.PI) / halfPts + Math.PI / 12;
    dirs.push([Math.cos(ang), Math.sin(ang)]);
  }

  // Sample bright specular peaks (strided gently for performance on large layers)
  const stride = width * height > 200000 ? 2 : 1;
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const o = (y * width + x) * 4;
      if (data[o + 3] < 64) continue;
      const lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
      if (lum <= threshVal) continue;
      const w = ((lum - threshVal) / Math.max(1, 255 - threshVal)) * gain * 0.42;
      const sr = data[o] * w;
      const sg = data[o + 1] * w;
      const sb = data[o + 2] * w;

      for (let d = 0; d < dirs.length; d++) {
        const [dx, dy] = dirs[d];
        for (let step = -len; step <= len; step++) {
          if (step === 0) continue;
          const tx = Math.round(x + dx * step);
          const ty = Math.round(y + dy * step);
          if (tx < 0 || tx >= width || ty < 0 || ty >= height) continue;
          const falloff = Math.pow(1 - Math.abs(step) / (len + 1), 1.9);
          const aO = (ty * width + tx) * 3;
          accum[aO] += sr * falloff;
          accum[aO + 1] += sg * falloff;
          accum[aO + 2] += sb * falloff;
        }
      }
    }
  }

  for (let p = 0; p < width * height; p++) {
    const o = p * 4;
    if (data[o + 3] === 0) continue;
    data[o] = clamp255(data[o] + accum[p * 3]);
    data[o + 1] = clamp255(data[o + 1] + accum[p * 3 + 1]);
    data[o + 2] = clamp255(data[o + 2] + accum[p * 3 + 2]);
  }
  return data;
}

/* ─────────────────────────── 7. Directional Motion Echo Trail ─────────────────────────── */
export function applyMotionEchoTrail(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  distance = 22, // 4..80 px
  angleDeg = 0, // 0..360
  echoes = 4, // 2..8
  decay = 65, // 20..90 %
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const steps = Math.max(2, Math.min(8, Math.round(echoes)));
  const dist = Math.max(2, Math.min(120, distance));
  const rad = (angleDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  const dec = Math.max(0.2, Math.min(0.92, decay / 100));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dO = (y * width + x) * 4;
      let accR = src[dO] * (src[dO + 3] / 255);
      let accG = src[dO + 1] * (src[dO + 3] / 255);
      let accB = src[dO + 2] * (src[dO + 3] / 255);
      let accA = src[dO + 3] / 255;
      let wSum = 1;

      for (let e = 1; e <= steps; e++) {
        const w = Math.pow(dec, e);
        const sx = Math.round(x - ux * dist * (e / steps));
        const sy = Math.round(y - uy * dist * (e / steps));
        if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
        const sO = (sy * width + sx) * 4;
        const sa = src[sO + 3] / 255;
        if (sa <= 0) continue;
        accR += src[sO] * sa * w;
        accG += src[sO + 1] * sa * w;
        accB += src[sO + 2] * sa * w;
        accA += sa * w;
        wSum += w;
      }

      const outA = Math.min(1, accA / Math.max(1, wSum * 0.55));
      if (outA > 0.002) {
        data[dO] = clamp255(accR / Math.max(0.001, accA));
        data[dO + 1] = clamp255(accG / Math.max(0.001, accA));
        data[dO + 2] = clamp255(accB / Math.max(0.001, accA));
        data[dO + 3] = clamp255(outA * 255);
      }
    }
  }
  return data;
}

/* ─────────────────────────── 8. Edge-Preserving Bilateral Skin/Surface Denoise ─────────────────────────── */
export function applyBilateralDenoise(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 2, // 1..4
  sigmaColor = 28, // 5..80
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const r = Math.max(1, Math.min(4, Math.round(radius)));
  const invColor2 = 1 / (2 * Math.max(4, sigmaColor) * Math.max(4, sigmaColor));
  const invSpace2 = 1 / (2 * r * r);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (src[o + 3] === 0) continue;
      const cr = src[o];
      const cg = src[o + 1];
      const cb = src[o + 2];

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;

      for (let dy = -r; dy <= r; dy++) {
        const py = Math.max(0, Math.min(height - 1, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const px = Math.max(0, Math.min(width - 1, x + dx));
          const pO = (py * width + px) * 4;
          if (src[pO + 3] === 0) continue;
          const dr = src[pO] - cr;
          const dg = src[pO + 1] - cg;
          const db = src[pO + 2] - cb;
          const distColor = (dr * dr + dg * dg + db * db) / 3;
          const distSpace = dx * dx + dy * dy;
          const w = Math.exp(-distColor * invColor2 - distSpace * invSpace2);
          sr += src[pO] * w;
          sg += src[pO + 1] * w;
          sb += src[pO + 2] * w;
          sw += w;
        }
      }

      if (sw > 0) {
        data[o] = clamp255(sr / sw);
        data[o + 1] = clamp255(sg / sw);
        data[o + 2] = clamp255(sb / sw);
      }
    }
  }
  return data;
}

/* ─────────────────────────── 9. Cinema Exposure (EV) / Offset / Gamma ─────────────────────────── */
export function applyExposureOffsetGamma(
  data: Uint8ClampedArray,
  exposureEv = 0, // -3..+3 stops
  offset = 0, // -0.5..+0.5
  gamma = 1, // 0.2..3.0
): Uint8ClampedArray {
  const gain = Math.pow(2, Math.max(-4, Math.min(4, exposureEv)));
  const off = Math.max(-0.5, Math.min(0.5, offset));
  const invGamma = 1 / Math.max(0.2, Math.min(3.5, gamma));

  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let v = (i / 255) * gain + off;
    v = Math.max(0, Math.min(1, v));
    lut[i] = clamp255(Math.pow(v, invGamma) * 255);
  }

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = lut[data[i]];
    data[i + 1] = lut[data[i + 1]];
    data[i + 2] = lut[data[i + 2]];
  }
  return data;
}

/* ─────────────────────────── 10. Color Temperature (Kelvin) & Tint ─────────────────────────── */
export function applyTempTint(
  data: Uint8ClampedArray,
  temperature = 0, // -100 (cool blue) .. +100 (warm amber)
  tint = 0, // -100 (green) .. +100 (magenta)
): Uint8ClampedArray {
  const t = Math.max(-100, Math.min(100, temperature)) / 100;
  const ti = Math.max(-100, Math.min(100, tint)) / 100;

  const rShift = t * 44 + ti * 22;
  const gShift = -ti * 32 + t * 6;
  const bShift = -t * 48 + ti * 22;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    data[i] = clamp255(data[i] + rShift);
    data[i + 1] = clamp255(data[i + 1] + gShift);
    data[i + 2] = clamp255(data[i + 2] + bShift);
  }
  return data;
}

/* ─────────────────────────── 11. RGB Color Channel Swap / Permute ─────────────────────────── */
export type ChannelSwapOrder = 'rbg' | 'gbr' | 'bgr' | 'brg' | 'grb';

export function applyChannelSwap(
  data: Uint8ClampedArray,
  order: ChannelSwapOrder = 'bgr',
): Uint8ClampedArray {
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (order === 'rbg') {
      data[i] = r;
      data[i + 1] = b;
      data[i + 2] = g;
    } else if (order === 'gbr') {
      data[i] = g;
      data[i + 1] = b;
      data[i + 2] = r;
    } else if (order === 'bgr') {
      data[i] = b;
      data[i + 1] = g;
      data[i + 2] = r;
    } else if (order === 'brg') {
      data[i] = b;
      data[i + 1] = r;
      data[i + 2] = g;
    } else {
      data[i] = g;
      data[i + 1] = r;
      data[i + 2] = b;
    }
  }
  return data;
}

/* ─────────────────────────── 12. Auto-Crop White / Paper Margins Detector ─────────────────────────── */
export function computeWhiteMarginTrimBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 14,
): { x: number; y: number; width: number; height: number } | null {
  if (width <= 0 || height <= 0) return null;
  // Reference top-left corner color (usually scanner white or solid backdrop)
  const bgR = data[0];
  const bgG = data[1];
  const bgB = data[2];
  const bgA = data[3];

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const diff =
        Math.abs(data[o] - bgR) +
        Math.abs(data[o + 1] - bgG) +
        Math.abs(data[o + 2] - bgB) +
        Math.abs(data[o + 3] - bgA);
      if (diff > tolerance * 3) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/* ─────────────────────────── 13. Dominant Color Palette Extractor ─────────────────────────── */
export interface ExtractedSwatch {
  hex: string;
  r: number;
  g: number;
  b: number;
  percent: number;
}

export function extractDominantPalette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  count = 8,
): ExtractedSwatch[] {
  const total = Math.max(1, width * height);
  const stride = Math.max(1, Math.floor(total / 24000));
  // 4-bit per channel perceptual bucket (4096 bins)
  const buckets = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>();
  let opaqueTotal = 0;

  for (let p = 0; p < total; p += stride) {
    const o = p * 4;
    if (data[o + 3] < 48) continue;
    opaqueTotal++;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const cur = buckets.get(key);
    if (cur) {
      cur.count++;
      cur.rSum += r;
      cur.gSum += g;
      cur.bSum += b;
    } else {
      buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
    }
  }

  if (opaqueTotal === 0) return [];

  const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
  const chosen: Array<{ r: number; g: number; b: number; count: number }> = [];
  const minDistSq = 36 * 36;

  for (const b of sorted) {
    const r = Math.round(b.rSum / b.count);
    const g = Math.round(b.gSum / b.count);
    const bl = Math.round(b.bSum / b.count);
    let tooClose = false;
    for (const c of chosen) {
      const dr = r - c.r;
      const dg = g - c.g;
      const db = bl - c.b;
      if (dr * dr + dg * dg + db * db < minDistSq) {
        c.count += b.count;
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      chosen.push({ r, g, b: bl, count: b.count });
      if (chosen.length >= count) break;
    }
  }

  return chosen
    .sort((a, b) => b.count - a.count)
    .map((c) => ({
      hex: rgbToHex(c.r, c.g, c.b),
      r: c.r,
      g: c.g,
      b: c.b,
      percent: Number(((c.count / opaqueTotal) * 100).toFixed(1)),
    }));
}

/* ─────────────────────────── 14. Seamless 3×3 Tile Preview Layout ─────────────────────────── */
export function computeSeamlessTileOffsets(docWidth: number, docHeight: number): Array<{ dx: number; dy: number }> {
  const out: Array<{ dx: number; dy: number }> = [];
  for (let ty = -1; ty <= 1; ty++) {
    for (let tx = -1; tx <= 1; tx++) {
      if (tx === 0 && ty === 0) continue;
      out.push({ dx: tx * docWidth, dy: ty * docHeight });
    }
  }
  return out;
}

/* ─────────────────────────── 15. Convert Layer Pixels to Luminance Mask ─────────────────────────── */
export function convertLayerPixelsToLuminanceMask(data: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const alpha = Math.round((lum * data[i + 3]) / 255);
    out[i] = 255;
    out[i + 1] = 255;
    out[i + 2] = 255;
    out[i + 3] = clamp255(alpha);
  }
  return out;
}

/* ─────────────────────────── 16. Trim Layer Tightly to Content Bounds ─────────────────────────── */
export function computeContentTightBounds(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 4,
): { x: number; y: number; width: number; height: number } | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const a = data[(y * width + x) * 4 + 3];
      if (a > alphaThreshold) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/* ─────────────────────────── 17. Batch Sequential Layer Renamer ─────────────────────────── */
export function generateSequentialLayerNames(
  layers: Array<{ id: string; name: string }>,
  prefix = 'Layer',
): Array<{ id: string; name: string }> {
  const cleanPrefix = prefix.trim() || 'Layer';
  const digits = Math.max(2, String(layers.length).length);
  return layers.map((l, idx) => {
    if (l.name === 'Background' && idx === layers.length - 1) {
      return { id: l.id, name: 'Background' };
    }
    const num = String(layers.length - idx).padStart(digits, '0');
    return { id: l.id, name: `${cleanPrefix} ${num}` };
  });
}

/* ─────────────────────────── 18. Reverse Layer Stack Order ─────────────────────────── */
export function reverseLayerStackOrder<T extends { name: string }>(layers: T[]): T[] {
  if (layers.length <= 1) return [...layers];
  const last = layers[layers.length - 1];
  const hasLockedBg = last.name === 'Background';
  if (hasLockedBg) {
    const movable = layers.slice(0, -1).reverse();
    return [...movable, last];
  }
  return [...layers].reverse();
}

/* ─────────────────────────── 19. Matting Defringe (Cutout Halo Remover) ─────────────────────────── */
export function applyDefringeMatting(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radiusPx = 2, // 1..4
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const r = Math.max(1, Math.min(4, Math.round(radiusPx)));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      const a = src[o + 3];
      // Defringe targets semi-transparent edge pixels (1..244) by pulling clean interior opaque color outward
      if (a === 0 || a >= 245) continue;

      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sw = 0;
      for (let dy = -r; dy <= r; dy++) {
        const py = y + dy;
        if (py < 0 || py >= height) continue;
        for (let dx = -r; dx <= r; dx++) {
          const px = x + dx;
          if (px < 0 || px >= width) continue;
          const pO = (py * width + px) * 4;
          const pa = src[pO + 3];
          if (pa > a + 20) {
            const w = pa / (1 + dx * dx + dy * dy);
            sr += src[pO] * w;
            sg += src[pO + 1] * w;
            sb += src[pO + 2] * w;
            sw += w;
          }
        }
      }
      if (sw > 0) {
        data[o] = clamp255(sr / sw);
        data[o + 1] = clamp255(sg / sw);
        data[o + 2] = clamp255(sb / sw);
      }
    }
  }
  return data;
}

/* ─────────────────────────── 20. Broadcast / Social / Print Safe-Frame Geometry ─────────────────────────── */
export const SAFE_FRAME_GUIDE_META: Record<SafeFrameGuide, { label: string; description: string }> = {
  none: { label: 'Safe Frames: Off', description: 'Hide broadcast, social & print bleed safe zones' },
  'broadcast-16-9': { label: 'Broadcast 16:9 Action & Title Safe', description: '90% Action Safe + 80% Title Safe' },
  'reels-9-16': { label: 'Social 9:16 Reels / Shorts Safe', description: 'Top/Bottom HUD + Right Button Safe Zone' },
  'portrait-4-5': { label: 'Social 4:5 Portrait Crop Frame', description: 'Centered 4:5 Instagram Feed Safe Frame' },
  'print-bleed-3mm': { label: 'Print Bleed & Trim Marks (3mm @ 300 DPI)', description: '36px Bleed + 36px Inner Margin' },
};

export interface SafeFrameRect {
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  dashed?: boolean;
}

export function computeSafeFrameRects(
  docWidth: number,
  docHeight: number,
  guide: SafeFrameGuide,
): SafeFrameRect[] {
  if (guide === 'none' || docWidth <= 0 || docHeight <= 0) return [];
  if (guide === 'broadcast-16-9') {
    return [
      {
        label: 'Action Safe (90%)',
        x: docWidth * 0.05,
        y: docHeight * 0.05,
        width: docWidth * 0.9,
        height: docHeight * 0.9,
        color: '#38bdf8',
      },
      {
        label: 'Title Safe (80%)',
        x: docWidth * 0.1,
        y: docHeight * 0.1,
        width: docWidth * 0.8,
        height: docHeight * 0.8,
        color: '#fbbf24',
        dashed: true,
      },
    ];
  }
  if (guide === 'reels-9-16') {
    return [
      {
        label: 'Reels / Shorts Safe Content',
        x: docWidth * 0.06,
        y: docHeight * 0.14,
        width: docWidth * 0.78,
        height: docHeight * 0.66,
        color: '#f43f5e',
        dashed: true,
      },
    ];
  }
  if (guide === 'portrait-4-5') {
    const targetAspect = 4 / 5;
    let rw = docWidth;
    let rh = docWidth / targetAspect;
    if (rh > docHeight) {
      rh = docHeight;
      rw = docHeight * targetAspect;
    }
    return [
      {
        label: '4:5 Portrait Crop',
        x: (docWidth - rw) / 2,
        y: (docHeight - rh) / 2,
        width: rw,
        height: rh,
        color: '#34d399',
        dashed: true,
      },
    ];
  }
  // Print 3mm Bleed & Trim (@300dpi => ~36px, proportional cap at 8% of min side)
  const bleed = Math.min(Math.round(Math.min(docWidth, docHeight) * 0.08), 36);
  const safe = bleed * 2;
  return [
    {
      label: 'Trim Line (3mm Bleed)',
      x: bleed,
      y: bleed,
      width: Math.max(1, docWidth - bleed * 2),
      height: Math.max(1, docHeight - bleed * 2),
      color: '#ef4444',
    },
    {
      label: 'Print Safe Margin',
      x: safe,
      y: safe,
      width: Math.max(1, docWidth - safe * 2),
      height: Math.max(1, docHeight - safe * 2),
      color: '#38bdf8',
      dashed: true,
    },
  ];
}
