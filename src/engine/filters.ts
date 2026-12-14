import { clampByte, rgbToHsl, hslToRgb } from './color';

export interface HistogramData {
  r: number[];
  g: number[];
  b: number[];
  luma: number[];
  maxCount: number;
}

export function applyBrightnessContrast(
  data: Uint8ClampedArray,
  brightness: number, // -100..100
  contrast: number, // -100..100
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const bOffset = (brightness / 100) * 128;
  const cFactor = (259 * (contrast * 2.55 + 255)) / (255 * (259 - contrast * 2.55));
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    out[i] = clampByte(cFactor * (out[i] + bOffset - 128) + 128);
    out[i + 1] = clampByte(cFactor * (out[i + 1] + bOffset - 128) + 128);
    out[i + 2] = clampByte(cFactor * (out[i + 2] + bOffset - 128) + 128);
  }
  return out;
}

export function applyHueSaturation(
  data: Uint8ClampedArray,
  hueShift: number, // -180..180
  saturationShift: number, // -100..100
  lightnessShift: number, // -100..100
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const hsl = rgbToHsl(out[i], out[i + 1], out[i + 2]);
    const h = (hsl.h + hueShift + 360) % 360;
    const s = Math.max(0, Math.min(100, hsl.s + saturationShift));
    const l = Math.max(0, Math.min(100, hsl.l + lightnessShift * 0.5));
    const rgb = hslToRgb(h, s, l);
    out[i] = rgb.r;
    out[i + 1] = rgb.g;
    out[i + 2] = rgb.b;
  }
  return out;
}

export function applyLevels(
  data: Uint8ClampedArray,
  blackPoint: number, // 0..250
  gamma: number, // 0.1..4.0
  whitePoint: number, // 5..255
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const bp = Math.max(0, Math.min(250, blackPoint));
  const wp = Math.max(bp + 1, Math.min(255, whitePoint));
  const invGamma = 1 / Math.max(0.1, gamma);
  const range = wp - bp;

  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    const norm = Math.max(0, Math.min(1, (v - bp) / range));
    lut[v] = clampByte(Math.pow(norm, invGamma) * 255);
  }

  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    out[i] = lut[out[i]];
    out[i + 1] = lut[out[i + 1]];
    out[i + 2] = lut[out[i + 2]];
  }
  return out;
}

export function applyColorBalance(
  data: Uint8ClampedArray,
  redShift: number, // -100..100
  greenShift: number, // -100..100
  blueShift: number, // -100..100
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const rAdd = redShift * 1.28;
  const gAdd = greenShift * 1.28;
  const bAdd = blueShift * 1.28;
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    out[i] = clampByte(out[i] + rAdd);
    out[i + 1] = clampByte(out[i + 1] + gAdd);
    out[i + 2] = clampByte(out[i + 2] + bAdd);
  }
  return out;
}

export function applyInvert(data: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    out[i] = 255 - out[i];
    out[i + 1] = 255 - out[i + 1];
    out[i + 2] = 255 - out[i + 2];
  }
  return out;
}

export function applyGrayscale(data: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const lum = clampByte(0.2126 * out[i] + 0.7152 * out[i + 1] + 0.0722 * out[i + 2]);
    out[i] = lum;
    out[i + 1] = lum;
    out[i + 2] = lum;
  }
  return out;
}

export function applySepia(data: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    out[i] = clampByte(r * 0.393 + g * 0.769 + b * 0.189);
    out[i + 1] = clampByte(r * 0.349 + g * 0.686 + b * 0.168);
    out[i + 2] = clampByte(r * 0.272 + g * 0.534 + b * 0.131);
  }
  return out;
}

export function applyThreshold(data: Uint8ClampedArray, level: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const thr = Math.max(0, Math.min(255, level));
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const lum = 0.2126 * out[i] + 0.7152 * out[i + 1] + 0.0722 * out[i + 2];
    const v = lum >= thr ? 255 : 0;
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
  }
  return out;
}

