import type { PatternPresetId, ProofMode, SelectionRegion, VectorShape } from '../types/editor';
import { hexToRgb, rgbToHsb, hsbToRgb } from './color';
import { computeMaskBounds } from './selectionMask';

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/* ─────────────────────────── 1. Soft Proofing & Color Blindness Simulation ─────────────────────────── */
export const PROOF_MODE_LABELS: Record<ProofMode, string> = {
  none: 'Off (Working RGB)',
  protanopia: 'Color Blindness: Protanopia (Red-Weak)',
  deuteranopia: 'Color Blindness: Deuteranopia (Green-Weak)',
  tritanopia: 'Color Blindness: Tritanopia (Blue-Weak)',
  achromatopsia: 'Color Blindness: Achromatopsia (Monochrome)',
  'cmyk-gamut': 'CMYK Print Soft Proof + Out-of-Gamut Warning',
};

/**
 * Applies Viénot/Brettel color-vision simulation matrices or CMYK Print Gamut Warning to RGBA pixels.
 */
export function applySoftProofTransform(data: Uint8ClampedArray, mode: ProofMode): Uint8ClampedArray {
  if (mode === 'none') return data;

  if (mode === 'achromatopsia') {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const g = clamp255(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
      data[i] = g;
      data[i + 1] = g;
      data[i + 2] = g;
    }
    return data;
  }

  if (mode === 'cmyk-gamut') {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max > 0 ? (max - min) / max : 0;
      // Highly saturated RGB neons (bright cyan/green/electric blue/magenta) fall outside coated CMYK gamut
      const outOfGamut =
        sat > 0.76 &&
        ((g > 0.72 && r < 0.35) || (b > 0.78 && r < 0.35) || (r > 0.85 && b > 0.75 && g < 0.3));
      if (outOfGamut) {
        // Photoshop neutral-gray gamut warning highlight blended softly
        data[i] = 148;
        data[i + 1] = 152;
        data[i + 2] = 158;
      } else {
        // Subtle CMYK paper ink compression (reduced shadow contrast + muted saturation)
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        data[i] = clamp255((data[i] * 0.88 + lum * 0.12) * 0.94 + 8);
        data[i + 1] = clamp255((data[i + 1] * 0.88 + lum * 0.12) * 0.94 + 8);
        data[i + 2] = clamp255((data[i + 2] * 0.86 + lum * 0.14) * 0.93 + 9);
      }
    }
    return data;
  }

  // Standard 3x3 simulation matrices (Brettel / Machado approximations in sRGB)
  const M: Record<'protanopia' | 'deuteranopia' | 'tritanopia', number[]> = {
    protanopia: [0.567, 0.433, 0.0, 0.558, 0.442, 0.0, 0.0, 0.242, 0.758],
    deuteranopia: [0.625, 0.375, 0.0, 0.7, 0.3, 0.0, 0.0, 0.3, 0.7],
    tritanopia: [0.95, 0.05, 0.0, 0.0, 0.433, 0.567, 0.0, 0.475, 0.525],
  };
  const m = M[mode];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    data[i] = clamp255(r * m[0] + g * m[1] + b * m[2]);
    data[i + 1] = clamp255(r * m[3] + g * m[4] + b * m[5]);
    data[i + 2] = clamp255(r * m[6] + g * m[7] + b * m[8]);
  }
  return data;
}

/* ─────────────────────────── 2. Procedural Pattern Fill Generator ─────────────────────────── */
export const PATTERN_PRESET_OPTIONS: Array<{ id: PatternPresetId; label: string }> = [
  { id: 'checker', label: 'Checkerboard' },
  { id: 'stripes', label: 'Diagonal Stripes' },
  { id: 'dots', label: 'Polka Dots' },
  { id: 'brick', label: 'Architectural Brick' },
  { id: 'crosshatch', label: 'Engraved Crosshatch' },
  { id: 'hex', label: 'Honeycomb Hex Grid' },
  { id: 'paper-weave', label: 'Linen Paper Weave' },
  { id: 'halftone-dots', label: 'Graphic Halftone' },
];

