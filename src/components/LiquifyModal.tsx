import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Expand,
  Grid3x3,
  Move,
  RotateCcw,
  RotateCw,
  Shrink,
  Undo2,
  Waves,
  X,
} from 'lucide-react';
import type { Layer } from '../types/editor';

export type LiquifyTool = 'push' | 'reconstruct' | 'twirl-cw' | 'twirl-ccw' | 'pucker' | 'bloat';

interface LiquifyModalProps {
  layer: Layer;
  onApply: (warpedCanvas: HTMLCanvasElement) => void;
  onClose: () => void;
}

/**
 * Samples RGBA from source image using smooth bilinear interpolation.
 */
function sampleBilinear(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  sx: number,
  sy: number,
  dst: Uint8ClampedArray,
  dstIdx: number,
) {
  const cx = Math.max(0, Math.min(w - 1.001, sx));
  const cy = Math.max(0, Math.min(h - 1.001, sy));
  const x0 = Math.floor(cx);
  const y0 = Math.floor(cy);
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = cx - x0;
  const fy = cy - y0;
  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const i00 = (y0 * w + x0) * 4;
  const i10 = (y0 * w + x1) * 4;
  const i01 = (y1 * w + x0) * 4;
  const i11 = (y1 * w + x1) * 4;

  dst[dstIdx] = Math.round(src[i00] * w00 + src[i10] * w10 + src[i01] * w01 + src[i11] * w11);
  dst[dstIdx + 1] = Math.round(src[i00 + 1] * w00 + src[i10 + 1] * w10 + src[i01 + 1] * w01 + src[i11 + 1] * w11);
  dst[dstIdx + 2] = Math.round(src[i00 + 2] * w00 + src[i10 + 2] * w10 + src[i01 + 2] * w01 + src[i11 + 2] * w11);
  dst[dstIdx + 3] = Math.round(src[i00 + 3] * w00 + src[i10 + 3] * w10 + src[i01 + 3] * w01 + src[i11 + 3] * w11);
}

