import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Layers, Search, SplitSquareHorizontal, X } from 'lucide-react';
import type { FilterDialogType, Layer } from '../types/editor';
import { runPixelFilterByType } from '../engine/smartObjects';

export interface GalleryFilterItem {
  type: FilterDialogType;
  label: string;
  category: 'Stylize & Print' | 'Blur & Focus' | 'Distort & Lens' | 'Color & Tone' | 'Artistic';
  defaultParams: Record<string, number | string | boolean>;
  sliders: Array<{ key: string; label: string; min: number; max: number; step?: number; unit?: string }>;
}

export const VISUAL_FILTER_GALLERY_CATALOG: GalleryFilterItem[] = [
  {
    type: 'risograph',
    label: 'Risograph 2-Plate',
    category: 'Stylize & Print',
    defaultParams: { inkA: '#0057ff', inkB: '#ff3b9a', paper: '#fbf8f1', misalign: 4, grain: 24 },
    sliders: [
      { key: 'misalign', label: 'Misregistration', min: 0, max: 14, unit: 'px' },
      { key: 'grain', label: 'Soy Ink Grain', min: 0, max: 60, unit: '%' },
    ],
  },
  {
    type: 'bayer-dither',
    label: 'Bayer Pixel Dither',
    category: 'Stylize & Print',
    defaultParams: { palette: 'gameboy', strength: 75 },
    sliders: [{ key: 'strength', label: 'Dither Strength', min: 10, max: 100, unit: '%' }],
  },
  {
    type: 'halftone',
    label: 'Newspaper Halftone',
    category: 'Stylize & Print',
    defaultParams: { dotSize: 6 },
    sliders: [{ key: 'dotSize', label: 'Dot Pitch', min: 3, max: 20, unit: 'px' }],
  },
  {
    type: 'comic-screentone',
    label: 'Manga Screentone',
    category: 'Stylize & Print',
    defaultParams: { dotSize: 5, contrast: 145, invert: false },
    sliders: [
      { key: 'dotSize', label: 'Dot Pitch', min: 3, max: 14, unit: 'px' },
      { key: 'contrast', label: 'Ink Contrast', min: 60, max: 220, unit: '%' },
    ],
  },
  {
    type: 'pencil-sketch',
    label: 'Graphite Pencil Sketch',
    category: 'Artistic',
    defaultParams: { strokeDepth: 72, shading: 45, colorTint: false },
    sliders: [
      { key: 'strokeDepth', label: 'Line Depth', min: 15, max: 100, unit: '%' },
      { key: 'shading', label: 'Paper Shading', min: 0, max: 100, unit: '%' },
    ],
  },
  {
    type: 'oil-paint',
    label: 'Impasto Oil Paint',
    category: 'Artistic',
    defaultParams: { radius: 3, levels: 12 },
    sliders: [
      { key: 'radius', label: 'Brush Radius', min: 1, max: 6, unit: 'px' },
      { key: 'levels', label: 'Color Bins', min: 4, max: 24 },
    ],
  },
  {
    type: 'kuwahara',
    label: 'Kuwahara Painterly',
    category: 'Artistic',
    defaultParams: { radius: 3 },
    sliders: [{ key: 'radius', label: 'Facet Radius', min: 1, max: 5, unit: 'px' }],
  },
  {
    type: 'emboss',
    label: 'Bas-Relief Emboss',
    category: 'Artistic',
    defaultParams: { strength: 130 },
    sliders: [{ key: 'strength', label: 'Relief Depth', min: 30, max: 260, unit: '%' }],
  },
  {
    type: 'gaussian-blur',
    label: 'Gaussian Blur',
    category: 'Blur & Focus',
    defaultParams: { radius: 6 },
    sliders: [{ key: 'radius', label: 'Blur Radius', min: 1, max: 30, unit: 'px' }],
  },
  {
    type: 'motion-blur',
    label: 'Directional Motion Blur',
    category: 'Blur & Focus',
    defaultParams: { distance: 18, angle: 0 },
    sliders: [
      { key: 'distance', label: 'Distance', min: 2, max: 60, unit: 'px' },
      { key: 'angle', label: 'Angle', min: -180, max: 180, unit: '°' },
    ],
  },
  {
    type: 'bilateral-denoise',
    label: 'Bilateral Edge Denoise',
    category: 'Blur & Focus',
    defaultParams: { radius: 2, sigmaColor: 30 },
    sliders: [
      { key: 'radius', label: 'Kernel Radius', min: 1, max: 5, unit: 'px' },
      { key: 'sigmaColor', label: 'Edge Preserve', min: 8, max: 90 },
    ],
  },
  {
    type: 'sharpen',
    label: 'Crisp Unsharp Detail',
    category: 'Blur & Focus',
    defaultParams: { amount: 95 },
    sliders: [{ key: 'amount', label: 'Sharpen Amount', min: 10, max: 250, unit: '%' }],
  },
  {
    type: 'lens-distortion',
    label: 'Fisheye / Barrel Lens',
    category: 'Distort & Lens',
    defaultParams: { strength: 40 },
    sliders: [{ key: 'strength', label: 'Distortion', min: -100, max: 100, unit: '%' }],
  },
  {
    type: 'chromatic-aberration',
    label: 'Chromatic RGB Split',
    category: 'Distort & Lens',
    defaultParams: { shift: 8 },
    sliders: [{ key: 'shift', label: 'Channel Shift', min: 1, max: 24, unit: 'px' }],
  },
  {
    type: 'glitch',
    label: 'VHS / Cyber Glitch',
    category: 'Distort & Lens',
    defaultParams: { amount: 40, rgbShift: 12, scanlines: 35 },
    sliders: [
      { key: 'amount', label: 'Slice Tear', min: 5, max: 100, unit: '%' },
      { key: 'rgbShift', label: 'RGB Drift', min: 0, max: 30, unit: 'px' },
    ],
  },
  {
    type: 'motion-echo',
    label: 'Strobe Motion Echo',
    category: 'Distort & Lens',
    defaultParams: { distance: 26, angle: 15, echoes: 4, decay: 60 },
    sliders: [
      { key: 'distance', label: 'Trail Distance', min: 6, max: 80, unit: 'px' },
      { key: 'echoes', label: 'Ghost Count', min: 2, max: 8 },
    ],
  },
  {
    type: 'bloom',
    label: 'Procreate Bloom Glow',
    category: 'Color & Tone',
    defaultParams: { threshold: 68, radius: 10, intensity: 75 },
    sliders: [
      { key: 'threshold', label: 'Threshold', min: 20, max: 95, unit: '%' },
      { key: 'intensity', label: 'Glow Intensity', min: 10, max: 160, unit: '%' },
    ],
  },
  {
    type: 'starburst',
    label: 'Starburst Diffraction',
    category: 'Color & Tone',
    defaultParams: { threshold: 76, points: 6, length: 28, intensity: 80 },
    sliders: [
      { key: 'threshold', label: 'Highlight Floor', min: 40, max: 96, unit: '%' },
      { key: 'length', label: 'Ray Length', min: 8, max: 60, unit: 'px' },
    ],
  },
  {
    type: 'thermal-vision',
    label: 'Thermal FLIR / Aerochrome',
    category: 'Color & Tone',
    defaultParams: { mode: 'flir', contrast: 120 },
    sliders: [{ key: 'contrast', label: 'Thermal Contrast', min: 60, max: 200, unit: '%' }],
  },
  {
    type: 'temp-tint',
    label: 'White Balance Temp/Tint',
    category: 'Color & Tone',
    defaultParams: { temperature: 24, tint: 6 },
    sliders: [
      { key: 'temperature', label: 'Temperature', min: -100, max: 100 },
      { key: 'tint', label: 'Tint', min: -100, max: 100 },
    ],
  },
  {
    type: 'pixelate',
    label: 'Mosaic Pixelate',
    category: 'Stylize & Print',
    defaultParams: { cellSize: 12 },
    sliders: [{ key: 'cellSize', label: 'Block Size', min: 2, max: 48, unit: 'px' }],
  },
  {
    type: 'vignette',
    label: 'Optical Lens Vignette',
    category: 'Color & Tone',
    defaultParams: { amount: 55, feather: 55 },
    sliders: [
      { key: 'amount', label: 'Darkness', min: 10, max: 100, unit: '%' },
      { key: 'feather', label: 'Feather', min: 15, max: 95, unit: '%' },
    ],
  },
  {
    type: 'posterize',
    label: 'Screenprint Posterize',
    category: 'Stylize & Print',
    defaultParams: { levels: 5 },
    sliders: [{ key: 'levels', label: 'Tone Levels', min: 2, max: 16 }],
  },
  {
    type: 'channel-swap',
    label: 'RGB Channel Swap',
    category: 'Color & Tone',
    defaultParams: { order: 'bgr' },
    sliders: [],
  },
];

