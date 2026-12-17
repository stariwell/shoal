import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { FilterDialogType } from '../types/editor';
import {
  applyBrightnessContrast,
  applyChromaticAberration,
  applyColorBalance,
  applyEmboss,
  applyGaussianBlur,
  applyHalftone,
  applyHighPass,
  applyHueSaturation,
  applyLevels,
  applyMotionBlur,
  applyNoise,
  applyOffset,
  applyOilPaint,
  applyPixelate,
  applyPosterize,
  applyRadialBlur,
  applySurfaceBlur,
  applyThreshold,
  applyUnsharpMask,
  applyVignette,
} from '../engine/filters';
import {
  applyBlackAndWhiteMixer,
  applyChannelMixer,
  applyDistortSpherize,
  applyDistortTwirl,
  applyDistortWave,
  applySelectiveColor,
  applyShadowsHighlights,
} from '../engine/proFilters';
import type { SelectiveColorRange } from '../engine/proFilters';
import {
  applyCrystallize,
  applyLensFlare,
  applyPosterEdges,
  applySolarize,
  applyTiltShiftBlur,
} from '../engine/studioSuite20';
import {
  GRADIENT_MAP_PRESETS,
  PHOTO_FILTER_PRESETS,
  applyColorGrading3Way,
  applyComicScreentone,
  applyGradientMap,
  applyKuwaharaWatercolor,
  applyPhotoFilter,
  type ScreentonePattern,
} from '../engine/studioSuiteNext20';
import {
  DUOTONE_PRESETS,
  applyBloomGlow,
  applyDehazeClarity,
  applyDuotoneInk,
  applyFilmHalation,
  applyGlitchFilter,
  applyKaleidoscope,
  applyMedianDespeckle,
  applyPolarCoordinates,
  applyVibrance,
  applyWoodcutEngraving,
} from '../engine/studioSuiteUltra20';
import {
  DITHER_PALETTES,
  RISO_PRESETS,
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
  type ChannelSwapOrder,
  type DitherPaletteId,
  type ThermalMode,
} from '../engine/studioSuiteApex20';

export interface FilterParams {
  radius: number;
  distance: number;
  angle: number;
  amount: number;
  threshold: number;
  monochrome: boolean;
  cellSize: number;
  strength: number;
  brightness: number;
  contrast: number;
  hue: number;
  saturation: number;
  lightness: number;
  inBlack: number;
  inWhite: number;
  gamma: number;
  cyanRed: number;
  magentaGreen: number;
  yellowBlue: number;
  levels: number;
  radialMode: 'zoom' | 'spin';
  offsetX: number;
  offsetY: number;
  // Black & White 6-Channel Mixer
  bwReds: number;
  bwYellows: number;
  bwGreens: number;
  bwCyans: number;
  bwBlues: number;
  bwMagentas: number;
  // Channel Mixer (3x3 RGB)
  cmRR: number;
  cmRG: number;
  cmRB: number;
  cmGR: number;
  cmGG: number;
  cmGB: number;
  cmBR: number;
  cmBG: number;
  cmBB: number;
  // Selective Color
  scRange: SelectiveColorRange;
  scCyan: number;
  scMagenta: number;
  scYellow: number;
  scBlack: number;
  // Shadows / Highlights
  shShadows: number;
  shHighlights: number;
  shMidtoneContrast: number;
  // Distort (Spherize / Twirl / Wave)
  distortAmount: number;
  twirlAngle: number;
  twirlRadius: number;
  waveAmplitude: number;
  waveLength: number;
  // Tilt-Shift / Iris Blur
  tsFocusX: number;
  tsFocusY: number;
  tsBandSize: number;
  tsIrisMode: boolean;
  tsBokehBoost: number;
  // Lens Flare / Spotlight
  flareX: number;
  flareY: number;
  flareBrightness: number;
  flareStyle: '50mm' | 'anamorphic' | 'spotlight';
  // Poster Edges
  peThickness: number;
  peIntensity: number;
  pePosterization: number;
  // Gradient Map
  gmShadow: string;
  gmMidtone: string;
  gmHighlight: string;
  gmReverse: boolean;
  // 3-Way Color Grading
  cgShadowsHex: string;
  cgMidtonesHex: string;
  cgHighlightsHex: string;
  cgShadowsAmt: number;
  cgMidtonesAmt: number;
  cgHighlightsAmt: number;
  cgBalance: number;
  // Photo Filter
  pfHex: string;
  pfDensity: number;
  pfPreserveLum: boolean;
  // Comic Screentone
  stPattern: ScreentonePattern;
  stFrequency: number;
  // Kuwahara Watercolor
  kwEdgeDarken: number;
  // Ultra 20 Filters
  glitchShift: number;
  glitchSlice: number;
  glitchScanlines: number;
  bloomThreshold: number;
  bloomIntensity: number;
  halationAmt: number;
  filmGrain: number;
  dehazeAmt: number;
  clarityAmt: number;
  polarMode: 'rect-to-polar' | 'polar-to-rect';
  kaleidoSegments: number;
  duotoneDark: string;
  duotoneLight: string;
  vibranceAmt: number;
  // Apex 20 Filters
  risoInk1: string;
  risoInk2: string;
  risoShiftX: number;
  risoShiftY: number;
  risoGrain: number;
  ditherPalette: DitherPaletteId;
  ditherStrength: number;
  pencilEdge: number;
  pencilHatch: number;
  pencilPaper: number;
  thermalPalette: ThermalMode;
  thermalContrast: number;
  lensStrength: number;
  lensScale: number;
  starThreshold: number;
  starPoints: 4 | 6 | 8;
  starLength: number;
  starIntensity: number;
  echoCopies: number;
  echoDecay: number;
  bilateralSigmaColor: number;
  exposureEv: number;
  exposureOffset: number;
  exposureGamma: number;
  kelvinTemp: number;
  kelvinTint: number;
  channelSwapMode: ChannelSwapOrder;
}

