/**
 * Pure, unit-testable logic for placing images/files as new layers,
 * drag-and-drop intent classification, canvas layer alignment,
 * selection feathering, and grouped Studio Settings persistence.
 */

export type PlaceScaleMode = 'fit' | 'fill' | 'original';
export type DefaultDropBehavior = 'place-layer' | 'open-document';
export type MobileHandedness = 'right' | 'left';
export type GpuBackendPreference = 'auto' | 'webgpu' | 'webgl2' | 'canvas2d';
export type MobilePerformanceMode = 'adaptive' | 'high' | 'battery';

export interface PlacedLayerRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StudioUserSettings {
  defaultDropBehavior: DefaultDropBehavior;
  placeScaleMode: PlaceScaleMode;
  historyRamBudgetMb: number;
  mobileHandedness: MobileHandedness;
  mobileEdgeSliders: boolean;
  gpuBackendPreference: GpuBackendPreference;
  mobilePerformanceMode: MobilePerformanceMode;
}

export const DEFAULT_STUDIO_USER_SETTINGS: StudioUserSettings = {
  defaultDropBehavior: 'place-layer',
  placeScaleMode: 'fit',
  historyRamBudgetMb: 192,
  mobileHandedness: 'right',
  mobileEdgeSliders: true,
  gpuBackendPreference: 'auto',
  mobilePerformanceMode: 'adaptive',
};

export function sanitizeStudioUserSettings(raw: unknown): StudioUserSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STUDIO_USER_SETTINGS };
  const obj = raw as Partial<StudioUserSettings>;
  const validDrop: DefaultDropBehavior =
    obj.defaultDropBehavior === 'open-document' ? 'open-document' : 'place-layer';
  const validScale: PlaceScaleMode =
    obj.placeScaleMode === 'fill' || obj.placeScaleMode === 'original' ? obj.placeScaleMode : 'fit';
  const validBudget =
    typeof obj.historyRamBudgetMb === 'number' && Number.isFinite(obj.historyRamBudgetMb)
      ? Math.max(64, Math.min(512, Math.round(obj.historyRamBudgetMb)))
      : DEFAULT_STUDIO_USER_SETTINGS.historyRamBudgetMb;
  const validHand: MobileHandedness = obj.mobileHandedness === 'left' ? 'left' : 'right';
  const validEdge = typeof obj.mobileEdgeSliders === 'boolean' ? obj.mobileEdgeSliders : true;
  const validGpu: GpuBackendPreference =
    obj.gpuBackendPreference === 'webgpu' ||
    obj.gpuBackendPreference === 'webgl2' ||
    obj.gpuBackendPreference === 'canvas2d'
      ? obj.gpuBackendPreference
      : 'auto';
  const validPerf: MobilePerformanceMode =
    obj.mobilePerformanceMode === 'high' || obj.mobilePerformanceMode === 'battery'
      ? obj.mobilePerformanceMode
      : 'adaptive';

  return {
    defaultDropBehavior: validDrop,
    placeScaleMode: validScale,
    historyRamBudgetMb: validBudget,
    mobileHandedness: validHand,
    mobileEdgeSliders: validEdge,
    gpuBackendPreference: validGpu,
    mobilePerformanceMode: validPerf,
  };
}

/**
 * Computes centered destination bounds when placing an imported asset (srcW x srcH)
 * into a document (docW x docH) using Photoshop-style Place Embedded sizing.
 * - 'fit': keeps original size if it already fits inside document; proportionally scales down
 *          to fit comfortably (with 92% margin if larger) while preserving exact aspect ratio.
 * - 'fill': proportionally scales so the image covers the entire document (cover crop).
 * - 'original': preserves exact pixel dimensions (clamped to 4096) and centers in document.
 */
export function computePlacedLayerRect(
  srcW: number,
  srcH: number,
  docW: number,
  docH: number,
  mode: PlaceScaleMode = 'fit',
): PlacedLayerRect {
  const sw = Math.max(1, Math.round(srcW));
  const sh = Math.max(1, Math.round(srcH));
  const dw = Math.max(1, Math.round(docW));
  const dh = Math.max(1, Math.round(docH));

  let targetW = sw;
  let targetH = sh;

  if (mode === 'fit') {
    if (sw > dw || sh > dh) {
      const scale = Math.min(dw / sw, dh / sh);
      targetW = Math.max(1, Math.round(sw * scale));
      targetH = Math.max(1, Math.round(sh * scale));
    }
  } else if (mode === 'fill') {
    const scale = Math.max(dw / sw, dh / sh);
    targetW = Math.max(1, Math.round(sw * scale));
    targetH = Math.max(1, Math.round(sh * scale));
  } else {
    targetW = Math.min(4096, sw);
    targetH = Math.min(4096, sh);
  }

  return {
    x: Math.round((dw - targetW) / 2),
    y: Math.round((dh - targetH) / 2),
    width: targetW,
    height: targetH,
  };
}

