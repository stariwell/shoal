import type { SelectionRegion } from '../types/editor';

export interface MaskBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes tight bounding box of non-zero pixels in a single-channel 0..255 selection matte.
 */
export function computeMaskBounds(
  mask: Uint8Array,
  width: number,
  height: number,
  threshold = 16,
): MaskBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[rowOff + x] >= threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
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

/**
 * True Photoshop Magic Wand: scanline flood-fill that outputs an exact pixel mask SelectionRegion
 * (NOT a crude bounding-box rectangle!), supporting tolerance and optional contiguous/global mode.
 */
export function createMagicWandMaskSelection(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
  tolerance = 32,
  contiguous = true,
): { selection: SelectionRegion | null; selectedCount: number } {
  const sx = Math.floor(seedX);
  const sy = Math.floor(seedY);
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) {
    return { selection: null, selectedCount: 0 };
  }

  const total = width * height;
  const mask = new Uint8Array(total);
  const seedOff = (sy * width + sx) * 4;
  const sr = rgba[seedOff];
  const sg = rgba[seedOff + 1];
  const sb = rgba[seedOff + 2];
  const sa = rgba[seedOff + 3];
  const tol = Math.max(0, Math.min(255, tolerance));

  const matches = (idx: number): boolean => {
    const off = idx * 4;
    return (
      Math.abs(rgba[off] - sr) <= tol &&
      Math.abs(rgba[off + 1] - sg) <= tol &&
      Math.abs(rgba[off + 2] - sb) <= tol &&
      Math.abs(rgba[off + 3] - sa) <= tol
    );
  };

  let count = 0;

  if (!contiguous) {
    for (let i = 0; i < total; i++) {
      if (matches(i)) {
        mask[i] = 255;
        count++;
      }
    }
  } else {
    const visited = new Uint8Array(total);
    const stack = new Int32Array(total);
    let sp = 0;
    const startIdx = sy * width + sx;
    stack[sp++] = startIdx;
    visited[startIdx] = 1;

    while (sp > 0) {
      const idx = stack[--sp];
      if (!matches(idx)) continue;
      mask[idx] = 255;
      count++;
      const x = idx % width;
      const y = (idx - x) / width;

      if (x > 0) {
        const left = idx - 1;
        if (!visited[left]) {
          visited[left] = 1;
          stack[sp++] = left;
        }
      }
      if (x + 1 < width) {
        const right = idx + 1;
        if (!visited[right]) {
          visited[right] = 1;
          stack[sp++] = right;
        }
      }
      if (y > 0) {
        const up = idx - width;
        if (!visited[up]) {
          visited[up] = 1;
          stack[sp++] = up;
        }
      }
      if (y + 1 < height) {
        const down = idx + width;
        if (!visited[down]) {
          visited[down] = 1;
          stack[sp++] = down;
        }
      }
    }
  }

  if (count === 0) return { selection: null, selectedCount: 0 };
  const bounds = computeMaskBounds(mask, width, height);
  if (!bounds) return { selection: null, selectedCount: 0 };

  return {
    selection: {
      type: 'mask',
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      mask,
      maskWidth: width,
      maskHeight: height,
      inverted: false,
    },
    selectedCount: count,
  };
}

/**
 * True Photoshop Quick Select Brush:
 * Dragging over an object grows (mode='add') or removes (mode='subtract') a color-aware
 * contiguous region seeded at (cx, cy) within a smart neighborhood radius around the brush.
 */
export function applyQuickSelectBrushDab(opts: {
  existingMask: Uint8Array | null;
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  cx: number;
  cy: number;
  brushRadius: number;
  tolerance: number;
  mode: 'add' | 'subtract';
}): { selection: SelectionRegion | null; changedCount: number } {
  const { existingMask, rgba, width, height, cx, cy, brushRadius, tolerance, mode } = opts;
  const total = width * height;
  const mask = existingMask && existingMask.length === total ? new Uint8Array(existingMask) : new Uint8Array(total);

  const sx = Math.max(0, Math.min(width - 1, Math.round(cx)));
  const sy = Math.max(0, Math.min(height - 1, Math.round(cy)));
  const r = Math.max(4, Math.round(brushRadius));
  const growRadius = Math.max(r * 2.4, r + 24);
  const growR2 = growRadius * growRadius;

  // Sample average seed color inside core brush tip (3x3 average for noise robustness)
  let sr = 0, sg = 0, sb = 0, sa = 0, scnt = 0;
  for (let dy = -1; dy <= 1; dy++) {
    const ny = Math.max(0, Math.min(height - 1, sy + dy));
    for (let dx = -1; dx <= 1; dx++) {
      const nx = Math.max(0, Math.min(width - 1, sx + dx));
      const o = (ny * width + nx) * 4;
      sr += rgba[o];
      sg += rgba[o + 1];
      sb += rgba[o + 2];
      sa += rgba[o + 3];
      scnt++;
    }
  }
  sr /= scnt;
  sg /= scnt;
  sb /= scnt;
  sa /= scnt;

  const tol = Math.max(8, Math.min(180, tolerance));
  const tolSq = tol * tol * 3.2;

  const minX = Math.max(0, Math.floor(sx - growRadius));
  const maxX = Math.min(width - 1, Math.ceil(sx + growRadius));
  const minY = Math.max(0, Math.floor(sy - growRadius));
  const maxY = Math.min(height - 1, Math.ceil(sy + growRadius));
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;

  const visited = new Uint8Array(bw * bh);
  const stack = new Int32Array(bw * bh);
  let sp = 0;

  // Seed inside core brush radius
  const coreR = Math.max(2, Math.round(r * 0.55));
  const coreR2 = coreR * coreR;
  for (let y = Math.max(minY, sy - coreR); y <= Math.min(maxY, sy + coreR); y++) {
    for (let x = Math.max(minX, sx - coreR); x <= Math.min(maxX, sx + coreR); x++) {
      if ((x - sx) * (x - sx) + (y - sy) * (y - sy) <= coreR2) {
        const li = (y - minY) * bw + (x - minX);
        if (!visited[li]) {
          visited[li] = 1;
          stack[sp++] = li;
        }
      }
    }
  }

  let changedCount = 0;
  const targetVal = mode === 'add' ? 255 : 0;

  while (sp > 0) {
    const li = stack[--sp];
    const lx = li % bw;
    const ly = (li - lx) / bw;
    const gx = minX + lx;
    const gy = minY + ly;
    const dist2 = (gx - sx) * (gx - sx) + (gy - sy) * (gy - sy);
    if (dist2 > growR2) continue;

    const gIdx = gy * width + gx;
    const o = gIdx * 4;
    const dr = rgba[o] - sr;
    const dg = rgba[o + 1] - sg;
    const db = rgba[o + 2] - sb;
    const da = rgba[o + 3] - sa;
    const colorDistSq = dr * dr * 0.9 + dg * dg * 1.4 + db * db * 0.7 + da * da;

    // Inside immediate brush core, always include; outside core, respect smart color edge
    if (dist2 > coreR2 && colorDistSq > tolSq) continue;

    if (mask[gIdx] !== targetVal) {
      mask[gIdx] = targetVal;
      changedCount++;
    }

    if (lx > 0 && !visited[li - 1]) {
      visited[li - 1] = 1;
      stack[sp++] = li - 1;
    }
    if (lx + 1 < bw && !visited[li + 1]) {
      visited[li + 1] = 1;
      stack[sp++] = li + 1;
    }
    if (ly > 0 && !visited[li - bw]) {
      visited[li - bw] = 1;
      stack[sp++] = li - bw;
    }
    if (ly + 1 < bh && !visited[li + bw]) {
      visited[li + bw] = 1;
      stack[sp++] = li + bw;
    }
  }

  const bounds = computeMaskBounds(mask, width, height);
  if (!bounds) {
    return { selection: null, changedCount };
  }

  return {
    selection: {
      type: 'mask',
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      mask,
      maskWidth: width,
      maskHeight: height,
      inverted: false,
    },
    changedCount,
  };
}