export function renderPatternFill(
  width: number,
  height: number,
  patternId: PatternPresetId,
  fgHex: string,
  bgHex: string,
  scale = 32,
  angleDeg = 0,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4);
  const fg = hexToRgb(fgHex);
  const bg = hexToRgb(bgHex);
  const cell = Math.max(6, Math.min(240, scale));
  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const rx = x * cosA - y * sinA;
      const ry = x * sinA + y * cosA;
      const ux = ((rx % cell) + cell) % cell;
      const uy = ((ry % cell) + cell) % cell;
      const nx = ux / cell;
      const ny = uy / cell;
      let t = 0;

      switch (patternId) {
        case 'checker': {
          const cx = Math.floor(rx / cell);
          const cy = Math.floor(ry / cell);
          t = (cx + cy) & 1 ? 1 : 0;
          break;
        }
        case 'stripes': {
          const s = (((rx + ry) % cell) + cell) % cell;
          t = s < cell * 0.45 ? 1 : 0;
          break;
        }
        case 'dots': {
          const d = Math.hypot(nx - 0.5, ny - 0.5);
          t = d < 0.28 ? 1 : d < 0.32 ? 1 - (d - 0.28) / 0.04 : 0;
          break;
        }
        case 'brick': {
          const row = Math.floor(ry / (cell * 0.5));
          const bx = (((rx + (row & 1 ? cell * 0.5 : 0)) % cell) + cell) % cell;
          const by = ((ry % (cell * 0.5)) + cell * 0.5) % (cell * 0.5);
          const mortar = Math.max(1.5, cell * 0.07);
          t = bx < mortar || by < mortar ? 0 : 1;
          break;
        }
        case 'crosshatch': {
          const lineW = Math.max(1, cell * 0.12);
          const d1 = (((rx + ry) % cell) + cell) % cell;
          const d2 = (((rx - ry) % cell) + cell) % cell;
          t = d1 < lineW || d2 < lineW ? 1 : 0;
          break;
        }
        case 'hex': {
          const s = cell * 0.5;
          const h = s * Math.sqrt(3);
          const gx = (((rx % (s * 3)) + s * 3) % (s * 3)) / s;
          const gy = (((ry % h) + h) % h) / h;
          const edge = Math.abs(gy - 0.5) < 0.06 || Math.abs(gx - 1.5) < 0.08 || Math.abs(gx - 0.5) < 0.08;
          t = edge ? 1 : 0;
          break;
        }
        case 'paper-weave': {
          const warp = Math.sin((rx / cell) * Math.PI * 2) * 0.5 + 0.5;
          const weft = Math.sin((ry / cell) * Math.PI * 2) * 0.5 + 0.5;
          t = warp * 0.5 + weft * 0.5;
          break;
        }
        case 'halftone-dots': {
          const grad = Math.max(0.15, Math.min(0.85, y / Math.max(1, height)));
          const d = Math.hypot(nx - 0.5, ny - 0.5);
          t = d < grad * 0.48 ? 1 : 0;
          break;
        }
      }

      const idx = (y * width + x) * 4;
      out[idx] = clamp255(bg.r + (fg.r - bg.r) * t);
      out[idx + 1] = clamp255(bg.g + (fg.g - bg.g) * t);
      out[idx + 2] = clamp255(bg.b + (fg.b - bg.b) * t);
      out[idx + 3] = 255;
    }
  }
  return out;
}

/* ─────────────────────────── 3. Filter > Blur > Tilt-Shift / Iris Depth-of-Field ─────────────────────────── */
export interface TiltShiftParams {
  focusX: number; // 0..100 %
  focusY: number; // 0..100 %
  bandSize: number; // 5..70 %
  blurRadius: number; // 1..24 px
  irisMode: boolean; // true = circular Iris Blur, false = linear Tilt-Shift
  bokehBoost: number; // 0..100 %
}

