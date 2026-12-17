import type { BrushSettings, BrushTipShape, CursorOptions, CursorStyle, ToolId } from '../types/editor';
import type { TabletSettings } from './tablet';

export interface CursorStyleMeta {
  id: CursorStyle;
  label: string;
  shortLabel: string;
  description: string;
}

export const CURSOR_STYLE_OPTIONS: CursorStyleMeta[] = [
  {
    id: 'brush-tip-preview',
    label: 'Exact Brush Imprint (WYSIWYG)',
    shortLabel: 'Live Tip',
    description: 'Shows the exact brush dab shape, bristles, texture & custom stamp before you click',
  },
  {
    id: 'brush-outline',
    label: 'Exact Brush Tip Outline',
    shortLabel: 'Tip Outline',
    description: 'Live rotated brush silhouette outline without color fill',
  },
  {
    id: 'brush-outline-dot',
    label: 'Tip Outline + Center Dot',
    shortLabel: 'Tip + Dot',
    description: 'Exact rotated brush silhouette with a pinpoint center dot',
  },
  {
    id: 'brush-outline-cross',
    label: 'Tip Outline + Fine Cross',
    shortLabel: 'Tip + Cross',
    description: 'Exact rotated brush silhouette with a crisp hairline center cross',
  },
  {
    id: 'brush-full-crosshair',
    label: 'Tip Outline + Full-Canvas Guides',
    shortLabel: 'Full Guides',
    description: 'Exact tip silhouette plus edge-to-edge architectural alignment lines',
  },
  {
    id: 'triangle-nib',
    label: 'Stylus Nib Arrow + Tip Ring',
    shortLabel: 'Nib Arrow',
    description: 'Procreate/Wacom precision nib pointer paired with exact tip footprint',
  },
  {
    id: 'diamond-reticle',
    label: 'Diamond Precision Reticle',
    shortLabel: 'Diamond',
    description: 'Rotated 45° diamond aiming reticle for sharp inking & corner placement',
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

export const CURSOR_ACCENT_PRESETS: Array<{ label: string; hex: string }> = [
  { label: 'Sky Cyan', hex: '#0ea5e9' },
  { label: 'Pure White', hex: '#ffffff' },
  { label: 'Coral Rose', hex: '#f43f5e' },
  { label: 'Emerald', hex: '#22c55e' },
  { label: 'Studio Amber', hex: '#f59e0b' },
  { label: 'Electric Violet', hex: '#a855f7' },
];

export const DEFAULT_CURSOR_OPTIONS: CursorOptions = {
  showImprint: true,
  imprintOpacity: 38,
  showCompassTicks: false,
  showCenterDot: true,
  accentColor: '#0ea5e9',
  showLiveMetrics: false,
};

export function sanitizeCursorOptions(raw: Partial<CursorOptions> | null | undefined): CursorOptions {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CURSOR_OPTIONS };
  const op = Number(raw.imprintOpacity);
  return {
    showImprint: typeof raw.showImprint === 'boolean' ? raw.showImprint : DEFAULT_CURSOR_OPTIONS.showImprint,
    imprintOpacity: Number.isFinite(op) ? Math.max(0, Math.min(75, Math.round(op))) : DEFAULT_CURSOR_OPTIONS.imprintOpacity,
    showCompassTicks:
      typeof raw.showCompassTicks === 'boolean' ? raw.showCompassTicks : DEFAULT_CURSOR_OPTIONS.showCompassTicks,
    showCenterDot: typeof raw.showCenterDot === 'boolean' ? raw.showCenterDot : DEFAULT_CURSOR_OPTIONS.showCenterDot,
    accentColor:
      typeof raw.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.accentColor)
        ? raw.accentColor
        : DEFAULT_CURSOR_OPTIONS.accentColor,
    showLiveMetrics:
      typeof raw.showLiveMetrics === 'boolean' ? raw.showLiveMetrics : DEFAULT_CURSOR_OPTIONS.showLiveMetrics,
  };
}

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
  'bg-eraser',
  'color-replace',
  'history-brush',
  'red-eye',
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
 * Renders the unified, high-contrast dual-stroke cursor directly on a 2D canvas overlay.
 * Always readable on pure white paper, mid-gray, and pure black backgrounds.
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

  const drawDualStroke = (drawFn: () => void) => {
    ctx.strokeStyle = 'rgba(10, 15, 28, 0.92)';
    ctx.lineWidth = 3.0 * invZ;
    drawFn();
    ctx.strokeStyle = geom.isEraser ? '#bae6fd' : '#ffffff';
    ctx.lineWidth = 1.4 * invZ;
    drawFn();
  };

  const drawDualDot = (rPx: number) => {
    ctx.fillStyle = 'rgba(10, 15, 28, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, (rPx + 1.2) * invZ, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = geom.isEraser ? '#38bdf8' : '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, rPx * invZ, 0, Math.PI * 2);
    ctx.fill();
  };

  if (style === 'precise-crosshair') {
    const arm = 10 * invZ;
    const gap = 3 * invZ;
    drawDualStroke(() => {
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
    });
    drawDualDot(1.4);
    ctx.restore();
    return;
  }

  if (style === 'minimal-dot') {
    drawDualDot(2.6);
    ctx.restore();
    return;
  }

  // Exact Brush Tip Silhouette (rotated live by brush angle, stroke heading, or tablet stylus tilt/twist!)
  ctx.save();
  if (geom.angleDeg !== 0) {
    ctx.rotate((geom.angleDeg * Math.PI) / 180);
  }
  drawDualStroke(() => {
    traceExactTipSilhouette(ctx, geom, zoom, toolId);
    if (geom.isStylusPen && geom.tiltMagnitudeDeg > 6 && geom.radiusX * zoom >= 6) {
      const notchLen = Math.min(7 * invZ, Math.max(3 * invZ, (geom.tiltMagnitudeDeg / 60) * 6 * invZ));
      ctx.beginPath();
      ctx.moveTo(geom.radiusX, 0);
      ctx.lineTo(geom.radiusX + notchLen, 0);
      ctx.stroke();
    }
  });
  ctx.restore();

  // Always show crisp unmistakable center indicator so cursor never gets lost on large brushes or pure white paper
  if (style === 'brush-outline-cross') {
    const arm = 5.5 * invZ;
    drawDualStroke(() => {
      ctx.beginPath();
      ctx.moveTo(-arm, 0);
      ctx.lineTo(arm, 0);
      ctx.moveTo(0, -arm);
      ctx.lineTo(0, arm);
      ctx.stroke();
    });
  } else {
    drawDualDot(style === 'brush-outline-dot' ? 2.1 : 1.7);
  }

  ctx.restore();
}