export function applyPosterize(data: Uint8ClampedArray, levels: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const lv = Math.max(2, Math.min(32, Math.round(levels)));
  const step = 255 / (lv - 1);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    out[i] = clampByte(Math.round((out[i] / 255) * (lv - 1)) * step);
    out[i + 1] = clampByte(Math.round((out[i + 1] / 255) * (lv - 1)) * step);
    out[i + 2] = clampByte(Math.round((out[i + 2] / 255) * (lv - 1)) * step);
  }
  return out;
}

/**
 * Fast separable 1D-horizontal + 1D-vertical Gaussian blur.
 */
export function applyGaussianBlur(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
): Uint8ClampedArray {
  const r = Math.max(0, Math.min(40, Math.round(radius)));
  if (r === 0) return new Uint8ClampedArray(data);

  const sigma = Math.max(0.5, r / 2);
  const kernelSize = r * 2 + 1;
  const kernel = new Float32Array(kernelSize);
  let sum = 0;
  for (let k = -r; k <= r; k++) {
    const val = Math.exp(-(k * k) / (2 * sigma * sigma));
    kernel[k + r] = val;
    sum += val;
  }
  for (let i = 0; i < kernelSize; i++) kernel[i] /= sum;

  const temp = new Float32Array(data.length);
  const out = new Uint8ClampedArray(data.length);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      let rr = 0, gg = 0, bb = 0, aa = 0;
      for (let k = -r; k <= r; k++) {
        const sx = Math.max(0, Math.min(width - 1, x + k));
        const idx = (rowOff + sx) * 4;
        const w = kernel[k + r];
        rr += data[idx] * w;
        gg += data[idx + 1] * w;
        bb += data[idx + 2] * w;
        aa += data[idx + 3] * w;
      }
      const dIdx = (rowOff + x) * 4;
      temp[dIdx] = rr;
      temp[dIdx + 1] = gg;
      temp[dIdx + 2] = bb;
      temp[dIdx + 3] = aa;
    }
  }

  // Vertical pass
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let rr = 0, gg = 0, bb = 0, aa = 0;
      for (let k = -r; k <= r; k++) {
        const sy = Math.max(0, Math.min(height - 1, y + k));
        const idx = (sy * width + x) * 4;
        const w = kernel[k + r];
        rr += temp[idx] * w;
        gg += temp[idx + 1] * w;
        bb += temp[idx + 2] * w;
        aa += temp[idx + 3] * w;
      }
      const dIdx = (y * width + x) * 4;
      out[dIdx] = clampByte(rr);
      out[dIdx + 1] = clampByte(gg);
      out[dIdx + 2] = clampByte(bb);
      out[dIdx + 3] = clampByte(aa);
    }
  }

  return out;
}

export function applyMotionBlur(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  distance: number,
  angleDeg: number,
): Uint8ClampedArray {
  const steps = Math.max(1, Math.min(40, Math.round(distance)));
  if (steps <= 1) return new Uint8ClampedArray(data);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const out = new Uint8ClampedArray(data.length);
  const half = Math.floor(steps / 2);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let rr = 0, gg = 0, bb = 0, aa = 0, count = 0;
      for (let s = -half; s <= half; s++) {
        const sx = Math.max(0, Math.min(width - 1, Math.round(x + dx * s)));
        const sy = Math.max(0, Math.min(height - 1, Math.round(y + dy * s)));
        const idx = (sy * width + sx) * 4;
        rr += data[idx];
        gg += data[idx + 1];
        bb += data[idx + 2];
        aa += data[idx + 3];
        count++;
      }
      const dIdx = (y * width + x) * 4;
      out[dIdx] = clampByte(rr / count);
      out[dIdx + 1] = clampByte(gg / count);
      out[dIdx + 2] = clampByte(bb / count);
      out[dIdx + 3] = clampByte(aa / count);
    }
  }
  return out;
}