const CATEGORIES = ['All', 'Stylize & Print', 'Artistic', 'Blur & Focus', 'Distort & Lens', 'Color & Tone'] as const;

interface FilterGalleryModalProps {
  layer: Layer;
  onApply: (
    filterType: FilterDialogType,
    label: string,
    params: Record<string, number | string | boolean>,
    asSmartFilter: boolean,
  ) => void;
  onClose: () => void;
}

export const FilterGalleryModal: React.FC<FilterGalleryModalProps> = ({
  layer,
  onApply,
  onClose,
}) => {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<GalleryFilterItem>(VISUAL_FILTER_GALLERY_CATALOG[0]);
  const [params, setParams] = useState<Record<string, number | string | boolean>>(
    () => ({ ...VISUAL_FILTER_GALLERY_CATALOG[0].defaultParams }),
  );
  const [compareSplit, setCompareSplit] = useState(false);
  const [applyAsSmart, setApplyAsSmart] = useState(Boolean(layer.smartObject));
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // Sample source downscaled RGBA once for instant gallery thumbnails + live main preview
  const sampled = useMemo(() => {
    const maxPreview = 420;
    const srcW = Math.max(1, layer.canvas.width);
    const srcH = Math.max(1, layer.canvas.height);
    const scale = Math.min(1, maxPreview / Math.max(srcW, srcH));
    const pw = Math.max(32, Math.round(srcW * scale));
    const ph = Math.max(32, Math.round(srcH * scale));
    const c = document.createElement('canvas');
    c.width = pw;
    c.height = ph;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx) ctx.drawImage(layer.canvas, 0, 0, pw, ph);
    const previewRgba = ctx ? ctx.getImageData(0, 0, pw, ph).data : new Uint8ClampedArray(pw * ph * 4);

    // Mini 72px thumbnail buffer for snappy non-blocking gallery preview tiles
    const tw = 72;
    const th = Math.max(40, Math.min(72, Math.round((srcH / srcW) * 72)));
    const tc = document.createElement('canvas');
    tc.width = tw;
    tc.height = th;
    const tCtx = tc.getContext('2d', { willReadFrequently: true });
    if (tCtx) {
      tCtx.fillStyle = '#f8fafc';
      tCtx.fillRect(0, 0, tw, th);
      tCtx.drawImage(layer.canvas, 0, 0, tw, th);
    }
    const thumbRgba = tCtx ? tCtx.getImageData(0, 0, tw, th).data : new Uint8ClampedArray(tw * th * 4);

    return { pw, ph, previewRgba, tw, th, thumbRgba };
  }, [layer]);

  // Generate live filter thumbnails asynchronously in small macrotask batches so modal opens instantaneously
  useEffect(() => {
    let cancelled = false;
    const out: Record<string, string> = {};
    const scratch = document.createElement('canvas');
    scratch.width = sampled.tw;
    scratch.height = sampled.th;
    const sCtx = scratch.getContext('2d');
    if (!sCtx) return;

    let idx = 0;
    let timerId = 0;
    const renderBatch = () => {
      if (cancelled) return;
      const end = Math.min(VISUAL_FILTER_GALLERY_CATALOG.length, idx + 3);
      for (; idx < end; idx++) {
        const item = VISUAL_FILTER_GALLERY_CATALOG[idx];
        try {
          const copy = new Uint8ClampedArray(sampled.thumbRgba);
          const res = runPixelFilterByType(copy, sampled.tw, sampled.th, item.type, item.defaultParams);
          sCtx.clearRect(0, 0, sampled.tw, sampled.th);
          sCtx.putImageData(new ImageData(new Uint8ClampedArray(res), sampled.tw, sampled.th), 0, 0);
          out[item.type] = scratch.toDataURL('image/png');
        } catch {
          // ignore
        }
      }
      setThumbs({ ...out });
      if (idx < VISUAL_FILTER_GALLERY_CATALOG.length) {
        timerId = window.setTimeout(renderBatch, 20);
      }
    };
    timerId = window.setTimeout(renderBatch, 30);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [sampled]);

  // Render live high-res preview canvas whenever selected filter or params change
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    canvas.width = sampled.pw;
    canvas.height = sampled.ph;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const previewInput = new Uint8ClampedArray(sampled.previewRgba);
    const filtered = runPixelFilterByType(previewInput, sampled.pw, sampled.ph, selected.type, params);
    ctx.clearRect(0, 0, sampled.pw, sampled.ph);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(filtered), sampled.pw, sampled.ph), 0, 0);

    if (compareSplit) {
      const halfW = Math.floor(sampled.pw / 2);
      const origCanvas = document.createElement('canvas');
      origCanvas.width = sampled.pw;
      origCanvas.height = sampled.ph;
      origCanvas.getContext('2d')?.putImageData(
        new ImageData(new Uint8ClampedArray(sampled.previewRgba), sampled.pw, sampled.ph),
        0,
        0,
      );
      ctx.drawImage(origCanvas, 0, 0, halfW, sampled.ph, 0, 0, halfW, sampled.ph);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(halfW, 0);
      ctx.lineTo(halfW, sampled.ph);
      ctx.stroke();
    }
  }, [sampled, selected, params, compareSplit]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return VISUAL_FILTER_GALLERY_CATALOG.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (q && !item.label.toLowerCase().includes(q) && !item.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, search]);

  return (
    <div
      data-testid="filter-gallery-modal"
      role="dialog"
      aria-label="Visual Filter Gallery"
      className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 p-4 max-md:items-end max-md:p-0 max-md:bg-black/20"
    >
      <div className="shoal-modal w-full max-w-[980px] h-[86vh] max-md:h-[80dvh] max-md:rounded-t-2xl max-md:rounded-b-none rounded-xl overflow-hidden flex flex-col text-[12px] text-[var(--ps-text)]">
        {/* Header */}
        <div className="px-4 py-3 max-md:py-2 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-semibold text-[13.5px] whitespace-nowrap">Filter Gallery</h2>
            <span className="text-[11px] text-[var(--ps-text-muted)] truncate hidden sm:inline">
              {VISUAL_FILTER_GALLERY_CATALOG.length} live filters · {layer.name}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ps-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search filters"
                placeholder="Search filters..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-2.5 py-1 w-32 sm:w-48 rounded-md bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] text-[11.5px] focus:outline-none focus:border-[var(--ps-accent-bright)]"
              />
            </div>
            <button
              type="button"
              aria-label="Close Filter Gallery"
              onClick={onClose}
              className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-4 py-2 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border-subtle)] flex items-center gap-1 overflow-x-auto shrink-0">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-3 py-1 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-[var(--ps-accent)] text-white'
                  : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Main Split: Preview Left, Thumbnail Grid + Sliders Right */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Live Preview Stage */}
          <div className="md:w-[46%] shrink-0 max-md:max-h-[34dvh] max-md:overflow-y-auto bg-[var(--ps-bg-canvas)] border-b md:border-b-0 md:border-r border-[var(--ps-border)] flex flex-col p-2.5 sm:p-3 gap-2">
            <div className="flex-1 min-h-[110px] md:min-h-[200px] max-md:max-h-[145px] rounded-lg border border-[var(--ps-border-subtle)] checkerboard flex items-center justify-center overflow-hidden p-2">
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-full object-contain rounded shadow-md"
              />
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium">{selected.label}</span>
              <button
                type="button"
                onClick={() => setCompareSplit((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] cursor-pointer ${
                  compareSplit
                    ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent-bright)] text-[var(--ps-text)]'
                    : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)]'
                }`}
              >
                <SplitSquareHorizontal className="w-3.5 h-3.5" />
                <span>{compareSplit ? 'Split: Before / After' : 'Compare Split'}</span>
              </button>
            </div>

            {/* Active Filter Controls */}
            <div className="space-y-2.5 pt-2 border-t border-[var(--ps-border-subtle)]">
              {selected.sliders.length === 0 ? (
                <div className="text-[11px] text-[var(--ps-text-muted)]">
                  Instant optical preset — click Apply to commit.
                </div>
              ) : (
                selected.sliders.map((s) => {
                  const val = typeof params[s.key] === 'number' ? (params[s.key] as number) : s.min;
                  return (
                    <label key={s.key} className="block space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--ps-text-muted)]">{s.label}</span>
                        <span className="font-mono-num">
                          {val}
                          {s.unit || ''}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={s.min}
                        max={s.max}
                        step={s.step || 1}
                        value={val}
                        onChange={(e) => setParams((prev) => ({ ...prev, [s.key]: Number(e.target.value) }))}
                        className="w-full ps-slider"
                      />
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Live Thumbnail Grid */}
          <div className="flex-1 p-3 overflow-y-auto">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {filteredItems.map((item) => {
                const isActive = selected.type === item.type;
                const thumbSrc = thumbs[item.type];
                return (
                  <button
                    key={item.type}
                    type="button"
                    data-testid={`gallery-filter-${item.type}`}
                    onClick={() => {
                      setSelected(item);
                      setParams({ ...item.defaultParams });
                    }}
                    className={`flex flex-col rounded-lg border overflow-hidden text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-[var(--ps-accent-bright)] ring-1 ring-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]'
                        : 'border-[var(--ps-border-subtle)] bg-[var(--ps-bg-app)] hover:border-[var(--ps-text-muted)]'
                    }`}
                  >
                    <div className="w-full aspect-[4/3] checkerboard flex items-center justify-center overflow-hidden">
                      {thumbSrc ? (
                        <img src={thumbSrc} alt={item.label} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-[var(--ps-bg-control)] animate-pulse" />
                      )}
                    </div>
                    <div className="px-2 py-1.5">
                      <div className="text-[11px] font-medium truncate">{item.label}</div>
                      <div className="text-[9.5px] text-[var(--ps-text-muted)] truncate">{item.category}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 text-[11.5px] cursor-pointer">
            <input
              type="checkbox"
              data-testid="gallery-smart-filter-checkbox"
              checked={applyAsSmart}
              onChange={(e) => setApplyAsSmart(e.target.checked)}
            />
            <Layers className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" />
            <span>
              {layer.smartObject
                ? 'Append as Non-Destructive Smart Filter'
                : 'Convert to Smart Object & Apply Non-Destructively'}
            </span>
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-md bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11.5px] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="filter-gallery-apply-btn"
              onClick={() => onApply(selected.type, selected.label, params, applyAsSmart)}
              className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[11.5px] font-medium cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" /> Apply Filter
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
