import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, RotateCcw, TrendingUp, X } from 'lucide-react';
import type { Layer } from '../types/editor';
import {
  applyCurves,
  buildCurveLut,
  CURVES_PRESETS,
  DEFAULT_CURVES_STATE,
  type CurveChannel,
  type CurvePoint,
  type CurvesState,
} from '../engine/curves';

interface CurvesModalProps {
  layer: Layer;
  onApply: (state: CurvesState) => void;
  onClose: () => void;
}

const CHANNEL_META: Record<CurveChannel, { label: string; color: string }> = {
  rgb: { label: 'RGB', color: '#f8fafc' },
  r: { label: 'Red', color: '#f87171' },
  g: { label: 'Green', color: '#4ade80' },
  b: { label: 'Blue', color: '#38bdf8' },
};

export const CurvesModal: React.FC<CurvesModalProps> = ({ layer, onApply, onClose }) => {
  const [state, setState] = useState<CurvesState>({
    rgb: [...DEFAULT_CURVES_STATE.rgb],
    r: [...DEFAULT_CURVES_STATE.r],
    g: [...DEFAULT_CURVES_STATE.g],
    b: [...DEFAULT_CURVES_STATE.b],
  });
  const [channel, setChannel] = useState<CurveChannel>('rgb');
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);

  const previewRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const draggingIdxRef = useRef<number | null>(null);

  const previewSource = useMemo(() => {
    const maxDim = 560;
    const scale = Math.min(1, maxDim / Math.max(layer.canvas.width, layer.canvas.height));
    const w = Math.max(1, Math.round(layer.canvas.width * scale));
    const h = Math.max(1, Math.round(layer.canvas.height * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) ctx.drawImage(layer.canvas, 0, 0, w, h);
    const img = ctx?.getImageData(0, 0, w, h) || new ImageData(w, h);
    const data = new Uint8ClampedArray(img.data);

    // Compute histogram bars for background grid
    const bins = new Uint32Array(256);
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 16) continue;
      const lum = Math.min(255, Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]));
      bins[lum]++;
    }
    let maxBin = 1;
    for (let i = 2; i < 254; i++) {
      if (bins[i] > maxBin) maxBin = bins[i];
    }
    const histPath = Array.from({ length: 64 }, (_, idx) => {
      const binIdx = Math.min(255, idx * 4);
      const norm = Math.min(1, bins[binIdx] / maxBin);
      const x = (idx / 63) * 255;
      const y = 255 - norm * 225;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' L ');

    return { w, h, data, histPath: `M 0,255 L ${histPath} L 255,255 Z` };
  }, [layer]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return;
    canvas.width = previewSource.w;
    canvas.height = previewSource.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pixels = showOriginal ? previewSource.data : applyCurves(previewSource.data, state);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), previewSource.w, previewSource.h), 0, 0);
  }, [state, showOriginal, previewSource]);

  const points = state[channel];
  const lut = useMemo(() => buildCurveLut(points), [points]);
  const curveSvgPath = useMemo(() => {
    let d = `M 0 ${(255 - lut[0]).toFixed(1)}`;
    for (let x = 2; x < 256; x += 2) {
      d += ` L ${x} ${(255 - lut[x]).toFixed(1)}`;
    }
    d += ` L 255 ${(255 - lut[255]).toFixed(1)}`;
    return d;
  }, [lut]);

  const clientToCurve = (clientX: number, clientY: number): CurvePoint => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 128, y: 128 };
    const x = Math.max(0, Math.min(255, Math.round(((clientX - rect.left) / rect.width) * 255)));
    const y = Math.max(0, Math.min(255, Math.round((1 - (clientY - rect.top) / rect.height) * 255)));
    return { x, y };
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToCurve(e.clientX, e.clientY);
    // Check if near existing control point
    const nearIdx = points.findIndex((p) => Math.hypot(p.x - pt.x, p.y - pt.y) < 16);
    if (nearIdx >= 0) {
      draggingIdxRef.current = nearIdx;
      setSelectedIdx(nearIdx);
      (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
      return;
    }

    // Insert new control point sorted by x
    const next = [...points, pt].sort((a, b) => a.x - b.x);
    const newIdx = next.findIndex((p) => p.x === pt.x && p.y === pt.y);
    setState((prev) => ({ ...prev, [channel]: next }));
    draggingIdxRef.current = newIdx;
    setSelectedIdx(newIdx);
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const idx = draggingIdxRef.current;
    if (idx === null) return;
    const pt = clientToCurve(e.clientX, e.clientY);
    setState((prev) => {
      const list = [...prev[channel]];
      const isFirst = idx === 0;
      const isLast = idx === list.length - 1;
      const minX = isFirst ? 0 : list[idx - 1].x + 2;
      const maxX = isLast ? 255 : list[idx + 1].x - 2;
      list[idx] = {
        x: Math.max(minX, Math.min(maxX, pt.x)),
        y: pt.y,
      };
      return { ...prev, [channel]: list };
    });
  };

  const handleSvgPointerUp = () => {
    draggingIdxRef.current = null;
  };

  const removePoint = (idx: number) => {
    if (points.length <= 2 || idx === 0 || idx === points.length - 1) return;
    setState((prev) => ({
      ...prev,
      [channel]: prev[channel].filter((_, i) => i !== idx),
    }));
    setSelectedIdx(null);
  };

  const activePoint = selectedIdx !== null && points[selectedIdx] ? points[selectedIdx] : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Curves Adjustment"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 max-md:items-end max-md:p-0 max-md:bg-black/20"
    >
      <div className="w-full max-w-4xl max-h-[90dvh] max-md:max-h-[76dvh] max-md:rounded-t-2xl max-md:rounded-b-none bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Curves (Ctrl+M) — {layer.name}
          </h2>
          <button
            type="button"
            aria-label="Close Curves dialog"
            onClick={onClose}
            className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-3 sm:gap-4 items-start">
          {/* Live Preview */}
          <div className="md:col-span-7 space-y-2">
            <div className="bg-[var(--ps-bg-canvas)] border border-[var(--ps-border)] rounded p-2 flex items-center justify-center min-h-[120px] md:min-h-[280px] relative">
              <canvas
                ref={previewRef}
                className="max-w-full max-h-[145px] md:max-h-[360px] object-contain ps-checkerboard border border-black/30"
              />
              {showOriginal && (
                <span className="absolute left-3 top-3 px-2 py-0.5 text-[10px] font-semibold bg-black/70 text-amber-300 rounded">
                  Original
                </span>
              )}
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                className={`px-2.5 py-1 rounded flex items-center gap-1.5 cursor-pointer ${
                  showOriginal ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)]'
                }`}
              >
                <Eye className="w-3.5 h-3.5" /> {showOriginal ? 'Showing Original' : 'Preview Curves'}
              </button>
              <span className="text-[10px] text-[var(--ps-text-muted)]">
                Click curve to add point · Double-click point to remove
              </span>
            </div>
          </div>

          {/* Interactive 256x256 Curve Graph + Controls */}
          <div className="md:col-span-5 space-y-3 text-xs">
            {/* Preset Selector */}
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--ps-text-muted)]">Preset</span>
              <select
                aria-label="Curves Preset"
                onChange={(e) => {
                  const found = CURVES_PRESETS.find((p) => p.id === e.target.value);
                  if (found) {
                    setState({
                      rgb: found.state.rgb.map((pt) => ({ ...pt })),
                      r: found.state.r.map((pt) => ({ ...pt })),
                      g: found.state.g.map((pt) => ({ ...pt })),
                      b: found.state.b.map((pt) => ({ ...pt })),
                    });
                    setSelectedIdx(null);
                  }
                }}
                className="w-full px-2 py-1.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-xs"
              >
                {CURVES_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            {/* Channel Tabs */}
            <div className="grid grid-cols-4 gap-1">
              {(['rgb', 'r', 'g', 'b'] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => {
                    setChannel(ch);
                    setSelectedIdx(null);
                  }}
                  className={`py-1 rounded text-[11px] font-semibold border cursor-pointer ${
                    channel === ch
                      ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                      : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] hover:bg-[var(--ps-bg-control-hover)]'
                  }`}
                >
                  {CHANNEL_META[ch].label}
                </button>
              ))}
            </div>

            {/* Interactive SVG Tone Curve Grid */}
            <div className="bg-[#121418] border border-[var(--ps-border-subtle)] rounded p-2 max-w-[230px] md:max-w-none mx-auto w-full">
              <svg
                ref={svgRef}
                viewBox="0 0 255 255"
                onPointerDown={handleSvgPointerDown}
                onPointerMove={handleSvgPointerMove}
                onPointerUp={handleSvgPointerUp}
                className="w-full aspect-square cursor-crosshair select-none touch-none"
              >
                {/* Histogram backdrop */}
                <path d={previewSource.histPath} fill="rgba(255,255,255,0.12)" />

                {/* 4x4 Photoshop grid */}
                {[64, 128, 192].map((g) => (
                  <g key={g}>
                    <line x1={g} y1={0} x2={g} y2={255} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                    <line x1={0} y1={g} x2={255} y2={g} stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
                  </g>
                ))}
                {/* Reference diagonal */}
                <line x1={0} y1={255} x2={255} y2={0} stroke="rgba(255,255,255,0.22)" strokeDasharray="4 4" strokeWidth="1" />

                {/* Active spline curve */}
                <path
                  d={curveSvgPath}
                  fill="none"
                  stroke={CHANNEL_META[channel].color}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />

                {/* Control points */}
                {points.map((pt, idx) => (
                  <circle
                    key={`${pt.x}_${pt.y}_${idx}`}
                    cx={pt.x}
                    cy={255 - pt.y}
                    r={selectedIdx === idx ? 6 : 5}
                    fill={selectedIdx === idx ? '#38bdf8' : '#111827'}
                    stroke="#ffffff"
                    strokeWidth="2"
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      removePoint(idx);
                    }}
                    className="cursor-grab active:cursor-grabbing"
                  />
                ))}
              </svg>
            </div>

            {/* Point Coordinates & Reset */}
            <div className="flex items-center justify-between text-[11px]">
              <div className="font-mono-num text-[var(--ps-text-muted)]">
                {activePoint ? `In: ${activePoint.x} · Out: ${activePoint.y}` : 'Drag any point to adjust tone'}
              </div>
              <button
                type="button"
                onClick={() => {
                  setState((prev) => ({
                    ...prev,
                    [channel]: [
                      { x: 0, y: 0 },
                      { x: 255, y: 255 },
                    ],
                  }));
                  setSelectedIdx(null);
                }}
                className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset {CHANNEL_META[channel].label}
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--ps-border)]">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => onApply(state)}
                className="px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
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
