import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Droplets,
  Eraser,
  Layers,
  Paintbrush,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BrushSettings, BrushTextureId, BrushTipShape, CanvasPaperPresetId } from '../types/editor';
import {
  BRUSH_PRESETS,
  BRUSH_TEXTURE_LABELS,
  BRUSH_TIP_LABELS,
  applyPressureGamma,
  computePulledStringPoint,
  createDefaultBrushSettings,
  createWetMixReservoir,
  drawBrushDab,
  drawBrushSegment,
  parseBrushPack,
  registerCustomTipCanvas,
  renderBrushStrokePreview,
  serializeBrushPack,
  subscribeCustomTipLoad,
} from '../engine/brush';
import type { BrushCategory, BrushPreset, WetMixReservoir } from '../engine/brush';
import { abrBrushToDataUrl, parseAbrBuffer } from '../engine/abr';
import { computeStylusDynamics } from '../engine/tablet';
import type { PressureCurve, TabletSettings } from '../engine/tablet';
import {
  applyPaperTextureToCanvas,
  createDefaultCanvasPaperSettings,
  getCanvasPaperPreset,
} from '../engine/paperTextures';

interface BrushStudioModalProps {
  brush: BrushSettings;
  fgColor: string;
  bgColor: string;
  customBrushes: BrushPreset[];
  tabletSettings: TabletSettings;
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  onChangeTabletSettings: (patch: Partial<TabletSettings>) => void;
  onSaveCustomBrush: (preset: BrushPreset) => void;
  onDeleteCustomBrush: (id: string) => void;
  onImportCustomBrushes: (presets: BrushPreset[]) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

type EngineTab = 'shape' | 'dynamics' | 'scatter' | 'grain' | 'color' | 'wet';

const CATEGORIES: Array<'All' | 'Procreate' | BrushCategory> = [
  'All',
  'Procreate',
  'Sketch',
  'Inking',
  'Calligraphy',
  'Oil & Wet',
  'Artistic',
  'Airbrushing',
  'Watercolor',
  'Charcoal',
  'Luminance',
  'Organic',
  'FX & Texture',
  'Custom',
];

type PadSurfaceId = 'cold-press-300' | 'fabriano-artistico' | 'oil-canvas' | 'smooth-studio' | 'dark-charcoal';

const PAD_SURFACE_OPTIONS: Array<{ id: PadSurfaceId; label: string }> = [
  { id: 'cold-press-300', label: 'Cold-Press White' },
  { id: 'fabriano-artistico', label: 'Fabriano White' },
  { id: 'oil-canvas', label: 'Oil Canvas' },
  { id: 'smooth-studio', label: 'Smooth White' },
  { id: 'dark-charcoal', label: 'Dark Studio' },
];

const TEST_SWATCHES = ['#18181b', '#1d4ed8', '#f43f5e', '#f59e0b', '#10b981', '#a855f7', '#ffffff'];

function isLightHex(hex: string): boolean {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return false;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.78;
}

const BrushThumb: React.FC<{ settings: Partial<BrushSettings>; color: string }> = ({ settings, color }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => subscribeCustomTipLoad(() => setTick((t) => t + 1)), []);
  useEffect(() => {
    if (!ref.current) return;
    renderBrushStrokePreview(ref.current, createDefaultBrushSettings(settings), color, '#0f172a', {
      darkBg: true,
      pressureCurve: true,
    });
  }, [settings, color, tick]);

  return (
    <canvas
      ref={ref}
      width={220}
      height={30}
      className="w-full h-[30px] rounded border border-[var(--ps-border-subtle)] shrink-0 bg-[#181b20]"
    />
  );
};

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({ label, value, min, max, unit = '%', onChange }) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-[var(--ps-text-muted)]">{label}</span>
      <span className="font-mono-num text-[var(--ps-text)]">
        {Math.round(value)}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={Math.round(value)}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full ps-slider"
    />
  </label>
);

