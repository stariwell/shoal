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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-md bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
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

        <div className="p-4 space-y-3">
          {/* Live Split/Before Preview */}
          <div className="bg-[var(--ps-bg-app)] border border-[var(--ps-border)] rounded p-2 flex flex-col items-center gap-1.5">
            <canvas
              ref={previewRef}
              className="max-w-full max-h-[210px] ps-checkerboard border border-black/40 rounded-sm"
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
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex items-center justify-between gap-2">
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
