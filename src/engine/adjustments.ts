import type { AdjustmentKind, AdjustmentLayerData } from '../types/editor';
import { clampByte, hexToRgb, hslToRgb, rgbToHsl } from './color';
import { buildGradientMapLut } from './studioProFeatures';

export const ADJUSTMENT_LABELS: Record<AdjustmentKind, string> = {
  'brightness-contrast': 'Brightness / Contrast',
  'hue-saturation': 'Hue / Saturation',
  exposure: 'Exposure & Gamma',
  'color-balance': 'Color Balance',
  vibrance: 'Vibrance',
  'photo-filter': 'Photo Filter',
  'gradient-map': 'Gradient Map',
  'black-and-white': 'Black & White',
  invert: 'Invert',
  posterize: 'Posterize',
  threshold: 'Threshold',
};

export const ALL_ADJUSTMENT_KINDS: AdjustmentKind[] = [
  'brightness-contrast',
  'hue-saturation',
  'exposure',
  'color-balance',
  'vibrance',
  'photo-filter',
  'gradient-map',
  'black-and-white',
  'invert',
  'posterize',
  'threshold',
];

export function createDefaultAdjustmentData(kind: AdjustmentKind): AdjustmentLayerData {
  switch (kind) {
    case 'brightness-contrast':
      return { kind, brightness: 12, contrast: 16 };
    case 'hue-saturation':
      return { kind, hue: 0, saturation: 18, lightness: 0 };
    case 'exposure':
      return { kind, exposure: 0.35, gamma: 1.0 };
    case 'color-balance':
      return { kind, redShift: 14, greenShift: 4, blueShift: -12 };
    case 'vibrance':
      return { kind, vibrance: 35, saturation: 0 };
    case 'photo-filter':
      return { kind, filterColor: '#f59e0b', filterDensity: 30 };
    case 'gradient-map':
      return {
        kind,
        gradientShadow: '#0b1e2d',
        gradientMidtone: '#2c7a7b',
        gradientHighlight: '#ffcf7d',
      };
    case 'black-and-white':
      return { kind, contrast: 15 };
    case 'invert':
      return { kind };
    case 'posterize':
      return { kind, levels: 6 };
    case 'threshold':
      return { kind, threshold: 128 };
  }
}

/**
 * Applies a live non-destructive Adjustment Layer transform in-place on an RGBA pixel buffer.
 * Preserves alpha channel cleanly and runs in a single tight pass (using LUTs wherever possible).
 */