/**
 * Rasterizes any SelectionRegion (rect, ellipse, lasso, or mask) into a full-document Uint8Array matte (0..255).
 */
export function rasterizeSelectionToMask(
  sel: SelectionRegion,
  docWidth: number,
  docHeight: number,
): Uint8Array {
  const total = docWidth * docHeight;
  let mask: Uint8Array;

  if (sel.type === 'mask' && sel.mask && sel.mask.length === total) {
    mask = new Uint8Array(sel.mask);
  } else {
    mask = new Uint8Array(total);
    if (sel.type === 'rect') {
      const x0 = Math.max(0, Math.floor(sel.x));
      const y0 = Math.max(0, Math.floor(sel.y));
      const x1 = Math.min(docWidth, Math.ceil(sel.x + sel.width));
      const y1 = Math.min(docHeight, Math.ceil(sel.y + sel.height));
      for (let y = y0; y < y1; y++) {
        mask.fill(255, y * docWidth + x0, y * docWidth + x1);
      }
    } else if (sel.type === 'ellipse') {
      const cx = sel.x + sel.width / 2;
      const cy = sel.y + sel.height / 2;
      const rx = Math.max(0.5, Math.abs(sel.width) / 2);
      const ry = Math.max(0.5, Math.abs(sel.height) / 2);
      const x0 = Math.max(0, Math.floor(cx - rx));
      const x1 = Math.min(docWidth - 1, Math.ceil(cx + rx));
      const y0 = Math.max(0, Math.floor(cy - ry));
      const y1 = Math.min(docHeight - 1, Math.ceil(cy + ry));
      for (let y = y0; y <= y1; y++) {
        const ny = (y + 0.5 - cy) / ry;
        const ny2 = ny * ny;
        if (ny2 > 1) continue;
        const rowOff = y * docWidth;
        for (let x = x0; x <= x1; x++) {
          const nx = (x + 0.5 - cx) / rx;
          if (nx * nx + ny2 <= 1) {
            mask[rowOff + x] = 255;
          }
        }
      }
    } else if (sel.type === 'lasso' && sel.points && sel.points.length >= 3) {
      // Scanline even-odd polygon fill
      const pts = sel.points;
      let minY = docHeight;
      let maxY = 0;
      for (const p of pts) {
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const y0 = Math.max(0, Math.floor(minY));
      const y1 = Math.min(docHeight - 1, Math.ceil(maxY));
      const xs: number[] = [];
      for (let y = y0; y <= y1; y++) {
        xs.length = 0;
        const py = y + 0.5;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const a = pts[i];
          const b = pts[j];
          if ((a.y > py) !== (b.y > py)) {
            xs.push(a.x + ((py - a.y) * (b.x - a.x)) / (b.y - a.y));
          }
        }
        xs.sort((a, b) => a - b);
        const rowOff = y * docWidth;
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const startX = Math.max(0, Math.ceil(xs[k]));
          const endX = Math.min(docWidth - 1, Math.floor(xs[k + 1]));
          if (endX >= startX) {
            mask.fill(255, rowOff + startX, rowOff + endX + 1);
          }
        }
      }
    }
  }

  if (sel.inverted) {
    for (let i = 0; i < total; i++) {
      mask[i] = 255 - mask[i];
    }
  }

  return mask;
}

/**
 * Separable morphological expand (>0) / contract (<0) and box-blur feather on a pixel mask.
 */
