import type { CanvasPaperSettings, HistorySnapshot, Layer, LayerComp, SelectionRegion } from '../types/editor';
import type { HistoryMemoryEntry } from './memoryEngine';

export type DocumentWindowState = 'docked' | 'floating' | 'minimized';

export interface FloatWindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DocumentGuide {
  id: string;
  axis: 'h' | 'v';
  pos: number;
}

export interface StudioDocumentTab {
  id: string;
  name: string;
  width: number;
  height: number;
  dpi: number;
  layers: Layer[];
  activeLayerId: string;
  zoom: number;
  pan: { x: number; y: number };
  viewRotationDeg: number;
  viewFlipX: boolean;
  guides: DocumentGuide[];
  selection: SelectionRegion | null;
  history: HistorySnapshot[];
  historyIndex: number;
  historyPool: HistoryMemoryEntry[];
  cloudSynced: boolean;
  windowState: DocumentWindowState;
  floatRect: FloatWindowRect;
  previewDataUrl?: string;
  paper?: CanvasPaperSettings;
  layerComps?: LayerComp[];
}

export function createDefaultFloatRect(index: number, viewportW = 1100, viewportH = 720): FloatWindowRect {
  const w = Math.max(380, Math.min(760, Math.round(viewportW * 0.64)));
  const h = Math.max(280, Math.min(540, Math.round(viewportH * 0.68)));
  const offset = (index % 6) * 28;
  const x = Math.max(24, Math.min(viewportW - w - 24, 48 + offset));
  const y = Math.max(24, Math.min(viewportH - h - 24, 36 + offset));
  return { x, y, width: w, height: h };
}

export function clampFloatRect(
  rect: FloatWindowRect,
  boundsW: number,
  boundsH: number,
): FloatWindowRect {
  const minW = 280;
  const minH = 220;
  const width = Math.max(minW, Math.min(Math.max(minW, boundsW - 16), Math.round(rect.width)));
  const height = Math.max(minH, Math.min(Math.max(minH, boundsH - 16), Math.round(rect.height)));
  const x = Math.max(4, Math.min(Math.max(4, boundsW - 120), Math.round(rect.x)));
  const y = Math.max(4, Math.min(Math.max(4, boundsH - 64), Math.round(rect.y)));
  return { x, y, width, height };
}

export function computeNextUntitledName(existingNames: string[]): string {
  const used = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  for (let i = 1; i < 999; i++) {
    const candidate = `Untitled-${i}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `Untitled-${Date.now()}`;
}

export function pickNextActiveTabId(
  tabs: Array<{ id: string; windowState: DocumentWindowState }>,
  closingId: string,
): string | null {
  const remaining = tabs.filter((t) => t.id !== closingId);
  if (remaining.length === 0) return null;
  const visible = remaining.filter((t) => t.windowState !== 'minimized');
  if (visible.length === 0) return null;
  const idx = tabs.findIndex((t) => t.id === closingId);
  // Prefer adjacent visible tab
  for (let offset = 1; offset <= tabs.length; offset++) {
    const right = tabs[idx + offset];
    if (right && right.id !== closingId && right.windowState !== 'minimized') return right.id;
    const left = tabs[idx - offset];
    if (left && left.id !== closingId && left.windowState !== 'minimized') return left.id;
  }
  return visible[0].id;
}

export interface GuideLayoutSpec {
  columns: number;
  rows: number;
  columnGutter: number;
  rowGutter: number;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
}

/**
 * Generates Photoshop-grade New Guide Layout coordinates (columns, rows, gutters, and margins).
 */
export function buildGuideLayoutPositions(
  docWidth: number,
  docHeight: number,
  spec: GuideLayoutSpec,
): Array<{ axis: 'h' | 'v'; pos: number }> {
  const out: Array<{ axis: 'h' | 'v'; pos: number }> = [];
  const seen = new Set<string>();
  const add = (axis: 'h' | 'v', raw: number) => {
    const pos = Math.round(raw);
    const max = axis === 'h' ? docHeight : docWidth;
    if (pos <= 0 || pos >= max) return;
    const key = `${axis}:${pos}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ axis, pos });
  };

  const mL = Math.max(0, spec.marginLeft);
  const mR = Math.max(0, spec.marginRight);
  const mT = Math.max(0, spec.marginTop);
  const mB = Math.max(0, spec.marginBottom);

  if (mL > 0) add('v', mL);
  if (mR > 0) add('v', docWidth - mR);
  if (mT > 0) add('h', mT);
  if (mB > 0) add('h', docHeight - mB);

  const innerW = Math.max(1, docWidth - mL - mR);
  const innerH = Math.max(1, docHeight - mT - mB);

  const cols = Math.max(0, Math.min(24, Math.round(spec.columns)));
  if (cols >= 2) {
    const gutter = Math.max(0, spec.columnGutter);
    const colW = (innerW - gutter * (cols - 1)) / cols;
    if (colW > 1) {
      for (let c = 0; c < cols - 1; c++) {
        const edge = mL + colW * (c + 1) + gutter * c;
        add('v', edge);
        if (gutter > 0) add('v', edge + gutter);
      }
    }
  }

  const rows = Math.max(0, Math.min(24, Math.round(spec.rows)));
  if (rows >= 2) {
    const gutter = Math.max(0, spec.rowGutter);
    const rowH = (innerH - gutter * (rows - 1)) / rows;
    if (rowH > 1) {
      for (let r = 0; r < rows - 1; r++) {
        const edge = mT + rowH * (r + 1) + gutter * r;
        add('h', edge);
        if (gutter > 0) add('h', edge + gutter);
      }
    }
  }

  return out;
}