export function applySharpen(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number, // 0..100
): Uint8ClampedArray {
  const k = (amount / 100) * 1.5;
  if (k <= 0) return new Uint8ClampedArray(data);
  const out = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        out[idx] = data[idx];
        out[idx + 1] = data[idx + 1];
        out[idx + 2] = data[idx + 2];
        out[idx + 3] = data[idx + 3];
        continue;
      }
      const top = ((y - 1) * width + x) * 4;
      const bottom = ((y + 1) * width + x) * 4;
      const left = (y * width + (x - 1)) * 4;
      const right = (y * width + (x + 1)) * 4;
      for (let c = 0; c < 3; c++) {
        const val = data[idx + c] * (1 + 4 * k) - k * (data[top + c] + data[bottom + c] + data[left + c] + data[right + c]);
        out[idx + c] = clampByte(val);
      }
      out[idx + 3] = data[idx + 3];
    }
  }
  return out;
}

export function applyPixelate(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  cellSize: number,
): Uint8ClampedArray {
  const cell = Math.max(2, Math.min(128, Math.round(cellSize)));
  const out = new Uint8ClampedArray(data.length);

  for (let by = 0; by < height; by += cell) {
    for (let bx = 0; bx < width; bx += cell) {
      let rr = 0, gg = 0, bb = 0, aa = 0, count = 0;
      const maxY = Math.min(height, by + cell);
      const maxX = Math.min(width, bx + cell);
      for (let y = by; y < maxY; y++) {
        for (let x = bx; x < maxX; x++) {
          const idx = (y * width + x) * 4;
          rr += data[idx];
          gg += data[idx + 1];
          bb += data[idx + 2];
          aa += data[idx + 3];
          count++;
        }
      }
      const rAvg = clampByte(rr / count);
      const gAvg = clampByte(gg / count);
      const bAvg = clampByte(bb / count);
      const aAvg = clampByte(aa / count);
      for (let y = by; y < maxY; y++) {
        for (let x = bx; x < maxX; x++) {
          const idx = (y * width + x) * 4;
          out[idx] = rAvg;
          out[idx + 1] = gAvg;
          out[idx + 2] = bAvg;
          out[idx + 3] = aAvg;
        }
      }
    }
  }
  return out;
}

export function applyNoise(
  data: Uint8ClampedArray,
  amount: number, // 0..100
  monochromatic = true,
  seed = 1337,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const amp = (amount / 100) * 90;
  let s = seed >>> 0;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    if (monochromatic) {
      const n = nextRand() * amp;
      out[i] = clampByte(out[i] + n);
      out[i + 1] = clampByte(out[i + 1] + n);
      out[i + 2] = clampByte(out[i + 2] + n);
    } else {
      out[i] = clampByte(out[i] + nextRand() * amp);
      out[i + 1] = clampByte(out[i + 1] + nextRand() * amp);
      out[i + 2] = clampByte(out[i + 2] + nextRand() * amp);
    }
  }
  return out;
}

export function applyEmboss(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number, // 0..100
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const scale = (strength / 100) * 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const sx = Math.max(0, x - 1);
      const sy = Math.max(0, y - 1);
      const nx = Math.min(width - 1, x + 1);
      const ny = Math.min(height - 1, y + 1);
      const prev = (sy * width + sx) * 4;
      const next = (ny * width + nx) * 4;
      for (let c = 0; c < 3; c++) {
        out[idx + c] = clampByte(128 + (data[next + c] - data[prev + c]) * scale);
      }
      out[idx + 3] = data[idx + 3];
    }
  }
  return out;
}

export function applyFindEdges(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const lumAt = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    const idx = (cy * width + cx) * 4;
    return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx =
        -lumAt(x - 1, y - 1) - 2 * lumAt(x - 1, y) - lumAt(x - 1, y + 1) +
        lumAt(x + 1, y - 1) + 2 * lumAt(x + 1, y) + lumAt(x + 1, y + 1);
      const gy =
        -lumAt(x - 1, y - 1) - 2 * lumAt(x, y - 1) - lumAt(x + 1, y - 1) +
        lumAt(x - 1, y + 1) + 2 * lumAt(x, y + 1) + lumAt(x + 1, y + 1);
      const mag = clampByte(255 - Math.sqrt(gx * gx + gy * gy));
      const idx = (y * width + x) * 4;
      out[idx] = mag;
      out[idx + 1] = mag;
      out[idx + 2] = mag;
      out[idx + 3] = data[idx + 3];
    }
  }
  return out;
}

