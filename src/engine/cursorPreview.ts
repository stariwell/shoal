import type { BrushSettings, BrushTipShape, CursorStyle, ToolId } from '../types/editor';
import type { TabletSettings } from './tablet';

export interface CursorStyleMeta {
  id: CursorStyle;
  label: string;
  shortLabel: string;
  description: string;
}

export const CURSOR_STYLE_OPTIONS: CursorStyleMeta[] = [
  {
    id: 'brush-outline',
    label: 'Exact Brush Tip Shape',
    shortLabel: 'Brush Shape',
    description: 'Live brush silhouette that rotates & tilts with your drawing tablet stylus',
  },
  {
    id: 'brush-outline-dot',
    label: 'Brush Shape + Center Dot',
    shortLabel: 'Shape + Dot',
    description: 'Exact rotated brush silhouette with a single pinpoint center dot',
  },
  {
    id: 'brush-outline-cross',
    label: 'Brush Shape + Fine Cross',
    shortLabel: 'Shape + Cross',
    description: 'Exact rotated brush silhouette with a fine hairline center cross',
  },
  {
    id: 'precise-crosshair',
    label: 'Precise Crosshair',
    shortLabel: 'Crosshair',
    description: 'Clean architectural 1px precision crosshair with no outer brush ring',
  },
  {
    id: 'minimal-dot',
    label: 'Minimal Pinpoint Dot',
    shortLabel: 'Minimal Dot',
    description: 'Unobtrusive center dot for fast sketching and distraction-free inking',
  },
];

export interface HoverStylusState {
  pointerType: string;
  pressure: number;
  tiltX: number;
  tiltY: number;
  twist: number;
  isPressed: boolean;
}

export interface LiveBrushCursorGeometry {
  radiusX: number;
  radiusY: number;
  angleDeg: number;
  roundness: number;
  hardness: number;
  tipShape: BrushTipShape;
  bristleCount: number;
  tiltMagnitudeDeg: number;
  tiltAzimuthDeg: number;
  isStylusPen: boolean;
  isEraser: boolean;
}

export const BRUSH_CURSOR_TOOLS: ReadonlySet<ToolId> = new Set<ToolId>([
  'brush',
  'pencil',
  'eraser',
  'clone',
  'healing',
  'blur-tool',
  'sharpen-tool',
  'smudge',
  'dodge',
  'burn',
  'sponge',
  'quick-select',
]);

export function isBrushCursorTool(tool: ToolId): boolean {
  return BRUSH_CURSOR_TOOLS.has(tool);
}

/**
 * Pure math solver that computes exact live cursor geometry from active brush settings,
 * real-time drawing tablet stylus hover/contact tilt & twist, and optional stroke heading.
 */
