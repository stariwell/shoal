import type {
  AnimationState,
  BlendMode,
  CanvasPaperSettings,
  FreeTransformState,
  Layer,
  PatternPresetId,
  ProofMode,
  SerializedLayer,
  SerializedProject,
} from '../types/editor';
import { createDefaultLayerEffects } from '../types/editor';
import { applyAdjustmentToPixels } from './adjustments';
import { applyBlendIfAlpha } from './proFilters';
import { applySoftProofTransform } from './studioSuite20';
import { applyPaperTextureToCanvas } from './paperTextures';
import { drawWarpedTextLine } from './studioSuiteNext20';
import { renderVectorShapeToContext } from './vector';
import { warpMeshPixels, warpPerspectivePixels } from './warpMesh';
import { evaluateSmartFilterStack, hasAnyLayerEffectEnabled } from './smartObjects';
import { buildTextPathSamples, computeTextOnPathPlacements } from './vectorBooleansAndPathText';
import { computeOnionSkinGhosts, getAnimationFrameLayers } from './animationEngine';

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
  const ctx = dst.getContext('2d', { willReadFrequently: true });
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

function buildPatternTileCanvas(presetId: PatternPresetId, scalePct: number): HTMLCanvasElement {
  const s = Math.max(12, Math.round((24 * Math.max(25, Math.min(300, scalePct))) / 100));
  const tile = createOffscreenCanvas(s, s);
  const ctx = tile.getContext('2d');
  if (!ctx) return tile;
  ctx.clearRect(0, 0, s, s);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(1, s * 0.08);

  if (presetId === 'checker') {
    const h = s / 2;
    ctx.fillRect(0, 0, h, h);
    ctx.fillRect(h, h, h, h);
  } else if (presetId === 'stripes') {
    ctx.beginPath();
    ctx.moveTo(0, s);
    ctx.lineTo(s, 0);
    ctx.moveTo(-s / 2, s / 2);
    ctx.lineTo(s / 2, -s / 2);
    ctx.moveTo(s / 2, s * 1.5);
    ctx.lineTo(s * 1.5, s / 2);
    ctx.stroke();
  } else if (presetId === 'dots' || presetId === 'halftone-dots') {
    const r = presetId === 'halftone-dots' ? s * 0.24 : s * 0.16;
    ctx.beginPath();
    ctx.arc(s * 0.25, s * 0.25, r, 0, Math.PI * 2);
    ctx.arc(s * 0.75, s * 0.75, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (presetId === 'brick') {
    ctx.strokeRect(0, 0, s, s / 2);
    ctx.beginPath();
    ctx.moveTo(s / 2, s / 2);
    ctx.lineTo(s / 2, s);
    ctx.moveTo(0, s);
    ctx.lineTo(s, s);
    ctx.stroke();
  } else if (presetId === 'crosshatch') {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(s, s);
    ctx.moveTo(s, 0);
    ctx.lineTo(0, s);
    ctx.stroke();
  } else if (presetId === 'hex') {
    const cx = s / 2;
    const cy = s / 2;
    const r = s * 0.42;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  } else {
    // paper-weave
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(0, 0, s, Math.max(1, s * 0.14));
    ctx.fillRect(0, 0, Math.max(1, s * 0.14), s);
  }
  return tile;
}

/**
 * Re-evaluates a Smart Object's non-destructive filter stack from its immutable source buffer.
 */
export async function recomputeSmartObjectCanvas(layer: Layer): Promise<void> {
  if (!layer.smartObject) return;
  const so = layer.smartObject;
  const w = Math.max(1, so.sourceWidth || layer.width);
  const h = Math.max(1, so.sourceHeight || layer.height);
  if (layer.canvas.width !== w || layer.canvas.height !== h) {
    layer.canvas.width = w;
    layer.canvas.height = h;
  }
  const srcCanvas = createOffscreenCanvas(w, h);
  const sCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) return;

  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      sCtx.drawImage(img, 0, 0, w, h);
      resolve();
    };
    img.onerror = () => resolve();
    img.src = so.sourceDataUrl;
  });

  const srcImg = sCtx.getImageData(0, 0, w, h);
  const evaluated = evaluateSmartFilterStack(srcImg.data, w, h, so.filters);
  const dstCtx = layer.canvas.getContext('2d');
  if (dstCtx) {
    dstCtx.clearRect(0, 0, w, h);
    dstCtx.putImageData(new ImageData(new Uint8ClampedArray(evaluated), w, h), 0, 0);
  }
}