export function applyVignette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  strength: number, // 0..100
  radius: number, // 10..100
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data);
  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.sqrt(cx * cx + cy * cy);
  const inner = (radius / 100) * maxDist * 0.6;
  const s = strength / 100;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (out[idx + 3] === 0) continue;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist <= inner) continue;
      const t = Math.min(1, (dist - inner) / Math.max(1, maxDist - inner));
      const factor = 1 - t * t * s;
      out[idx] = clampByte(out[idx] * factor);
      out[idx + 1] = clampByte(out[idx + 1] * factor);
      out[idx + 2] = clampByte(out[idx + 2] * factor);
    }
  }
  return out;
}

export function applyUnsharpMask(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number, // 0..300 (%)
  radius = 2, // 1..15
  threshold = 0, // 0..64
): Uint8ClampedArray {
  if (amount <= 0) return new Uint8ClampedArray(data);
  const blurred = applyGaussianBlur(data, width, height, Math.max(1, Math.min(15, radius)));
  const out = new Uint8ClampedArray(data.length);
  const factor = amount / 100;
  const thresh = Math.max(0, threshold);
  for (let i = 0; i < data.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const diff = data[i + c] - blurred[i + c];
      if (Math.abs(diff) >= thresh) {
        out[i + c] = clampByte(data[i + c] + diff * factor);
      } else {
        out[i + c] = data[i + c];
      }
    }
    out[i + 3] = data[i + 3];
  }
  return out;
}

/**
 * Photoshop High Pass filter (Filter → Other → High Pass):
 * Isolates high-frequency edges around 50% neutral gray (128) for frequency-separation retouching & Overlay sharpening.
 */
export function applyHighPass(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number, // 1..40
): Uint8ClampedArray {
  const blurred = applyGaussianBlur(data, width, height, Math.max(1, Math.min(40, radius)));
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i += 4) {
    out[i] = clampByte(128 + (data[i] - blurred[i]));
    out[i + 1] = clampByte(128 + (data[i + 1] - blurred[i + 1]));
    out[i + 2] = clampByte(128 + (data[i + 2] - blurred[i + 2]));
    out[i + 3] = data[i + 3];
  }
  return out;
}

/**
 * Photoshop Radial Blur (Spin or Zoom mode) centered on the canvas.
 */
export function applyRadialBlur(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number, // 1..100
  mode: 'spin' | 'zoom' = 'zoom',
): Uint8ClampedArray {
  if (amount <= 0) return new Uint8ClampedArray(data);
  const out = new Uint8ClampedArray(data.length);
  const cx = width / 2;
  const cy = height / 2;
  const samples = Math.max(5, Math.min(25, Math.round(amount * 0.25) * 2 + 1));
  const half = (samples - 1) / 2;
  const strength = amount / 100;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      let sr = 0, sg = 0, sb = 0, sa = 0;
      for (let k = -half; k <= half; k++) {
        const t = half > 0 ? k / half : 0;
        let sx: number;
        let sy: number;
        if (mode === 'spin') {
          const ang = t * strength * 0.32;
          const cos = Math.cos(ang);
          const sin = Math.sin(ang);
          sx = cx + dx * cos - dy * sin;
          sy = cy + dx * sin + dy * cos;
        } else {
          const scale = 1 - t * strength * 0.16;
          sx = cx + dx * scale;
          sy = cy + dy * scale;
        }
        const ix = Math.max(0, Math.min(width - 1, Math.round(sx)));
        const iy = Math.max(0, Math.min(height - 1, Math.round(sy)));
        const si = (iy * width + ix) * 4;
        sr += data[si];
        sg += data[si + 1];
        sb += data[si + 2];
        sa += data[si + 3];
      }
      const idx = (y * width + x) * 4;
      out[idx] = clampByte(sr / samples);
      out[idx + 1] = clampByte(sg / samples);
      out[idx + 2] = clampByte(sb / samples);
      out[idx + 3] = clampByte(sa / samples);
    }
  }
  return out;
}