export function applyTiltShiftBlur(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  p: TiltShiftParams,
): Uint8ClampedArray {
  const rad = Math.max(1, Math.min(24, Math.round(p.blurRadius)));
  const src = new Uint8ClampedArray(data);

  // Build fast separable blurred copy once (3-pass box approximation)
  const blurred = new Uint8ClampedArray(src);
  const tmp = new Uint8ClampedArray(src.length);
  const passBox = (input: Uint8ClampedArray, output: Uint8ClampedArray, r: number) => {
    const win = r * 2 + 1;
    // Horizontal
    for (let y = 0; y < height; y++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let k = -r; k <= r; k++) {
        const cx = Math.max(0, Math.min(width - 1, k));
        const o = (y * width + cx) * 4;
        sr += input[o];
        sg += input[o + 1];
        sb += input[o + 2];
        sa += input[o + 3];
      }
      for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 4;
        tmp[o] = sr / win;
        tmp[o + 1] = sg / win;
        tmp[o + 2] = sb / win;
        tmp[o + 3] = sa / win;
        const xRem = Math.max(0, x - r);
        const xAdd = Math.min(width - 1, x + r + 1);
        const oR = (y * width + xRem) * 4;
        const oA = (y * width + xAdd) * 4;
        sr += input[oA] - input[oR];
        sg += input[oA + 1] - input[oR + 1];
        sb += input[oA + 2] - input[oR + 2];
        sa += input[oA + 3] - input[oR + 3];
      }
    }
    // Vertical
    for (let x = 0; x < width; x++) {
      let sr = 0;
      let sg = 0;
      let sb = 0;
      let sa = 0;
      for (let k = -r; k <= r; k++) {
        const cy = Math.max(0, Math.min(height - 1, k));
        const o = (cy * width + x) * 4;
        sr += tmp[o];
        sg += tmp[o + 1];
        sb += tmp[o + 2];
        sa += tmp[o + 3];
      }
      for (let y = 0; y < height; y++) {
        const o = (y * width + x) * 4;
        output[o] = sr / win;
        output[o + 1] = sg / win;
        output[o + 2] = sb / win;
        output[o + 3] = sa / win;
        const yRem = Math.max(0, y - r);
        const yAdd = Math.min(height - 1, y + r + 1);
        const oR = (yRem * width + x) * 4;
        const oA = (yAdd * width + x) * 4;
        sr += tmp[oA] - tmp[oR];
        sg += tmp[oA + 1] - tmp[oR + 1];
        sb += tmp[oA + 2] - tmp[oR + 2];
        sa += tmp[oA + 3] - tmp[oR + 3];
      }
    }
  };

  passBox(src, blurred, rad);
  passBox(blurred, blurred, Math.max(1, Math.round(rad * 0.75)));

  const fx = (p.focusX / 100) * width;
  const fy = (p.focusY / 100) * height;
  const band = (p.bandSize / 100) * Math.min(width, height) * 0.5;
  const feather = Math.max(12, Math.min(width, height) * 0.25);
  const bokeh = (p.bokehBoost / 100) * 0.45;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dist = p.irisMode ? Math.hypot(x - fx, y - fy) : Math.abs(y - fy);
      const t = Math.max(0, Math.min(1, (dist - band) / feather));
      const smooth = t * t * (3 - 2 * t);
      const i = (y * width + x) * 4;
      let r = src[i] + (blurred[i] - src[i]) * smooth;
      let g = src[i + 1] + (blurred[i + 1] - src[i + 1]) * smooth;
      let b = src[i + 2] + (blurred[i + 2] - src[i + 2]) * smooth;
      if (bokeh > 0 && smooth > 0.15) {
        const lum = (0.299 * blurred[i] + 0.587 * blurred[i + 1] + 0.114 * blurred[i + 2]) / 255;
        if (lum > 0.72) {
          const boost = (lum - 0.72) * 3.2 * bokeh * smooth * 255;
          r += boost;
          g += boost;
          b += boost;
        }
      }
      data[i] = clamp255(r);
      data[i + 1] = clamp255(g);
      data[i + 2] = clamp255(b);
      data[i + 3] = clamp255(src[i + 3] + (blurred[i + 3] - src[i + 3]) * smooth);
    }
  }
  return data;
}

/* ─────────────────────────── 4. Filter > Render > Lens Flare & Lighting Spotlight ─────────────────────────── */
export interface LensFlareParams {
  originX: number; // 0..100 %
  originY: number; // 0..100 %
  brightness: number; // 10..200 %
  style: '50mm' | 'anamorphic' | 'spotlight';
}

export function applyLensFlare(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  p: LensFlareParams,
): Uint8ClampedArray {
  const lx = (p.originX / 100) * width;
  const ly = (p.originY / 100) * height;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const dxAxis = cx - lx;
  const dyAxis = cy - ly;
  const diag = Math.hypot(width, height);
  const power = Math.max(0.1, p.brightness / 100);

  // Secondary optical ghost rings along the lens axis
  const ghosts = [
    { pos: 0.45, rad: diag * 0.045, r: 90, g: 190, b: 255, a: 0.26 },
    { pos: 0.85, rad: diag * 0.07, r: 255, g: 165, b: 95, a: 0.2 },
    { pos: 1.35, rad: diag * 0.032, r: 165, g: 110, b: 255, a: 0.28 },
    { pos: 1.7, rad: diag * 0.09, r: 95, g: 245, b: 190, a: 0.16 },
  ];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const dx = x - lx;
      const dy = y - ly;
      const dist = Math.hypot(dx, dy);

      if (p.style === 'spotlight') {
        const coneR = diag * 0.42;
        const falloff = Math.max(0, 1 - dist / coneR);
        const light = 0.28 + Math.pow(falloff, 1.55) * 1.15 * power;
        data[idx] = clamp255(data[idx] * light);
        data[idx + 1] = clamp255(data[idx + 1] * light * 0.99);
        data[idx + 2] = clamp255(data[idx + 2] * light * 0.94);
        continue;
      }

      const normD = dist / (diag * 0.24);
      const core = Math.exp(-normD * normD * 18) * 1.35 * power;
      const halo = Math.exp(-normD * 2.4) * 0.52 * power;
      let addR = (core * 255 + halo * 255);
      let addG = (core * 246 + halo * 212);
      let addB = (core * 232 + halo * 165);

      if (p.style === 'anamorphic') {
        const streak = Math.exp(-Math.abs(dy) / Math.max(2, height * 0.012)) * Math.exp(-Math.abs(dx) / (width * 0.45)) * 0.95 * power;
        addR += streak * 110;
        addG += streak * 185;
        addB += streak * 255;
      } else {
        // 6-ray subtle aperture starburst
        const ang = Math.atan2(dy, dx);
        const rays = Math.pow(Math.abs(Math.cos(ang * 3)), 18) * Math.exp(-normD * 2.1) * 0.45 * power;
        addR += rays * 255;
        addG += rays * 235;
        addB += rays * 200;
      }

      for (let gIdx = 0; gIdx < ghosts.length; gIdx++) {
        const gh = ghosts[gIdx];
        const gx = lx + dxAxis * gh.pos;
        const gy = ly + dyAxis * gh.pos;
        const gd = Math.hypot(x - gx, y - gy);
        if (gd < gh.rad) {
          const ring = Math.pow(gd / gh.rad, 2.2) * (1 - gd / gh.rad) * 3.4 + 0.22;
          const f = ring * gh.a * power;
          addR += gh.r * f;
          addG += gh.g * f;
          addB += gh.b * f;
        }
      }

      // Screen-like additive blend so highlights bloom gracefully without harsh clipping
      data[idx] = clamp255(255 - ((255 - data[idx]) * (255 - Math.min(255, addR))) / 255);
      data[idx + 1] = clamp255(255 - ((255 - data[idx + 1]) * (255 - Math.min(255, addG))) / 255);
      data[idx + 2] = clamp255(255 - ((255 - data[idx + 2]) * (255 - Math.min(255, addB))) / 255);
    }
  }
  return data;
}