export type DropFileAction = 'import-brushes' | 'place-layer' | 'open-document';

/**
 * Classifies what action a dropped file should trigger based on extension,
 * drop zone override ('place-layer' | 'open-document' | 'auto'), and user setting.
 */
export function resolveDroppedFileAction(
  fileName: string,
  dropZone: 'auto' | 'place-layer' | 'open-document',
  defaultBehavior: DefaultDropBehavior,
): DropFileAction {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  if (ext === 'abr' || ext === 'shoalbrush') {
    return 'import-brushes';
  }
  if (dropZone === 'place-layer') return 'place-layer';
  if (dropZone === 'open-document') return 'open-document';
  // Native .shoal project archives open as documents by default unless dropped specifically on Place Layer zone
  if (ext === 'shoal') return 'open-document';
  return defaultBehavior;
}

export interface DropZoneGeometryInput {
  clientX: number;
  clientY: number;
  artboardRect: { left: number; top: number; right: number; bottom: number; width: number; height: number } | null;
  hasActiveDocument: boolean;
  onTabStrip?: boolean;
  altKey?: boolean;
}

/**
 * Determines whether a dragged file should open in a new tabbed document ('open-document')
 * or be placed into the active document ('place-layer') based on exact workspace geometry:
 * - Dropping on empty workspace space outside the document artboard -> 'open-document'
 * - Dropping on the document tab strip or when no document is open -> 'open-document'
 * - Dropping directly inside the active document artboard bounds -> 'place-layer'
 */
export function resolveDropZoneFromGeometry(
  input: DropZoneGeometryInput,
): 'place-layer' | 'open-document' {
  if (!input.hasActiveDocument || input.onTabStrip || input.altKey) {
    return 'open-document';
  }
  const rect = input.artboardRect;
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return 'open-document';
  }
  const insideArtboard =
    input.clientX >= rect.left &&
    input.clientX <= rect.right &&
    input.clientY >= rect.top &&
    input.clientY <= rect.bottom;
  return insideArtboard ? 'place-layer' : 'open-document';
}

export type CanvasAlignEdge = 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom';

/**
 * Computes new layer (x, y) offset to align a layer's non-empty pixel content bounding box
 * cleanly to the document edges or center (just like Photoshop's Move tool align bar).
 */
export function computeAlignedLayerOffset(
  contentBounds: { minX: number; minY: number; maxX: number; maxY: number },
  currentOffset: { x: number; y: number },
  docWidth: number,
  docHeight: number,
  edge: CanvasAlignEdge,
): { x: number; y: number } {
  const curLeft = contentBounds.minX + currentOffset.x;
  const curRight = contentBounds.maxX + currentOffset.x;
  const curTop = contentBounds.minY + currentOffset.y;
  const curBottom = contentBounds.maxY + currentOffset.y;
  const contentW = Math.max(1, curRight - curLeft);
  const contentH = Math.max(1, curBottom - curTop);

  let dx = 0;
  let dy = 0;

  switch (edge) {
    case 'left':
      dx = -curLeft;
      break;
    case 'center-h':
      dx = Math.round((docWidth - contentW) / 2 - curLeft);
      break;
    case 'right':
      dx = docWidth - curRight;
      break;
    case 'top':
      dy = -curTop;
      break;
    case 'center-v':
      dy = Math.round((docHeight - contentH) / 2 - curTop);
      break;
    case 'bottom':
      dy = docHeight - curBottom;
      break;
  }

  return {
    x: Math.round(currentOffset.x + dx),
    y: Math.round(currentOffset.y + dy),
  };
}

/**
 * Finds the tight alpha bounding box of non-transparent pixels in an RGBA buffer.
 * Returns null if the layer is completely transparent.
 */
export function findOpaqueContentBounds(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 4,
): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (rgba[rowOff + x * 4 + 3] > alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return { minX, minY, maxX: maxX + 1, maxY: maxY + 1 };
}