export function refineSelectionMask(
  sel: SelectionRegion,
  docWidth: number,
  docHeight: number,
  opts: { expandPx?: number; featherPx?: number; smoothPx?: number },
): SelectionRegion | null {
  let mask = rasterizeSelectionToMask({ ...sel, inverted: false }, docWidth, docHeight);
  const expand = Math.round(opts.expandPx ?? 0);
  const feather = Math.max(0, Math.min(40, Math.round(opts.featherPx ?? 0)));
  const smooth = Math.max(0, Math.min(12, Math.round(opts.smoothPx ?? 0)));

  if (expand !== 0) {
    const r = Math.min(32, Math.abs(expand));
    const isDilate = expand > 0;
    const temp = new Uint8Array(mask.length);
    const out = new Uint8Array(mask.length);

    // Horizontal pass
    for (let y = 0; y < docHeight; y++) {
      const row = y * docWidth;
      for (let x = 0; x < docWidth; x++) {
        let best = isDilate ? 0 : 255;
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(docWidth - 1, x + r);
        for (let kx = x0; kx <= x1; kx++) {
          const v = mask[row + kx];
          if (isDilate ? v > best : v < best) best = v;
        }
        temp[row + x] = best;
      }
    }
    // Vertical pass
    for (let y = 0; y < docHeight; y++) {
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(docHeight - 1, y + r);
      for (let x = 0; x < docWidth; x++) {
        let best = isDilate ? 0 : 255;
        for (let ky = y0; ky <= y1; ky++) {
          const v = temp[ky * docWidth + x];
          if (isDilate ? v > best : v < best) best = v;
        }
        out[y * docWidth + x] = best;
      }
    }
    mask = out;
  }

  const blurR = feather + smooth;
  if (blurR > 0) {
    const temp = new Uint8Array(mask.length);
    const out = new Uint8Array(mask.length);
    // Horizontal sliding box blur
    for (let y = 0; y < docHeight; y++) {
      const row = y * docWidth;
      let sum = 0;
      let cnt = 0;
      for (let kx = 0; kx <= Math.min(docWidth - 1, blurR); kx++) {
        sum += mask[row + kx];
        cnt++;
      }
      for (let x = 0; x < docWidth; x++) {
        temp[row + x] = Math.round(sum / cnt);
        const removeX = x - blurR;
        if (removeX >= 0) {
          sum -= mask[row + removeX];
          cnt--;
        }
        const addX = x + blurR + 1;
        if (addX < docWidth) {
          sum += mask[row + addX];
          cnt++;
        }
      }
    }
    // Vertical sliding box blur
    for (let x = 0; x < docWidth; x++) {
      let sum = 0;
      let cnt = 0;
      for (let ky = 0; ky <= Math.min(docHeight - 1, blurR); ky++) {
        sum += temp[ky * docWidth + x];
        cnt++;
      }
      for (let y = 0; y < docHeight; y++) {
        const blurred = Math.round(sum / cnt);
        // Smooth mode re-sharpens soft boundary to remove jagged stair-stepping
        out[y * docWidth + x] = feather > 0 ? blurred : blurred >= 128 ? 255 : 0;
        const removeY = y - blurR;
        if (removeY >= 0) {
          sum -= temp[removeY * docWidth + x];
          cnt--;
        }
        const addY = y + blurR + 1;
        if (addY < docHeight) {
          sum += temp[addY * docWidth + x];
          cnt++;
        }
      }
    }
    mask = out;
  }

  const bounds = computeMaskBounds(mask, docWidth, docHeight, 8);
  if (!bounds) return null;

  return {
    type: 'mask',
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    mask,
    maskWidth: docWidth,
    maskHeight: docHeight,
    featherPx: feather,
    inverted: sel.inverted,
  };
}

/**
 * Extracts boundary pixel coordinates for fast animated marching-ants rendering of arbitrary pixel masks.
 */
export function extractMaskBoundaryPoints(
  mask: Uint8Array,
  width: number,
  height: number,
  bounds?: MaskBounds,
): Int32Array {
  const x0 = bounds ? Math.max(0, bounds.x) : 0;
  const y0 = bounds ? Math.max(0, bounds.y) : 0;
  const x1 = bounds ? Math.min(width - 1, bounds.x + bounds.width - 1) : width - 1;
  const y1 = bounds ? Math.min(height - 1, bounds.y + bounds.height - 1) : height - 1;

  const pts: number[] = [];
  for (let y = y0; y <= y1; y++) {
    const row = y * width;
    for (let x = x0; x <= x1; x++) {
      if (mask[row + x] < 128) continue;
      const isEdge =
        x === 0 ||
        y === 0 ||
        x === width - 1 ||
        y === height - 1 ||
        mask[row + x - 1] < 128 ||
        mask[row + x + 1] < 128 ||
        mask[row - width + x] < 128 ||
        mask[row + width + x] < 128;
      if (isEdge) {
        pts.push(x, y);
      }
    }
  }
  return new Int32Array(pts);
}

/**
 * Renders any SelectionRegion into a reusable alpha-mask HTMLCanvasElement (white=selected, transparent=excluded)
 * for accurate pixel-mask clipping & Layer Mask creation.
 */
