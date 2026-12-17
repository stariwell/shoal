/**
 * Non-Destructive Smart Objects, Smart Filter Stack Evaluator & Layer Style Presets
 * Pure zero-DOM pipeline so filter stacks and layer style presets are 100% unit-testable.
 */
import type {
  FilterDialogType,
  LayerEffects,
  SmartFilterNode,
  SmartObjectData,
} from '../types/editor';
import { createDefaultLayerEffects } from '../types/editor';
import {
  applyBrightnessContrast,
  applyChromaticAberration,
  applyColorBalance,
  applyEmboss,
  applyGaussianBlur,
  applyGrayscale,
  applyHalftone,
  applyHueSaturation,
  applyInvert,
  applyMotionBlur,
  applyNoise,
  applyOilPaint,
  applyPixelate,
  applyPosterize,
  applySharpen,
  applyThreshold,
  applyVignette,
} from './filters';
import { applyBlackAndWhiteMixer } from './proFilters';
import { applySolarize } from './studioSuite20';
import { applyComicScreentone, applyKuwaharaWatercolor, type ScreentonePattern } from './studioSuiteNext20';
import { applyBloomGlow, applyFilmHalation, applyGlitchFilter } from './studioSuiteUltra20';
import {
  applyBayerDither,
  applyBilateralDenoise,
  applyChannelSwap,
  applyExposureOffsetGamma,
  applyLensDistortion,
  applyMotionEchoTrail,
  applyPencilSketch,
  applyRisographPrint,
  applyStarburstGlow,
  applyTempTint,
  applyThermalVision,
  DITHER_PALETTES,
  type ChannelSwapOrder,
  type DitherPaletteId,
  type ThermalMode,
} from './studioSuiteApex20';

export interface LayerStylePreset {
  id: string;
  name: string;
  description: string;
  previewGradient: string;
  effects: LayerEffects;
}

export const LAYER_STYLE_PRESETS: LayerStylePreset[] = [
  {
    id: 'soft-glass',
    name: 'Soft Glass Elevation',
    description: 'Clean drop shadow, delicate white rim stroke, and subtle inner highlight',
    previewGradient: 'linear-gradient(135deg, #e2e8f0 0%, #94a3b8 100%)',
    effects: {
      ...createDefaultLayerEffects(),
      dropShadow: { enabled: true, color: '#020617', blur: 20, offsetX: 0, offsetY: 10, opacity: 45 },
      stroke: { enabled: true, color: '#ffffff', width: 2 },
      innerGlow: { enabled: true, color: '#ffffff', blur: 10, opacity: 35 },
    },
  },
  {
    id: 'neon-rim',
    name: 'Studio Neon Rim',
    description: 'Vibrant cyan outer bloom paired with crisp inner luminous edge',
    previewGradient: 'linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)',
    effects: {
      ...createDefaultLayerEffects(),
      outerGlow: { enabled: true, color: '#22d3ee', blur: 24, opacity: 85 },
      innerGlow: { enabled: true, color: '#e0f2fe', blur: 8, opacity: 70 },
      stroke: { enabled: true, color: '#38bdf8', width: 2 },
    },
  },
  {
    id: 'embossed-letterpress',
    name: 'Embossed Letterpress',
    description: 'Tactile directional bevel & emboss with subtle inner recess shadow',
    previewGradient: 'linear-gradient(135deg, #cbd5e1 0%, #475569 100%)',
    effects: {
      ...createDefaultLayerEffects(),
      bevelEmboss: { enabled: true, depth: 8, angleDeg: 135, highlightColor: '#ffffff', shadowColor: '#0f172a', opacity: 72 },
      innerShadow: { enabled: true, color: '#0f172a', blur: 6, offsetX: 2, offsetY: 3, opacity: 45 },
      dropShadow: { enabled: true, color: '#000000', blur: 8, offsetX: 2, offsetY: 4, opacity: 35 },
    },
  },
  {
    id: 'metallic-gold-foil',
    name: 'Metallic Gold Foil',
    description: 'Warm gilded gradient, satin sheen, and crisp bevel highlights',
    previewGradient: 'linear-gradient(135deg, #fef08a 0%, #ca8a04 55%, #713f12 100%)',
    effects: {
      ...createDefaultLayerEffects(),
      gradientOverlay: { enabled: true, colorStart: '#fef08a', colorEnd: '#b45309', angleDeg: 125, opacity: 88 },
      satin: { enabled: true, color: '#713f12', angleDeg: 25, distance: 10, blur: 12, opacity: 42, invert: true },
      bevelEmboss: { enabled: true, depth: 6, angleDeg: 120, highlightColor: '#fef9c3', shadowColor: '#451a03', opacity: 75 },
      dropShadow: { enabled: true, color: '#000000', blur: 12, offsetX: 3, offsetY: 6, opacity: 50 },
    },
  },
  {
    id: 'comic-ink-outline',
    name: 'Comic Sticker Outline',
    description: 'Bold ink border, halftone pattern texture, and hard offset drop shadow',
    previewGradient: 'linear-gradient(135deg, #f43f5e 0%, #f59e0b 100%)',
    effects: {
      ...createDefaultLayerEffects(),
      stroke: { enabled: true, color: '#09090b', width: 5 },
      dropShadow: { enabled: true, color: '#09090b', blur: 0, offsetX: 6, offsetY: 6, opacity: 90 },
      patternOverlay: { enabled: true, presetId: 'halftone-dots', scale: 90, opacity: 25 },
    },
  },
  {
    id: 'satin-velvet',
    name: 'Obsidian Rose Satin',
    description: 'Deep rose gradient with internal satin fold sheen and moody shadow',
    previewGradient: 'linear-gradient(135deg, #f43f5e 0%, #4c0519 100%)',
    effects: {
      ...createDefaultLayerEffects(),
      gradientOverlay: { enabled: true, colorStart: '#fb7185', colorEnd: '#881337', angleDeg: 145, opacity: 75 },
      satin: { enabled: true, color: '#1c0a13', angleDeg: 35, distance: 14, blur: 16, opacity: 55, invert: true },
      dropShadow: { enabled: true, color: '#000000', blur: 18, offsetX: 0, offsetY: 8, opacity: 55 },
    },
  },
];

