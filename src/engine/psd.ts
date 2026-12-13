import { readPsd, writePsdBuffer } from 'ag-psd';
import type { Psd, Layer as PsdLayer, BlendMode as PsdBlendMode } from 'ag-psd';
import type { BlendMode, Layer } from '../types/editor';
import { createDefaultLayerEffects } from '../types/editor';
import { renderVectorShapeToContext } from './vector';

const BLEND_TO_PSD: Record<BlendMode, PsdBlendMode> = {
  normal: 'normal',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  darken: 'darken',
  lighten: 'lighten',
  'color-dodge': 'color dodge',
  'color-burn': 'color burn',
  'hard-light': 'hard light',
  'soft-light': 'soft light',
  difference: 'difference',
  exclusion: 'exclusion',
  hue: 'hue',
  saturation: 'saturation',
  color: 'color',
  luminosity: 'luminosity',
};

const PSD_TO_BLEND: Record<string, BlendMode> = Object.fromEntries(
  Object.entries(BLEND_TO_PSD).map(([k, v]) => [v, k as BlendMode]),
);

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, width);
  c.height = Math.max(1, height);
  return c;
}

export function rasterizeLayerToCanvas(layer: Layer, docWidth: number, docHeight: number): HTMLCanvasElement {
  const out = createCanvas(docWidth, docHeight);
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  if (layer.type === 'raster') {
    ctx.drawImage(layer.canvas, layer.x, layer.y);
  } else if (layer.type === 'vector' && layer.vectorShapes) {
    ctx.save();
    ctx.translate(layer.x, layer.y);
    for (const shape of layer.vectorShapes) {
      renderVectorShapeToContext(ctx, shape);
    }
    ctx.restore();
  } else if (layer.type === 'text' && layer.textData) {
    const td = layer.textData;
    ctx.save();
    ctx.translate(layer.x, layer.y);
    ctx.font = `${td.fontStyle} ${td.fontWeight} ${td.fontSize}px ${td.fontFamily}`;
    ctx.fillStyle = td.color;
    ctx.textAlign = td.align;
    ctx.textBaseline = 'top';
    const lines = td.content.split('\n');
    lines.forEach((line, idx) => {
      ctx.fillText(line, td.x, td.y + idx * td.fontSize * td.lineHeight);
    });
    ctx.restore();
  }

  return out;
}

/**
 * Exports all document layers + flattened composite into a real Adobe Photoshop (.psd) binary Blob.
 */
export function exportDocumentToPsd(
  layers: Layer[],
  width: number,
  height: number,
  compositeCanvas: HTMLCanvasElement,
): Blob {
  // Photoshop stores bottom-most layer first in children array
  const children: PsdLayer[] = [...layers].reverse().map((layer) => {
    const raster = rasterizeLayerToCanvas(layer, width, height);
    return {
      name: layer.name,
      left: 0,
      top: 0,
      opacity: Math.max(0, Math.min(1, layer.opacity / 100)),
      hidden: !layer.visible,
      blendMode: BLEND_TO_PSD[layer.blendMode] || 'normal',
      canvas: raster,
    };
  });

  const psd: Psd = {
    width,
    height,
    channels: 4,
    bitsPerChannel: 8,
    colorMode: 3, // RGB
    canvas: compositeCanvas,
    children,
  };

  const buffer = writePsdBuffer(psd);
  const uint8 = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  return new Blob([uint8.slice()], { type: 'image/vnd.adobe.photoshop' });
}

/**
 * Imports a real Adobe Photoshop (.psd) binary ArrayBuffer into ChromaStudio Layers.
 */
export function importPsdFromBuffer(buffer: ArrayBuffer, fileName: string): {
  name: string;
  width: number;
  height: number;
  layers: Layer[];
} {
  const psd = readPsd(buffer);
  const width = Math.max(1, psd.width || 1280);
  const height = Math.max(1, psd.height || 720);
  const imported: Layer[] = [];

  const flattenPsdChildren = (children: PsdLayer[], prefix = '') => {
    for (const child of children) {
      if (child.children && child.children.length > 0) {
        flattenPsdChildren(child.children, `${prefix}${child.name || 'Group'} / `);
        continue;
      }
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');
      if (ctx && child.canvas) {
        ctx.drawImage(child.canvas, child.left || 0, child.top || 0);
      }
      imported.push({
        id: `lyr_${Math.random().toString(36).slice(2, 10)}`,
        name: `${prefix}${child.name || 'Layer'}`,
        type: 'raster',
        visible: !child.hidden,
        locked: false,
        opacity: Math.round((child.opacity ?? 1) * 100),
        fillOpacity: 100,
        blendMode: PSD_TO_BLEND[child.blendMode || 'normal'] || 'normal',
        x: 0,
        y: 0,
        width,
        height,
        canvas,
        maskEnabled: false,
        effects: createDefaultLayerEffects(),
      });
    }
  };

  if (psd.children && psd.children.length > 0) {
    flattenPsdChildren(psd.children);
    // Reverse so top-most layer is index 0 in ChromaStudio
    imported.reverse();
  } else if (psd.canvas) {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    ctx?.drawImage(psd.canvas, 0, 0);
    imported.push({
      id: `lyr_${Math.random().toString(36).slice(2, 10)}`,
      name: 'Background',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width,
      height,
      canvas,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    });
  }

  return {
    name: fileName.replace(/\.psd$/i, '') || 'Imported PSD',
    width,
    height,
    layers: imported,
  };
}
