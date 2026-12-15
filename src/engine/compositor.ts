import type { BlendMode, FreeTransformState, Layer, SerializedLayer, SerializedProject } from '../types/editor';
import { createDefaultLayerEffects } from '../types/editor';
import { applyAdjustmentToPixels } from './adjustments';
import { applyBlendIfAlpha } from './proFilters';
import { renderVectorShapeToContext } from './vector';

const BLEND_TO_CANVAS: Record<BlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'color-dodge',
  'color-burn': 'color-burn',
  'hard-light': 'hard-light',
  'soft-light': 'soft-light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

export interface DirtyRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function createOffscreenCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  return c;
}

export function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const dst = createOffscreenCanvas(src.width, src.height);
  const ctx = dst.getContext('2d');
  if (ctx) ctx.drawImage(src, 0, 0);
  return dst;
}

export function generateLayerThumbnail(layer: Layer, docWidth: number, docHeight: number): string {
  if (layer.type === 'adjustment' || layer.type === 'group') return '';
  const thumbW = 48;
  const thumbH = Math.max(24, Math.min(48, Math.round((docHeight / Math.max(1, docWidth)) * thumbW)));
  const c = createOffscreenCanvas(thumbW, thumbH);
  const ctx = c.getContext('2d');
  if (!ctx) return '';
  const scaleX = thumbW / Math.max(1, docWidth);
  const scaleY = thumbH / Math.max(1, docHeight);
  ctx.save();
  ctx.scale(scaleX, scaleY);
  drawSingleLayer(ctx, layer);
  ctx.restore();
  try {
    return c.toDataURL('image/png');
  } catch {
    return '';
  }
}