export function applyAdjustmentToPixels(
  data: Uint8ClampedArray,
  adj: AdjustmentLayerData,
): void {
  const len = data.length;

  switch (adj.kind) {
    case 'brightness-contrast': {
      const b = ((adj.brightness ?? 0) / 100) * 128;
      const cVal = Math.max(-100, Math.min(100, adj.contrast ?? 0));
      const factor = (259 * (cVal * 2.55 + 255)) / (255 * (259 - cVal * 2.55));
      const lut = new Uint8ClampedArray(256);
      for (let i = 0; i < 256; i++) {
        lut[i] = clampByte(factor * (i - 128) + 128 + b);
      }
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        data[i] = lut[data[i]];
        data[i + 1] = lut[data[i + 1]];
        data[i + 2] = lut[data[i + 2]];
      }
      return;
    }

    case 'exposure': {
      const mult = Math.pow(2, adj.exposure ?? 0);
      const invGamma = 1 / Math.max(0.15, adj.gamma ?? 1);
      const lut = new Uint8ClampedArray(256);
      for (let i = 0; i < 256; i++) {
        const linear = Math.max(0, Math.min(1, (i / 255) * mult));
        lut[i] = clampByte(Math.pow(linear, invGamma) * 255);
      }
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        data[i] = lut[data[i]];
        data[i + 1] = lut[data[i + 1]];
        data[i + 2] = lut[data[i + 2]];
      }
      return;
    }

    case 'color-balance': {
      const rShift = (adj.redShift ?? 0) * 1.25;
      const gShift = (adj.greenShift ?? 0) * 1.25;
      const bShift = (adj.blueShift ?? 0) * 1.25;
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        // Weight midtones softly so pure black/white stay natural
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        const midWeight = 0.35 + 0.65 * (1 - Math.abs(luma * 2 - 1));
        data[i] = clampByte(r + rShift * midWeight);
        data[i + 1] = clampByte(g + gShift * midWeight);
        data[i + 2] = clampByte(b + bShift * midWeight);
      }
      return;
    }

    case 'hue-saturation': {
      const hShift = adj.hue ?? 0;
      const sShift = adj.saturation ?? 0;
      const lShift = adj.lightness ?? 0;
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        const hsl = rgbToHsl(data[i], data[i + 1], data[i + 2]);
        const nextH = (hsl.h + hShift + 360) % 360;
        const nextS = Math.max(0, Math.min(100, hsl.s + sShift));
        const nextL = Math.max(0, Math.min(100, hsl.l + lShift * 0.5));
        const out = hslToRgb(nextH, nextS, nextL);
        data[i] = out.r;
        data[i + 1] = out.g;
        data[i + 2] = out.b;
      }
      return;
    }

    case 'vibrance': {
      const vib = (adj.vibrance ?? 0) / 100;
      const sat = (adj.saturation ?? 0) / 100;
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const maxC = Math.max(r, g, b);
        const avg = (r + g + b) / 3;
        const curSat = (maxC - avg) / 255;
        // Boost muted tones more strongly than already-saturated colors
        const amt = vib * (1 - Math.min(1, curSat * 2.2)) * 1.4 + sat;
        data[i] = clampByte(avg + (r - avg) * (1 + amt));
        data[i + 1] = clampByte(avg + (g - avg) * (1 + amt));
        data[i + 2] = clampByte(avg + (b - avg) * (1 + amt));
      }
      return;
    }

    case 'photo-filter': {
      const tint = hexToRgb(adj.filterColor || '#f59e0b');
      const density = Math.max(0, Math.min(1, (adj.filterDensity ?? 25) / 100));
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        // Luminosity-preserving optical lens tint
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const tintLuma = Math.max(1, 0.299 * tint.r + 0.587 * tint.g + 0.114 * tint.b);
        const scale = luma / tintLuma;
        const tr = clampByte(tint.r * scale);
        const tg = clampByte(tint.g * scale);
        const tb = clampByte(tint.b * scale);
        data[i] = clampByte(r * (1 - density) + tr * density);
        data[i + 1] = clampByte(g * (1 - density) + tg * density);
        data[i + 2] = clampByte(b * (1 - density) + tb * density);
      }
      return;
    }

    case 'gradient-map': {
      const lut = buildGradientMapLut(
        adj.gradientShadow || '#0b1e2d',
        adj.gradientMidtone || '#2c7a7b',
        adj.gradientHighlight || '#ffcf7d',
      );
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        const luma = clampByte(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
        const off = luma * 3;
        data[i] = lut[off];
        data[i + 1] = lut[off + 1];
        data[i + 2] = lut[off + 2];
      }
      return;
    }

    case 'black-and-white': {
      const cVal = Math.max(-100, Math.min(100, adj.contrast ?? 0));
      const factor = (259 * (cVal * 2.55 + 255)) / (255 * (259 - cVal * 2.55));
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const out = clampByte(factor * (gray - 128) + 128);
        data[i] = out;
        data[i + 1] = out;
        data[i + 2] = out;
      }
      return;
    }

    case 'invert': {
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }
      return;
    }

    case 'posterize': {
      const levels = Math.max(2, Math.min(32, Math.round(adj.levels ?? 6)));
      const step = 255 / (levels - 1);
      const lut = new Uint8ClampedArray(256);
      for (let i = 0; i < 256; i++) {
        lut[i] = clampByte(Math.round(Math.round((i / 255) * (levels - 1)) * step));
      }
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        data[i] = lut[data[i]];
        data[i + 1] = lut[data[i + 1]];
        data[i + 2] = lut[data[i + 2]];
      }
      return;
    }

    case 'threshold': {
      const t = Math.max(0, Math.min(255, Math.round(adj.threshold ?? 128)));
      for (let i = 0; i < len; i += 4) {
        if (data[i + 3] === 0) continue;
        const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const v = luma >= t ? 255 : 0;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
      }
      return;
    }
  }
}
