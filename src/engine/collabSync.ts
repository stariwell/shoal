import type { BrushSettings, Layer, SelectionRegion, ToolId } from '../types/editor';

export interface MergeRemoteLayersOptions {
  localClientId: string;
  activeStrokeLayerId?: string | null;
  forceReplace?: boolean;
}

/**
 * Deterministically merges an incoming remote room snapshot's layers with local live layers.
 * - On `forceReplace` (explicit Flatten Image or initial room join), remote layers replace local ones.
 * - Otherwise, preserves any layer owned by the local user that hasn't reached the remote snapshot yet,
 *   and preserves the local canvas reference if the local user is mid-stroke on that exact layer.
 */
export function mergeRemoteSnapshotLayers<T extends { id: string; ownerId?: string }>(
  localLayers: T[],
  remoteLayers: T[],
  options: MergeRemoteLayersOptions,
): T[] {
  if (remoteLayers.length === 0) return localLayers;
  if (options.forceReplace || localLayers.length === 0) {
    return [...remoteLayers];
  }

  const localById = new Map(localLayers.map((l) => [l.id, l]));
  const remoteIds = new Set(remoteLayers.map((l) => l.id));

  // Keep any locally-owned layer that was just created locally and isn't in the remote snapshot yet
  const unsyncedLocalOwned = localLayers.filter(
    (l) => Boolean(options.localClientId) && l.ownerId === options.localClientId && !remoteIds.has(l.id),
  );

  // If the local user is actively drawing on a layer, keep their live in-progress layer object
  // so their current brush stroke is never wiped mid-drag.
  const mergedRemote = remoteLayers.map((remoteLayer) => {
    if (options.activeStrokeLayerId && remoteLayer.id === options.activeStrokeLayerId) {
      const localLive = localById.get(remoteLayer.id);
      if (localLive) return localLive;
    }
    return remoteLayer;
  });

  if (unsyncedLocalOwned.length === 0) return mergedRemote;
  return [...unsyncedLocalOwned, ...mergedRemote];
}

export interface SharedUndoPatch<T extends { id: string; ownerId?: string }> {
  mergedLayers: T[];
  upsertedLayers: Array<{ layer: T; index: number }>;
  deletedLayerIds: string[];
  touchedCount: number;
}

/**
 * Computes a conflict-free Undo/Redo patch in Shared Workspace mode so one user pressing Undo
 * NEVER deletes or overwrites concurrent layers and strokes created by other collaborators.
 *
 * Strategy:
 * 1. Identify which layer IDs belong to the undo transition (`beforeSnap` vs `targetSnap`)
 *    plus layers owned by `localClientId` (or the active layer being edited).
 * 2. Keep EVERY live layer owned by other collaborators untouched from `currentLayers`.
 * 3. Restore/remove only the layers owned by `localClientId` (or the specific shared layer that changed
 *    between `beforeSnap` and `targetSnap`).
 */