export interface ScreenCursorHudState {
  active: boolean;
  sizePx: number;
  hardnessPct: number;
}

/**
 * Renders the unmistakable, zero-lag HiDPI screen-space brush cursor directly onto a dedicated
 * viewport canvas (never clipped by 1x1 willChange GPU layers!). Features:
 *  - True WYSIWYG exact brush dab imprint (showing the exact mark, bristles, watercolor bleed,
 *    charcoal grain, splatter droplets, or custom stamp that clicking will paint!)
 *  - 9 customizable cursor shapes (Live Tip Imprint, Tip Outline, Tip+Dot, Tip+Cross, Full-Canvas Guides,
 *    Stylus Nib Arrow, Diamond Reticle, Architectural Crosshair, Minimal Dot)
 *  - Customizable accent ring color, imprint opacity, compass ticks, center reticle & live metrics badge
 *  - Live Ctrl+Move translucent brush preview fill, dashed hardness ring, and Size / Hardness readout pill
 */
export function drawScreenSpaceBrushCursor(
  ctx: CanvasRenderingContext2D,
  screenX: number,
  screenY: number,
  zoom: number,
  viewRotationDeg: number,
  geom: LiveBrushCursorGeometry,
  style: CursorStyle,
  toolId: ToolId,
  ctrlHud?: ScreenCursorHudState | null,
  brushStamp?: HTMLCanvasElement | null,
  cursorOptions?: CursorOptions,
  viewportSize?: { width: number; height: number },
): void {
  const opts = cursorOptions || DEFAULT_CURSOR_OPTIONS;
  const rawScreenRx = Math.max(1.5, geom.radiusX * zoom);
  const rawScreenRy = Math.max(1.5, geom.radiusY * zoom);
  const screenRx = Math.max(5.5, rawScreenRx);
  const screenRy = Math.max(5.5, rawScreenRy);
  const screenGeom: LiveBrushCursorGeometry = {
    ...geom,
    radiusX: screenRx,
    radiusY: screenRy,
  };
  const totalAngleRad = ((geom.angleDeg + viewRotationDeg) * Math.PI) / 180;
  const accentColor = geom.isEraser ? '#38bdf8' : opts.accentColor || '#0ea5e9';

  // Full-canvas edge-to-edge architectural alignment hairlines for 'brush-full-crosshair'
  if (style === 'brush-full-crosshair' && viewportSize) {
    ctx.save();
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, screenY);
    ctx.lineTo(viewportSize.width, screenY);
    ctx.moveTo(screenX, 0);
    ctx.lineTo(screenX, viewportSize.height);
    ctx.stroke();
    ctx.strokeStyle = accentColor;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(screenX, screenY);

  const drawDualStroke = (drawFn: () => void, outerW = 3.2, innerW = 1.45) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
    ctx.lineWidth = outerW;
    drawFn();
    ctx.strokeStyle = geom.isEraser ? '#bae6fd' : '#ffffff';
    ctx.lineWidth = innerW;
    drawFn();
  };

  // True WYSIWYG Live Brush Stamp Imprint (shows exact shape & texture clicking will make!)
  const shouldDrawImprint =
    Boolean(brushStamp) &&
    !ctrlHud?.active &&
    style !== 'precise-crosshair' &&
    style !== 'minimal-dot' &&
    style !== 'diamond-reticle' &&
    (style === 'brush-tip-preview' || opts.showImprint) &&
    opts.imprintOpacity > 0;

  if (shouldDrawImprint && brushStamp) {
    ctx.save();
    if (totalAngleRad !== 0) ctx.rotate(totalAngleRad);
    const alpha = Math.max(0.08, Math.min(0.85, (style === 'brush-tip-preview' ? Math.max(28, opts.imprintOpacity) : opts.imprintOpacity) / 100));
    ctx.globalAlpha = alpha;
    if (toolId === 'pencil') {
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = geom.isEraser ? '#38bdf8' : accentColor;
      ctx.fillRect(-rawScreenRx, -rawScreenRy, rawScreenRx * 2, rawScreenRy * 2);
    } else {
      ctx.drawImage(brushStamp, -rawScreenRx, -rawScreenRy, rawScreenRx * 2, rawScreenRy * 2);
    }
    ctx.restore();
  }

  // Ctrl+Move live preview fill + dashed inner hardness ring
  if (ctrlHud?.active) {
    ctx.save();
    if (totalAngleRad !== 0) ctx.rotate(totalAngleRad);
    ctx.fillStyle = geom.isEraser ? 'rgba(56, 189, 248, 0.22)' : 'rgba(239, 68, 68, 0.20)';
    ctx.beginPath();
    ctx.ellipse(0, 0, screenRx, screenRy, 0, 0, Math.PI * 2);
    ctx.fill();

    const hardRatio = Math.max(0.08, Math.min(1, ctrlHud.hardnessPct / 100));
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.ellipse(0, 0, screenRx * hardRatio, screenRy * hardRatio, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Exact Brush Tip Silhouette
  const showTipSilhouette =
    style !== 'precise-crosshair' && style !== 'minimal-dot' && style !== 'diamond-reticle';

  if (showTipSilhouette) {
    ctx.save();
    if (totalAngleRad !== 0) ctx.rotate(totalAngleRad);
    // Keep outline subtle when showing live WYSIWYG brush imprint so the real dab shape dominates
    const outerW = style === 'brush-tip-preview' ? 2.4 : 3.4;
    const innerW = style === 'brush-tip-preview' ? 1.15 : 1.55;
    drawDualStroke(() => {
      traceExactTipSilhouette(ctx, screenGeom, 1, toolId);
    }, outerW, innerW);
    ctx.restore();

    // Optional 4 outer cardinal compass ticks
    if (opts.showCompassTicks || ctrlHud?.active) {
      const tickR = Math.max(screenRx, screenRy);
      const tickGap = tickR + 2.5;
      const tickLen = Math.min(8, Math.max(4.5, tickR * 0.22));
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.9)';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.moveTo(0, -tickGap);
      ctx.lineTo(0, -(tickGap + tickLen));
      ctx.moveTo(0, tickGap);
      ctx.lineTo(0, tickGap + tickLen);
      ctx.moveTo(-tickGap, 0);
      ctx.lineTo(-(tickGap + tickLen), 0);
      ctx.moveTo(tickGap, 0);
      ctx.lineTo(tickGap + tickLen, 0);
      ctx.stroke();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.45;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Shape-specific reticles
  if (style === 'diamond-reticle') {
    const r = Math.max(8, Math.min(26, screenRx * 0.85));
    drawDualStroke(() => {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.stroke();
    }, 3.4, 1.5);
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'triangle-nib') {
    // Crisp angled stylus nib arrow pointing exactly at (0, 0)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(14, 5.5);
    ctx.lineTo(8.5, 8.5);
    ctx.lineTo(5.5, 14);
    ctx.closePath();
    ctx.fillStyle = accentColor;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  } else if (style === 'precise-crosshair') {
    drawDualStroke(() => {
      ctx.beginPath();
      ctx.moveTo(-13, 0);
      ctx.lineTo(-3.5, 0);
      ctx.moveTo(3.5, 0);
      ctx.lineTo(13, 0);
      ctx.moveTo(0, -13);
      ctx.lineTo(0, -3.5);
      ctx.moveTo(0, 3.5);
      ctx.lineTo(0, 13);
      ctx.stroke();
    }, 3.6, 1.6);
    ctx.fillStyle = '#020617';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(0, 0, 1.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'brush-outline-cross') {
    drawDualStroke(() => {
      ctx.beginPath();
      ctx.moveTo(-6.5, 0);
      ctx.lineTo(6.5, 0);
      ctx.moveTo(0, -6.5);
      ctx.lineTo(0, 6.5);
      ctx.stroke();
    }, 3.2, 1.4);
  } else if (style === 'minimal-dot' || style === 'brush-outline-dot' || opts.showCenterDot) {
    const outerR = style === 'minimal-dot' ? 5.0 : 3.1;
    const innerR = style === 'minimal-dot' ? 3.0 : 1.75;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = geom.isEraser ? '#38bdf8' : accentColor === '#ffffff' ? '#ffffff' : '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, innerR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional live Size & Angle micro-badge (or Ctrl+Move Size & Hardness readout)
  if (ctrlHud?.active || opts.showLiveMetrics) {
    const label = ctrlHud?.active
      ? `↔ Size ${Math.round(ctrlHud.sizePx)}px  ·  ↕ Hard ${Math.round(ctrlHud.hardnessPct)}%`
      : `${Math.round(geom.radiusX * 2)}px · ${Math.round(geom.angleDeg)}°`;
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = ctx.measureText(label).width;
    const padX = 9;
    const boxW = tw + padX * 2;
    const boxH = 22;
    const bx = -boxW / 2;
    const by = screenRy + 14;
    ctx.fillStyle = 'rgba(10, 15, 28, 0.92)';
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 6);
    ctx.fill();
    ctx.strokeStyle = ctrlHud?.active ? accentColor : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, by + boxH / 2 + 0.5);
  }

  ctx.restore();
}

/**
 * Draws an optional 4x magnified floating Pixel Loupe near the cursor for surgical retouching & pixel art.
 */
export function drawPixelLoupeOverlay(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  docX: number,
  docY: number,
  screenX: number,
  screenY: number,
  viewportW: number,
  viewportH: number,
): void {
  const sampleCells = 15; // 15x15 doc pixels
  const cellPx = 6; // 90x90 magnified window
  const size = sampleCells * cellPx;
  const r = size / 2;

  // Position cleanly offset top-right of cursor, flipping if near viewport edge
  let cx = screenX + r + 28;
  let cy = screenY - r - 28;
  if (cx + r + 10 > viewportW) cx = screenX - r - 28;
  if (cy - r - 10 < 24) cy = screenY + r + 28;
  if (cy + r + 28 > viewportH) cy = Math.max(r + 24, viewportH - r - 30);

  const half = Math.floor(sampleCells / 2);
  const sx = Math.floor(docX) - half;
  const sy = Math.floor(docY) - half;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.save();
  ctx.clip();

  // Dark neutral backdrop
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(cx - r, cy - r, size, size);

  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sourceCanvas, sx, sy, sampleCells, sampleCells, cx - r, cy - r, size, size);

  // Subtle pixel grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let i = 1; i < sampleCells; i++) {
    const p = cx - r + i * cellPx;
    ctx.moveTo(p, cy - r);
    ctx.lineTo(p, cy + r);
    const q = cy - r + i * cellPx;
    ctx.moveTo(cx - r, q);
    ctx.lineTo(cx + r, q);
  }
  ctx.stroke();

  // Highlight exact center pixel box
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - cellPx / 2, cy - cellPx / 2, cellPx, cellPx);
  ctx.restore();

  // Outer bezel ring
  ctx.strokeStyle = 'rgba(2, 6, 23, 0.92)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Coordinate badge beneath loupe
  const label = `4×  (${Math.floor(docX)}, ${Math.floor(docY)})`;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const tw = ctx.measureText(label).width;
  const bw = tw + 12;
  ctx.fillStyle = 'rgba(10, 15, 28, 0.92)';
  ctx.beginPath();
  ctx.roundRect(cx - bw / 2, cy + r + 5, bw, 17, 4);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + r + 13.5);
  ctx.restore();
}