export function drawSingleLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  freeTransform?: FreeTransformState | null,
): void {
  if (layer.type === 'group' || layer.type === 'adjustment') return;

  ctx.save();
  if (freeTransform && freeTransform.layerId === layer.id) {
    const srcW = layer.width || freeTransform.width;
    const srcH = layer.height || freeTransform.height;
    const cx = layer.x + srcW / 2;
    const cy = layer.y + srcH / 2;
    const targetCx = freeTransform.x + (freeTransform.width * freeTransform.scaleX) / 2;
    const targetCy = freeTransform.y + (freeTransform.height * freeTransform.scaleY) / 2;
    ctx.translate(targetCx, targetCy);
    ctx.rotate(((freeTransform.rotationDeg || 0) * Math.PI) / 180);
    ctx.scale(freeTransform.scaleX, freeTransform.scaleY);
    ctx.translate(-cx, -cy);
  }
  ctx.translate(layer.x, layer.y);

  // Layer effects: Drop Shadow & Outer Glow
  if (layer.effects?.dropShadow?.enabled) {
    const ds = layer.effects.dropShadow;
    ctx.shadowColor = ds.color;
    ctx.shadowBlur = ds.blur;
    ctx.shadowOffsetX = ds.offsetX;
    ctx.shadowOffsetY = ds.offsetY;
  } else if (layer.effects?.outerGlow?.enabled) {
    const og = layer.effects.outerGlow;
    ctx.shadowColor = og.color;
    ctx.shadowBlur = og.blur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  if (layer.type === 'raster') {
    const strokeEnabled = Boolean(layer.effects?.stroke?.enabled && layer.effects.stroke.width > 0);
    const overlayEnabled = Boolean(layer.effects?.colorOverlay?.enabled && (layer.effects.colorOverlay.opacity ?? 0) > 0);

    if (strokeEnabled) {
      const w = Math.max(1, Math.min(40, layer.effects.stroke.width));
      const tint = getPooledCanvas('fx', layer.canvas.width, layer.canvas.height);
      const tctx = tint.getContext('2d');
      if (tctx) {
        tctx.clearRect(0, 0, tint.width, tint.height);
        tctx.drawImage(layer.canvas, 0, 0);
        tctx.globalCompositeOperation = 'source-in';
        tctx.fillStyle = layer.effects.stroke.color;
        tctx.fillRect(0, 0, tint.width, tint.height);
        tctx.globalCompositeOperation = 'source-over';
        const steps = w <= 3 ? 8 : 16;
        for (let i = 0; i < steps; i++) {
          const ang = (i / steps) * Math.PI * 2;
          ctx.drawImage(tint, Math.cos(ang) * w, Math.sin(ang) * w);
        }
        // Clear shadow before drawing inner fill so drop shadow isn't doubled over the stroke
        ctx.shadowColor = 'rgba(0,0,0,0)';
        ctx.shadowBlur = 0;
      }
    }

    if (overlayEnabled && layer.effects.colorOverlay) {
      const ov = getPooledCanvas('fx', layer.canvas.width, layer.canvas.height);
      const octx = ov.getContext('2d');
      if (octx) {
        octx.clearRect(0, 0, ov.width, ov.height);
        octx.drawImage(layer.canvas, 0, 0);
        octx.globalCompositeOperation = 'source-atop';
        octx.globalAlpha = Math.max(0, Math.min(1, layer.effects.colorOverlay.opacity / 100));
        octx.fillStyle = layer.effects.colorOverlay.color;
        octx.fillRect(0, 0, ov.width, ov.height);
        octx.globalAlpha = 1;
        octx.globalCompositeOperation = 'source-over';
        ctx.drawImage(ov, 0, 0);
      } else {
        ctx.drawImage(layer.canvas, 0, 0);
      }
    } else {
      ctx.drawImage(layer.canvas, 0, 0);
    }
  } else if (layer.type === 'vector' && layer.vectorShapes) {
    for (const shape of layer.vectorShapes) {
      renderVectorShapeToContext(ctx, shape);
    }
  } else if (layer.type === 'text' && layer.textData) {
    const td = layer.textData;
    ctx.font = `${td.fontStyle} ${td.fontWeight} ${td.fontSize}px "${td.fontFamily}", sans-serif`;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${td.letterSpacing || 0}px`;
    }
    const overlayActive = Boolean(layer.effects?.colorOverlay?.enabled && (layer.effects.colorOverlay.opacity ?? 0) > 0);
    ctx.fillStyle = overlayActive && layer.effects.colorOverlay ? layer.effects.colorOverlay.color : td.color;
    ctx.textAlign = td.align;
    ctx.textBaseline = 'top';
    const lh = td.lineHeight || 1.25;
    const lines = td.content.split('\n');
    lines.forEach((line, idx) => {
      const yPos = td.y + idx * td.fontSize * lh;
      if (layer.effects?.stroke?.enabled && layer.effects.stroke.width > 0) {
        ctx.strokeStyle = layer.effects.stroke.color;
        ctx.lineWidth = layer.effects.stroke.width * 2;
        ctx.lineJoin = 'round';
        ctx.strokeText(line, td.x, yPos);
      }
      ctx.fillText(line, td.x, yPos);
    });
  }

  ctx.restore();
}

export interface ChannelVisibility {
  r: boolean;
  g: boolean;
  b: boolean;
}

// Reusable pooled scratch canvases eliminate per-frame full-res GPU/DOM allocations
let _pooledMaskCanvas: HTMLCanvasElement | null = null;
let _pooledClipCanvas: HTMLCanvasElement | null = null;
let _pooledAdjCanvas: HTMLCanvasElement | null = null;
let _pooledFxCanvas: HTMLCanvasElement | null = null;

function getPooledCanvas(
  slot: 'mask' | 'clip' | 'adj' | 'fx',
  width: number,
  height: number,
): HTMLCanvasElement {
  const existing =
    slot === 'mask'
      ? _pooledMaskCanvas
      : slot === 'clip'
        ? _pooledClipCanvas
        : slot === 'fx'
          ? _pooledFxCanvas
          : _pooledAdjCanvas;
  if (existing) {
    if (existing.width !== width || existing.height !== height) {
      existing.width = width;
      existing.height = height;
    }
    return existing;
  }
  const created = createOffscreenCanvas(width, height);
  if (slot === 'mask') _pooledMaskCanvas = created;
  else if (slot === 'clip') _pooledClipCanvas = created;
  else if (slot === 'fx') _pooledFxCanvas = created;
  else _pooledAdjCanvas = created;
  return created;
}

/**
 * Releases all pooled compositor scratch canvases back to browser GC / GPU VRAM.
 */
export function purgeCompositorPools(): number {
  let freedBytes = 0;
  for (const c of [_pooledMaskCanvas, _pooledClipCanvas, _pooledAdjCanvas, _pooledFxCanvas]) {
    if (c) {
      freedBytes += c.width * c.height * 4;
      c.width = 0;
      c.height = 0;
    }
  }
  _pooledMaskCanvas = null;
  _pooledClipCanvas = null;
  _pooledAdjCanvas = null;
  _pooledFxCanvas = null;
  return freedBytes;
}

/**
 * Resolves effective visibility & opacity walking up any ancestor Layer Groups.
 */
export function resolveEffectiveGroupState(
  layer: Layer,
  byId: Map<string, Layer>,
): { visible: boolean; opacityMult: number } {
  if (!layer.visible || layer.opacity <= 0) {
    return { visible: false, opacityMult: 0 };
  }
  let opacityMult = 1;
  let parentId = layer.parentId;
  let guard = 0;
  while (parentId && guard < 12) {
    const group = byId.get(parentId);
    if (!group) break;
    if (!group.visible || group.opacity <= 0) {
      return { visible: false, opacityMult: 0 };
    }
    opacityMult *= Math.max(0, Math.min(1, group.opacity / 100));
    parentId = group.parentId;
    guard++;
  }
  return { visible: true, opacityMult };
}

/**
 * Clamps and normalizes an optional dirty rectangle to integer pixel bounds inside the document.
 */
export function clampDirtyRect(
  rect: DirtyRect | undefined,
  width: number,
  height: number,
): DirtyRect | null {
  if (!rect) return null;
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const right = Math.min(width, Math.ceil(rect.x + rect.width));
  const bottom = Math.min(height, Math.ceil(rect.y + rect.height));
  const w = right - x;
  const h = bottom - y;
  if (w <= 0 || h <= 0) return null;
  if (x === 0 && y === 0 && w >= width && h >= height) return null;
  return { x, y, width: w, height: h };
}

/**
 * Composites all visible layers bottom-to-top onto the destination canvas.
 * Supports:
 * - Raster, Vector, Text, Live Non-Destructive Adjustment Layers, and Layer Groups
 * - Layer Masks, Clipping Masks, Blend Modes, Drop Shadows / Outer Glows
 * - Optional scissored `dirtyRect` for ultra-fast partial brush compositing
 */
export function compositeDocument(
  destCanvas: HTMLCanvasElement,
  layers: Layer[],
  width: number,
  height: number,
  channels: ChannelVisibility = { r: true, g: true, b: true },
  dirtyRect?: DirtyRect,
  freeTransform?: FreeTransformState | null,
  hiddenLayerId?: string | null,
): void {
  const resized = destCanvas.width !== width || destCanvas.height !== height;
  if (resized) {
    destCanvas.width = width;
    destCanvas.height = height;
  }
  // Keep GPU hardware acceleration active on the main display canvas (never force willReadFrequently!)
  const ctx = destCanvas.getContext('2d');
  if (!ctx) return;

  const byId = new Map<string, Layer>();
  for (const l of layers) byId.set(l.id, l);

  // Scissored dirty-rect fast path (skip if canvas just resized)
  const region = resized ? null : clampDirtyRect(dirtyRect, width, height);
  const rx = region ? region.x : 0;
  const ry = region ? region.y : 0;
  const rw = region ? region.width : width;
  const rh = region ? region.height : height;

  ctx.save();
  if (region) {
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();
  }
  ctx.clearRect(rx, ry, rw, rh);

  // Layers array is top-to-bottom (Photoshop UI order), so composite in reverse
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (layer.type === 'group') continue;
    if (hiddenLayerId && layer.id === hiddenLayerId) continue;

    const groupState = resolveEffectiveGroupState(layer, byId);
    if (!groupState.visible) continue;

    // Resolve Clipping Mask base layer (nearest non-clipped drawable layer directly underneath)
    let clipBase: Layer | null = null;
    if (layer.clippingMask) {
      for (let j = i + 1; j < layers.length; j++) {
        if (!layers[j].clippingMask && layers[j].type !== 'group' && layers[j].type !== 'adjustment') {
          clipBase = layers[j];
          break;
        }
      }
      if (clipBase && !resolveEffectiveGroupState(clipBase, byId).visible) {
        continue;
      }
    }

    const effectiveAlpha = Math.max(
      0,
      Math.min(1, (layer.opacity / 100) * (layer.fillOpacity / 100) * groupState.opacityMult),
    );
    if (effectiveAlpha <= 0) continue;

    // LIVE NON-DESTRUCTIVE ADJUSTMENT LAYER
    if (layer.type === 'adjustment' && layer.adjustment) {
      const adjCanvas = getPooledCanvas('adj', width, height);
      const aCtx = adjCanvas.getContext('2d', { willReadFrequently: true });
      if (aCtx) {
        aCtx.save();
        aCtx.globalCompositeOperation = 'source-over';
        aCtx.clearRect(rx, ry, rw, rh);
        aCtx.drawImage(destCanvas, rx, ry, rw, rh, rx, ry, rw, rh);
        const img = aCtx.getImageData(rx, ry, rw, rh);
        applyAdjustmentToPixels(img.data, layer.adjustment);
        aCtx.putImageData(img, rx, ry);

        if (layer.maskEnabled && layer.maskCanvas) {
          aCtx.globalCompositeOperation = 'destination-in';
          aCtx.drawImage(layer.maskCanvas, 0, 0, width, height);
        }
        if (clipBase) {
          const baseMask = getPooledCanvas('clip', width, height);
          const bCtx = baseMask.getContext('2d');
          if (bCtx) {
            bCtx.save();
            bCtx.globalCompositeOperation = 'source-over';
            bCtx.clearRect(rx, ry, rw, rh);
            drawSingleLayer(bCtx, clipBase);
            if (clipBase.maskEnabled && clipBase.maskCanvas) {
              bCtx.globalCompositeOperation = 'destination-in';
              bCtx.drawImage(clipBase.maskCanvas, 0, 0, width, height);
            }
            bCtx.restore();
            aCtx.globalCompositeOperation = 'destination-in';
            aCtx.drawImage(baseMask, rx, ry, rw, rh, rx, ry, rw, rh);
          }
        }
        aCtx.restore();

        ctx.save();
        ctx.globalAlpha = effectiveAlpha;
        ctx.globalCompositeOperation = BLEND_TO_CANVAS[layer.blendMode] || 'source-over';
        ctx.drawImage(adjCanvas, rx, ry, rw, rh, rx, ry, rw, rh);
        ctx.restore();
      }
      continue;
    }

    ctx.save();
    ctx.globalAlpha = effectiveAlpha;
    ctx.globalCompositeOperation = BLEND_TO_CANVAS[layer.blendMode] || 'source-over';
    const hasBlendIf = Boolean(layer.blendIf?.enabled);
    if ((layer.maskEnabled && layer.maskCanvas) || clipBase || hasBlendIf) {
      const temp = getPooledCanvas('mask', width, height);
      const tCtx = temp.getContext('2d', hasBlendIf ? { willReadFrequently: true } : undefined);
      if (tCtx) {
        tCtx.save();
        tCtx.globalCompositeOperation = 'source-over';
        tCtx.clearRect(rx, ry, rw, rh);
        drawSingleLayer(tCtx, layer, freeTransform);
        if (hasBlendIf && layer.blendIf && rw > 0 && rh > 0) {
          const bImg = tCtx.getImageData(rx, ry, rw, rh);
          applyBlendIfAlpha(bImg.data, layer.blendIf);
          tCtx.putImageData(bImg, rx, ry);
        }
        if (layer.maskEnabled && layer.maskCanvas) {
          tCtx.globalCompositeOperation = 'destination-in';
          tCtx.drawImage(layer.maskCanvas, 0, 0, width, height);
        }
        if (clipBase) {
          const baseMask = getPooledCanvas('clip', width, height);
          const bCtx = baseMask.getContext('2d');
          if (bCtx) {
            bCtx.save();
            bCtx.globalCompositeOperation = 'source-over';
            bCtx.clearRect(rx, ry, rw, rh);
            drawSingleLayer(bCtx, clipBase, freeTransform);
            if (clipBase.maskEnabled && clipBase.maskCanvas) {
              bCtx.globalCompositeOperation = 'destination-in';
              bCtx.drawImage(clipBase.maskCanvas, 0, 0, width, height);
            }
            bCtx.restore();
            tCtx.globalCompositeOperation = 'destination-in';
            tCtx.drawImage(baseMask, rx, ry, rw, rh, rx, ry, rw, rh);
          }
        }
        tCtx.restore();
        ctx.drawImage(temp, rx, ry, rw, rh, rx, ry, rw, rh);
      }
    } else {
      drawSingleLayer(ctx, layer, freeTransform);
    }
    ctx.restore();
  }

  ctx.restore();

  // Apply channel isolation if user disabled R, G, or B in Channels panel
  if (!channels.r || !channels.g || !channels.b) {
    const img = ctx.getImageData(rx, ry, rw, rh);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!channels.r) d[i] = 0;
      if (!channels.g) d[i + 1] = 0;
      if (!channels.b) d[i + 2] = 0;
    }
    ctx.putImageData(img, rx, ry);
  }
}

export function serializeLayers(layers: Layer[]): SerializedLayer[] {
  return layers.map((l) => ({
    id: l.id,
    name: l.name,
    type: l.type,
    visible: l.visible,
    locked: l.locked,
    positionLocked: Boolean(l.positionLocked),
    colorTag: l.colorTag || 'none',
    blendIf: l.blendIf ? { ...l.blendIf } : undefined,
    alphaLock: Boolean(l.alphaLock),
    clippingMask: Boolean(l.clippingMask),
    parentId: l.parentId,
    expanded: l.expanded,
    opacity: l.opacity,
    fillOpacity: l.fillOpacity,
    blendMode: l.blendMode,
    x: l.x,
    y: l.y,
    width: l.width,
    height: l.height,
    dataUrl: l.type === 'raster' ? l.canvas.toDataURL('image/png') : '',
    maskEnabled: l.maskEnabled,
    maskDataUrl: l.maskCanvas ? l.maskCanvas.toDataURL('image/png') : undefined,
    vectorShapes: l.vectorShapes ? JSON.parse(JSON.stringify(l.vectorShapes)) : undefined,
    textData: l.textData ? { ...l.textData } : undefined,
    adjustment: l.adjustment ? { ...l.adjustment } : undefined,
    effects: JSON.parse(JSON.stringify(l.effects || createDefaultLayerEffects())),
  }));
}

export async function deserializeLayers(
  serialized: SerializedLayer[],
  docWidth: number,
  docHeight: number,
): Promise<Layer[]> {
  const result: Layer[] = [];
  for (const s of serialized) {
    // Non-raster layers (vector, text, adjustment, group) render procedurally and never need full-res pixel buffers
    const canvas =
      s.type === 'raster'
        ? createOffscreenCanvas(s.width || docWidth, s.height || docHeight)
        : createOffscreenCanvas(1, 1);
    if (s.type === 'raster' && s.dataUrl) {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = s.dataUrl;
      });
    }
    let maskCanvas: HTMLCanvasElement | undefined;
    if (s.maskDataUrl) {
      maskCanvas = createOffscreenCanvas(docWidth, docHeight);
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          maskCanvas!.getContext('2d')?.drawImage(img, 0, 0);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = s.maskDataUrl!;
      });
    }
    const layer: Layer = {
      id: s.id,
      name: s.name,
      type: s.type,
      visible: s.visible,
      locked: s.locked,
      positionLocked: Boolean(s.positionLocked),
      colorTag: s.colorTag || 'none',
      blendIf: s.blendIf ? { ...s.blendIf } : undefined,
      alphaLock: Boolean(s.alphaLock),
      clippingMask: Boolean(s.clippingMask),
      parentId: s.parentId,
      expanded: s.expanded,
      opacity: s.opacity,
      fillOpacity: s.fillOpacity ?? 100,
      blendMode: s.blendMode || 'normal',
      x: s.x || 0,
      y: s.y || 0,
      width: s.width || docWidth,
      height: s.height || docHeight,
      canvas,
      maskEnabled: Boolean(s.maskEnabled),
      maskCanvas,
      vectorShapes: s.vectorShapes ? JSON.parse(JSON.stringify(s.vectorShapes)) : undefined,
      textData: s.textData ? { ...s.textData } : undefined,
      adjustment: s.adjustment ? { ...s.adjustment } : undefined,
      effects: s.effects ? JSON.parse(JSON.stringify(s.effects)) : createDefaultLayerEffects(),
    };
    layer.thumbnail = generateLayerThumbnail(layer, docWidth, docHeight);
    result.push(layer);
  }
  return result;
}

export function buildSerializedProject(
  id: string,
  name: string,
  width: number,
  height: number,
  dpi: number,
  activeLayerId: string,
  layers: Layer[],
): SerializedProject {
  return {
    id,
    name,
    width,
    height,
    dpi,
    colorMode: 'RGB',
    bitDepth: 8,
    activeLayerId,
    layers: serializeLayers(layers),
    updatedAt: new Date().toISOString(),
  };
}
