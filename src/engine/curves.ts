/**
 * Shoal Tone Curves Engine (Photoshop Ctrl+M)
 * Monotone Cubic Hermite (Fritsch-Carlson) spline LUT generator for RGB master
 * and individual Red, Green, Blue color channels.
 */

export interface CurvePoint {
  x: number; // 0..255
  y: number; // 0..255
}

export type CurveChannel = 'rgb' | 'r' | 'g' | 'b';

export interface CurvesState {
  rgb: CurvePoint[];
  r: CurvePoint[];
  g: CurvePoint[];
  b: CurvePoint[];
}

export const DEFAULT_CURVES_STATE: CurvesState = {
  rgb: [
    { x: 0, y: 0 },
    { x: 255, y: 255 },
  ],
  r: [
    { x: 0, y: 0 },
    { x: 255, y: 255 },
  ],
  g: [
    { x: 0, y: 0 },
    { x: 255, y: 255 },
  ],
  b: [
    { x: 0, y: 0 },
    { x: 255, y: 255 },
  ],
};

export interface CurvesPreset {
  id: string;
  name: string;
  state: CurvesState;
}

export const CURVES_PRESETS: CurvesPreset[] = [
  {
    id: 'linear',
    name: 'Linear (Default)',
    state: DEFAULT_CURVES_STATE,
  },
  {
    id: 'medium-contrast',
    name: 'Medium Contrast (S-Curve)',
    state: {
      ...DEFAULT_CURVES_STATE,
      rgb: [
        { x: 0, y: 0 },
        { x: 64, y: 50 },
        { x: 192, y: 206 },
        { x: 255, y: 255 },
      ],
    },
  },
  {
    id: 'strong-contrast',
    name: 'Strong Contrast',
    state: {
      ...DEFAULT_CURVES_STATE,
      rgb: [
        { x: 0, y: 0 },
        { x: 64, y: 36 },
        { x: 192, y: 222 },
        { x: 255, y: 255 },
      ],
    },
  },
  {
    id: 'film-fade',
    name: 'Analog Film Fade',
    state: {
      ...DEFAULT_CURVES_STATE,
      rgb: [
        { x: 0, y: 26 },
        { x: 68, y: 66 },
        { x: 196, y: 204 },
        { x: 255, y: 238 },
      ],
    },
  },
  {
    id: 'cross-process',
    name: 'Cross Process (Vintage)',
    state: {
      rgb: [
        { x: 0, y: 0 },
        { x: 64, y: 52 },
        { x: 192, y: 205 },
        { x: 255, y: 255 },
      ],
      r: [
        { x: 0, y: 0 },
        { x: 80, y: 68 },
        { x: 185, y: 215 },
        { x: 255, y: 255 },
      ],
      g: [
        { x: 0, y: 0 },
        { x: 128, y: 138 },
        { x: 255, y: 255 },
      ],
      b: [
        { x: 0, y: 24 },
        { x: 128, y: 118 },
        { x: 255, y: 222 },
      ],
    },
  },
  {
    id: 'lighter',
    name: 'Lighter Midtones',
    state: {
      ...DEFAULT_CURVES_STATE,
      rgb: [
        { x: 0, y: 0 },
        { x: 128, y: 162 },
        { x: 255, y: 255 },
      ],
    },
  },
  {
    id: 'darker',
    name: 'Darker Midtones',
    state: {
      ...DEFAULT_CURVES_STATE,
      rgb: [
        { x: 0, y: 0 },
        { x: 128, y: 94 },
        { x: 255, y: 255 },
      ],
    },
  },
  {
    id: 'negative',
    name: 'Negative Invert',
    state: {
      ...DEFAULT_CURVES_STATE,
      rgb: [
        { x: 0, y: 255 },
        { x: 255, y: 0 },
      ],
    },
  },
];

/**
 * Generates a smooth 256-entry LUT using Fritsch-Carlson monotone cubic interpolation
 * so curves never ring or overshoot between user control points.
 */
export function buildCurveLut(rawPoints: CurvePoint[]): Uint8Array {
  const lut = new Uint8Array(256);
  if (!rawPoints || rawPoints.length === 0) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  // Sort by x and deduplicate identical x coordinates
  const sorted = [...rawPoints]
    .map((p) => ({
      x: Math.max(0, Math.min(255, Math.round(p.x))),
      y: Math.max(0, Math.min(255, Math.round(p.y))),
    }))
    .sort((a, b) => a.x - b.x);

  const pts: CurvePoint[] = [];
  for (const p of sorted) {
    if (pts.length > 0 && pts[pts.length - 1].x === p.x) {
      pts[pts.length - 1] = p;
    } else {
      pts.push(p);
    }
  }

  if (pts.length === 1) {
    lut.fill(pts[0].y);
    return lut;
  }

  const n = pts.length;
  const dx = new Float64Array(n - 1);
  const dy = new Float64Array(n - 1);
  const slope = new Float64Array(n - 1);

  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    dy[i] = pts[i + 1].y - pts[i].y;
    slope[i] = dx[i] === 0 ? 0 : dy[i] / dx[i];
  }

  // Compute tangents with Fritsch-Carlson monotonicity constraints
  const m = new Float64Array(n);
  m[0] = slope[0];
  m[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      m[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const alpha = m[i] / slope[i];
      const beta = m[i + 1] / slope[i];
      const norm = alpha * alpha + beta * beta;
      if (norm > 9) {
        const tau = 3 / Math.sqrt(norm);
        m[i] = tau * alpha * slope[i];
        m[i + 1] = tau * beta * slope[i];
      }
    }
  }

  // Evaluate spline for x = 0..255
  let seg = 0;
  for (let x = 0; x < 256; x++) {
    if (x <= pts[0].x) {
      lut[x] = pts[0].y;
      continue;
    }
    if (x >= pts[n - 1].x) {
      lut[x] = pts[n - 1].y;
      continue;
    }
    while (seg < n - 2 && x > pts[seg + 1].x) {
      seg++;
    }
    const h = dx[seg];
    const t = h === 0 ? 0 : (x - pts[seg].x) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    const val = h00 * pts[seg].y + h10 * h * m[seg] + h01 * pts[seg + 1].y + h11 * h * m[seg + 1];
    lut[x] = Math.max(0, Math.min(255, Math.round(val)));
  }

  return lut;
}

/**
 * Applies master RGB + per-channel R, G, B curves to an RGBA pixel buffer.
 */
export function applyCurves(src: Uint8ClampedArray, state: CurvesState): Uint8ClampedArray {
  const rgbLut = buildCurveLut(state.rgb);
  const rLut = buildCurveLut(state.r);
  const gLut = buildCurveLut(state.g);
  const bLut = buildCurveLut(state.b);

  // Compose final channel LUTs: channel -> master RGB
  const finalR = new Uint8Array(256);
  const finalG = new Uint8Array(256);
  const finalB = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    finalR[i] = rgbLut[rLut[i]];
    finalG[i] = rgbLut[gLut[i]];
    finalB[i] = rgbLut[bLut[i]];
  }

  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    out[i] = finalR[src[i]];
    out[i + 1] = finalG[src[i + 1]];
    out[i + 2] = finalB[src[i + 2]];
    out[i + 3] = src[i + 3];
  }
  return out;
}
