import type { BrushSettings, BrushTextureId, BrushTipShape } from '../types/editor';
import { clampByte, hexToRgb, hslToRgb, rgbToHex, rgbToHsl } from './color';

export type BrushCategory = 'Inking' | 'Sketch' | 'Oil & Wet' | 'Watercolor' | 'FX & Texture' | 'Custom';

export interface BrushPreset {
  id: string;
  name: string;
  category: BrushCategory;
  description: string;
  isCustom?: boolean;
  settings: Partial<BrushSettings>;
}

export interface WetMixReservoir {
  r: number;
  g: number;
  b: number;
  initialized: boolean;
}

export const BRUSH_TEXTURE_LABELS: Record<BrushTextureId, string> = {
  none: 'None (Smooth)',
  canvas: 'Woven Canvas',
  'watercolor-paper': 'Cold-Press Paper',
  'rough-grain': 'Rough Tooth',
  linen: 'Fine Linen',
  halftone: 'Comic Halftone',
  noise: 'Film Grain',
};

export const BRUSH_TIP_LABELS: Record<BrushTipShape, string> = {
  round: 'Hard Round',
  soft: 'Soft Round',
  airbrush: 'Airbrush Cone',
  calligraphy: 'Flat Calligraphy',
  bristle: 'Physical Bristle',
  rake: 'Hair / Fur Rake',
  charcoal: 'Organic Charcoal',
  oil: 'Impasto Oil',
  watercolor: 'Watercolor Bloom',
  chalk: 'Dry Chalk',
  splatter: 'Ink Splatter',
  custom: 'Custom Tip Stamp',
};

export function createDefaultBrushSettings(overrides: Partial<BrushSettings> = {}): BrushSettings {
  return {
    presetId: 'soft-round',
    size: 32,
    hardness: 40,
    opacity: 90,
    flow: 85,
    spacing: 14,
    smoothing: 25,
    pullString: false,
    angle: 0,
    angleFollowsStroke: false,
    angleJitter: 0,
    roundness: 100,
    roundnessJitter: 0,
    scatter: 0,
    scatterCount: 1,
    sizeJitter: 0,
    opacityJitter: 0,
    taperStart: 0,
    taperEnd: 0,
    tipShape: 'soft',
    bristleCount: 12,
    textureId: 'none',
    textureScale: 100,
    textureDepth: 0,
    hueJitter: 0,
    saturationJitter: 0,
    brightnessJitter: 0,
    fgBgMix: 0,
    wetness: 0,
    paintLoad: 100,
    wetEdges: false,
    dualBrushEnabled: false,
    dualBrushTip: 'charcoal',
    dualBrushScale: 85,
    dualBrushScatter: 25,
    pressureGamma: 1.0,
    ...overrides,
  };
}