/* ─────────────────────────── 5. Filter > Pixelate > Crystallize (Voronoi) ─────────────────────────── */
export function applyCrystallize(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cellSize = 18,
  seed = 101,
): Uint8ClampedArray {
  const cs = Math.max(4, Math.min(96, Math.round(cellSize)));
  const cols = Math.ceil(width / cs) + 2;
  const rows = Math.ceil(height / cs) + 2;
  const totalCells = cols * rows;
  const siteX = new Float32Array(totalCells);
  const siteY = new Float32Array(totalCells);

  const hash = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };

  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const idx = gy * cols + gx;
      siteX[idx] = (gx - 0.5 + 0.15 + hash(gx * 3, gy * 5) * 0.7) * cs;
      siteY[idx] = (gy - 0.5 + 0.15 + hash(gx * 7 + 13, gy * 11 + 29) * 0.7) * cs;
    }
  }

  const sumR = new Float64Array(totalCells);
  const sumG = new Float64Array(totalCells);
  const sumB = new Float64Array(totalCells);
  const sumA = new Float64Array(totalCells);
  const counts = new Uint32Array(totalCells);
  const nearest = new Int32Array(width * height);

  for (let y = 0; y < height; y++) {
    const cy = Math.floor(y / cs) + 1;
    for (let x = 0; x < width; x++) {
      const cx = Math.floor(x / cs) + 1;
      let best = cy * cols + cx;
      let bestD = Infinity;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = cy + oy;
        if (ny < 0 || ny >= rows) continue;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = cx + ox;
          if (nx < 0 || nx >= cols) continue;
          const ci = ny * cols + nx;
          const dx = x - siteX[ci];
          const dy = y - siteY[ci];
          const d = dx * dx + dy * dy;
          if (d < bestD) {
            bestD = d;
            best = ci;
          }
        }
      }
      const pIdx = y * width + x;
      nearest[pIdx] = best;
      const o = pIdx * 4;
      sumR[best] += data[o];
      sumG[best] += data[o + 1];
      sumB[best] += data[o + 2];
      sumA[best] += data[o + 3];
      counts[best]++;
    }
  }

  for (let p = 0; p < width * height; p++) {
    const c = nearest[p];
    const cnt = Math.max(1, counts[c]);
    const o = p * 4;
    data[o] = clamp255(sumR[c] / cnt);
    data[o + 1] = clamp255(sumG[c] / cnt);
    data[o + 2] = clamp255(sumB[c] / cnt);
    data[o + 3] = clamp255(sumA[c] / cnt);
  }
  return data;
}

/* ─────────────────────────── 6. Filter > Stylize > Poster Edges & Solarize ─────────────────────────── */
export function applyPosterEdges(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  opts: { edgeThickness: number; edgeIntensity: number; posterization: number },
): Uint8ClampedArray {
  const src = new Uint8ClampedArray(data);
  const levels = Math.max(2, Math.min(12, Math.round(opts.posterization)));
  const step = 255 / (levels - 1);
  const edgeThreshold = Math.max(12, 110 - opts.edgeThickness * 9);
  const edgeStrength = Math.max(0, Math.min(1, opts.edgeIntensity / 10));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (src[i + 3] === 0) continue;

      const xL = Math.max(0, x - 1);
      const xR = Math.min(width - 1, x + 1);
      const yU = Math.max(0, y - 1);
      const yD = Math.min(height - 1, y + 1);
      const lumAt = (px: number, py: number) => {
        const o = (py * width + px) * 4;
        return 0.299 * src[o] + 0.587 * src[o + 1] + 0.114 * src[o + 2];
      };
      const gx = lumAt(xR, y) - lumAt(xL, y);
      const gy = lumAt(x, yD) - lumAt(x, yU);
      const mag = Math.hypot(gx, gy);

      let r = Math.round(src[i] / step) * step;
      let g = Math.round(src[i + 1] / step) * step;
      let b = Math.round(src[i + 2] / step) * step;

      if (mag > edgeThreshold) {
        const ink = Math.min(1, ((mag - edgeThreshold) / 70) * edgeStrength);
        r *= 1 - ink * 0.88;
        g *= 1 - ink * 0.88;
        b *= 1 - ink * 0.88;
      }

      data[i] = clamp255(r);
      data[i + 1] = clamp255(g);
      data[i + 2] = clamp255(b);
    }
  }
  return data;
}

