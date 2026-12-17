/**
 * Shoal RAM-Friendly Memory & Copy-on-Write (CoW) Delta History Engine
 *
 * Cutting-edge memory optimizations designed to keep 4K+ multi-layer documents fast
 * on both desktop and mobile browsers without blowing up GPU/RAM budgets:
 *
 * 1. Copy-on-Write (CoW) Structural Sharing:
 *    Unmodified layers across undo/redo steps share the EXACT same backing canvas
 *    reference (0 extra bytes allocated!).
 *
 * 2. Bounding-Box Pixel Patch Delta Compression:
 *    When a raster brush stroke paints a 180×140px area on a 4K canvas, we capture
 *    ONLY the dirty bounding box before/after pixels (~100 KB) instead of cloning
 *    every full-document layer canvas (~33 MB × N layers = >99% RAM reduction!).
 *
 * 3. Memory Budget Accounting & Explicit Cache Purge:
 *    Tracks live canvas + history RAM footprint so users can monitor or compact RAM
 *    in 1 click (Edit > Purge Memory / Mobile Settings).
 */

import type { Layer } from '../types/editor';
import { cloneCanvas } from './compositor';

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RasterPatchDelta {
  layerId: string;
  isMask: boolean;
  rect: PixelRect;
  before: Uint8ClampedArray;
  after: Uint8ClampedArray;
}

export interface CoWLayerMeta {
  id: string;
  name: string;
  type: Layer['type'];
  visible: boolean;
  locked: boolean;
  alphaLock?: boolean;
  clippingMask?: boolean;
  parentId?: string;
  expanded?: boolean;
  opacity: number;
  fillOpacity: number;
  blendMode: Layer['blendMode'];
  x: number;
  y: number;
  width: number;
  height: number;
  maskEnabled: boolean;
  maskInverted?: boolean;
  vectorShapes?: Layer['vectorShapes'];
  textData?: Layer['textData'];
  adjustment?: Layer['adjustment'];
  smartObject?: Layer['smartObject'];
  effects: Layer['effects'];
  thumbnail?: string;
  /** Shared immutable reference to canvas pixel state (only cloned when mutated!) */
  canvasRef: HTMLCanvasElement;
  maskCanvasRef?: HTMLCanvasElement;
}

export interface HistoryMemoryEntry {
  id: string;
  kind: 'cow-full' | 'raster-delta';
  /** CoW layer metadata snapshot (used by cow-full entries; shares unmodified canvas refs) */
  layersMeta?: CoWLayerMeta[];
  /** Compact bounding-box before/after pixel patch (used by raster-delta entries) */
  delta?: RasterPatchDelta;
  /** Estimated bytes retained exclusively by this entry */
  estimatedBytes: number;
}

/**
 * Clamps a dirty pixel rectangle safely inside canvas bounds.
 */
export function clampPixelRect(rect: PixelRect, width: number, height: number): PixelRect | null {
  const x1 = Math.max(0, Math.floor(rect.x));
  const y1 = Math.max(0, Math.floor(rect.y));
  const x2 = Math.min(width, Math.ceil(rect.x + rect.width));
  const y2 = Math.min(height, Math.ceil(rect.y + rect.height));
  if (x2 <= x1 || y2 <= y1) return null;
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/**
 * Pure pixel buffer patch capture (decoupled from DOM so node:test can verify exact byte integrity).
 */
export function extractRectPixels(
  rgba: Uint8ClampedArray,
  fullWidth: number,
  rect: PixelRect,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rect.width * rect.height * 4);
  const rowBytes = rect.width * 4;
  for (let row = 0; row < rect.height; row++) {
    const srcStart = ((rect.y + row) * fullWidth + rect.x) * 4;
    out.set(rgba.subarray(srcStart, srcStart + rowBytes), row * rowBytes);
  }
  return out;
}

/**
 * Pure pixel buffer patch restore (in-place blit of a saved sub-rect back into a full RGBA buffer).
 */
export function applyRectPixels(
  rgba: Uint8ClampedArray,
  fullWidth: number,
  rect: PixelRect,
  patch: Uint8ClampedArray,
): void {
  const rowBytes = rect.width * 4;
  for (let row = 0; row < rect.height; row++) {
    const dstStart = ((rect.y + row) * fullWidth + rect.x) * 4;
    const srcStart = row * rowBytes;
    rgba.set(patch.subarray(srcStart, srcStart + rowBytes), dstStart);
  }
}

/**
 * Builds a Copy-on-Write snapshot entry where ONLY layers whose canvas was mutated since
 * `previousCanvasMap` are cloned; all untouched layers share existing canvas references (0 bytes!).
 */