export const DEFAULT_FILTER_PARAMS: FilterParams = {
  radius: 6,
  distance: 14,
  angle: 0,
  amount: 90,
  threshold: 0,
  monochrome: true,
  cellSize: 12,
  strength: 55,
  brightness: 0,
  contrast: 0,
  hue: 0,
  saturation: 0,
  lightness: 0,
  inBlack: 0,
  inWhite: 255,
  gamma: 1,
  cyanRed: 0,
  magentaGreen: 0,
  yellowBlue: 0,
  levels: 6,
  radialMode: 'zoom',
  offsetX: 128,
  offsetY: 128,
  bwReds: 40,
  bwYellows: 60,
  bwGreens: 40,
  bwCyans: 60,
  bwBlues: 20,
  bwMagentas: 80,
  cmRR: 100,
  cmRG: 0,
  cmRB: 0,
  cmGR: 0,
  cmGG: 100,
  cmGB: 0,
  cmBR: 0,
  cmBG: 0,
  cmBB: 100,
  scRange: 'reds',
  scCyan: 0,
  scMagenta: 0,
  scYellow: 0,
  scBlack: 0,
  shShadows: 35,
  shHighlights: 20,
  shMidtoneContrast: 8,
  distortAmount: 55,
  twirlAngle: 120,
  twirlRadius: 85,
  waveAmplitude: 14,
  waveLength: 64,
  tsFocusX: 50,
  tsFocusY: 50,
  tsBandSize: 22,
  tsIrisMode: false,
  tsBokehBoost: 35,
  flareX: 28,
  flareY: 26,
  flareBrightness: 115,
  flareStyle: '50mm',
  peThickness: 4,
  peIntensity: 6,
  pePosterization: 5,
  gmShadow: '#13163a',
  gmMidtone: '#9b4d96',
  gmHighlight: '#fcd34d',
  gmReverse: false,
  cgShadowsHex: '#1e3a8a',
  cgMidtonesHex: '#7c2d12',
  cgHighlightsHex: '#fde047',
  cgShadowsAmt: 35,
  cgMidtonesAmt: 15,
  cgHighlightsAmt: 35,
  cgBalance: 0,
  pfHex: '#ec8a00',
  pfDensity: 35,
  pfPreserveLum: true,
  stPattern: 'dots',
  stFrequency: 8,
  kwEdgeDarken: 22,
  glitchShift: 8,
  glitchSlice: 45,
  glitchScanlines: 35,
  bloomThreshold: 62,
  bloomIntensity: 75,
  halationAmt: 65,
  filmGrain: 18,
  dehazeAmt: 42,
  clarityAmt: 28,
  polarMode: 'rect-to-polar',
  kaleidoSegments: 8,
  duotoneDark: '#0b2545',
  duotoneLight: '#f7f3e8',
  vibranceAmt: 45,
  risoInk1: '#0078bf',
  risoInk2: '#ff48b0',
  risoShiftX: 4,
  risoShiftY: -2,
  risoGrain: 24,
  ditherPalette: 'gameboy',
  ditherStrength: 100,
  pencilEdge: 75,
  pencilHatch: 55,
  pencilPaper: 96,
  thermalPalette: 'flir',
  thermalContrast: 100,
  lensStrength: -35,
  lensScale: 100,
  starThreshold: 76,
  starPoints: 6,
  starLength: 28,
  starIntensity: 80,
  echoCopies: 5,
  echoDecay: 62,
  bilateralSigmaColor: 28,
  exposureEv: 0.4,
  exposureOffset: 0,
  exposureGamma: 1,
  kelvinTemp: 20,
  kelvinTint: 0,
  channelSwapMode: 'bgr',
};

const DEFAULT_PARAMS = DEFAULT_FILTER_PARAMS;

function getInitialParams(type: FilterDialogType): FilterParams {
  if (type === 'high-pass') return { ...DEFAULT_PARAMS, radius: 4 };
  if (type === 'radial-blur') return { ...DEFAULT_PARAMS, amount: 28, radialMode: 'zoom' };
  if (type === 'surface-blur') return { ...DEFAULT_PARAMS, radius: 4, threshold: 26 };
  if (type === 'sharpen') return { ...DEFAULT_PARAMS, amount: 110, radius: 2, threshold: 4 };
  if (type === 'halftone') return { ...DEFAULT_PARAMS, cellSize: 8, angle: 45, monochrome: false };
  if (type === 'chromatic-aberration') return { ...DEFAULT_PARAMS, distance: 6, angle: 0 };
  if (type === 'oil-paint') return { ...DEFAULT_PARAMS, radius: 3 };
  if (type === 'offset') return { ...DEFAULT_PARAMS, offsetX: 128, offsetY: 128 };
  if (type === 'threshold') return { ...DEFAULT_PARAMS, threshold: 128 };
  if (type === 'channel-mixer') return { ...DEFAULT_PARAMS, monochrome: false };
  if (type === 'spherize') return { ...DEFAULT_PARAMS, distortAmount: 55 };
  if (type === 'twirl') return { ...DEFAULT_PARAMS, twirlAngle: 120, twirlRadius: 85 };
  if (type === 'wave') return { ...DEFAULT_PARAMS, waveAmplitude: 14, waveLength: 64, angle: 0 };
  if (type === 'gradient-map') return { ...DEFAULT_PARAMS, amount: 100 };
  if (type === 'comic-screentone') return { ...DEFAULT_PARAMS, stFrequency: 8, angle: 45, contrast: 15, monochrome: true };
  if (type === 'kuwahara') return { ...DEFAULT_PARAMS, radius: 3, kwEdgeDarken: 22 };
  if (type === 'bloom') return { ...DEFAULT_PARAMS, radius: 10, bloomThreshold: 62, bloomIntensity: 75 };
  if (type === 'film-halation') return { ...DEFAULT_PARAMS, radius: 8, halationAmt: 65, filmGrain: 18 };
  if (type === 'median-despeckle') return { ...DEFAULT_PARAMS, radius: 1 };
  if (type === 'woodcut') return { ...DEFAULT_PARAMS, cellSize: 6, angle: 25, contrast: 25 };
  if (type === 'duotone') return { ...DEFAULT_PARAMS, contrast: 10 };
  if (type === 'vibrance') return { ...DEFAULT_PARAMS, vibranceAmt: 45, saturation: 0 };
  if (type === 'motion-echo') return { ...DEFAULT_PARAMS, distance: 16, angle: 0, echoCopies: 5, echoDecay: 62 };
  if (type === 'bilateral-denoise') return { ...DEFAULT_PARAMS, radius: 3, bilateralSigmaColor: 28 };
  if (type === 'starburst') return { ...DEFAULT_PARAMS, angle: 15, starThreshold: 76, starPoints: 6, starLength: 28, starIntensity: 80 };
  return { ...DEFAULT_PARAMS };
}

