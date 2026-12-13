import type { VectorAnchor, VectorShape } from '../types/editor';
import { rgbToHex } from './color';
import type { Point2D } from './vector';

export type TracePresetId =
  | 'hyper-logo'
  | 'ink-splat'
  | 'clean-logo'
  | 'multi-color-8'
  | 'high-fidelity-16'
  | 'line-art';

export interface VectorTraceOptions {
  preset: TracePresetId;
  mode: 'monochrome' | 'color' | 'line-art';
  colorCount: number; // 2..24 (for color mode)
  threshold: number; // 10..245 (for monochrome / line-art)
  detailEpsilon: number; // 0.35..6.0 px (lower = hyper detail for splats & micro-corners)
  cornerAngleDeg: number; // 25..160 deg (corners sharper than this stay crisp)
  minAreaPx: number; // 1..200 (1 preserves tiny ink splats & droplets!)
  smoothness: number; // 0..100 (cubic Bezier handle tension)
  ignoreWhiteBg: boolean;
  invertMask: boolean;
  outputStyle: 'fill' | 'stroke' | 'both';
  strokeWidth: number;
  monoColor: string;
}

export const TRACE_PRESETS: Record<TracePresetId, { label: string; description: string; options: Partial<VectorTraceOptions> }> = {
  'hyper-logo': {
    label: 'Hyper-Detail Logo',
    description: 'Razor-sharp corners and sub-pixel contours for intricate emblems & typography',
    options: {
      mode: 'color',
      colorCount: 6,
      detailEpsilon: 0.65,
      cornerAngleDeg: 120,
      minAreaPx: 4,
      smoothness: 48,
      ignoreWhiteBg: true,
      outputStyle: 'fill',
      strokeWidth: 0,
    },
  },
  'ink-splat': {
    label: 'Ink Splat & Grunge',
    description: 'Preserves microscopic droplets, organic splatters, and jagged ink edges',
    options: {
      mode: 'monochrome',
      threshold: 145,
      detailEpsilon: 0.45,
      cornerAngleDeg: 135,
      minAreaPx: 1,
      smoothness: 38,
      ignoreWhiteBg: true,
      invertMask: false,
      outputStyle: 'fill',
      strokeWidth: 0,
    },
  },
  'clean-logo': {
    label: 'Minimal Brand Mark',
    description: 'Ultra-smooth Bezier curves with minimal anchor points for geometric logos',
    options: {
      mode: 'monochrome',
      threshold: 128,
      detailEpsilon: 1.8,
      cornerAngleDeg: 105,
      minAreaPx: 18,
      smoothness: 68,
      ignoreWhiteBg: true,
      invertMask: false,
      outputStyle: 'fill',
      strokeWidth: 0,
    },
  },
  'multi-color-8': {
    label: '8-Color Graphic Vector',
    description: 'Quantized 8-color posterized vector illustration with crisp shapes',
    options: {
      mode: 'color',
      colorCount: 8,
      detailEpsilon: 1.1,
      cornerAngleDeg: 115,
      minAreaPx: 10,
      smoothness: 55,
      ignoreWhiteBg: false,
      outputStyle: 'fill',
      strokeWidth: 0,
    },
  },
  'high-fidelity-16': {
    label: '16-Color Hyper Art',
    description: 'High-fidelity multi-color vectorization for complex badges and artwork',
    options: {
      mode: 'color',
      colorCount: 16,
      detailEpsilon: 0.85,
      cornerAngleDeg: 120,
      minAreaPx: 6,
      smoothness: 50,
      ignoreWhiteBg: false,
      outputStyle: 'fill',
      strokeWidth: 0,
    },
  },
  'line-art': {
    label: 'Technical Line Art',
    description: 'Extracts crisp outlines and wireframe contours for sketches & blueprints',
    options: {
      mode: 'line-art',
      threshold: 110,
      detailEpsilon: 0.85,
      cornerAngleDeg: 115,
      minAreaPx: 4,
      smoothness: 52,
      ignoreWhiteBg: true,
      outputStyle: 'stroke',
      strokeWidth: 2,
    },
  },
};