/**
 * Commits a 4-Corner Perspective or 3x3 Bezier Mesh Warp at full resolution onto a destination canvas.
 */
export function renderWarpedLayerToCanvas(
  srcCanvas: HTMLCanvasElement,
  freeTransform: FreeTransformState,
  previewMaxDim?: number,
): HTMLCanvasElement {
  const srcW = Math.max(1, srcCanvas.width);
  const srcH = Math.max(1, srcCanvas.height);
  const scale = previewMaxDim && Math.max(srcW, srcH) > previewMaxDim ? previewMaxDim / Math.max(srcW, srcH) : 1;
  const rw = Math.max(2, Math.round(srcW * scale));
  const rh = Math.max(2, Math.round(srcH * scale));

  const work = createOffscreenCanvas(rw, rh);
  const wCtx = work.getContext('2d', { willReadFrequently: true });
  if (!wCtx) return srcCanvas;
  wCtx.drawImage(srcCanvas, 0, 0, rw, rh);
  const srcRgba = wCtx.getImageData(0, 0, rw, rh).data;

  let warped: Uint8ClampedArray;
  if (freeTransform.mode === 'perspective' && freeTransform.corners) {
    const scaledCorners = freeTransform.corners.map((p) => ({ x: p.x * scale, y: p.y * scale })) as [
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
      { x: number; y: number },
    ];
    warped = warpPerspectivePixels(srcRgba, rw, rh, scaledCorners, rw, rh);
  } else if (freeTransform.mode === 'mesh' && freeTransform.meshPoints && freeTransform.meshPoints.length === 16) {
    const scaledMesh = freeTransform.meshPoints.map((p) => ({ x: p.x * scale, y: p.y * scale }));
    warped = warpMeshPixels(srcRgba, rw, rh, scaledMesh, rw, rh, previewMaxDim ? 12 : 24);
  } else {
    return srcCanvas;
  }

  const out = createOffscreenCanvas(rw, rh);
  const oCtx = out.getContext('2d');
  if (oCtx) {
    oCtx.putImageData(new ImageData(new Uint8ClampedArray(warped), rw, rh), 0, 0);
  }
  return out;
}

