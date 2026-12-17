import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Columns2,
  Eye,
  RotateCcw,
  Sliders,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type { Layer } from '../types/editor';
import {
  applyCameraRaw,
  CAMERA_RAW_PRESETS,
  computeAutoCameraRaw,
  DEFAULT_CAMERA_RAW_PARAMS,
  type CameraRawParams,
} from '../engine/cameraRaw';
import { ShoalLogo } from './ShoalLogo';

interface CameraRawModalProps {
  layer: Layer;
  onApply: (params: CameraRawParams) => void;
  onClose: () => void;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  gradient?: string;
  onChange: (v: number) => void;
  onReset: () => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = '',
  gradient,
  onChange,
  onReset,
}) => {
  const formatted = step < 1 ? `${value > 0 ? '+' : ''}${value.toFixed(2)}${suffix}` : `${value > 0 && min < 0 ? '+' : ''}${value}${suffix}`;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <button
          type="button"
          onDoubleClick={onReset}
          title="Double-click to reset"
          className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer text-left"
        >
          {label}
        </button>
        <span className="font-mono-num text-[10px] text-[var(--ps-text)]">{formatted}</span>
      </div>
      <div className="relative flex items-center">
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          onDoubleClick={onReset}
          onChange={(e) => onChange(Number(e.target.value))}
          style={gradient ? { background: gradient, height: '4px' } : undefined}
          className="w-full ps-slider"
        />
      </div>
    </div>
  );
};

