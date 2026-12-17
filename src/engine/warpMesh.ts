/**
 * Interactive 4-Corner Perspective Homography & 3x3 Cubic Bezier Mesh Warp Engine
 * Pure zero-DOM geometry & pixel resampling so both Canvas2D and node:test can execute it.
 */
import type { Point2D, WarpPresetId } from '../types/editor';

export type Matrix3x3 = [number, number, number, number, number, number, number, number, number];

export function createDefaultCorners(width: number, height: number): [Point2D, Point2D, Point2D, Point2D] {
  return [
    { x: 0, y: 0 },
    { x: width, y: 0 },
    { x: width, y: height },
    { x: 0, y: height },
  ];
}

/**
 * Generates a 4x4 grid (16 control points) representing a 3x3 bicubic Bezier patch.
 */
export function createDefaultMeshPoints(width: number, height: number): Point2D[] {
  const pts: Point2D[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      pts.push({
        x: (col / 3) * width,
        y: (row / 3) * height,
      });
    }
  }
  return pts;
}

/**
 * Generates expressive Photoshop-style warp presets on the 4x4 Bezier mesh lattice.
 */
export function applyWarpPresetToMesh(
  width: number,
  height: number,
  preset: WarpPresetId,
  bend = 0.22,
): Point2D[] {
  const pts = createDefaultMeshPoints(width, height);
  if (preset === 'custom') return pts;

  for (let row = 0; row < 4; row++) {
    const v = row / 3;
    for (let col = 0; col < 4; col++) {
      const u = col / 3;
      const idx = row * 4 + col;
      const p = pts[idx];
      const cx = (u - 0.5) * 2; // -1..1
      const cy = (v - 0.5) * 2; // -1..1

      if (preset === 'arc') {
        const arch = (1 - cx * cx) * height * bend;
        p.y -= arch;
      } else if (preset === 'flag') {
        const wave = Math.sin(u * Math.PI * 2) * height * bend * 0.7;
        p.y += wave;
      } else if (preset === 'bulge') {
        const factor = (1 - cx * cx) * (1 - cy * cy);
        p.x += cx * width * bend * 0.45 * (1 - cy * cy);
        p.y += cy * height * bend * 0.65 * (1 - cx * cx) + factor * 0;
      } else if (preset === 'tilt') {
        // Perspective trapezoid pinch at top
        const pinch = (1 - v) * width * bend * 0.6;
        p.x = u * (width - 2 * pinch) + pinch;
        p.y = v * height * (1 - 0.1 * bend);
      } else if (preset === 'cylinder') {
        // Vertical barrel wrap
        const lift = Math.sin(u * Math.PI) * height * bend * 0.55;
        p.y += (v < 0.5 ? -1 : 1) * lift * 0.65;
        p.x += Math.sin(cx * Math.PI * 0.5) * width * bend * 0.08;
      }
    }
  }
  return pts;
}

/**
 * Solves an 8x8 linear system via Gaussian elimination with partial pivoting
 * to compute a 3x3 projective homography mapping unit square / srcQuad -> dstQuad.
 */
export function computeHomography(
  src: [Point2D, Point2D, Point2D, Point2D],
  dst: [Point2D, Point2D, Point2D, Point2D],
): Matrix3x3 | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;
    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(A[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-10) return null;
    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
      [b[col], b[pivotRow]] = [b[pivotRow], b[col]];
    }
    const diag = A[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = A[r][col] / diag;
      for (let c = col; c < n; c++) {
        A[r][c] -= factor * A[col][c];
      }
      b[r] -= factor * b[col];
    }
  }

  const h = new Array<number>(8).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = b[r];
    for (let c = r + 1; c < n; c++) {
      sum -= A[r][c] * h[c];
    }
    h[r] = sum / A[r][r];
  }

  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function applyHomography(H: Matrix3x3, x: number, y: number): Point2D {
  const denom = H[6] * x + H[7] * y + H[8];
  if (Math.abs(denom) < 1e-10) return { x: 0, y: 0 };
  return {
    x: (H[0] * x + H[1] * y + H[2]) / denom,
    y: (H[3] * x + H[4] * y + H[5]) / denom,
  };
}

function bernstein3(t: number): [number, number, number, number] {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return [mt2 * mt, 3 * mt2 * t, 3 * mt * t2, t2 * t];
}

/**
 * Evaluates a point on a 4x4 bicubic Bezier patch at normalized (u, v) in [0, 1].
 */
export function evaluateBezierPatch(meshPoints: Point2D[], u: number, v: number): Point2D {
  const bu = bernstein3(Math.max(0, Math.min(1, u)));
  const bv = bernstein3(Math.max(0, Math.min(1, v)));
  let x = 0;
  let y = 0;
  for (let r = 0; r < 4; r++) {
    const wr = bv[r];
    for (let c = 0; c < 4; c++) {
      const w = wr * bu[c];
      const pt = meshPoints[r * 4 + c];
      x += pt.x * w;
      y += pt.y * w;
    }
  }
  return { x, y };
}

/**
 * Samples bilinear RGBA from a source buffer with clean transparent boundary falloff.
 */