export function drawSingleLayer(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  freeTransform?: FreeTransformState | null,
  allLayers?: Layer[],
): void {
  if (layer.type === 'group' || layer.type === 'adjustment') return;

  const isWarpPreview = Boolean(
    freeTransform &&
      freeTransform.layerId === layer.id &&
      (freeTransform.mode === 'perspective' || freeTransform.mode === 'mesh'),
  );

  ctx.save();
  if (freeTransform && freeTransform.layerId === layer.id && !isWarpPreview) {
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

  // Interactive Perspective / 3x3 Mesh Warp live preview
  if (isWarpPreview && freeTransform && layer.type === 'raster') {
    const preview = renderWarpedLayerToCanvas(layer.canvas, freeTransform, 400);
    ctx.drawImage(preview, 0, 0, layer.canvas.width, layer.canvas.height);
    ctx.restore();
    return;
  }

  // Layer effects: Drop Shadow & Outer Glow
  const fx = layer.effects;
  const hasAnyStyle = hasAnyLayerEffectEnabled(fx);
  const fillAlpha = Math.max(0, Math.min(1, (layer.fillOpacity ?? 100) / 100));

  if (fx?.dropShadow?.enabled) {
    const ds = fx.dropShadow;
    ctx.shadowColor = ds.color;
    ctx.shadowBlur = ds.blur;
    ctx.shadowOffsetX = ds.offsetX;
    ctx.shadowOffsetY = ds.offsetY;
  } else if (fx?.outerGlow?.enabled) {
    const og = fx.outerGlow;
    ctx.shadowColor = og.color;
    ctx.shadowBlur = og.blur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  if (layer.type === 'raster') {
    const strokeEnabled = Boolean(fx?.stroke?.enabled && fx.stroke.width > 0);
    const overlayEnabled = Boolean(fx?.colorOverlay?.enabled && (fx.colorOverlay.opacity ?? 0) > 0);
    const gradOverlayEnabled = Boolean(fx?.gradientOverlay?.enabled && (fx.gradientOverlay.opacity ?? 0) > 0);
    const innerShadowEnabled = Boolean(fx?.innerShadow?.enabled && (fx.innerShadow.opacity ?? 0) > 0);
    const innerGlowEnabled = Boolean(fx?.innerGlow?.enabled && (fx.innerGlow.opacity ?? 0) > 0);
    const bevelEnabled = Boolean(fx?.bevelEmboss?.enabled && (fx.bevelEmboss.opacity ?? 0) > 0);
    const satinEnabled = Boolean(fx?.satin?.enabled && (fx.satin.opacity ?? 0) > 0);
    const patternEnabled = Boolean(fx?.patternOverlay?.enabled && (fx.patternOverlay.opacity ?? 0) > 0);
    const needsFxBuffer =
      overlayEnabled ||
      gradOverlayEnabled ||
      innerShadowEnabled ||
      innerGlowEnabled ||
      bevelEnabled ||
      satinEnabled ||
      patternEnabled ||
      (hasAnyStyle && fillAlpha < 1);

    if (strokeEnabled && fx.stroke) {
      const w = Math.max(1, Math.min(40, fx.stroke.width));
      const tint = getPooledCanvas('fx', layer.canvas.width, layer.canvas.height);
      const tctx = tint.getContext('2d');
      if (tctx) {
        tctx.clearRect(0, 0, tint.width, tint.height);
        tctx.drawImage(layer.canvas, 0, 0);
        tctx.globalCompositeOperation = 'source-in';
        tctx.fillStyle = fx.stroke.color;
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

    if (needsFxBuffer) {
      const ov = getPooledCanvas('fx', layer.canvas.width, layer.canvas.height);
      const octx = ov.getContext('2d');
      if (octx) {
        const w = ov.width;
        const h = ov.height;
        octx.save();
        octx.clearRect(0, 0, w, h);
        // Base fill obeys true Fill Opacity (0% Fill keeps stroke/bevel/glow/overlays visible!)
        octx.globalAlpha = fillAlpha;
        octx.drawImage(layer.canvas, 0, 0);
        octx.globalAlpha = 1;

        if (overlayEnabled && fx.colorOverlay) {
          const clip = getPooledCanvas('fx2', w, h);
          const cctx = clip.getContext('2d');
          if (cctx) {
            cctx.clearRect(0, 0, w, h);
            cctx.drawImage(layer.canvas, 0, 0);
            cctx.globalCompositeOperation = 'source-in';
            cctx.fillStyle = fx.colorOverlay.color;
            cctx.fillRect(0, 0, w, h);
            cctx.globalCompositeOperation = 'source-over';
            octx.globalAlpha = Math.max(0, Math.min(1, fx.colorOverlay.opacity / 100));
            octx.drawImage(clip, 0, 0);
            octx.globalAlpha = 1;
          }
        }

        if (gradOverlayEnabled && fx.gradientOverlay) {
          const g = fx.gradientOverlay;
          const clip = getPooledCanvas('fx2', w, h);
          const cctx = clip.getContext('2d');
          if (cctx) {
            cctx.clearRect(0, 0, w, h);
            cctx.drawImage(layer.canvas, 0, 0);
            cctx.globalCompositeOperation = 'source-in';
            const rad = ((g.angleDeg || 0) * Math.PI) / 180;
            const half = Math.hypot(w, h) * 0.5;
            const gx0 = w / 2 - Math.cos(rad) * half;
            const gy0 = h / 2 - Math.sin(rad) * half;
            const gx1 = w / 2 + Math.cos(rad) * half;
            const gy1 = h / 2 + Math.sin(rad) * half;
            const grad = cctx.createLinearGradient(gx0, gy0, gx1, gy1);
            grad.addColorStop(0, g.colorStart);
            grad.addColorStop(1, g.colorEnd);
            cctx.fillStyle = grad;
            cctx.fillRect(0, 0, w, h);
            cctx.globalCompositeOperation = 'source-over';
            octx.globalAlpha = Math.max(0, Math.min(1, g.opacity / 100));
            octx.drawImage(clip, 0, 0);
            octx.globalAlpha = 1;
          }
        }

        if (bevelEnabled && fx.bevelEmboss) {
          const bv = fx.bevelEmboss;
          const depth = Math.max(1, Math.min(24, bv.depth));
          const rad = ((bv.angleDeg || 135) * Math.PI) / 180;
          const ox = Math.cos(rad) * depth;
          const oy = Math.sin(rad) * depth;
          const clip = getPooledCanvas('fx2', w, h);
          const cctx = clip.getContext('2d');
          if (cctx) {
            // Highlight edge (subtract shifted alpha from original alpha)
            cctx.clearRect(0, 0, w, h);
            cctx.drawImage(layer.canvas, 0, 0);
            cctx.globalCompositeOperation = 'source-in';
            cctx.fillStyle = bv.highlightColor;
            cctx.fillRect(0, 0, w, h);
            cctx.globalCompositeOperation = 'destination-out';
            cctx.drawImage(layer.canvas, ox, oy);
            cctx.globalCompositeOperation = 'source-over';
            octx.globalAlpha = Math.max(0, Math.min(1, bv.opacity / 100));
            octx.drawImage(clip, 0, 0);

            // Shadow edge (opposite offset)
            cctx.clearRect(0, 0, w, h);
            cctx.drawImage(layer.canvas, 0, 0);
            cctx.globalCompositeOperation = 'source-in';
            cctx.fillStyle = bv.shadowColor;
            cctx.fillRect(0, 0, w, h);
            cctx.globalCompositeOperation = 'destination-out';
            cctx.drawImage(layer.canvas, -ox, -oy);
            cctx.globalCompositeOperation = 'source-over';
            octx.drawImage(clip, 0, 0);
            octx.globalAlpha = 1;
          }
        }

        if (innerShadowEnabled && fx.innerShadow) {
          const ins = fx.innerShadow;
          const clip = getPooledCanvas('fx2', w, h);
          const cctx = clip.getContext('2d');
          if (cctx) {
            cctx.clearRect(0, 0, w, h);
            cctx.drawImage(layer.canvas, 0, 0);
            cctx.globalCompositeOperation = 'source-in';
            cctx.fillStyle = ins.color;
            cctx.fillRect(0, 0, w, h);
            cctx.globalCompositeOperation = 'destination-out';
            cctx.filter = ins.blur > 0 ? `blur(${Math.min(24, ins.blur * 0.5)}px)` : 'none';
            cctx.drawImage(layer.canvas, ins.offsetX, ins.offsetY);
            cctx.filter = 'none';
            cctx.globalCompositeOperation = 'source-over';
            octx.globalAlpha = Math.max(0, Math.min(1, ins.opacity / 100));
            octx.drawImage(clip, 0, 0);
            octx.globalAlpha = 1;
          }
        }

        if (innerGlowEnabled && fx.innerGlow) {
          const ig = fx.innerGlow;
          const clip = getPooledCanvas('fx2', w, h);
          const cctx = clip.getContext('2d');
          if (cctx) {
            cctx.clearRect(0, 0, w, h);
            cctx.drawImage(layer.canvas, 0, 0);
            cctx.globalCompositeOperation = 'source-in';
            cctx.fillStyle = ig.color;
            cctx.fillRect(0, 0, w, h);
            cctx.globalCompositeOperation = 'destination-out';
            const r = Math.max(1, Math.min(18, ig.blur * 0.5));
            cctx.filter = `blur(${r}px)`;
            cctx.drawImage(layer.canvas, 0, 0);
            cctx.filter = 'none';
            cctx.globalCompositeOperation = 'source-over';
            octx.globalAlpha = Math.max(0, Math.min(1, ig.opacity / 100));
            octx.drawImage(clip, 0, 0);
            octx.globalAlpha = 1;
          }
        }

        if (satinEnabled && fx.satin) {
          const sat = fx.satin;
          const rad = ((sat.angleDeg || 19) * Math.PI) / 180;
          const ox = Math.cos(rad) * Math.max(1, sat.distance);
          const oy = Math.sin(rad) * Math.max(1, sat.distance);
          const clip = getPooledCanvas('fx2', w, h);
          const cctx = clip.getContext('2d');
          if (cctx) {
            cctx.clearRect(0, 0, w, h);
            cctx.drawImage(layer.canvas, ox, oy);
            cctx.globalCompositeOperation = 'xor';
            cctx.drawImage(layer.canvas, -ox, -oy);
            cctx.globalCompositeOperation = 'source-in';
            cctx.fillStyle = sat.color;
            cctx.fillRect(0, 0, w, h);
            cctx.globalCompositeOperation = 'destination-in';
            cctx.drawImage(layer.canvas, 0, 0);
            cctx.globalCompositeOperation = 'source-over';
            octx.save();
            octx.globalAlpha = Math.max(0, Math.min(1, sat.opacity / 100));
            octx.filter = sat.blur > 0 ? `blur(${Math.min(20, sat.blur * 0.5)}px)` : 'none';
            octx.drawImage(clip, 0, 0);
            octx.restore();
          }
        }

        if (patternEnabled && fx.patternOverlay) {
          const pat = fx.patternOverlay;
          const tile = buildPatternTileCanvas(pat.presetId, pat.scale);
          const clip = getPooledCanvas('fx2', w, h);
          const cctx = clip.getContext('2d');
          if (cctx) {
            const p = cctx.createPattern(tile, 'repeat');
            if (p) {
              cctx.clearRect(0, 0, w, h);
              cctx.drawImage(layer.canvas, 0, 0);
              cctx.globalCompositeOperation = 'source-in';
              cctx.fillStyle = p;
              cctx.fillRect(0, 0, w, h);
              cctx.globalCompositeOperation = 'source-over';
              octx.globalAlpha = Math.max(0, Math.min(1, pat.opacity / 100));
              octx.drawImage(clip, 0, 0);
              octx.globalAlpha = 1;
            }
          }
        }

        octx.restore();
        ctx.drawImage(ov, 0, 0);
      } else {
        ctx.drawImage(layer.canvas, 0, 0);
      }
    } else {
      ctx.drawImage(layer.canvas, 0, 0);
    }
  } else if (layer.type === 'vector' && layer.vectorShapes) {
    if (hasAnyStyle && fillAlpha < 1) {
      ctx.globalAlpha *= fillAlpha;
    }
    for (const shape of layer.vectorShapes) {
      renderVectorShapeToContext(ctx, shape);
    }
  } else if (layer.type === 'text' && layer.textData) {
    const td = layer.textData;
    ctx.font = `${td.fontStyle} ${td.fontWeight} ${td.fontSize}px "${td.fontFamily}", sans-serif`;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${td.letterSpacing || 0}px`;
    }
    const overlayActive = Boolean(fx?.colorOverlay?.enabled && (fx.colorOverlay.opacity ?? 0) > 0);
    const gradActive = Boolean(fx?.gradientOverlay?.enabled && (fx.gradientOverlay.opacity ?? 0) > 0);
    ctx.textAlign = td.align;
    ctx.textBaseline = 'top';
    const lh = td.lineHeight || 1.25;
    const lines = td.content.split('\n');
    const totalH = Math.max(td.fontSize, lines.length * td.fontSize * lh);
    if (gradActive && fx.gradientOverlay) {
      const g = fx.gradientOverlay;
      const rad = ((g.angleDeg || 0) * Math.PI) / 180;
      const span = Math.max(td.fontSize * 3, totalH);
      const grad = ctx.createLinearGradient(
        td.x,
        td.y,
        td.x + Math.cos(rad) * span,
        td.y + Math.sin(rad) * span,
      );
      grad.addColorStop(0, g.colorStart);
      grad.addColorStop(1, g.colorEnd);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = overlayActive && fx.colorOverlay ? fx.colorOverlay.color : td.color;
    }
    const warpStyle = td.warpStyle || 'none';
    const warpBend = td.warpBend ?? 35;
    const pathMode = td.pathMode || 'none';

    if (pathMode !== 'none') {
      const refLayer = td.pathLayerId ? allLayers?.find((l) => l.id === td.pathLayerId) : undefined;
      const refShape = refLayer?.vectorShapes?.[0] ?? null;
      const samples = buildTextPathSamples(td, refShape);
      const flatText = td.content.replace(/\n+/g, ' ');
      const widths = Array.from(flatText).map((ch) => Math.max(4, ctx.measureText(ch).width));
      const glyphs = computeTextOnPathPlacements(flatText, widths, td, samples);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const g of glyphs) {
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.angleRad);
        if (fx?.stroke?.enabled && fx.stroke.width > 0) {
          ctx.strokeStyle = fx.stroke.color;
          ctx.lineWidth = fx.stroke.width * 2;
          ctx.lineJoin = 'round';
          ctx.strokeText(g.char, 0, 0);
        } else if (td.strokeWidth && td.strokeWidth > 0) {
          ctx.strokeStyle = td.strokeColor || '#000000';
          ctx.lineWidth = td.strokeWidth * 2;
          ctx.lineJoin = 'round';
          ctx.strokeText(g.char, 0, 0);
        }
        if (fillAlpha > 0) {
          if (hasAnyStyle && fillAlpha < 1) ctx.globalAlpha *= fillAlpha;
          ctx.fillText(g.char, 0, 0);
        }
        ctx.restore();
      }
    } else {
      lines.forEach((line, idx) => {
        const yPos = td.y + idx * td.fontSize * lh;
        if (fx?.stroke?.enabled && fx.stroke.width > 0) {
          ctx.strokeStyle = fx.stroke.color;
          ctx.lineWidth = fx.stroke.width * 2;
          ctx.lineJoin = 'round';
          if (warpStyle === 'none') {
            ctx.strokeText(line, td.x, yPos);
          }
        } else if (td.strokeWidth && td.strokeWidth > 0 && warpStyle === 'none') {
          ctx.strokeStyle = td.strokeColor || '#000000';
          ctx.lineWidth = td.strokeWidth * 2;
          ctx.lineJoin = 'round';
          ctx.strokeText(line, td.x, yPos);
        }
        if (fx?.bevelEmboss?.enabled) {
          const d = Math.max(1, Math.round(fx.bevelEmboss.depth * 0.4));
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,0)';
          ctx.fillStyle = fx.bevelEmboss.highlightColor;
          drawWarpedTextLine(ctx, line, td.x - d, yPos - d, td.fontSize, td.align, td.letterSpacing || 0, warpStyle, warpBend);
          ctx.fillStyle = fx.bevelEmboss.shadowColor;
          drawWarpedTextLine(ctx, line, td.x + d, yPos + d, td.fontSize, td.align, td.letterSpacing || 0, warpStyle, warpBend);
          ctx.restore();
        }
        if (fillAlpha > 0) {
          ctx.save();
          if (hasAnyStyle && fillAlpha < 1) ctx.globalAlpha *= fillAlpha;
          drawWarpedTextLine(ctx, line, td.x, yPos, td.fontSize, td.align, td.letterSpacing || 0, warpStyle, warpBend);
          ctx.restore();
        }
      });
    }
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
let _pooledFx2Canvas: HTMLCanvasElement | null = null;

function getPooledCanvas(
  slot: 'mask' | 'clip' | 'adj' | 'fx' | 'fx2',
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
          : slot === 'fx2'
            ? _pooledFx2Canvas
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
  else if (slot === 'fx2') _pooledFx2Canvas = created;
  else _pooledAdjCanvas = created;
  return created;
}

/**
 * Releases all pooled compositor scratch canvases back to browser GC / GPU VRAM.
 */
export function purgeCompositorPools(): number {
  let freedBytes = 0;
  for (const c of [_pooledMaskCanvas, _pooledClipCanvas, _pooledAdjCanvas, _pooledFxCanvas, _pooledFx2Canvas]) {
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
  _pooledFx2Canvas = null;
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
  proofMode: ProofMode = 'none',
  paper?: CanvasPaperSettings,
  animation?: AnimationState | null,
  hiddenOwnerIds?: ReadonlySet<string> | null,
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

  const isLayerHiddenByOwner = (layer: Layer): boolean => {
    if (!hiddenOwnerIds || hiddenOwnerIds.size === 0) return false;
    const ownerKey = layer.ownerId || '__shared__';
    if (hiddenOwnerIds.has(ownerKey)) return true;
    let parentId = layer.parentId;
    let guard = 0;
    while (parentId && guard < 12) {
      const grp = byId.get(parentId);
      if (!grp) break;
      if (hiddenOwnerIds.has(grp.ownerId || '__shared__')) return true;
      parentId = grp.parentId;
      guard++;
    }
    return false;
  };

  // Layers array is top-to-bottom (Photoshop UI order), so composite in reverse
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (layer.type === 'group') continue;
    if (hiddenLayerId && layer.id === hiddenLayerId) continue;
    if (isLayerHiddenByOwner(layer)) continue;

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
      if (clipBase && (!resolveEffectiveGroupState(clipBase, byId).visible || isLayerHiddenByOwner(clipBase))) {
        continue;
      }
    }

    const fxAny = hasAnyLayerEffectEnabled(layer.effects);
    // When Layer Styles are active, Fill Opacity scales only the base fill inside drawSingleLayer so FX remain 100%!
    const effectiveAlpha = Math.max(
      0,
      Math.min(1, (layer.opacity / 100) * (fxAny ? 1 : (layer.fillOpacity ?? 100) / 100) * groupState.opacityMult),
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
            drawSingleLayer(bCtx, clipBase, null, layers);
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
        drawSingleLayer(tCtx, layer, freeTransform, layers);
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
            drawSingleLayer(bCtx, clipBase, freeTransform, layers);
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
      drawSingleLayer(ctx, layer, freeTransform, layers);
    }
    ctx.restore();
  }

  // 2D Animation Onion-Skinning ghost frames (Rose previous / Cyan next)
  if (animation?.enabled && animation.onionSkinEnabled && !animation.playing) {
    const frames = getAnimationFrameLayers(layers, animation);
    const ghosts = computeOnionSkinGhosts(frames, animation);
    if (ghosts.length > 0) {
      const ghostScratch = getPooledCanvas('fx', width, height);
      const gCtx = ghostScratch.getContext('2d');
      if (gCtx) {
        for (const ghost of ghosts) {
          const ghostLayer = byId.get(ghost.layerId);
          if (!ghostLayer) continue;
          gCtx.save();
          gCtx.globalCompositeOperation = 'source-over';
          gCtx.clearRect(rx, ry, rw, rh);
          if (ghostLayer.type === 'group') {
            for (let k = layers.length - 1; k >= 0; k--) {
              if (layers[k].parentId === ghostLayer.id) {
                drawSingleLayer(gCtx, layers[k], null, layers);
              }
            }
          } else {
            drawSingleLayer(gCtx, ghostLayer, null, layers);
          }
          // Apply rose / cyan tint strictly over painted alpha
          gCtx.globalCompositeOperation = 'source-atop';
          gCtx.globalAlpha = 0.65;
          gCtx.fillStyle = ghost.tintHex;
          gCtx.fillRect(rx, ry, rw, rh);
          gCtx.restore();

          ctx.save();
          ctx.globalAlpha = ghost.opacity;
          ctx.drawImage(ghostScratch, rx, ry, rw, rh, rx, ry, rw, rh);
          ctx.restore();
        }
      }
    }
  }

  // Live non-destructive physical artist paper tooth & raking light surface texture
  if (paper && paper.presetId !== 'smooth-studio') {
    applyPaperTextureToCanvas(ctx, width, height, paper);
  }

  ctx.restore();

  // Apply channel isolation or Soft Proofing / Color Blindness Simulation
  if (!channels.r || !channels.g || !channels.b || proofMode !== 'none') {
    const img = ctx.getImageData(rx, ry, rw, rh);
    const d = img.data;
    if (!channels.r || !channels.g || !channels.b) {
      for (let i = 0; i < d.length; i += 4) {
        if (!channels.r) d[i] = 0;
        if (!channels.g) d[i + 1] = 0;
        if (!channels.b) d[i + 2] = 0;
      }
    }
    if (proofMode !== 'none') {
      applySoftProofTransform(d, proofMode);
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
    linkedGroupId: l.linkedGroupId,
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
    smartObject: l.smartObject ? JSON.parse(JSON.stringify(l.smartObject)) : undefined,
    effects: JSON.parse(JSON.stringify(l.effects || createDefaultLayerEffects())),
    ownerId: l.ownerId,
    ownerName: l.ownerName,
    ownerColor: l.ownerColor,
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
      linkedGroupId: s.linkedGroupId,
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
      smartObject: s.smartObject ? JSON.parse(JSON.stringify(s.smartObject)) : undefined,
      effects: s.effects ? JSON.parse(JSON.stringify(s.effects)) : createDefaultLayerEffects(),
      ownerId: s.ownerId,
      ownerName: s.ownerName,
      ownerColor: s.ownerColor,
    };
    layer.thumbnail = generateLayerThumbnail(layer, docWidth, docHeight);
    result.push(layer);
  }
  return result;
}

const canvasDataUrlCache = new WeakMap<HTMLCanvasElement, { key: string; dataUrl: string }>();

function canvasToDataUrlAsync(canvas: HTMLCanvasElement, cacheKey?: string): Promise<string> {
  if (cacheKey) {
    const hit = canvasDataUrlCache.get(canvas);
    if (hit && hit.key === cacheKey) return Promise.resolve(hit.dataUrl);
  }
  return new Promise<string>((resolve) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob((blob) => {
        if (!blob) {
          const fallback = canvas.toDataURL('image/png');
          if (cacheKey) canvasDataUrlCache.set(canvas, { key: cacheKey, dataUrl: fallback });
          resolve(fallback);
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          if (cacheKey && result) canvasDataUrlCache.set(canvas, { key: cacheKey, dataUrl: result });
          resolve(result);
        };
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      }, 'image/png');
    } else {
      const url = canvas.toDataURL('image/png');
      if (cacheKey) canvasDataUrlCache.set(canvas, { key: cacheKey, dataUrl: url });
      resolve(url);
    }
  });
}

export async function serializeLayersAsync(layers: Layer[]): Promise<SerializedLayer[]> {
  const out: SerializedLayer[] = [];
  for (const l of layers) {
    const thumbKey = l.thumbnail || `${l.width}x${l.height}`;
    const dataUrl = l.type === 'raster' ? await canvasToDataUrlAsync(l.canvas, thumbKey) : '';
    const maskDataUrl = l.maskCanvas ? await canvasToDataUrlAsync(l.maskCanvas) : undefined;
    out.push({
      id: l.id,
      name: l.name,
      type: l.type,
      visible: l.visible,
      locked: l.locked,
      positionLocked: Boolean(l.positionLocked),
      colorTag: l.colorTag || 'none',
      blendIf: l.blendIf ? { ...l.blendIf } : undefined,
      linkedGroupId: l.linkedGroupId,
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
      dataUrl,
      maskEnabled: l.maskEnabled,
      maskDataUrl,
      vectorShapes: l.vectorShapes ? JSON.parse(JSON.stringify(l.vectorShapes)) : undefined,
      textData: l.textData ? { ...l.textData } : undefined,
      adjustment: l.adjustment ? { ...l.adjustment } : undefined,
      smartObject: l.smartObject ? JSON.parse(JSON.stringify(l.smartObject)) : undefined,
      effects: JSON.parse(JSON.stringify(l.effects || createDefaultLayerEffects())),
      ownerId: l.ownerId,
      ownerName: l.ownerName,
      ownerColor: l.ownerColor,
    });
  }
  return out;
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

export async function buildSerializedProjectAsync(
  id: string,
  name: string,
  width: number,
  height: number,
  dpi: number,
  activeLayerId: string,
  layers: Layer[],
): Promise<SerializedProject> {
  return {
    id,
    name,
    width,
    height,
    dpi,
    colorMode: 'RGB',
    bitDepth: 8,
    activeLayerId,
    layers: await serializeLayersAsync(layers),
    updatedAt: new Date().toISOString(),
  };
}