export function computeLiveBrushCursorGeometry(
  brush: BrushSettings,
  stylus: HoverStylusState,
  tabletSettings: TabletSettings,
  strokeHeadingDeg = 0,
  toolId: ToolId = 'brush',
): LiveBrushCursorGeometry {
  const isPen = stylus.pointerType === 'pen';
  const tiltX = Number.isFinite(stylus.tiltX) ? stylus.tiltX : 0;
  const tiltY = Number.isFinite(stylus.tiltY) ? stylus.tiltY : 0;
  const twist = Number.isFinite(stylus.twist) ? stylus.twist : 0;
  const tiltMag = Math.min(90, Math.hypot(tiltX, tiltY));
  const tiltAzimuthDeg = tiltMag > 1.5 ? (Math.atan2(tiltY, tiltX) * 180) / Math.PI : 0;

  // Live size scales gently with stylus pressure while nib is touching the screen;
  // during hover (isPressed=false) shows full nominal brush size so the artist sees max diameter.
  let effectiveDiameter = Math.max(2, brush.size);
  if (isPen && stylus.isPressed && tabletSettings.pressureSize && stylus.pressure > 0.01) {
    const minRatio = Math.max(0.05, Math.min(1, tabletSettings.minSizePercent / 100));
    const p = Math.max(0, Math.min(1, stylus.pressure));
    effectiveDiameter = Math.max(2, brush.size * (minRatio + (1 - minRatio) * p));
  }

  let angleDeg = brush.angle || 0;
  if (brush.angleFollowsStroke && !isPen) {
    angleDeg += strokeHeadingDeg;
  } else if (brush.angleFollowsStroke && isPen && tiltMag <= 3 && Math.abs(twist) < 1) {
    angleDeg += strokeHeadingDeg;
  }

  let roundness = Math.max(10, Math.min(100, brush.roundness || 100));

  // Real-time stylus barrel twist & tilt orientation (works on hover AND while painting!)
  if (isPen && tabletSettings.tiltAngle) {
    if (Math.abs(twist) > 0.5) {
      angleDeg = (brush.angle + twist) % 360;
    } else if (tiltMag > 3) {
      angleDeg = (brush.angle + tiltAzimuthDeg) % 360;
    }
  }

  if (isPen && tabletSettings.tiltRoundness && tiltMag > 4) {
    // Tilting stylus flattens the nib ellipse naturally (like a physical chisel or charcoal stick)
    const tiltFactor = Math.min(1, tiltMag / 68);
    roundness = Math.max(14, Math.round(roundness * (1 - tiltFactor * 0.65)));
  }

  // Normalize angle to [-180, 180]
  const normalizedAngle = ((((angleDeg + 180) % 360) + 360) % 360) - 180;

  const radiusX = Math.max(1.5, effectiveDiameter / 2);
  const radiusY = Math.max(1.2, radiusX * (roundness / 100));

  const effectiveTip: BrushTipShape =
    toolId === 'pencil'
      ? 'round'
      : toolId === 'blur-tool' || toolId === 'sharpen-tool' || toolId === 'smudge' || toolId === 'dodge' || toolId === 'burn' || toolId === 'sponge'
        ? 'soft'
        : brush.tipShape;

  return {
    radiusX,
    radiusY,
    angleDeg: normalizedAngle,
    roundness,
    hardness: brush.hardness,
    tipShape: effectiveTip,
    bristleCount: Math.max(4, Math.min(32, Math.round(brush.bristleCount ?? 12))),
    tiltMagnitudeDeg: Math.round(tiltMag),
    tiltAzimuthDeg: Math.round(tiltAzimuthDeg),
    isStylusPen: isPen,
    isEraser: toolId === 'eraser' || (toolId === 'brush' && Boolean(brush.eraserMode)),
  };
}

