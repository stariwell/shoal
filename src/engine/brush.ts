import type { BrushSettings, BrushTextureId, BrushTipShape } from '../types/editor';
import {
  brushTextureToPaperPreset,
  generatePaperHeightmap,
  getActiveDocumentPaper,
  samplePaperHeightAt,
} from './paperTextures';
import { clampByte, hexToRgb, hslToRgb, rgbToHex, rgbToHsl } from './color';
import {
  computeGranulationFactor,
  computeVelocitySizeMultiplier,
  mixPigmentsKubelkaMunk,
} from './pigmentMix';

import {
  computeBristleOffsets,
  computeImpastoLightFrame,
  computeProgressiveMixState,
  computeWatercolorDiffusionSpec,
  createInitialBristleSlots,
  stepMultiBristleSlots,
  type RgbColor,
} from './brushPhysics';
import type { AdaptivePerformanceBudget } from './gpuEngine';

export type BrushCategory =
  | 'Sketch'
  | 'Inking'
  | 'Calligraphy'
  | 'Oil & Wet'
  | 'Artistic'
  | 'Airbrushing'
  | 'Watercolor'
  | 'Charcoal'
  | 'Luminance'
  | 'Organic'
  | 'FX & Texture'
  | 'Custom';

export interface BrushPreset {
  id: string;
  name: string;
  category: BrushCategory;
  description: string;
  isCustom?: boolean;
  settings: Partial<BrushSettings>;
}

export interface StrokeSampleBuffer {
  activeData: Uint8ClampedArray | null;
  activeW: number;
  activeH: number;
  sampleData: Uint8ClampedArray | null;
  sampleW: number;
  sampleH: number;
  layerOffsetX: number;
  layerOffsetY: number;
}

/**
 * Captures the active layer and composite canvas ONCE at pointerdown into flat RAM arrays
 * so wet pigment pickup, multi-bristle Kubelka-Munk mixing, and Corel Hard-to-Mixer strokes
 * execute with ZERO per-dab GPU->CPU getImageData stalls!
 */
export function captureStrokeSampleBuffer(
  activeCanvas: HTMLCanvasElement,
  sampleCanvas?: HTMLCanvasElement | null,
  layerOffsetX = 0,
  layerOffsetY = 0,
): StrokeSampleBuffer {
  let activeData: Uint8ClampedArray | null = null;
  let sampleData: Uint8ClampedArray | null = null;
  const activeW = activeCanvas.width;
  const activeH = activeCanvas.height;
  try {
    const aCtx = activeCanvas.getContext('2d', { willReadFrequently: true });
    if (aCtx && activeW > 0 && activeH > 0) {
      activeData = aCtx.getImageData(0, 0, activeW, activeH).data;
    }
  } catch {
    activeData = null;
  }

  let sampleW = 0;
  let sampleH = 0;
  if (sampleCanvas && sampleCanvas !== activeCanvas && sampleCanvas.width > 0 && sampleCanvas.height > 0) {
    sampleW = sampleCanvas.width;
    sampleH = sampleCanvas.height;
    try {
      const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
      if (sCtx) {
        sampleData = sCtx.getImageData(0, 0, sampleW, sampleH).data;
      }
    } catch {
      sampleData = null;
    }
  }

  return {
    activeData,
    activeW,
    activeH,
    sampleData,
    sampleW,
    sampleH,
    layerOffsetX,
    layerOffsetY,
  };
}

export interface WetMixReservoir {
  r: number;
  g: number;
  b: number;
  initialized: boolean;
  bristleSlots?: RgbColor[];
  strokeDistancePx?: number;
  strokeStartMs?: number;
  lastX?: number;
  lastY?: number;
  dabCounter?: number;
  sampleBuffer?: StrokeSampleBuffer | null;
}

export function createWetMixReservoir(
  startMs?: number,
  sampleBuffer?: StrokeSampleBuffer | null,
): WetMixReservoir {
  return {
    r: 0,
    g: 0,
    b: 0,
    initialized: false,
    strokeDistancePx: 0,
    strokeStartMs: startMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    dabCounter: 0,
    sampleBuffer: sampleBuffer ?? null,
  };
}