export function applySolarize(data: Uint8ClampedArray, threshold = 128): Uint8ClampedArray {
  const thr = Math.max(0, Math.min(255, threshold));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    if (data[i] >= thr) data[i] = 255 - data[i];
    if (data[i + 1] >= thr) data[i + 1] = 255 - data[i + 1];
    if (data[i + 2] >= thr) data[i + 2] = 255 - data[i + 2];
  }
  return data;
}

/* ─────────────────────────── 7. Red Eye Removal Tool ─────────────────────────── */
export function applyRedEyeRemoval(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  darkenAmount = 55,
): { modifiedPixels: number } {
  const rMax = Math.max(4, radius);
  const x0 = Math.max(0, Math.floor(cx - rMax));
  const y0 = Math.max(0, Math.floor(cy - rMax));
  const x1 = Math.min(width - 1, Math.ceil(cx + rMax));
  const y1 = Math.min(height - 1, Math.ceil(cy + rMax));
  const darkFactor = 1 - Math.max(0.1, Math.min(0.85, darkenAmount / 100));
  let modifiedPixels = 0;

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > rMax) continue;
      const i = (y * width + x) * 4;
      if (data[i + 3] < 16) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Preserve bright specular white catchlights
      if (r > 230 && g > 215 && b > 215) continue;
      const gbMean = (g + b) * 0.5;
      const redRatio = r / Math.max(1, gbMean);
      if (redRatio > 1.38 && r > 65 && r - gbMean > 24) {
        const edgeFade = dist > rMax * 0.72 ? 1 - (dist - rMax * 0.72) / (rMax * 0.28) : 1;
        const strength = Math.min(1, (redRatio - 1.32) * 1.1) * edgeFade;
        const targetGray = clamp255(gbMean * darkFactor);
        data[i] = clamp255(r + (targetGray - r) * strength);
        data[i + 1] = clamp255(g + (targetGray - g) * strength * 0.65);
        data[i + 2] = clamp255(b + (targetGray - b) * strength * 0.65);
        modifiedPixels++;
      }
    }
  }
  return { modifiedPixels };
}

/* ─────────────────────────── 8. Color Replacement Brush Engine ─────────────────────────── */
export function applyColorReplaceDab(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  targetHex: string,
  tolerance = 38,
  strength = 100,
  sampledRgb?: { r: number; g: number; b: number },
): void {
  const rMax = Math.max(2, radius);
  const x0 = Math.max(0, Math.floor(cx - rMax));
  const y0 = Math.max(0, Math.floor(cy - rMax));
  const x1 = Math.min(width - 1, Math.ceil(cx + rMax));
  const y1 = Math.min(height - 1, Math.ceil(cy + rMax));

  const targetRgb = hexToRgb(targetHex);
  const targetHsb = rgbToHsb(targetRgb.r, targetRgb.g, targetRgb.b);
  const ref = sampledRgb ?? (() => {
    const sx = Math.max(0, Math.min(width - 1, Math.round(cx)));
    const sy = Math.max(0, Math.min(height - 1, Math.round(cy)));
    const o = (sy * width + sx) * 4;
    return { r: data[o], g: data[o + 1], b: data[o + 2] };
  })();
  const tolDist = Math.max(12, tolerance * 2.8);
  const alphaMix = Math.max(0.05, Math.min(1, strength / 100));

  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dist = Math.hypot(x - cx, y - cy);
      if (dist > rMax) continue;
      const i = (y * width + x) * 4;
      if (data[i + 3] < 8) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const colorDist = Math.hypot(r - ref.r, g - ref.g, b - ref.b);
      if (colorDist > tolDist) continue;

      const curHsb = rgbToHsb(r, g, b);
      // Replace Hue + blend Saturation while strictly preserving original luminance/shading!
      const nextRgb = hsbToRgb(targetHsb.h, Math.max(curHsb.s * 0.4, targetHsb.s), curHsb.b);
      const softEdge = dist > rMax * 0.65 ? 1 - (dist - rMax * 0.65) / (rMax * 0.35) : 1;
      const tolWeight = 1 - Math.pow(colorDist / tolDist, 2);
      const w = softEdge * tolWeight * alphaMix;

      data[i] = clamp255(r + (nextRgb.r - r) * w);
      data[i + 1] = clamp255(g + (nextRgb.g - g) * w);
      data[i + 2] = clamp255(b + (nextRgb.b - b) * w);
    }
  }
}