export function renderSelectionToMaskCanvas(
  sel: SelectionRegion,
  docWidth: number,
  docHeight: number,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, docWidth);
  c.height = Math.max(1, docHeight);
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const mask = rasterizeSelectionToMask(sel, docWidth, docHeight);
  const img = ctx.createImageData(docWidth, docHeight);
  const d = img.data;
  for (let i = 0; i < mask.length; i++) {
    const a = mask[i];
    if (a > 0) {
      const o = i * 4;
      d[o] = 255;
      d[o + 1] = 255;
      d[o + 2] = 255;
      d[o + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export interface SubjectIsolationOptions {
  /** Sensitivity 1..100 (default 38; higher removes more background) */
  tolerance?: number;
  /** Soft edge feathering radius in px (default 1.2) */
  edgeSoftness?: number;
  /** Remove interior holes that match the background palette (default true) */
  removeInteriorHoles?: boolean;
}

/** Fast approximate sRGB (0..255) -> CIE Lab conversion for perceptual color distance */
function rgbToLabPixel(r: number, g: number, b: number, out: Float32Array, offset: number): void {
  const sr = r / 255;
  const sg = g / 255;
  const sb = b / 255;
  const lr = sr <= 0.04045 ? sr / 12.92 : Math.pow((sr + 0.055) / 1.055, 2.4);
  const lg = sg <= 0.04045 ? sg / 12.92 : Math.pow((sg + 0.055) / 1.055, 2.4);
  const lb = sb <= 0.04045 ? sb / 12.92 : Math.pow((sb + 0.055) / 1.055, 2.4);

  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
  const y = lr * 0.2126729 + lg * 0.7151522 + lb * 0.0721750;
  const z = (lr * 0.0193339 + lg * 0.1191920 + lb * 0.9503041) / 1.08883;

  const fx = x > 0.008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116;
  const fy = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
  const fz = z > 0.008856 ? Math.cbrt(z) : 7.787 * z + 16 / 116;

  out[offset] = 116 * fy - 16;
  out[offset + 1] = 500 * (fx - fy);
  out[offset + 2] = 200 * (fy - fz);
}

/** Downsample RGBA using area averaging for fast, noise-free segmentation analysis */
function downsampleRgba(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const sxRatio = srcW / dstW;
  const syRatio = srcH / dstH;
  for (let y = 0; y < dstH; y++) {
    const sy0 = Math.floor(y * syRatio);
    const sy1 = Math.max(sy0 + 1, Math.min(srcH, Math.ceil((y + 1) * syRatio)));
    for (let x = 0; x < dstW; x++) {
      const sx0 = Math.floor(x * sxRatio);
      const sx1 = Math.max(sx0 + 1, Math.min(srcW, Math.ceil((x + 1) * sxRatio)));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let cnt = 0;
      for (let sy = sy0; sy < sy1; sy++) {
        let off = (sy * srcW + sx0) * 4;
        for (let sx = sx0; sx < sx1; sx++) {
          r += src[off];
          g += src[off + 1];
          b += src[off + 2];
          a += src[off + 3];
          off += 4;
          cnt++;
        }
      }
      const d = (y * dstW + x) * 4;
      const inv = cnt > 0 ? 1 / cnt : 1;
      out[d] = Math.round(r * inv);
      out[d + 1] = Math.round(g * inv);
      out[d + 2] = Math.round(b * inv);
      out[d + 3] = Math.round(a * inv);
    }
  }
  return out;
}

/**
 * Extract up to K dominant CIE Lab color clusters from border samples via deterministic K-Means++.
 */
function extractBorderLabClusters(
  samples: Float32Array,
  sampleEdgeBits: Uint8Array,
  sampleCount: number,
  maxK = 6,
): { centers: Float32Array; counts: Int32Array; k: number } {
  if (sampleCount <= 0) {
    return { centers: new Float32Array([100, 0, 0]), counts: new Int32Array([1]), k: 1 };
  }
  const k = Math.min(maxK, Math.max(1, Math.floor(sampleCount / 12) || 1));
  const centers = new Float32Array(k * 3);
  const counts = new Int32Array(k);
  const clusterEdgeMask = new Uint8Array(k);

  // First centroid: sample 0 (top-left corner)
  centers[0] = samples[0];
  centers[1] = samples[1];
  centers[2] = samples[2];

  // Farthest-point seeding for remaining centroids (handles multi-tone/split backdrops)
  const minDistSq = new Float32Array(sampleCount);
  minDistSq.fill(1e9);
  for (let c = 1; c < k; c++) {
    const prevL = centers[(c - 1) * 3];
    const prevA = centers[(c - 1) * 3 + 1];
    const prevB = centers[(c - 1) * 3 + 2];
    let farIdx = 0;
    let farDist = -1;
    for (let i = 0; i < sampleCount; i++) {
      const o = i * 3;
      const dL = samples[o] - prevL;
      const dA = samples[o + 1] - prevA;
      const dB = samples[o + 2] - prevB;
      const d2 = dL * dL + dA * dA + dB * dB;
      if (d2 < minDistSq[i]) minDistSq[i] = d2;
      if (minDistSq[i] > farDist) {
        farDist = minDistSq[i];
        farIdx = i;
      }
    }
    centers[c * 3] = samples[farIdx * 3];
    centers[c * 3 + 1] = samples[farIdx * 3 + 1];
    centers[c * 3 + 2] = samples[farIdx * 3 + 2];
  }

  // 5 iterations of Lloyd K-Means
  const sumL = new Float32Array(k);
  const sumA = new Float32Array(k);
  const sumB = new Float32Array(k);
  for (let iter = 0; iter < 5; iter++) {
    sumL.fill(0);
    sumA.fill(0);
    sumB.fill(0);
    counts.fill(0);
    clusterEdgeMask.fill(0);
    for (let i = 0; i < sampleCount; i++) {
      const o = i * 3;
      const l = samples[o];
      const a = samples[o + 1];
      const b = samples[o + 2];
      let bestC = 0;
      let bestD = 1e9;
      for (let c = 0; c < k; c++) {
        const dL = l - centers[c * 3];
        const dA = a - centers[c * 3 + 1];
        const dB = b - centers[c * 3 + 2];
        const d2 = dL * dL + dA * dA + dB * dB;
        if (d2 < bestD) {
          bestD = d2;
          bestC = c;
        }
      }
      sumL[bestC] += l;
      sumA[bestC] += a;
      sumB[bestC] += b;
      counts[bestC]++;
      clusterEdgeMask[bestC] |= sampleEdgeBits[i];
    }
    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centers[c * 3] = sumL[c] / counts[c];
        centers[c * 3 + 1] = sumA[c] / counts[c];
        centers[c * 3 + 2] = sumB[c] / counts[c];
      }
    }
  }

  // Portrait-aware cluster filtering:
  // A true background color spans >= 2 edges of the frame, OR covers >= 18% of the perimeter,
  // OR appears on a corner (bit 16). A small cluster touching ONLY the bottom edge is typically a portrait torso!
  const minClusterPop = Math.max(1, Math.floor(sampleCount * 0.04));
  const majorClusterPop = Math.max(1, Math.floor(sampleCount * 0.18));
  const kept: number[] = [];
  for (let c = 0; c < k; c++) {
    if (counts[c] < minClusterPop) continue;
    const em = clusterEdgeMask[c];
    const edgeCount =
      (em & 1 ? 1 : 0) + (em & 2 ? 1 : 0) + (em & 4 ? 1 : 0) + (em & 8 ? 1 : 0);
    const touchesCorner = (em & 16) !== 0;
    const bottomOnly = (em & 15) === 8 && !touchesCorner;
    if (bottomOnly && counts[c] < majorClusterPop) continue;
    if (edgeCount >= 2 || touchesCorner || counts[c] >= majorClusterPop) {
      kept.push(c);
    }
  }
  if (kept.length === 0) {
    // Fallback to the single largest border cluster
    let maxC = 0;
    for (let c = 1; c < k; c++) {
      if (counts[c] > counts[maxC]) maxC = c;
    }
    kept.push(maxC);
  }

  const outCenters = new Float32Array(kept.length * 3);
  const outCounts = new Int32Array(kept.length);
  for (let i = 0; i < kept.length; i++) {
    const c = kept[i];
    outCenters[i * 3] = centers[c * 3];
    outCenters[i * 3 + 1] = centers[c * 3 + 1];
    outCenters[i * 3 + 2] = centers[c * 3 + 2];
    outCounts[i] = counts[c];
  }
  return { centers: outCenters, counts: outCounts, k: kept.length };
}

/**
 * Core high-accuracy Subject Isolator running on working resolution (<= 360px):
 * 1) Multi-cluster CIE Lab border background palette (handles gradients & multi-color backdrops)
 * 2) Sobel perceptual edge-gradient map (blocks leaks across subject outlines)
 * 3) Strict O(N log N) Binary Min-Heap geodesic border distance propagation
 * 4) GrabCut-inspired 2-pass FG/BG 3D color histogram likelihood + spatial MRF refinement
 * 5) Connected-component speck removal & optional interior hole carving
 * 6) Edge-aware alpha matting on the foreground boundary band
 */
function segmentSubjectWorkingRes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
  removeInteriorHoles: boolean,
): Uint8Array | null {
  const total = width * height;
  if (total <= 0) return null;

  // Quick path: if image already has significant transparency along borders, alpha itself defines the cutout cleanly
  let transparentBorder = 0;
  let totalBorder = 0;
  for (let x = 0; x < width; x++) {
    totalBorder += 2;
    if (rgba[x * 4 + 3] < 16) transparentBorder++;
    if (rgba[((height - 1) * width + x) * 4 + 3] < 16) transparentBorder++;
  }
  for (let y = 1; y < height - 1; y++) {
    totalBorder += 2;
    if (rgba[y * width * 4 + 3] < 16) transparentBorder++;
    if (rgba[(y * width + (width - 1)) * 4 + 3] < 16) transparentBorder++;
  }
  if (totalBorder > 0 && transparentBorder / totalBorder > 0.75) {
    const alphaMask = new Uint8Array(total);
    let fg = 0;
    for (let i = 0; i < total; i++) {
      const a = rgba[i * 4 + 3];
      alphaMask[i] = a;
      if (a > 12) fg++;
    }
    return fg > 0 ? alphaMask : null;
  }

  // 1. Convert entire working buffer to CIE Lab
  const lab = new Float32Array(total * 3);
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    rgbToLabPixel(rgba[o], rgba[o + 1], rgba[o + 2], lab, i * 3);
  }

  // 2. Sample a 2-px perimeter band for multi-cluster background model with edge bitmasks
  const band = Math.min(2, Math.floor(Math.min(width, height) / 8));
  const maxBorderSamples = (width * 2 + height * 2) * (band + 1);
  const borderSamples = new Float32Array(maxBorderSamples * 3);
  const sampleEdgeBits = new Uint8Array(maxBorderSamples);
  let sampleCount = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const onTop = y <= band;
      const onBottom = y >= height - 1 - band;
      const onLeft = x <= band;
      const onRight = x >= width - 1 - band;
      if (!onTop && !onBottom && !onLeft && !onRight) continue;
      const idx = y * width + x;
      if (rgba[idx * 4 + 3] < 18) continue;
      borderSamples[sampleCount * 3] = lab[idx * 3];
      borderSamples[sampleCount * 3 + 1] = lab[idx * 3 + 1];
      borderSamples[sampleCount * 3 + 2] = lab[idx * 3 + 2];
      let bits = 0;
      if (onTop) bits |= 1;
      if (onLeft) bits |= 2;
      if (onRight) bits |= 4;
      if (onBottom) bits |= 8;
      if ((onTop || onBottom) && (onLeft || onRight)) bits |= 16; // corner
      sampleEdgeBits[sampleCount] = bits;
      sampleCount++;
    }
  }
  const { centers, k } = extractBorderLabClusters(borderSamples, sampleEdgeBits, sampleCount, 6);

  // Per-pixel minimum Lab distance to any dominant border background cluster
  const bgDist = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    if (rgba[i * 4 + 3] < 18) {
      bgDist[i] = 0;
      continue;
    }
    const l = lab[i * 3];
    const a = lab[i * 3 + 1];
    const b = lab[i * 3 + 2];
    let best = 1e9;
    for (let c = 0; c < k; c++) {
      const dL = l - centers[c * 3];
      const dA = a - centers[c * 3 + 1];
      const dB = b - centers[c * 3 + 2];
      // Perceptual weighting (chroma differences slightly weighted for accurate subject separation)
      const d = Math.sqrt(dL * dL * 0.85 + dA * dA * 1.15 + dB * dB * 1.15);
      if (d < best) best = d;
    }
    bgDist[i] = best;
  }

  // 3. Perceptual Lab Sobel Edge Magnitude (edge barrier)
  const edgeMag = new Float32Array(total);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      let gx2 = 0;
      let gy2 = 0;
      for (let ch = 0; ch < 3; ch++) {
        const tl = lab[(i - width - 1) * 3 + ch];
        const tc = lab[(i - width) * 3 + ch];
        const tr = lab[(i - width + 1) * 3 + ch];
        const ml = lab[(i - 1) * 3 + ch];
        const mr = lab[(i + 1) * 3 + ch];
        const bl = lab[(i + width - 1) * 3 + ch];
        const bc = lab[(i + width) * 3 + ch];
        const br = lab[(i + width + 1) * 3 + ch];
        const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
        const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
        gx2 += gx * gx;
        gy2 += gy * gy;
      }
      edgeMag[i] = Math.sqrt(gx2 + gy2) * 0.25;
    }
  }

  // 4. Geodesic Edge-Barrier Flood Fill from Border (Bucketed Priority Queue)
  // Scale tolerance (default 38 -> ~20 Lab deltaE)
  const tolScale = Math.max(8, Math.min(95, tolerance)) / 38;
  const maxGeodesicCost = 26 * tolScale;
  const maxGlobalBgDist = 36 * tolScale;

  const cost = new Float32Array(total);
  cost.fill(1e9);
  const settled = new Uint8Array(total);

  // Strict O(N log N) Binary Min-Heap Dijkstra: every pixel is settled at most once
  let heapCap = Math.max(256, total * 2);
  let heapIdx = new Int32Array(heapCap);
  let heapVal = new Float32Array(heapCap);
  let heapSize = 0;

  const heapPush = (idx: number, cVal: number) => {
    if (cVal >= cost[idx] || cVal > maxGeodesicCost) return;
    cost[idx] = cVal;
    if (heapSize >= heapCap) {
      heapCap *= 2;
      const nextIdx = new Int32Array(heapCap);
      const nextVal = new Float32Array(heapCap);
      nextIdx.set(heapIdx);
      nextVal.set(heapVal);
      heapIdx = nextIdx;
      heapVal = nextVal;
    }
    let pos = heapSize++;
    while (pos > 0) {
      const parent = (pos - 1) >> 1;
      if (heapVal[parent] <= cVal) break;
      heapIdx[pos] = heapIdx[parent];
      heapVal[pos] = heapVal[parent];
      pos = parent;
    }
    heapIdx[pos] = idx;
    heapVal[pos] = cVal;
  };

  const heapPop = (): number => {
    const top = heapIdx[0];
    heapSize--;
    if (heapSize > 0) {
      const lastIdx = heapIdx[heapSize];
      const lastVal = heapVal[heapSize];
      let pos = 0;
      const half = heapSize >> 1;
      while (pos < half) {
        let child = (pos << 1) + 1;
        const right = child + 1;
        if (right < heapSize && heapVal[right] < heapVal[child]) child = right;
        if (lastVal <= heapVal[child]) break;
        heapIdx[pos] = heapIdx[child];
        heapVal[pos] = heapVal[child];
        pos = child;
      }
      heapIdx[pos] = lastIdx;
      heapVal[pos] = lastVal;
    }
    return top;
  };

  // Seed border pixels that actually match one of the dominant background clusters
  // (Prevents subjects touching the bottom edge of a portrait from being seeded as background!)
  const borderSeedLimit = 22 * tolScale;
  const seedIfBg = (x: number, y: number) => {
    const idx = y * width + x;
    if (rgba[idx * 4 + 3] < 18 || bgDist[idx] <= borderSeedLimit) {
      heapPush(idx, Math.min(borderSeedLimit * 0.35, bgDist[idx] * 0.35));
    }
  };
  for (let x = 0; x < width; x++) {
    seedIfBg(x, 0);
    if (height > 1) seedIfBg(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    seedIfBg(0, y);
    if (width > 1) seedIfBg(width - 1, y);
  }

  // Fallback: if no border pixels were seeded (e.g. uniform unusual edge), seed corners
  if (heapSize === 0) {
    heapPush(0, 0);
    heapPush(width - 1, 0);
    heapPush((height - 1) * width, 0);
    heapPush(total - 1, 0);
  }

  const dirs = [-1, 1, -width, width];
  while (heapSize > 0) {
    const idx = heapPop();
    if (settled[idx]) continue;
    settled[idx] = 1;
    const curCost = cost[idx];
    if (curCost > maxGeodesicCost) break;

    const x = idx % width;
    const y = (idx - x) / width;
    const l0 = lab[idx * 3];
    const a0 = lab[idx * 3 + 1];
    const b0 = lab[idx * 3 + 2];

    for (let d = 0; d < 4; d++) {
      if (d === 0 && x === 0) continue;
      if (d === 1 && x === width - 1) continue;
      if (d === 2 && y === 0) continue;
      if (d === 3 && y === height - 1) continue;
      const nIdx = idx + dirs[d];
      if (settled[nIdx]) continue;
      if (rgba[nIdx * 4 + 3] < 18) {
        heapPush(nIdx, curCost + 0.05);
        continue;
      }
      if (bgDist[nIdx] > maxGlobalBgDist) continue;
      const dL = lab[nIdx * 3] - l0;
      const dA = lab[nIdx * 3 + 1] - a0;
      const dB = lab[nIdx * 3 + 2] - b0;
      const stepLab = Math.sqrt(dL * dL * 0.85 + dA * dA * 1.15 + dB * dB * 1.15);
      // Strong edge barrier stops leakage across clean subject contours
      const edgePenalty = edgeMag[nIdx] * 0.45;
      const stepCost = stepLab * 0.85 + edgePenalty + bgDist[nIdx] * 0.14;
      const nextCost = curCost + stepCost;
      if (nextCost <= maxGeodesicCost && nextCost < cost[nIdx]) {
        heapPush(nIdx, nextCost);
      }
    }
  }

  // Initial binary foreground/background label
  let fg = new Uint8Array(total);
  let fgCount = 0;
  for (let i = 0; i < total; i++) {
    if (rgba[i * 4 + 3] >= 18 && cost[i] > maxGeodesicCost) {
      fg[i] = 1;
      fgCount++;
    }
  }
  if (fgCount === 0) return null;

  // 5. GrabCut-Inspired 2-Pass Foreground/Background Color Histogram EM + Spatial MRF Refinement
  // Quantized 12x12x12 RGB bins = 1728 bins (compact, smooth, generalizes well to textures)
  const BINS = 12;
  const BIN_COUNT = BINS * BINS * BINS;
  const histFg = new Float32Array(BIN_COUNT);
  const histBg = new Float32Array(BIN_COUNT);
  const pixelBin = new Uint16Array(total);
  for (let i = 0; i < total; i++) {
    const o = i * 4;
    const rb = Math.min(BINS - 1, (rgba[o] * BINS) >> 8);
    const gb = Math.min(BINS - 1, (rgba[o + 1] * BINS) >> 8);
    const bb = Math.min(BINS - 1, (rgba[o + 2] * BINS) >> 8);
    pixelBin[i] = rb * BINS * BINS + gb * BINS + bb;
  }

  for (let pass = 0; pass < 2; pass++) {
    histFg.fill(0.5); // Laplace smoothing
    histBg.fill(0.5);
    let totalFg = BIN_COUNT * 0.5;
    let totalBg = BIN_COUNT * 0.5;
    for (let i = 0; i < total; i++) {
      if (rgba[i * 4 + 3] < 18) continue;
      const bin = pixelBin[i];
      if (fg[i]) {
        histFg[bin] += 1;
        totalFg += 1;
      } else {
        histBg[bin] += 1;
        totalBg += 1;
      }
    }

    const nextFg = new Uint8Array(fg);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (rgba[i * 4 + 3] < 18) {
          nextFg[i] = 0;
          continue;
        }
        // Only refine pixels near the boundary OR interior low-gradient pockets matching BG
        const nSum =
          fg[i - 1] +
          fg[i + 1] +
          fg[i - width] +
          fg[i + width] +
          fg[i - width - 1] +
          fg[i - width + 1] +
          fg[i + width - 1] +
          fg[i + width + 1];

        const isInteriorPocketCandidate =
          removeInteriorHoles &&
          fg[i] === 1 &&
          nSum === 8 &&
          bgDist[i] < 11 * tolScale &&
          edgeMag[i] < 6;

        const isBoundaryBand = nSum > 0 && nSum < 8;
        if (!isBoundaryBand && !isInteriorPocketCandidate) continue;

        const bin = pixelBin[i];
        const pFg = histFg[bin] / totalFg;
        const pBg = histBg[bin] / totalBg;
        const llr = Math.log((pFg + 1e-6) / (pBg + 1e-6));

        // Combine color likelihood with border-cluster distance & neighbor MRF smoothness
        const bgClusterBias = (bgDist[i] - 16 * tolScale) * 0.12;
        const mrfBias = ((nSum - 4) / 4) * 1.15;
        const score = llr + bgClusterBias + (isInteriorPocketCandidate ? -0.4 : mrfBias);
        nextFg[i] = score > 0 ? 1 : 0;
      }
    }
    fg = nextFg;
  }

  // 6. Connected-Component Speck Cleanup (keep main subject & significant parts, remove tiny noise specks)
  const labels = new Int32Array(total);
  const compSizes: number[] = [0];
  const queue = new Int32Array(total);
  let curLabel = 0;
  let largestComp = 0;

  for (let i = 0; i < total; i++) {
    if (fg[i] === 0 || labels[i] !== 0) continue;
    curLabel++;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    labels[i] = curLabel;
    while (head < tail) {
      const u = queue[head++];
      const ux = u % width;
      const uy = (u - ux) / width;
      if (ux > 0 && fg[u - 1] && !labels[u - 1]) {
        labels[u - 1] = curLabel;
        queue[tail++] = u - 1;
      }
      if (ux + 1 < width && fg[u + 1] && !labels[u + 1]) {
        labels[u + 1] = curLabel;
        queue[tail++] = u + 1;
      }
      if (uy > 0 && fg[u - width] && !labels[u - width]) {
        labels[u - width] = curLabel;
        queue[tail++] = u - width;
      }
      if (uy + 1 < height && fg[u + width] && !labels[u + width]) {
        labels[u + width] = curLabel;
        queue[tail++] = u + width;
      }
    }
    compSizes[curLabel] = tail;
    if (tail > largestComp) largestComp = tail;
  }

  if (largestComp === 0) return null;
  const minKeepSize = Math.max(4, Math.min(largestComp, Math.floor(largestComp * 0.04)));

  // 7. Edge-Aware Soft Alpha Matting on 1-2px Transition Rim
  const alphaMask = new Uint8Array(total);
  let keptPixels = 0;
  for (let i = 0; i < total; i++) {
    const lbl = labels[i];
    if (lbl > 0 && compSizes[lbl] >= minKeepSize) {
      alphaMask[i] = 255;
      keptPixels++;
    }
  }
  if (keptPixels === 0) return null;

  // Softly anti-alias transition pixels where FG touches BG using local Lab similarity
  const refined = new Uint8Array(alphaMask);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const c = alphaMask[i];
      const nFg =
        (alphaMask[i - 1] > 0 ? 1 : 0) +
        (alphaMask[i + 1] > 0 ? 1 : 0) +
        (alphaMask[i - width] > 0 ? 1 : 0) +
        (alphaMask[i + width] > 0 ? 1 : 0);
      if (c === 255 && nFg === 4) continue;
      if (c === 0 && nFg === 0) continue;

      // Estimate local FG and BG Lab colors from 3x3 neighborhood
      let fgL = 0;
      let fgA = 0;
      let fgB = 0;
      let fgN = 0;
      let bgL = 0;
      let bgA = 0;
      let bgB = 0;
      let bgN = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const ni = (y + dy) * width + (x + dx);
          if (alphaMask[ni] > 128) {
            fgL += lab[ni * 3];
            fgA += lab[ni * 3 + 1];
            fgB += lab[ni * 3 + 2];
            fgN++;
          } else {
            bgL += lab[ni * 3];
            bgA += lab[ni * 3 + 1];
            bgB += lab[ni * 3 + 2];
            bgN++;
          }
        }
      }
      if (fgN > 0 && bgN > 0) {
        fgL /= fgN;
        fgA /= fgN;
        fgB /= fgN;
        bgL /= bgN;
        bgA /= bgN;
        bgB /= bgN;
        // Project pixel color onto the FG-BG color segment -> soft matting alpha
        const vx = fgL - bgL;
        const vy = fgA - bgA;
        const vz = fgB - bgB;
        const lenSq = vx * vx + vy * vy + vz * vz;
        if (lenSq > 36) {
          const px = lab[i * 3] - bgL;
          const py = lab[i * 3 + 1] - bgA;
          const pz = lab[i * 3 + 2] - bgB;
          const proj = Math.max(0, Math.min(1, (px * vx + py * vy + pz * vz) / lenSq));
          // Blend toward binary slightly to keep edges crisp without halo
          const shaped = Math.max(0, Math.min(1, (proj - 0.12) / 0.76));
          refined[i] = Math.round(shaped * 255);
        }
      }
    }
  }

  return refined;
}