/**
 * Edge-preserving Surface Blur (Bilateral-style range filter):
 * Smooths skin tones & flat cel-shading while keeping crisp ink lines intact.
 */
export function applySurfaceBlur(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number, // 1..12
  threshold: number, // 5..100
): Uint8ClampedArray {
  const r = Math.max(1, Math.min(12, Math.round(radius)));
  const thresh = Math.max(4, Math.min(120, threshold));
  const out = new Uint8ClampedArray(data.length);
  const step = r > 6 ? 2 : 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const cr = data[idx];
      const cg = data[idx + 1];
      const cb = data[idx + 2];
      const ca = data[idx + 3];
      if (ca === 0) {
        out[idx + 3] = 0;
        continue;
      }

      let wr = 0, wg = 0, wb = 0, wSum = 0;
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(height - 1, y + r);
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(width - 1, x + r);

      for (let ny = y0; ny <= y1; ny += step) {
        for (let nx = x0; nx <= x1; nx += step) {
          const ni = (ny * width + nx) * 4;
          const diff = (Math.abs(data[ni] - cr) + Math.abs(data[ni + 1] - cg) + Math.abs(data[ni + 2] - cb)) / 3;
          if (diff < thresh) {
            const w = 1 - diff / thresh;
            wr += data[ni] * w;
            wg += data[ni + 1] * w;
            wb += data[ni + 2] * w;
            wSum += w;
          }
        }
      }

      if (wSum > 0) {
        out[idx] = clampByte(wr / wSum);
        out[idx + 1] = clampByte(wg / wSum);
        out[idx + 2] = clampByte(wb / wSum);
      } else {
        out[idx] = cr;
        out[idx + 1] = cg;
        out[idx + 2] = cb;
      }
      out[idx + 3] = ca;
    }
  }
  return out;
}

/**
 * Manga / Screenprint Halftone Pattern filter (Filter → Pixelate → Color/Mono Halftone).
 */
export function applyHalftone(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  dotSize: number, // 3..24
  angleDeg = 45, // 0..90
  monochrome = false,
): Uint8ClampedArray {
  const cell = Math.max(3, Math.min(28, Math.round(dotSize)));
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const out = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      if (a === 0) {
        out[idx + 3] = 0;
        continue;
      }
      const rx = x * cos + y * sin;
      const ry = -x * sin + y * cos;
      const cx = Math.floor(rx / cell) * cell + cell * 0.5;
      const cy = Math.floor(ry / cell) * cell + cell * 0.5;
      const dist = Math.hypot(rx - cx, ry - cy) / (cell * 0.72);

      // Sample center of cell in image space
      const sampleX = Math.max(0, Math.min(width - 1, Math.round(cx * cos - cy * sin)));
      const sampleY = Math.max(0, Math.min(height - 1, Math.round(cx * sin + cy * cos)));
      const si = (sampleY * width + sampleX) * 4;

      if (monochrome) {
        const luma = (0.299 * data[si] + 0.587 * data[si + 1] + 0.114 * data[si + 2]) / 255;
        const radius = Math.sqrt(Math.max(0, 1 - luma));
        const val = dist <= radius ? 20 : 246;
        out[idx] = val;
        out[idx + 1] = val;
        out[idx + 2] = val;
      } else {
        // Color halftone per-channel ink screening
        for (let c = 0; c < 3; c++) {
          const ch = data[si + c] / 255;
          const radius = Math.sqrt(Math.max(0, 1 - ch));
          out[idx + c] = dist <= radius ? clampByte(data[si + c] * 0.42) : 250;
        }
      }
      out[idx + 3] = a;
    }
  }
  return out;
}

/**
 * Lens Chromatic Aberration (RGB Channel Shift along chosen axis).
 */
export function applyChromaticAberration(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  shift: number, // 1..30
  angleDeg = 0,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.round(Math.cos(rad) * shift);
  const dy = Math.round(Math.sin(rad) * shift);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const rx = Math.max(0, Math.min(width - 1, x + dx));
      const ry = Math.max(0, Math.min(height - 1, y + dy));
      const bx = Math.max(0, Math.min(width - 1, x - dx));
      const by = Math.max(0, Math.min(height - 1, y - dy));
      out[idx] = data[(ry * width + rx) * 4];
      out[idx + 1] = data[idx + 1];
      out[idx + 2] = data[(by * width + bx) * 4 + 2];
      out[idx + 3] = data[idx + 3];
    }
  }
  return out;
}