/* ─────────────────────────── 9. Patch Tool Seamless Transfer ─────────────────────────── */
function pointInPoly(px: number, py: number, poly: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Photoshop Patch Tool: transfers texture from `(polygon + dx, dy)` into `polygon`
 * with luminance-matched boundary adaptation and soft edge feathering.
 */
export function applyPatchSeamlessTransfer(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  polygon: Array<{ x: number; y: number }>,
  dx: number,
  dy: number,
  featherPx = 6,
): boolean {
  if (polygon.length < 3) return false;
  const src = new Uint8ClampedArray(data);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (const pt of polygon) {
    if (pt.x < minX) minX = Math.max(0, Math.floor(pt.x));
    if (pt.y < minY) minY = Math.max(0, Math.floor(pt.y));
    if (pt.x > maxX) maxX = Math.min(width - 1, Math.ceil(pt.x));
    if (pt.y > maxY) maxY = Math.min(height - 1, Math.ceil(pt.y));
  }
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw < 2 || bh < 2) return false;

  // Rasterize interior mask & measure boundary mean color delta for seamless lighting adaptation
  const mask = new Uint8Array(bw * bh);
  let dstR = 0;
  let dstG = 0;
  let dstB = 0;
  let srcR = 0;
  let srcG = 0;
  let srcB = 0;
  let ringCount = 0;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (pointInPoly(x + 0.5, y + 0.5, polygon)) {
        mask[(y - minY) * bw + (x - minX)] = 1;
      }
    }
  }

  // Compute approximate distance to edge inside mask (2-pass chamfer)
  const distField = new Float32Array(bw * bh);
  const INF = 1e6;
  for (let i = 0; i < bw * bh; i++) distField[i] = mask[i] ? INF : 0;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const idx = y * bw + x;
      if (!mask[idx]) continue;
      let d = distField[idx];
      if (x > 0) d = Math.min(d, distField[idx - 1] + 1);
      else d = 1;
      if (y > 0) d = Math.min(d, distField[idx - bw] + 1);
      else d = 1;
      distField[idx] = d;
    }
  }
  let maxDist = 1;
  for (let y = bh - 1; y >= 0; y--) {
    for (let x = bw - 1; x >= 0; x--) {
      const idx = y * bw + x;
      if (!mask[idx]) continue;
      let d = distField[idx];
      if (x + 1 < bw) d = Math.min(d, distField[idx + 1] + 1);
      else d = 1;
      if (y + 1 < bh) d = Math.min(d, distField[idx + bw] + 1);
      else d = 1;
      distField[idx] = d;
      if (d > maxDist) maxDist = d;
    }
  }

  // Sample strictly OUTSIDE the lasso perimeter ring so blemishes inside the patch never darken target tone
  for (let y = Math.max(0, minY - 2); y <= Math.min(height - 1, maxY + 2); y++) {
    for (let x = Math.max(0, minX - 2); x <= Math.min(width - 1, maxX + 2); x++) {
      const inBox = x >= minX && x <= maxX && y >= minY && y <= maxY;
      if (inBox && mask[(y - minY) * bw + (x - minX)]) continue;
      // Check if adjacent (within 2px) to an interior mask pixel
      let nearMask = false;
      for (let oy = -2; oy <= 2 && !nearMask; oy++) {
        const ny = y + oy - minY;
        if (ny < 0 || ny >= bh) continue;
        for (let ox = -2; ox <= 2; ox++) {
          const nx = x + ox - minX;
          if (nx >= 0 && nx < bw && mask[ny * bw + nx]) {
            nearMask = true;
            break;
          }
        }
      }
      if (!nearMask) continue;
      const sx = Math.max(0, Math.min(width - 1, Math.round(x + dx)));
      const sy = Math.max(0, Math.min(height - 1, Math.round(y + dy)));
      const doff = (y * width + x) * 4;
      const soff = (sy * width + sx) * 4;
      dstR += src[doff];
      dstG += src[doff + 1];
      dstB += src[doff + 2];
      srcR += src[soff];
      srcG += src[soff + 1];
      srcB += src[soff + 2];
      ringCount++;
    }
  }

  const shiftR = ringCount > 0 ? ((dstR - srcR) / ringCount) * 0.65 : 0;
  const shiftG = ringCount > 0 ? ((dstG - srcG) / ringCount) * 0.65 : 0;
  const shiftB = ringCount > 0 ? ((dstB - srcB) / ringCount) * 0.65 : 0;
  const f = Math.max(1, Math.min(featherPx, Math.max(1, maxDist * 0.65)));

  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const idx = y * bw + x;
      if (!mask[idx]) continue;
      const ax = x + minX;
      const ay = y + minY;
      const sx = Math.max(0, Math.min(width - 1, Math.round(ax + dx)));
      const sy = Math.max(0, Math.min(height - 1, Math.round(ay + dy)));
      const doff = (ay * width + ax) * 4;
      const soff = (sy * width + sx) * 4;
      const blend = Math.min(1, distField[idx] / f);
      const pr = clamp255(src[soff] + shiftR);
      const pg = clamp255(src[soff + 1] + shiftG);
      const pb = clamp255(src[soff + 2] + shiftB);
      data[doff] = clamp255(src[doff] + (pr - src[doff]) * blend);
      data[doff + 1] = clamp255(src[doff + 1] + (pg - src[doff + 1]) * blend);
      data[doff + 2] = clamp255(src[doff + 2] + (pb - src[doff + 2]) * blend);
      data[doff + 3] = clamp255(src[doff + 3] + (src[soff + 3] - src[doff + 3]) * blend);
    }
  }
  return true;
}

