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

/**
 * 1-Click Subject Cutout / Remove Background segmentation:
 * Models the perimeter backdrop color & runs a fast 4-connected perceptual flood fill inward
 * from all 4 borders (handling both solid backdrops and smooth gradients), returning a clean
 * foreground pixel-mask SelectionRegion.
 */
export function computeSubjectSelectionFromBorders(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = 38,
): SelectionRegion | null {
  const total = width * height;
  if (total <= 0) return null;

  const isBg = new Uint8Array(total);
  const stack = new Int32Array(total);
  let sp = 0;

  // Seed all 4 border edges and compute mean perimeter RGB as backdrop anchor
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumA = 0;
  let borderCnt = 0;

  const pushBorder = (x: number, y: number) => {
    const idx = y * width + x;
    if (isBg[idx]) return;
    isBg[idx] = 1;
    stack[sp++] = idx;
    const o = idx * 4;
    sumR += rgba[o];
    sumG += rgba[o + 1];
    sumB += rgba[o + 2];
    sumA += rgba[o + 3];
    borderCnt++;
  };

  for (let x = 0; x < width; x++) {
    pushBorder(x, 0);
    if (height > 1) pushBorder(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    pushBorder(0, y);
    if (width > 1) pushBorder(width - 1, y);
  }

  const bgR = borderCnt > 0 ? sumR / borderCnt : 255;
  const bgG = borderCnt > 0 ? sumG / borderCnt : 255;
  const bgB = borderCnt > 0 ? sumB / borderCnt : 255;
  const bgA = borderCnt > 0 ? sumA / borderCnt : 255;

  const globalTolSq = Math.pow(Math.max(8, tolerance) * 1.65, 2);
  const stepTolSq = Math.pow(Math.max(6, tolerance * 0.52), 2);

  const tryVisit = (nIdx: number, pR: number, pG: number, pB: number) => {
    if (isBg[nIdx]) return;
    const o = nIdx * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const a = rgba[o + 3];

    // Transparent pixels touching border are always background
    if (a < 18) {
      isBg[nIdx] = 1;
      stack[sp++] = nIdx;
      return;
    }

    const gDr = r - bgR;
    const gDg = g - bgG;
    const gDb = b - bgB;
    const gDa = a - bgA;
    const globalDist = gDr * gDr * 0.9 + gDg * gDg * 1.4 + gDb * gDb * 0.7 + gDa * gDa;

    const lDr = r - pR;
    const lDg = g - pG;
    const lDb = b - pB;
    const localDist = lDr * lDr * 0.9 + lDg * lDg * 1.4 + lDb * lDb * 0.7;

    if (globalDist <= globalTolSq || (localDist <= stepTolSq && globalDist <= globalTolSq * 2.2)) {
      isBg[nIdx] = 1;
      stack[sp++] = nIdx;
    }
  };

  while (sp > 0) {
    const idx = stack[--sp];
    const x = idx % width;
    const y = (idx - x) / width;
    const o = idx * 4;
    const pR = rgba[o];
    const pG = rgba[o + 1];
    const pB = rgba[o + 2];

    if (x > 0) tryVisit(idx - 1, pR, pG, pB);
    if (x + 1 < width) tryVisit(idx + 1, pR, pG, pB);
    if (y > 0) tryVisit(idx - width, pR, pG, pB);
    if (y + 1 < height) tryVisit(idx + width, pR, pG, pB);
  }

  const fgMask = new Uint8Array(total);
  let fgCount = 0;
  for (let i = 0; i < total; i++) {
    if (!isBg[i]) {
      fgMask[i] = 255;
      fgCount++;
    }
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
    featherPx: 1,
    inverted: false,
  };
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