export const DEFAULT_TRACE_OPTIONS: VectorTraceOptions = {
  preset: 'hyper-logo',
  mode: 'color',
  colorCount: 6,
  threshold: 135,
  detailEpsilon: 0.75,
  cornerAngleDeg: 120,
  minAreaPx: 4,
  smoothness: 50,
  ignoreWhiteBg: true,
  invertMask: false,
  outputStyle: 'fill',
  strokeWidth: 0,
  monoColor: '#111111',
};

export interface VectorTraceResult {
  shapes: VectorShape[];
  pathCount: number;
  anchorCount: number;
  palette: string[];
  elapsedMs: number;
}

/**
 * Perpendicular distance from point p to segment a-b.
 */
function pointToSegmentDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Ramer-Douglas-Peucker polyline simplification (preserves high-detail splats when epsilon is small).
 */
export function simplifyPolylineRDP(points: Point2D[], epsilon: number): Point2D[] {
  if (points.length <= 3 || epsilon <= 0) return points.slice();

  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];

  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    let maxDist = 0;
    let index = -1;
    const a = points[start];
    const b = points[end];
    for (let i = start + 1; i < end; i++) {
      const d = pointToSegmentDist(points[i], a, b);
      if (d > maxDist) {
        maxDist = d;
        index = i;
      }
    }
    if (maxDist > epsilon && index !== -1) {
      keep[index] = 1;
      stack.push([start, index], [index, end]);
    }
  }

  const out: Point2D[] = [];
  for (let i = 0; i < points.length; i++) {
    if (keep[i]) out.push(points[i]);
  }
  return out;
}

/**
 * Signed polygon area (Shoelace formula) — used to filter speckles/noise and order contours.
 */
export function computePolygonArea(points: Point2D[]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) * 0.5;
}

/**
 * Converts a simplified closed polyline into cubic Bezier VectorAnchors with corner preservation.
 * Vertices with interior angle sharper than cornerAngleDeg remain crisp corners; smoother vertices
 * get Catmull-Rom / Hobby-style tangent handles scaled by smoothness (0..100).
 */
export function fitBezierAnchors(
  points: Point2D[],
  cornerAngleDeg: number,
  smoothness: number,
): VectorAnchor[] {
  const n = points.length;
  if (n === 0) return [];
  if (n < 3 || smoothness <= 0) {
    return points.map((p) => ({ x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)) }));
  }

  const tension = Math.max(0, Math.min(0.42, (smoothness / 100) * 0.34));
  const anchors: VectorAnchor[] = [];

  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 0.001 || len2 < 0.001) {
      anchors.push({ x: Number(curr.x.toFixed(2)), y: Number(curr.y.toFixed(2)) });
      continue;
    }

    const dot = (v1x * v2x + v1y * v2y) / (len1 * len2);
    const angleDeg = (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;

    // Sharp corner detection: keep hard corner without smooth tangents
    if (angleDeg < cornerAngleDeg) {
      anchors.push({ x: Number(curr.x.toFixed(2)), y: Number(curr.y.toFixed(2)) });
      continue;
    }

    // Smooth tangent direction from prev -> next
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const tLen = Math.hypot(tx, ty) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;

    const h1 = Math.min(len1 * 0.45, len1 * tension);
    const h2 = Math.min(len2 * 0.45, len2 * tension);

    anchors.push({
      x: Number(curr.x.toFixed(2)),
      y: Number(curr.y.toFixed(2)),
      cp1x: Number((curr.x - ux * h1).toFixed(2)),
      cp1y: Number((curr.y - uy * h1).toFixed(2)),
      cp2x: Number((curr.x + ux * h2).toFixed(2)),
      cp2y: Number((curr.y + uy * h2).toFixed(2)),
    });
  }

  return anchors;
}

/**
 * Extracts closed sub-pixel contours from a binary mask using Marching Squares.
 * Supports arbitrary topology, interior holes, and fine 1px ink splats.
 */