export function computeSharedUndoPatch<T extends { id: string; ownerId?: string }>(
  currentLayers: T[],
  beforeSnapLayers: T[],
  targetSnapLayers: T[],
  localClientId: string,
  activeLayerId?: string,
): SharedUndoPatch<T> {
  const beforeById = new Map(beforeSnapLayers.map((l) => [l.id, l]));
  const targetById = new Map(targetSnapLayers.map((l) => [l.id, l]));
  const currentById = new Map(currentLayers.map((l) => [l.id, l]));

  // Layers owned by OTHER collaborators are always preserved as-is from live `currentLayers`
  const isOtherUsersLayer = (layer: T | undefined): boolean => {
    if (!layer || !layer.ownerId || !localClientId) return false;
    return layer.ownerId !== localClientId;
  };

  // Determine the candidate layer IDs that belong to this user's undo step
  const candidateIds = new Set<string>();
  for (const l of beforeSnapLayers) {
    if (!isOtherUsersLayer(l)) {
      if (!targetById.has(l.id) || l.ownerId === localClientId || l.id === activeLayerId) {
        candidateIds.add(l.id);
      }
    }
  }
  for (const l of targetSnapLayers) {
    if (!isOtherUsersLayer(l)) {
      if (!beforeById.has(l.id) || l.ownerId === localClientId || l.id === activeLayerId) {
        candidateIds.add(l.id);
      }
    }
  }

  const deletedLayerIds: string[] = [];
  const upsertedLayers: Array<{ layer: T; index: number }> = [];
  const nextLayers: T[] = [];
  const handled = new Set<string>();

  // Walk current live layers to preserve exact live collaborator ordering
  for (const live of currentLayers) {
    if (isOtherUsersLayer(live)) {
      nextLayers.push(live);
      handled.add(live.id);
      continue;
    }

    if (candidateIds.has(live.id)) {
      const restored = targetById.get(live.id);
      if (restored) {
        nextLayers.push(restored);
        upsertedLayers.push({ layer: restored, index: nextLayers.length - 1 });
        handled.add(live.id);
      } else {
        // Existed before, not in target -> delete this user's layer (as long as document keeps >= 1 layer)
        deletedLayerIds.push(live.id);
        handled.add(live.id);
      }
    } else {
      nextLayers.push(live);
      handled.add(live.id);
    }
  }

  // Re-insert any layer present in targetSnap that was deleted/missing from currentLayers
  for (let idx = 0; idx < targetSnapLayers.length; idx++) {
    const targetLayer = targetSnapLayers[idx];
    if (handled.has(targetLayer.id) || isOtherUsersLayer(targetLayer)) continue;
    if (!candidateIds.has(targetLayer.id) && currentById.has(targetLayer.id)) continue;
    const insertAt = Math.max(0, Math.min(nextLayers.length, idx));
    nextLayers.splice(insertAt, 0, targetLayer);
    upsertedLayers.push({ layer: targetLayer, index: insertAt });
    handled.add(targetLayer.id);
  }

  // Safety guard: never leave a document with 0 layers
  if (nextLayers.length === 0 && targetSnapLayers.length > 0) {
    nextLayers.push(targetSnapLayers[0]);
    upsertedLayers.push({ layer: targetSnapLayers[0], index: 0 });
  }

  return {
    mergedLayers: nextLayers,
    upsertedLayers,
    deletedLayerIds,
    touchedCount: upsertedLayers.length + deletedLayerIds.length,
  };
}

export interface BufferedLayerEvent<T = unknown> {
  layerId: string;
  event: T;
  enqueuedAt: number;
}

/**
 * Buffers remote events targeting a layerId that hasn't finished asynchronous deserialization yet
 * (e.g. a peer created a new layer and immediately streamed strokes 20ms later).
 */
export class PendingLayerEventBuffer<T = unknown> {
  private queues = new Map<string, BufferedLayerEvent<T>[]>();
  private readonly maxPerLayer: number;
  private readonly ttlMs: number;

  constructor(maxPerLayer = 120, ttlMs = 6000) {
    this.maxPerLayer = maxPerLayer;
    this.ttlMs = ttlMs;
  }

  enqueue(layerId: string, event: T, now = Date.now()): void {
    this.prune(now);
    const list = this.queues.get(layerId) || [];
    list.push({ layerId, event, enqueuedAt: now });
    if (list.length > this.maxPerLayer) {
      list.shift();
    }
    this.queues.set(layerId, list);
  }

  drain(layerId: string, now = Date.now()): T[] {
    const list = this.queues.get(layerId);
    if (!list || list.length === 0) return [];
    this.queues.delete(layerId);
    return list.filter((item) => now - item.enqueuedAt <= this.ttlMs).map((item) => item.event);
  }

  has(layerId: string): boolean {
    return (this.queues.get(layerId)?.length ?? 0) > 0;
  }

  clear(): void {
    this.queues.clear();
  }

  private prune(now: number): void {
    for (const [id, list] of this.queues.entries()) {
      const fresh = list.filter((item) => now - item.enqueuedAt <= this.ttlMs);
      if (fresh.length === 0) this.queues.delete(id);
      else if (fresh.length !== list.length) this.queues.set(id, fresh);
    }
  }
}

export type SettingConflictCode =
  | 'layer-locked'
  | 'position-locked'
  | 'layer-hidden'
  | 'owner-hidden'
  | 'layer-zero-opacity'
  | 'brush-zero-opacity'
  | 'non-raster-layer'
  | 'outside-selection'
  | 'alpha-lock-empty'
  | 'clone-no-source'
  | 'mask-disabled'
  | 'last-layer-delete'
  | 'bottom-layer-merge'
  | 'empty-undo'
  | 'empty-redo'
  | 'empty-clipboard';

export type SettingConflictActionKind =
  | 'unlock-layer'
  | 'unlock-position'
  | 'show-layer'
  | 'show-owner'
  | 'set-layer-opacity-100'
  | 'set-brush-opacity-100'
  | 'rasterize-layer'
  | 'new-raster-layer'
  | 'deselect'
  | 'disable-alpha-lock'
  | 'enable-clone-pick'
  | 'enable-mask';

