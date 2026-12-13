import type { BrushSettings } from '../types/editor';
import { hexToRgb } from './color';

export interface BrushPreset {
  id: string;
  name: string;
  settings: Partial<BrushSettings>;
}

export const BRUSH_PRESETS: BrushPreset[] = [
  { id: 'soft-round', name: 'Soft Round', settings: { size: 36, hardness: 15, opacity: 100, flow: 75, spacing: 18, tipShape: 'soft', roundness: 100, angle: 0, scatter: 0 } },
  { id: 'hard-round', name: 'Hard Round', settings: { size: 20, hardness: 95, opacity: 100, flow: 100, spacing: 12, tipShape: 'round', roundness: 100, angle: 0, scatter: 0 } },
  { id: 'airbrush', name: 'Soft Airbrush', settings: { size: 70, hardness: 0, opacity: 45, flow: 25, spacing: 15, tipShape: 'airbrush', roundness: 100, angle: 0, scatter: 0 } },
  { id: 'calligraphy', name: 'Flat Calligraphy', settings: { size: 28, hardness: 100, opacity: 100, flow: 100, spacing: 8, tipShape: 'calligraphy', roundness: 25, angle: 35, scatter: 0 } },
  { id: 'chalk', name: 'Dry Media Chalk', settings: { size: 32, hardness: 65, opacity: 85, flow: 70, spacing: 20, tipShape: 'chalk', roundness: 75, angle: 15, scatter: 25, sizeJitter: 18 } },
  { id: 'splatter', name: 'Ink Splatter', settings: { size: 42, hardness: 80, opacity: 90, flow: 80, spacing: 45, tipShape: 'splatter', roundness: 100, angle: 0, scatter: 65, sizeJitter: 45, opacityJitter: 35 } },
];

export type BrushMode = 'brush' | 'pencil' | 'eraser' | 'dodge' | 'burn' | 'blur' | 'smudge' | 'healing';

export interface StampOptions {
  x: number;
  y: number;
  color: string;
  brush: BrushSettings;
  mode: BrushMode;
  pressure?: number;
  fromX?: number;
  fromY?: number;
  sampleCanvas?: HTMLCanvasElement | null;
}

/**
 * Applies a localized circular box-blur dab directly onto the target raster canvas.
 */
function applyLocalBlurDab(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strength: number,
): void {
  const r = Math.max(3, Math.round(radius));
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(ctx.canvas.width, Math.ceil(cx + r));
  const y1 = Math.min(ctx.canvas.height, Math.ceil(cy + r));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 3 || h < 3) return;

  const img = ctx.getImageData(x0, y0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const dst = img.data;
  const k = Math.max(1, Math.min(3, Math.round(strength * 2.5)));

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const dist = Math.hypot(x0 + px - cx, y0 + py - cy);
      if (dist > r) continue;
      const falloff = (1 - dist / r) * Math.min(1, strength);
      let sr = 0, sg = 0, sb = 0, sa = 0, cnt = 0;
      for (let ky = -k; ky <= k; ky++) {
        const ny = Math.max(0, Math.min(h - 1, py + ky));
        for (let kx = -k; kx <= k; kx++) {
          const nx = Math.max(0, Math.min(w - 1, px + kx));
          const ni = (ny * w + nx) * 4;
          sr += src[ni];
          sg += src[ni + 1];
          sb += src[ni + 2];
          sa += src[ni + 3];
          cnt++;
        }
      }
      const i = (py * w + px) * 4;
      dst[i] = Math.round(src[i] + (sr / cnt - src[i]) * falloff);
      dst[i + 1] = Math.round(src[i + 1] + (sg / cnt - src[i + 1]) * falloff);
      dst[i + 2] = Math.round(src[i + 2] + (sb / cnt - src[i + 2]) * falloff);
      dst[i + 3] = Math.round(src[i + 3] + (sa / cnt - src[i + 3]) * falloff);
    }
  }
  ctx.putImageData(img, x0, y0);
}