function sampleBilinear(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  sx: number,
  sy: number,
  out: Uint8ClampedArray,
  outIdx: number,
): void {
  if (sx < 0 || sy < 0 || sx >= srcW - 0.001 || sy >= srcH - 0.001) return;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const x1 = Math.min(srcW - 1, x0 + 1);
  const y1 = Math.min(srcH - 1, y0 + 1);
  const fx = sx - x0;
  const fy = sy - y0;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const i00 = (y0 * srcW + x0) * 4;
  const i10 = (y0 * srcW + x1) * 4;
  const i01 = (y1 * srcW + x0) * 4;
  const i11 = (y1 * srcW + x1) * 4;

  out[outIdx] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
  out[outIdx + 1] = Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11);
  out[outIdx + 2] = Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11);
  out[outIdx + 3] = Math.round(src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11);
}

/**
 * Pure RGBA Perspective Warp using inverse projective homography (dst -> src).
 */
export function warpPerspectivePixels(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  dstCorners: [Point2D, Point2D, Point2D, Point2D],
  outWidth = width,
  outHeight = height,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(outWidth * outHeight * 4);
  const srcQuad = createDefaultCorners(width, height);
  // Inverse homography maps destination pixels directly back into source coordinates
  const invH = computeHomography(dstCorners, srcQuad);
  if (!invH) return out;

  // Compute tight bounding box of destination quad to skip empty rows
  const minX = Math.max(0, Math.floor(Math.min(dstCorners[0].x, dstCorners[1].x, dstCorners[2].x, dstCorners[3].x)));
  const maxX = Math.min(outWidth - 1, Math.ceil(Math.max(dstCorners[0].x, dstCorners[1].x, dstCorners[2].x, dstCorners[3].x)));
  const minY = Math.max(0, Math.floor(Math.min(dstCorners[0].y, dstCorners[1].y, dstCorners[2].y, dstCorners[3].y)));
  const maxY = Math.min(outHeight - 1, Math.ceil(Math.max(dstCorners[0].y, dstCorners[1].y, dstCorners[2].y, dstCorners[3].y)));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const p = applyHomography(invH, x + 0.5, y + 0.5);
      if (p.x >= 0 && p.x < width && p.y >= 0 && p.y < height) {
        sampleBilinear(srcData, width, height, p.x, p.y, out, (y * outWidth + x) * 4);
      }
    }
  }
  return out;
}

/**
 * Rasterizes a single triangle from destination space back into source UV space via barycentric coordinates.
 */
function rasterizeTriangleUV(
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  out: Uint8ClampedArray,
  outW: number,
  outH: number,
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  uv0: Point2D,
  uv1: Point2D,
  uv2: Point2D,
): void {
  const minX = Math.max(0, Math.floor(Math.min(p0.x, p1.x, p2.x)));
  const maxX = Math.min(outW - 1, Math.ceil(Math.max(p0.x, p1.x, p2.x)));
  const minY = Math.max(0, Math.floor(Math.min(p0.y, p1.y, p2.y)));
  const maxY = Math.min(outH - 1, Math.ceil(Math.max(p0.y, p1.y, p2.y)));

  const denom = (p1.y - p2.y) * (p0.x - p2.x) + (p2.x - p1.x) * (p0.y - p2.y);
  if (Math.abs(denom) < 1e-6) return;
  const invDenom = 1 / denom;

  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5;
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      const w0 = ((p1.y - p2.y) * (px - p2.x) + (p2.x - p1.x) * (py - p2.y)) * invDenom;
      if (w0 < -0.001) continue;
      const w1 = ((p2.y - p0.y) * (px - p2.x) + (p0.x - p2.x) * (py - p2.y)) * invDenom;
      if (w1 < -0.001) continue;
      const w2 = 1 - w0 - w1;
      if (w2 < -0.001) continue;

      const u = w0 * uv0.x + w1 * uv1.x + w2 * uv2.x;
      const v = w0 * uv0.y + w1 * uv1.y + w2 * uv2.y;
      sampleBilinear(srcData, srcW, srcH, u * (srcW - 1), v * (srcH - 1), out, (y * outW + x) * 4);
    }
  }
}

/**
 * Pure RGBA 3x3 Bicubic Bezier Mesh Warp via subdivided micro-quad inverse barycentric sampling.
 */
export function warpMeshPixels(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  meshPoints: Point2D[],
  outWidth = width,
  outHeight = height,
  subdivisions = 18,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(outWidth * outHeight * 4);
  if (meshPoints.length !== 16) return out;

  const steps = Math.max(6, Math.min(36, subdivisions));
  const grid: Point2D[][] = [];
  for (let r = 0; r <= steps; r++) {
    const v = r / steps;
    const row: Point2D[] = [];
    for (let c = 0; c <= steps; c++) {
      const u = c / steps;
      row.push(evaluateBezierPatch(meshPoints, u, v));
    }
    grid.push(row);
  }

  for (let r = 0; r < steps; r++) {
    const v0 = r / steps;
    const v1 = (r + 1) / steps;
    for (let c = 0; c < steps; c++) {
      const u0 = c / steps;
      const u1 = (c + 1) / steps;
      const tl = grid[r][c];
      const tr = grid[r][c + 1];
      const br = grid[r + 1][c + 1];
      const bl = grid[r + 1][c];
      const uvTL = { x: u0, y: v0 };
      const uvTR = { x: u1, y: v0 };
      const uvBR = { x: u1, y: v1 };
      const uvBL = { x: u0, y: v1 };

      rasterizeTriangleUV(srcData, width, height, out, outWidth, outHeight, tl, tr, br, uvTL, uvTR, uvBR);
      rasterizeTriangleUV(srcData, width, height, out, outWidth, outHeight, tl, br, bl, uvTL, uvBR, uvBL);
    }
  }

  return out;
}