/**
 * Edge-aware bilateral upsampling of a low-res alpha matte back to full document resolution.
 * Snaps soft edges cleanly onto the full-resolution color boundaries.
 */
function bilateralUpsampleMask(
  lowMask: Uint8Array,
  lowRgba: Uint8ClampedArray,
  lowW: number,
  lowH: number,
  fullRgba: Uint8ClampedArray,
  fullW: number,
  fullH: number,
): Uint8Array {
  const out = new Uint8Array(fullW * fullH);
  const scaleX = lowW / fullW;
  const scaleY = lowH / fullH;
  const sigmaColorSq = 2 * 26 * 26;

  for (let y = 0; y < fullH; y++) {
    const ly = (y + 0.5) * scaleY - 0.5;
    const y0 = Math.max(0, Math.min(lowH - 1, Math.floor(ly)));
    const y1 = Math.max(0, Math.min(lowH - 1, y0 + 1));
    const fy = Math.max(0, Math.min(1, ly - y0));

    for (let x = 0; x < fullW; x++) {
      const lx = (x + 0.5) * scaleX - 0.5;
      const x0 = Math.max(0, Math.min(lowW - 1, Math.floor(lx)));
      const x1 = Math.max(0, Math.min(lowW - 1, x0 + 1));
      const fx = Math.max(0, Math.min(1, lx - x0));

      const i00 = y0 * lowW + x0;
      const i10 = y0 * lowW + x1;
      const i01 = y1 * lowW + x0;
      const i11 = y1 * lowW + x1;
      const m00 = lowMask[i00];
      const m10 = lowMask[i10];
      const m01 = lowMask[i01];
      const m11 = lowMask[i11];

      // Fast path for uniform interior/exterior blocks
      if (m00 === m10 && m00 === m01 && m00 === m11) {
        out[y * fullW + x] = m00;
        continue;
      }

      const fo = (y * fullW + x) * 4;
      const fr = fullRgba[fo];
      const fg = fullRgba[fo + 1];
      const fb = fullRgba[fo + 2];

      const spatial = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
      const indices = [i00, i10, i01, i11];
      const masks = [m00, m10, m01, m11];

      let wSum = 0;
      let valSum = 0;
      for (let k = 0; k < 4; k++) {
        const lo = indices[k] * 4;
        const dr = fr - lowRgba[lo];
        const dg = fg - lowRgba[lo + 1];
        const db = fb - lowRgba[lo + 2];
        const colorDistSq = dr * dr + dg * dg + db * db;
        const w = spatial[k] * Math.exp(-colorDistSq / sigmaColorSq);
        wSum += w;
        valSum += w * masks[k];
      }
      out[y * fullW + x] = wSum > 1e-6 ? Math.round(valSum / wSum) : m00;
    }
  }
  return out;
}