export function createCoWEntry(
  id: string,
  layers: Layer[],
  mutatedLayerIds: Set<string> | null,
  previousEntry?: HistoryMemoryEntry | null,
): HistoryMemoryEntry {
  const prevById = new Map<string, CoWLayerMeta>();
  if (previousEntry?.layersMeta) {
    for (const m of previousEntry.layersMeta) prevById.set(m.id, m);
  }

  let ownedBytes = 0;
  const layersMeta: CoWLayerMeta[] = layers.map((l) => {
    const prev = prevById.get(l.id);
    const shouldCloneCanvas =
      !prev ||
      !mutatedLayerIds ||
      mutatedLayerIds.has(l.id) ||
      prev.canvasRef.width !== l.canvas.width ||
      prev.canvasRef.height !== l.canvas.height;

    const canvasRef = shouldCloneCanvas ? cloneCanvas(l.canvas) : prev.canvasRef;
    if (shouldCloneCanvas && l.type === 'raster') {
      ownedBytes += l.canvas.width * l.canvas.height * 4;
    }

    let maskCanvasRef: HTMLCanvasElement | undefined;
    if (l.maskCanvas) {
      const shouldCloneMask = !prev?.maskCanvasRef || !mutatedLayerIds || mutatedLayerIds.has(l.id);
      maskCanvasRef = shouldCloneMask ? cloneCanvas(l.maskCanvas) : prev.maskCanvasRef;
      if (shouldCloneMask) {
        ownedBytes += l.maskCanvas.width * l.maskCanvas.height * 4;
      }
    }

    return {
      id: l.id,
      name: l.name,
      type: l.type,
      visible: l.visible,
      locked: l.locked,
      alphaLock: l.alphaLock,
      clippingMask: l.clippingMask,
      parentId: l.parentId,
      expanded: l.expanded,
      opacity: l.opacity,
      fillOpacity: l.fillOpacity,
      blendMode: l.blendMode,
      x: l.x,
      y: l.y,
      width: l.width,
      height: l.height,
      maskEnabled: l.maskEnabled,
      maskInverted: l.maskInverted,
      vectorShapes: l.vectorShapes ? JSON.parse(JSON.stringify(l.vectorShapes)) : undefined,
      textData: l.textData ? { ...l.textData } : undefined,
      adjustment: l.adjustment ? { ...l.adjustment } : undefined,
      smartObject: l.smartObject ? JSON.parse(JSON.stringify(l.smartObject)) : undefined,
      effects: JSON.parse(JSON.stringify(l.effects)),
      thumbnail: l.thumbnail,
      canvasRef,
      maskCanvasRef,
    };
  });

  return {
    id,
    kind: 'cow-full',
    layersMeta,
    estimatedBytes: ownedBytes,
  };
}

/**
 * Materializes mutable working `Layer[]` from a CoW entry (cloning working canvases so future edits
 * never corrupt shared history snapshots).
 */
export function restoreFromCoWEntry(entry: HistoryMemoryEntry): Layer[] {
  if (!entry.layersMeta) return [];
  return entry.layersMeta.map((m) => ({
    id: m.id,
    name: m.name,
    type: m.type,
    visible: m.visible,
    locked: m.locked,
    alphaLock: m.alphaLock,
    clippingMask: m.clippingMask,
    parentId: m.parentId,
    expanded: m.expanded,
    opacity: m.opacity,
    fillOpacity: m.fillOpacity,
    blendMode: m.blendMode,
    x: m.x,
    y: m.y,
    width: m.width,
    height: m.height,
    canvas: m.type === 'raster' ? cloneCanvas(m.canvasRef) : m.canvasRef,
    maskEnabled: m.maskEnabled,
    maskInverted: m.maskInverted,
    maskCanvas: m.maskCanvasRef ? cloneCanvas(m.maskCanvasRef) : undefined,
    vectorShapes: m.vectorShapes ? JSON.parse(JSON.stringify(m.vectorShapes)) : undefined,
    textData: m.textData ? { ...m.textData } : undefined,
    adjustment: m.adjustment ? { ...m.adjustment } : undefined,
    smartObject: m.smartObject ? JSON.parse(JSON.stringify(m.smartObject)) : undefined,
    effects: JSON.parse(JSON.stringify(m.effects)),
    thumbnail: m.thumbnail,
  }));
}

/**
 * Estimates total live pixel memory (bytes) held by active document canvases + history pool.
 */
export function estimateStudioMemoryStats(
  layers: Layer[],
  historyEntries: Iterable<HistoryMemoryEntry>,
): {
  liveCanvasBytes: number;
  historyBytes: number;
  totalBytes: number;
  savedByCoWPercent: number;
} {
  let liveCanvasBytes = 0;
  let rasterCount = 0;
  for (const l of layers) {
    if (l.canvas && l.canvas.width > 1 && l.canvas.height > 1) {
      liveCanvasBytes += l.canvas.width * l.canvas.height * 4;
      if (l.type === 'raster') rasterCount++;
    }
    if (l.maskCanvas && l.maskCanvas.width > 1 && l.maskCanvas.height > 1) {
      liveCanvasBytes += l.maskCanvas.width * l.maskCanvas.height * 4;
    }
  }

  let historyBytes = 0;
  let entryCount = 0;
  for (const e of historyEntries) {
    historyBytes += e.estimatedBytes;
    entryCount++;
  }

  const naiveHistoryBytes = Math.max(1, entryCount * Math.max(1, rasterCount) * (liveCanvasBytes / Math.max(1, rasterCount)));
  const savedByCoWPercent =
    entryCount > 1 && naiveHistoryBytes > 0
      ? Math.max(0, Math.min(99, Math.round((1 - historyBytes / naiveHistoryBytes) * 100)))
      : 0;

  return {
    liveCanvasBytes,
    historyBytes,
    totalBytes: liveCanvasBytes + historyBytes,
    savedByCoWPercent,
  };
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Enforces a hard RAM ceiling on the history pool by evicting oldest snapshots beyond `maxBytes`
 * (while always preserving the most recent `minKeep` entries).
 */
export function trimHistoryPoolToBudget(
  pool: Map<string, HistoryMemoryEntry>,
  orderedIds: string[],
  maxBytes: number,
  minKeep = 4,
): string[] {
  let total = 0;
  for (const id of orderedIds) {
    total += pool.get(id)?.estimatedBytes ?? 0;
  }
  const kept = [...orderedIds];
  while (total > maxBytes && kept.length > minKeep) {
    const oldest = kept.shift();
    if (!oldest) break;
    const entry = pool.get(oldest);
    if (entry) {
      total -= entry.estimatedBytes;
      pool.delete(oldest);
    }
  }
  return kept;
}