export function runFilterOnPixels(
  type: FilterDialogType,
  data: Uint8ClampedArray,
  width: number,
  height: number,
  p: FilterParams,
): Uint8ClampedArray {
  switch (type) {
    case 'gaussian-blur':
      return applyGaussianBlur(data, width, height, p.radius);
    case 'motion-blur':
      return applyMotionBlur(data, width, height, p.distance, p.angle);
    case 'radial-blur':
      return applyRadialBlur(data, width, height, p.amount, p.radialMode);
    case 'surface-blur':
      return applySurfaceBlur(data, width, height, p.radius, p.threshold);
    case 'sharpen':
      return applyUnsharpMask(data, width, height, p.amount, p.radius, p.threshold);
    case 'high-pass':
      return applyHighPass(data, width, height, p.radius);
    case 'noise':
      return applyNoise(data, p.amount, p.monochrome);
    case 'pixelate':
      return applyPixelate(data, width, height, p.cellSize);
    case 'halftone':
      return applyHalftone(data, width, height, p.cellSize, p.angle, p.monochrome);
    case 'chromatic-aberration':
      return applyChromaticAberration(data, width, height, p.distance, p.angle);
    case 'oil-paint':
      return applyOilPaint(data, width, height, p.radius);
    case 'offset':
      return applyOffset(data, width, height, p.offsetX, p.offsetY);
    case 'emboss':
      return applyEmboss(data, width, height, p.strength);
    case 'vignette':
      return applyVignette(data, width, height, p.strength, p.radius * 4 + 20);
    case 'brightness-contrast':
      return applyBrightnessContrast(data, p.brightness, p.contrast);
    case 'hue-saturation':
      return applyHueSaturation(data, p.hue, p.saturation, p.lightness);
    case 'levels':
      return applyLevels(data, p.inBlack, p.inWhite, p.gamma);
    case 'color-balance':
      return applyColorBalance(data, p.cyanRed, p.magentaGreen, p.yellowBlue);
    case 'threshold':
      return applyThreshold(data, p.threshold);
    case 'posterize':
      return applyPosterize(data, p.levels);
    case 'black-and-white': {
      const out = new Uint8ClampedArray(data);
      applyBlackAndWhiteMixer(out, {
        reds: p.bwReds,
        yellows: p.bwYellows,
        greens: p.bwGreens,
        cyans: p.bwCyans,
        blues: p.bwBlues,
        magentas: p.bwMagentas,
      });
      return out;
    }
    case 'channel-mixer': {
      const out = new Uint8ClampedArray(data);
      applyChannelMixer(out, {
        redFromR: p.cmRR,
        redFromG: p.cmRG,
        redFromB: p.cmRB,
        greenFromR: p.cmGR,
        greenFromG: p.cmGG,
        greenFromB: p.cmGB,
        blueFromR: p.cmBR,
        blueFromG: p.cmBG,
        blueFromB: p.cmBB,
        monochrome: p.monochrome,
      });
      return out;
    }
    case 'selective-color': {
      const out = new Uint8ClampedArray(data);
      applySelectiveColor(out, {
        range: p.scRange,
        cyan: p.scCyan,
        magenta: p.scMagenta,
        yellow: p.scYellow,
        black: p.scBlack,
      });
      return out;
    }
    case 'shadows-highlights': {
      const out = new Uint8ClampedArray(data);
      applyShadowsHighlights(out, {
        shadows: p.shShadows,
        highlights: p.shHighlights,
        midtoneContrast: p.shMidtoneContrast,
      });
      return out;
    }
    case 'spherize': {
      const out = new Uint8ClampedArray(data);
      applyDistortSpherize(out, width, height, p.distortAmount);
      return out;
    }
    case 'twirl': {
      const out = new Uint8ClampedArray(data);
      applyDistortTwirl(out, width, height, p.twirlAngle, p.twirlRadius);
      return out;
    }
    case 'wave': {
      const out = new Uint8ClampedArray(data);
      applyDistortWave(out, width, height, p.waveAmplitude, p.waveLength, p.angle);
      return out;
    }
    case 'tilt-shift': {
      const out = new Uint8ClampedArray(data);
      applyTiltShiftBlur(out, width, height, {
        focusX: p.tsFocusX,
        focusY: p.tsFocusY,
        bandSize: p.tsBandSize,
        blurRadius: p.radius,
        irisMode: p.tsIrisMode,
        bokehBoost: p.tsBokehBoost,
      });
      return out;
    }
    case 'lens-flare': {
      const out = new Uint8ClampedArray(data);
      applyLensFlare(out, width, height, {
        originX: p.flareX,
        originY: p.flareY,
        brightness: p.flareBrightness,
        style: p.flareStyle,
      });
      return out;
    }
    case 'crystallize': {
      const out = new Uint8ClampedArray(data);
      applyCrystallize(out, width, height, p.cellSize, 101);
      return out;
    }
    case 'poster-edges': {
      const out = new Uint8ClampedArray(data);
      applyPosterEdges(out, width, height, {
        edgeThickness: p.peThickness,
        edgeIntensity: p.peIntensity,
        posterization: p.pePosterization,
      });
      return out;
    }
    case 'solarize': {
      const out = new Uint8ClampedArray(data);
      applySolarize(out, p.threshold || 128);
      return out;
    }
    case 'gradient-map': {
      const out = new Uint8ClampedArray(data);
      applyGradientMap(out, p.gmShadow, p.gmMidtone, p.gmHighlight, p.gmReverse, p.amount);
      return out;
    }
    case 'color-grading': {
      const out = new Uint8ClampedArray(data);
      applyColorGrading3Way(out, {
        shadowsHex: p.cgShadowsHex,
        midtonesHex: p.cgMidtonesHex,
        highlightsHex: p.cgHighlightsHex,
        shadowsAmount: p.cgShadowsAmt,
        midtonesAmount: p.cgMidtonesAmt,
        highlightsAmount: p.cgHighlightsAmt,
        balance: p.cgBalance,
      });
      return out;
    }
    case 'photo-filter': {
      const out = new Uint8ClampedArray(data);
      applyPhotoFilter(out, p.pfHex, p.pfDensity, p.pfPreserveLum);
      return out;
    }
    case 'comic-screentone': {
      const out = new Uint8ClampedArray(data);
      applyComicScreentone(out, width, height, {
        pattern: p.stPattern,
        frequency: p.stFrequency,
        angleDeg: p.angle,
        contrast: p.contrast,
        mono: p.monochrome,
      });
      return out;
    }
    case 'kuwahara': {
      const out = new Uint8ClampedArray(data);
      applyKuwaharaWatercolor(out, width, height, p.radius, p.kwEdgeDarken);
      return out;
    }
    case 'glitch': {
      const out = new Uint8ClampedArray(data);
      applyGlitchFilter(out, width, height, {
        rgbShift: p.glitchShift,
        sliceAmount: p.glitchSlice,
        scanlines: p.glitchScanlines,
      });
      return out;
    }
    case 'bloom': {
      const out = new Uint8ClampedArray(data);
      applyBloomGlow(out, width, height, {
        threshold: p.bloomThreshold,
        radius: p.radius,
        intensity: p.bloomIntensity,
      });
      return out;
    }
    case 'film-halation': {
      const out = new Uint8ClampedArray(data);
      applyFilmHalation(out, width, height, {
        halation: p.halationAmt,
        radius: p.radius,
        grain: p.filmGrain,
      });
      return out;
    }
    case 'dehaze': {
      const out = new Uint8ClampedArray(data);
      applyDehazeClarity(out, width, height, p.dehazeAmt, p.clarityAmt);
      return out;
    }
    case 'polar-coords': {
      const out = new Uint8ClampedArray(data);
      applyPolarCoordinates(out, width, height, p.polarMode);
      return out;
    }
    case 'kaleidoscope': {
      const out = new Uint8ClampedArray(data);
      applyKaleidoscope(out, width, height, p.kaleidoSegments, p.angle);
      return out;
    }
    case 'median-despeckle': {
      const out = new Uint8ClampedArray(data);
      applyMedianDespeckle(out, width, height, p.radius);
      return out;
    }
    case 'woodcut': {
      const out = new Uint8ClampedArray(data);
      applyWoodcutEngraving(out, width, height, p.cellSize, p.angle, p.contrast);
      return out;
    }
    case 'duotone': {
      const out = new Uint8ClampedArray(data);
      applyDuotoneInk(out, p.duotoneDark, p.duotoneLight, p.contrast);
      return out;
    }
    case 'vibrance': {
      const out = new Uint8ClampedArray(data);
      applyVibrance(out, p.vibranceAmt, p.saturation);
      return out;
    }
    case 'risograph': {
      const out = new Uint8ClampedArray(data);
      applyRisographPrint(out, width, height, p.risoInk1, p.risoInk2, '#f7f3e8', Math.abs(p.risoShiftX), p.risoGrain);
      return out;
    }
    case 'bayer-dither': {
      const out = new Uint8ClampedArray(data);
      applyBayerDither(out, width, height, p.ditherPalette, p.ditherStrength, 2);
      return out;
    }
    case 'pencil-sketch': {
      const out = new Uint8ClampedArray(data);
      applyPencilSketch(out, width, height, p.pencilEdge, p.pencilHatch, 100 - p.pencilPaper);
      return out;
    }
    case 'thermal-vision': {
      const out = new Uint8ClampedArray(data);
      applyThermalVision(out, p.thermalPalette, p.thermalContrast);
      return out;
    }
    case 'lens-distortion': {
      const out = new Uint8ClampedArray(data);
      applyLensDistortion(out, width, height, p.lensStrength, p.lensScale);
      return out;
    }
    case 'starburst': {
      const out = new Uint8ClampedArray(data);
      applyStarburstGlow(out, width, height, p.starThreshold, p.starPoints, p.starLength, p.starIntensity);
      return out;
    }
    case 'motion-echo': {
      const out = new Uint8ClampedArray(data);
      applyMotionEchoTrail(out, width, height, p.distance, p.angle, p.echoCopies, p.echoDecay);
      return out;
    }
    case 'bilateral-denoise': {
      const out = new Uint8ClampedArray(data);
      applyBilateralDenoise(out, width, height, p.radius, p.bilateralSigmaColor);
      return out;
    }
    case 'exposure-offset': {
      const out = new Uint8ClampedArray(data);
      applyExposureOffsetGamma(out, p.exposureEv, p.exposureOffset, p.exposureGamma);
      return out;
    }
    case 'temp-tint': {
      const out = new Uint8ClampedArray(data);
      applyTempTint(out, p.kelvinTemp, p.kelvinTint);
      return out;
    }
    case 'channel-swap': {
      const out = new Uint8ClampedArray(data);
      applyChannelSwap(out, p.channelSwapMode);
      return out;
    }
    default:
      return data;
  }
}