export function hasAnyLayerEffectEnabled(fx?: LayerEffects | null): boolean {
  if (!fx) return false;
  return Boolean(
    fx.dropShadow?.enabled ||
      fx.outerGlow?.enabled ||
      (fx.stroke?.enabled && fx.stroke.width > 0) ||
      (fx.colorOverlay?.enabled && (fx.colorOverlay.opacity ?? 0) > 0) ||
      (fx.gradientOverlay?.enabled && (fx.gradientOverlay.opacity ?? 0) > 0) ||
      (fx.innerShadow?.enabled && (fx.innerShadow.opacity ?? 0) > 0) ||
      (fx.innerGlow?.enabled && (fx.innerGlow.opacity ?? 0) > 0) ||
      (fx.bevelEmboss?.enabled && (fx.bevelEmboss.opacity ?? 0) > 0) ||
      (fx.satin?.enabled && (fx.satin.opacity ?? 0) > 0) ||
      (fx.patternOverlay?.enabled && (fx.patternOverlay.opacity ?? 0) > 0),
  );
}

export function countEnabledLayerEffects(fx?: LayerEffects | null): number {
  if (!fx) return 0;
  let count = 0;
  if (fx.dropShadow?.enabled) count++;
  if (fx.innerShadow?.enabled) count++;
  if (fx.outerGlow?.enabled) count++;
  if (fx.innerGlow?.enabled) count++;
  if (fx.bevelEmboss?.enabled) count++;
  if (fx.satin?.enabled) count++;
  if (fx.stroke?.enabled) count++;
  if (fx.colorOverlay?.enabled) count++;
  if (fx.gradientOverlay?.enabled) count++;
  if (fx.patternOverlay?.enabled) count++;
  return count;
}

/**
 * Pure Smart Filter Stack immutable operations
 */
