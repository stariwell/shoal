import React, { useEffect, useRef, useState } from 'react';
import { Pipette, Paintbrush, RotateCcw, Sparkles } from 'lucide-react';
import { hexToRgb, rgbToHex } from '../engine/color';
import { mixPigmentsKubelkaMunk } from '../engine/pigmentMix';

interface ColorMixingPadProps {
  fgColor: string;
  onPickColor: (hex: string) => void;
}

const TRADITIONAL_STARTER_DAUBS: Array<{ x: number; y: number; hex: string }> = [
  { x: 0.16, y: 0.25, hex: '#f8fafc' }, // Titanium White
  { x: 0.36, y: 0.24, hex: '#facc15' }, // Cadmium Yellow
  { x: 0.56, y: 0.25, hex: '#dc2626' }, // Alizarin Crimson
  { x: 0.76, y: 0.25, hex: '#1d4ed8' }, // Ultramarine Blue
  { x: 0.86, y: 0.72, hex: '#7c2d12' }, // Burnt Sienna
];

/**
 * Rebelle 5 / Corel Painter Wet Color Mixing Pad:
 * Dab, swirl, and mix real subtractive Kubelka-Munk pigments right inside the Color panel,
 * then sample any blended hue with a click.
 */
export const ColorMixingPad: React.FC<ColorMixingPadProps> = ({ fgColor, onPickColor }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'mix' | 'pick'>('mix');
  const [brushSize, setBrushSize] = useState(18);
  const [wetness, setWetness] = useState(65);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const carryRgbRef = useRef<{ r: number; g: number; b: number } | null>(null);

  const seedStarterPalette = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.fillStyle = '#242730';
    ctx.fillRect(0, 0, c.width, c.height);
    for (const d of TRADITIONAL_STARTER_DAUBS) {
      const cx = d.x * c.width;
      const cy = d.y * c.height;
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 20);
      grad.addColorStop(0, d.hex);
      grad.addColorStop(0.75, d.hex);
      grad.addColorStop(1, 'rgba(36,39,48,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  useEffect(() => {
    seedStarterPalette();
  }, []);

  const clearPad = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#242730';
    ctx.fillRect(0, 0, c.width, c.height);
  };

  const getLocalPt = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * c.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * c.height,
    };
  };

  const sampleAt = (x: number, y: number): { r: number; g: number; b: number } => {
    const c = canvasRef.current!;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    const px = Math.max(0, Math.min(c.width - 1, Math.round(x)));
    const py = Math.max(0, Math.min(c.height - 1, Math.round(y)));
    const d = ctx.getImageData(px, py, 1, 1).data;
    return { r: d[0], g: d[1], b: d[2] };
  };

  const dabPigment = (x: number, y: number) => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const under = sampleAt(x, y);
    const fg = hexToRgb(fgColor);
    const isNeutralBg = Math.abs(under.r - 36) < 6 && Math.abs(under.g - 39) < 6 && Math.abs(under.b - 48) < 6;
    const wetFactor = wetness / 100;

    let paintRgb = carryRgbRef.current || fg;
    if (!isNeutralBg) {
      // Real subtractive Kubelka-Munk mixing (e.g. Ultramarine Blue + Cadmium Yellow -> Green!)
      paintRgb = mixPigmentsKubelkaMunk(paintRgb, under, wetFactor * 0.55);
    } else {
      paintRgb = mixPigmentsKubelkaMunk(paintRgb, fg, 0.35);
    }
    carryRgbRef.current = paintRgb;

    const hex = rgbToHex(paintRgb.r, paintRgb.g, paintRgb.b);
    const r = Math.max(4, brushSize / 2);
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, hex);
    grad.addColorStop(0.68, hex);
    grad.addColorStop(1, `rgba(${paintRgb.r},${paintRgb.g},${paintRgb.b},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const pt = getLocalPt(e);
    if (mode === 'pick' || e.altKey || e.button === 2) {
      const sampled = sampleAt(pt.x, pt.y);
      onPickColor(rgbToHex(sampled.r, sampled.g, sampled.b));
      return;
    }
    drawingRef.current = true;
    carryRgbRef.current = hexToRgb(fgColor);
    lastPtRef.current = pt;
    dabPigment(pt.x, pt.y);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const pt = getLocalPt(e);
    const prev = lastPtRef.current;
    const dist = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    const step = Math.max(2, brushSize * 0.22);
    if (dist >= step) {
      const n = Math.min(18, Math.ceil(dist / step));
      for (let i = 1; i <= n; i++) {
        const t = i / n;
        dabPigment(prev.x + (pt.x - prev.x) * t, prev.y + (pt.y - prev.y) * t);
      }
      lastPtRef.current = pt;
    }
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
    carryRgbRef.current = null;
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-1 text-[10px]">
        <div className="flex items-center rounded bg-[var(--ps-bg-app)] p-0.5 border border-[var(--ps-border)]">
          <button
            type="button"
            onClick={() => setMode('mix')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer ${
              mode === 'mix' ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'text-[var(--ps-text-muted)]'
            }`}
          >
            <Paintbrush className="w-3 h-3" /> Mix
          </button>
          <button
            type="button"
            onClick={() => setMode('pick')}
            className={`flex items-center gap-1 px-2 py-0.5 rounded cursor-pointer ${
              mode === 'pick' ? 'bg-[var(--ps-accent)] text-white font-semibold' : 'text-[var(--ps-text-muted)]'
            }`}
          >
            <Pipette className="w-3 h-3" /> Pick
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={seedStarterPalette}
            title="Load traditional artist pigment daubs (White, Yellow, Crimson, Ultramarine, Sienna)"
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
          >
            <Sparkles className="w-2.5 h-2.5" /> Seed
          </button>
          <button
            type="button"
            onClick={clearPad}
            title="Wipe mixing pad clean"
            className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
          >
            <RotateCcw className="w-2.5 h-2.5" /> Wipe
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={240}
        height={138}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => {
          e.preventDefault();
          const pt = getLocalPt(e as unknown as React.PointerEvent<HTMLCanvasElement>);
          const sampled = sampleAt(pt.x, pt.y);
          onPickColor(rgbToHex(sampled.r, sampled.g, sampled.b));
        }}
        className={`w-full h-[138px] rounded border border-[var(--ps-border-subtle)] touch-none block ${
          mode === 'pick' ? 'cursor-crosshair' : 'cursor-cell'
        }`}
      />

      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <label className="flex items-center gap-1.5">
          <span className="text-[var(--ps-text-muted)]">Tip</span>
          <input
            type="range"
            min={6}
            max={40}
            value={brushSize}
            onChange={(e) => setBrushSize(Number(e.target.value))}
            className="flex-1 ps-slider"
          />
        </label>
        <label className="flex items-center gap-1.5">
          <span className="text-[var(--ps-text-muted)]">Wet</span>
          <input
            type="range"
            min={15}
            max={95}
            value={wetness}
            onChange={(e) => setWetness(Number(e.target.value))}
            className="flex-1 ps-slider"
          />
        </label>
      </div>
      <div className="text-[9.5px] text-[var(--ps-text-muted)]">
        Swirl to blend real Kubelka-Munk pigments · Alt+Click or Right-Click anytime to pick color
      </div>
    </div>
  );
};