export interface SettingConflictFeedback {
  code: SettingConflictCode;
  title: string;
  reason: string;
  actionLabel?: string;
  actionKind?: SettingConflictActionKind;
  targetLayerId?: string;
  targetOwnerId?: string;
}

export interface PaintGuardContext {
  tool: ToolId;
  activeLayer: Pick<
    Layer,
    'id' | 'name' | 'type' | 'visible' | 'locked' | 'positionLocked' | 'opacity' | 'fillOpacity' | 'alphaLock' | 'maskEnabled' | 'ownerId' | 'ownerName'
  > | null;
  brush: Pick<BrushSettings, 'opacity' | 'flow'>;
  editingMask: boolean;
  hiddenOwnerIds?: ReadonlySet<string> | null;
  selection?: SelectionRegion | null;
  pointInDoc?: { x: number; y: number } | null;
  pixelAlphaAtPoint?: number | null;
  hasCloneSource?: boolean;
}

const RASTER_PAINT_TOOLS = new Set<ToolId>([
  'brush',
  'pencil',
  'eraser',
  'bg-eraser',
  'smudge',
  'blur-tool',
  'sharpen-tool',
  'dodge',
  'burn',
  'sponge',
  'healing',
  'clone',
  'color-replace',
  'history-brush',
  'red-eye',
  'bucket',
  'gradient',
]);

export function isPointInsideSelectionBounds(selection: SelectionRegion, x: number, y: number): boolean {
  if (selection.type === 'mask' && selection.mask && selection.maskWidth && selection.maskHeight) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= selection.maskWidth || iy >= selection.maskHeight) return false;
    return selection.mask[iy * selection.maskWidth + ix] > 0;
  }
  if (selection.type === 'ellipse') {
    const cx = selection.x + selection.width / 2;
    const cy = selection.y + selection.height / 2;
    const rx = Math.max(1, selection.width / 2);
    const ry = Math.max(1, selection.height / 2);
    const nx = (x - cx) / rx;
    const ny = (y - cy) / ry;
    return nx * nx + ny * ny <= 1.05;
  }
  if (selection.type === 'lasso' && selection.points && selection.points.length >= 3) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const p of selection.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return x >= minX - 2 && x <= maxX + 2 && y >= minY - 2 && y <= maxY + 2;
  }
  return (
    x >= selection.x - 2 &&
    x <= selection.x + selection.width + 2 &&
    y >= selection.y - 2 &&
    y <= selection.y + selection.height + 2
  );
}

/**
 * Pure diagnostic engine explaining WHY a user's action cannot execute or wouldn't be visible
 * due to their current layer/brush/selection/workspace settings, paired with a 1-click fix.
 */