export const CameraRawModal: React.FC<CameraRawModalProps> = ({ layer, onApply, onClose }) => {
  const [params, setParams] = useState<CameraRawParams>({ ...DEFAULT_CAMERA_RAW_PARAMS });
  const [activePresetId, setActivePresetId] = useState<string>('reset');
  const [splitView, setSplitView] = useState(false);
  const [splitPos, setSplitPos] = useState(0.5);
  const [showOriginal, setShowOriginal] = useState(false);
  const [openSections, setOpenSections] = useState({
    presets: true,
    light: true,
    presence: true,
    grading: false,
    detail: false,
  });

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const histCanvasRef = useRef<HTMLCanvasElement>(null);
  const draggingSplitRef = useRef(false);

  // Build scaled preview source once for instant interactive slider performance
  const previewSource = useMemo(() => {
    const maxDim = 760;
    const scale = Math.min(1, maxDim / Math.max(layer.canvas.width, layer.canvas.height));
    const w = Math.max(1, Math.round(layer.canvas.width * scale));
    const h = Math.max(1, Math.round(layer.canvas.height * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) ctx.drawImage(layer.canvas, 0, 0, w, h);
    const imgData = ctx?.getImageData(0, 0, w, h) || new ImageData(w, h);
    return { w, h, data: new Uint8ClampedArray(imgData.data) };
  }, [layer]);

  // Keyboard shortcut: backslash toggles original, Escape closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '\\') setShowOriginal((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Re-render Camera Raw preview + live RGB histogram on param change
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    canvas.width = previewSource.w;
    canvas.height = previewSource.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const processed = applyCameraRaw(previewSource.data, previewSource.w, previewSource.h, params);

    if (showOriginal) {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(previewSource.data), previewSource.w, previewSource.h), 0, 0);
    } else if (splitView) {
      const splitX = Math.round(previewSource.w * splitPos);
      const merged = new Uint8ClampedArray(processed.length);
      for (let y = 0; y < previewSource.h; y++) {
        const row = y * previewSource.w * 4;
        const cut = splitX * 4;
        merged.set(previewSource.data.subarray(row, row + cut), row);
        merged.set(processed.subarray(row + cut, row + previewSource.w * 4), row + cut);
      }
      ctx.putImageData(new ImageData(merged, previewSource.w, previewSource.h), 0, 0);
      // Draw crisp split divider
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(splitX, 0);
      ctx.lineTo(splitX, previewSource.h);
      ctx.stroke();
    } else {
      ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), previewSource.w, previewSource.h), 0, 0);
    }

    // Draw live RGB histogram
    const hCanvas = histCanvasRef.current;
    if (hCanvas) {
      const hCtx = hCanvas.getContext('2d');
      if (hCtx) {
        const binsR = new Uint32Array(256);
        const binsG = new Uint32Array(256);
        const binsB = new Uint32Array(256);
        const binsL = new Uint32Array(256);
        const srcHist = showOriginal ? previewSource.data : processed;
        for (let i = 0; i < srcHist.length; i += 4) {
          if (srcHist[i + 3] < 16) continue;
          const r = srcHist[i];
          const g = srcHist[i + 1];
          const b = srcHist[i + 2];
          binsR[r]++;
          binsG[g]++;
          binsB[b]++;
          binsL[Math.min(255, Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b))]++;
        }
        let maxV = 1;
        for (let i = 2; i < 254; i++) {
          if (binsR[i] > maxV) maxV = binsR[i];
          if (binsG[i] > maxV) maxV = binsG[i];
          if (binsB[i] > maxV) maxV = binsB[i];
        }

        const hw = hCanvas.width;
        const hh = hCanvas.height;
        hCtx.clearRect(0, 0, hw, hh);
        // Subtle tonal zone guide lines
        hCtx.strokeStyle = 'rgba(255,255,255,0.08)';
        hCtx.lineWidth = 1;
        for (let q = 1; q < 4; q++) {
          hCtx.beginPath();
          hCtx.moveTo((hw * q) / 4, 0);
          hCtx.lineTo((hw * q) / 4, hh);
          hCtx.stroke();
        }

        const drawChannel = (bins: Uint32Array, fill: string) => {
          hCtx.beginPath();
          hCtx.moveTo(0, hh);
          for (let i = 0; i < 256; i++) {
            const x = (i / 255) * hw;
            const y = hh - Math.min(1, bins[i] / maxV) * (hh - 4);
            hCtx.lineTo(x, y);
          }
          hCtx.lineTo(hw, hh);
          hCtx.closePath();
          hCtx.fillStyle = fill;
          hCtx.fill();
        };

        hCtx.globalCompositeOperation = 'lighter';
        drawChannel(binsR, 'rgba(239, 68, 68, 0.45)');
        drawChannel(binsG, 'rgba(34, 197, 94, 0.45)');
        drawChannel(binsB, 'rgba(56, 189, 248, 0.45)');
        hCtx.globalCompositeOperation = 'source-over';
        drawChannel(binsL, 'rgba(255, 255, 255, 0.22)');
      }
    }
  }, [params, previewSource, splitView, splitPos, showOriginal]);

  const setParam = <K extends keyof CameraRawParams>(key: K, val: CameraRawParams[K]) => {
    setActivePresetId('custom');
    setParams((prev) => ({ ...prev, [key]: val }));
  };

  const applyPreset = (presetId: string) => {
    const found = CAMERA_RAW_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePresetId(presetId);
    setParams({ ...DEFAULT_CAMERA_RAW_PARAMS, ...found.params });
  };

  const handleAuto = () => {
    const autoParams = computeAutoCameraRaw(previewSource.data);
    setActivePresetId('auto');
    setParams(autoParams);
  };

  const toggleSection = (key: keyof typeof openSections) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateSplitFromClientX = (clientX: number) => {
    const rect = previewCanvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    setSplitPos(Math.max(0.05, Math.min(0.95, (clientX - rect.left) / rect.width)));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Shoal Camera Raw Filter"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5 max-md:items-end max-md:p-0 max-md:bg-black/20"
    >
      <div className="w-full max-w-[1160px] h-[88vh] max-md:h-[82dvh] max-md:rounded-t-2xl max-md:rounded-b-none bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl flex flex-col overflow-hidden">
        {/* Top Studio Header */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoalLogo size={20} />
            <h2 className="text-xs font-semibold tracking-tight flex items-center gap-2">
              <span>Camera Raw Filter</span>
              <span className="text-[10px] font-mono-num text-[var(--ps-text-muted)] font-normal">
                {layer.name} · {layer.canvas.width}×{layer.canvas.height}
              </span>
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleAuto}
              className="px-2.5 py-1 rounded text-[11px] font-medium bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] flex items-center gap-1.5 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" /> Auto Tone
            </button>
            <button
              type="button"
              onClick={() => applyPreset('reset')}
              className="px-2.5 py-1 rounded text-[11px] bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" /> Reset
            </button>
            <button
              type="button"
              aria-label="Close Camera Raw Filter"
              onClick={onClose}
              className="p-1 text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Workspace: Preview Left + Sliders Right */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0">
          {/* Live Interactive Preview Stage */}
          <div className="flex-1 max-md:flex-none max-md:h-[30dvh] bg-[var(--ps-bg-canvas)] flex flex-col min-h-0 relative">
            <div
              className="flex-1 flex items-center justify-center p-2 sm:p-4 overflow-hidden relative select-none"
              onPointerMove={(e) => {
                if (draggingSplitRef.current && splitView) {
                  updateSplitFromClientX(e.clientX);
                }
              }}
              onPointerUp={() => {
                draggingSplitRef.current = false;
              }}
            >
              <div className="relative inline-flex items-center justify-center max-w-full max-h-full shadow-2xl border border-black/40 ps-checkerboard">
                <canvas
                  ref={previewCanvasRef}
                  onPointerDown={(e) => {
                    if (splitView) {
                      draggingSplitRef.current = true;
                      updateSplitFromClientX(e.clientX);
                    }
                  }}
                  className={`max-w-full max-h-[21dvh] md:max-h-[66vh] object-contain block ${splitView ? 'cursor-ew-resize' : ''}`}
                />
                {splitView && (
                  <>
                    <span className="absolute left-2.5 top-2.5 px-2 py-0.5 text-[10px] font-semibold bg-black/65 text-white rounded pointer-events-none">
                      Before
                    </span>
                    <span className="absolute right-2.5 top-2.5 px-2 py-0.5 text-[10px] font-semibold bg-black/65 text-white rounded pointer-events-none">
                      After
                    </span>
                  </>
                )}
                {showOriginal && !splitView && (
                  <span className="absolute left-2.5 top-2.5 px-2 py-0.5 text-[10px] font-semibold bg-black/70 text-amber-300 rounded pointer-events-none">
                    Original (Before)
                  </span>
                )}
              </div>
            </div>

            {/* Bottom Preview Compare Strip */}
            <div className="h-9 px-3 bg-[var(--ps-bg-app)] border-t border-[var(--ps-border)] flex items-center justify-between text-[11px] shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSplitView((v) => !v);
                    setShowOriginal(false);
                  }}
                  className={`px-2 py-1 rounded flex items-center gap-1.5 cursor-pointer ${
                    splitView
                      ? 'bg-[var(--ps-accent)] text-white'
                      : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)]'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" /> Split Wipe
                </button>
                <button
                  type="button"
                  onMouseDown={() => setShowOriginal(true)}
                  onMouseUp={() => setShowOriginal(false)}
                  onMouseLeave={() => setShowOriginal(false)}
                  onClick={() => setShowOriginal((v) => !v)}
                  className={`px-2 py-1 rounded flex items-center gap-1.5 cursor-pointer ${
                    showOriginal
                      ? 'bg-[var(--ps-accent)] text-white'
                      : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)]'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" /> Before / After (\)
                </button>
              </div>
              <span className="text-[10px] text-[var(--ps-text-muted)] hidden sm:inline">
                Double-click any slider label to reset individual value
              </span>
            </div>
          </div>

          {/* Right Panel: Live Histogram + Accordion Controls */}
          <div className="w-full md:w-[320px] flex-1 md:flex-none bg-[var(--ps-bg-panel)] border-t md:border-t-0 md:border-l border-[var(--ps-border)] flex flex-col min-h-0 shrink-0">
            {/* Live RGB Histogram */}
            <div className="p-2.5 sm:p-3 bg-[var(--ps-bg-app)] border-b border-[var(--ps-border)] shrink-0">
              <div className="flex items-center justify-between text-[10px] text-[var(--ps-text-muted)] mb-1">
                <span className="font-semibold uppercase tracking-wider">RGB Histogram</span>
                <span className="font-mono-num">
                  EV {params.exposure >= 0 ? '+' : ''}
                  {params.exposure.toFixed(2)}
                </span>
              </div>
              <canvas
                ref={histCanvasRef}
                width={288}
                height={76}
                className="w-full h-[42px] md:h-[76px] rounded bg-black/45 border border-[var(--ps-border)]"
              />
            </div>

            {/* Scrollable Accordions */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ps-border)]">
              {/* 1. Curated Color Profiles & Presets */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleSection('presets')}
                  className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold bg-[var(--ps-bg-panel-header)] hover:bg-[var(--ps-bg-control)] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" /> Looks &amp; Film Presets
                  </span>
                  {openSections.presets ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {openSections.presets && (
                  <div className="p-2.5 grid grid-cols-2 gap-1.5">
                    {CAMERA_RAW_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyPreset(p.id)}
                        className={`px-2 py-1.5 rounded text-left text-[11px] border transition-colors cursor-pointer ${
                          activePresetId === p.id
                            ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent-bright)] text-[var(--ps-text)] font-semibold'
                            : 'bg-[var(--ps-bg-control)] border-transparent hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)]'
                        }`}
                      >
                        <div className="truncate">{p.name}</div>
                        <div className="text-[9px] text-[var(--ps-text-muted)]">{p.category}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. White Balance & Light */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleSection('light')}
                  className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold bg-[var(--ps-bg-panel-header)] hover:bg-[var(--ps-bg-control)] cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" /> Basic — White Balance &amp; Light
                  </span>
                  {openSections.light ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {openSections.light && (
                  <div className="p-3 space-y-2.5">
                    <SliderRow
                      label="Temperature"
                      value={params.temperature}
                      min={-100}
                      max={100}
                      gradient="linear-gradient(90deg, #2563eb 0%, #64748b 50%, #f59e0b 100%)"
                      onChange={(v) => setParam('temperature', v)}
                      onReset={() => setParam('temperature', 0)}
                    />
                    <SliderRow
                      label="Tint"
                      value={params.tint}
                      min={-100}
                      max={100}
                      gradient="linear-gradient(90deg, #16a34a 0%, #64748b 50%, #d946ef 100%)"
                      onChange={(v) => setParam('tint', v)}
                      onReset={() => setParam('tint', 0)}
                    />
                    <div className="border-t border-[var(--ps-border)] pt-2 space-y-2.5">
                      <SliderRow
                        label="Exposure"
                        value={params.exposure}
                        min={-3.5}
                        max={3.5}
                        step={0.05}
                        suffix=" EV"
                        onChange={(v) => setParam('exposure', v)}
                        onReset={() => setParam('exposure', 0)}
                      />
                      <SliderRow
                        label="Contrast"
                        value={params.contrast}
                        min={-100}
                        max={100}
                        onChange={(v) => setParam('contrast', v)}
                        onReset={() => setParam('contrast', 0)}
                      />
                      <SliderRow
                        label="Highlights"
                        value={params.highlights}
                        min={-100}
                        max={100}
                        onChange={(v) => setParam('highlights', v)}
                        onReset={() => setParam('highlights', 0)}
                      />
                      <SliderRow
                        label="Shadows"
                        value={params.shadows}
                        min={-100}
                        max={100}
                        onChange={(v) => setParam('shadows', v)}
                        onReset={() => setParam('shadows', 0)}
                      />
                      <SliderRow
                        label="Whites"
                        value={params.whites}
                        min={-100}
                        max={100}
                        onChange={(v) => setParam('whites', v)}
                        onReset={() => setParam('whites', 0)}
                      />
                      <SliderRow
                        label="Blacks"
                        value={params.blacks}
                        min={-100}
                        max={100}
                        onChange={(v) => setParam('blacks', v)}
                        onReset={() => setParam('blacks', 0)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Presence */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleSection('presence')}
                  className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold bg-[var(--ps-bg-panel-header)] hover:bg-[var(--ps-bg-control)] cursor-pointer"
                >
                  <span>Presence &amp; Color</span>
                  {openSections.presence ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {openSections.presence && (
                  <div className="p-3 space-y-2.5">
                    <SliderRow label="Texture" value={params.texture} min={-100} max={100} onChange={(v) => setParam('texture', v)} onReset={() => setParam('texture', 0)} />
                    <SliderRow label="Clarity" value={params.clarity} min={-100} max={100} onChange={(v) => setParam('clarity', v)} onReset={() => setParam('clarity', 0)} />
                    <SliderRow label="Dehaze" value={params.dehaze} min={-100} max={100} onChange={(v) => setParam('dehaze', v)} onReset={() => setParam('dehaze', 0)} />
                    <SliderRow label="Vibrance" value={params.vibrance} min={-100} max={100} onChange={(v) => setParam('vibrance', v)} onReset={() => setParam('vibrance', 0)} />
                    <SliderRow label="Saturation" value={params.saturation} min={-100} max={100} onChange={(v) => setParam('saturation', v)} onReset={() => setParam('saturation', 0)} />
                  </div>
                )}
              </div>

              {/* 4. Color Grading (Split Toning) */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleSection('grading')}
                  className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold bg-[var(--ps-bg-panel-header)] hover:bg-[var(--ps-bg-control)] cursor-pointer"
                >
                  <span>Color Grading (Split Toning)</span>
                  {openSections.grading ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {openSections.grading && (
                  <div className="p-3 space-y-2.5">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--ps-text-muted)]">
                      <span>SHADOWS TINT</span>
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/30"
                        style={{ backgroundColor: `hsl(${params.shadowHue}, 85%, 52%)` }}
                      />
                    </div>
                    <SliderRow
                      label="Shadow Hue"
                      value={params.shadowHue}
                      min={0}
                      max={360}
                      suffix="°"
                      gradient="linear-gradient(90deg, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)"
                      onChange={(v) => setParam('shadowHue', v)}
                      onReset={() => setParam('shadowHue', 210)}
                    />
                    <SliderRow label="Shadow Saturation" value={params.shadowSat} min={0} max={100} onChange={(v) => setParam('shadowSat', v)} onReset={() => setParam('shadowSat', 0)} />

                    <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--ps-text-muted)] pt-2 border-t border-[var(--ps-border)]">
                      <span>HIGHLIGHTS TINT</span>
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-white/30"
                        style={{ backgroundColor: `hsl(${params.highlightHue}, 85%, 58%)` }}
                      />
                    </div>
                    <SliderRow
                      label="Highlight Hue"
                      value={params.highlightHue}
                      min={0}
                      max={360}
                      suffix="°"
                      gradient="linear-gradient(90deg, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)"
                      onChange={(v) => setParam('highlightHue', v)}
                      onReset={() => setParam('highlightHue', 42)}
                    />
                    <SliderRow label="Highlight Saturation" value={params.highlightSat} min={0} max={100} onChange={(v) => setParam('highlightSat', v)} onReset={() => setParam('highlightSat', 0)} />
                  </div>
                )}
              </div>

              {/* 5. Detail & Effects */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleSection('detail')}
                  className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold bg-[var(--ps-bg-panel-header)] hover:bg-[var(--ps-bg-control)] cursor-pointer"
                >
                  <span>Detail &amp; Effects</span>
                  {openSections.detail ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
                {openSections.detail && (
                  <div className="p-3 space-y-2.5">
                    <SliderRow label="Sharpening" value={params.sharpening} min={0} max={100} onChange={(v) => setParam('sharpening', v)} onReset={() => setParam('sharpening', 0)} />
                    <SliderRow label="Noise Reduction" value={params.noiseReduction} min={0} max={100} onChange={(v) => setParam('noiseReduction', v)} onReset={() => setParam('noiseReduction', 0)} />
                    <SliderRow label="Post-Crop Vignette" value={params.vignette} min={-100} max={100} onChange={(v) => setParam('vignette', v)} onReset={() => setParam('vignette', 0)} />
                    <SliderRow label="Film Grain" value={params.grain} min={0} max={100} onChange={(v) => setParam('grain', v)} onReset={() => setParam('grain', 0)} />
                  </div>
                )}
              </div>
            </div>

            {/* Footer Actions */}
            <div className="p-3 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 text-xs rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => onApply(params)}
                className="px-5 py-1.5 text-xs font-semibold rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
