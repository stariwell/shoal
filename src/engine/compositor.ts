import type { BlendMode, Layer, SerializedLayer, SerializedProject } from '../types/editor';
import { createDefaultLayerEffects } from '../types/editor';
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

export function drawSingleLayer(ctx: CanvasRenderingContext2D, layer: Layer): void {
  ctx.save();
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
    ctx.drawImage(layer.canvas, 0, 0);
  } else if (layer.type === 'vector' && layer.vectorShapes) {
    for (const shape of layer.vectorShapes) {
      renderVectorShapeToContext(ctx, shape);
    }
  } else if (layer.type === 'text' && layer.textData) {
    const td = layer.textData;
    ctx.font = `${td.fontStyle} ${td.fontWeight} ${td.fontSize}px "${td.fontFamily}", sans-serif`;
    ctx.fillStyle = td.color;
    ctx.textAlign = td.align;
    ctx.textBaseline = 'top';
    const lines = td.content.split('\n');
    lines.forEach((line, idx) => {
      const yPos = td.y + idx * td.fontSize * td.lineHeight;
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

/**
 * Composites all visible layers bottom-to-top onto the destination canvas.
 */
export function compositeDocument(
  destCanvas: HTMLCanvasElement,
  layers: Layer[],
  width: number,
  height: number,
  channels: ChannelVisibility = { r: true, g: true, b: true },
): void {
  if (destCanvas.width !== width || destCanvas.height !== height) {
    destCanvas.width = width;
    destCanvas.height = height;
  }
  const ctx = destCanvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);

  // Layers array is top-to-bottom (Photoshop UI order), so composite in reverse
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer.visible || layer.opacity <= 0) continue;

    // Resolve Clipping Mask base layer (nearest non-clipped layer directly underneath)
    let clipBase: Layer | null = null;
    if (layer.clippingMask) {
      for (let j = i + 1; j < layers.length; j++) {
        if (!layers[j].clippingMask) {
          clipBase = layers[j];
          break;
        }
      }
      if (clipBase && (!clipBase.visible || clipBase.opacity <= 0)) {
        continue;
      }
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (layer.opacity / 100) * (layer.fillOpacity / 100)));
    ctx.globalCompositeOperation = BLEND_TO_CANVAS[layer.blendMode] || 'source-over';
    if ((layer.maskEnabled && layer.maskCanvas) || clipBase) {
      const temp = createOffscreenCanvas(width, height);
      const tCtx = temp.getContext('2d');
      if (tCtx) {
        drawSingleLayer(tCtx, layer);
        if (layer.maskEnabled && layer.maskCanvas) {
          tCtx.globalCompositeOperation = 'destination-in';
          tCtx.drawImage(layer.maskCanvas, 0, 0, width, height);
        }
        if (clipBase) {
          const baseMask = createOffscreenCanvas(width, height);
          const bCtx = baseMask.getContext('2d');
          if (bCtx) {
            drawSingleLayer(bCtx, clipBase);
            if (clipBase.maskEnabled && clipBase.maskCanvas) {
              bCtx.globalCompositeOperation = 'destination-in';
              bCtx.drawImage(clipBase.maskCanvas, 0, 0, width, height);
            }
            tCtx.globalCompositeOperation = 'destination-in';
            tCtx.drawImage(baseMask, 0, 0);
          }
        }
        ctx.drawImage(temp, 0, 0);
      }
    } else {
      drawSingleLayer(ctx, layer);
    }
    ctx.restore();
  }

  // Apply channel isolation if user disabled R, G, or B in Channels panel
  if (!channels.r || !channels.g || !channels.b) {
    const img = ctx.getImageData(0, 0, width, height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (!channels.r) d[i] = 0;
      if (!channels.g) d[i + 1] = 0;
      if (!channels.b) d[i + 2] = 0;
    }
    ctx.putImageData(img, 0, 0);
  }
}

export function serializeLayers(layers: Layer[]): SerializedLayer[] {
  return layers.map((l) => ({
    id: l.id,
    name: l.name,
    type: l.type,
    visible: l.visible,
    locked: l.locked,
    alphaLock: Boolean(l.alphaLock),
    clippingMask: Boolean(l.clippingMask),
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
    const canvas = createOffscreenCanvas(s.width || docWidth, s.height || docHeight);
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
      alphaLock: Boolean(s.alphaLock),
      clippingMask: Boolean(s.clippingMask),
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