/**
 * 1-Click Subject Cutout / Remove Background segmentation:
 * Multi-stage perceptual CIE Lab border clustering + Sobel edge-barrier geodesic propagation
 * + GrabCut-inspired FG/BG color likelihood refinement + edge-aware soft alpha matting.
 */
export function computeSubjectSelectionFromBorders(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 38,
  options?: SubjectIsolationOptions,
): SelectionRegion | null {
  const total = width * height;
  if (total <= 0) return null;

  const tol = options?.tolerance ?? tolerance;
  const removeInteriorHoles = options?.removeInteriorHoles ?? true;

  const maxWorkDim = 360;
  let fgMask: Uint8Array | null;

  if (Math.max(width, height) > maxWorkDim) {
    const scale = maxWorkDim / Math.max(width, height);
    const workW = Math.max(16, Math.round(width * scale));
    const workH = Math.max(16, Math.round(height * scale));
    const lowRgba = downsampleRgba(rgba, width, height, workW, workH);
    const lowMask = segmentSubjectWorkingRes(lowRgba, workW, workH, tol, removeInteriorHoles);
    if (!lowMask) return null;
    fgMask = bilateralUpsampleMask(lowMask, lowRgba, workW, workH, rgba, width, height);
  } else {
    fgMask = segmentSubjectWorkingRes(rgba, width, height, tol, removeInteriorHoles);
    if (!fgMask) return null;
  }

  let fgCount = 0;
  for (let i = 0; i < total; i++) {
    if (fgMask[i] > 16) fgCount++;
  }
  if (fgCount === 0) return null;

  const bounds = computeMaskBounds(fgMask, width, height);
  if (!bounds) return null;

  return {
    type: 'mask',
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    mask: fgMask,
    maskWidth: width,
    maskHeight: height,
    featherPx: options?.edgeSoftness ?? 1,
    inverted: false,
  };
}