/**
 * Painterly Oil Paint Stylize filter (Fast Kuwahara quadrant variance filter):
 * Produces authentic smooth brushstroke planes while keeping sharp silhouette edges.
 */
export function applyOilPaint(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number, // 1..6
): Uint8ClampedArray {
  const r = Math.max(1, Math.min(6, Math.round(radius)));
  const out = new Uint8ClampedArray(data.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] === 0) {
        out[idx + 3] = 0;
        continue;
      }

      let bestVar = Infinity;
      let bestR = data[idx];
      let bestG = data[idx + 1];
      let bestB = data[idx + 2];

      const quads: Array<[number, number, number, number]> = [
        [-r, 0, -r, 0],
        [0, r, -r, 0],
        [-r, 0, 0, r],
        [0, r, 0, r],
      ];

      for (const [qx0, qx1, qy0, qy1] of quads) {
        let sr = 0, sg = 0, sb = 0, sL = 0, sL2 = 0, cnt = 0;
        for (let oy = qy0; oy <= qy1; oy++) {
          const ny = Math.max(0, Math.min(height - 1, y + oy));
          for (let ox = qx0; ox <= qx1; ox++) {
            const nx = Math.max(0, Math.min(width - 1, x + ox));
            const ni = (ny * width + nx) * 4;
            const rv = data[ni];
            const gv = data[ni + 1];
            const bv = data[ni + 2];
            const lum = 0.299 * rv + 0.587 * gv + 0.114 * bv;
            sr += rv;
            sg += gv;
            sb += bv;
            sL += lum;
            sL2 += lum * lum;
            cnt++;
          }
        }
        const meanL = sL / cnt;
        const variance = sL2 / cnt - meanL * meanL;
        if (variance < bestVar) {
          bestVar = variance;
          bestR = sr / cnt;
          bestG = sg / cnt;
          bestB = sb / cnt;
        }
      }

      out[idx] = clampByte(bestR);
      out[idx + 1] = clampByte(bestG);
      out[idx + 2] = clampByte(bestB);
      out[idx + 3] = data[idx + 3];
    }
  }
  return out;
}

/**
 * Photoshop Offset filter (Filter → Other → Offset):
 * Wraps pixels seamlessly horizontally & vertically for tileable game textures and repeating patterns.
 */
export function applyOffset(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  offsetX: number,
  offsetY: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(data.length);
  const ox = ((Math.round(offsetX) % width) + width) % width;
  const oy = ((Math.round(offsetY) % height) + height) % height;

  for (let y = 0; y < height; y++) {
    const sy = (y - oy + height) % height;
    for (let x = 0; x < width; x++) {
      const sx = (x - ox + width) % width;
      const dstIdx = (y * width + x) * 4;
      const srcIdx = (sy * width + sx) * 4;
      out[dstIdx] = data[srcIdx];
      out[dstIdx + 1] = data[srcIdx + 1];
      out[dstIdx + 2] = data[srcIdx + 2];
      out[dstIdx + 3] = data[srcIdx + 3];
    }
  }
  return out;
}

export function computeHistogram(data: Uint8ClampedArray, stride = 4): HistogramData {
  const r = new Array<number>(256).fill(0);
  const g = new Array<number>(256).fill(0);
  const b = new Array<number>(256).fill(0);
  const luma = new Array<number>(256).fill(0);
  const step = Math.max(1, stride) * 4;

  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] < 8) continue;
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    const lv = clampByte(0.2126 * rv + 0.7152 * gv + 0.0722 * bv);
    r[rv]++;
    g[gv]++;
    b[bv]++;
    luma[lv]++;
  }

  let maxCount = 1;
  for (let i = 0; i < 256; i++) {
    if (luma[i] > maxCount) maxCount = luma[i];
  }
  return { r, g, b, luma, maxCount };
}