export function extractBinaryContours(
  mask: Uint8Array,
  width: number,
  height: number,
): Point2D[][] {
  // Build directed half-edges on a 1px padded grid so boundaries touching canvas edges close cleanly
  const pw = width + 2;
  const ph = height + 2;
  const get = (x: number, y: number): number => {
    if (x <= 0 || y <= 0 || x > width || y > height) return 0;
    return mask[(y - 1) * width + (x - 1)];
  };

  // Adjacency map from quantized edge-midpoint key -> list of next edge-midpoint keys
  // Coordinates are in doubled integer space (2*x, 2*y) for exact matching without float drift
  const nextMap = new Map<number, number[]>();
  const stride = (pw + 2) * 2;
  const keyOf = (x2: number, y2: number) => y2 * stride + x2;

  const addSeg = (ax: number, ay: number, bx: number, by: number) => {
    const k1 = keyOf(ax, ay);
    const k2 = keyOf(bx, by);
    let list = nextMap.get(k1);
    if (!list) {
      list = [];
      nextMap.set(k1, list);
    }
    list.push(k2);
  };

  for (let y = 0; y < ph - 1; y++) {
    for (let x = 0; x < pw - 1; x++) {
      const tl = get(x, y);
      const tr = get(x + 1, y);
      const br = get(x + 1, y + 1);
      const bl = get(x, y + 1);
      const code = (tl << 3) | (tr << 2) | (br << 1) | bl;
      if (code === 0 || code === 15) continue;

      // Edge midpoints in doubled grid coords (subtracting 1-cell padding offset later)
      const topX = 2 * x + 1, topY = 2 * y;
      const rightX = 2 * x + 2, rightY = 2 * y + 1;
      const bottomX = 2 * x + 1, bottomY = 2 * y + 2;
      const leftX = 2 * x, leftY = 2 * y + 1;

      // Consistent clockwise winding around foreground (mask === 1)
      switch (code) {
        case 1: addSeg(bottomX, bottomY, leftX, leftY); break;
        case 2: addSeg(rightX, rightY, bottomX, bottomY); break;
        case 3: addSeg(rightX, rightY, leftX, leftY); break;
        case 4: addSeg(topX, topY, rightX, rightY); break;
        case 5:
          addSeg(topX, topY, leftX, leftY);
          addSeg(bottomX, bottomY, rightX, rightY);
          break;
        case 6: addSeg(topX, topY, bottomX, bottomY); break;
        case 7: addSeg(topX, topY, leftX, leftY); break;
        case 8: addSeg(leftX, leftY, topX, topY); break;
        case 9: addSeg(bottomX, bottomY, topX, topY); break;
        case 10:
          addSeg(leftX, leftY, bottomX, bottomY);
          addSeg(rightX, rightY, topX, topY);
          break;
        case 11: addSeg(rightX, rightY, topX, topY); break;
        case 12: addSeg(leftX, leftY, rightX, rightY); break;
        case 13: addSeg(bottomX, bottomY, rightX, rightY); break;
        case 14: addSeg(leftX, leftY, bottomX, bottomY); break;
      }
    }
  }

  const loops: Point2D[][] = [];

  for (const [startKey] of nextMap) {
    while ((nextMap.get(startKey)?.length || 0) > 0) {
      const loop: Point2D[] = [];
      let curr = startKey;
      let guard = 0;
      while (guard < 200_000) {
        guard++;
        const nexts = nextMap.get(curr);
        if (!nexts || nexts.length === 0) break;
        const next = nexts.pop()!;
        const x2 = curr % stride;
        const y2 = Math.floor(curr / stride);
        // Convert back from padded doubled grid to image coordinates
        loop.push({ x: x2 * 0.5 - 0.5, y: y2 * 0.5 - 0.5 });
        curr = next;
        if (curr === startKey) break;
      }
      if (loop.length >= 3) {
        loops.push(loop);
      }
    }
  }

  return loops;
}

/**
 * Deterministic K-Means++ palette quantization for multi-color logo & artwork vectorization.
 */
function quantizePixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  k: number,
  ignoreWhiteBg: boolean,
): { labels: Int16Array; palette: Array<{ r: number; g: number; b: number; count: number }> } {
  const total = width * height;
  const sampleStep = Math.max(1, Math.floor(total / 6000));
  const samples: Array<[number, number, number]> = [];

  for (let i = 0; i < total; i += sampleStep) {
    const idx = i * 4;
    if (data[idx + 3] < 40) continue;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    if (ignoreWhiteBg && r > 240 && g > 240 && b > 240) continue;
    samples.push([r, g, b]);
  }

  if (samples.length === 0) {
    return { labels: new Int16Array(total).fill(-1), palette: [] };
  }

  const targetK = Math.max(1, Math.min(k, samples.length));
  // Deterministic farthest-point seeding (avoids random flicker between runs)
  const centroids: Array<[number, number, number]> = [samples[0]];
  while (centroids.length < targetK) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let s = 0; s < samples.length; s++) {
      const [r, g, b] = samples[s];
      let minD = Infinity;
      for (const [cr, cg, cb] of centroids) {
        const d = (r - cr) * (r - cr) + (g - cg) * (g - cg) + (b - cb) * (b - cb);
        if (d < minD) minD = d;
      }
      if (minD > bestDist) {
        bestDist = minD;
        bestIdx = s;
      }
    }
    if (bestDist <= 12) break;
    centroids.push(samples[bestIdx]);
  }

  // 7 fast K-means iterations on samples
  const realK = centroids.length;
  for (let iter = 0; iter < 7; iter++) {
    const sums = Array.from({ length: realK }, () => [0, 0, 0, 0]);
    for (const [r, g, b] of samples) {
      let best = 0;
      let minD = Infinity;
      for (let c = 0; c < realK; c++) {
        const [cr, cg, cb] = centroids[c];
        const d = (r - cr) * (r - cr) + (g - cg) * (g - cg) + (b - cb) * (b - cb);
        if (d < minD) {
          minD = d;
          best = c;
        }
      }
      sums[best][0] += r;
      sums[best][1] += g;
      sums[best][2] += b;
      sums[best][3] += 1;
    }
    for (let c = 0; c < realK; c++) {
      if (sums[c][3] > 0) {
        centroids[c] = [
          Math.round(sums[c][0] / sums[c][3]),
          Math.round(sums[c][1] / sums[c][3]),
          Math.round(sums[c][2] / sums[c][3]),
        ];
      }
    }
  }

  // Assign every pixel
  const labels = new Int16Array(total).fill(-1);
  const counts = new Int32Array(realK);
  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    if (data[idx + 3] < 40) continue;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    if (ignoreWhiteBg && r > 240 && g > 240 && b > 240) continue;
    let best = 0;
    let minD = Infinity;
    for (let c = 0; c < realK; c++) {
      const [cr, cg, cb] = centroids[c];
      const d = (r - cr) * (r - cr) + (g - cg) * (g - cg) + (b - cb) * (b - cb);
      if (d < minD) {
        minD = d;
        best = c;
      }
    }
    labels[i] = best;
    counts[best]++;
  }

  const palette = centroids.map(([r, g, b], idx) => ({ r, g, b, count: counts[idx] }));
  return { labels, palette };
}

/**
 * Downsamples RGBA pixel data to fit within maxDim while preserving sharp detail for fast interactive tracing.
 */
function downsampleForTrace(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  maxDim: number,
): { data: Uint8ClampedArray; width: number; height: number; scaleX: number; scaleY: number } {
  const longest = Math.max(width, height);
  if (longest <= maxDim) {
    return { data, width, height, scaleX: 1, scaleY: 1 };
  }
  const ratio = maxDim / longest;
  const tw = Math.max(8, Math.round(width * ratio));
  const th = Math.max(8, Math.round(height * ratio));
  const out = new Uint8ClampedArray(tw * th * 4);
  const sx = width / tw;
  const sy = height / th;
  for (let y = 0; y < th; y++) {
    const srcY = Math.min(height - 1, Math.floor((y + 0.5) * sy));
    for (let x = 0; x < tw; x++) {
      const srcX = Math.min(width - 1, Math.floor((x + 0.5) * sx));
      const si = (srcY * width + srcX) * 4;
      const di = (y * tw + x) * 4;
      out[di] = data[si];
      out[di + 1] = data[si + 1];
      out[di + 2] = data[si + 2];
      out[di + 3] = data[si + 3];
    }
  }
  return { data: out, width: tw, height: th, scaleX: sx, scaleY: sy };
}