export const BRUSH_PRESETS: BrushPreset[] = [
  // Inking
  {
    id: 'g-pen',
    name: 'Technical G-Pen',
    category: 'Inking',
    description: 'Crisp manga & comic inker with pulled-string stabilizer and tapered ends',
    settings: {
      presetId: 'g-pen',
      size: 12,
      hardness: 98,
      opacity: 100,
      flow: 100,
      spacing: 6,
      smoothing: 45,
      pullString: true,
      tipShape: 'round',
      roundness: 100,
      angle: 0,
      taperStart: 35,
      taperEnd: 45,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'hard-round',
    name: 'Hard Round',
    category: 'Inking',
    description: 'Classic clean digital painting & blocking round brush',
    settings: {
      presetId: 'hard-round',
      size: 20,
      hardness: 95,
      opacity: 100,
      flow: 100,
      spacing: 10,
      smoothing: 20,
      pullString: false,
      tipShape: 'round',
      roundness: 100,
      angle: 0,
      scatter: 0,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'calligraphy',
    name: 'Flat Calligraphy',
    category: 'Inking',
    description: 'Chisel nib pen with crisp calligraphic angle & flow',
    settings: {
      presetId: 'calligraphy',
      size: 28,
      hardness: 100,
      opacity: 100,
      flow: 100,
      spacing: 6,
      smoothing: 35,
      pullString: false,
      tipShape: 'calligraphy',
      roundness: 24,
      angle: 35,
      angleFollowsStroke: false,
      scatter: 0,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'monoline-ink',
    name: 'Monoline Vector Ink',
    category: 'Inking',
    description: 'Uniform architectural line pen with tight lazy-string smoothing',
    settings: {
      presetId: 'monoline-ink',
      size: 8,
      hardness: 100,
      opacity: 100,
      flow: 100,
      spacing: 5,
      smoothing: 60,
      pullString: true,
      tipShape: 'round',
      roundness: 100,
      angle: 0,
      taperStart: 0,
      taperEnd: 0,
      textureId: 'none',
      wetness: 0,
    },
  },

  // Sketch
  {
    id: 'hb-pencil',
    name: 'HB Graphite',
    category: 'Sketch',
    description: 'Tactile sketching pencil with fine paper tooth and tilt shading',
    settings: {
      presetId: 'hb-pencil',
      size: 10,
      hardness: 72,
      opacity: 82,
      flow: 65,
      spacing: 12,
      smoothing: 18,
      tipShape: 'charcoal',
      roundness: 70,
      angle: 25,
      angleJitter: 20,
      sizeJitter: 12,
      opacityJitter: 15,
      textureId: 'rough-grain',
      textureScale: 80,
      textureDepth: 55,
      wetness: 0,
    },
  },
  {
    id: 'charcoal-stick',
    name: 'Toothy Charcoal',
    category: 'Sketch',
    description: 'Expressive compressed vine charcoal that catches paper grain',
    settings: {
      presetId: 'charcoal-stick',
      size: 38,
      hardness: 55,
      opacity: 88,
      flow: 70,
      spacing: 16,
      smoothing: 15,
      tipShape: 'charcoal',
      roundness: 52,
      angle: 20,
      angleFollowsStroke: true,
      angleJitter: 12,
      sizeJitter: 18,
      textureId: 'watercolor-paper',
      textureScale: 115,
      textureDepth: 72,
      wetness: 0,
    },
  },
  {
    id: 'chalk',
    name: 'Dry Media Chalk',
    category: 'Sketch',
    description: 'Textured pastel & blackboard chalk with subtle scatter grain',
    settings: {
      presetId: 'chalk',
      size: 34,
      hardness: 65,
      opacity: 85,
      flow: 70,
      spacing: 18,
      tipShape: 'chalk',
      roundness: 75,
      angle: 15,
      scatter: 22,
      sizeJitter: 18,
      textureId: 'rough-grain',
      textureScale: 100,
      textureDepth: 48,
      wetness: 0,
    },
  },
  {
    id: 'soft-pastel',
    name: 'Soft Pastel',
    category: 'Sketch',
    description: 'Velvety powdery pastel stick with subtle warm/cool color drift',
    settings: {
      presetId: 'soft-pastel',
      size: 46,
      hardness: 35,
      opacity: 72,
      flow: 55,
      spacing: 16,
      tipShape: 'chalk',
      roundness: 65,
      angle: 10,
      angleFollowsStroke: true,
      textureId: 'linen',
      textureScale: 95,
      textureDepth: 58,
      hueJitter: 5,
      brightnessJitter: 8,
      wetness: 18,
      paintLoad: 85,
    },
  },

  // Oil & Wet
  {
    id: 'impasto-oil',
    name: 'Impasto Bristle Oil',
    category: 'Oil & Wet',
    description: 'Multi-filament oil brush that picks up & smears canvas paint across canvas weave',
    settings: {
      presetId: 'impasto-oil',
      size: 48,
      hardness: 82,
      opacity: 96,
      flow: 88,
      spacing: 9,
      smoothing: 22,
      tipShape: 'oil',
      bristleCount: 18,
      roundness: 46,
      angle: 0,
      angleFollowsStroke: true,
      textureId: 'canvas',
      textureScale: 110,
      textureDepth: 42,
      wetness: 58,
      paintLoad: 72,
      hueJitter: 4,
      brightnessJitter: 6,
    },
  },
  {
    id: 'wet-mixer',
    name: 'Wet Mixer Flat',
    category: 'Oil & Wet',
    description: 'Photoshop-style wet blending brush with high pigment carry & low load',
    settings: {
      presetId: 'wet-mixer',
      size: 56,
      hardness: 50,
      opacity: 90,
      flow: 75,
      spacing: 8,
      smoothing: 25,
      tipShape: 'bristle',
      bristleCount: 14,
      roundness: 55,
      angleFollowsStroke: true,
      textureId: 'canvas',
      textureScale: 100,
      textureDepth: 22,
      wetness: 84,
      paintLoad: 32,
    },
  },
  {
    id: 'palette-knife',
    name: 'Palette Knife',
    category: 'Oil & Wet',
    description: 'Sharp directional flat knife for bold painterly planes & edge blending',
    settings: {
      presetId: 'palette-knife',
      size: 62,
      hardness: 96,
      opacity: 98,
      flow: 95,
      spacing: 7,
      smoothing: 18,
      tipShape: 'calligraphy',
      roundness: 18,
      angle: 0,
      angleFollowsStroke: true,
      textureId: 'canvas',
      textureScale: 120,
      textureDepth: 35,
      wetness: 65,
      paintLoad: 60,
    },
  },
  {
    id: 'hair-rake',
    name: 'Fur & Hair Rake',
    category: 'Oil & Wet',
    description: 'Directional multi-tooth rake for strands, fur, grass, and cross-hatching',
    settings: {
      presetId: 'hair-rake',
      size: 40,
      hardness: 88,
      opacity: 90,
      flow: 85,
      spacing: 7,
      smoothing: 30,
      tipShape: 'rake',
      bristleCount: 12,
      roundness: 85,
      angle: 0,
      angleFollowsStroke: true,
      taperStart: 25,
      taperEnd: 40,
      wetness: 20,
      paintLoad: 90,
    },
  },

  // Watercolor
  {
    id: 'soft-round',
    name: 'Soft Round',
    category: 'Watercolor',
    description: 'Silky feathered shading & glazing brush',
    settings: {
      presetId: 'soft-round',
      size: 36,
      hardness: 15,
      opacity: 90,
      flow: 75,
      spacing: 14,
      smoothing: 22,
      tipShape: 'soft',
      roundness: 100,
      angle: 0,
      scatter: 0,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'watercolor-wash',
    name: 'Wet Edge Watercolor',
    category: 'Watercolor',
    description: 'Translucent bloom brush with darkened pigment edges over cold-press paper',
    settings: {
      presetId: 'watercolor-wash',
      size: 64,
      hardness: 45,
      opacity: 42,
      flow: 48,
      spacing: 14,
      smoothing: 25,
      tipShape: 'watercolor',
      roundness: 88,
      angleJitter: 45,
      sizeJitter: 14,
      textureId: 'watercolor-paper',
      textureScale: 130,
      textureDepth: 65,
      wetness: 46,
      paintLoad: 68,
      wetEdges: true,
      hueJitter: 4,
    },
  },
  {
    id: 'airbrush',
    name: 'Soft Airbrush',
    category: 'Watercolor',
    description: 'Ultra-smooth feathered aerosol gradient & atmospheric glow',
    settings: {
      presetId: 'airbrush',
      size: 74,
      hardness: 0,
      opacity: 45,
      flow: 24,
      spacing: 12,
      smoothing: 20,
      tipShape: 'airbrush',
      roundness: 100,
      angle: 0,
      scatter: 0,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'gouache-opaque',
    name: 'Matte Gouache',
    category: 'Watercolor',
    description: 'Velvety opaque matte paint with bristle edges and subtle wet mix',
    settings: {
      presetId: 'gouache-opaque',
      size: 44,
      hardness: 78,
      opacity: 92,
      flow: 86,
      spacing: 11,
      smoothing: 20,
      tipShape: 'bristle',
      bristleCount: 16,
      roundness: 70,
      angleFollowsStroke: true,
      textureId: 'watercolor-paper',
      textureScale: 105,
      textureDepth: 40,
      wetness: 32,
      paintLoad: 85,
    },
  },

  // FX & Texture
  {
    id: 'splatter',
    name: 'Ink Splatter',
    category: 'FX & Texture',
    description: 'Organic sprayed droplets with scatter, size & opacity variation',
    settings: {
      presetId: 'splatter',
      size: 48,
      hardness: 85,
      opacity: 92,
      flow: 82,
      spacing: 42,
      tipShape: 'splatter',
      roundness: 100,
      angleJitter: 100,
      scatter: 70,
      scatterCount: 2,
      sizeJitter: 45,
      opacityJitter: 35,
      textureId: 'none',
    },
  },
  {
    id: 'foliage-scatter',
    name: 'Foliage & Leaves',
    category: 'FX & Texture',
    description: 'Clustered organic leaf dabs with Hue/Brightness & FG-BG color dynamics',
    settings: {
      presetId: 'foliage-scatter',
      size: 42,
      hardness: 72,
      opacity: 92,
      flow: 88,
      spacing: 34,
      tipShape: 'chalk',
      roundness: 52,
      angleJitter: 100,
      scatter: 95,
      scatterCount: 3,
      sizeJitter: 42,
      opacityJitter: 20,
      hueJitter: 16,
      saturationJitter: 14,
      brightnessJitter: 22,
      fgBgMix: 28,
      textureId: 'none',
    },
  },
];

export type BrushMode = 'brush' | 'pencil' | 'eraser' | 'dodge' | 'burn' | 'blur' | 'smudge' | 'healing';

export interface StampOptions {
  x: number;
  y: number;
  color: string;
  bgColor?: string;
  brush: BrushSettings;
  mode: BrushMode;
  pressure?: number;
  fromX?: number;
  fromY?: number;
  strokeAngleDeg?: number;
  taperMult?: number;
  alphaLock?: boolean;
  reservoir?: WetMixReservoir;
  sampleCanvas?: HTMLCanvasElement | null;
}

// ---------------------------------------------------------------------------
// Pure Mathematical Helpers (Decoupled & Unit-Tested)
// ---------------------------------------------------------------------------

/**
 * Computes stroke direction angle in degrees (-180..180) from previous point to next point.
 */
export function computeStrokeAngleDeg(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.hypot(dx, dy) < 0.001) return 0;
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/**
 * Lazy-Nezumi / Procreate pulled-string stabilizer.
 * The brush tip stays stationary until the cursor moves beyond `stringRadius`, then follows tautly.
 */
export function computePulledStringPoint(
  prev: { x: number; y: number },
  target: { x: number; y: number },
  stringRadius: number,
): { x: number; y: number } {
  const r = Math.max(0, stringRadius);
  if (r <= 0.01) return { x: target.x, y: target.y };
  const dx = target.x - prev.x;
  const dy = target.y - prev.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= r) return { x: prev.x, y: prev.y };
  const advance = dist - r;
  return {
    x: prev.x + (dx / dist) * advance,
    y: prev.y + (dy / dist) * advance,
  };
}

/**
 * Smooth start/end taper multiplier for crisp inked lines (0.15..1.0).
 */
export function computeTaperMultiplier(progress: number, taperStart = 0, taperEnd = 0): number {
  const u = Math.max(0, Math.min(1, progress));
  const ts = Math.max(0, Math.min(0.49, (taperStart / 100) * 0.45));
  const te = Math.max(0, Math.min(0.49, (taperEnd / 100) * 0.45));
  let mult = 1;
  if (ts > 0 && u < ts) {
    const t = u / ts;
    mult = Math.min(mult, 0.15 + 0.85 * Math.sin((t * Math.PI) / 2));
  }
  if (te > 0 && u > 1 - te) {
    const t = (1 - u) / te;
    mult = Math.min(mult, 0.15 + 0.85 * Math.sin((t * Math.PI) / 2));
  }
  return mult;
}

/**
 * Applies a custom gamma response curve to stylus pressure (0..1).
 * gamma < 1 makes light touches bolder (soft nib); gamma > 1 requires firmer pressure (stiff nib).
 */
export function applyPressureGamma(pressure: number, gamma = 1.0): number {
  const p = Math.max(0, Math.min(1, pressure));
  const g = Math.max(0.35, Math.min(2.8, Number.isFinite(gamma) ? gamma : 1.0));
  return Math.pow(p, g);
}

/**
 * Computes per-dab color applying Color Dynamics (Hue/Sat/Brightness jitter + FG↔BG mix).
 */
export function computeDabColor(
  fgHex: string,
  bgHex: string,
  brush: BrushSettings,
  rng: () => number = Math.random,
): { r: number; g: number; b: number } {
  let base = hexToRgb(fgHex);
  const fgBg = Math.max(0, Math.min(100, brush.fgBgMix ?? 0));
  if (fgBg > 0) {
    const bg = hexToRgb(bgHex);
    const mixAmt = rng() * (fgBg / 100);
    base = {
      r: clampByte(base.r + (bg.r - base.r) * mixAmt),
      g: clampByte(base.g + (bg.g - base.g) * mixAmt),
      b: clampByte(base.b + (bg.b - base.b) * mixAmt),
    };
  }

  const hJit = brush.hueJitter ?? 0;
  const sJit = brush.saturationJitter ?? 0;
  const bJit = brush.brightnessJitter ?? 0;
  if (hJit <= 0 && sJit <= 0 && bJit <= 0) {
    return base;
  }

  const hsl = rgbToHsl(base.r, base.g, base.b);
  const nextH = (hsl.h + (rng() * 2 - 1) * (hJit * 1.8) + 360) % 360;
  const nextS = Math.max(0, Math.min(100, hsl.s + (rng() * 2 - 1) * (sJit * 0.65)));
  const nextL = Math.max(2, Math.min(98, hsl.l + (rng() * 2 - 1) * (bJit * 0.45)));
  return hslToRgb(nextH, nextS, nextL);
}

/**
 * Physical Wet Paint Reservoir mixer: blends existing canvas pigment into the brush reservoir,
 * then replenishes with foreground pigment based on `wetness` and `paintLoad`.
 */
export function mixWetPigment(
  reservoir: { r: number; g: number; b: number },
  canvasSample: { r: number; g: number; b: number; a: number },
  fgRgb: { r: number; g: number; b: number },
  wetness: number,
  paintLoad: number,
): { r: number; g: number; b: number } {
  const w = Math.max(0, Math.min(1, wetness / 100));
  const load = Math.max(0, Math.min(1, paintLoad / 100));
  const canvasStrength = (canvasSample.a / 255) * w * 0.58;

  // Step 1: Pick up underlying wet canvas pigment into reservoir
  let r = reservoir.r * (1 - canvasStrength) + canvasSample.r * canvasStrength;
  let g = reservoir.g * (1 - canvasStrength) + canvasSample.g * canvasStrength;
  let b = reservoir.b * (1 - canvasStrength) + canvasSample.b * canvasStrength;

  // Step 2: Replenish from brush paint load
  const replenish = load * (1 - w * 0.72) * 0.55;
  r = r * (1 - replenish) + fgRgb.r * replenish;
  g = g * (1 - replenish) + fgRgb.g * replenish;
  b = b * (1 - replenish) + fgRgb.b * replenish;

  return { r: clampByte(r), g: clampByte(g), b: clampByte(b) };
}

/**
 * Serializes a list of custom brushes into a shareable `.shoalbrush` JSON string.
 */
export function serializeBrushPack(brushes: BrushPreset[]): string {
  return JSON.stringify(
    {
      shoalBrushPackVersion: 1,
      exportedAt: new Date().toISOString(),
      brushes,
    },
    null,
    2,
  );
}

/**
 * Parses and sanitizes an imported `.shoalbrush` JSON pack.
 */
export function parseBrushPack(text: string): BrushPreset[] | null {
  try {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed?.brushes) ? parsed.brushes : Array.isArray(parsed) ? parsed : null;
    if (!list || list.length === 0) return null;
    const valid: BrushPreset[] = [];
    for (const item of list) {
      if (!item || typeof item.name !== 'string' || !item.settings || typeof item.settings !== 'object') continue;
      valid.push({
        id: typeof item.id === 'string' ? item.id : `custom-${Date.now()}-${valid.length}`,
        name: item.name.slice(0, 48),
        category: 'Custom',
        description: typeof item.description === 'string' ? item.description.slice(0, 120) : 'Imported custom brush',
        isCustom: true,
        settings: createDefaultBrushSettings(item.settings),
      });
    }
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// High-Performance Stamp LRU Cache & Procedural Paper Grain Texture Cache
// ---------------------------------------------------------------------------

const MAX_STAMP_CACHE = 128;
const stampCache = new Map<string, HTMLCanvasElement>();
const grainCache = new Map<BrushTextureId, HTMLCanvasElement>();
const customTipImageCache = new Map<string, HTMLImageElement>();

function seededRand(seed: number): () => number {
  let s = seed | 0 || 1234567;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function clearBrushCaches(): void {
  stampCache.clear();
}

export function getBrushCacheStats(): { stampEntries: number; grainEntries: number } {
  return { stampEntries: stampCache.size, grainEntries: grainCache.size };
}

function getOrLoadCustomTip(dataUrl: string): HTMLImageElement | null {
  if (!dataUrl || typeof Image === 'undefined') return null;
  const existing = customTipImageCache.get(dataUrl);
  if (existing) return existing.complete && existing.naturalWidth > 0 ? existing : null;
  const img = new Image();
  img.src = dataUrl;
  customTipImageCache.set(dataUrl, img);
  return img.complete && img.naturalWidth > 0 ? img : null;
}

/**
 * Generates and caches a 128×128 tileable procedural paper/canvas grain alpha canvas.
 */
function getGrainCanvas(textureId: BrushTextureId): HTMLCanvasElement | null {
  if (textureId === 'none' || typeof document === 'undefined') return null;
  const cached = grainCache.get(textureId);
  if (cached) return cached;

  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rng = seededRand(textureId.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7));

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 1;
      if (textureId === 'canvas') {
        const warp = Math.sin((x / size) * Math.PI * 32) * 0.5 + 0.5;
        const weft = Math.sin((y / size) * Math.PI * 32) * 0.5 + 0.5;
        const weave = ((x >> 2) + (y >> 2)) % 2 === 0 ? warp * 0.7 + weft * 0.3 : weft * 0.7 + warp * 0.3;
        v = 0.25 + weave * 0.65 + (rng() - 0.5) * 0.14;
      } else if (textureId === 'watercolor-paper') {
        const wave1 = Math.sin(x * 0.19 + Math.cos(y * 0.17) * 1.4);
        const wave2 = Math.cos(y * 0.23 - Math.sin(x * 0.13) * 1.2);
        const tooth = (wave1 + wave2) * 0.25 + 0.5;
        v = Math.max(0.08, Math.min(1, tooth * 0.75 + rng() * 0.32));
      } else if (textureId === 'rough-grain') {
        const n1 = rng();
        const n2 = Math.sin(x * 0.45) * Math.cos(y * 0.45) * 0.2;
        v = n1 > 0.28 ? Math.min(1, 0.35 + n1 * 0.65 + n2) : 0.05;
      } else if (textureId === 'linen') {
        const hLine = Math.sin((y / size) * Math.PI * 64) * 0.5 + 0.5;
        const vLine = Math.sin((x / size) * Math.PI * 48) * 0.5 + 0.5;
        v = 0.2 + (hLine * 0.55 + vLine * 0.45) * 0.7 + (rng() - 0.5) * 0.1;
      } else if (textureId === 'halftone') {
        const cell = 8;
        const cx = (x % cell) - cell / 2 + 0.5;
        const cy = (y % cell) - cell / 2 + 0.5;
        const dist = Math.hypot(cx, cy);
        v = dist < 2.7 ? 1 : dist < 3.4 ? 0.35 : 0.04;
      } else if (textureId === 'noise') {
        v = 0.2 + rng() * 0.8;
      }
      const idx = (y * size + x) * 4;
      d[idx] = 255;
      d[idx + 1] = 255;
      d[idx + 2] = 255;
      d[idx + 3] = clampByte(v * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  grainCache.set(textureId, c);
  return c;
}

/**
 * Renders and caches a reusable tinted brush tip stamp canvas for ultra-fast hardware blitting.
 */
function getCachedTipStamp(
  tipShape: BrushTipShape,
  radius: number,
  hardness: number,
  bristleCount: number,
  wetEdges: boolean,
  r: number,
  g: number,
  b: number,
  customTipDataUrl?: string,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;

  // Quantize radius to nearest 1px (or 2px above 40px) for massive LRU cache hit rates
  const qR = radius > 40 ? Math.max(2, Math.round(radius / 2) * 2) : Math.max(1, Math.round(radius));
  const qHard = Math.round(hardness / 5) * 5;
  const qBristles = Math.max(4, Math.min(32, Math.round(bristleCount)));
  const customKey = tipShape === 'custom' && customTipDataUrl ? customTipDataUrl.slice(-24) : '';
  const key = `${tipShape}|${qR}|${qHard}|${qBristles}|${wetEdges ? 1 : 0}|${r},${g},${b}|${customKey}`;

  const hit = stampCache.get(key);
  if (hit) {
    // Refresh LRU order
    stampCache.delete(key);
    stampCache.set(key, hit);
    return hit;
  }

  const dim = Math.max(4, qR * 2 + 4);
  const cx = dim / 2;
  const cy = dim / 2;
  const c = document.createElement('canvas');
  c.width = dim;
  c.height = dim;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const rgbStr = `${r},${g},${b}`;
  const rng = seededRand(qBristles * 97 + qR * 13 + tipShape.length * 41);

  if (tipShape === 'custom' && customTipDataUrl) {
    const tipImg = getOrLoadCustomTip(customTipDataUrl);
    if (tipImg) {
      ctx.drawImage(tipImg, 2, 2, qR * 2, qR * 2);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = `rgb(${rgbStr})`;
      ctx.fillRect(0, 0, dim, dim);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      ctx.fillStyle = `rgb(${rgbStr})`;
      ctx.beginPath();
      ctx.arc(cx, cy, qR, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tipShape === 'bristle' || tipShape === 'oil') {
    const count = Math.max(6, qBristles);
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const dist = Math.sqrt(rng()) * qR * 0.82;
      const bx = cx + Math.cos(a) * dist;
      const by = cy + Math.sin(a) * dist;
      const br = Math.max(0.9, (qR / Math.sqrt(count)) * (tipShape === 'oil' ? 0.65 + rng() * 0.55 : 0.55 + rng() * 0.45));
      const ba = tipShape === 'oil' ? 0.62 + rng() * 0.38 : 0.48 + rng() * 0.48;
      if (qHard >= 85 || br < 2) {
        ctx.fillStyle = `rgba(${rgbStr},${ba})`;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const gGrad = ctx.createRadialGradient(bx, by, br * (qHard / 100) * 0.6, bx, by, br);
        gGrad.addColorStop(0, `rgba(${rgbStr},${ba})`);
        gGrad.addColorStop(1, `rgba(${rgbStr},0)`);
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (tipShape === 'rake') {
    // Parallel evenly spaced teeth perpendicular to stroke direction
    const teeth = Math.max(4, Math.min(24, qBristles));
    const toothR = Math.max(0.85, (qR * 1.45) / (teeth * 1.7));
    for (let i = 0; i < teeth; i++) {
      const u = teeth === 1 ? 0 : (i / (teeth - 1)) * 2 - 1;
      const ty = cy + u * (qR - toothR);
      const tx = cx + (rng() - 0.5) * toothR * 0.9;
      const falloff = 1 - Math.abs(u) * 0.28;
      ctx.fillStyle = `rgba(${rgbStr},${0.85 * falloff})`;
      ctx.beginPath();
      ctx.ellipse(tx, ty, toothR * 1.25, toothR * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tipShape === 'charcoal') {
    const grains = Math.max(22, Math.min(90, Math.round(qR * 2.4)));
    for (let i = 0; i < grains; i++) {
      const a = rng() * Math.PI * 2;
      const rad = Math.pow(rng(), 0.7) * qR;
      const gx = cx + Math.cos(a) * rad;
      const gy = cy + Math.sin(a) * rad;
      const gr = Math.max(0.8, qR * (0.07 + rng() * 0.16));
      const edgeFade = Math.max(0.15, 1 - (rad / Math.max(1, qR)) * 0.72);
      ctx.fillStyle = `rgba(${rgbStr},${edgeFade * (0.45 + rng() * 0.45)})`;
      ctx.beginPath();
      ctx.ellipse(gx, gy, gr * 1.2, gr * 0.75, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (tipShape === 'watercolor') {
    // Soft luminous interior + optional darkened capillary wet-edge ring
    const grad = ctx.createRadialGradient(cx, cy, qR * 0.08, cx, cy, qR);
    if (wetEdges) {
      grad.addColorStop(0, `rgba(${rgbStr},0.48)`);
      grad.addColorStop(0.68, `rgba(${rgbStr},0.54)`);
      grad.addColorStop(0.88, `rgba(${rgbStr},0.94)`);
      grad.addColorStop(1, `rgba(${rgbStr},0)`);
    } else {
      grad.addColorStop(0, `rgba(${rgbStr},0.72)`);
      grad.addColorStop(0.75, `rgba(${rgbStr},0.55)`);
      grad.addColorStop(1, `rgba(${rgbStr},0)`);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    // Slightly organic wobbly contour
    const segs = 28;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const wobble = 1 + Math.sin(a * 5) * 0.05 + Math.cos(a * 3) * 0.04;
      const px = cx + Math.cos(a) * qR * wobble;
      const py = cy + Math.sin(a) * qR * wobble;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else if (tipShape === 'chalk' || tipShape === 'splatter') {
    const dots = tipShape === 'splatter' ? 11 : 18;
    for (let i = 0; i < dots; i++) {
      const a = rng() * Math.PI * 2;
      const dist = rng() * qR * (tipShape === 'splatter' ? 0.95 : 0.85);
      const dotR = Math.max(0.8, qR * (tipShape === 'splatter' ? 0.1 + rng() * 0.24 : 0.14 + rng() * 0.12));
      ctx.fillStyle = `rgba(${rgbStr},${tipShape === 'splatter' ? 0.82 : 0.68})`;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, dotR, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // round / soft / airbrush / calligraphy
    const hardnessRatio = Math.max(0, Math.min(0.99, qHard / 100));
    if (hardnessRatio >= 0.95 || qR < 2) {
      ctx.fillStyle = `rgb(${rgbStr})`;
      ctx.beginPath();
      ctx.arc(cx, cy, qR, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const grad = ctx.createRadialGradient(cx, cy, qR * hardnessRatio, cx, cy, qR);
      if (tipShape === 'airbrush') {
        grad.addColorStop(0, `rgba(${rgbStr},0.85)`);
        grad.addColorStop(0.4, `rgba(${rgbStr},0.35)`);
        grad.addColorStop(1, `rgba(${rgbStr},0)`);
      } else {
        grad.addColorStop(0, `rgba(${rgbStr},1)`);
        grad.addColorStop(1, `rgba(${rgbStr},0)`);
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, qR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // LRU eviction
  if (stampCache.size >= MAX_STAMP_CACHE) {
    const firstKey = stampCache.keys().next().value;
    if (firstKey) stampCache.delete(firstKey);
  }
  stampCache.set(key, c);
  return c;
}

// Reusable scratch canvas for textured dabs & smudge/heal patches (zero per-dab GC!)
let _dabScratchCanvas: HTMLCanvasElement | null = null;
function getDabScratchCanvas(w: number, h: number): HTMLCanvasElement {
  if (!_dabScratchCanvas) {
    _dabScratchCanvas = document.createElement('canvas');
  }
  const tw = Math.max(4, Math.ceil(w));
  const th = Math.max(4, Math.ceil(h));
  if (_dabScratchCanvas.width < tw || _dabScratchCanvas.height < th) {
    _dabScratchCanvas.width = Math.max(_dabScratchCanvas.width, tw);
    _dabScratchCanvas.height = Math.max(_dabScratchCanvas.height, th);
  }
  return _dabScratchCanvas;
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
 * Applies a realistic Spot Healing dab by sampling an annular ring around the brush.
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

  const patch = getDabScratchCanvas(r * 2, r * 2);
  const pCtx = patch.getContext('2d');
  if (!pCtx) return;

  pCtx.save();
  pCtx.clearRect(0, 0, r * 2, r * 2);
  pCtx.globalCompositeOperation = 'source-over';
  pCtx.drawImage(source, srcX - r, srcY - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
  pCtx.globalCompositeOperation = 'destination-in';
  const grad = pCtx.createRadialGradient(r, r, r * 0.25, r, r, r);
  grad.addColorStop(0, `rgba(0,0,0,${Math.min(1, alpha)})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, r * 2, r * 2);
  pCtx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(patch, 0, 0, r * 2, r * 2, cx - r, cy - r, r * 2, r * 2);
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
  const patch = getDabScratchCanvas(r * 2, r * 2);
  const pCtx = patch.getContext('2d');
  if (!pCtx) return;

  pCtx.save();
  pCtx.clearRect(0, 0, r * 2, r * 2);
  pCtx.globalCompositeOperation = 'source-over';
  pCtx.drawImage(source, fromX - r, fromY - r, r * 2, r * 2, 0, 0, r * 2, r * 2);
  pCtx.globalCompositeOperation = 'destination-in';
  const grad = pCtx.createRadialGradient(r, r, r * 0.1, r, r, r);
  grad.addColorStop(0, `rgba(0,0,0,${Math.max(0.12, Math.min(0.85, strength))})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, r * 2, r * 2);
  pCtx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(patch, 0, 0, r * 2, r * 2, cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

/**
 * Samples a single pixel from a canvas safely for Wet Paint pigment pickup.
 */
function sampleCanvasPixel(
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
): { r: number; g: number; b: number; a: number } | null {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return null;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const data = ctx.getImageData(px, py, 1, 1).data;
  return { r: data[0], g: data[1], b: data[2], a: data[3] };
}

/**
 * Draws a single high-performance brush dab onto a target 2D canvas context using
 * cached offscreen tip stamps, paper grain textures, color dynamics, and wet paint mixing.
 */
export function drawBrushDab(ctx: CanvasRenderingContext2D, opts: StampOptions): void {
  const { brush, color, bgColor = '#111827', mode, pressure = 1, taperMult = 1, alphaLock = false } = opts;
  const count = Math.max(1, Math.min(8, Math.round(brush.scatterCount ?? 1)));

  for (let d = 0; d < count; d++) {
    const sizeJitterMult = brush.sizeJitter > 0 ? 1 - (Math.random() * brush.sizeJitter) / 100 : 1;
    const opacityJitterMult = brush.opacityJitter > 0 ? 1 - (Math.random() * brush.opacityJitter) / 100 : 1;

    const radius = Math.max(0.5, (brush.size * pressure * taperMult * sizeJitterMult) / 2);
    const scatterOffset = brush.scatter > 0 ? (brush.scatter / 100) * brush.size : 0;
    const dx = scatterOffset > 0 ? (Math.random() - 0.5) * 2 * scatterOffset : 0;
    const dy = scatterOffset > 0 ? (Math.random() - 0.5) * 2 * scatterOffset : 0;
    const cx = opts.x + dx;
    const cy = opts.y + dy;

    const alpha = Math.max(0.01, Math.min(1, (brush.opacity / 100) * (brush.flow / 100) * opacityJitterMult));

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

    // Resolve Color Dynamics + Wet Paint Reservoir Mixing
    let rgb = computeDabColor(color, bgColor, brush);
    const wetness = brush.wetness ?? 0;
    if (mode === 'brush' && wetness > 0 && opts.reservoir) {
      const res = opts.reservoir;
      if (!res.initialized) {
        res.r = rgb.r;
        res.g = rgb.g;
        res.b = rgb.b;
        res.initialized = true;
      }
      const sampled = sampleCanvasPixel(ctx.canvas, cx, cy) ?? (opts.sampleCanvas ? sampleCanvasPixel(opts.sampleCanvas, cx, cy) : null);
      if (sampled && sampled.a > 12) {
        const mixed = mixWetPigment(res, sampled, rgb, wetness, brush.paintLoad ?? 100);
        res.r = mixed.r;
        res.g = mixed.g;
        res.b = mixed.b;
      }
      rgb = { r: res.r, g: res.g, b: res.b };
    }

    const dabR = mode === 'eraser' ? 0 : mode === 'dodge' ? 255 : mode === 'burn' ? 95 : rgb.r;
    const dabG = mode === 'eraser' ? 0 : mode === 'dodge' ? 255 : mode === 'burn' ? 82 : rgb.g;
    const dabB = mode === 'eraser' ? 0 : mode === 'dodge' ? 255 : mode === 'burn' ? 76 : rgb.b;

    const effectiveAlpha =
      mode === 'dodge' ? alpha * 0.2 : mode === 'burn' ? alpha * 0.34 : alpha;

    // Angle dynamics: base angle + optional follow-stroke tangent + angle jitter
    let deg = brush.angle || 0;
    if (brush.angleFollowsStroke && typeof opts.strokeAngleDeg === 'number') {
      deg += opts.strokeAngleDeg;
    }
    if ((brush.angleJitter ?? 0) > 0) {
      deg += (Math.random() - 0.5) * 360 * ((brush.angleJitter ?? 0) / 100);
    }

    let roundness = Math.max(10, Math.min(100, brush.roundness || 100));
    if ((brush.roundnessJitter ?? 0) > 0) {
      roundness = Math.max(10, roundness * (1 - (Math.random() * (brush.roundnessJitter ?? 0)) / 100));
    }
    const scaleY = roundness / 100;

    ctx.save();
    if (mode === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
    } else if (alphaLock) {
      ctx.globalCompositeOperation = 'source-atop';
    } else if (mode === 'dodge') {
      ctx.globalCompositeOperation = 'lighter';
    } else if (mode === 'burn') {
      ctx.globalCompositeOperation = 'multiply';
    } else {
      ctx.globalCompositeOperation = 'source-over';
    }

    if (mode === 'pencil') {
      ctx.translate(cx, cy);
      if (deg !== 0) ctx.rotate((deg * Math.PI) / 180);
      if (scaleY !== 1) ctx.scale(1, scaleY);
      ctx.fillStyle = `rgba(${dabR},${dabG},${dabB},${effectiveAlpha})`;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
      continue;
    }

    const stamp = getCachedTipStamp(
      brush.tipShape,
      radius,
      brush.hardness,
      brush.bristleCount ?? 12,
      Boolean(brush.wetEdges),
      dabR,
      dabG,
      dabB,
      brush.customTipDataUrl,
    );

    if (!stamp) {
      ctx.restore();
      continue;
    }

    const texId = brush.textureId && brush.textureId !== 'none' ? brush.textureId : null;
    const texDepth = Math.max(0, Math.min(100, brush.textureDepth ?? 0)) / 100;
    const grain = texId && texDepth > 0.02 ? getGrainCanvas(texId) : null;
    const useDual = Boolean(brush.dualBrushEnabled) && mode !== 'eraser';
    const dualStamp = useDual
      ? getCachedTipStamp(
          brush.dualBrushTip ?? 'charcoal',
          Math.max(2, radius * ((brush.dualBrushScale ?? 85) / 100)),
          Math.max(25, brush.hardness),
          Math.max(6, Math.round((brush.bristleCount ?? 12) * 0.8)),
          false,
          255,
          255,
          255,
        )
      : null;

    if ((grain && mode !== 'eraser') || dualStamp) {
      // Modulate the cached stamp through paper grain and/or Dual Brush secondary tip mask
      const dim = Math.ceil(radius * 2 + 4);
      const scratch = getDabScratchCanvas(dim, dim);
      const sCtx = scratch.getContext('2d');
      if (sCtx) {
        sCtx.save();
        sCtx.clearRect(0, 0, dim, dim);
        sCtx.globalCompositeOperation = 'source-over';
        sCtx.drawImage(stamp, 0, 0, stamp.width, stamp.height, 0, 0, dim, dim);

        if (dualStamp) {
          const dualScale = Math.max(0.3, Math.min(2.0, (brush.dualBrushScale ?? 85) / 100));
          const dualDim = dim * dualScale;
          const dScatter = ((brush.dualBrushScatter ?? 25) / 100) * radius * 0.7;
          const dOx = (Math.random() - 0.5) * 2 * dScatter;
          const dOy = (Math.random() - 0.5) * 2 * dScatter;
          sCtx.save();
          sCtx.translate(dim / 2 + dOx, dim / 2 + dOy);
          sCtx.rotate(Math.random() * Math.PI * 2);
          sCtx.globalCompositeOperation = 'destination-in';
          sCtx.globalAlpha = 0.92;
          sCtx.drawImage(dualStamp, -dualDim / 2, -dualDim / 2, dualDim, dualDim);
          sCtx.restore();
        }

        if (grain && mode !== 'eraser') {
          // Apply tileable paper grain aligned in document coordinates so strokes feel rooted on paper
          const scale = Math.max(0.25, Math.min(3, (brush.textureScale ?? 100) / 100));
          const tileW = grain.width * scale;
          const tileH = grain.height * scale;
          const offX = -(((cx - dim / 2) % tileW) + tileW) % tileW;
          const offY = -(((cy - dim / 2) % tileH) + tileH) % tileH;

          sCtx.globalCompositeOperation = 'destination-in';
          sCtx.globalAlpha = texDepth;
          for (let ty = offY; ty < dim; ty += tileH) {
            for (let tx = offX; tx < dim; tx += tileW) {
              sCtx.drawImage(grain, tx, ty, tileW, tileH);
            }
          }
          // Blend partial un-textured core when textureDepth < 1 so grain strength slider scales smoothly
          if (texDepth < 0.99 && !dualStamp) {
            sCtx.globalCompositeOperation = 'source-over';
            sCtx.globalAlpha = 1 - texDepth;
            sCtx.drawImage(stamp, 0, 0, stamp.width, stamp.height, 0, 0, dim, dim);
          }
        }
        sCtx.restore();

        ctx.translate(cx, cy);
        if (deg !== 0) ctx.rotate((deg * Math.PI) / 180);
        if (scaleY !== 1) ctx.scale(1, scaleY);
        ctx.globalAlpha = effectiveAlpha;
        ctx.drawImage(scratch, 0, 0, dim, dim, -dim / 2, -dim / 2, dim, dim);
      }
    } else {
      ctx.translate(cx, cy);
      if (deg !== 0) ctx.rotate((deg * Math.PI) / 180);
      if (scaleY !== 1) ctx.scale(1, scaleY);
      ctx.globalAlpha = effectiveAlpha;
      const drawDim = radius * 2 + 4;
      ctx.drawImage(stamp, -drawDim / 2, -drawDim / 2, drawDim, drawDim);
    }

    ctx.restore();
  }
}

/**
 * Interpolates dabs along a stroke segment with configurable spacing, angle-follow-stroke,
 * optional per-end pressure, taper progress, wet paint reservoir, and alphaLock support.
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
  extra?: {
    bgColor?: string;
    alphaLock?: boolean;
    reservoir?: WetMixReservoir;
    progressStart?: number;
    progressEnd?: number;
  },
): void {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const stepPx = Math.max(0.85, (brush.size * Math.max(3, brush.spacing)) / 100);
  const steps = Math.max(1, Math.ceil(dist / stepPx));
  const strokeAngleDeg = computeStrokeAngleDeg(from, to);

  let prevX = from.x;
  let prevY = from.y;
  for (let i = 0; i <= steps; i++) {
    const t = steps === 0 ? 1 : i / steps;
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const interpP = fromPressure + (pressure - fromPressure) * t;
    let taperMult = 1;
    if (
      extra &&
      typeof extra.progressStart === 'number' &&
      typeof extra.progressEnd === 'number' &&
      ((brush.taperStart ?? 0) > 0 || (brush.taperEnd ?? 0) > 0)
    ) {
      const prog = extra.progressStart + (extra.progressEnd - extra.progressStart) * t;
      taperMult = computeTaperMultiplier(prog, brush.taperStart, brush.taperEnd);
    }
    drawBrushDab(ctx, {
      x,
      y,
      fromX: prevX,
      fromY: prevY,
      color,
      bgColor: extra?.bgColor,
      brush,
      mode,
      pressure: interpP,
      strokeAngleDeg,
      taperMult,
      alphaLock: extra?.alphaLock,
      reservoir: extra?.reservoir,
      sampleCanvas,
    });
    prevX = x;
    prevY = y;
  }
}

/**
 * Renders a realistic tapered S-curve stroke preview onto a preview canvas (used in Brush Studio & Brush Inspector).
 */
export function renderBrushStrokePreview(
  canvas: HTMLCanvasElement,
  brush: BrushSettings,
  fgColor: string,
  bgColor = '#111827',
  options?: { darkBg?: boolean; pressureCurve?: boolean },
): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = options?.darkBg === false ? '#f4f4f5' : '#181b20';
  ctx.fillRect(0, 0, w, h);

  const scaledSize = Math.min(h * 0.52, Math.max(4, brush.size * 0.52));
  const previewBrush: BrushSettings = { ...brush, size: scaledSize };
  const reservoir: WetMixReservoir = { r: 0, g: 0, b: 0, initialized: false };

  const count = 34;
  const pts: Array<{ x: number; y: number; pressure: number; u: number }> = [];
  const padX = Math.max(16, scaledSize * 0.7);
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const pressure = options?.pressureCurve !== false ? Math.sin(u * Math.PI) * 0.85 + 0.15 : 1;
    pts.push({
      x: padX + u * (w - padX * 2),
      y: h / 2 + Math.sin(u * Math.PI * 2) * (h * 0.24),
      pressure,
      u,
    });
  }
  for (let i = 1; i < pts.length; i++) {
    drawBrushSegment(
      ctx,
      pts[i - 1],
      pts[i],
      fgColor,
      previewBrush,
      'brush',
      pts[i].pressure,
      pts[i - 1].pressure,
      canvas,
      {
        bgColor,
        reservoir,
        progressStart: pts[i - 1].u,
        progressEnd: pts[i].u,
      },
    );
  }
}

export function getPresetColorHex(rgb: { r: number; g: number; b: number }): string {
  return rgbToHex(rgb.r, rgb.g, rgb.b);
}