/* ─────────────────────────── 10. Multi-Layer Distribute Math ─────────────────────────── */
export interface LayerBoxMetric {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function computeDistributedLayerPositions(
  items: LayerBoxMetric[],
  axis: 'horizontal' | 'vertical',
): Array<{ id: string; x: number; y: number }> {
  if (items.length < 3) return items.map((it) => ({ id: it.id, x: it.x, y: it.y }));
  const sorted = [...items].sort((a, b) =>
    axis === 'horizontal' ? a.x + a.width / 2 - (b.x + b.width / 2) : a.y + a.height / 2 - (b.y + b.height / 2),
  );
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const firstCenter = axis === 'horizontal' ? first.x + first.width / 2 : first.y + first.height / 2;
  const lastCenter = axis === 'horizontal' ? last.x + last.width / 2 : last.y + last.height / 2;
  const step = (lastCenter - firstCenter) / (sorted.length - 1);

  return sorted.map((it, idx) => {
    if (idx === 0 || idx === sorted.length - 1) return { id: it.id, x: it.x, y: it.y };
    const targetCenter = firstCenter + step * idx;
    if (axis === 'horizontal') {
      return { id: it.id, x: Math.round(targetCenter - it.width / 2), y: it.y };
    }
    return { id: it.id, x: it.x, y: Math.round(targetCenter - it.height / 2) };
  });
}

/* ─────────────────────────── 11. Vector Path Sampling & Selection Conversion ─────────────────────────── */
export function sampleVectorShapePoints(shape: VectorShape, stepPx = 6): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const step = Math.max(2, stepPx);