/**
 * Decontaminates background color spill on semi-transparent fringe pixels (halo removal)
 * by replacing fringe RGB with nearest solid foreground neighbor colors weighted by alpha.
 */
export function decontaminateCutoutRgba(
  rgba: Uint8ClampedArray,
  alphaMask: Uint8Array,
  width: number,
  height: number,
  strength = 0.85,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  const s = Math.max(0, Math.min(1, strength));
  if (s <= 0) return out;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const a = alphaMask[idx];
      if (a <= 6 || a >= 245) continue;

      // Sample solid interior foreground neighbors within 2px radius
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let cnt = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= height) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= width) continue;
          const ni = ny * width + nx;
          if (alphaMask[ni] >= 240) {
            const no = ni * 4;
            sumR += rgba[no];
            sumG += rgba[no + 1];
            sumB += rgba[no + 2];
            cnt++;
          }
        }
      }
      if (cnt > 0) {
        const o = idx * 4;
        const blend = s * (1 - a / 255);
        out[o] = Math.round(rgba[o] * (1 - blend) + (sumR / cnt) * blend);
        out[o + 1] = Math.round(rgba[o + 1] * (1 - blend) + (sumG / cnt) * blend);
        out[o + 2] = Math.round(rgba[o + 2] * (1 - blend) + (sumB / cnt) * blend);
      }
    }
  }
  return out;
}