const TITLES: Record<FilterDialogType, string> = {
  'gaussian-blur': 'Gaussian Blur',
  'motion-blur': 'Motion Blur',
  'radial-blur': 'Radial Blur',
  'surface-blur': 'Surface Blur (Edge-Preserving)',
  sharpen: 'Unsharp Mask (Sharpen)',
  'high-pass': 'High Pass (Frequency Separation)',
  noise: 'Add Noise',
  pixelate: 'Mosaic Pixelate',
  halftone: 'Halftone Screen Pattern',
  'chromatic-aberration': 'Chromatic Aberration (RGB Split)',
  'oil-paint': 'Oil Paint (Kuwahara Stylize)',
  offset: 'Offset (Seamless Tile Wrap)',
  emboss: 'Emboss',
  vignette: 'Lens Vignette',
  'brightness-contrast': 'Brightness / Contrast',
  'hue-saturation': 'Hue / Saturation',
  levels: 'Levels',
  'color-balance': 'Color Balance',
  threshold: 'Threshold',
  posterize: 'Posterize',
  'black-and-white': 'Black & White (6-Channel Mixer)',
  'channel-mixer': 'Channel Mixer (RGB Matrix)',
  'selective-color': 'Selective Color',
  'shadows-highlights': 'Shadows / Highlights',
  spherize: 'Distort: Spherize / Pinch',
  twirl: 'Distort: Twirl',
  wave: 'Distort: Wave',
  'tilt-shift': 'Blur: Tilt-Shift / Iris Depth of Field',
  'lens-flare': 'Render: Lens Flare & Studio Spotlight',
  crystallize: 'Pixelate: Crystallize (Voronoi)',
  'poster-edges': 'Stylize: Poster Edges',
  solarize: 'Stylize: Solarize (Sabattier)',
  'gradient-map': 'Adjustments: Gradient Map',
  'color-grading': 'Adjustments: 3-Way Color Grading (Split Tone)',
  'photo-filter': 'Adjustments: Optical Photo Filter',
  'comic-screentone': 'Pixelate: Comic / Manga Screentone',
  kuwahara: 'Stylize: Watercolor / Kuwahara Painterly',
  glitch: 'Stylize: Glitch & RGB Channel Shift',
  bloom: 'Lens: Bloom & Dreamy Highlight Glow',
  'film-halation': 'Lens: Analog Film Halation & Grain',
  dehaze: 'Lens: Atmospheric Dehaze & Clarity',
  'polar-coords': 'Distort: Polar Coordinates (Tiny Planet)',
  kaleidoscope: 'Distort: Kaleidoscope Radial Mirror',
  'median-despeckle': 'Noise: Median Despeckle (Denoise)',
  woodcut: 'Stylize: Woodcut / Linocut Engraving',
  duotone: 'Adjustments: Duotone Print Ink',
  vibrance: 'Adjustments: Vibrance (Skin-Safe Smart Sat)',
  risograph: 'Stylize: Risograph 2-Plate Print',
  'bayer-dither': 'Stylize: Bayer Ordered Retro Dithering',
  'pencil-sketch': 'Stylize: Graphite Pencil Sketch',
  'thermal-vision': 'Stylize: Thermal FLIR & Infrared Aerochrome',
  'lens-distortion': 'Lens: Barrel / Pincushion Distortion Correction',
  starburst: 'Lens: Optical Starburst Diffraction Spikes',
  'motion-echo': 'Blur: Motion Echo Velocity Trail',
  'bilateral-denoise': 'Noise: Bilateral Skin & Surface Denoise',
  'exposure-offset': 'Adjustments: Cinema Exposure / Offset / Gamma',
  'temp-tint': 'Adjustments: Temperature & Tint (Kelvin)',
  'channel-swap': 'Adjustments: Swap RGB Color Channels',
};

interface FilterModalProps {
  type: FilterDialogType;
  sourceCanvas: HTMLCanvasElement;
  onApply: (type: FilterDialogType, params: FilterParams, title: string) => void;
  onClose: () => void;
}

