import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { FilterDialogType } from '../types/editor';
import {
  applyBrightnessContrast,
  applyColorBalance,
  applyEmboss,
  applyGaussianBlur,
  applyHueSaturation,
  applyLevels,
  applyMotionBlur,
  applyNoise,
  applyPixelate,
  applyPosterize,
  applySharpen,
  applyThreshold,
  applyVignette,
} from '../engine/filters';

export interface FilterParams {
  p1: number;
  p2: number;
  p3: number;
}

interface FilterSpec {
  title: string;
  sliders: Array<{ key: keyof FilterParams; label: string; min: number; max: number; step?: number; defaultVal: number; unit?: string }>;
}

const FILTER_SPECS: Record<FilterDialogType, FilterSpec> = {
  'gaussian-blur': {
    title: 'Gaussian Blur',
    sliders: [{ key: 'p1', label: 'Radius', min: 0, max: 25, defaultVal: 4, unit: 'px' }],
  },
  'motion-blur': {
    title: 'Motion Blur',
    sliders: [
      { key: 'p1', label: 'Distance', min: 1, max: 32, defaultVal: 10, unit: 'px' },
      { key: 'p2', label: 'Angle', min: -180, max: 180, defaultVal: 0, unit: '°' },
    ],
  },
  sharpen: {
    title: 'Unsharp Mask / Sharpen',
    sliders: [{ key: 'p1', label: 'Amount', min: 0, max: 100, defaultVal: 45, unit: '%' }],
  },
  noise: {
    title: 'Add Noise',
    sliders: [
      { key: 'p1', label: 'Amount', min: 0, max: 100, defaultVal: 20, unit: '%' },
      { key: 'p2', label: 'Monochromatic (0=RGB, 1=Mono)', min: 0, max: 1, defaultVal: 1 },
    ],
  },
  pixelate: {
    title: 'Mosaic Pixelate',
    sliders: [{ key: 'p1', label: 'Cell Size', min: 2, max: 64, defaultVal: 12, unit: 'px' }],
  },
  emboss: {
    title: 'Emboss',
    sliders: [{ key: 'p1', label: 'Strength', min: 10, max: 100, defaultVal: 60, unit: '%' }],
  },
  vignette: {
    title: 'Lens Vignette',
    sliders: [
      { key: 'p1', label: 'Strength', min: 0, max: 100, defaultVal: 55, unit: '%' },
      { key: 'p2', label: 'Radius', min: 10, max: 100, defaultVal: 65, unit: '%' },
    ],
  },
  'brightness-contrast': {
    title: 'Brightness / Contrast',
    sliders: [
      { key: 'p1', label: 'Brightness', min: -100, max: 100, defaultVal: 10 },
      { key: 'p2', label: 'Contrast', min: -100, max: 100, defaultVal: 15 },
    ],
  },
  'hue-saturation': {
    title: 'Hue / Saturation',
    sliders: [
      { key: 'p1', label: 'Hue', min: -180, max: 180, defaultVal: 0, unit: '°' },
      { key: 'p2', label: 'Saturation', min: -100, max: 100, defaultVal: 20 },
      { key: 'p3', label: 'Lightness', min: -100, max: 100, defaultVal: 0 },
    ],
  },
  levels: {
    title: 'Levels',
    sliders: [
      { key: 'p1', label: 'Black Point', min: 0, max: 200, defaultVal: 12 },
      { key: 'p2', label: 'Gamma', min: 0.2, max: 3.0, step: 0.05, defaultVal: 1.0 },
      { key: 'p3', label: 'White Point', min: 55, max: 255, defaultVal: 245 },
    ],
  },
  'color-balance': {
    title: 'Color Balance',
    sliders: [
      { key: 'p1', label: 'Cyan — Red', min: -100, max: 100, defaultVal: 0 },
      { key: 'p2', label: 'Magenta — Green', min: -100, max: 100, defaultVal: 0 },
      { key: 'p3', label: 'Yellow — Blue', min: -100, max: 100, defaultVal: 0 },
    ],
  },
  threshold: {
    title: 'Threshold',
    sliders: [{ key: 'p1', label: 'Threshold Level', min: 0, max: 255, defaultVal: 128 }],
  },
  posterize: {
    title: 'Posterize',
    sliders: [{ key: 'p1', label: 'Levels', min: 2, max: 16, defaultVal: 5 }],
  },
};