  if (shape.kind === 'line') {
    const dist = Math.hypot(shape.width, shape.height);
    const n = Math.max(2, Math.ceil(dist / step));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      pts.push({ x: shape.x + shape.width * t, y: shape.y + shape.height * t });
    }
    return pts;
  }

  if (shape.kind === 'ellipse') {
    const rx = Math.abs(shape.width) / 2;
    const ry = Math.abs(shape.height) / 2;
    const cx = shape.x + shape.width / 2;
    const cy = shape.y + shape.height / 2;
    const circ = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
    const n = Math.max(16, Math.ceil(circ / step));
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    }
    return pts;
  }

  if (shape.kind === 'rect') {
    const corners = [
      { x: shape.x, y: shape.y },
      { x: shape.x + shape.width, y: shape.y },
      { x: shape.x + shape.width, y: shape.y + shape.height },
      { x: shape.x, y: shape.y + shape.height },
      { x: shape.x, y: shape.y },
    ];
    for (let seg = 0; seg < corners.length - 1; seg++) {
      const a = corners[seg];
      const b = corners[seg + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
      for (let i = 0; i < n; i++) {
        const t = i / n;
        pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    pts.push(corners[0]);
    return pts;
  }

  if (shape.kind === 'polygon') {
    const sides = Math.max(3, shape.sides || 6);
    const rx = Math.abs(shape.width) / 2;
    const ry = Math.abs(shape.height) / 2;
    const cx = shape.x + shape.width / 2;
    const cy = shape.y + shape.height / 2;
    const verts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= sides; i++) {
      const a = -Math.PI / 2 + (i / sides) * Math.PI * 2;
      verts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
    }
    for (let seg = 0; seg < verts.length - 1; seg++) {
      const a = verts[seg];
      const b = verts[seg + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
      for (let i = 0; i < n; i++) {
        const t = i / n;
        pts.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      }
    }
    pts.push(verts[0]);
    return pts;
  }

  // Cubic Bezier Path
  const anchors = shape.anchors || [];
  if (anchors.length < 2) return anchors.map((a) => ({ x: a.x, y: a.y }));
  const segCount = shape.closed ? anchors.length : anchors.length - 1;
  for (let i = 0; i < segCount; i++) {
    const p0 = anchors[i];
    const p3 = anchors[(i + 1) % anchors.length];
    const p1x = p0.cp2x ?? p0.x;
    const p1y = p0.cp2y ?? p0.y;
    const p2x = p3.cp1x ?? p3.x;
    const p2y = p3.cp1y ?? p3.y;
    const approxLen = Math.hypot(p3.x - p0.x, p3.y - p0.y) + Math.hypot(p1x - p0.x, p1y - p0.y) * 0.5;
    const n = Math.max(4, Math.ceil(approxLen / step));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const mt = 1 - t;
      const x = mt * mt * mt * p0.x + 3 * mt * mt * t * p1x + 3 * mt * t * t * p2x + t * t * t * p3.x;
      const y = mt * mt * mt * p0.y + 3 * mt * mt * t * p1y + 3 * mt * t * t * p2y + t * t * t * p3.y;
      pts.push({ x, y });
    }
  }
  return pts;
}

export function selectionFromAlphaMask(mask: Uint8Array, width: number, height: number): SelectionRegion | null {
  const bounds = computeMaskBounds(mask, width, height);
  if (!bounds) return null;
  return {
    type: 'mask',
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    mask,
    maskWidth: width,
    maskHeight: height,
  };
}

export function combineSavedSelectionMasks(
  current: Uint8Array | null,
  loaded: Uint8Array,
  op: 'replace' | 'add' | 'subtract' | 'intersect',
): Uint8Array {
  const out = new Uint8Array(loaded.length);
  if (!current || op === 'replace') {
    out.set(loaded);
    return out;
  }
  for (let i = 0; i < loaded.length; i++) {
    const a = current[i] || 0;
    const b = loaded[i] || 0;
    if (op === 'add') out[i] = Math.max(a, b);
    else if (op === 'subtract') out[i] = Math.max(0, a - b);
    else out[i] = Math.min(a, b);
  }
  return out;
}

/* ─────────────────────────── 12. Watermark & Contact Sheet Builders ─────────────────────────── */
export interface WatermarkOptions {
  text: string;
  color: string;
  opacity: number; // 5..100
  fontSize: number; // 12..180
  angleDeg: number; // -60..60
  layout: 'tiled' | 'bottom-right' | 'center';
}

export function renderWatermarkToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: WatermarkOptions,
): void {
  const text = opts.text.trim() || '© ChromaStudio';
  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opts.opacity / 100));
  ctx.fillStyle = opts.color;
  ctx.font = `600 ${Math.max(10, opts.fontSize)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textBaseline = 'middle';

  if (opts.layout === 'bottom-right') {
    ctx.textAlign = 'right';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 4;
    ctx.fillText(text, width - 24, height - Math.max(24, opts.fontSize));
  } else if (opts.layout === 'center') {
    ctx.translate(width / 2, height / 2);
    ctx.rotate((opts.angleDeg * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.fillText(text, 0, 0);
  } else {
    ctx.textAlign = 'center';
    const stepX = Math.max(160, ctx.measureText(text).width + 90);
    const stepY = Math.max(110, opts.fontSize * 3.4);
    const rad = (opts.angleDeg * Math.PI) / 180;
    for (let y = -height * 0.25; y < height * 1.35; y += stepY) {
      for (let x = -width * 0.25; x < width * 1.35; x += stepX) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rad);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }
  }
  ctx.restore();
}

export function buildContactSheetCanvas(
  items: Array<{ name: string; width: number; height: number; canvas: HTMLCanvasElement }>,
  cols: number,
  cellW = 360,
  cellH = 260,
  bgHex = '#15181e',
): HTMLCanvasElement {
  const safeCols = Math.max(1, Math.min(6, cols));
  const rows = Math.max(1, Math.ceil(items.length / safeCols));
  const pad = 28;
  const labelH = 30;
  const outW = pad + safeCols * (cellW + pad);
  const outH = pad + 44 + rows * (cellH + labelH + pad);
  const sheet = document.createElement('canvas');
  sheet.width = outW;
  sheet.height = outH;
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, outW, outH);

  ctx.fillStyle = '#e5e7eb';
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`Contact Sheet — ${items.length} Document${items.length === 1 ? '' : 's'}`, pad, pad + 18);

  items.forEach((item, idx) => {
    const col = idx % safeCols;
    const row = Math.floor(idx / safeCols);
    const x = pad + col * (cellW + pad);
    const y = pad + 44 + row * (cellH + labelH + pad);

    ctx.fillStyle = '#22262f';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cellW - 1, cellH - 1);

    const scale = Math.min((cellW - 16) / Math.max(1, item.width), (cellH - 16) / Math.max(1, item.height));
    const dw = item.width * scale;
    const dh = item.height * scale;
    ctx.drawImage(item.canvas, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${item.name} (${item.width}×${item.height})`, x + 2, y + cellH + 18);
  });

  return sheet;
}