/**
 * Computes a stroke ring matte (0..255) for Edit > Stroke Selection around any SelectionRegion.
 */
export function computeSelectionStrokeMask(
  sel: SelectionRegion,
  docWidth: number,
  docHeight: number,
  strokeWidthPx: number,
  location: 'inside' | 'center' | 'outside' = 'center',
): { mask: Uint8Array; bounds: MaskBounds | null } {
  const w = Math.max(1, Math.min(64, Math.round(strokeWidthPx)));
  const base = rasterizeSelectionToMask(sel, docWidth, docHeight);
  const dilateR = location === 'outside' ? w : location === 'center' ? Math.ceil(w / 2) : 0;
  const erodeR = location === 'inside' ? w : location === 'center' ? Math.floor(w / 2) : 0;

  const morph = (src: Uint8Array, radius: number, dilate: boolean): Uint8Array => {
    if (radius <= 0) return src;
    const temp = new Uint8Array(src.length);
    const out = new Uint8Array(src.length);
    for (let y = 0; y < docHeight; y++) {
      const row = y * docWidth;
      for (let x = 0; x < docWidth; x++) {
        let best = dilate ? 0 : 255;
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(docWidth - 1, x + radius);
        for (let kx = x0; kx <= x1; kx++) {
          const v = src[row + kx];
          if (dilate ? v > best : v < best) best = v;
        }
        temp[row + x] = best;
      }
    }
    for (let y = 0; y < docHeight; y++) {
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(docHeight - 1, y + radius);
      for (let x = 0; x < docWidth; x++) {
        let best = dilate ? 0 : 255;
        for (let ky = y0; ky <= y1; ky++) {
          const v = temp[ky * docWidth + x];
          if (dilate ? v > best : v < best) best = v;
        }
        out[y * docWidth + x] = best;
      }
    }
    return out;
  };

  const outer = dilateR > 0 ? morph(base, dilateR, true) : base;
  const inner = erodeR > 0 ? morph(base, erodeR, false) : base;
  const ring = new Uint8Array(base.length);
  for (let i = 0; i < base.length; i++) {
    const v = outer[i] - inner[i];
    ring[i] = v > 0 ? v : 0;
  }
  return { mask: ring, bounds: computeMaskBounds(ring, docWidth, docHeight) };
}

/**
 * Loads a layer's non-transparent silhouette into an exact pixel-mask SelectionRegion
 * (Photoshop Ctrl+Click Layer Thumbnail / Select > Layer Pixels).
 */
export function createSelectionFromAlphaChannel(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 16,
): SelectionRegion | null {
  const total = width * height;
  if (total <= 0) return null;
  const mask = new Uint8Array(total);
  let count = 0;
  for (let i = 0; i < total; i++) {
    const a = rgba[i * 4 + 3];
    if (a >= threshold) {
      mask[i] = a;
      count++;
    }
  }
  if (count === 0) return null;
  const bounds = computeMaskBounds(mask, width, height, threshold);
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
    inverted: false,
  };
}