export function runFilterOnPixels(
  type: FilterDialogType,
  data: Uint8ClampedArray,
  width: number,
  height: number,
  params: FilterParams,
): Uint8ClampedArray {
  switch (type) {
    case 'gaussian-blur':
      return applyGaussianBlur(data, width, height, params.p1);
    case 'motion-blur':
      return applyMotionBlur(data, width, height, params.p1, params.p2);
    case 'sharpen':
      return applySharpen(data, width, height, params.p1);
    case 'noise':
      return applyNoise(data, params.p1, params.p2 >= 1);
    case 'pixelate':
      return applyPixelate(data, width, height, params.p1);
    case 'emboss':
      return applyEmboss(data, width, height, params.p1);
    case 'vignette':
      return applyVignette(data, width, height, params.p1, params.p2);
    case 'brightness-contrast':
      return applyBrightnessContrast(data, params.p1, params.p2);
    case 'hue-saturation':
      return applyHueSaturation(data, params.p1, params.p2, params.p3);
    case 'levels':
      return applyLevels(data, params.p1, params.p2, params.p3);
    case 'color-balance':
      return applyColorBalance(data, params.p1, params.p2, params.p3);
    case 'threshold':
      return applyThreshold(data, params.p1);
    case 'posterize':
      return applyPosterize(data, params.p1);
  }
}

interface FilterModalProps {
  filterType: FilterDialogType;
  sourceCanvas: HTMLCanvasElement;
  onApply: (type: FilterDialogType, params: FilterParams, title: string) => void;
  onClose: () => void;
}

export const FilterModal: React.FC<FilterModalProps> = ({ filterType, sourceCanvas, onApply, onClose }) => {
  const spec = FILTER_SPECS[filterType];
  const [params, setParams] = useState<FilterParams>(() => {
    const init: FilterParams = { p1: 0, p2: 0, p3: 0 };
    spec.sliders.forEach((s) => {
      init[s.key] = s.defaultVal;
    });
    return init;
  });
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = previewRef.current;
    if (!c) return;
    const maxW = 380;
    const scale = Math.min(1, maxW / Math.max(1, sourceCanvas.width));
    const pw = Math.max(1, Math.round(sourceCanvas.width * scale));
    const ph = Math.max(1, Math.round(sourceCanvas.height * scale));
    c.width = pw;
    c.height = ph;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(sourceCanvas, 0, 0, pw, ph);
    const img = ctx.getImageData(0, 0, pw, ph);
    const processed = runFilterOnPixels(filterType, img.data, pw, ph, params);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), pw, ph), 0, 0);
  }, [filterType, sourceCanvas, params]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={spec.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="w-full max-w-md bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <h2 className="text-xs font-semibold">{spec.title}</h2>
          <button
            type="button"
            aria-label="Close filter dialog"
            onClick={onClose}
            className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <div className="bg-[var(--ps-bg-app)] border border-[var(--ps-border)] rounded p-2 flex items-center justify-center ps-checkerboard min-h-[160px]">
            <canvas ref={previewRef} className="max-w-full max-h-[210px] rounded shadow" />
          </div>

          <div className="space-y-3">
            {spec.sliders.map((s) => (
              <label key={s.key} className="block space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--ps-text-muted)]">{s.label}</span>
                  <span className="font-mono-num text-[var(--ps-text)]">
                    {params[s.key]}
                    {s.unit || ''}
                  </span>
                </div>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step || 1}
                  value={params[s.key]}
                  onChange={(e) => setParams((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))}
                  className="w-full ps-slider"
                />
              </label>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--ps-border)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => onApply(filterType, params, spec.title)}
              className="px-4 py-1.5 text-xs font-medium rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white cursor-pointer"
            >
              Apply Filter
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