/**
 * Traces raster RGBA pixel data into hyper-detailed editable cubic Bezier VectorShape[].
 */
export function traceImageToVectors(
  rgba: Uint8ClampedArray,
  srcWidth: number,
  srcHeight: number,
  options: VectorTraceOptions,
  maxTraceDim = 360,
): VectorTraceResult {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const ds = downsampleForTrace(rgba, srcWidth, srcHeight, maxTraceDim);
  const { data, width, height, scaleX, scaleY } = ds;
  const areaScale = scaleX * scaleY;
  const minAreaScaled = Math.max(0.5, options.minAreaPx / areaScale);
  const epsScaled = Math.max(0.25, options.detailEpsilon / Math.max(scaleX, scaleY));

  const shapes: VectorShape[] = [];
  const paletteHex: string[] = [];
  let totalAnchors = 0;

  const pushContoursAsShapes = (contours: Point2D[][], fillHex: string) => {
    // Sort largest area first so background regions draw underneath smaller foreground details
    const ranked = contours
      .map((pts) => ({ pts, area: computePolygonArea(pts) }))
      .filter((c) => c.area >= minAreaScaled)
      .sort((a, b) => b.area - a.area);

    for (const item of ranked) {
      if (shapes.length >= 450) break;
      const simplified = simplifyPolylineRDP(item.pts, epsScaled);
      if (simplified.length < 3) continue;
      // Scale back into full document pixel space
      const docPts = simplified.map((p) => ({ x: p.x * scaleX, y: p.y * scaleY }));
      const anchors = fitBezierAnchors(docPts, options.cornerAngleDeg, options.smoothness);
      if (anchors.length < 3) continue;
      totalAnchors += anchors.length;

      const fillEnabled = options.outputStyle === 'fill' || options.outputStyle === 'both';
      const strokeWidth =
        options.outputStyle === 'stroke'
          ? Math.max(1, options.strokeWidth || 2)
          : options.outputStyle === 'both'
            ? Math.max(1, options.strokeWidth || 1)
            : 0;

      shapes.push({
        id: `trc_${shapes.length}_${Math.round(item.area)}`,
        kind: 'path',
        x: 0,
        y: 0,
        width: srcWidth,
        height: srcHeight,
        fill: fillHex,
        fillEnabled,
        stroke: options.outputStyle === 'stroke' ? fillHex : '#111111',
        strokeWidth,
        cornerRadius: 0,
        sides: 0,
        anchors,
        closed: true,
      });
    }
  };

  if (options.mode === 'color') {
    const { labels, palette } = quantizePixels(data, width, height, options.colorCount, options.ignoreWhiteBg);
    // Draw largest color clusters first so fine accent details sit cleanly on top
    const order = palette
      .map((p, idx) => ({ ...p, idx }))
      .filter((p) => p.count > 0)
      .sort((a, b) => b.count - a.count);

    for (const cluster of order) {
      const hex = rgbToHex(cluster.r, cluster.g, cluster.b);
      paletteHex.push(hex);
      const mask = new Uint8Array(width * height);
      for (let i = 0; i < labels.length; i++) {
        if (labels[i] === cluster.idx) mask[i] = 1;
      }
      const contours = extractBinaryContours(mask, width, height);
      pushContoursAsShapes(contours, hex);
    }
  } else if (options.mode === 'line-art') {
    // Sobel edge magnitude mask for line-art / technical vector extraction
    const luma = new Float32Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const idx = i * 4;
      luma[i] = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) * (data[idx + 3] / 255);
    }
    const mask = new Uint8Array(width * height);
    const edgeThreshold = Math.max(15, 255 - options.threshold);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const gx =
          -luma[(y - 1) * width + (x - 1)] + luma[(y - 1) * width + (x + 1)] -
          2 * luma[y * width + (x - 1)] + 2 * luma[y * width + (x + 1)] -
          luma[(y + 1) * width + (x - 1)] + luma[(y + 1) * width + (x + 1)];
        const gy =
          -luma[(y - 1) * width + (x - 1)] - 2 * luma[(y - 1) * width + x] - luma[(y - 1) * width + (x + 1)] +
          luma[(y + 1) * width + (x - 1)] + 2 * luma[(y + 1) * width + x] + luma[(y + 1) * width + (x + 1)];
        if (Math.hypot(gx, gy) >= edgeThreshold) {
          mask[y * width + x] = 1;
        }
      }
    }
    paletteHex.push(options.monoColor);
    const contours = extractBinaryContours(mask, width, height);
    pushContoursAsShapes(contours, options.monoColor);
  } else {
    // Monochrome / Ink Splat / Silhouette threshold tracing
    const mask = new Uint8Array(width * height);
    for (let i = 0; i < width * height; i++) {
      const idx = i * 4;
      const a = data[idx + 3];
      if (a < 32) continue;
      const luma = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const hit = options.invertMask ? luma >= options.threshold : luma <= options.threshold;
      if (hit) mask[i] = 1;
    }
    paletteHex.push(options.monoColor);
    const contours = extractBinaryContours(mask, width, height);
    pushContoursAsShapes(contours, options.monoColor);
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return {
    shapes,
    pathCount: shapes.length,
    anchorCount: totalAnchors,
    palette: paletteHex,
    elapsedMs: Math.max(1, Math.round(t1 - t0)),
  };
}