/**
 * Applies a realistic Spot Healing dab by sampling an annular ring around the brush
 * and seamlessly feather-blending that texture over the center blemish.
 */
function applySpotHealDab(
  ctx: CanvasRenderingContext2D,
  sampleCanvas: HTMLCanvasElement | null | undefined,
  cx: number,
  cy: number,
  radius: number,
  alpha: number,
): void {
  const source = sampleCanvas || ctx.canvas;
  const r = Math.max(4, Math.round(radius));
  const srcOffset = Math.max(r * 1.15, 8);
  const srcX = cx + srcOffset < source.width - r ? cx + srcOffset : Math.max(r, cx - srcOffset);
  const srcY = cy - srcOffset * 0.45 > r ? cy - srcOffset * 0.45 : Math.min(source.height - r, cy + srcOffset * 0.45);

  const patch = document.createElement('canvas');
  patch.width = r * 2;
  patch.height = r * 2;
  const pCtx = patch.getContext('2d');
  if (!pCtx) return;

  pCtx.drawImage(source, srcX - r, srcY - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
  // Radial alpha feather mask so healed patch blends naturally
  pCtx.globalCompositeOperation = 'destination-in';
  const grad = pCtx.createRadialGradient(r, r, r * 0.25, r, r, r);
  grad.addColorStop(0, `rgba(0,0,0,${Math.min(1, alpha)})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, r * 2, r * 2);

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(patch, cx - r, cy - r);
  ctx.restore();
}

/**
 * Applies a real Smudge dab by dragging a soft feathered copy of pixels from (fromX, fromY) to (cx, cy).
 */
function applySmudgeDab(
  ctx: CanvasRenderingContext2D,
  sampleCanvas: HTMLCanvasElement | null | undefined,
  fromX: number,
  fromY: number,
  cx: number,
  cy: number,
  radius: number,
  strength: number,
): void {
  const source = sampleCanvas || ctx.canvas;
  const r = Math.max(3, Math.round(radius));
  const patch = document.createElement('canvas');
  patch.width = r * 2;
  patch.height = r * 2;
  const pCtx = patch.getContext('2d');
  if (!pCtx) return;

  pCtx.drawImage(source, fromX - r, fromY - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
  pCtx.globalCompositeOperation = 'destination-in';
  const grad = pCtx.createRadialGradient(r, r, r * 0.1, r, r, r);
  grad.addColorStop(0, `rgba(0,0,0,${Math.max(0.12, Math.min(0.85, strength))})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, r * 2, r * 2);

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(patch, cx - r, cy - r);
  ctx.restore();
}

/**
 * Draws a single high-performance brush dab onto a target 2D canvas context.
 */
export function drawBrushDab(ctx: CanvasRenderingContext2D, opts: StampOptions): void {
  const { brush, color, mode, pressure = 1 } = opts;
  const sizeJitterMult = brush.sizeJitter > 0 ? 1 - (Math.random() * brush.sizeJitter) / 100 : 1;
  const opacityJitterMult = brush.opacityJitter > 0 ? 1 - (Math.random() * brush.opacityJitter) / 100 : 1;

  const radius = Math.max(0.5, (brush.size * pressure * sizeJitterMult) / 2);
  const scatterOffset = brush.scatter > 0 ? (brush.scatter / 100) * brush.size : 0;
  const dx = scatterOffset > 0 ? (Math.random() - 0.5) * 2 * scatterOffset : 0;
  const dy = scatterOffset > 0 ? (Math.random() - 0.5) * 2 * scatterOffset : 0;
  const cx = opts.x + dx;
  const cy = opts.y + dy;

  const alpha = Math.max(0.01, (brush.opacity / 100) * (brush.flow / 100) * opacityJitterMult);

  if (mode === 'blur') {
    applyLocalBlurDab(ctx, cx, cy, radius, Math.max(0.25, alpha));
    return;
  }

  if (mode === 'healing') {
    applySpotHealDab(ctx, opts.sampleCanvas, cx, cy, radius, Math.max(0.4, alpha));
    return;
  }

  if (mode === 'smudge') {
    const fx = opts.fromX ?? cx;
    const fy = opts.fromY ?? cy;
    applySmudgeDab(ctx, opts.sampleCanvas, fx, fy, cx, cy, radius, Math.max(0.25, alpha * 0.75));
    return;
  }

  const { r, g, b } = hexToRgb(color);

  ctx.save();
  if (mode === 'eraser') {
    ctx.globalCompositeOperation = 'destination-out';
  } else if (mode === 'dodge') {
    ctx.globalCompositeOperation = 'lighter';
  } else if (mode === 'burn') {
    ctx.globalCompositeOperation = 'multiply';
  } else {
    ctx.globalCompositeOperation = 'source-over';
  }

  ctx.translate(cx, cy);
  if (brush.angle !== 0) {
    ctx.rotate((brush.angle * Math.PI) / 180);
  }
  const scaleY = Math.max(0.1, brush.roundness / 100);
  if (scaleY !== 1) {
    ctx.scale(1, scaleY);
  }

  if (mode === 'pencil') {
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.restore();
    return;
  }

  if (brush.tipShape === 'chalk' || brush.tipShape === 'splatter') {
    const dots = brush.tipShape === 'splatter' ? 9 : 14;
    ctx.fillStyle = mode === 'eraser' ? `rgba(0,0,0,${alpha})` : `rgba(${r},${g},${b},${alpha * 0.7})`;
    for (let i = 0; i < dots; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = Math.random() * radius;
      const dotR = Math.max(0.8, radius * (brush.tipShape === 'splatter' ? 0.14 + Math.random() * 0.25 : 0.18));
      ctx.beginPath();
      ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  const hardnessRatio = Math.max(0, Math.min(0.99, brush.hardness / 100));
  if (hardnessRatio >= 0.95 || radius < 1.5) {
    ctx.fillStyle =
      mode === 'eraser'
        ? `rgba(0,0,0,${alpha})`
        : mode === 'dodge'
          ? `rgba(255,255,255,${alpha * 0.2})`
          : mode === 'burn'
            ? `rgba(120,100,90,${alpha * 0.35})`
            : `rgba(${r},${g},${b},${alpha})`;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const grad = ctx.createRadialGradient(0, 0, radius * hardnessRatio, 0, 0, radius);
    const baseRgb =
      mode === 'eraser'
        ? '0,0,0'
        : mode === 'dodge'
          ? '255,255,255'
          : mode === 'burn'
            ? '90,80,75'
            : `${r},${g},${b}`;
    const peakAlpha = mode === 'dodge' ? alpha * 0.18 : mode === 'burn' ? alpha * 0.32 : alpha;
    grad.addColorStop(0, `rgba(${baseRgb},${peakAlpha})`);
    grad.addColorStop(1, `rgba(${baseRgb},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Interpolates dabs along a stroke segment with configurable spacing, smoothing, and optional per-end pressure.
 */
export function drawBrushSegment(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  color: string,
  brush: BrushSettings,
  mode: BrushMode,
  pressure = 1,
  fromPressure = pressure,
  sampleCanvas?: HTMLCanvasElement | null,
): void {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const stepPx = Math.max(1, (brush.size * brush.spacing) / 100);
  const steps = Math.max(1, Math.ceil(dist / stepPx));

  let prevX = from.x;
  let prevY = from.y;
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 1 : i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const interpP = fromPressure + (pressure - fromPressure) * t;
    drawBrushDab(ctx, {
      x,
      y,
      fromX: prevX,
      fromY: prevY,
      color,
      brush,
      mode,
      pressure: interpP,
      sampleCanvas,
    });
    prevX = x;
    prevY = y;
  }
}