function deterministicUnit(i: number, seed: number): number {
  const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Draws the exact brush-tip silhouette path centered at (0, 0) in already-rotated local coordinates.
 */
function traceExactTipSilhouette(
  ctx: CanvasRenderingContext2D,
  geom: LiveBrushCursorGeometry,
  zoom: number,
  toolId: ToolId,
): void {
  const { radiusX, radiusY, tipShape, bristleCount, hardness } = geom;
  const invZ = 1 / Math.max(0.1, zoom);
  const screenRx = radiusX * zoom;

  if (toolId === 'pencil') {
    // Crisp square nib outline for pixel/block pencil
    ctx.beginPath();
    ctx.rect(-radiusX, -radiusY, radiusX * 2, radiusY * 2);
    ctx.stroke();
    return;
  }

  if (tipShape === 'calligraphy') {
    // Chisel nib outline + subtle nib-axis orientation ticks
    ctx.beginPath();
    ctx.ellipse(0, 0, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (screenRx >= 8) {
      const tick = Math.min(radiusX * 0.28, 4 * invZ);
      ctx.beginPath();
      ctx.moveTo(-radiusX - tick * 0.4, 0);
      ctx.lineTo(-radiusX + tick, 0);
      ctx.moveTo(radiusX - tick, 0);
      ctx.lineTo(radiusX + tick * 0.4, 0);
      ctx.stroke();
    }
    return;
  }

  if (tipShape === 'rake') {
    // Parallel hair/fur rake tines perpendicular to stroke travel
    const teeth = Math.max(4, Math.min(14, Math.round(bristleCount * 0.7)));
    const toothR = Math.max(1.2 * invZ, (radiusY * 1.15) / (teeth * 1.9));
    // Outer spine bracket
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(toothR * 1.6, radiusX * 0.32), radiusY, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (screenRx >= 7) {
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const u = teeth === 1 ? 0 : (i / (teeth - 1)) * 2 - 1;
        const ty = u * Math.max(0, radiusY - toothR);
        ctx.moveTo(toothR * 1.2, ty);
        ctx.arc(0, ty, toothR * 0.65, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
    return;
  }

  if (tipShape === 'bristle' || tipShape === 'oil') {
    // Authentic painterly bristle silhouette: outer tip envelope + crisp filament tips inside
    ctx.beginPath();
    ctx.ellipse(0, 0, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (screenRx >= 10) {
      const filaments = Math.min(10, Math.max(5, Math.round(bristleCount * 0.55)));
      const dotR = Math.max(0.9 * invZ, Math.min(2.2 * invZ, radiusX * 0.08));
      ctx.beginPath();
      for (let i = 0; i < filaments; i++) {
        const a = deterministicUnit(i, 11) * Math.PI * 2;
        const d = Math.sqrt(deterministicUnit(i, 29)) * 0.72;
        const bx = Math.cos(a) * radiusX * d;
        const by = Math.sin(a) * radiusY * d;
        ctx.moveTo(bx + dotR, by);
        ctx.arc(bx, by, dotR, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
    return;
  }

  if (tipShape === 'charcoal' || tipShape === 'chalk') {
    // Organic jagged tooth perimeter matching dry media charcoal/chalk silhouette
    const segs = 28;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const idx = i % segs;
      const a = (idx / segs) * Math.PI * 2;
      const jag = 0.88 + deterministicUnit(idx, tipShape === 'charcoal' ? 43 : 71) * 0.2;
      const px = Math.cos(a) * radiusX * jag;
      const py = Math.sin(a) * radiusY * jag;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    return;
  }

  if (tipShape === 'watercolor') {
    // Soft organic capillary bloom contour
    const segs = 32;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 5) * 0.06 + Math.cos(a * 3) * 0.045;
      const px = Math.cos(a) * radiusX * wobble;
      const py = Math.sin(a) * radiusY * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    return;
  }

  if (tipShape === 'splatter') {
    // Organic splatter droplet cluster outline
    const drops = 8;
    ctx.beginPath();
    for (let i = 0; i < drops; i++) {
      const a = (i / drops) * Math.PI * 2 + deterministicUnit(i, 91) * 0.5;
      const dist = (0.28 + deterministicUnit(i, 53) * 0.65);
      const dr = Math.max(1.4 * invZ, radiusX * (0.12 + deterministicUnit(i, 19) * 0.16));
      const dx = Math.cos(a) * radiusX * dist;
      const dy = Math.sin(a) * radiusY * dist;
      ctx.moveTo(dx + dr, dy);
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    }
    ctx.stroke();
    return;
  }

  if (tipShape === 'custom') {
    // Rotated custom stamp reticle with corner brackets
    ctx.beginPath();
    ctx.ellipse(0, 0, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (screenRx >= 9) {
      const c = Math.max(3 * invZ, radiusX * 0.25);
      ctx.beginPath();
      ctx.moveTo(-radiusX, -radiusY + c);
      ctx.lineTo(-radiusX, -radiusY);
      ctx.lineTo(-radiusX + c, -radiusY);
      ctx.moveTo(radiusX - c, -radiusY);
      ctx.lineTo(radiusX, -radiusY);
      ctx.lineTo(radiusX, -radiusY + c);
      ctx.moveTo(-radiusX, radiusY - c);
      ctx.lineTo(-radiusX, radiusY);
      ctx.lineTo(-radiusX + c, radiusY);
      ctx.moveTo(radiusX - c, radiusY);
      ctx.lineTo(radiusX, radiusY);
      ctx.lineTo(radiusX, radiusY - c);
      ctx.stroke();
    }
    return;
  }

  // Default: round / soft / airbrush
  ctx.beginPath();
  ctx.ellipse(0, 0, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.stroke();

  // For feathered soft / airbrush tips, show subtle dashed inner core hardness ring (not a double ring!)
  if ((tipShape === 'soft' || tipShape === 'airbrush') && hardness < 80 && screenRx >= 14) {
    const coreRatio = Math.max(0.18, hardness / 100);
    ctx.save();
    ctx.setLineDash([2.5 * invZ, 3.5 * invZ]);
    ctx.globalAlpha = 0.48;
    ctx.beginPath();
    ctx.ellipse(0, 0, radiusX * coreRatio, radiusY * coreRatio, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Renders the unified, single-layer contrast-safe cursor directly on the viewport overlay canvas.
 * Eliminates dual OS/canvas crosshairs completely by pairing with CSS `cursor: none`.
 */
export function drawBrushCursorOverlay(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  zoom: number,
  geom: LiveBrushCursorGeometry,
  style: CursorStyle,
  toolId: ToolId,
): void {
  const invZ = 1 / Math.max(0.1, zoom);

  ctx.save();
  ctx.translate(x, y);

  // Single razor-sharp line with tight dark halo shadow — crystal clear on pure white, mid-gray, and pure black,
  // with ZERO ugly dual concentric rings!
  ctx.strokeStyle = geom.isEraser ? '#f8fafc' : '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 1.2 * invZ;
  ctx.shadowColor = 'rgba(15, 23, 42, 0.92)';
  ctx.shadowBlur = 1.8;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  if (style === 'precise-crosshair') {
    const arm = 9 * invZ;
    const gap = 2.5 * invZ;
    ctx.beginPath();
    ctx.moveTo(-arm, 0);
    ctx.lineTo(-gap, 0);
    ctx.moveTo(gap, 0);
    ctx.lineTo(arm, 0);
    ctx.moveTo(0, -arm);
    ctx.lineTo(0, -gap);
    ctx.moveTo(0, gap);
    ctx.lineTo(0, arm);
    ctx.stroke();
    // 1px center pinpoint
    ctx.beginPath();
    ctx.arc(0, 0, 0.9 * invZ, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (style === 'minimal-dot') {
    ctx.beginPath();
    ctx.arc(0, 0, 2.2 * invZ, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Exact Brush Tip Silhouette (rotated live by brush angle, stroke heading, or tablet stylus tilt/twist!)
  ctx.save();
  if (geom.angleDeg !== 0) {
    ctx.rotate((geom.angleDeg * Math.PI) / 180);
  }
  traceExactTipSilhouette(ctx, geom, zoom, toolId);

  // If drawing tablet stylus is tilted (> 6°), draw a delicate directional tilt indicator notch on the rim
  if (geom.isStylusPen && geom.tiltMagnitudeDeg > 6 && geom.radiusX * zoom >= 6) {
    const notchLen = Math.min(7 * invZ, Math.max(3 * invZ, (geom.tiltMagnitudeDeg / 60) * 6 * invZ));
    ctx.beginPath();
    ctx.moveTo(geom.radiusX, 0);
    ctx.lineTo(geom.radiusX + notchLen, 0);
    ctx.stroke();
  }
  ctx.restore();

  // Optional crisp center indicator
  if (style === 'brush-outline-dot') {
    ctx.beginPath();
    ctx.arc(0, 0, 1.5 * invZ, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'brush-outline-cross') {
    const arm = 4.5 * invZ;
    ctx.beginPath();
    ctx.moveTo(-arm, 0);
    ctx.lineTo(arm, 0);
    ctx.moveTo(0, -arm);
    ctx.lineTo(0, arm);
    ctx.stroke();
  }

  ctx.restore();
}