export function appendSmartFilter(
  so: SmartObjectData,
  node: Omit<SmartFilterNode, 'id'> & { id?: string },
): SmartObjectData {
  const newNode: SmartFilterNode = {
    id: node.id || `sf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    filterType: node.filterType,
    label: node.label,
    enabled: node.enabled,
    opacity: Math.max(0, Math.min(100, node.opacity)),
    params: { ...node.params },
  };
  return {
    ...so,
    filters: [...so.filters, newNode],
    revision: so.revision + 1,
  };
}

export function toggleSmartFilter(so: SmartObjectData, filterId: string): SmartObjectData {
  return {
    ...so,
    filters: so.filters.map((f) => (f.id === filterId ? { ...f, enabled: !f.enabled } : f)),
    revision: so.revision + 1,
  };
}

export function updateSmartFilter(
  so: SmartObjectData,
  filterId: string,
  patch: Partial<Pick<SmartFilterNode, 'enabled' | 'opacity' | 'params' | 'label'>>,
): SmartObjectData {
  return {
    ...so,
    filters: so.filters.map((f) =>
      f.id === filterId
        ? {
            ...f,
            ...patch,
            params: patch.params ? { ...f.params, ...patch.params } : f.params,
          }
        : f,
    ),
    revision: so.revision + 1,
  };
}

export function removeSmartFilter(so: SmartObjectData, filterId: string): SmartObjectData {
  return {
    ...so,
    filters: so.filters.filter((f) => f.id !== filterId),
    revision: so.revision + 1,
  };
}

export function reorderSmartFilter(so: SmartObjectData, filterId: string, direction: -1 | 1): SmartObjectData {
  const idx = so.filters.findIndex((f) => f.id === filterId);
  const nextIdx = idx + direction;
  if (idx < 0 || nextIdx < 0 || nextIdx >= so.filters.length) return so;
  const next = [...so.filters];
  const [item] = next.splice(idx, 1);
  next.splice(nextIdx, 0, item);
  return {
    ...so,
    filters: next,
    revision: so.revision + 1,
  };
}

/**
 * Pure pixel-level Smart Filter single-node evaluator (shared by Smart Objects & Visual Filter Gallery!)
 */
export function runPixelFilterByType(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  filterType: FilterDialogType,
  params: Record<string, number | string | boolean>,
): Uint8ClampedArray {
  const num = (key: string, def: number) => (typeof params[key] === 'number' ? (params[key] as number) : def);
  const str = (key: string, def: string) => (typeof params[key] === 'string' ? (params[key] as string) : def);
  const bool = (key: string, def: boolean) => (typeof params[key] === 'boolean' ? (params[key] as boolean) : def);

  switch (filterType) {
    case 'gaussian-blur':
      return applyGaussianBlur(data, width, height, num('radius', 6));
    case 'motion-blur':
      return applyMotionBlur(data, width, height, num('distance', 16), num('angle', 0));
    case 'sharpen':
      return applySharpen(data, width, height, num('amount', 80));
    case 'noise':
      return applyNoise(data, num('amount', 24), bool('monochrome', true));
    case 'pixelate':
      return applyPixelate(data, width, height, num('cellSize', 10));
    case 'halftone':
      return applyHalftone(data, width, height, num('dotSize', 6));
    case 'chromatic-aberration':
      return applyChromaticAberration(data, width, height, num('shift', 6));
    case 'oil-paint':
      return applyOilPaint(data, width, height, num('radius', 3));
    case 'emboss':
      return applyEmboss(data, width, height, num('strength', 120));
    case 'vignette':
      return applyVignette(data, width, height, num('amount', 45), num('feather', 55));
    case 'brightness-contrast':
      return applyBrightnessContrast(data, num('brightness', 10), num('contrast', 15));
    case 'hue-saturation':
      return applyHueSaturation(data, num('hue', 0), num('saturation', 15), num('lightness', 0));
    case 'color-balance':
      return applyColorBalance(data, num('red', 10), num('green', 0), num('blue', -10));
    case 'black-and-white':
      return applyBlackAndWhiteMixer(data, {
        reds: num('red', 40),
        yellows: num('yellow', 60),
        greens: num('green', 40),
        cyans: num('cyan', 60),
        blues: num('blue', 20),
        magentas: num('magenta', 80),
      });
    case 'threshold':
      return applyThreshold(data, num('level', 128));
    case 'posterize':
      return applyPosterize(data, num('levels', 5));
    case 'solarize':
      return applySolarize(data, num('threshold', 128));
    case 'comic-screentone':
      return applyComicScreentone(data, width, height, {
        pattern: str('pattern', 'dots') as ScreentonePattern,
        frequency: num('dotSize', 6),
        angleDeg: num('angle', 30),
        contrast: num('contrast', 35),
        mono: bool('mono', true),
      });
    case 'kuwahara':
      return applyKuwaharaWatercolor(data, width, height, num('radius', 3), num('edgeDarken', 20));
    case 'glitch':
      return applyGlitchFilter(data, width, height, {
        sliceAmount: num('amount', 35),
        rgbShift: num('rgbShift', 10),
        scanlines: num('scanlines', 35),
      });
    case 'bloom':
      return applyBloomGlow(data, width, height, {
        threshold: num('threshold', 70),
        radius: num('radius', 10),
        intensity: num('intensity', 70),
      });
    case 'film-halation':
      return applyFilmHalation(data, width, height, {
        halation: num('intensity', 65),
        radius: num('radius', 12),
        grain: num('grain', 18),
      });
    case 'risograph':
      return applyRisographPrint(
        data,
        width,
        height,
        str('inkA', '#0057ff'),
        str('inkB', '#ff3b9a'),
        str('paper', '#fbf8f1'),
        num('misalign', 4),
        num('grain', 22),
      );
    case 'bayer-dither': {
      const paletteKey = (str('palette', 'gameboy') in DITHER_PALETTES ? str('palette', 'gameboy') : 'gameboy') as DitherPaletteId;
      return applyBayerDither(data, width, height, paletteKey, num('strength', 75));
    }
    case 'pencil-sketch':
      return applyPencilSketch(
        data,
        width,
        height,
        num('strokeDepth', 70),
        num('shading', 45),
        typeof params.colorTint === 'number' ? params.colorTint : bool('colorTint', false) ? 60 : 0,
      );
    case 'thermal-vision':
      return applyThermalVision(data, str('mode', 'flir') as ThermalMode, num('contrast', 100));
    case 'lens-distortion':
      return applyLensDistortion(data, width, height, num('strength', 35));
    case 'starburst': {
      const rawPts = num('points', 6);
      const pts: 4 | 6 | 8 = rawPts >= 8 ? 8 : rawPts <= 4 ? 4 : 6;
      return applyStarburstGlow(data, width, height, num('threshold', 78), pts, num('length', 28), num('intensity', 80));
    }
    case 'motion-echo':
      return applyMotionEchoTrail(data, width, height, num('distance', 24), num('angle', 15), num('echoes', 4), num('decay', 60));
    case 'bilateral-denoise':
      return applyBilateralDenoise(data, width, height, num('radius', 2), num('sigmaColor', 28));
    case 'exposure-offset':
      return applyExposureOffsetGamma(data, num('exposure', 0.4), num('offset', 0), num('gamma', 1));
    case 'temp-tint':
      return applyTempTint(data, num('temperature', 18), num('tint', 4));
    case 'channel-swap':
      return applyChannelSwap(data, str('order', 'bgr') as ChannelSwapOrder);
    default: {
      if ((filterType as string) === 'invert') return applyInvert(data);
      if ((filterType as string) === 'grayscale') return applyGrayscale(data);
      return new Uint8ClampedArray(data);
    }
  }
}

/**
 * Evaluates a complete Smart Filter Stack sequentially over an immutable source RGBA buffer,
 * respecting per-filter `enabled` toggles and `opacity` (0..100%) blending.
 */
export function evaluateSmartFilterStack(
  sourceRgba: Uint8ClampedArray,
  width: number,
  height: number,
  filters: SmartFilterNode[],
): Uint8ClampedArray {
  let current: Uint8ClampedArray = new Uint8ClampedArray(sourceRgba);

  for (const node of filters) {
    if (!node.enabled || node.opacity <= 0) continue;
    const filtered = runPixelFilterByType(new Uint8ClampedArray(current), width, height, node.filterType, node.params);
    if (node.opacity >= 100) {
      current = filtered;
    } else {
      const alpha = Math.max(0, Math.min(1, node.opacity / 100));
      const inv = 1 - alpha;
      const blended = new Uint8ClampedArray(current.length);
      for (let i = 0; i < current.length; i += 4) {
        blended[i] = Math.round(current[i] * inv + filtered[i] * alpha);
        blended[i + 1] = Math.round(current[i + 1] * inv + filtered[i + 1] * alpha);
        blended[i + 2] = Math.round(current[i + 2] * inv + filtered[i + 2] * alpha);
        blended[i + 3] = Math.round(current[i + 3] * inv + filtered[i + 3] * alpha);
      }
      current = blended;
    }
  }

  return current;
}
