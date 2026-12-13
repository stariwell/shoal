import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, Layers, Sparkles, Upload, Wand2, X } from 'lucide-react';
import type { VectorShape } from '../types/editor';
import {
  DEFAULT_TRACE_OPTIONS,
  TRACE_PRESETS,
  generateVectorInkSplat,
  traceImageToVectors,
} from '../engine/vectorTrace';
import type { TracePresetId, VectorTraceOptions, VectorTraceResult } from '../engine/vectorTrace';
import { renderVectorShapeToContext, vectorShapesToSvg } from '../engine/vector';

interface VectorTraceModalProps {
  sourceCanvas: HTMLCanvasElement;
  docWidth: number;
  docHeight: number;
  onCommitVectors: (shapes: VectorShape[], layerName: string) => void;
  onSetTracingRef: (dataUrl: string, name: string) => void;
  onClose: () => void;
}

export const VectorTraceModal: React.FC<VectorTraceModalProps> = ({
  sourceCanvas,
  docWidth,
  docHeight,
  onCommitVectors,
  onSetTracingRef,
  onClose,
}) => {
  const [options, setOptions] = useState<VectorTraceOptions>(DEFAULT_TRACE_OPTIONS);
  const [viewMode, setViewMode] = useState<'vector' | 'overlay' | 'source'>('vector');
  const [sourceName, setSourceName] = useState('Active Canvas');
  const [sourceVersion, setSourceVersion] = useState(0);
  const [result, setResult] = useState<VectorTraceResult | null>(null);

  const workingSourceRef = useRef<HTMLCanvasElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  // Initialize working source canvas from active document
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = docWidth;
    c.height = docHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(sourceCanvas, 0, 0, docWidth, docHeight);
    }
    workingSourceRef.current = c;
    setSourceVersion((v) => v + 1);
  }, [sourceCanvas, docWidth, docHeight]);

  // Run hyper-detail vector tracing whenever options or source change
  useEffect(() => {
    const src = workingSourceRef.current;
    if (!src) return;
    const ctx = src.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const timer = window.setTimeout(() => {
      const imgData = ctx.getImageData(0, 0, src.width, src.height);
      const traced = traceImageToVectors(imgData.data, src.width, src.height, options, 340);
      setResult(traced);
    }, 30);

    return () => window.clearTimeout(timer);
  }, [options, sourceVersion]);

  // Render preview canvas
  useEffect(() => {
    const pCanvas = previewCanvasRef.current;
    const src = workingSourceRef.current;
    if (!pCanvas || !src) return;
    const ctx = pCanvas.getContext('2d');
    if (!ctx) return;

    const pw = pCanvas.width;
    const ph = pCanvas.height;
    ctx.clearRect(0, 0, pw, ph);

    const scale = Math.min((pw - 24) / Math.max(1, src.width), (ph - 24) / Math.max(1, src.height));
    const dw = src.width * scale;
    const dh = src.height * scale;
    const ox = (pw - dw) / 2;
    const oy = (ph - dh) / 2;

    // Subtle artboard card background
    ctx.fillStyle = options.ignoreWhiteBg && viewMode === 'vector' ? '#f8fafc' : '#1b1b1b';
    ctx.fillRect(ox, oy, dw, dh);

    if (viewMode === 'source' || viewMode === 'overlay') {
      ctx.save();
      ctx.globalAlpha = viewMode === 'overlay' ? 0.35 : 1;
      ctx.drawImage(src, ox, oy, dw, dh);
      ctx.restore();
    }

    if ((viewMode === 'vector' || viewMode === 'overlay') && result) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);
      for (const shape of result.shapes) {
        renderVectorShapeToContext(ctx, shape);
      }
      ctx.restore();
    }
  }, [result, viewMode, options.ignoreWhiteBg, sourceVersion]);

  const applyPreset = (presetId: TracePresetId) => {
    const p = TRACE_PRESETS[presetId];
    setOptions((prev) => ({ ...prev, preset: presetId, ...p.options }));
  };

  const handleUploadRef = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = docWidth;
        c.height = docHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, docWidth, docHeight);
          const scale = Math.min((docWidth * 0.88) / img.width, (docHeight * 0.88) / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, (docWidth - dw) / 2, (docHeight - dh) / 2, dw, dh);
        }
        workingSourceRef.current = c;
        setSourceName(file.name);
        setSourceVersion((v) => v + 1);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const loadSyntheticSplatSource = () => {
    const c = document.createElement('canvas');
    c.width = docWidth;
    c.height = docHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, docWidth, docHeight);
      const splats = generateVectorInkSplat(docWidth / 2, docHeight / 2, Math.min(docWidth, docHeight) * 0.24, '#0f172a', 77);
      for (const s of splats) renderVectorShapeToContext(ctx, s);
      // Add crisp crest cutout inside splat
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(docWidth / 2, docHeight / 2 - 54);
      ctx.lineTo(docWidth / 2 + 48, docHeight / 2 + 38);
      ctx.lineTo(docWidth / 2 - 48, docHeight / 2 + 38);
      ctx.closePath();
      ctx.fill();
    }
    workingSourceRef.current = c;
    setSourceName('Hyper Ink Splat Crest');
    applyPreset('ink-splat');
    setSourceVersion((v) => v + 1);
  };

  const handleDownloadSvg = () => {
    if (!result || result.shapes.length === 0) return;
    const svg = vectorShapesToSvg(result.shapes, docWidth, docHeight);
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sourceName.replace(/[^a-zA-Z0-9_-]/g, '_')}_traced.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hyper-Detail Vector Tracing Studio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 md:p-6"
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl flex flex-col overflow-hidden text-xs">
        {/* Header */}
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Wand2 className="w-4 h-4 text-[#31A8FF]" />
            <h2 className="font-semibold text-[13px]">Image Trace &amp; Hyper-Detail Logo Vectorizer</h2>
            <span className="text-[10px] text-[var(--ps-text-muted)] hidden sm:inline">
              · Source: {sourceName}
            </span>
          </div>
          <button
            type="button"
            aria-label="Close vector tracing studio"
            onClick={onClose}
            className="p-1 text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left: Live Vector Preview */}
          <div className="lg:col-span-7 flex flex-col bg-[#161616] border-b lg:border-b-0 lg:border-r border-[var(--ps-border)] p-3 gap-2.5 min-h-[260px]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[var(--ps-bg-panel)] p-0.5 rounded border border-[var(--ps-border)]">
                {(
                  [
                    ['vector', 'Traced Vectors'],
                    ['overlay', 'Overlay Ref'],
                    ['source', 'Original Ref'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setViewMode(m)}
                    className={`px-2.5 py-1 rounded text-[11px] cursor-pointer ${
                      viewMode === m ? 'bg-[var(--ps-accent)] text-white font-medium' : 'text-[var(--ps-text-muted)] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadRef}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Load Reference Image
                </button>
                <button
                  type="button"
                  onClick={loadSyntheticSplatSource}
                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#31A8FF]" /> Demo Ink Splat
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex items-center justify-center ps-checkerboard rounded border border-[var(--ps-border)] overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                width={620}
                height={380}
                data-testid="vector-trace-preview"
                className="w-full h-full object-contain"
              />
            </div>

            {/* Live Vector Metrics & Extracted Palette */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ps-text-muted)]">
              <div className="flex items-center gap-3 font-mono-num">
                <span>Paths: <strong className="text-[var(--ps-text)]">{result?.pathCount ?? 0}</strong></span>
                <span>Bezier Anchors: <strong className="text-[var(--ps-text)]">{result?.anchorCount ?? 0}</strong></span>
                <span>{result?.elapsedMs ?? 0}ms</span>
              </div>
              {result && result.palette.length > 0 && (
                <div className="flex items-center gap-1">
                  {result.palette.slice(0, 12).map((hex, i) => (
                    <span
                      key={`${hex}_${i}`}
                      title={hex}
                      className="w-3.5 h-3.5 rounded-[2px] border border-white/25"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Hyper-Detail Controls */}
          <div className="lg:col-span-5 p-3.5 overflow-y-auto space-y-3.5">
            {/* Presets */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--ps-text-muted)]">Tracing Presets</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(TRACE_PRESETS) as TracePresetId[]).map((pid) => {
                  const p = TRACE_PRESETS[pid];
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => applyPreset(pid)}
                      className={`p-2 rounded border text-left cursor-pointer transition-colors ${
                        options.preset === pid
                          ? 'border-[#31A8FF] bg-[var(--ps-accent-soft)]'
                          : 'border-[var(--ps-border)] bg-[var(--ps-bg-app)] hover:bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      <div className="font-semibold text-[11px] truncate">{p.label}</div>
                      <div className="text-[10px] text-[var(--ps-text-muted)] line-clamp-1">{p.description}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mode & Output Style */}
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-[var(--ps-text-muted)]">Color Mode</span>
                <select
                  aria-label="Vector trace color mode"
                  value={options.mode}
                  onChange={(e) => setOptions((o) => ({ ...o, mode: e.target.value as VectorTraceOptions['mode'] }))}
                  className="w-full px-2 py-1 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                >
                  <option value="color">Multi-Color Palette</option>
                  <option value="monochrome">Monochrome / Ink Splat</option>
                  <option value="line-art">Edge Line Art</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] text-[var(--ps-text-muted)]">Output Paths</span>
                <select
                  aria-label="Vector trace output style"
                  value={options.outputStyle}
                  onChange={(e) => setOptions((o) => ({ ...o, outputStyle: e.target.value as VectorTraceOptions['outputStyle'] }))}
                  className="w-full px-2 py-1 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                >
                  <option value="fill">Filled Bezier Shapes</option>
                  <option value="stroke">Wireframe Outlines</option>
                  <option value="both">Fills + Crisp Strokes</option>
                </select>
              </label>
            </div>

            {/* Fine-Tuning Sliders */}
            <div className="space-y-2 pt-1 border-t border-[var(--ps-border)]">
              {options.mode === 'color' ? (
                <label className="flex items-center gap-2">
                  <span className="w-28 text-[var(--ps-text-muted)]">Colors</span>
                  <input
                    type="range"
                    min={2}
                    max={24}
                    value={options.colorCount}
                    onChange={(e) => setOptions((o) => ({ ...o, colorCount: Number(e.target.value) }))}
                    className="flex-1 ps-slider"
                  />
                  <span className="w-10 text-right font-mono-num">{options.colorCount}</span>
                </label>
              ) : (
                <label className="flex items-center gap-2">
                  <span className="w-28 text-[var(--ps-text-muted)]">Threshold</span>
                  <input
                    type="range"
                    min={15}
                    max={240}
                    value={options.threshold}
                    onChange={(e) => setOptions((o) => ({ ...o, threshold: Number(e.target.value) }))}
                    className="flex-1 ps-slider"
                  />
                  <span className="w-10 text-right font-mono-num">{options.threshold}</span>
                </label>
              )}

              <label className="flex items-center gap-2">
                <span className="w-28 text-[var(--ps-text-muted)]">Detail Tightness</span>
                <input
                  type="range"
                  aria-label="Detail tightness epsilon"
                  min={0.35}
                  max={5}
                  step={0.05}
                  value={options.detailEpsilon}
                  onChange={(e) => setOptions((o) => ({ ...o, detailEpsilon: Number(e.target.value) }))}
                  className="flex-1 ps-slider"
                />
                <span className="w-10 text-right font-mono-num">{options.detailEpsilon.toFixed(2)}px</span>
              </label>

              <label className="flex items-center gap-2">
                <span className="w-28 text-[var(--ps-text-muted)]">Corner Sharpness</span>
                <input
                  type="range"
                  aria-label="Corner sharpness angle"
                  min={30}
                  max={160}
                  value={options.cornerAngleDeg}
                  onChange={(e) => setOptions((o) => ({ ...o, cornerAngleDeg: Number(e.target.value) }))}
                  className="flex-1 ps-slider"
                />
                <span className="w-10 text-right font-mono-num">{options.cornerAngleDeg}°</span>
              </label>

              <label className="flex items-center gap-2">
                <span className="w-28 text-[var(--ps-text-muted)]">Min Splat / Noise</span>
                <input
                  type="range"
                  aria-label="Minimum splat area pixels"
                  min={1}
                  max={120}
                  value={options.minAreaPx}
                  onChange={(e) => setOptions((o) => ({ ...o, minAreaPx: Number(e.target.value) }))}
                  className="flex-1 ps-slider"
                />
                <span className="w-10 text-right font-mono-num">{options.minAreaPx}px</span>
              </label>

              <label className="flex items-center gap-2">
                <span className="w-28 text-[var(--ps-text-muted)]">Bezier Smoothness</span>
                <input
                  type="range"
                  aria-label="Bezier curve smoothness"
                  min={0}
                  max={100}
                  value={options.smoothness}
                  onChange={(e) => setOptions((o) => ({ ...o, smoothness: Number(e.target.value) }))}
                  className="flex-1 ps-slider"
                />
                <span className="w-10 text-right font-mono-num">{options.smoothness}%</span>
              </label>

              {options.mode !== 'color' && (
                <label className="flex items-center justify-between">
                  <span className="text-[var(--ps-text-muted)]">Vector Ink Color</span>
                  <input
                    type="color"
                    value={options.monoColor}
                    onChange={(e) => setOptions((o) => ({ ...o, monoColor: e.target.value }))}
                    className="w-7 h-6 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer"
                  />
                </label>
              )}

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={options.ignoreWhiteBg}
                    onChange={(e) => setOptions((o) => ({ ...o, ignoreWhiteBg: e.target.checked }))}
                  />
                  <span>Ignore White BG</span>
                </label>
                {options.mode === 'monochrome' && (
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={options.invertMask}
                      onChange={(e) => setOptions((o) => ({ ...o, invertMask: e.target.checked }))}
                    />
                    <span>Trace Light Areas</span>
                  </label>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 border-t border-[var(--ps-border)] space-y-2">
              <button
                type="button"
                disabled={!result || result.shapes.length === 0}
                onClick={() => {
                  if (result && result.shapes.length > 0) {
                    onCommitVectors(result.shapes, `Traced: ${sourceName}`);
                  }
                }}
                className="w-full py-2 rounded bg-[#1473e6] hover:bg-[#2680eb] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <Layers className="w-3.5 h-3.5" /> Trace to Editable Vector Layer ({result?.pathCount ?? 0} paths)
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (workingSourceRef.current) {
                      onSetTracingRef(workingSourceRef.current.toDataURL('image/png'), sourceName);
                      onClose();
                    }
                  }}
                  className="py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-center gap-1 text-[11px] cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> Use as Dimmed Ref
                </button>
                <button
                  type="button"
                  disabled={!result || result.shapes.length === 0}
                  onClick={handleDownloadSvg}
                  className="py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-center gap-1 text-[11px] cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" /> Export .SVG
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