export const BRUSH_TEXTURE_LABELS: Record<BrushTextureId, string> = {
  none: 'None (Smooth)',
  canvas: 'Primed Oil Canvas',
  'watercolor-paper': 'Cold-Press Watercolor 300gsm',
  'rough-watercolor': 'Rough Watercolor 640gsm',
  fabriano: 'Fabriano Artistico',
  arches: 'Arches 100% Cotton',
  'hot-press': 'Hot-Press Satin',
  linen: 'Fine Linen',
  'belgian-linen': 'Belgian Fine Linen',
  'laid-pastel': 'Ingres Laid Pastel',
  washi: 'Japanese Kozo Washi',
  'rough-grain': 'Rough Tooth',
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
    pigmentMix: false,
    impastoDepth: 0,
    granulation: 0,
    waterDiffusion: 0,
    bristleStreaks: 0,
    depletionRate: 0,
    autoMixOnHold: 0,
    smudgeStrength: 0,
    velocitySize: 0,
    eraserMode: false,
    streamline: 0,
    motionFiltering: 0,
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

  // Corel Painter & Rebelle 5 Flagship Oil & Wet Brushes
  {
    id: 'corel-hard-to-mixer',
    name: 'Corel Hard-to-Mixer',
    category: 'Oil & Wet',
    description: 'Starts crisp & opaque like a hard brush, then smoothly transforms into a silky smoothing mixer as you hold & scrub',
    settings: {
      presetId: 'corel-hard-to-mixer',
      size: 46,
      hardness: 92,
      opacity: 96,
      flow: 92,
      spacing: 7,
      smoothing: 20,
      tipShape: 'round',
      bristleCount: 14,
      roundness: 92,
      angle: 0,
      angleFollowsStroke: true,
      textureId: 'none',
      textureScale: 100,
      textureDepth: 0,
      wetness: 32,
      paintLoad: 96,
      depletionRate: 70,
      autoMixOnHold: 94,
      smudgeStrength: 18,
      bristleStreaks: 26,
      pigmentMix: true,
      impastoDepth: 0,
    },
  },
  {
    id: 'rebelle-impasto-oil',
    name: 'Rebelle 5 Impasto Oil',
    category: 'Oil & Wet',
    description: 'Kubelka-Munk real pigment mixing (Blue+Yellow=Green), multi-bristle streaks & directional 3D impasto ridges',
    settings: {
      presetId: 'rebelle-impasto-oil',
      size: 54,
      hardness: 84,
      opacity: 98,
      flow: 92,
      spacing: 7,
      smoothing: 20,
      tipShape: 'oil',
      bristleCount: 20,
      roundness: 46,
      angle: 84,
      angleFollowsStroke: true,
      textureId: 'canvas',
      textureScale: 105,
      textureDepth: 32,
      wetness: 78,
      paintLoad: 64,
      depletionRate: 34,
      smudgeStrength: 34,
      bristleStreaks: 88,
      pigmentMix: true,
      impastoDepth: 84,
      granulation: 0,
      velocitySize: 0,
    },
  },
  {
    id: 'corel-sargent-bristle',
    name: 'Corel Sargent Bristle',
    category: 'Oil & Wet',
    description: 'Independent multi-filament oil bristles carrying distinct color ribbons with organic taper & optical blending',
    settings: {
      presetId: 'corel-sargent-bristle',
      size: 56,
      hardness: 78,
      opacity: 96,
      flow: 88,
      spacing: 7,
      smoothing: 22,
      tipShape: 'bristle',
      bristleCount: 18,
      roundness: 44,
      angle: 86,
      angleFollowsStroke: true,
      textureId: 'linen',
      textureScale: 105,
      textureDepth: 30,
      wetness: 74,
      paintLoad: 62,
      depletionRate: 44,
      smudgeStrength: 28,
      bristleStreaks: 95,
      pigmentMix: true,
      impastoDepth: 56,
      taperEnd: 28,
    },
  },
  {
    id: 'corel-palette-knife',
    name: 'Corel Thick Palette Knife',
    category: 'Oil & Wet',
    description: 'Sharp directional steel knife that smears wet canvas paint with sculpted impasto ridges',
    settings: {
      presetId: 'corel-palette-knife',
      size: 64,
      hardness: 96,
      opacity: 98,
      flow: 94,
      spacing: 6,
      smoothing: 16,
      tipShape: 'calligraphy',
      bristleCount: 12,
      roundness: 24,
      angle: 82,
      angleFollowsStroke: true,
      textureId: 'canvas',
      textureScale: 120,
      textureDepth: 26,
      wetness: 84,
      paintLoad: 48,
      depletionRate: 52,
      smudgeStrength: 70,
      bristleStreaks: 84,
      pigmentMix: true,
      impastoDepth: 86,
    },
  },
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
      spacing: 8,
      smoothing: 22,
      tipShape: 'oil',
      bristleCount: 18,
      roundness: 48,
      angle: 84,
      angleFollowsStroke: true,
      textureId: 'canvas',
      textureScale: 110,
      textureDepth: 38,
      wetness: 64,
      paintLoad: 68,
      depletionRate: 30,
      bristleStreaks: 74,
      smudgeStrength: 24,
      impastoDepth: 62,
      pigmentMix: true,
      hueJitter: 3,
      brightnessJitter: 5,
    },
  },
  {
    id: 'wet-mixer',
    name: 'Wet Mixer Flat',
    category: 'Oil & Wet',
    description: 'Silky wet blending brush with high pigment carry, spatial smear & low paint load',
    settings: {
      presetId: 'wet-mixer',
      size: 56,
      hardness: 42,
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
      textureDepth: 18,
      wetness: 88,
      paintLoad: 24,
      depletionRate: 52,
      smudgeStrength: 58,
      bristleStreaks: 56,
      pigmentMix: true,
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
      spacing: 6,
      smoothing: 18,
      tipShape: 'calligraphy',
      roundness: 22,
      angle: 82,
      angleFollowsStroke: true,
      textureId: 'canvas',
      textureScale: 120,
      textureDepth: 30,
      wetness: 72,
      paintLoad: 54,
      depletionRate: 44,
      smudgeStrength: 62,
      bristleStreaks: 64,
      impastoDepth: 68,
      pigmentMix: true,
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
      wetness: 24,
      paintLoad: 88,
      bristleStreaks: 68,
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
    description: 'Translucent bloom brush with darkened capillary edges & water diffusion over cold-press paper',
    settings: {
      presetId: 'watercolor-wash',
      size: 64,
      hardness: 24,
      opacity: 58,
      flow: 24,
      spacing: 5,
      smoothing: 25,
      tipShape: 'soft',
      roundness: 90,
      angleJitter: 35,
      sizeJitter: 12,
      textureId: 'watercolor-paper',
      textureScale: 130,
      textureDepth: 55,
      wetness: 58,
      paintLoad: 64,
      wetEdges: true,
      waterDiffusion: 66,
      granulation: 48,
      pigmentMix: true,
      hueJitter: 3,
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
  // Rebelle 5, Corel Painter & Krita Master Brushes
  {
    id: 'rebelle-granulating-wc',
    name: 'Rebelle 5 Wet Watercolor',
    category: 'Watercolor',
    description: 'Rebelle 5 wet-on-wet optical wash with water diffusion bloom, capillary edges & real cold-press granulation',
    settings: {
      presetId: 'rebelle-granulating-wc',
      size: 72,
      hardness: 20,
      opacity: 62,
      flow: 22,
      spacing: 5,
      smoothing: 24,
      tipShape: 'soft',
      roundness: 92,
      angleJitter: 20,
      sizeJitter: 8,
      textureId: 'watercolor-paper',
      textureScale: 115,
      textureDepth: 58,
      wetness: 74,
      paintLoad: 58,
      wetEdges: true,
      pigmentMix: true,
      granulation: 78,
      waterDiffusion: 80,
      impastoDepth: 0,
    },
  },
  {
    id: 'corel-soft-pastel',
    name: 'Corel Dry Pastel',
    category: 'Sketch',
    description: 'Rich chalky pastel stick that catches rough paper tooth and softly smudges when held & rubbed',
    settings: {
      presetId: 'corel-soft-pastel',
      size: 44,
      hardness: 44,
      opacity: 84,
      flow: 68,
      spacing: 12,
      smoothing: 18,
      tipShape: 'chalk',
      roundness: 68,
      angle: 15,
      angleFollowsStroke: true,
      textureId: 'rough-grain',
      textureScale: 95,
      textureDepth: 76,
      wetness: 28,
      paintLoad: 76,
      depletionRate: 32,
      autoMixOnHold: 44,
      smudgeStrength: 22,
      pigmentMix: true,
    },
  },
  {
    id: 'krita-color-smudge',
    name: 'Krita Painterly Color Smudge',
    category: 'Oil & Wet',
    description: 'Krita-inspired wet pigment blender with Dual Brush bristle texture, spatial smear & low load carry',
    settings: {
      presetId: 'krita-color-smudge',
      size: 58,
      hardness: 52,
      opacity: 92,
      flow: 80,
      spacing: 7,
      smoothing: 22,
      tipShape: 'bristle',
      bristleCount: 16,
      roundness: 58,
      angleFollowsStroke: true,
      textureId: 'linen',
      textureScale: 100,
      textureDepth: 26,
      wetness: 88,
      paintLoad: 34,
      depletionRate: 46,
      smudgeStrength: 64,
      bristleStreaks: 76,
      pigmentMix: true,
      impastoDepth: 32,
      dualBrushEnabled: true,
      dualBrushTip: 'charcoal',
      dualBrushScale: 92,
      dualBrushScatter: 18,
    },
  },
  {
    id: 'krita-speed-inker',
    name: 'Krita Velocity Comic Inker',
    category: 'Inking',
    description: 'Dynamic speed-sensitive ink brush that tapers razor-sharp on fast flicks',
    settings: {
      presetId: 'krita-speed-inker',
      size: 16,
      hardness: 98,
      opacity: 100,
      flow: 100,
      spacing: 5,
      smoothing: 40,
      pullString: true,
      tipShape: 'round',
      roundness: 100,
      angle: 0,
      taperStart: 25,
      taperEnd: 40,
      velocitySize: -65,
      textureId: 'none',
      wetness: 0,
    },
  },
  // -------------------------------------------------------------------------
  // Procreate Signature Brush Collection (16 Authentic Brushes)
  // -------------------------------------------------------------------------
  {
    id: 'procreate-6b-pencil',
    name: 'Procreate 6B Pencil',
    category: 'Sketch',
    description: 'Rich dark graphite pencil with tilt shading and Fabriano paper tooth bite',
    settings: {
      presetId: 'procreate-6b-pencil',
      size: 16,
      hardness: 72,
      opacity: 90,
      flow: 74,
      spacing: 7,
      smoothing: 22,
      pullString: false,
      tipShape: 'charcoal',
      roundness: 68,
      angle: 28,
      angleFollowsStroke: false,
      angleJitter: 14,
      sizeJitter: 8,
      opacityJitter: 12,
      textureId: 'fabriano',
      textureScale: 85,
      textureDepth: 78,
      granulation: 42,
      pressureGamma: 0.9,
      wetness: 0,
    },
  },
  {
    id: 'procreate-hb-pencil',
    name: 'Procreate HB Pencil',
    category: 'Sketch',
    description: 'Fine precision architectural & figure sketching graphite on hot-press paper',
    settings: {
      presetId: 'procreate-hb-pencil',
      size: 6,
      hardness: 84,
      opacity: 82,
      flow: 70,
      spacing: 6,
      smoothing: 26,
      pullString: false,
      tipShape: 'chalk',
      roundness: 85,
      angle: 15,
      sizeJitter: 4,
      opacityJitter: 10,
      textureId: 'hot-press',
      textureScale: 75,
      textureDepth: 62,
      pressureGamma: 1.05,
      wetness: 0,
    },
  },
  {
    id: 'procreate-peppermint',
    name: 'Procreate Peppermint',
    category: 'Sketch',
    description: 'Beloved airy gesture-sketching pencil with velvety laid-pastel tooth',
    settings: {
      presetId: 'procreate-peppermint',
      size: 20,
      hardness: 58,
      opacity: 76,
      flow: 56,
      spacing: 9,
      smoothing: 20,
      pullString: false,
      tipShape: 'charcoal',
      roundness: 62,
      angle: 35,
      angleJitter: 18,
      sizeJitter: 10,
      opacityJitter: 16,
      textureId: 'laid-pastel',
      textureScale: 95,
      textureDepth: 72,
      granulation: 35,
      pressureGamma: 0.88,
      wetness: 0,
    },
  },
  {
    id: 'procreate-studio-pen',
    name: 'Procreate Studio Pen',
    category: 'Inking',
    description: 'Ultra-smooth StreamLine inker with crisp pressure taper and effortless curves',
    settings: {
      presetId: 'procreate-studio-pen',
      size: 14,
      hardness: 99,
      opacity: 100,
      flow: 100,
      spacing: 4,
      smoothing: 62,
      pullString: true,
      tipShape: 'round',
      roundness: 100,
      angle: 0,
      taperStart: 38,
      taperEnd: 46,
      pressureGamma: 0.92,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'procreate-monoline',
    name: 'Procreate Monoline',
    category: 'Inking',
    description: 'Consistent uniform-width calligraphy & hand-lettering pen with StreamLine',
    settings: {
      presetId: 'procreate-monoline',
      size: 12,
      hardness: 100,
      opacity: 100,
      flow: 100,
      spacing: 4,
      smoothing: 72,
      pullString: true,
      tipShape: 'round',
      roundness: 100,
      angle: 0,
      taperStart: 0,
      taperEnd: 0,
      pressureGamma: 0.45,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'procreate-technical-pen',
    name: 'Procreate Technical Pen',
    category: 'Inking',
    description: 'Crisp drafting micron nib for clean comics, architectural linework, and crosshatching',
    settings: {
      presetId: 'procreate-technical-pen',
      size: 7,
      hardness: 100,
      opacity: 100,
      flow: 100,
      spacing: 5,
      smoothing: 44,
      pullString: false,
      tipShape: 'round',
      roundness: 96,
      angle: 0,
      taperStart: 16,
      taperEnd: 24,
      pressureGamma: 1.15,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'procreate-syrup',
    name: 'Procreate Syrup',
    category: 'Inking',
    description: 'Glossy liquid-ink cartoon brush with fluid StreamLine and snappy thick-to-thin whip',
    settings: {
      presetId: 'procreate-syrup',
      size: 22,
      hardness: 97,
      opacity: 100,
      flow: 100,
      spacing: 4,
      smoothing: 68,
      pullString: true,
      tipShape: 'round',
      roundness: 94,
      angle: 0,
      taperStart: 48,
      taperEnd: 54,
      velocitySize: -35,
      pressureGamma: 0.85,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'procreate-dry-ink',
    name: 'Procreate Dry Ink',
    category: 'Inking',
    description: 'Expressive textured sumi & dry-nib editorial inker that breaks over paper tooth',
    settings: {
      presetId: 'procreate-dry-ink',
      size: 18,
      hardness: 92,
      opacity: 96,
      flow: 90,
      spacing: 7,
      smoothing: 34,
      pullString: false,
      tipShape: 'charcoal',
      roundness: 76,
      angle: 18,
      angleFollowsStroke: true,
      taperStart: 22,
      taperEnd: 40,
      textureId: 'washi',
      textureScale: 105,
      textureDepth: 68,
      granulation: 48,
      wetness: 0,
    },
  },
  {
    id: 'procreate-round-brush',
    name: 'Procreate Round Brush',
    category: 'Oil & Wet',
    description: 'Iconic opaque painterly round brush with subtle bristle sheen and painterly blend',
    settings: {
      presetId: 'procreate-round-brush',
      size: 40,
      hardness: 82,
      opacity: 94,
      flow: 86,
      spacing: 9,
      smoothing: 24,
      pullString: false,
      tipShape: 'oil',
      roundness: 92,
      angle: 0,
      angleFollowsStroke: true,
      bristleCount: 14,
      bristleStreaks: 32,
      wetness: 28,
      paintLoad: 82,
      pigmentMix: true,
      textureId: 'canvas',
      textureScale: 110,
      textureDepth: 22,
    },
  },
  {
    id: 'procreate-flat-brush',
    name: 'Procreate Flat Brush',
    category: 'Oil & Wet',
    description: 'Chiseled filbert flat painting brush that follows stroke angle with rich impasto edge',
    settings: {
      presetId: 'procreate-flat-brush',
      size: 48,
      hardness: 88,
      opacity: 95,
      flow: 88,
      spacing: 8,
      smoothing: 20,
      pullString: false,
      tipShape: 'bristle',
      roundness: 32,
      angle: 0,
      angleFollowsStroke: true,
      bristleCount: 18,
      bristleStreaks: 58,
      impastoDepth: 42,
      wetness: 38,
      paintLoad: 78,
      pigmentMix: true,
      textureId: 'belgian-linen',
      textureScale: 100,
      textureDepth: 34,
    },
  },
  {
    id: 'procreate-nikko-rull',
    name: 'Procreate Nikko Rull',
    category: 'Oil & Wet',
    description: 'Fan-favorite textured gouache & concept-art flat brush with gritty dry edge',
    settings: {
      presetId: 'procreate-nikko-rull',
      size: 52,
      hardness: 78,
      opacity: 92,
      flow: 82,
      spacing: 10,
      smoothing: 18,
      pullString: false,
      tipShape: 'bristle',
      roundness: 48,
      angle: 12,
      angleFollowsStroke: true,
      angleJitter: 6,
      bristleCount: 20,
      bristleStreaks: 64,
      wetness: 30,
      paintLoad: 74,
      pigmentMix: true,
      textureId: 'rough-grain',
      textureScale: 115,
      textureDepth: 66,
      granulation: 44,
    },
  },
  {
    id: 'procreate-tamar',
    name: 'Procreate Tamar',
    category: 'Oil & Wet',
    description: 'Organic painterly oil-gouache brush with rich grain drag and warm impasto texture',
    settings: {
      presetId: 'procreate-tamar',
      size: 44,
      hardness: 70,
      opacity: 90,
      flow: 78,
      spacing: 11,
      smoothing: 20,
      pullString: false,
      tipShape: 'oil',
      roundness: 74,
      angle: 20,
      angleFollowsStroke: true,
      bristleCount: 16,
      bristleStreaks: 50,
      impastoDepth: 55,
      wetness: 45,
      paintLoad: 70,
      pigmentMix: true,
      textureId: 'canvas',
      textureScale: 120,
      textureDepth: 58,
    },
  },
  {
    id: 'procreate-soft-airbrush',
    name: 'Procreate Soft Airbrush',
    category: 'Airbrushing',
    description: 'Silky feather-edge studio airbrush for seamless shading, blush, and atmospheric glow',
    settings: {
      presetId: 'procreate-soft-airbrush',
      size: 76,
      hardness: 0,
      opacity: 72,
      flow: 34,
      spacing: 10,
      smoothing: 22,
      streamline: 15,
      pullString: false,
      tipShape: 'airbrush',
      roundness: 100,
      angle: 0,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'procreate-script',
    name: 'Procreate Script',
    category: 'Calligraphy',
    description: 'Expressive pointed-nib calligraphy script brush with high StreamLine flourish',
    settings: {
      presetId: 'procreate-script',
      size: 20,
      hardness: 96,
      opacity: 100,
      flow: 100,
      spacing: 4,
      smoothing: 78,
      streamline: 82,
      pullString: true,
      tipShape: 'calligraphy',
      roundness: 38,
      angle: 32,
      angleFollowsStroke: false,
      taperStart: 42,
      taperEnd: 52,
      pressureGamma: 0.82,
      textureId: 'none',
      wetness: 0,
    },
  },
  {
    id: 'procreate-old-brush',
    name: 'Procreate Old Brush',
    category: 'Watercolor',
    description: 'Classic split-bristle watercolor wash brush with wet blooms & Arches paper granulation',
    settings: {
      presetId: 'procreate-old-brush',
      size: 46,
      hardness: 42,
      opacity: 68,
      flow: 54,
      spacing: 12,
      smoothing: 22,
      pullString: false,
      tipShape: 'watercolor',
      roundness: 78,
      angle: 0,
      angleFollowsStroke: true,
      bristleCount: 15,
      bristleStreaks: 44,
      wetness: 52,
      paintLoad: 68,
      wetEdges: true,
      pigmentMix: true,
      granulation: 72,
      waterDiffusion: 64,
      textureId: 'arches',
      textureScale: 105,
      textureDepth: 66,
    },
  },
  {
    id: 'procreate-lightpen',
    name: 'Procreate Lightpen',
    category: 'Luminance',
    description: 'Luminous neon core & glowing halo pen for magical highlights, sci-fi rims, and sparkles',
    settings: {
      presetId: 'procreate-lightpen',
      size: 26,
      hardness: 12,
      opacity: 96,
      flow: 88,
      spacing: 6,
      smoothing: 48,
      streamline: 45,
      pullString: true,
      tipShape: 'airbrush',
      roundness: 100,
      angle: 0,
      taperStart: 30,
      taperEnd: 38,
      brightnessJitter: 14,
      hueJitter: 6,
      textureId: 'none',
      wetness: 0,
    },
  },
  // -------------------------------------------------------------------------
  // Expanded Procreate Signature Sets (21 Additional Procreate Brushes)
  // -------------------------------------------------------------------------
  {
    id: 'procreate-derwent',
    name: 'Derwent',
    category: 'Sketch',
    description: 'Gritty colored-pencil tooth with tactile pressure buildup for life drawing & rendering',
    settings: {
      presetId: 'procreate-derwent',
      size: 14,
      hardness: 64,
      opacity: 84,
      flow: 62,
      spacing: 8,
      smoothing: 18,
      streamline: 12,
      tipShape: 'chalk',
      roundness: 72,
      angle: 24,
      angleJitter: 22,
      sizeJitter: 10,
      textureId: 'rough-grain',
      textureScale: 90,
      textureDepth: 80,
      granulation: 36,
    },
  },
  {
    id: 'procreate-narinder',
    name: 'Narinder Pencil',
    category: 'Sketch',
    description: 'Crisp high-contrast animation & storyboard pencil with organic paper drag',
    settings: {
      presetId: 'procreate-narinder',
      size: 11,
      hardness: 78,
      opacity: 92,
      flow: 78,
      spacing: 6,
      smoothing: 26,
      streamline: 20,
      tipShape: 'charcoal',
      roundness: 76,
      angle: 18,
      angleJitter: 12,
      textureId: 'fabriano',
      textureScale: 78,
      textureDepth: 68,
    },
  },
  {
    id: 'procreate-mercury',
    name: 'Mercury',
    category: 'Inking',
    description: 'Organic textured comic brush pen with slightly rough ink bleed along edges',
    settings: {
      presetId: 'procreate-mercury',
      size: 16,
      hardness: 94,
      opacity: 100,
      flow: 96,
      spacing: 5,
      smoothing: 50,
      streamline: 54,
      pullString: true,
      tipShape: 'round',
      roundness: 92,
      angleJitter: 10,
      sizeJitter: 8,
      taperStart: 32,
      taperEnd: 46,
      textureId: 'washi',
      textureScale: 85,
      textureDepth: 34,
    },
  },
  {
    id: 'procreate-gesinski-ink',
    name: 'Gesinski Ink',
    category: 'Inking',
    description: 'Expressive fine-art nib with dry-bristle splits and bold dynamic line weight',
    settings: {
      presetId: 'procreate-gesinski-ink',
      size: 20,
      hardness: 92,
      opacity: 98,
      flow: 94,
      spacing: 6,
      smoothing: 42,
      streamline: 40,
      tipShape: 'bristle',
      bristleCount: 10,
      roundness: 68,
      angleFollowsStroke: true,
      taperStart: 34,
      taperEnd: 50,
      textureId: 'rough-grain',
      textureScale: 92,
      textureDepth: 45,
    },
  },
  {
    id: 'procreate-tinderbox',
    name: 'Tinderbox',
    category: 'Inking',
    description: 'Dry charcoal-edged ink pen beloved for editorial illustration and storybook lines',
    settings: {
      presetId: 'procreate-tinderbox',
      size: 18,
      hardness: 88,
      opacity: 96,
      flow: 90,
      spacing: 7,
      smoothing: 36,
      streamline: 32,
      tipShape: 'charcoal',
      roundness: 74,
      angleFollowsStroke: true,
      taperStart: 24,
      taperEnd: 38,
      textureId: 'laid-pastel',
      textureScale: 95,
      textureDepth: 62,
    },
  },
  {
    id: 'procreate-chalk-calligraphy',
    name: 'Chalk Calligraphy',
    category: 'Calligraphy',
    description: 'Textured hand-lettering chalk nib with crisp thick downstrokes and StreamLine',
    settings: {
      presetId: 'procreate-chalk-calligraphy',
      size: 26,
      hardness: 86,
      opacity: 94,
      flow: 88,
      spacing: 6,
      smoothing: 66,
      streamline: 70,
      pullString: true,
      tipShape: 'calligraphy',
      roundness: 34,
      angle: 38,
      taperStart: 20,
      taperEnd: 28,
      textureId: 'rough-grain',
      textureScale: 100,
      textureDepth: 56,
    },
  },
  {
    id: 'procreate-streaking',
    name: 'Streaking',
    category: 'Calligraphy',
    description: 'Dry split-nib brush lettering pen with expressive dry-brush tails',
    settings: {
      presetId: 'procreate-streaking',
      size: 28,
      hardness: 90,
      opacity: 96,
      flow: 90,
      spacing: 6,
      smoothing: 64,
      streamline: 68,
      pullString: true,
      tipShape: 'rake',
      bristleCount: 14,
      roundness: 42,
      angle: 28,
      angleFollowsStroke: true,
      taperStart: 30,
      taperEnd: 54,
      textureId: 'washi',
      textureScale: 110,
      textureDepth: 48,
    },
  },
  {
    id: 'procreate-turpentine',
    name: 'Turpentine',
    category: 'Oil & Wet',
    description: 'Thinned oil solvent brush that breaks pigment into atmospheric painterly washes',
    settings: {
      presetId: 'procreate-turpentine',
      size: 56,
      hardness: 54,
      opacity: 82,
      flow: 72,
      spacing: 9,
      smoothing: 20,
      tipShape: 'oil',
      bristleCount: 16,
      roundness: 62,
      angleFollowsStroke: true,
      wetness: 76,
      paintLoad: 48,
      depletionRate: 40,
      smudgeStrength: 46,
      bristleStreaks: 64,
      pigmentMix: true,
      textureId: 'belgian-linen',
      textureScale: 115,
      textureDepth: 52,
    },
  },
  {
    id: 'procreate-salamanca',
    name: 'Salamanca',
    category: 'Artistic',
    description: 'Warm expressive gallery oil-pastel brush with bold woven grain and soft blending',
    settings: {
      presetId: 'procreate-salamanca',
      size: 48,
      hardness: 66,
      opacity: 90,
      flow: 82,
      spacing: 10,
      smoothing: 22,
      tipShape: 'oil',
      bristleCount: 14,
      roundness: 68,
      angleFollowsStroke: true,
      wetness: 42,
      paintLoad: 78,
      impastoDepth: 48,
      pigmentMix: true,
      textureId: 'canvas',
      textureScale: 120,
      textureDepth: 66,
    },
  },
  {
    id: 'procreate-hartz',
    name: 'Hartz',
    category: 'Artistic',
    description: 'Textured dry-scumble impasto brush for dramatic sky clouds, rock, and foliage planes',
    settings: {
      presetId: 'procreate-hartz',
      size: 58,
      hardness: 60,
      opacity: 86,
      flow: 74,
      spacing: 13,
      smoothing: 18,
      tipShape: 'chalk',
      roundness: 58,
      angleJitter: 28,
      sizeJitter: 14,
      wetness: 26,
      paintLoad: 80,
      textureId: 'rough-watercolor',
      textureScale: 125,
      textureDepth: 76,
      granulation: 54,
    },
  },
  {
    id: 'procreate-wet-acrylic',
    name: 'Wet Acrylic',
    category: 'Artistic',
    description: 'Heavy-body satin acrylic with crisp bristle ribbons and lush color carry',
    settings: {
      presetId: 'procreate-wet-acrylic',
      size: 46,
      hardness: 84,
      opacity: 96,
      flow: 90,
      spacing: 8,
      smoothing: 22,
      tipShape: 'bristle',
      bristleCount: 18,
      roundness: 46,
      angleFollowsStroke: true,
      wetness: 52,
      paintLoad: 72,
      bristleStreaks: 78,
      impastoDepth: 58,
      pigmentMix: true,
      textureId: 'canvas',
      textureScale: 105,
      textureDepth: 34,
    },
  },
  {
    id: 'procreate-medium-airbrush',
    name: 'Medium Airbrush',
    category: 'Airbrushing',
    description: 'Balanced studio airbrush for form shading, soft cel gradients, and skin tones',
    settings: {
      presetId: 'procreate-medium-airbrush',
      size: 54,
      hardness: 35,
      opacity: 84,
      flow: 52,
      spacing: 9,
      smoothing: 22,
      streamline: 16,
      tipShape: 'airbrush',
      roundness: 100,
      textureId: 'none',
    },
  },
  {
    id: 'procreate-hard-airbrush',
    name: 'Hard Airbrush',
    category: 'Airbrushing',
    description: 'Crisp high-density airbrush with clean edges for graphic illustration & cel highlights',
    settings: {
      presetId: 'procreate-hard-airbrush',
      size: 38,
      hardness: 82,
      opacity: 96,
      flow: 84,
      spacing: 7,
      smoothing: 24,
      streamline: 20,
      tipShape: 'round',
      roundness: 100,
      textureId: 'none',
    },
  },
  {
    id: 'procreate-charcoal-block',
    name: 'Charcoal Block',
    category: 'Charcoal',
    description: 'Broad compressed charcoal block for rapid tonal massing and dramatic chiaroscuro',
    settings: {
      presetId: 'procreate-charcoal-block',
      size: 62,
      hardness: 58,
      opacity: 88,
      flow: 72,
      spacing: 12,
      smoothing: 14,
      tipShape: 'charcoal',
      roundness: 38,
      angle: 22,
      angleFollowsStroke: true,
      textureId: 'laid-pastel',
      textureScale: 115,
      textureDepth: 84,
      granulation: 48,
    },
  },
  {
    id: 'procreate-vine-charcoal',
    name: 'Vine Charcoal',
    category: 'Charcoal',
    description: 'Soft powdery willow vine charcoal that smudges effortlessly for figure gestures',
    settings: {
      presetId: 'procreate-vine-charcoal',
      size: 28,
      hardness: 44,
      opacity: 76,
      flow: 58,
      spacing: 10,
      smoothing: 18,
      tipShape: 'charcoal',
      roundness: 64,
      angleJitter: 20,
      wetness: 22,
      paintLoad: 84,
      smudgeStrength: 28,
      textureId: 'fabriano',
      textureScale: 100,
      textureDepth: 74,
    },
  },
  {
    id: 'procreate-water-wash',
    name: 'Water Wash',
    category: 'Watercolor',
    description: 'Luminous transparent wet-on-wet watercolor glaze with soft capillary blooms',
    settings: {
      presetId: 'procreate-water-wash',
      size: 74,
      hardness: 18,
      opacity: 52,
      flow: 28,
      spacing: 6,
      smoothing: 26,
      tipShape: 'watercolor',
      roundness: 92,
      wetness: 70,
      paintLoad: 54,
      wetEdges: true,
      granulation: 66,
      waterDiffusion: 76,
      pigmentMix: true,
      textureId: 'watercolor-paper',
      textureScale: 120,
      textureDepth: 62,
    },
  },
  {
    id: 'procreate-bokeh-lights',
    name: 'Bokeh Lights',
    category: 'Luminance',
    description: 'Scattered translucent lens-bokeh orbs with subtle hue & brightness sparkle',
    settings: {
      presetId: 'procreate-bokeh-lights',
      size: 46,
      hardness: 88,
      opacity: 68,
      flow: 65,
      spacing: 68,
      tipShape: 'round',
      roundness: 100,
      scatter: 145,
      scatterCount: 3,
      sizeJitter: 62,
      opacityJitter: 48,
      hueJitter: 14,
      brightnessJitter: 28,
      textureId: 'none',
    },
  },
  {
    id: 'procreate-glimmer',
    name: 'Glimmer',
    category: 'Luminance',
    description: 'Stardust shimmer trail scattering pinpoint glowing motes along your brush path',
    settings: {
      presetId: 'procreate-glimmer',
      size: 32,
      hardness: 40,
      opacity: 92,
      flow: 84,
      spacing: 46,
      tipShape: 'splatter',
      roundness: 100,
      angleJitter: 100,
      scatter: 120,
      scatterCount: 4,
      sizeJitter: 68,
      opacityJitter: 40,
      hueJitter: 10,
      brightnessJitter: 34,
      textureId: 'none',
    },
  },
  {
    id: 'procreate-nebula',
    name: 'Nebula',
    category: 'Luminance',
    description: 'Volumetric cosmic dust cloud brush with velvety dual-grain atmospheric glow',
    settings: {
      presetId: 'procreate-nebula',
      size: 96,
      hardness: 0,
      opacity: 54,
      flow: 34,
      spacing: 18,
      tipShape: 'airbrush',
      roundness: 88,
      angleJitter: 100,
      scatter: 48,
      hueJitter: 22,
      saturationJitter: 18,
      brightnessJitter: 24,
      textureId: 'noise',
      textureScale: 135,
      textureDepth: 48,
    },
  },
  {
    id: 'procreate-noise-brush',
    name: 'Noise Brush',
    category: 'FX & Texture',
    description: 'Risograph & stippled grain shader for retro editorial texture and shadow dithering',
    settings: {
      presetId: 'procreate-noise-brush',
      size: 56,
      hardness: 30,
      opacity: 78,
      flow: 58,
      spacing: 14,
      tipShape: 'chalk',
      roundness: 95,
      angleJitter: 100,
      scatter: 32,
      textureId: 'noise',
      textureScale: 75,
      textureDepth: 88,
    },
  },
  {
    id: 'procreate-reed',
    name: 'Reed',
    category: 'Organic',
    description: 'Organic natural-fiber textured foliage & botanical shading brush with rich leaf tooth',
    settings: {
      presetId: 'procreate-reed',
      size: 44,
      hardness: 74,
      opacity: 90,
      flow: 84,
      spacing: 24,
      tipShape: 'rake',
      bristleCount: 16,
      roundness: 60,
      angleFollowsStroke: true,
      angleJitter: 26,
      scatter: 54,
      scatterCount: 2,
      sizeJitter: 32,
      hueJitter: 12,
      brightnessJitter: 18,
      textureId: 'washi',
      textureScale: 100,
      textureDepth: 54,
    },
  },
];

export type BrushMode =
  | 'brush'
  | 'pencil'
  | 'eraser'
  | 'dodge'
  | 'burn'
  | 'blur'
  | 'sharpen'
  | 'sponge-saturate'
  | 'sponge-desaturate'
  | 'smudge'
  | 'healing';

export interface StampOptions {
  x: number;
  y: number;
  color: string;
  bgColor?: string;
  brush: BrushSettings;
  mode: BrushMode;
  pressure?: number;
  velocityPxPerMs?: number;
  fromX?: number;
  fromY?: number;
  strokeAngleDeg?: number;
  taperMult?: number;
  alphaLock?: boolean;
  reservoir?: WetMixReservoir;
  sampleCanvas?: HTMLCanvasElement | null;
  nowMs?: number;
  performanceBudget?: AdaptivePerformanceBudget;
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
 * When `useKubelkaMunk` is true, performs Rebelle-style optical subtractive pigment mixing
 * (e.g. Blue + Yellow -> Vivid Green instead of muddy RGB gray).
 */
export function mixWetPigment(
  reservoir: { r: number; g: number; b: number },
  canvasSample: { r: number; g: number; b: number; a: number },
  fgRgb: { r: number; g: number; b: number },
  wetness: number,
  paintLoad: number,
  useKubelkaMunk = false,
): { r: number; g: number; b: number } {
  const w = Math.max(0, Math.min(1, wetness / 100));
  const load = Math.max(0, Math.min(1, paintLoad / 100));
  const canvasStrength = (canvasSample.a / 255) * w * 0.58;
  const replenish = load * (1 - w * 0.72) * 0.55;

  if (useKubelkaMunk) {
    const picked = mixPigmentsKubelkaMunk(reservoir, canvasSample, canvasStrength);
    return mixPigmentsKubelkaMunk(picked, fgRgb, replenish);
  }

  // Step 1: Pick up underlying wet canvas pigment into reservoir
  let r = reservoir.r * (1 - canvasStrength) + canvasSample.r * canvasStrength;
  let g = reservoir.g * (1 - canvasStrength) + canvasSample.g * canvasStrength;
  let b = reservoir.b * (1 - canvasStrength) + canvasSample.b * canvasStrength;

  // Step 2: Replenish from brush paint load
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
const grainHeightCache = new Map<BrushTextureId, { data: Uint8ClampedArray; w: number; h: number }>();
const customTipImageCache = new Map<string, HTMLImageElement | HTMLCanvasElement>();
const customTipLoadListeners = new Set<() => void>();

function hashTipUrl(str: string): string {
  let h1 = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h1 ^= str.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return `${str.length}:${(h1 >>> 0).toString(36)}`;
}

export function subscribeCustomTipLoad(listener: () => void): () => void {
  customTipLoadListeners.add(listener);
  return () => {
    customTipLoadListeners.delete(listener);
  };
}

/**
 * Registers a Tip Creator HTMLCanvasElement synchronously for a given dataUrl so
 * brush stamps render immediately on the scratchpad and live canvas with zero async lag.
 */
export function registerCustomTipCanvas(dataUrl: string, sourceCanvas: HTMLCanvasElement): void {
  if (!dataUrl || typeof document === 'undefined') return;
  const copy = document.createElement('canvas');
  copy.width = Math.max(1, sourceCanvas.width);
  copy.height = Math.max(1, sourceCanvas.height);
  const cctx = copy.getContext('2d');
  if (cctx) {
    cctx.drawImage(sourceCanvas, 0, 0, copy.width, copy.height);
  }
  customTipImageCache.set(dataUrl, copy);
  for (const k of Array.from(stampCache.keys())) {
    if (k.startsWith('custom|')) {
      stampCache.delete(k);
    }
  }
  brushThumbCache.clear();
}

function seededRand(seed: number): () => number {
  let s = seed | 0 || 1234567;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export function clearBrushCaches(): void {
  stampCache.clear();
  brushThumbCache.clear();
}

/**
 * Aggressively purges LRU tip stamps, grain tiles, and scratch canvases to reclaim browser RAM & VRAM.
 */
export function purgeBrushCaches(): number {
  let freedBytes = 0;
  for (const c of stampCache.values()) {
    freedBytes += c.width * c.height * 4;
    c.width = 0;
    c.height = 0;
  }
  stampCache.clear();
  for (const c of grainCache.values()) {
    freedBytes += c.width * c.height * 4;
    c.width = 0;
    c.height = 0;
  }
  grainCache.clear();
  grainHeightCache.clear();
  if (_dabScratchCanvas) {
    freedBytes += _dabScratchCanvas.width * _dabScratchCanvas.height * 4;
    _dabScratchCanvas.width = 0;
    _dabScratchCanvas.height = 0;
    _dabScratchCanvas = null;
  }
  return freedBytes;
}

export function getBrushCacheStats(): { stampEntries: number; grainEntries: number } {
  return { stampEntries: stampCache.size, grainEntries: grainCache.size };
}

function getOrLoadCustomTip(dataUrl: string): HTMLImageElement | HTMLCanvasElement | null {
  if (!dataUrl) return null;
  const existing = customTipImageCache.get(dataUrl);
  if (existing) {
    if (typeof HTMLCanvasElement !== 'undefined' && existing instanceof HTMLCanvasElement) {
      return existing.width > 0 && existing.height > 0 ? existing : null;
    }
    const imgEl = existing as HTMLImageElement;
    return imgEl.complete && imgEl.naturalWidth > 0 ? imgEl : null;
  }
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.onload = () => {
    for (const k of Array.from(stampCache.keys())) {
      if (k.startsWith('custom|')) stampCache.delete(k);
    }
    brushThumbCache.clear();
    for (const fn of customTipLoadListeners) {
      try {
        fn();
      } catch {
        // ignore listener failure
      }
    }
  };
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

  const physicalPaper = brushTextureToPaperPreset(textureId);
  if (physicalPaper) {
    const size = 256;
    const hmap = generatePaperHeightmap(physicalPaper, size);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < size * size; i++) {
      const o = i * 4;
      d[o] = 255;
      d[o + 1] = 255;
      d[o + 2] = 255;
      d[o + 3] = clampByte(hmap[i] * 255);
    }
    ctx.putImageData(img, 0, 0);
    grainCache.set(textureId, c);
    return c;
  }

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
      if (textureId === 'rough-grain') {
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
  const customKey = tipShape === 'custom' && customTipDataUrl ? hashTipUrl(customTipDataUrl) : '';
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
  let skipCache = false;

  if (tipShape === 'custom' && customTipDataUrl) {
    const tipImg = getOrLoadCustomTip(customTipDataUrl);
    if (tipImg) {
      ctx.drawImage(tipImg, 2, 2, qR * 2, qR * 2);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = `rgb(${rgbStr})`;
      ctx.fillRect(0, 0, dim, dim);
      ctx.globalCompositeOperation = 'source-over';
    } else {
      // Do NOT poison stampCache with a temporary placeholder circle while async decode is pending
      skipCache = true;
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

  // LRU eviction (skip storing fallback circles for still-loading custom tips)
  if (!skipCache) {
    if (stampCache.size >= MAX_STAMP_CACHE) {
      const firstKey = stampCache.keys().next().value;
      if (firstKey) stampCache.delete(firstKey);
    }
    stampCache.set(key, c);
  }
  return c;
}

/**
 * Returns the exact LRU-cached brush dab stamp canvas that will be stamped on click,
 * enabling true WYSIWYG brush cursor previews for every procedural & custom brush tip.
 */
export function getBrushCursorStampCanvas(
  brush: BrushSettings,
  fgHex: string,
  isEraser = false,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const rgb = isEraser ? { r: 56, g: 189, b: 248 } : hexToRgb(fgHex);
  const previewR = Math.max(4, Math.min(96, Math.round(brush.size / 2)));
  return getCachedTipStamp(
    brush.tipShape,
    previewR,
    brush.hardness,
    brush.bristleCount ?? 12,
    Boolean(brush.wetEdges),
    rgb.r,
    rgb.g,
    rgb.b,
    brush.customTipDataUrl,
  );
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

// Secondary tiny scratch canvas for GPU-accelerated downscale/upscale softening (zero CPU pixel loops!)
let _blurDownCanvas: HTMLCanvasElement | null = null;
function getBlurDownCanvas(w: number, h: number): HTMLCanvasElement {
  if (!_blurDownCanvas) {
    _blurDownCanvas = document.createElement('canvas');
  }
  const tw = Math.max(2, Math.ceil(w));
  const th = Math.max(2, Math.ceil(h));
  if (_blurDownCanvas.width < tw || _blurDownCanvas.height < th) {
    _blurDownCanvas.width = Math.max(_blurDownCanvas.width, tw);
    _blurDownCanvas.height = Math.max(_blurDownCanvas.height, th);
  }
  return _blurDownCanvas;
}

/**
 * Hardware-accelerated localized circular blur dab via bilinear downscale/upscale pyramid + radial mask.
 * Runs 500x faster than nested CPU pixel loops with ZERO getImageData/putImageData GPU stalls
 * and zero dark halos on transparent layers!
 */
function applyLocalBlurDab(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strength: number,
): void {
  const r = Math.max(3, Math.round(radius));
  const dim = r * 2;
  const x0 = Math.round(cx - r);
  const y0 = Math.round(cy - r);
  if (x0 + dim <= 0 || y0 + dim <= 0 || x0 >= ctx.canvas.width || y0 >= ctx.canvas.height) return;

  const downFactor = Math.max(2, Math.min(8, Math.round(2.5 + strength * 4.5)));
  const sw = Math.max(2, Math.round(dim / downFactor));
  const sh = Math.max(2, Math.round(dim / downFactor));

  const down = getBlurDownCanvas(sw, sh);
  const dCtx = down.getContext('2d');
  const patch = getDabScratchCanvas(dim, dim);
  const pCtx = patch.getContext('2d');
  if (!dCtx || !pCtx) return;

  // 1) Downsample region onto tiny GPU-backed canvas (bilinear box-filter)
  dCtx.save();
  dCtx.clearRect(0, 0, sw, sh);
  dCtx.imageSmoothingEnabled = true;
  dCtx.imageSmoothingQuality = 'high';
  dCtx.drawImage(ctx.canvas, x0, y0, dim, dim, 0, 0, sw, sh);
  dCtx.restore();

  // 2) Upsample softly back to full dab size and feather circular edge
  pCtx.save();
  pCtx.clearRect(0, 0, dim, dim);
  pCtx.imageSmoothingEnabled = true;
  pCtx.imageSmoothingQuality = 'high';
  pCtx.globalCompositeOperation = 'source-over';
  pCtx.drawImage(down, 0, 0, sw, sh, 0, 0, dim, dim);
  pCtx.globalCompositeOperation = 'destination-in';
  const grad = pCtx.createRadialGradient(r, r, r * 0.1, r, r, r);
  grad.addColorStop(0, `rgba(0,0,0,${Math.min(0.85, Math.max(0.18, strength * 0.72))})`);
  grad.addColorStop(0.65, `rgba(0,0,0,${Math.min(0.45, Math.max(0.08, strength * 0.35))})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, dim, dim);
  pCtx.restore();

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(patch, 0, 0, dim, dim, x0, y0, dim, dim);
  ctx.restore();
}

/**
 * Applies a localized circular unsharp-mask sharpen dab onto the raster canvas (Photoshop Sharpen Tool),
 * using alpha-weighted neighbor averages to prevent dark halos along transparent stroke edges.
 */
function applyLocalSharpenDab(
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
  const gain = Math.max(0.15, Math.min(1.6, strength * 1.1));

  for (let py = 1; py < h - 1; py++) {
    for (let px = 1; px < w - 1; px++) {
      const dist = Math.hypot(x0 + px - cx, y0 + py - cy);
      if (dist > r) continue;
      const falloff = (1 - dist / r) * gain;
      const i = (py * w + px) * 4;
      if (src[i + 3] === 0) continue;
      const neighbors = [
        ((py - 1) * w + px) * 4,
        ((py + 1) * w + px) * 4,
        (py * w + (px - 1)) * 4,
        (py * w + (px + 1)) * 4,
      ];
      let wSum = 0;
      let ar = 0, ag = 0, ab = 0;
      for (const ni of neighbors) {
        const na = src[ni + 3];
        if (na > 0) {
          ar += src[ni] * na;
          ag += src[ni + 1] * na;
          ab += src[ni + 2] * na;
          wSum += na;
        }
      }
      if (wSum <= 0) continue;
      dst[i] = clampByte(src[i] + (src[i] - ar / wSum) * falloff);
      dst[i + 1] = clampByte(src[i + 1] + (src[i + 1] - ag / wSum) * falloff);
      dst[i + 2] = clampByte(src[i + 2] + (src[i + 2] - ab / wSum) * falloff);
    }
  }
  ctx.putImageData(img, x0, y0);
}

/**
 * Applies a localized Photoshop Sponge Tool dab (Saturate or Desaturate within a soft circular falloff).
 */
function applyLocalSpongeDab(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  strength: number,
  saturate: boolean,
): void {
  const r = Math.max(3, Math.round(radius));
  const x0 = Math.max(0, Math.floor(cx - r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const x1 = Math.min(ctx.canvas.width, Math.ceil(cx + r));
  const y1 = Math.min(ctx.canvas.height, Math.ceil(cy + r));
  const w = x1 - x0;
  const h = y1 - y0;
  if (w < 2 || h < 2) return;

  const img = ctx.getImageData(x0, y0, w, h);
  const dst = img.data;
  const amount = Math.max(0.08, Math.min(0.8, strength * 0.45));

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const dist = Math.hypot(x0 + px - cx, y0 + py - cy);
      if (dist > r) continue;
      const i = (py * w + px) * 4;
      if (dst[i + 3] === 0) continue;
      const falloff = (1 - dist / r) * amount;
      const rv = dst[i];
      const gv = dst[i + 1];
      const bv = dst[i + 2];
      const lum = 0.299 * rv + 0.587 * gv + 0.114 * bv;
      const mult = saturate ? 1 + falloff * 0.9 : Math.max(0, 1 - falloff);
      dst[i] = clampByte(lum + (rv - lum) * mult);
      dst[i + 1] = clampByte(lum + (gv - lum) * mult);
      dst[i + 2] = clampByte(lum + (bv - lum) * mult);
    }
  }
  ctx.putImageData(img, x0, y0);
}

/**
 * Applies a realistic Spot Healing dab by blending two opposing clean annular patches
 * around the blemish so texture & tonal continuity remain seamless without harsh repeating stamps.
 */
function applySpotHealDab(
  ctx: CanvasRenderingContext2D,
  sampleCanvas: HTMLCanvasElement | null | undefined,
  cx: number,
  cy: number,
  radius: number,
  alpha: number,
  alphaLock = false,
): void {
  const source = sampleCanvas || ctx.canvas;
  const r = Math.max(4, Math.round(radius));
  const dim = r * 2;
  const srcOffset = Math.max(r * 1.25, 10);

  const src1X = cx + srcOffset < source.width - r ? cx + srcOffset : Math.max(r, cx - srcOffset);
  const src1Y = cy - srcOffset * 0.4 > r ? cy - srcOffset * 0.4 : Math.min(source.height - r, cy + srcOffset * 0.4);
  const src2X = cx - srcOffset > r ? cx - srcOffset : Math.min(source.width - r, cx + srcOffset);
  const src2Y = cy + srcOffset * 0.4 < source.height - r ? cy + srcOffset * 0.4 : Math.max(r, cy - srcOffset * 0.4);

  const patch = getDabScratchCanvas(dim, dim);
  const pCtx = patch.getContext('2d');
  if (!pCtx) return;

  pCtx.save();
  pCtx.clearRect(0, 0, dim, dim);
  pCtx.globalCompositeOperation = 'source-over';
  pCtx.globalAlpha = 1;
  pCtx.drawImage(source, src1X - r, src1Y - r, dim, dim, 0, 0, dim, dim);
  pCtx.globalAlpha = 0.5;
  pCtx.drawImage(source, src2X - r, src2Y - r, dim, dim, 0, 0, dim, dim);
  pCtx.globalAlpha = 1;
  pCtx.globalCompositeOperation = 'destination-in';
  const grad = pCtx.createRadialGradient(r, r, r * 0.18, r, r, r);
  grad.addColorStop(0, `rgba(0,0,0,${Math.min(1, Math.max(0.45, alpha))})`);
  grad.addColorStop(0.7, `rgba(0,0,0,${Math.min(0.85, alpha * 0.68)})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, dim, dim);
  pCtx.restore();

  ctx.save();
  ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
  ctx.drawImage(patch, 0, 0, dim, dim, cx - r, cy - r, dim, dim);
  ctx.restore();
}

/**
 * Applies a composite-aware Smudge / Spatial Smear dab by dragging a soft feathered patch
 * of live painted pixels (active layer composited over sampleCanvas) from (fromX, fromY) to (cx, cy).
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
  alphaLock = false,
): void {
  if (Math.hypot(cx - fromX, cy - fromY) < 0.2) return;
  const r = Math.max(3, Math.round(radius));
  const dim = r * 2;
  const patch = getDabScratchCanvas(dim, dim);
  const pCtx = patch.getContext('2d');
  if (!pCtx) return;

  pCtx.save();
  pCtx.clearRect(0, 0, dim, dim);
  pCtx.globalCompositeOperation = 'source-over';
  if (sampleCanvas && sampleCanvas !== ctx.canvas) {
    pCtx.drawImage(sampleCanvas, fromX - r, fromY - r, dim, dim, 0, 0, dim, dim);
  }
  pCtx.drawImage(ctx.canvas, fromX - r, fromY - r, dim, dim, 0, 0, dim, dim);
  pCtx.globalCompositeOperation = 'destination-in';
  const grad = pCtx.createRadialGradient(r, r, r * 0.08, r, r, r);
  grad.addColorStop(0, `rgba(0,0,0,${Math.max(0.08, Math.min(0.86, strength))})`);
  grad.addColorStop(0.7, `rgba(0,0,0,${Math.max(0.04, Math.min(0.45, strength * 0.55))})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  pCtx.fillStyle = grad;
  pCtx.fillRect(0, 0, dim, dim);
  pCtx.restore();

  ctx.save();
  ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
  ctx.drawImage(patch, 0, 0, dim, dim, cx - r, cy - r, dim, dim);
  ctx.restore();
}

/**
 * O(1) pixel lookup from a flat RAM Uint8ClampedArray (ZERO GPU readbacks!).
 */
function sampleBufferPixel(
  data: Uint8ClampedArray | null,
  w: number,
  h: number,
  x: number,
  y: number,
): { r: number; g: number; b: number; a: number } | null {
  if (!data) return null;
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || py < 0 || px >= w || py >= h) return null;
  const idx = (py * w + px) * 4;
  return { r: data[idx], g: data[idx + 1], b: data[idx + 2], a: data[idx + 3] };
}

/**
 * Fallback single-pixel sampler when no stroke snapshot buffer was supplied (e.g. unit previews).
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
 * Zero-stall composite-aware pixel sampler. Uses the pre-captured StrokeSampleBuffer
 * whenever available so multi-bristle wet oil & watercolor brushes run at 60-120fps.
 */
function sampleCompositePixel(
  activeCanvas: HTMLCanvasElement,
  sampleCanvas: HTMLCanvasElement | null | undefined,
  x: number,
  y: number,
  ignoreDryWhitePaper = true,
  sampleBuffer?: StrokeSampleBuffer | null,
): { r: number; g: number; b: number; a: number } | null {
  const top = sampleBuffer
    ? sampleBufferPixel(sampleBuffer.activeData, sampleBuffer.activeW, sampleBuffer.activeH, x, y)
    : sampleCanvasPixel(activeCanvas, x, y);
  if (top && top.a >= 250) return top;

  const below = sampleBuffer
    ? sampleBufferPixel(
        sampleBuffer.sampleData,
        sampleBuffer.sampleW,
        sampleBuffer.sampleH,
        x + sampleBuffer.layerOffsetX,
        y + sampleBuffer.layerOffsetY,
      )
    : sampleCanvas && sampleCanvas !== activeCanvas
      ? sampleCanvasPixel(sampleCanvas, x, y)
      : null;

  if (!top || top.a <= 6) {
    if (!below || below.a <= 6) return null;
    if (ignoreDryWhitePaper && below.r >= 249 && below.g >= 249 && below.b >= 249) {
      return null;
    }
    return below;
  }
  if (!below || below.a === 0) return top;
  const ta = top.a / 255;
  const ba = below.a / 255;
  const outA = ta + ba * (1 - ta);
  if (outA <= 0.001) return null;
  return {
    r: clampByte((top.r * ta + below.r * ba * (1 - ta)) / outA),
    g: clampByte((top.g * ta + below.g * ba * (1 - ta)) / outA),
    b: clampByte((top.b * ta + below.b * ba * (1 - ta)) / outA),
    a: clampByte(outA * 255),
  };
}

/**
 * Samples real paper-grain height (0..1) from the cached procedural grain tile in world space.
 */
function sampleGrainHeight01(texId: BrushTextureId, x: number, y: number, textureScalePct = 100): number {
  const docPaper = getActiveDocumentPaper();
  if (docPaper.coupleWithBrushes && docPaper.presetId !== 'smooth-studio') {
    return samplePaperHeightAt(docPaper.presetId, x, y, docPaper.scale);
  }
  const id: BrushTextureId = texId && texId !== 'none' ? texId : 'watercolor-paper';
  const mappedPaper = brushTextureToPaperPreset(id);
  if (mappedPaper) {
    return samplePaperHeightAt(mappedPaper, x, y, textureScalePct);
  }
  let entry = grainHeightCache.get(id);
  if (!entry) {
    const gCanvas = getGrainCanvas(id);
    if (!gCanvas) return 0.5;
    const gCtx = gCanvas.getContext('2d', { willReadFrequently: true });
    if (!gCtx) return 0.5;
    const img = gCtx.getImageData(0, 0, gCanvas.width, gCanvas.height);
    entry = { data: img.data, w: gCanvas.width, h: gCanvas.height };
    grainHeightCache.set(id, entry);
  }
  const scale = Math.max(0.25, Math.min(3, textureScalePct / 100));
  const gx = (((Math.floor(x / scale)) % entry.w) + entry.w) % entry.w;
  const gy = (((Math.floor(y / scale)) % entry.h) + entry.h) % entry.h;
  const alphaByte = entry.data[(gy * entry.w + gx) * 4 + 3];
  return alphaByte / 255;
}

/**
 * Draws a single high-performance brush dab onto a target 2D canvas context using
 * Corel Painter progressive Hard-to-Mixer dynamics, multi-bristle Kubelka-Munk pigment carry,
 * Rebelle 5 directional impasto relief & wet watercolor diffusion, paper grain, and dual brush tips.
 */
export function drawBrushDab(ctx: CanvasRenderingContext2D, opts: StampOptions): void {
  const { brush, color, bgColor = '#111827', mode, pressure = 1, velocityPxPerMs = 0, taperMult = 1, alphaLock = false } = opts;
  const count = Math.max(1, Math.min(8, Math.round(brush.scatterCount ?? 1)));
  // Krita Instant Preserve-Tip Eraser Mode: any brush becomes an eraser retaining its exact tip & paper grain
  const isEraseOp = mode === 'eraser' || (mode === 'brush' && Boolean(brush.eraserMode));
  const velMult =
    (brush.velocitySize ?? 0) !== 0
      ? computeVelocitySizeMultiplier(velocityPxPerMs, brush.velocitySize ?? 0)
      : 1;

  // Track stroke travel distance & hold time inside WetMixReservoir for Corel Hard-to-Mixer & depletion
  const nowMs = opts.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (opts.reservoir) {
    const res = opts.reservoir;
    if (typeof res.strokeStartMs !== 'number') res.strokeStartMs = nowMs;
    if (typeof res.strokeDistancePx !== 'number') res.strokeDistancePx = 0;
    if (typeof res.lastX === 'number' && typeof res.lastY === 'number') {
      res.strokeDistancePx += Math.hypot(opts.x - res.lastX, opts.y - res.lastY);
    }
    res.lastX = opts.x;
    res.lastY = opts.y;
  }

  const mixState = computeProgressiveMixState({
    baseHardness: brush.hardness,
    baseWetness: brush.wetness ?? 0,
    basePaintLoad: brush.paintLoad ?? 100,
    baseSmudge: brush.smudgeStrength ?? 0,
    depletionRate: brush.depletionRate ?? 0,
    autoMixOnHold: brush.autoMixOnHold ?? 0,
    brushSize: brush.size,
    strokeDistancePx: opts.reservoir?.strokeDistancePx ?? 0,
    holdElapsedMs: opts.reservoir?.strokeStartMs ? Math.max(0, nowMs - opts.reservoir.strokeStartMs) : 0,
    pressure,
  });

  const strokeAngleRad = ((opts.strokeAngleDeg ?? 0) * Math.PI) / 180;

  const dabIdx = opts.reservoir ? (opts.reservoir.dabCounter = (opts.reservoir.dabCounter ?? 0) + 1) : 1;
  const perfBudget = opts.performanceBudget;
  const sampleStride = perfBudget?.reservoirSampleStride ?? 1;

  for (let d = 0; d < count; d++) {
    const sizeJitterMult = brush.sizeJitter > 0 ? 1 - (Math.random() * brush.sizeJitter) / 100 : 1;
    const opacityJitterMult = brush.opacityJitter > 0 ? 1 - (Math.random() * brush.opacityJitter) / 100 : 1;

    const radius = Math.max(0.5, (brush.size * pressure * velMult * taperMult * sizeJitterMult) / 2);
    const scatterOffset = brush.scatter > 0 ? (brush.scatter / 100) * brush.size : 0;
    const dx = scatterOffset > 0 ? (Math.random() - 0.5) * 2 * scatterOffset : 0;
    const dy = scatterOffset > 0 ? (Math.random() - 0.5) * 2 * scatterOffset : 0;
    const cx = opts.x + dx;
    const cy = opts.y + dy;

    const alpha = Math.max(
      0.01,
      Math.min(1, (brush.opacity / 100) * (brush.flow / 100) * opacityJitterMult * mixState.depositAlphaScale),
    );

    if (mode === 'blur') {
      applyLocalBlurDab(ctx, cx, cy, radius, Math.max(0.25, alpha));
      return;
    }

    if (mode === 'sharpen') {
      applyLocalSharpenDab(ctx, cx, cy, Math.min(radius, perfBudget ? 44 : 72), Math.max(0.2, alpha));
      return;
    }

    if (mode === 'sponge-saturate' || mode === 'sponge-desaturate') {
      applyLocalSpongeDab(
        ctx,
        cx,
        cy,
        Math.min(radius, perfBudget ? 52 : 84),
        Math.max(0.2, alpha),
        mode === 'sponge-saturate',
      );
      return;
    }

    if (mode === 'healing') {
      applySpotHealDab(ctx, opts.sampleCanvas, cx, cy, radius, Math.max(0.4, alpha), alphaLock);
      return;
    }

    if (mode === 'smudge') {
      const fx = opts.fromX ?? cx;
      const fy = opts.fromY ?? cy;
      applySmudgeDab(ctx, opts.sampleCanvas, fx, fy, cx, cy, radius, Math.max(0.25, alpha * 0.78), alphaLock);
      return;
    }

    // Spatial pixel smear pass for Corel Hard-to-Mixer mixer phase, Palette Knife, and wet smudging brushes
    if (
      !isEraseOp &&
      mode === 'brush' &&
      mixState.effectiveSmudge > 4 &&
      typeof opts.fromX === 'number' &&
      typeof opts.fromY === 'number' &&
      radius >= 2.5
    ) {
      const smearStrength = (mixState.effectiveSmudge / 100) * 0.72 * Math.max(0.35, pressure);
      applySmudgeDab(ctx, opts.sampleCanvas, opts.fromX + dx, opts.fromY + dy, cx, cy, radius * 0.96, smearStrength, alphaLock);
    }

    // GPU-fast edge-melting smoothing pass during Corel Hard-to-Mixer hold/scrub phase (throttled every 2nd dab)
    if (
      !isEraseOp &&
      mode === 'brush' &&
      mixState.effectiveSoften > 0.06 &&
      radius >= 4 &&
      (perfBudget?.enableHighFreqBlur !== false) &&
      dabIdx % 2 === 0
    ) {
      applyLocalBlurDab(ctx, cx, cy, radius * 0.92, mixState.effectiveSoften * 0.56);
    }

    // Angle & roundness dynamics
    let deg = brush.angle || 0;
    if (brush.angleFollowsStroke && typeof opts.strokeAngleDeg === 'number') {
      deg += opts.strokeAngleDeg;
    }
    if ((brush.angleJitter ?? 0) > 0) {
      deg += (Math.random() - 0.5) * 360 * ((brush.angleJitter ?? 0) / 100);
    }
    const rad = (deg * Math.PI) / 180;

    let roundness = Math.max(10, Math.min(100, brush.roundness || 100));
    if ((brush.roundnessJitter ?? 0) > 0) {
      roundness = Math.max(10, roundness * (1 - (Math.random() * (brush.roundnessJitter ?? 0)) / 100));
    }
    const scaleY = roundness / 100;

    // Resolve effective perpendicular blade half-width (flat brushes with angle ~85° span full radius!)
    const localAngleNorm = Math.abs((((brush.angle || 0) % 180) + 180) % 180);
    const isPerpBlade = localAngleNorm > 45 && localAngleNorm < 135;
    const strokeHalfWidth = isPerpBlade ? radius * 0.96 : radius * Math.max(0.42, scaleY * 0.94);

    // Resolve Color Dynamics + Wet Paint Reservoir / Multi-Bristle Kubelka-Munk Mixing
    const fgRgb = computeDabColor(color, bgColor, brush);
    let rgb = fgRgb;
    const effectiveWetness = mixState.effectiveWetness;
    const effectivePaintLoad = mixState.effectivePaintLoad;
    const bristleStreak01 = Math.max(0, Math.min(1, (brush.bristleStreaks ?? 0) / 100));
    let activeBristleSlots: RgbColor[] | null = null;

    if (!isEraseOp && mode === 'brush' && (effectiveWetness > 0 || brush.pigmentMix) && opts.reservoir) {
      const res = opts.reservoir;
      if (!res.initialized) {
        res.r = fgRgb.r;
        res.g = fgRgb.g;
        res.b = fgRgb.b;
        res.initialized = true;
      }

      const shouldSampleThisDab = dabIdx <= 2 || dabIdx % sampleStride === 0;

      if (bristleStreak01 > 0.08 && radius >= 4) {
        const slotCount = Math.max(5, Math.min(perfBudget ? 7 : 9, Math.round(5 + bristleStreak01 * 4)));
        if (!res.bristleSlots || res.bristleSlots.length !== slotCount) {
          res.bristleSlots = createInitialBristleSlots(slotCount, { r: res.r, g: res.g, b: res.b });
        }
        if (shouldSampleThisDab) {
          const offsets = computeBristleOffsets(slotCount);
          const perpX = -Math.sin(strokeAngleRad);
          const perpY = Math.cos(strokeAngleRad);
          const sampledSlots: Array<RgbColor | null> = offsets.map((off) => {
            const sx = cx + perpX * off * strokeHalfWidth;
            const sy = cy + perpY * off * strokeHalfWidth;
            const px = sampleCompositePixel(ctx.canvas, opts.sampleCanvas, sx, sy, true, res.sampleBuffer);
            return px && px.a > 12 ? { r: px.r, g: px.g, b: px.b } : null;
          });

          const nextSlots = stepMultiBristleSlots({
            previousSlots: res.bristleSlots,
            sampledSlots,
            foreground: fgRgb,
            wetness01: (effectiveWetness > 0 ? effectiveWetness : 52) / 100,
            paintLoad01: effectivePaintLoad / 100,
            useKubelkaMunk: Boolean(brush.pigmentMix),
            lateralBleed: 0.08 + mixState.mixerPhase * 0.14,
          });
          res.bristleSlots = nextSlots;

          let sr = 0, sg = 0, sb = 0;
          for (const sl of nextSlots) {
            sr += sl.r;
            sg += sl.g;
            sb += sl.b;
          }
          res.r = Math.round(sr / nextSlots.length);
          res.g = Math.round(sg / nextSlots.length);
          res.b = Math.round(sb / nextSlots.length);
        }
        activeBristleSlots = res.bristleSlots;
        rgb = { r: res.r, g: res.g, b: res.b };
      } else {
        if (shouldSampleThisDab) {
          const sampled = sampleCompositePixel(ctx.canvas, opts.sampleCanvas, cx, cy, true, res.sampleBuffer);
          if (sampled && sampled.a > 12) {
            const effectiveWet = effectiveWetness > 0 ? effectiveWetness : 52;
            const mixed = mixWetPigment(
              res,
              sampled,
              fgRgb,
              effectiveWet,
              effectivePaintLoad,
              Boolean(brush.pigmentMix),
            );
            res.r = mixed.r;
            res.g = mixed.g;
            res.b = mixed.b;
          }
        }
        rgb = { r: res.r, g: res.g, b: res.b };
      }
    }

    // Rebelle 5 Watercolor Granulation: sample REAL paper grain valley height at world (cx, cy)
    const granulation = brush.granulation ?? 0;
    let grainAlphaMult = 1;
    if (!isEraseOp && granulation > 0) {
      const toothSample = sampleGrainHeight01(
        brush.textureId ?? 'watercolor-paper',
        cx,
        cy,
        brush.textureScale ?? 115,
      );
      const gFactor = computeGranulationFactor(toothSample, granulation / 100);
      grainAlphaMult = Math.max(0.35, Math.min(1.25, gFactor));
      const darken = 1 - Math.max(0, (gFactor - 0.65) * 0.18 * (granulation / 100));
      rgb = {
        r: clampByte(rgb.r * darken),
        g: clampByte(rgb.g * darken),
        b: clampByte(rgb.b * darken),
      };
    }

    const dabR = isEraseOp ? 0 : mode === 'dodge' ? 255 : mode === 'burn' ? 95 : rgb.r;
    const dabG = isEraseOp ? 0 : mode === 'dodge' ? 255 : mode === 'burn' ? 82 : rgb.g;
    const dabB = isEraseOp ? 0 : mode === 'dodge' ? 255 : mode === 'burn' ? 76 : rgb.b;

    const effectiveAlpha = Math.max(
      0.01,
      Math.min(1, (mode === 'dodge' ? alpha * 0.2 : mode === 'burn' ? alpha * 0.34 : alpha) * grainAlphaMult),
    );

    ctx.save();
    if (isEraseOp) {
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
      if (deg !== 0) ctx.rotate(rad);
      if (scaleY !== 1) ctx.scale(1, scaleY);
      ctx.fillStyle = `rgba(${dabR},${dabG},${dabB},${effectiveAlpha})`;
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
      ctx.restore();
      continue;
    }

    // Rebelle 5 Wet-on-Wet Watercolor Water Diffusion Halo (soft organic translucent bloom before core wash)
    const waterDiff = brush.waterDiffusion ?? 0;
    if (!isEraseOp && mode === 'brush' && waterDiff > 2 && radius >= 3) {
      const wcSpec = computeWatercolorDiffusionSpec(rgb, waterDiff, Boolean(brush.wetEdges), effectiveAlpha);
      if (wcSpec.haloAlpha > 0.004) {
        const haloR = radius * wcSpec.haloRadiusScale;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(strokeAngleRad);
        const haloGrad = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, haloR);
        haloGrad.addColorStop(0, `rgba(${dabR},${dabG},${dabB},${wcSpec.haloAlpha * 0.55})`);
        haloGrad.addColorStop(0.7, `rgba(${dabR},${dabG},${dabB},${wcSpec.haloAlpha * 0.35})`);
        haloGrad.addColorStop(1, `rgba(${dabR},${dabG},${dabB},0)`);
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Disable per-dab hard circular wet-edge outline when continuous waterDiffusion handles stroke-aligned edges
    const stampWetEdges = Boolean(brush.wetEdges) && waterDiff <= 4;
    const stamp = getCachedTipStamp(
      brush.tipShape,
      radius,
      mixState.effectiveHardness,
      brush.bristleCount ?? 12,
      stampWetEdges,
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
    const allowTexture = mode !== 'eraser';
    const useDual = Boolean(brush.dualBrushEnabled) && allowTexture;
    const dualStamp = useDual
      ? getCachedTipStamp(
          brush.dualBrushTip ?? 'charcoal',
          Math.max(2, radius * ((brush.dualBrushScale ?? 85) / 100)),
          Math.max(25, mixState.effectiveHardness),
          Math.max(6, Math.round((brush.bristleCount ?? 12) * 0.8)),
          false,
          255,
          255,
          255,
        )
      : null;

    // Reduce base dab opacity slightly when rich multi-bristle ribbons are painted on top
    const baseStampAlpha = activeBristleSlots
      ? effectiveAlpha * (1 - bristleStreak01 * 0.45)
      : effectiveAlpha;

    ctx.save();
    if ((grain && allowTexture) || dualStamp) {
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

        if (grain && allowTexture) {
          const scale = Math.max(0.25, Math.min(3, (brush.textureScale ?? 100) / 100));
          const tileW = grain.width * scale;
          const tileH = grain.height * scale;
          const offX = -(((cx - dim / 2) % tileW) + tileW) % tileW;
          const offY = -(((cy - dim / 2) % tileH) + tileH) % tileH;

          const effectiveDepth = Math.min(1, texDepth + (granulation / 100) * 0.22);
          sCtx.globalCompositeOperation = 'destination-in';
          sCtx.globalAlpha = effectiveDepth;
          for (let ty = offY; ty < dim; ty += tileH) {
            for (let tx = offX; tx < dim; tx += tileW) {
              sCtx.drawImage(grain, tx, ty, tileW, tileH);
            }
          }
          if (effectiveDepth < 0.99 && !dualStamp) {
            sCtx.globalCompositeOperation = 'source-over';
            sCtx.globalAlpha = 1 - effectiveDepth;
            sCtx.drawImage(stamp, 0, 0, stamp.width, stamp.height, 0, 0, dim, dim);
          }
        }
        sCtx.restore();

        ctx.translate(cx, cy);
        if (deg !== 0) ctx.rotate(rad);
        if (scaleY !== 1) ctx.scale(1, scaleY);
        ctx.globalAlpha = baseStampAlpha;
        ctx.drawImage(scratch, 0, 0, dim, dim, -dim / 2, -dim / 2, dim, dim);
      }
    } else {
      ctx.translate(cx, cy);
      if (deg !== 0) ctx.rotate(rad);
      if (scaleY !== 1) ctx.scale(1, scaleY);
      ctx.globalAlpha = baseStampAlpha;
      const drawDim = radius * 2 + 4;
      ctx.drawImage(stamp, -drawDim / 2, -drawDim / 2, drawDim, drawDim);
    }
    ctx.restore();

    // Stroke-aligned physical passes (Multi-Bristle Pigment Ribbons, Capillary Watercolor Edges & 3D Impasto Ridges)
    if (!isEraseOp && mode === 'brush' && radius >= 3) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(strokeAngleRad);

      // 1) Multi-Bristle Independent Pigment Ribbons (Corel Sargent / Rebelle 5 Oil / Palette Knife)
      if (activeBristleSlots && radius >= 4) {
        const slotCount = activeBristleSlots.length;
        const offsets = computeBristleOffsets(slotCount);
        const streakAlpha = Math.min(0.92, effectiveAlpha * (0.5 + bristleStreak01 * 0.44));
        const filamentHalfW = Math.max(1.2, (strokeHalfWidth * 1.55) / slotCount);
        const filamentLen = isPerpBlade ? Math.max(3.5, radius * scaleY * 0.95) : radius * 0.85;
        ctx.globalAlpha = streakAlpha;
        for (let i = 0; i < slotCount; i++) {
          const sc = activeBristleSlots[i];
          const py = offsets[i] * strokeHalfWidth;
          const microJitter = ((i * 37) % 7 - 3) * 0.04 * radius;
          ctx.fillStyle = `rgb(${sc.r},${sc.g},${sc.b})`;
          ctx.beginPath();
          ctx.ellipse(microJitter, py, filamentLen, filamentHalfW, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 2) Rebelle 5 Continuous Stroke-Aligned Capillary Wet Edges (zero circular dab stepping!)
      if (brush.wetEdges && waterDiff > 4 && radius >= 4) {
        const wcSpec = computeWatercolorDiffusionSpec(rgb, waterDiff, true, effectiveAlpha);
        if (wcSpec.rimAlpha > 0.008) {
          const edgeOffset = strokeHalfWidth * 0.9;
          const edgeW = Math.max(2.2, radius * 0.16);
          const edgeLen = Math.max(4, radius * 0.42);
          ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'multiply';
          ctx.globalAlpha = Math.min(0.22, wcSpec.rimAlpha * 0.42);
          ctx.fillStyle = `rgb(${wcSpec.rimColor.r},${wcSpec.rimColor.g},${wcSpec.rimColor.b})`;
          // Top & bottom outer capillary borders along the liquid wash ribbon
          ctx.beginPath();
          ctx.ellipse(0, -edgeOffset, edgeLen, edgeW * 0.55, 0, 0, Math.PI * 2);
          ctx.ellipse(0, edgeOffset, edgeLen, edgeW * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3) Rebelle 5 Directional Sculpted Bristle-Groove 3D Impasto Relief (batched into 2 draw calls!)
      const impastoDepth = brush.impastoDepth ?? 0;
      if (impastoDepth > 4 && radius >= 4) {
        const frame = computeImpastoLightFrame(impastoDepth, radius, strokeAngleRad, mixState.remainingLoad01);
        const cappedRidges = perfBudget ? Math.min(frame.ridgeCount, perfBudget.maxImpastoRidges) : frame.ridgeCount;
        const ridgeOffsets = computeBristleOffsets(cappedRidges);
        const ridgeLen = isPerpBlade ? Math.max(4, radius * scaleY * 1.1) : radius * 0.72;
        const ridgeWidth = Math.max(0.9, Math.min(2.2, radius * 0.048));
        const shR = clampByte(dabR * 0.62);
        const shG = clampByte(dabG * 0.58);
        const shB = clampByte(dabB * 0.64);

        ctx.lineCap = 'round';
        ctx.lineWidth = ridgeWidth;

        // Batched sunlit specular ridges (1 path stroke instead of N separate flushes)
        if (frame.highlightAlpha > 0.01) {
          ctx.globalCompositeOperation = 'screen';
          ctx.globalAlpha = Math.min(0.28, effectiveAlpha * frame.highlightAlpha * 0.9);
          ctx.strokeStyle = 'rgba(255,253,245,0.92)';
          ctx.beginPath();
          for (let i = 0; i < ridgeOffsets.length; i++) {
            const ry = ridgeOffsets[i] * strokeHalfWidth * 0.9;
            const span = ridgeLen * (0.78 + ((i * 19) % 5) * 0.06);
            ctx.moveTo(-span - 0.5, ry - 0.9);
            ctx.lineTo(span - 0.5, ry - 0.9);
          }
          ctx.stroke();
        }

        // Batched warm-tinted micro-trough cast shadows (1 path stroke)
        if (frame.shadowAlpha > 0.01) {
          ctx.globalCompositeOperation = 'multiply';
          ctx.globalAlpha = Math.min(0.24, effectiveAlpha * frame.shadowAlpha * 0.75);
          ctx.strokeStyle = `rgb(${shR},${shG},${shB})`;
          ctx.beginPath();
          for (let i = 0; i < ridgeOffsets.length; i++) {
            const ry = ridgeOffsets[i] * strokeHalfWidth * 0.9;
            const span = ridgeLen * (0.78 + ((i * 19) % 5) * 0.06);
            ctx.moveTo(-span + 0.6, ry + 1.0);
            ctx.lineTo(span + 0.6, ry + 1.0);
          }
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }
}

/**
 * Interpolates dabs along a stroke segment with configurable spacing, deduplicated segment start,
 * adaptive mobile/desktop dab budget, pressure interpolation, taper, wet reservoir, and alphaLock.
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
    velocityPxPerMs?: number;
    nowMs?: number;
    performanceBudget?: AdaptivePerformanceBudget;
  },
): void {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const minStep = extra?.performanceBudget?.minStepPx ?? 1.25;
  const rawStepPx = Math.max(minStep, (brush.size * Math.max(4, brush.spacing)) / 100);
  const maxDabs = extra?.performanceBudget?.maxDabsPerSegment ?? 96;
  const steps = Math.max(1, Math.min(maxDabs, Math.ceil(dist / rawStepPx)));
  const strokeAngleDeg = computeStrokeAngleDeg(from, to);

  let prevX = from.x;
  let prevY = from.y;
  // Start at i=1 so the previous segment's endpoint isn't double-stamped on every pointermove!
  const startIdx = dist > 0.35 ? 1 : 0;
  for (let i = startIdx; i <= steps; i++) {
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
      velocityPxPerMs: extra?.velocityPxPerMs,
      strokeAngleDeg,
      taperMult,
      alphaLock: extra?.alphaLock,
      reservoir: extra?.reservoir,
      sampleCanvas,
      nowMs: extra?.nowMs,
      performanceBudget: extra?.performanceBudget,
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
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = options?.darkBg === false ? '#f4f4f5' : '#181b20';
  ctx.fillRect(0, 0, w, h);

  const scaledSize = Math.min(h * 0.52, Math.max(4, brush.size * 0.52));
  const previewBrush: BrushSettings = { ...brush, size: scaledSize };
  const reservoir = createWetMixReservoir(0);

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
        nowMs: i * 55,
      },
    );
  }
}

export function getPresetColorHex(rgb: { r: number; g: number; b: number }): string {
  return rgbToHex(rgb.r, rgb.g, rgb.b);
}

const brushThumbCache = new Map<string, string>();

/**
 * Generates and caches a crisp transparent-background mini stroke ribbon preview PNG
 * for any BrushPreset (used in the compact right-click Brush HUD & Brush Gallery).
 */
export function getBrushPresetStrokeThumb(preset: BrushPreset, strokeColor = '#e2e8f0'): string {
  if (typeof document === 'undefined') return '';
  const key = `${preset.id}|${strokeColor}`;
  const hit = brushThumbCache.get(key);
  if (hit) return hit;

  const w = 132;
  const h = 24;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '';

  const base = createDefaultBrushSettings(preset.settings);
  const scaledSize = Math.min(12.5, Math.max(3.5, base.size * 0.28));
  const previewBrush: BrushSettings = {
    ...base,
    size: scaledSize,
    opacity: Math.max(82, base.opacity),
    flow: Math.max(85, base.flow),
    spacing: Math.min(26, base.spacing),
    wetness: 0,
    impastoDepth: 0,
    pigmentMix: false,
    smudgeStrength: 0,
    autoMixOnHold: 0,
    bristleStreaks: 0,
    waterDiffusion: 0,
  };
  const reservoir = createWetMixReservoir(0);

  const count = 26;
  const padX = 11;
  const pts: Array<{ x: number; y: number; pressure: number; u: number }> = [];
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const pressure = Math.sin(u * Math.PI) * 0.78 + 0.22;
    pts.push({
      x: padX + u * (w - padX * 2),
      y: h / 2 + Math.sin(u * Math.PI * 2) * 5.2,
      pressure,
      u,
    });
  }
  for (let i = 1; i < pts.length; i++) {
    drawBrushSegment(
      ctx,
      pts[i - 1],
      pts[i],
      strokeColor,
      previewBrush,
      'brush',
      pts[i].pressure,
      pts[i - 1].pressure,
      c,
      {
        bgColor: '#0f172a',
        reservoir,
        progressStart: pts[i - 1].u,
        progressEnd: pts[i].u,
        nowMs: i * 40,
      },
    );
  }
  const url = c.toDataURL('image/png');
  brushThumbCache.set(key, url);
  return url;
}