export const LiquifyModal: React.FC<LiquifyModalProps> = ({ layer, onApply, onClose }) => {
  const [tool, setTool] = useState<LiquifyTool>('push');
  const [brushSize, setBrushSize] = useState(90);
  const [pressure, setPressure] = useState(65);
  const [showMesh, setShowMesh] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dispXRef = useRef<Float32Array>(new Float32Array(0));
  const dispYRef = useRef<Float32Array>(new Float32Array(0));
  const paintingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const cursorPtRef = useRef<{ x: number; y: number } | null>(null);

  const preview = useMemo(() => {
    const maxDim = 680;
    const scale = Math.min(1, maxDim / Math.max(layer.canvas.width, layer.canvas.height));
    const w = Math.max(1, Math.round(layer.canvas.width * scale));
    const h = Math.max(1, Math.round(layer.canvas.height * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) ctx.drawImage(layer.canvas, 0, 0, w, h);
    const img = ctx?.getImageData(0, 0, w, h) || new ImageData(w, h);
    return { w, h, scale, data: new Uint8ClampedArray(img.data) };
  }, [layer]);

  const renderWarp = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = preview.w;
    canvas.height = preview.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dxArr = dispXRef.current;
    const dyArr = dispYRef.current;
    const out = new Uint8ClampedArray(preview.data.length);

    for (let y = 0; y < preview.h; y++) {
      const row = y * preview.w;
      for (let x = 0; x < preview.w; x++) {
        const p = row + x;
        const sx = x + dxArr[p];
        const sy = y + dyArr[p];
        sampleBilinear(preview.data, preview.w, preview.h, sx, sy, out, p * 4);
      }
    }

    ctx.putImageData(new ImageData(out, preview.w, preview.h), 0, 0);

    // Optional warp mesh grid overlay
    if (showMesh) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1;
      const step = 28;
      for (let gx = 0; gx < preview.w; gx += step) {
        ctx.beginPath();
        for (let gy = 0; gy < preview.h; gy += 8) {
          const p = gy * preview.w + gx;
          const vx = gx - dxArr[p];
          const vy = gy - dyArr[p];
          if (gy === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }
      for (let gy = 0; gy < preview.h; gy += step) {
        ctx.beginPath();
        for (let gx = 0; gx < preview.w; gx += 8) {
          const p = gy * preview.w + gx;
          const vx = gx - dxArr[p];
          const vy = gy - dyArr[p];
          if (gx === 0) ctx.moveTo(vx, vy);
          else ctx.lineTo(vx, vy);
        }
        ctx.stroke();
      }
    }

    // Brush preview ring
    if (cursorPtRef.current) {
      const { x, y } = cursorPtRef.current;
      const r = (brushSize * preview.scale) / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(4, r), 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [preview, showMesh, brushSize]);

  useEffect(() => {
    dispXRef.current = new Float32Array(preview.w * preview.h);
    dispYRef.current = new Float32Array(preview.w * preview.h);
    renderWarp();
  }, [preview, renderWarp]);

  useEffect(() => {
    renderWarp();
  }, [showMesh, renderWarp]);

  const getCanvasPoint = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * preview.w,
      y: ((clientY - rect.top) / rect.height) * preview.h,
    };
  };

  const applyBrushDab = (cx: number, cy: number, moveDx: number, moveDy: number) => {
    const r = Math.max(6, (brushSize * preview.scale) / 2);
    const r2 = r * r;
    const strength = pressure / 100;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(preview.w - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(preview.h - 1, Math.ceil(cy + r));

    const dxArr = dispXRef.current;
    const dyArr = dispYRef.current;

    for (let y = y0; y <= y1; y++) {
      const ry = y - cy;
      const ry2 = ry * ry;
      const row = y * preview.w;
      for (let x = x0; x <= x1; x++) {
        const rx = x - cx;
        const dist2 = rx * rx + ry2;
        if (dist2 >= r2) continue;

        const norm = 1 - Math.sqrt(dist2) / r;
        const falloff = norm * norm * (3 - 2 * norm); // smoothstep
        const p = row + x;

        if (tool === 'push') {
          dxArr[p] -= moveDx * falloff * strength * 0.72;
          dyArr[p] -= moveDy * falloff * strength * 0.72;
        } else if (tool === 'reconstruct') {
          const damp = 1 - falloff * strength * 0.45;
          dxArr[p] *= damp;
          dyArr[p] *= damp;
        } else if (tool === 'pucker') {
          // Pinch inward -> sample from farther outward
          dxArr[p] += rx * falloff * strength * 0.14;
          dyArr[p] += ry * falloff * strength * 0.14;
        } else if (tool === 'bloat') {
          // Inflate outward -> sample from closer to center
          dxArr[p] -= rx * falloff * strength * 0.14;
          dyArr[p] -= ry * falloff * strength * 0.14;
        } else if (tool === 'twirl-cw' || tool === 'twirl-ccw') {
          const dir = tool === 'twirl-cw' ? -1 : 1;
          const angle = dir * falloff * strength * 0.22;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const tx = rx * cos - ry * sin - rx;
          const ty = rx * sin + ry * cos - ry;
          dxArr[p] += tx;
          dyArr[p] += ty;
        }
      }
    }
  };

  const handleCommit = () => {
    // Upscale displacement field to full native layer resolution
    const fullW = layer.canvas.width;
    const fullH = layer.canvas.height;
    const srcCtx = layer.canvas.getContext('2d');
    if (!srcCtx) return;
    const srcImg = srcCtx.getImageData(0, 0, fullW, fullH);
    const dstCanvas = document.createElement('canvas');
    dstCanvas.width = fullW;
    dstCanvas.height = fullH;
    const dstCtx = dstCanvas.getContext('2d');
    if (!dstCtx) return;

    const out = new Uint8ClampedArray(srcImg.data.length);
    const dxArr = dispXRef.current;
    const dyArr = dispYRef.current;
    const scaleX = preview.w / fullW;
    const scaleY = preview.h / fullH;
    const invScaleX = fullW / preview.w;
    const invScaleY = fullH / preview.h;

    for (let y = 0; y < fullH; y++) {
      const py = Math.min(preview.h - 1, Math.floor(y * scaleY));
      const pRow = py * preview.w;
      const outRow = y * fullW;
      for (let x = 0; x < fullW; x++) {
        const px = Math.min(preview.w - 1, Math.floor(x * scaleX));
        const p = pRow + px;
        const sx = x + dxArr[p] * invScaleX;
        const sy = y + dyArr[p] * invScaleY;
        sampleBilinear(srcImg.data, fullW, fullH, sx, sy, out, (outRow + x) * 4);
      }
    }
    dstCtx.putImageData(new ImageData(out, fullW, fullH), 0, 0);
    onApply(dstCanvas);
  };

  const tools: Array<{ id: LiquifyTool; label: string; icon: React.ReactNode }> = [
    { id: 'push', label: 'Forward Warp', icon: <Move className="w-4 h-4" /> },
    { id: 'reconstruct', label: 'Reconstruct', icon: <Undo2 className="w-4 h-4" /> },
    { id: 'twirl-cw', label: 'Twirl CW', icon: <RotateCw className="w-4 h-4" /> },
    { id: 'twirl-ccw', label: 'Twirl CCW', icon: <RotateCcw className="w-4 h-4" /> },
    { id: 'pucker', label: 'Pucker', icon: <Shrink className="w-4 h-4" /> },
    { id: 'bloat', label: 'Bloat', icon: <Expand className="w-4 h-4" /> },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Liquify Studio"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
    >
      <div className="w-full max-w-5xl h-[86vh] bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between shrink-0">
          <h2 className="text-xs font-semibold flex items-center gap-2">
            <Waves className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Liquify (Shift+Ctrl+X) — {layer.name}
          </h2>
          <button
            type="button"
            aria-label="Close Liquify Studio"
            onClick={onClose}
            className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 flex min-h-0">
          {/* Left Warp Tools */}
          <div className="w-12 bg-[var(--ps-bg-app)] border-r border-[var(--ps-border)] py-2 flex flex-col items-center gap-1 shrink-0">
            {tools.map((t) => (
              <button
                key={t.id}
                type="button"
                title={t.label}
                aria-label={t.label}
                onClick={() => setTool(t.id)}
                className={`w-9 h-9 rounded flex items-center justify-center cursor-pointer transition-colors ${
                  tool === t.id
                    ? 'bg-[var(--ps-accent)] text-white'
                    : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
                }`}
              >
                {t.icon}
              </button>
            ))}
          </div>

          {/* Interactive Liquify Canvas */}
          <div className="flex-1 bg-[var(--ps-bg-canvas)] flex items-center justify-center p-4 overflow-hidden">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                paintingRef.current = true;
                const pt = getCanvasPoint(e.clientX, e.clientY);
                lastPtRef.current = pt;
                cursorPtRef.current = pt;
                if (tool !== 'push') {
                  applyBrushDab(pt.x, pt.y, 0, 0);
                  renderWarp();
                }
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const pt = getCanvasPoint(e.clientX, e.clientY);
                cursorPtRef.current = pt;
                if (paintingRef.current && lastPtRef.current) {
                  const dx = pt.x - lastPtRef.current.x;
                  const dy = pt.y - lastPtRef.current.y;
                  applyBrushDab(pt.x, pt.y, dx, dy);
                  lastPtRef.current = pt;
                }
                renderWarp();
              }}
              onPointerUp={() => {
                paintingRef.current = false;
                lastPtRef.current = null;
              }}
              onPointerLeave={() => {
                paintingRef.current = false;
                cursorPtRef.current = null;
                renderWarp();
              }}
              className="max-w-full max-h-[68vh] object-contain ps-checkerboard border border-black/40 shadow-2xl cursor-none touch-none"
            />
          </div>

          {/* Right Brush Options */}
          <div className="w-64 bg-[var(--ps-bg-panel)] border-l border-[var(--ps-border)] p-3.5 flex flex-col justify-between text-xs shrink-0">
            <div className="space-y-4">
              <div>
                <div className="text-[11px] font-semibold text-[var(--ps-text-muted)] uppercase tracking-wider mb-2">
                  Active Tool
                </div>
                <div className="px-2.5 py-1.5 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] font-medium">
                  {tools.find((t) => t.id === tool)?.label}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[var(--ps-text-muted)]">Brush Size</span>
                    <span className="font-mono-num">{brushSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={260}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-full ps-slider"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[var(--ps-text-muted)]">Brush Pressure</span>
                    <span className="font-mono-num">{pressure}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={pressure}
                    onChange={(e) => setPressure(Number(e.target.value))}
                    className="w-full ps-slider"
                  />
                </label>

                <label className="flex items-center justify-between pt-2 border-t border-[var(--ps-border)] cursor-pointer">
                  <span className="flex items-center gap-1.5 text-[11px]">
                    <Grid3x3 className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" /> Show Warp Mesh
                  </span>
                  <input type="checkbox" checked={showMesh} onChange={(e) => setShowMesh(e.target.checked)} />
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  dispXRef.current.fill(0);
                  dispYRef.current.fill(0);
                  renderWarp();
                }}
                className="w-full py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] font-medium cursor-pointer"
              >
                Restore All
              </button>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--ps-border)]">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCommit}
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