export const BrushStudioModal: React.FC<BrushStudioModalProps> = ({
  brush,
  fgColor,
  bgColor,
  customBrushes,
  tabletSettings,
  onChangeBrush,
  onChangeTabletSettings,
  onSaveCustomBrush,
  onDeleteCustomBrush,
  onImportCustomBrushes,
  onNotify,
  onClose,
}) => {
  const [category, setCategory] = useState<'All' | 'Procreate' | BrushCategory>('All');
  const [search, setSearch] = useState('');
  const [engineTab, setEngineTab] = useState<EngineTab>('shape');
  const [padColor, setPadColor] = useState(() => (isLightHex(fgColor) ? '#18181b' : fgColor));
  const [padSurface, setPadSurface] = useState<PadSurfaceId>('cold-press-300');
  const darkPad = padSurface === 'dark-charcoal';
  const [hasPaintedPad, setHasPaintedPad] = useState(false);
  const [showTipCreator, setShowTipCreator] = useState(false);
  const [newBrushName, setNewBrushName] = useState('');
  const [tipPadEraser, setTipPadEraser] = useState(false);
  const [tipBrushSize, setTipBrushSize] = useState(14);
  const [tipBrushHardness, setTipBrushHardness] = useState(85);
  const [tipSymmetry, setTipSymmetry] = useState<1 | 4 | 8>(1);
  const [tipPreviewTick, setTipPreviewTick] = useState(0);
  const [libraryWidth, setLibraryWidth] = useState(272);
  const [inspectorWidth, setInspectorWidth] = useState(332);

  const startColumnResize = (
    e: React.PointerEvent<HTMLDivElement>,
    side: 'left' | 'right',
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startW = side === 'left' ? libraryWidth : inspectorWidth;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (side === 'left') {
        setLibraryWidth(Math.max(190, Math.min(390, Math.round(startW + dx))));
      } else {
        setInspectorWidth(Math.max(240, Math.min(440, Math.round(startW - dx))));
      }
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const scratchpadRef = useRef<HTMLCanvasElement>(null);
  const tipPadRef = useRef<HTMLCanvasElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const tipUploadRef = useRef<HTMLInputElement>(null);

  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const smoothPtRef = useRef<{ x: number; y: number } | null>(null);
  const reservoirRef = useRef<WetMixReservoir>(createWetMixReservoir(0));

  const tipDrawingRef = useRef(false);
  const tipLastPtRef = useRef<{ x: number; y: number } | null>(null);

  const allBrushes = useMemo(() => [...customBrushes, ...BRUSH_PRESETS], [customBrushes]);

  const filteredBrushes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allBrushes.filter((b) => {
      if (category === 'Procreate') {
        if (!b.id.startsWith('procreate-')) return false;
      } else if (category !== 'All' && b.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
      );
    });
  }, [allBrushes, category, search]);

  const activePreset = useMemo(
    () => allBrushes.find((b) => b.id === brush.presetId) || null,
    [allBrushes, brush.presetId],
  );

  const resetScratchpad = (withWetPatches = false) => {
    const c = scratchpadRef.current;
    if (!c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);

    if (darkPad) {
      ctx.fillStyle = '#16191f';
      ctx.fillRect(0, 0, c.width, c.height);
    } else {
      const presetId = padSurface as CanvasPaperPresetId;
      const preset = getCanvasPaperPreset(presetId);
      // Warm bright archival white paper base + physical textured paper relief
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      if (presetId !== 'smooth-studio') {
        const paperCfg = createDefaultCanvasPaperSettings(presetId);
        applyPaperTextureToCanvas(ctx, c.width, c.height, {
          ...paperCfg,
          strength: Math.max(52, preset.defaultStrength),
          tintStrength: 32,
          reliefLight: Math.max(58, preset.defaultReliefLight),
        });
      }
    }

    // Subtle reference grid hairlines
    ctx.strokeStyle = darkPad ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.038)';
    ctx.lineWidth = 1;
    for (let x = 40; x < c.width; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, c.height);
      ctx.stroke();
    }
    for (let y = 40; y < c.height; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(c.width, y);
      ctx.stroke();
    }

    if (withWetPatches) {
      // Rich opaque adjacent Cobalt Blue, Hansa Yellow & Crimson patches with crisp edges
      // ideal for testing Kubelka-Munk Blue+Yellow=Green and Corel Hard-to-Mixer edge smoothing
      const patches = [
        { x: 145, y: 175, r: 74, color: '#1d4ed8' },
        { x: 270, y: 175, r: 74, color: '#facc15' },
        { x: 395, y: 175, r: 74, color: '#e11d48' },
      ];
      for (const p of patches) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      setHasPaintedPad(true);
    } else {
      // Draw a live sample S-stroke at the top half so changes show immediately
      renderSampleRibbon(ctx, c.width, c.height);
      setHasPaintedPad(false);
    }
  };

  const renderSampleRibbon = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const sampleBrush: BrushSettings = {
      ...brush,
      size: Math.min(72, Math.max(4, brush.size)),
    };
    const res = createWetMixReservoir(0);
    const steps = 44;
    const pts: Array<{ x: number; y: number; p: number; u: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const p = tabletSettings.pressureSize ? Math.sin(u * Math.PI) * 0.85 + 0.15 : 1;
      pts.push({
        x: 48 + u * (w - 96),
        y: h * 0.34 + Math.sin(u * Math.PI * 2) * 38,
        p,
        u,
      });
    }
    const padBgHex = darkPad ? '#16191f' : getCanvasPaperPreset(padSurface as CanvasPaperPresetId).paperTintHex;
    for (let i = 1; i < pts.length; i++) {
      drawBrushSegment(ctx, pts[i - 1], pts[i], padColor, sampleBrush, 'brush', pts[i].p, pts[i - 1].p, ctx.canvas, {
        bgColor: padBgHex,
        reservoir: res,
        progressStart: pts[i - 1].u,
        progressEnd: pts[i].u,
        nowMs: i * 50,
      });
    }
  };

  // Re-render live preview ribbon whenever brush params or pad paper change (and when async custom tips decode)
  useEffect(() => {
    if (!hasPaintedPad) {
      resetScratchpad(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brush, padColor, bgColor, padSurface, tabletSettings.pressureSize, tipPreviewTick]);

  useEffect(
    () =>
      subscribeCustomTipLoad(() => {
        setTipPreviewTick((t) => t + 1);
      }),
    [],
  );

  const seedTipPad = (kind: 'star' | 'spatter' | 'chisel' | 'clear') => {
    const c = tipPadRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (kind === 'clear') return;
    ctx.fillStyle = '#ffffff';
    if (kind === 'star') {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(80 + Math.cos(a) * 26, 80 + Math.sin(a) * 26, 22, 11, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(80, 80, 26, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'spatter') {
      for (let i = 0; i < 26; i++) {
        const a = ((i * 137.5) * Math.PI) / 180;
        const r = 10 + ((i * 23) % 52);
        const rad = 3 + ((i * 7) % 10);
        ctx.globalAlpha = 0.55 + ((i * 11) % 45) / 100;
        ctx.beginPath();
        ctx.arc(80 + Math.cos(a) * r, 80 + Math.sin(a) * r, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (kind === 'chisel') {
      ctx.save();
      ctx.translate(80, 80);
      ctx.rotate(-Math.PI / 6);
      ctx.fillRect(-52, -16, 104, 32);
      ctx.restore();
    }
  };

  // Initialize tip creator pad ONLY when toggled open (avoid clobbering active strokes on re-apply)
  useEffect(() => {
    if (!showTipCreator || !tipPadRef.current) return;
    const c = tipPadRef.current;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    if (brush.customTipDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
      };
      img.src = brush.customTipDataUrl;
    } else {
      seedTipPad('star');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTipCreator]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const padCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = scratchpadRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const handlePadPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = scratchpadRef.current;
    if (!c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const pt = padCoords(e);
    drawingRef.current = true;
    setHasPaintedPad(true);
    lastPtRef.current = pt;
    smoothPtRef.current = pt;
    reservoirRef.current = createWetMixReservoir(performance.now());
    c.setPointerCapture(e.pointerId);

    const dyn = computeStylusDynamics(
      brush,
      {
        x: pt.x,
        y: pt.y,
        pressure: e.pressure,
        tiltX: e.tiltX,
        tiltY: e.tiltY,
        twist: (e.nativeEvent as PointerEvent).twist || 0,
        pointerType: e.pointerType,
        buttons: e.buttons,
        button: e.button,
      },
      tabletSettings,
    );

    drawBrushDab(ctx, {
      x: pt.x,
      y: pt.y,
      color: padColor,
      bgColor,
      brush: { ...brush, size: dyn.size, opacity: dyn.opacity, flow: dyn.flow, angle: dyn.angle, roundness: dyn.roundness },
      mode: 'brush',
      pressure: 1,
      reservoir: reservoirRef.current,
      sampleCanvas: c,
      nowMs: performance.now(),
    });
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current || !scratchpadRef.current) return;
    const c = scratchpadRef.current;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const raw = padCoords(e);
    const prevSmooth = smoothPtRef.current || raw;
    let nextPt: { x: number; y: number };
    if (brush.pullString && brush.smoothing > 0) {
      nextPt = computePulledStringPoint(prevSmooth, raw, Math.max(2, (brush.smoothing / 100) * 32));
    } else {
      const a = Math.max(0.08, 1 - brush.smoothing / 100);
      nextPt = { x: prevSmooth.x + (raw.x - prevSmooth.x) * a, y: prevSmooth.y + (raw.y - prevSmooth.y) * a };
    }
    smoothPtRef.current = nextPt;
    if (Math.hypot(nextPt.x - lastPtRef.current.x, nextPt.y - lastPtRef.current.y) < 0.3) return;

    const dyn = computeStylusDynamics(
      brush,
      {
        x: nextPt.x,
        y: nextPt.y,
        pressure: e.pressure,
        tiltX: e.tiltX,
        tiltY: e.tiltY,
        twist: (e.nativeEvent as PointerEvent).twist || 0,
        pointerType: e.pointerType,
        buttons: e.buttons,
        button: e.button,
      },
      tabletSettings,
    );

    drawBrushSegment(
      ctx,
      lastPtRef.current,
      nextPt,
      padColor,
      { ...brush, size: dyn.size, opacity: dyn.opacity, flow: dyn.flow, angle: dyn.angle, roundness: dyn.roundness },
      'brush',
      1,
      1,
      c,
      { bgColor, reservoir: reservoirRef.current, nowMs: performance.now() },
    );
    lastPtRef.current = nextPt;
  };

  const handlePadPointerUp = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  // Custom Tip Creator Pad Painting (supports soft hardness, adjustable size, and 1×/4×/8× radial symmetry)
  const paintTipPad = (pt: { x: number; y: number }, prev?: { x: number; y: number }) => {
    const c = tipPadRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const r = Math.max(2, tipBrushSize / 2);
    const hardRatio = Math.max(0.05, Math.min(0.99, tipBrushHardness / 100));
    const drawSingleDab = (px: number, py: number) => {
      if (hardRatio >= 0.92 || r <= 2.5) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const grad = ctx.createRadialGradient(px, py, r * hardRatio, px, py, r);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const p0 = prev ?? pt;
    const dist = Math.hypot(pt.x - p0.x, pt.y - p0.y);
    const step = Math.max(1.5, r * 0.35);
    const steps = Math.max(1, Math.ceil(dist / step));

    ctx.save();
    ctx.globalCompositeOperation = tipPadEraser ? 'destination-out' : 'source-over';
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 1 : i / steps;
      const sx = p0.x + (pt.x - p0.x) * t;
      const sy = p0.y + (pt.y - p0.y) * t;
      const dx = sx - 80;
      const dy = sy - 80;
      for (let s = 0; s < tipSymmetry; s++) {
        const ang = (s * Math.PI * 2) / tipSymmetry;
        const cos = Math.cos(ang);
        const sin = Math.sin(ang);
        drawSingleDab(80 + dx * cos - dy * sin, 80 + dx * sin + dy * cos);
      }
    }
    ctx.restore();
  };

  const applyCustomTipFromPad = () => {
    const c = tipPadRef.current;
    if (!c) return;
    // Check if canvas has any non-transparent pixel so applying an empty pad warns cleanly
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const id = ctx.getImageData(0, 0, c.width, c.height).data;
      let hasInk = false;
      for (let i = 3; i < id.length; i += 4) {
        if (id[i] > 8) {
          hasInk = true;
          break;
        }
      }
      if (!hasInk) {
        onNotify('Draw a white shape or pick a seed before applying the custom tip');
        return;
      }
    }
    const dataUrl = c.toDataURL('image/png');
    registerCustomTipCanvas(dataUrl, c);
    onChangeBrush({ tipShape: 'custom', customTipDataUrl: dataUrl });
    setHasPaintedPad(false);
    setTipPreviewTick((t) => t + 1);
    onNotify('Applied custom brush tip stamp');
  };

  const handleTipFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const tmp = document.createElement('canvas');
        tmp.width = 128;
        tmp.height = 128;
        const ctx = tmp.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, 128, 128);
        // Convert luminance to alpha if opaque grayscale image
        const id = ctx.getImageData(0, 0, 128, 128);
        let hasTransparency = false;
        for (let i = 3; i < id.data.length; i += 4) {
          if (id.data[i] < 245) {
            hasTransparency = true;
            break;
          }
        }
        if (!hasTransparency) {
          for (let i = 0; i < id.data.length; i += 4) {
            const luma = 0.299 * id.data[i] + 0.587 * id.data[i + 1] + 0.114 * id.data[i + 2];
            id.data[i] = 255;
            id.data[i + 1] = 255;
            id.data[i + 2] = 255;
            id.data[i + 3] = Math.round(255 - luma);
          }
          ctx.putImageData(id, 0, 0);
        }
        const url = tmp.toDataURL('image/png');
        registerCustomTipCanvas(url, tmp);
        if (tipPadRef.current) {
          const pCtx = tipPadRef.current.getContext('2d');
          pCtx?.clearRect(0, 0, 160, 160);
          pCtx?.drawImage(tmp, 0, 0, 160, 160);
        }
        onChangeBrush({ tipShape: 'custom', customTipDataUrl: url });
        setHasPaintedPad(false);
        setTipPreviewTick((t) => t + 1);
        onNotify(`Loaded "${file.name}" as custom brush tip`);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveNewBrush = () => {
    const name = newBrushName.trim() || `${activePreset?.name || 'Custom Brush'} Copy`;
    const id = `custom-${Date.now()}`;
    const preset: BrushPreset = {
      id,
      name,
      category: 'Custom',
      description: `${BRUSH_TIP_LABELS[brush.tipShape]} · ${brush.size}px${brush.textureId && brush.textureId !== 'none' ? ` · ${BRUSH_TEXTURE_LABELS[brush.textureId]}` : ''}`,
      isCustom: true,
      settings: createDefaultBrushSettings({ ...brush, presetId: id }),
    };
    onSaveCustomBrush(preset);
    onChangeBrush({ presetId: id });
    setNewBrushName('');
    onNotify(`Saved custom brush "${name}"`);
  };

  const handleExportBrushPack = () => {
    const pack = customBrushes.length > 0 ? customBrushes : [
      {
        id: brush.presetId || `custom-${Date.now()}`,
        name: newBrushName.trim() || activePreset?.name || 'Shoal Custom Brush',
        category: 'Custom' as BrushCategory,
        description: 'Exported from Shoal Brush Studio',
        isCustom: true,
        settings: createDefaultBrushSettings(brush),
      },
    ];
    const json = serializeBrushPack(pack);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shoal-brushes-${pack.length}.shoalbrush`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Exported ${pack.length} brush${pack.length === 1 ? '' : 'es'} (.shoalbrush)`);
  };

  const handleImportPackFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.abr')) {
      file.arrayBuffer().then((buf) => {
        const parsedTips = parseAbrBuffer(buf);
        if (parsedTips.length === 0) {
          onNotify('Could not decode sampled tips from this .ABR file (supports Photoshop v6–v10 .abr)');
          return;
        }
        const imported: BrushPreset[] = parsedTips.map((tip, idx) => ({
          id: `abr-${Date.now()}-${idx}`,
          name: tip.name,
          category: 'Custom',
          description: `Imported from ${file.name}`,
          isCustom: true,
          settings: createDefaultBrushSettings({
            tipShape: 'custom',
            customTipDataUrl: abrBrushToDataUrl(tip),
            size: Math.max(16, Math.min(120, Math.round(Math.max(tip.width, tip.height) / 2))),
            spacing: 16,
            hardness: 85,
          }),
        }));
        onImportCustomBrushes(imported);
        setCategory('Custom');
        onNotify(`Imported ${imported.length} Photoshop .ABR brush tip${imported.length === 1 ? '' : 's'}`);
      });
    } else {
      file.text().then((txt) => {
        const parsed = parseBrushPack(txt);
        if (!parsed) {
          onNotify('Invalid .shoalbrush file');
          return;
        }
        onImportCustomBrushes(parsed);
        setCategory('Custom');
        onNotify(`Imported ${parsed.length} custom brush${parsed.length === 1 ? '' : 'es'}`);
      });
    }
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Shoal Brush Studio and Creator Engine"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <input
        ref={importInputRef}
        type="file"
        accept=".shoalbrush,.json,.abr"
        className="hidden"
        onChange={handleImportPackFile}
      />
      <input
        ref={tipUploadRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={handleTipFileUpload}
      />

      <div className="w-[96vw] max-w-[1180px] h-[86vh] max-h-[780px] rounded-xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border)] shadow-2xl flex flex-col overflow-hidden text-[var(--ps-text)]">
        {/* Top Modal Header */}
        <header className="h-12 px-4 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Paintbrush className="w-4 h-4 text-[var(--ps-accent-bright)] shrink-0" />
            <h2 className="text-[13px] font-semibold tracking-tight whitespace-nowrap">
              Shoal Brush Studio
            </h2>
            <span className="text-[11px] text-[var(--ps-text-muted)] hidden sm:inline truncate">
              {activePreset ? activePreset.name : 'Custom Engine'} · {BRUSH_TIP_LABELS[brush.tipShape]} · {brush.size}px
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-pressed={Boolean(brush.eraserMode)}
              onClick={() => onChangeBrush({ eraserMode: !brush.eraserMode })}
              title="Krita Erase Mode: erase using this exact brush tip & paper grain"
              className={`px-2.5 py-1.5 rounded text-[11px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                brush.eraserMode
                  ? 'bg-[var(--ps-accent)] text-white font-semibold'
                  : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)]'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" /> {brush.eraserMode ? 'Erase Tip: ON' : 'Erase Tip'}
            </button>
            <button
              type="button"
              onClick={() => importInputRef.current?.click()}
              title="Import Shoal brush packs (.shoalbrush) or Adobe Photoshop (.abr) brushes"
              className="px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" /> Import .ABR / Pack
            </button>
            <button
              type="button"
              onClick={handleExportBrushPack}
              className="px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> Export .shoalbrush
            </button>
            <button
              type="button"
              aria-label="Close Brush Studio"
              onClick={onClose}
              className="p-1.5 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main 3-Column Resizable Studio Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Column 1: Categorized Brush Library (Edge-Resizable) */}
          <aside
            style={{ width: `${libraryWidth}px` }}
            className="relative border-r border-[var(--ps-border)] bg-[var(--ps-bg-app)] flex flex-col shrink-0"
          >
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize brush library width"
              title="Drag to resize library · Double-click to reset"
              onPointerDown={(e) => startColumnResize(e, 'left')}
              onDoubleClick={() => setLibraryWidth(272)}
              className="absolute top-0 bottom-0 -right-[3px] w-[6px] cursor-col-resize z-20 hover:bg-[var(--ps-accent-bright)]/50 transition-colors"
            />
            <div className="p-2.5 border-b border-[var(--ps-border)] space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--ps-text-dim)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  aria-label="Search brushes"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search 22+ pro brushes..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] text-[var(--ps-text)] outline-none focus:border-[var(--ps-accent)]"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2 py-0.5 rounded text-[10px] whitespace-nowrap cursor-pointer ${
                      category === cat
                        ? 'bg-[var(--ps-accent)] text-white font-medium'
                        : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredBrushes.length === 0 ? (
                <div className="p-6 text-center text-[11px] text-[var(--ps-text-muted)]">
                  {category === 'Custom'
                    ? 'No custom brushes saved yet. Tune any brush on the right and click Save as New Brush.'
                    : 'No matching brushes found.'}
                </div>
              ) : (
                filteredBrushes.map((p) => {
                  const isSelected = brush.presetId === p.id;
                  return (
                    <div
                      key={p.id}
                      onClick={() => {
                        onChangeBrush(createDefaultBrushSettings({ ...p.settings, presetId: p.id }));
                        setHasPaintedPad(false);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onChangeBrush(createDefaultBrushSettings({ ...p.settings, presetId: p.id }));
                          setHasPaintedPad(false);
                        }
                      }}
                      className={`group p-2 rounded-lg border cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--ps-bg-active)]/80 border-[var(--ps-accent)]'
                          : 'bg-[var(--ps-bg-panel)]/50 border-transparent hover:border-[var(--ps-border-subtle)] hover:bg-[var(--ps-bg-panel)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium truncate text-[var(--ps-text)]">{p.name}</div>
                          <div className="text-[9.5px] text-[var(--ps-text-muted)] truncate">
                            {p.category} · {p.settings.size ?? 32}px
                          </div>
                        </div>
                        {p.isCustom && (
                          <button
                            type="button"
                            aria-label={`Delete custom brush ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCustomBrush(p.id);
                            }}
                            className="p-1 rounded text-[var(--ps-text-dim)] hover:text-red-400 opacity-0 group-hover:opacity-100 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <BrushThumb settings={p.settings} color={isSelected ? padColor : '#e4e4e7'} />
                    </div>
                  );
                })
              )}
            </div>

            {/* Save Custom Brush Bar */}
            <div className="p-2.5 border-t border-[var(--ps-border)] bg-[var(--ps-bg-panel)] space-y-1.5">
              <input
                type="text"
                aria-label="New custom brush name"
                value={newBrushName}
                onChange={(e) => setNewBrushName(e.target.value)}
                placeholder="Name your custom brush..."
                className="w-full px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] outline-none focus:border-[var(--ps-accent)]"
              />
              <button
                type="button"
                onClick={handleSaveNewBrush}
                className="w-full py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Save as Custom Brush
              </button>
            </div>
          </aside>

          {/* Column 2: Interactive Test Scratchpad + Custom Tip Creator */}
          <section className="flex-1 flex flex-col min-w-0 bg-[var(--ps-bg-canvas)]">
            <div className="px-4 py-2.5 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border)] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-[var(--ps-text-muted)] mr-1">Test Ink</span>
                {TEST_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Test swatch ${hex}`}
                    onClick={() => setPadColor(hex)}
                    style={{ backgroundColor: hex }}
                    className={`w-4 h-4 rounded-full border cursor-pointer ${
                      padColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-white ring-2 ring-[var(--ps-accent)]'
                        : 'border-white/25'
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => resetScratchpad(true)}
                  title="Drop wet paint blobs to test Oil & Watercolor mixing"
                  className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Droplets className="w-3 h-3 text-[var(--ps-accent-bright)]" /> Wet Mix Test
                </button>
                <select
                  aria-label="Test pad paper surface"
                  value={padSurface}
                  onChange={(e) => {
                    const next = e.target.value as PadSurfaceId;
                    setPadSurface(next);
                    if (next === 'dark-charcoal' && padColor.toLowerCase() === '#18181b') {
                      setPadColor('#ffffff');
                    } else if (next !== 'dark-charcoal' && isLightHex(padColor)) {
                      setPadColor('#18181b');
                    }
                  }}
                  className="px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[10.5px] cursor-pointer"
                >
                  {PAD_SURFACE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowTipCreator((v) => !v)}
                  className={`px-2 py-1 rounded text-[10.5px] flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                    showTipCreator
                      ? 'bg-[var(--ps-accent)] text-white font-medium'
                      : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)]'
                  }`}
                >
                  <Sparkles className="w-3 h-3" /> Tip Creator
                </button>
                <button
                  type="button"
                  onClick={() => resetScratchpad(false)}
                  title="Clear scratchpad"
                  className="p-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Interactive Canvas Scratchpad */}
            <div className="flex-1 p-4 flex flex-col gap-3 min-h-0 overflow-y-auto">
              <div className="relative flex-1 min-h-[260px] rounded-lg overflow-hidden border border-[var(--ps-border)] shadow-inner bg-white">
                <canvas
                  ref={scratchpadRef}
                  width={560}
                  height={360}
                  onPointerDown={handlePadPointerDown}
                  onPointerMove={handlePadPointerMove}
                  onPointerUp={handlePadPointerUp}
                  onPointerCancel={handlePadPointerUp}
                  className={`w-full h-full object-contain touch-none cursor-crosshair ${
                    darkPad ? 'bg-[#16191f]' : 'bg-[#fbf8f1]'
                  }`}
                />
                {!hasPaintedPad && (
                  <div
                    className={`absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded text-[10.5px] pointer-events-none whitespace-nowrap ${
                      darkPad
                        ? 'bg-black/55 text-white/80'
                        : 'bg-white/85 text-zinc-700 border border-zinc-300/70 shadow-sm'
                    }`}
                  >
                    Draw anywhere on this {PAD_SURFACE_OPTIONS.find((p) => p.id === padSurface)?.label} pad to test texture &amp; wet mixing
                  </div>
                )}
              </div>

              {/* Optional Custom Brush Tip Creator Drawer */}
              {showTipCreator && (
                <div className="p-3 rounded-lg bg-[var(--ps-bg-panel)] border border-[var(--ps-border)] flex items-start gap-4 shrink-0">
                  <div className="relative shrink-0 rounded border border-[var(--ps-border-subtle)] overflow-hidden bg-[repeating-conic-gradient(#1b1f27_0%_25%,#12151c_0%_50%)_50%_/_12px_12px]">
                    <canvas
                      ref={tipPadRef}
                      width={160}
                      height={160}
                      onPointerDown={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pt = {
                          x: ((e.clientX - rect.left) / rect.width) * 160,
                          y: ((e.clientY - rect.top) / rect.height) * 160,
                        };
                        tipDrawingRef.current = true;
                        tipLastPtRef.current = pt;
                        e.currentTarget.setPointerCapture(e.pointerId);
                        paintTipPad(pt);
                      }}
                      onPointerMove={(e) => {
                        if (!tipDrawingRef.current) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pt = {
                          x: ((e.clientX - rect.left) / rect.width) * 160,
                          y: ((e.clientY - rect.top) / rect.height) * 160,
                        };
                        paintTipPad(pt, tipLastPtRef.current || undefined);
                        tipLastPtRef.current = pt;
                      }}
                      onPointerUp={() => {
                        tipDrawingRef.current = false;
                        tipLastPtRef.current = null;
                      }}
                      onPointerCancel={() => {
                        tipDrawingRef.current = false;
                        tipLastPtRef.current = null;
                      }}
                      className="w-[128px] h-[128px] block cursor-crosshair touch-none"
                    />
                    {tipSymmetry > 1 && (
                      <div className="pointer-events-none absolute inset-0 border border-dashed border-sky-400/25 flex items-center justify-center">
                        <div className="w-1.5 h-1.5 rounded-full bg-sky-400/60" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div>
                        <h3 className="text-[12px] font-semibold">Custom Brush Tip Stamp Creator</h3>
                        <p className="text-[10.5px] text-[var(--ps-text-muted)]">
                          Paint white silhouette shapes or upload a PNG/grayscale tip stamp, then apply.
                        </p>
                      </div>
                      <div className="flex items-center gap-1 bg-[var(--ps-bg-app)] p-0.5 rounded border border-[var(--ps-border-subtle)]">
                        {([1, 4, 8] as const).map((sym) => (
                          <button
                            key={sym}
                            type="button"
                            onClick={() => setTipSymmetry(sym)}
                            title={`${sym}× radial symmetry`}
                            className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                              tipSymmetry === sym
                                ? 'bg-[var(--ps-accent)] text-white font-semibold'
                                : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                            }`}
                          >
                            {sym}×
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex items-center gap-2 text-[10.5px] text-[var(--ps-text-muted)]">
                        <span className="shrink-0">Tip Brush</span>
                        <input
                          type="range"
                          min={4}
                          max={36}
                          value={tipBrushSize}
                          onChange={(e) => setTipBrushSize(Number(e.target.value))}
                          className="w-full ps-slider"
                        />
                        <span className="font-mono-num w-6 text-right text-[var(--ps-text)]">{tipBrushSize}</span>
                      </label>
                      <label className="flex items-center gap-2 text-[10.5px] text-[var(--ps-text-muted)]">
                        <span className="shrink-0">Hardness</span>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          value={tipBrushHardness}
                          onChange={(e) => setTipBrushHardness(Number(e.target.value))}
                          className="w-full ps-slider"
                        />
                        <span className="font-mono-num w-8 text-right text-[var(--ps-text)]">{tipBrushHardness}%</span>
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setTipPadEraser((v) => !v)}
                        className={`px-2 py-1 rounded text-[10.5px] flex items-center gap-1 cursor-pointer ${
                          tipPadEraser ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'
                        }`}
                      >
                        <Eraser className="w-3 h-3" /> {tipPadEraser ? 'Erasing' : 'Draw White'}
                      </button>
                      <button
                        type="button"
                        onClick={() => seedTipPad('star')}
                        className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
                      >
                        Star
                      </button>
                      <button
                        type="button"
                        onClick={() => seedTipPad('spatter')}
                        className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
                      >
                        Spatter
                      </button>
                      <button
                        type="button"
                        onClick={() => seedTipPad('chisel')}
                        className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
                      >
                        Chisel
                      </button>
                      <button
                        type="button"
                        onClick={() => seedTipPad('clear')}
                        className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] cursor-pointer"
                      >
                        Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => tipUploadRef.current?.click()}
                        className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10.5px] flex items-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" /> Upload PNG
                      </button>
                      <button
                        type="button"
                        onClick={applyCustomTipFromPad}
                        className="px-2.5 py-1 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[10.5px] font-semibold cursor-pointer ml-auto"
                      >
                        Use as Brush Tip
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Active Brush Summary Line */}
              <div className="flex items-center justify-between text-[11px] text-[var(--ps-text-muted)] px-1">
                <span>{activePreset?.description || 'Custom procedural brush engine configuration'}</span>
                <span className="font-mono-num shrink-0 ml-3">
                  Spacing {brush.spacing}% · Wet {brush.wetness ?? 0}% · Grain {brush.textureDepth ?? 0}%
                </span>
              </div>
            </div>
          </section>

          {/* Column 3: Pro Brush Engine Parameter Inspector (Edge-Resizable) */}
          <aside
            style={{ width: `${inspectorWidth}px` }}
            className="relative border-l border-[var(--ps-border)] bg-[var(--ps-bg-panel)] flex flex-col shrink-0"
          >
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize brush inspector width"
              title="Drag to resize inspector · Double-click to reset"
              onPointerDown={(e) => startColumnResize(e, 'right')}
              onDoubleClick={() => setInspectorWidth(332)}
              className="absolute top-0 bottom-0 -left-[3px] w-[6px] cursor-col-resize z-20 hover:bg-[var(--ps-accent-bright)]/50 transition-colors"
            />
            <div className="p-2 border-b border-[var(--ps-border)] grid grid-cols-3 gap-1 bg-[var(--ps-bg-panel-header)]">
              {(
                [
                  ['shape', 'Tip & Shape', Sliders],
                  ['dynamics', 'Dynamics', Sparkles],
                  ['scatter', 'Scatter', Copy],
                  ['grain', 'Paper Grain', Layers],
                  ['color', 'Color Mix', Palette],
                  ['wet', 'Wet Paint', Droplets],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setEngineTab(id)}
                  className={`px-2 py-1.5 rounded text-[10.5px] flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                    engineTab === id
                      ? 'bg-[var(--ps-accent)] text-white font-semibold'
                      : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {engineTab === 'shape' && (
                <>
                  <label className="block space-y-1.5">
                    <span className="text-[11px] text-[var(--ps-text-muted)]">Brush Tip Engine</span>
                    <select
                      aria-label="Brush tip engine"
                      value={brush.tipShape}
                      onChange={(e) => {
                        const nextTip = e.target.value as BrushTipShape;
                        onChangeBrush({ tipShape: nextTip });
                        if (nextTip === 'custom') setShowTipCreator(true);
                      }}
                      className="w-full px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px]"
                    >
                      {(Object.keys(BRUSH_TIP_LABELS) as BrushTipShape[]).map((tip) => (
                        <option key={tip} value={tip}>
                          {BRUSH_TIP_LABELS[tip]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <SliderRow label="Master Size" value={brush.size} min={1} max={240} unit="px" onChange={(v) => onChangeBrush({ size: v })} />
                  <SliderRow label="Hardness" value={brush.hardness} min={0} max={100} onChange={(v) => onChangeBrush({ hardness: v })} />
                  <SliderRow label="Roundness" value={brush.roundness} min={10} max={100} onChange={(v) => onChangeBrush({ roundness: v })} />
                  <SliderRow label="Tip Angle" value={brush.angle} min={0} max={360} unit="°" onChange={(v) => onChangeBrush({ angle: v })} />
                  <SliderRow label="Dab Spacing" value={brush.spacing} min={3} max={200} onChange={(v) => onChangeBrush({ spacing: v })} />

                  {(brush.tipShape === 'bristle' || brush.tipShape === 'oil' || brush.tipShape === 'rake') && (
                    <SliderRow
                      label={brush.tipShape === 'rake' ? 'Rake Teeth Count' : 'Bristle Filaments'}
                      value={brush.bristleCount ?? 14}
                      min={4}
                      max={32}
                      unit=""
                      onChange={(v) => onChangeBrush({ bristleCount: v })}
                    />
                  )}

                  <label className="flex items-center justify-between pt-2 border-t border-[var(--ps-border)] text-[11px] cursor-pointer">
                    <span>Angle Follows Stroke Direction</span>
                    <input
                      type="checkbox"
                      checked={Boolean(brush.angleFollowsStroke)}
                      onChange={(e) => onChangeBrush({ angleFollowsStroke: e.target.checked })}
                    />
                  </label>

                  {/* Dual Brush Secondary Tip Masking */}
                  <div className="pt-3 border-t border-[var(--ps-border)] space-y-2.5">
                    <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer">
                      <span>Dual Brush Texture Mask</span>
                      <input
                        type="checkbox"
                        checked={Boolean(brush.dualBrushEnabled)}
                        onChange={(e) => onChangeBrush({ dualBrushEnabled: e.target.checked })}
                      />
                    </label>
                    {brush.dualBrushEnabled && (
                      <>
                        <label className="block space-y-1">
                          <span className="text-[10.5px] text-[var(--ps-text-muted)]">Secondary Mask Tip</span>
                          <select
                            aria-label="Dual brush secondary tip"
                            value={brush.dualBrushTip ?? 'charcoal'}
                            onChange={(e) => onChangeBrush({ dualBrushTip: e.target.value as BrushTipShape })}
                            className="w-full px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px]"
                          >
                            {(Object.keys(BRUSH_TIP_LABELS) as BrushTipShape[])
                              .filter((k) => k !== 'custom')
                              .map((tip) => (
                                <option key={tip} value={tip}>
                                  {BRUSH_TIP_LABELS[tip]}
                                </option>
                              ))}
                          </select>
                        </label>
                        <SliderRow
                          label="Dual Tip Scale"
                          value={brush.dualBrushScale ?? 85}
                          min={30}
                          max={200}
                          onChange={(v) => onChangeBrush({ dualBrushScale: v })}
                        />
                        <SliderRow
                          label="Dual Scatter"
                          value={brush.dualBrushScatter ?? 25}
                          min={0}
                          max={100}
                          onChange={(v) => onChangeBrush({ dualBrushScatter: v })}
                        />
                      </>
                    )}
                  </div>
                </>
              )}

              {engineTab === 'dynamics' && (
                <>
                  <SliderRow label="Size Jitter" value={brush.sizeJitter} min={0} max={100} onChange={(v) => onChangeBrush({ sizeJitter: v })} />
                  <SliderRow label="Opacity Jitter" value={brush.opacityJitter} min={0} max={100} onChange={(v) => onChangeBrush({ opacityJitter: v })} />
                  <SliderRow label="Angle Jitter" value={brush.angleJitter ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ angleJitter: v })} />
                  <SliderRow label="Roundness Jitter" value={brush.roundnessJitter ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ roundnessJitter: v })} />

                  <div className="pt-3 border-t border-[var(--ps-border)] space-y-3">
                    <div className="text-[11px] font-semibold text-[var(--ps-text)]">Krita Velocity, Taper &amp; Stabilization</div>
                    <SliderRow
                      label="Krita Velocity → Size"
                      value={brush.velocitySize ?? 0}
                      min={-100}
                      max={100}
                      onChange={(v) => onChangeBrush({ velocitySize: v })}
                    />
                    <SliderRow label="Start Taper" value={brush.taperStart ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ taperStart: v })} />
                    <SliderRow label="End Taper" value={brush.taperEnd ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ taperEnd: v })} />
                    <SliderRow label="Stroke Smoothing" value={brush.smoothing} min={0} max={95} onChange={(v) => onChangeBrush({ smoothing: v })} />
                    <label className="flex items-center justify-between text-[11px] cursor-pointer">
                      <span>Pulled-String Inking Stabilizer</span>
                      <input
                        type="checkbox"
                        checked={Boolean(brush.pullString)}
                        onChange={(e) => onChangeBrush({ pullString: e.target.checked })}
                      />
                    </label>
                  </div>

                  <div className="pt-3 border-t border-[var(--ps-border)] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold">Stylus Pressure Response</span>
                      <select
                        value={tabletSettings.pressureCurve}
                        onChange={(e) => onChangeTabletSettings({ pressureCurve: e.target.value as PressureCurve })}
                        className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[10.5px]"
                      >
                        <option value="soft">Soft</option>
                        <option value="linear">Linear</option>
                        <option value="firm">Firm</option>
                      </select>
                    </div>
                    {/* Live Pressure Gamma Response Graph */}
                    <div className="p-2 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                      <svg viewBox="0 0 120 72" className="w-full h-[68px] overflow-visible">
                        <line x1="8" y1="64" x2="112" y2="64" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
                        <line x1="8" y1="8" x2="8" y2="64" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
                        <line x1="8" y1="64" x2="112" y2="8" stroke="rgba(255,255,255,0.12)" strokeDasharray="3 3" strokeWidth="1" />
                        <path
                          d={Array.from({ length: 21 }, (_, i) => {
                            const t = i / 20;
                            const out = applyPressureGamma(t, brush.pressureGamma ?? 1.0);
                            const px = 8 + t * 104;
                            const py = 64 - out * 56;
                            return `${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
                          }).join(' ')}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                      </svg>
                      <label className="block space-y-1">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <span className="text-[var(--ps-text-muted)]">Response Gamma</span>
                          <span className="font-mono-num">{(brush.pressureGamma ?? 1.0).toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={35}
                          max={280}
                          value={Math.round((brush.pressureGamma ?? 1.0) * 100)}
                          onChange={(e) => onChangeBrush({ pressureGamma: Number(e.target.value) / 100 })}
                          className="w-full ps-slider"
                        />
                      </label>
                    </div>
                  </div>
                </>
              )}

              {engineTab === 'scatter' && (
                <>
                  <SliderRow label="Scatter Radius" value={brush.scatter} min={0} max={200} onChange={(v) => onChangeBrush({ scatter: v })} />
                  <SliderRow label="Dab Count per Step" value={brush.scatterCount ?? 1} min={1} max={8} unit="×" onChange={(v) => onChangeBrush({ scatterCount: v })} />
                  <SliderRow label="Brush Opacity" value={brush.opacity} min={1} max={100} onChange={(v) => onChangeBrush({ opacity: v })} />
                  <SliderRow label="Ink Flow" value={brush.flow} min={1} max={100} onChange={(v) => onChangeBrush({ flow: v })} />
                </>
              )}

              {engineTab === 'grain' && (
                <>
                  <label className="block space-y-1.5">
                    <span className="text-[11px] text-[var(--ps-text-muted)]">Paper / Surface Grain Texture</span>
                    <select
                      aria-label="Paper grain texture"
                      value={brush.textureId ?? 'none'}
                      onChange={(e) => {
                        const nextTex = e.target.value as BrushTextureId;
                        onChangeBrush({
                          textureId: nextTex,
                          textureDepth: nextTex === 'none' ? 0 : Math.max(45, brush.textureDepth ?? 55),
                        });
                      }}
                      className="w-full px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px]"
                    >
                      {(Object.keys(BRUSH_TEXTURE_LABELS) as BrushTextureId[]).map((tex) => (
                        <option key={tex} value={tex}>
                          {BRUSH_TEXTURE_LABELS[tex]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <SliderRow label="Grain Depth" value={brush.textureDepth ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ textureDepth: v })} />
                  <SliderRow label="Grain Scale" value={brush.textureScale ?? 100} min={25} max={300} onChange={(v) => onChangeBrush({ textureScale: v })} />
                  <p className="text-[10.5px] leading-relaxed text-[var(--ps-text-muted)] pt-2 border-t border-[var(--ps-border)]">
                    Paper grain stays locked in canvas coordinates so repeated strokes naturally build up pigment on the tooth peaks—just like real watercolor paper or woven linen.
                  </p>
                </>
              )}

              {engineTab === 'color' && (
                <>
                  <SliderRow label="Foreground ↔ Background Mix" value={brush.fgBgMix ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ fgBgMix: v })} />
                  <SliderRow label="Hue Jitter" value={brush.hueJitter ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ hueJitter: v })} />
                  <SliderRow label="Saturation Jitter" value={brush.saturationJitter ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ saturationJitter: v })} />
                  <SliderRow label="Brightness Jitter" value={brush.brightnessJitter ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ brightnessJitter: v })} />
                  <p className="text-[10.5px] leading-relaxed text-[var(--ps-text-muted)] pt-2 border-t border-[var(--ps-border)]">
                    Ideal for painterly foliage, natural skin tones, weathered stonework, and expressive brushwork without flat digital uniformity.
                  </p>
                </>
              )}

              {engineTab === 'wet' && (
                <>
                  <label className="flex items-center justify-between p-2 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] text-[11px] cursor-pointer">
                    <div>
                      <div className="font-semibold text-[var(--ps-text)]">Rebelle 5 Kubelka-Munk Pigments</div>
                      <div className="text-[9.5px] text-[var(--ps-text-muted)]">Optical subtractive mixing (Blue + Yellow = Green)</div>
                    </div>
                    <input
                      type="checkbox"
                      aria-label="Rebelle Kubelka-Munk Pigment Mixing"
                      checked={Boolean(brush.pigmentMix)}
                      onChange={(e) => onChangeBrush({ pigmentMix: e.target.checked })}
                    />
                  </label>
                  <SliderRow
                    label="Corel Hard→Mixer Hold Blend"
                    value={brush.autoMixOnHold ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => onChangeBrush({ autoMixOnHold: v })}
                  />
                  <SliderRow
                    label="Paint Load Depletion"
                    value={brush.depletionRate ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => onChangeBrush({ depletionRate: v })}
                  />
                  <SliderRow label="Wetness (Canvas Pigment Pickup)" value={brush.wetness ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ wetness: v })} />
                  <SliderRow label="Paint Load (Fresh Ink Replenish)" value={brush.paintLoad ?? 100} min={0} max={100} onChange={(v) => onChangeBrush({ paintLoad: v })} />
                  <SliderRow
                    label="Multi-Bristle Streaks"
                    value={brush.bristleStreaks ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => onChangeBrush({ bristleStreaks: v })}
                  />
                  <SliderRow
                    label="Spatial Smudge / Smear"
                    value={brush.smudgeStrength ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => onChangeBrush({ smudgeStrength: v })}
                  />
                  <SliderRow label="Rebelle 5 3D Impasto Relief" value={brush.impastoDepth ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ impastoDepth: v })} />
                  <SliderRow
                    label="Rebelle 5 Water Diffusion"
                    value={brush.waterDiffusion ?? 0}
                    min={0}
                    max={100}
                    onChange={(v) => onChangeBrush({ waterDiffusion: v })}
                  />
                  <SliderRow label="Rebelle 5 Watercolor Granulation" value={brush.granulation ?? 0} min={0} max={100} onChange={(v) => onChangeBrush({ granulation: v })} />
                  <label className="flex items-center justify-between pt-2 border-t border-[var(--ps-border)] text-[11px] cursor-pointer">
                    <span>Watercolor Wet Edges Halo</span>
                    <input
                      type="checkbox"
                      checked={Boolean(brush.wetEdges)}
                      onChange={(e) => onChangeBrush({ wetEdges: e.target.checked })}
                    />
                  </label>
                  <p className="text-[10.5px] leading-relaxed text-[var(--ps-text-muted)] pt-2 border-t border-[var(--ps-border)]">
                    Click <strong className="text-[var(--ps-text)]">Wet Mix Test</strong>, pick <strong className="text-[var(--ps-text)]">Corel Hard-to-Mixer</strong> or <strong className="text-[var(--ps-text)]">Rebelle 5 Impasto Oil</strong>, and scrub across Blue &amp; Yellow to feel hard-to-mixer edge smoothing, multi-bristle oil streaks, and sculpted 3D impasto ridges.
                  </p>
                </>
              )}
            </div>

            <footer className="p-3 border-t border-[var(--ps-border)] bg-[var(--ps-bg-panel-header)] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  onChangeBrush(createDefaultBrushSettings());
                  setHasPaintedPad(false);
                }}
                className="px-3 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[11px] font-semibold cursor-pointer"
              >
                Use Brush
              </button>
            </footer>
          </aside>
        </div>
      </div>
    </div>
  );
};