/**
 * Generates a high-detail organic vector Ink Splat (main splash + radial satellite droplets)
 * as editable cubic Bezier VectorShape[] for logo design & vector accents.
 */
export function generateVectorInkSplat(
  cx: number,
  cy: number,
  radius: number,
  color: string,
  seed = 42,
): VectorShape[] {
  // Deterministic PRNG (Mulberry32)
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const shapes: VectorShape[] = [];
  // Main organic splash blob with jagged protruding arms
  const lobes = 28;
  const mainPts: Point2D[] = [];
  for (let i = 0; i < lobes; i++) {
    const angle = (i / lobes) * Math.PI * 2;
    const spike = i % 3 === 0 ? 1.15 + rand() * 0.65 : 0.58 + rand() * 0.42;
    const r = radius * spike;
    mainPts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }
  shapes.push({
    id: `splat_main_${seed}`,
    kind: 'path',
    x: cx - radius * 2,
    y: cy - radius * 2,
    width: radius * 4,
    height: radius * 4,
    fill: color,
    fillEnabled: true,
    stroke: color,
    strokeWidth: 0,
    cornerRadius: 0,
    sides: 0,
    anchors: fitBezierAnchors(mainPts, 85, 62),
    closed: true,
  });

  // 14 hyper-detail satellite droplets & micro-splatters
  for (let d = 0; d < 14; d++) {
    const a = rand() * Math.PI * 2;
    const dist = radius * (1.15 + rand() * 1.15);
    const dr = Math.max(3, radius * (0.04 + rand() * 0.16));
    const dx = cx + Math.cos(a) * dist;
    const dy = cy + Math.sin(a) * dist;
    const dropPts: Point2D[] = [];
    const segs = 8;
    for (let j = 0; j < segs; j++) {
      const ja = (j / segs) * Math.PI * 2;
      const stretch = j === 0 ? 1.45 : 0.8 + rand() * 0.35;
      dropPts.push({
        x: dx + Math.cos(ja + a) * dr * stretch,
        y: dy + Math.sin(ja + a) * dr * (0.75 + rand() * 0.35),
      });
    }
    shapes.push({
      id: `splat_drop_${seed}_${d}`,
      kind: 'path',
      x: dx - dr * 2,
      y: dy - dr * 2,
      width: dr * 4,
      height: dr * 4,
      fill: color,
      fillEnabled: true,
      stroke: color,
      strokeWidth: 0,
      cornerRadius: 0,
      sides: 0,
      anchors: fitBezierAnchors(dropPts, 70, 72),
      closed: true,
    });
  }

  return shapes;
}