export function diagnoseSettingConflict(ctx: PaintGuardContext): SettingConflictFeedback | null {
  const { tool, activeLayer, brush, editingMask, hiddenOwnerIds, selection, pointInDoc, pixelAlphaAtPoint, hasCloneSource } = ctx;

  if (!activeLayer) {
    return {
      code: 'non-raster-layer',
      title: 'No active layer selected',
      reason: 'Select or create a pixel layer in the Layers panel before editing.',
      actionLabel: 'New Pixel Layer',
      actionKind: 'new-raster-layer',
    };
  }

  if (tool === 'move') {
    if (activeLayer.locked) {
      return {
        code: 'layer-locked',
        title: `"${activeLayer.name}" is locked`,
        reason: 'Layer Lock prevents moving or editing this layer.',
        actionLabel: 'Unlock Layer',
        actionKind: 'unlock-layer',
        targetLayerId: activeLayer.id,
      };
    }
    if (activeLayer.positionLocked) {
      return {
        code: 'position-locked',
        title: `"${activeLayer.name}" position is locked`,
        reason: 'Position Lock keeps this layer pinned in place so it cannot be dragged.',
        actionLabel: 'Unlock Position',
        actionKind: 'unlock-position',
        targetLayerId: activeLayer.id,
      };
    }
    return null;
  }

  if (!RASTER_PAINT_TOOLS.has(tool)) return null;

  if (activeLayer.locked) {
    return {
      code: 'layer-locked',
      title: `"${activeLayer.name}" is locked`,
      reason: 'Locked layers cannot be painted, erased, or filled until you unlock them.',
      actionLabel: 'Unlock Layer',
      actionKind: 'unlock-layer',
      targetLayerId: activeLayer.id,
    };
  }

  if (!editingMask && activeLayer.type !== 'raster') {
    const typeLabel =
      activeLayer.type === 'text'
        ? 'Text'
        : activeLayer.type === 'vector'
          ? 'Vector'
          : activeLayer.type === 'group'
            ? 'Folder Group'
            : 'Adjustment';
    return {
      code: 'non-raster-layer',
      title: `Can't paint directly on a ${typeLabel} layer`,
      reason:
        activeLayer.type === 'group' || activeLayer.type === 'adjustment'
          ? `${typeLabel} layers don't store raster pixels. Switch to or create a pixel layer to paint.`
          : `${typeLabel} layers stay editable until rasterized. Rasterize "${activeLayer.name}" or paint on a new pixel layer.`,
      actionLabel: activeLayer.type === 'group' || activeLayer.type === 'adjustment' ? 'New Pixel Layer' : 'Rasterize Layer',
      actionKind: activeLayer.type === 'group' || activeLayer.type === 'adjustment' ? 'new-raster-layer' : 'rasterize-layer',
      targetLayerId: activeLayer.id,
    };
  }

  if (editingMask && !activeLayer.maskEnabled) {
    return {
      code: 'mask-disabled',
      title: 'Layer mask is currently disabled',
      reason: `You're in Mask Edit mode on "${activeLayer.name}", but its mask is turned off.`,
      actionLabel: 'Enable Mask',
      actionKind: 'enable-mask',
      targetLayerId: activeLayer.id,
    };
  }

  const ownerKey = activeLayer.ownerId || '__shared__';
  if (hiddenOwnerIds && hiddenOwnerIds.has(ownerKey)) {
    const ownerLabel = activeLayer.ownerName || 'Shared';
    return {
      code: 'owner-hidden',
      title: `${ownerLabel}'s layers are hidden`,
      reason: `You toggled "Hide All Layers" for ${ownerLabel} in User Layers, so strokes on "${activeLayer.name}" won't be visible.`,
      actionLabel: `Show ${ownerLabel}'s Layers`,
      actionKind: 'show-owner',
      targetOwnerId: ownerKey,
    };
  }

  if (!activeLayer.visible) {
    return {
      code: 'layer-hidden',
      title: `"${activeLayer.name}" is hidden`,
      reason: 'Layer visibility (eye icon) is off, so anything you paint here will be invisible.',
      actionLabel: 'Show Layer',
      actionKind: 'show-layer',
      targetLayerId: activeLayer.id,
    };
  }

  if (activeLayer.opacity <= 0 || activeLayer.fillOpacity <= 0) {
    return {
      code: 'layer-zero-opacity',
      title: `"${activeLayer.name}" is at 0% opacity`,
      reason: 'Raise the layer opacity above 0% in Layers so your strokes can be seen.',
      actionLabel: 'Set Opacity 100%',
      actionKind: 'set-layer-opacity-100',
      targetLayerId: activeLayer.id,
    };
  }

  if (tool !== 'bucket' && tool !== 'gradient' && (brush.opacity <= 0 || brush.flow <= 0)) {
    return {
      code: 'brush-zero-opacity',
      title: 'Brush opacity or flow is at 0%',
      reason: 'Your brush settings are set to 0%, so strokes apply zero ink.',
      actionLabel: 'Set Brush 100%',
      actionKind: 'set-brush-opacity-100',
    };
  }

  if (tool === 'clone' && !hasCloneSource) {
    return {
      code: 'clone-no-source',
      title: 'No Clone Stamp source picked yet',
      reason: 'Hold Alt+Click on the canvas (or tap Pick Source) to choose what pixels to clone first.',
      actionLabel: 'Pick Source',
      actionKind: 'enable-clone-pick',
    };
  }

  if (selection && pointInDoc && !isPointInsideSelectionBounds(selection, pointInDoc.x, pointInDoc.y)) {
    return {
      code: 'outside-selection',
      title: 'Painting outside the active selection',
      reason: 'An active marching-ants selection masks edits to inside its boundary only.',
      actionLabel: 'Deselect (Ctrl+D)',
      actionKind: 'deselect',
    };
  }

  if (
    !editingMask &&
    activeLayer.alphaLock &&
    tool !== 'eraser' &&
    tool !== 'bg-eraser' &&
    typeof pixelAlphaAtPoint === 'number' &&
    pixelAlphaAtPoint === 0
  ) {
    return {
      code: 'alpha-lock-empty',
      title: `Alpha Lock is on for "${activeLayer.name}"`,
      reason: 'Alpha Lock only lets you paint over existing non-transparent pixels, so empty areas stay transparent.',
      actionLabel: 'Disable Alpha Lock',
      actionKind: 'disable-alpha-lock',
      targetLayerId: activeLayer.id,
    };
  }

  return null;
}