export const FilterModal: React.FC<FilterModalProps> = ({ type, sourceCanvas, onApply, onClose }) => {
  const [params, setParams] = useState<FilterParams>(() => getInitialParams(type));
  const [showOriginal, setShowOriginal] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setParams(getInitialParams(type));
  }, [type]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    const maxW = 360;
    const maxH = 220;
    const scale = Math.min(maxW / Math.max(1, sourceCanvas.width), maxH / Math.max(1, sourceCanvas.height), 1);
    const pw = Math.max(1, Math.round(sourceCanvas.width * scale));
    const ph = Math.max(1, Math.round(sourceCanvas.height * scale));
    canvas.width = pw;
    canvas.height = ph;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, pw, ph);
    ctx.drawImage(sourceCanvas, 0, 0, pw, ph);
    if (!showOriginal) {
      const img = ctx.getImageData(0, 0, pw, ph);
      // Scale spatial offsets proportionally for preview accuracy
      const previewParams: FilterParams =
        type === 'offset'
          ? {
              ...params,
              offsetX: Math.round(params.offsetX * scale),
              offsetY: Math.round(params.offsetY * scale),
            }
          : params;
      const filtered = runFilterOnPixels(type, img.data, pw, ph, previewParams);
      img.data.set(filtered);
      ctx.putImageData(img, 0, 0);
    }
  }, [type, sourceCanvas, params, showOriginal]);

  const set = <K extends keyof FilterParams>(key: K, val: FilterParams[K]) => {
    setParams((prev) => ({ ...prev, [key]: val }));
  };

  const slider = (
    label: string,
    key: keyof FilterParams,
    min: number,
    max: number,
    step = 1,
    suffix = '',
  ) => (
    <label key={String(key)} className="block space-y-1">
      <div className="flex justify-between text-[11px]">
        <span className="text-[var(--ps-text-muted)]">{label}</span>
        <span className="font-mono-num">
          {String(params[key])}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={Number(params[key])}
        onChange={(e) => set(key, Number(e.target.value) as never)}
        className="w-full ps-slider"
      />
    </label>
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={TITLES[type]}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4 max-md:items-end max-md:p-0 max-md:bg-black/15 max-md:backdrop-blur-none"
    >
      <div className="shoal-modal w-full max-w-md rounded-xl overflow-hidden flex flex-col max-h-[88dvh] max-md:max-w-none max-md:max-h-[58dvh] max-md:rounded-t-2xl max-md:rounded-b-none">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold text-[var(--ps-text)]">{TITLES[type]}</h2>
          <button
            type="button"
            aria-label="Close filter dialog"
            onClick={onClose}
            className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 max-md:p-3 space-y-3 flex-1 min-h-0 overflow-y-auto">
          {/* Live Split/Before Preview */}
          <div className="bg-[var(--ps-bg-app)] border border-[var(--ps-border)] rounded p-2 flex flex-col items-center gap-1.5">
            <canvas
              ref={previewRef}
              className="max-w-full max-h-[210px] max-md:max-h-[112px] ps-checkerboard border border-black/40 rounded-sm"
            />
            <div className="w-full flex items-center justify-between text-[10px] text-[var(--ps-text-muted)]">
              <span>Live Filter Preview</span>
              <button
                type="button"
                onMouseDown={() => setShowOriginal(true)}
                onMouseUp={() => setShowOriginal(false)}
                onMouseLeave={() => setShowOriginal(false)}
                onClick={() => setShowOriginal((v) => !v)}
                className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] cursor-pointer"
              >
                {showOriginal ? 'Showing Original' : 'Compare Original'}
              </button>
            </div>
          </div>

          {/* Filter-specific Controls */}
          <div className="space-y-2.5">
            {type === 'gaussian-blur' && slider('Radius', 'radius', 1, 30, 1, 'px')}
            {type === 'motion-blur' && (
              <>
                {slider('Distance', 'distance', 1, 50, 1, 'px')}
                {slider('Angle', 'angle', 0, 360, 1, '°')}
              </>
            )}
            {type === 'radial-blur' && (
              <>
                <div className="flex items-center gap-1.5">
                  {(['zoom', 'spin'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => set('radialMode', m)}
                      className={`flex-1 py-1.5 rounded text-[11px] font-medium capitalize cursor-pointer border ${
                        params.radialMode === m
                          ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                          : 'bg-[var(--ps-bg-control)] text-[var(--ps-text)] border-[var(--ps-border-subtle)]'
                      }`}
                    >
                      {m} Blur
                    </button>
                  ))}
                </div>
                {slider('Amount', 'amount', 1, 100, 1, '%')}
              </>
            )}
            {type === 'surface-blur' && (
              <>
                {slider('Radius', 'radius', 1, 12, 1, 'px')}
                {slider('Edge Threshold', 'threshold', 5, 100, 1, ' levels')}
              </>
            )}
            {type === 'sharpen' && (
              <>
                {slider('Amount', 'amount', 10, 300, 5, '%')}
                {slider('Radius', 'radius', 1, 10, 1, 'px')}
                {slider('Threshold', 'threshold', 0, 64, 1, ' levels')}
              </>
            )}
            {type === 'high-pass' && (
              <>
                {slider('Radius', 'radius', 1, 40, 1, 'px')}
                <p className="text-[10px] text-[var(--ps-text-muted)]">
                  Tip: Duplicate your layer, run High Pass (2–6px), and set Blend Mode to Overlay or Soft Light for razor-sharp detail.
                </p>
              </>
            )}
            {type === 'noise' && (
              <>
                {slider('Amount', 'amount', 1, 100, 1, '%')}
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.monochrome}
                    onChange={(e) => set('monochrome', e.target.checked)}
                  />
                  <span>Monochromatic Film Grain</span>
                </label>
              </>
            )}
            {type === 'pixelate' && slider('Cell Size', 'cellSize', 2, 64, 1, 'px')}
            {type === 'halftone' && (
              <>
                {slider('Dot Screen Size', 'cellSize', 3, 24, 1, 'px')}
                {slider('Screen Angle', 'angle', 0, 90, 1, '°')}
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.monochrome}
                    onChange={(e) => set('monochrome', e.target.checked)}
                  />
                  <span>Manga Monochrome Ink Dots</span>
                </label>
              </>
            )}
            {type === 'chromatic-aberration' && (
              <>
                {slider('RGB Fringe Shift', 'distance', 1, 28, 1, 'px')}
                {slider('Prism Angle', 'angle', 0, 360, 1, '°')}
              </>
            )}
            {type === 'oil-paint' && slider('Brush Stylization Radius', 'radius', 1, 6, 1, 'px')}
            {type === 'offset' && (
              <>
                {slider('Horizontal Wrap', 'offsetX', -Math.round(sourceCanvas.width / 2), Math.round(sourceCanvas.width / 2), 1, 'px')}
                {slider('Vertical Wrap', 'offsetY', -Math.round(sourceCanvas.height / 2), Math.round(sourceCanvas.height / 2), 1, 'px')}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setParams((prev) => ({
                        ...prev,
                        offsetX: Math.round(sourceCanvas.width / 2),
                        offsetY: Math.round(sourceCanvas.height / 2),
                      }))
                    }
                    className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
                  >
                    Center Seam (50% / 50%)
                  </button>
                </div>
              </>
            )}
            {type === 'emboss' && slider('Relief Strength', 'strength', 5, 100, 1, '%')}
            {type === 'vignette' && (
              <>
                {slider('Strength', 'strength', 0, 100, 1, '%')}
                {slider('Spread', 'radius', 1, 20, 1)}
              </>
            )}
            {type === 'brightness-contrast' && (
              <>
                {slider('Brightness', 'brightness', -100, 100, 1)}
                {slider('Contrast', 'contrast', -100, 100, 1)}
              </>
            )}
            {type === 'hue-saturation' && (
              <>
                {slider('Hue', 'hue', -180, 180, 1, '°')}
                {slider('Saturation', 'saturation', -100, 100, 1)}
                {slider('Lightness', 'lightness', -100, 100, 1)}
              </>
            )}
            {type === 'levels' && (
              <>
                {slider('Input Shadows (Black)', 'inBlack', 0, 200, 1)}
                {slider('Midtones (Gamma)', 'gamma', 0.2, 3.0, 0.05)}
                {slider('Input Highlights (White)', 'inWhite', 55, 255, 1)}
              </>
            )}
            {type === 'color-balance' && (
              <>
                {slider('Cyan — Red', 'cyanRed', -100, 100, 1)}
                {slider('Magenta — Green', 'magentaGreen', -100, 100, 1)}
                {slider('Yellow — Blue', 'yellowBlue', -100, 100, 1)}
              </>
            )}
            {type === 'threshold' && slider('Threshold Level', 'threshold', 1, 254, 1)}
            {type === 'posterize' && slider('Color Levels', 'levels', 2, 16, 1)}
            {type === 'black-and-white' && (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                <div className="flex flex-wrap gap-1 pb-1">
                  {[
                    { name: 'Default', v: { bwReds: 40, bwYellows: 60, bwGreens: 40, bwCyans: 60, bwBlues: 20, bwMagentas: 80 } },
                    { name: 'High Contrast Red', v: { bwReds: 110, bwYellows: 90, bwGreens: 10, bwCyans: -20, bwBlues: -40, bwMagentas: 50 } },
                    { name: 'Infrared', v: { bwReds: -70, bwYellows: 160, bwGreens: 200, bwCyans: 50, bwBlues: -90, bwMagentas: -30 } },
                    { name: 'Darker Sky', v: { bwReds: 45, bwYellows: 70, bwGreens: 45, bwCyans: 15, bwBlues: -30, bwMagentas: 60 } },
                  ].map((pr) => (
                    <button
                      key={pr.name}
                      type="button"
                      onClick={() => setParams((prev) => ({ ...prev, ...pr.v }))}
                      className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10px] cursor-pointer"
                    >
                      {pr.name}
                    </button>
                  ))}
                </div>
                {slider('Reds', 'bwReds', -100, 200, 1, '%')}
                {slider('Yellows', 'bwYellows', -100, 200, 1, '%')}
                {slider('Greens', 'bwGreens', -100, 200, 1, '%')}
                {slider('Cyans', 'bwCyans', -100, 200, 1, '%')}
                {slider('Blues', 'bwBlues', -100, 200, 1, '%')}
                {slider('Magentas', 'bwMagentas', -100, 200, 1, '%')}
              </div>
            )}
            {type === 'channel-mixer' && (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.monochrome}
                    onChange={(e) => set('monochrome', e.target.checked)}
                  />
                  <span>Monochrome Output (uses Red row mix)</span>
                </label>
                <div className="text-[10px] font-semibold text-red-400 uppercase tracking-wider">Output Red Channel</div>
                {slider('Red ← Red', 'cmRR', -150, 200, 1, '%')}
                {slider('Red ← Green', 'cmRG', -150, 200, 1, '%')}
                {slider('Red ← Blue', 'cmRB', -150, 200, 1, '%')}
                {!params.monochrome && (
                  <>
                    <div className="text-[10px] font-semibold text-emerald-400 uppercase tracking-wider pt-1">Output Green Channel</div>
                    {slider('Green ← Red', 'cmGR', -150, 200, 1, '%')}
                    {slider('Green ← Green', 'cmGG', -150, 200, 1, '%')}
                    {slider('Green ← Blue', 'cmGB', -150, 200, 1, '%')}
                    <div className="text-[10px] font-semibold text-sky-400 uppercase tracking-wider pt-1">Output Blue Channel</div>
                    {slider('Blue ← Red', 'cmBR', -150, 200, 1, '%')}
                    {slider('Blue ← Green', 'cmBG', -150, 200, 1, '%')}
                    {slider('Blue ← Blue', 'cmBB', -150, 200, 1, '%')}
                  </>
                )}
              </div>
            )}
            {type === 'selective-color' && (
              <div className="space-y-2.5">
                <label className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ps-text-muted)]">Target Color Range</span>
                  <select
                    aria-label="Selective color target range"
                    value={params.scRange}
                    onChange={(e) => set('scRange', e.target.value as SelectiveColorRange)}
                    className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-2 py-1 text-[11px] capitalize"
                  >
                    {(['reds', 'yellows', 'greens', 'cyans', 'blues', 'magentas', 'whites', 'neutrals', 'blacks'] as SelectiveColorRange[]).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>
                {slider('Cyan', 'scCyan', -100, 100, 1, '%')}
                {slider('Magenta', 'scMagenta', -100, 100, 1, '%')}
                {slider('Yellow', 'scYellow', -100, 100, 1, '%')}
                {slider('Black', 'scBlack', -100, 100, 1, '%')}
              </div>
            )}
            {type === 'shadows-highlights' && (
              <>
                {slider('Lift Shadows', 'shShadows', 0, 100, 1, '%')}
                {slider('Recover Highlights', 'shHighlights', 0, 100, 1, '%')}
                {slider('Midtone Contrast', 'shMidtoneContrast', -50, 50, 1)}
              </>
            )}
            {type === 'spherize' && (
              <>
                {slider('Amount (−Pinch / +Spherize)', 'distortAmount', -100, 100, 1, '%')}
              </>
            )}
            {type === 'twirl' && (
              <>
                {slider('Twirl Angle', 'twirlAngle', -540, 540, 5, '°')}
                {slider('Effect Radius', 'twirlRadius', 15, 100, 1, '%')}
              </>
            )}
            {type === 'wave' && (
              <>
                {slider('Wave Amplitude', 'waveAmplitude', 1, 60, 1, 'px')}
                {slider('Wavelength', 'waveLength', 16, 220, 2, 'px')}
                {slider('Phase Shift', 'angle', 0, 360, 5, '°')}
              </>
            )}
            {type === 'tilt-shift' && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setParams((prev) => ({ ...prev, tsIrisMode: false }))}
                    className={`flex-1 py-1 text-[11px] rounded cursor-pointer ${
                      !params.tsIrisMode ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                    }`}
                  >
                    Tilt-Shift Band
                  </button>
                  <button
                    type="button"
                    onClick={() => setParams((prev) => ({ ...prev, tsIrisMode: true }))}
                    className={`flex-1 py-1 text-[11px] rounded cursor-pointer ${
                      params.tsIrisMode ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                    }`}
                  >
                    Iris Circular Focus
                  </button>
                </div>
                {params.tsIrisMode && slider('Focus Center X', 'tsFocusX', 0, 100, 1, '%')}
                {slider('Focus Center Y', 'tsFocusY', 0, 100, 1, '%')}
                {slider('Sharp Focus Band', 'tsBandSize', 5, 70, 1, '%')}
                {slider('Blur Strength', 'radius', 2, 22, 1, 'px')}
                {slider('Bokeh Highlight Boost', 'tsBokehBoost', 0, 100, 1, '%')}
              </div>
            )}
            {type === 'lens-flare' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1">
                  {(['50mm', 'anamorphic', 'spotlight'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setParams((prev) => ({ ...prev, flareStyle: st }))}
                      className={`py-1 text-[11px] rounded cursor-pointer ${
                        params.flareStyle === st ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      {st === '50mm' ? '50mm Prime' : st === 'anamorphic' ? 'Anamorphic' : 'Spotlight'}
                    </button>
                  ))}
                </div>
                {slider('Light Position X', 'flareX', 0, 100, 1, '%')}
                {slider('Light Position Y', 'flareY', 0, 100, 1, '%')}
                {slider('Brightness / Intensity', 'flareBrightness', 20, 200, 2, '%')}
              </div>
            )}
            {type === 'crystallize' && (
              <>
                {slider('Voronoi Cell Size', 'cellSize', 6, 72, 1, 'px')}
              </>
            )}
            {type === 'poster-edges' && (
              <>
                {slider('Edge Thickness', 'peThickness', 1, 10, 1)}
                {slider('Edge Ink Intensity', 'peIntensity', 1, 10, 1)}
                {slider('Color Posterization', 'pePosterization', 2, 10, 1)}
              </>
            )}
            {type === 'solarize' && (
              <>
                {slider('Solarize Threshold', 'threshold', 10, 245, 1)}
              </>
            )}
            {type === 'gradient-map' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1">
                  {GRADIENT_MAP_PRESETS.map((gp) => (
                    <button
                      key={gp.id}
                      type="button"
                      onClick={() =>
                        setParams((prev) => ({
                          ...prev,
                          gmShadow: gp.shadow,
                          gmMidtone: gp.midtone,
                          gmHighlight: gp.highlight,
                        }))
                      }
                      className="p-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10px] text-left cursor-pointer space-y-1"
                    >
                      <div
                        className="h-2.5 w-full rounded-[2px]"
                        style={{ background: `linear-gradient(90deg, ${gp.shadow}, ${gp.midtone}, ${gp.highlight})` }}
                      />
                      <div className="truncate">{gp.name}</div>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10.5px]">
                  <label className="flex items-center gap-1.5">
                    <span className="text-[var(--ps-text-muted)]">Shadow</span>
                    <input
                      type="color"
                      value={params.gmShadow}
                      onChange={(e) => setParams((prev) => ({ ...prev, gmShadow: e.target.value }))}
                      className="w-6 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="text-[var(--ps-text-muted)]">Mid</span>
                    <input
                      type="color"
                      value={params.gmMidtone}
                      onChange={(e) => setParams((prev) => ({ ...prev, gmMidtone: e.target.value }))}
                      className="w-6 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="text-[var(--ps-text-muted)]">High</span>
                    <input
                      type="color"
                      value={params.gmHighlight}
                      onChange={(e) => setParams((prev) => ({ ...prev, gmHighlight: e.target.value }))}
                      className="w-6 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
                {slider('Blend Intensity', 'amount', 10, 100, 1, '%')}
                <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.gmReverse}
                    onChange={(e) => setParams((prev) => ({ ...prev, gmReverse: e.target.checked }))}
                  />
                  <span>Reverse Gradient Ramp</span>
                </label>
              </div>
            )}
            {type === 'color-grading' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2 text-[10.5px]">
                  <label className="flex items-center gap-1.5">
                    <span className="text-[var(--ps-text-muted)]">Shadows</span>
                    <input
                      type="color"
                      value={params.cgShadowsHex}
                      onChange={(e) => setParams((prev) => ({ ...prev, cgShadowsHex: e.target.value }))}
                      className="w-6 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="text-[var(--ps-text-muted)]">Midtones</span>
                    <input
                      type="color"
                      value={params.cgMidtonesHex}
                      onChange={(e) => setParams((prev) => ({ ...prev, cgMidtonesHex: e.target.value }))}
                      className="w-6 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span className="text-[var(--ps-text-muted)]">Highlights</span>
                    <input
                      type="color"
                      value={params.cgHighlightsHex}
                      onChange={(e) => setParams((prev) => ({ ...prev, cgHighlightsHex: e.target.value }))}
                      className="w-6 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
                {slider('Shadows Tint', 'cgShadowsAmt', 0, 100, 1, '%')}
                {slider('Midtones Tint', 'cgMidtonesAmt', 0, 100, 1, '%')}
                {slider('Highlights Tint', 'cgHighlightsAmt', 0, 100, 1, '%')}
                {slider('Tone Balance', 'cgBalance', -100, 100, 1)}
              </div>
            )}
            {type === 'photo-filter' && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1">
                  {PHOTO_FILTER_PRESETS.map((pf) => (
                    <button
                      key={pf.id}
                      type="button"
                      onClick={() => setParams((prev) => ({ ...prev, pfHex: pf.hex }))}
                      className={`px-1.5 py-1 rounded text-[10px] flex items-center gap-1 cursor-pointer border ${
                        params.pfHex.toLowerCase() === pf.hex.toLowerCase()
                          ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent)] text-white'
                          : 'bg-[var(--ps-bg-control)] border-transparent text-[var(--ps-text-muted)]'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: pf.hex }} />
                      <span className="truncate">{pf.name.replace(' Filter', '')}</span>
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ps-text-muted)]">Custom Gel Color</span>
                  <input
                    type="color"
                    value={params.pfHex}
                    onChange={(e) => setParams((prev) => ({ ...prev, pfHex: e.target.value }))}
                    className="w-8 h-5 rounded bg-transparent cursor-pointer"
                  />
                </label>
                {slider('Filter Density', 'pfDensity', 5, 100, 1, '%')}
                <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.pfPreserveLum}
                    onChange={(e) => setParams((prev) => ({ ...prev, pfPreserveLum: e.target.checked }))}
                  />
                  <span>Preserve Luminosity</span>
                </label>
              </div>
            )}
            {type === 'comic-screentone' && (
              <div className="space-y-2">
                <div className="grid grid-cols-4 gap-1">
                  {(['dots', 'lines', 'crosshatch', 'diamond'] as const).map((pat) => (
                    <button
                      key={pat}
                      type="button"
                      onClick={() => setParams((prev) => ({ ...prev, stPattern: pat }))}
                      className={`py-1 rounded text-[10.5px] capitalize cursor-pointer ${
                        params.stPattern === pat ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      {pat}
                    </button>
                  ))}
                </div>
                {slider('Dot / Line Pitch', 'stFrequency', 4, 24, 1, 'px')}
                {slider('Screen Angle', 'angle', 0, 90, 1, '°')}
                {slider('Ink Contrast', 'contrast', -40, 80, 1)}
                <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.monochrome}
                    onChange={(e) => setParams((prev) => ({ ...prev, monochrome: e.target.checked }))}
                  />
                  <span>Classic Monochrome Manga Ink</span>
                </label>
              </div>
            )}
            {type === 'kuwahara' && (
              <>
                {slider('Brush Abstraction Radius', 'radius', 1, 7, 1, 'px')}
                {slider('Watercolor Capillary Edge', 'kwEdgeDarken', 0, 100, 1, '%')}
              </>
            )}
            {type === 'glitch' && (
              <>
                {slider('RGB Channel Shift', 'glitchShift', 0, 40, 1, 'px')}
                {slider('Horizontal Slice Jitter', 'glitchSlice', 0, 100, 1, '%')}
                {slider('CRT Scanline Intensity', 'glitchScanlines', 0, 100, 1, '%')}
              </>
            )}
            {type === 'bloom' && (
              <>
                {slider('Highlight Threshold', 'bloomThreshold', 15, 95, 1, '%')}
                {slider('Glow Spread Radius', 'radius', 2, 26, 1, 'px')}
                {slider('Bloom Intensity', 'bloomIntensity', 10, 150, 2, '%')}
              </>
            )}
            {type === 'film-halation' && (
              <>
                {slider('Red-Orange Halation Bleed', 'halationAmt', 0, 120, 1, '%')}
                {slider('Halation Spread', 'radius', 2, 20, 1, 'px')}
                {slider('Organic 35mm Grain', 'filmGrain', 0, 60, 1, '%')}
              </>
            )}
            {type === 'dehaze' && (
              <>
                {slider('Atmospheric Dehaze', 'dehazeAmt', -50, 100, 1)}
                {slider('Local Midtone Clarity', 'clarityAmt', 0, 100, 1, '%')}
              </>
            )}
            {type === 'polar-coords' && (
              <div className="grid grid-cols-2 gap-1.5">
                {(['rect-to-polar', 'polar-to-rect'] as const).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setParams((prev) => ({ ...prev, polarMode: pm }))}
                    className={`py-1.5 text-[11px] rounded cursor-pointer ${
                      params.polarMode === pm ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                    }`}
                  >
                    {pm === 'rect-to-polar' ? 'Rectangular → Polar (Tiny Planet)' : 'Polar → Rectangular (Unwrap)'}
                  </button>
                ))}
              </div>
            )}
            {type === 'kaleidoscope' && (
              <>
                {slider('Mirror Segments', 'kaleidoSegments', 3, 24, 1)}
                {slider('Rotation Angle', 'angle', 0, 360, 1, '°')}
              </>
            )}
            {type === 'median-despeckle' && (
              <>
                {slider('Median Kernel Radius (1=3×3, 2=5×5, 3=7×7)', 'radius', 1, 3, 1, 'px')}
              </>
            )}
            {type === 'woodcut' && (
              <>
                {slider('Carving Groove Pitch', 'cellSize', 3, 16, 1, 'px')}
                {slider('Woodblock Grain Angle', 'angle', 0, 90, 1, '°')}
                {slider('Ink Contrast', 'contrast', -40, 80, 1)}
              </>
            )}
            {type === 'duotone' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1">
                  {DUOTONE_PRESETS.map((dp) => (
                    <button
                      key={dp.id}
                      type="button"
                      onClick={() =>
                        setParams((prev) => ({
                          ...prev,
                          duotoneDark: dp.inkDark,
                          duotoneLight: dp.inkLight,
                        }))
                      }
                      className="p-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10px] text-left cursor-pointer space-y-1"
                    >
                      <div
                        className="h-2.5 w-full rounded-[2px]"
                        style={{ background: `linear-gradient(90deg, ${dp.inkDark}, ${dp.inkLight})` }}
                      />
                      <div className="truncate">{dp.name}</div>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                  <label className="flex items-center justify-between">
                    <span className="text-[var(--ps-text-muted)]">Shadow Ink</span>
                    <input
                      type="color"
                      value={params.duotoneDark}
                      onChange={(e) => setParams((prev) => ({ ...prev, duotoneDark: e.target.value }))}
                      className="w-7 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="text-[var(--ps-text-muted)]">Highlight Paper</span>
                    <input
                      type="color"
                      value={params.duotoneLight}
                      onChange={(e) => setParams((prev) => ({ ...prev, duotoneLight: e.target.value }))}
                      className="w-7 h-5 rounded bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
                {slider('Ink Gamma Contrast', 'contrast', -50, 70, 1)}
              </div>
            )}
            {type === 'vibrance' && (
              <>
                {slider('Smart Vibrance (Skin-Safe)', 'vibranceAmt', -100, 100, 1)}
                {slider('Global Saturation', 'saturation', -100, 100, 1)}
              </>
            )}
            {type === 'risograph' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1">
                  {RISO_PRESETS.map((rp) => (
                    <button
                      key={rp.id}
                      type="button"
                      onClick={() => setParams((prev) => ({ ...prev, risoInk1: rp.inkA, risoInk2: rp.inkB }))}
                      className="p-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="flex shrink-0">
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: rp.inkA }} />
                        <span className="w-2.5 h-2.5 rounded-full -ml-1" style={{ backgroundColor: rp.inkB }} />
                      </span>
                      <span className="truncate">{rp.name}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10.5px]">
                  <label className="flex items-center justify-between">
                    <span className="text-[var(--ps-text-muted)]">Plate 1 Ink</span>
                    <input type="color" value={params.risoInk1} onChange={(e) => set('risoInk1', e.target.value)} className="w-7 h-5 rounded bg-transparent cursor-pointer" />
                  </label>
                  <label className="flex items-center justify-between">
                    <span className="text-[var(--ps-text-muted)]">Plate 2 Ink</span>
                    <input type="color" value={params.risoInk2} onChange={(e) => set('risoInk2', e.target.value)} className="w-7 h-5 rounded bg-transparent cursor-pointer" />
                  </label>
                </div>
                {slider('Plate Misregistration', 'risoShiftX', 0, 16, 1, 'px')}
                {slider('Soy Paper Grain', 'risoGrain', 0, 80, 1, '%')}
              </div>
            )}
            {type === 'bayer-dither' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1">
                  {(Object.keys(DITHER_PALETTES) as DitherPaletteId[]).map((pid) => (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => set('ditherPalette', pid)}
                      className={`py-1 px-1.5 rounded text-[10px] cursor-pointer truncate ${
                        params.ditherPalette === pid ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      {DITHER_PALETTES[pid].name}
                    </button>
                  ))}
                </div>
                {slider('Bayer Matrix Spread', 'ditherStrength', 15, 100, 1, '%')}
              </div>
            )}
            {type === 'pencil-sketch' && (
              <>
                {slider('Graphite Contour Weight', 'pencilEdge', 10, 100, 1, '%')}
                {slider('Diagonal Cross-Hatching', 'pencilHatch', 0, 100, 1, '%')}
                {slider('Graphite Purity (vs Color)', 'pencilPaper', 0, 100, 1, '%')}
              </>
            )}
            {type === 'thermal-vision' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-1.5">
                  {(['flir', 'aerochrome'] as const).map((pal) => (
                    <button
                      key={pal}
                      type="button"
                      onClick={() => set('thermalPalette', pal)}
                      className={`py-1.5 text-[11px] rounded cursor-pointer ${
                        params.thermalPalette === pal ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      {pal === 'flir' ? 'FLIR Thermal Camera' : 'Kodak Aerochrome IR'}
                    </button>
                  ))}
                </div>
                {slider('False-Color Intensity', 'thermalContrast', 10, 100, 1, '%')}
              </div>
            )}
            {type === 'lens-distortion' && (
              <>
                {slider('Distortion (−Pincushion / +Barrel)', 'lensStrength', -100, 100, 1)}
                {slider('Edge Zoom Scale', 'lensScale', 70, 140, 1, '%')}
              </>
            )}
            {type === 'starburst' && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1">
                  {([4, 6, 8] as const).map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      onClick={() => set('starPoints', pts)}
                      className={`py-1 text-[11px] rounded cursor-pointer ${
                        params.starPoints === pts ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      {pts}-Point Star
                    </button>
                  ))}
                </div>
                {slider('Highlight Threshold', 'starThreshold', 40, 98, 1, '%')}
                {slider('Ray Length', 'starLength', 6, 60, 1, 'px')}
                {slider('Diffraction Intensity', 'starIntensity', 10, 150, 1, '%')}
              </div>
            )}
            {type === 'motion-echo' && (
              <>
                {slider('Echo Ghost Copies', 'echoCopies', 2, 8, 1)}
                {slider('Trail Distance', 'distance', 4, 80, 1, 'px')}
                {slider('Trail Angle', 'angle', 0, 360, 1, '°')}
                {slider('Trail Persistence', 'echoDecay', 20, 90, 1, '%')}
              </>
            )}
            {type === 'bilateral-denoise' && (
              <>
                {slider('Spatial Radius', 'radius', 1, 4, 1, 'px')}
                {slider('Edge-Preserve Tolerance', 'bilateralSigmaColor', 8, 80, 1)}
              </>
            )}
            {type === 'exposure-offset' && (
              <>
                {slider('Exposure (EV Stops)', 'exposureEv', -4, 4, 0.05, ' EV')}
                {slider('Black Offset', 'exposureOffset', -0.25, 0.25, 0.005)}
                {slider('Gamma Correction', 'exposureGamma', 0.2, 3.0, 0.05)}
              </>
            )}
            {type === 'temp-tint' && (
              <>
                {slider('Temperature (Cool Blue — Warm Amber)', 'kelvinTemp', -100, 100, 1)}
                {slider('Tint (Green — Magenta)', 'kelvinTint', -100, 100, 1)}
              </>
            )}
            {type === 'channel-swap' && (
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['bgr', 'Swap R ↔ B (BGR)'],
                    ['rbg', 'Swap G ↔ B (RBG)'],
                    ['grb', 'Swap R ↔ G (GRB)'],
                    ['gbr', 'Cycle RGB → GBR'],
                    ['brg', 'Cycle RGB → BRG'],
                  ] as Array<[ChannelSwapOrder, string]>
                ).map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => set('channelSwapMode', m)}
                    className={`py-1.5 px-2 text-[11px] rounded cursor-pointer ${
                      params.channelSwapMode === m ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'bg-[var(--ps-bg-control)]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setParams(getInitialParams(type))}
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onApply(type, params, TITLES[type])}
              className="px-4 py-1.5 text-xs font-semibold rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white cursor-pointer"
            >
              Apply Filter
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
