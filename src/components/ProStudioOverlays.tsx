import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  Film,
  FlipHorizontal2,
  Image as ImageIcon,
  Pause,
  Pipette,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { SelectionRegion } from '../types/editor';
import { rgbToHex } from '../engine/color';

/* =========================================================================
 * 1. FLOATING ARTIST REFERENCE WINDOW (Zoom, Pan, Flip, Value Check, Eyedropper)
 * ========================================================================= */
interface FloatingReferenceWindowProps {
  isMobile?: boolean;
  onSampleColor: (hex: string) => void;
  onClose: () => void;
}

export const FloatingReferenceWindow: React.FC<FloatingReferenceWindowProps> = ({
  isMobile = false,
  onSampleColor,
  onClose,
}) => {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [imgName, setImgName] = useState('Reference');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [flipX, setFlipX] = useState(false);
  const [grayscale, setGrayscale] = useState(false);
  const [eyedropperActive, setEyedropperActive] = useState(true);
  const [pickedHex, setPickedHex] = useState<string | null>(null);
  const [pos, setPos] = useState({ x: 64, y: 74 });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragWinRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const dragPanRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);

  const loadFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        imgRef.current = img;
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        const ctx = c.getContext('2d');
        if (ctx) ctx.drawImage(img, 0, 0);
        sampleCanvasRef.current = c;
        setImgUrl(dataUrl);
        setImgName(file.name);
        setZoom(1);
        setPan({ x: 0, y: 0 });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgUrl) return;
    if (eyedropperActive && sampleCanvasRef.current && imgRef.current) {
      const box = e.currentTarget.getBoundingClientRect();
      const sc = sampleCanvasRef.current;
      // Map click into displayed object-contain image coordinates
      const cx = box.left + box.width / 2 + pan.x;
      const cy = box.top + box.height / 2 + pan.y;
      const fitScale = Math.min(box.width / sc.width, box.height / sc.height) * zoom;
      const relX = (e.clientX - cx) / Math.max(0.01, fitScale);
      const relY = (e.clientY - cy) / Math.max(0.01, fitScale);
      const ix = Math.floor((flipX ? -relX : relX) + sc.width / 2);
      const iy = Math.floor(relY + sc.height / 2);
      if (ix >= 0 && iy >= 0 && ix < sc.width && iy < sc.height) {
        const ctx = sc.getContext('2d');
        if (ctx) {
          const px = ctx.getImageData(ix, iy, 1, 1).data;
          const hex = rgbToHex(px[0], px[1], px[2]);
          setPickedHex(hex);
          onSampleColor(hex);
        }
      }
      return;
    }
    dragPanRef.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragPanRef.current) return;
    setPan({
      x: dragPanRef.current.ox + (e.clientX - dragPanRef.current.sx),
      y: dragPanRef.current.oy + (e.clientY - dragPanRef.current.sy),
    });
  };

  const handleViewportPointerUp = () => {
    dragPanRef.current = null;
  };

  const cardContent = (
    <div
      data-testid="floating-reference-window"
      className={`bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-lg shadow-2xl overflow-hidden flex flex-col ${
        isMobile ? 'w-[92vw] max-w-md h-[68vh]' : 'w-[280px] h-[340px]'
      }`}
    >
      {/* Drag Handle Header */}
      <div
        onPointerDown={(e) => {
          if (isMobile) return;
          dragWinRef.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y };
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragWinRef.current) return;
          setPos({
            x: Math.max(8, Math.min(window.innerWidth - 290, dragWinRef.current.ox + (e.clientX - dragWinRef.current.sx))),
            y: Math.max(36, Math.min(window.innerHeight - 140, dragWinRef.current.oy + (e.clientY - dragWinRef.current.sy))),
          });
        }}
        onPointerUp={() => {
          dragWinRef.current = null;
        }}
        className="h-8 px-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between gap-2 cursor-move select-none shrink-0"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <ImageIcon className="w-3.5 h-3.5 text-[var(--ps-accent-bright)] shrink-0" />
          <span className="text-[11px] font-semibold truncate">{imgName}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Load reference image"
            className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10px] font-medium cursor-pointer"
          >
            Load
          </button>
          <button
            type="button"
            aria-label="Close reference window"
            onClick={onClose}
            className="p-1 rounded text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Reference Canvas Area */}
      <div
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const f = e.dataTransfer.files?.[0];
          if (f && f.type.startsWith('image/')) loadFile(f);
        }}
        className={`flex-1 relative overflow-hidden bg-[#15181e] flex items-center justify-center touch-none ${
          imgUrl ? (eyedropperActive ? 'cursor-crosshair' : 'cursor-grab') : ''
        }`}
      >
        {imgUrl ? (
          <img
            src={imgUrl}
            alt="Artist reference"
            draggable={false}
            className="max-w-full max-h-full object-contain select-none pointer-events-none"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) scaleX(${flipX ? -1 : 1})`,
              filter: grayscale ? 'grayscale(100%)' : 'none',
            }}
          />
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center gap-2 p-4 text-center text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
          >
            <Upload className="w-6 h-6 text-[var(--ps-accent-bright)]" />
            <span className="text-[11px] font-medium">Drop or Click to Load Reference Photo</span>
            <span className="text-[9.5px] opacity-75">Sample colors directly into your brush</span>
          </button>
        )}
        {pickedHex && (
          <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-white/20 flex items-center gap-1.5 text-[10px] font-mono-num text-white pointer-events-none">
            <span className="w-3 h-3 rounded-sm border border-white/40" style={{ backgroundColor: pickedHex }} />
            <span>{pickedHex.toUpperCase()}</span>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="h-9 px-2 bg-[var(--ps-bg-app)] border-t border-[var(--ps-border)] flex items-center justify-between gap-1 shrink-0">
        <button
          type="button"
          onClick={() => setEyedropperActive((v) => !v)}
          className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium cursor-pointer ${
            eyedropperActive
              ? 'bg-[var(--ps-accent)] text-white'
              : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
          }`}
          title={eyedropperActive ? 'Eyedropper active — click photo to pick color' : 'Pan mode — drag photo to move'}
        >
          <Pipette className="w-3 h-3" />
          <span>{eyedropperActive ? 'Pick' : 'Pan'}</span>
        </button>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            aria-label="Zoom out reference"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z / 1.25).toFixed(2))))}
            className="p-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <button
            type="button"
            aria-label="Reset reference view"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className="px-1.5 py-1 rounded text-[10px] font-mono-num text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            aria-label="Zoom in reference"
            onClick={() => setZoom((z) => Math.min(5, Number((z * 1.25).toFixed(2))))}
            className="p-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
          <button
            type="button"
            aria-label="Flip reference horizontally"
            onClick={() => setFlipX((v) => !v)}
            className={`p-1.5 rounded cursor-pointer ${flipX ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'}`}
          >
            <FlipHorizontal2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            aria-label="Grayscale value check on reference"
            onClick={() => setGrayscale((v) => !v)}
            className={`px-1.5 py-1 rounded text-[10px] font-semibold cursor-pointer ${
              grayscale ? 'bg-amber-500 text-black' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
            }`}
          >
            B&amp;W
          </button>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );

  if (isMobile) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3" onClick={onClose}>
        <div onClick={(e) => e.stopPropagation()}>{cardContent}</div>
      </div>
    );
  }

  return (
    <div className="fixed z-40" style={{ left: pos.x, top: pos.y }}>
      {cardContent}
    </div>
  );
};

/* =========================================================================
 * 2. REFINE EDGE & COLOR RANGE SELECTION STUDIO MODAL
 * ========================================================================= */
interface RefineEdgeModalProps {
  hasSelection: boolean;
  initialMode?: 'refine' | 'color-range';
  fgColor: string;
  selection: SelectionRegion | null;
  onApplyRefine: (opts: { expandPx: number; featherPx: number; smoothPx: number; createMask: boolean }) => void;
  onApplyColorRange: (opts: { hex: string; fuzziness: number; createMask: boolean }) => void;
  onClose: () => void;
}

export const RefineEdgeModal: React.FC<RefineEdgeModalProps> = ({
  hasSelection,
  initialMode = 'refine',
  fgColor,
  selection,
  onApplyRefine,
  onApplyColorRange,
  onClose,
}) => {
  const [tab, setTab] = useState<'refine' | 'color-range'>(hasSelection ? initialMode : 'color-range');
  const [expandPx, setExpandPx] = useState(0);
  const [featherPx, setFeatherPx] = useState(selection?.featherPx || 2);
  const [smoothPx, setSmoothPx] = useState(1);
  const [targetHex, setTargetHex] = useState(fgColor);
  const [fuzziness, setFuzziness] = useState(42);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Refine Edge and Color Range"
      data-testid="refine-edge-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3"
    >
      <div className="w-full max-w-md bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-lg shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <h2 className="font-semibold flex items-center gap-1.5">
            <Sliders className="w-4 h-4 text-[var(--ps-accent-bright)]" />
            <span>Select &amp; Mask — Refine Edge / Color Range</span>
          </h2>
          <button type="button" aria-label="Close refine edge modal" onClick={onClose} className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="p-3 pb-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)]">
            <button
              type="button"
              disabled={!hasSelection}
              onClick={() => setTab('refine')}
              className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                tab === 'refine' ? 'bg-[var(--ps-accent)] text-white' : 'text-[var(--ps-text-muted)]'
              }`}
            >
              Refine Selection Edge
            </button>
            <button
              type="button"
              onClick={() => setTab('color-range')}
              className={`py-1.5 rounded text-[11px] font-semibold cursor-pointer ${
                tab === 'color-range' ? 'bg-[var(--ps-accent)] text-white' : 'text-[var(--ps-text-muted)]'
              }`}
            >
              Color Range Select
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3.5">
          {tab === 'refine' ? (
            <>
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ps-text-muted)]">Expand / Contract Edge</span>
                  <span className="font-mono-num">{expandPx > 0 ? `+${expandPx}` : expandPx} px</span>
                </div>
                <input
                  type="range"
                  min={-24}
                  max={24}
                  value={expandPx}
                  onChange={(e) => setExpandPx(Number(e.target.value))}
                  className="w-full ps-slider"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ps-text-muted)]">Feather Radius</span>
                  <span className="font-mono-num">{featherPx} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={32}
                  value={featherPx}
                  onChange={(e) => setFeatherPx(Number(e.target.value))}
                  className="w-full ps-slider"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ps-text-muted)]">Smooth Contour</span>
                  <span className="font-mono-num">{smoothPx} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={16}
                  value={smoothPx}
                  onChange={(e) => setSmoothPx(Number(e.target.value))}
                  className="w-full ps-slider"
                />
              </label>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onApplyRefine({ expandPx, featherPx, smoothPx, createMask: false });
                    onClose();
                  }}
                  className="flex-1 py-2 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] font-semibold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" /> Apply Selection
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyRefine({ expandPx, featherPx, smoothPx, createMask: true });
                    onClose();
                  }}
                  className="flex-1 py-2 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Create Layer Mask
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between p-2.5 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)]">
                <div>
                  <div className="font-semibold">Sampled Target Color</div>
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Selects matching tones across the active canvas</div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label="Color range target color"
                    value={targetHex}
                    onChange={(e) => setTargetHex(e.target.value)}
                    className="w-8 h-8 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer"
                  />
                  <span className="font-mono-num text-[11px]">{targetHex.toUpperCase()}</span>
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--ps-text-muted)]">Color Fuzziness (Tolerance)</span>
                  <span className="font-mono-num">{fuzziness}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={160}
                  value={fuzziness}
                  onChange={(e) => setFuzziness(Number(e.target.value))}
                  className="w-full ps-slider"
                />
              </label>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onApplyColorRange({ hex: targetHex, fuzziness, createMask: false });
                    onClose();
                  }}
                  className="flex-1 py-2 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] font-semibold cursor-pointer"
                >
                  Select Color Range
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onApplyColorRange({ hex: targetHex, fuzziness, createMask: true });
                    onClose();
                  }}
                  className="flex-1 py-2 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
                >
                  Mask Color Range
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* =========================================================================
 * 3. TIME-LAPSE PROCESS REPLAY & WEBM EXPORT MODAL
 * ========================================================================= */
export interface TimelapseFrame {
  id: string;
  label: string;
  dataUrl: string;
  ts: number;
}

interface TimeLapseModalProps {
  docName: string;
  docWidth: number;
  docHeight: number;
  frames: TimelapseFrame[];
  onClearFrames: () => void;
  onClose: () => void;
}

export const TimeLapseModal: React.FC<TimeLapseModalProps> = ({
  docName,
  docWidth,
  docHeight,
  frames,
  onClearFrames,
  onClose,
}) => {
  const [frameIdx, setFrameIdx] = useState(Math.max(0, frames.length - 1));
  const [playing, setPlaying] = useState(false);
  const [fps, setFps] = useState(8);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!playing || frames.length <= 1) return;
    const timer = window.setInterval(() => {
      setFrameIdx((idx) => (idx + 1 >= frames.length ? 0 : idx + 1));
    }, Math.round(1000 / fps));
    return () => window.clearInterval(timer);
  }, [playing, fps, frames.length]);

  const currentFrame = frames[Math.min(frameIdx, Math.max(0, frames.length - 1))];

  const handleExportWebm = async () => {
    if (frames.length === 0 || typeof MediaRecorder === 'undefined') {
      setExportStatus('WebM recording is not supported by this browser.');
      return;
    }
    setExporting(true);
    setPlaying(false);
    setExportStatus('Rendering video frames…');
    try {
      const c = document.createElement('canvas');
      const maxDim = 960;
      const scale = Math.min(1, maxDim / Math.max(docWidth, docHeight));
      c.width = Math.max(160, Math.round(docWidth * scale));
      c.height = Math.max(120, Math.round(docHeight * scale));
      const ctx = c.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      const stream = c.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      });
      recorder.start();

      const delayMs = Math.max(50, Math.round(1000 / fps));
      for (let i = 0; i < frames.length; i++) {
        setFrameIdx(i);
        await new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            ctx.drawImage(img, 0, 0, c.width, c.height);
            setTimeout(resolve, delayMs);
          };
          img.onerror = () => resolve();
          img.src = frames[i].dataUrl;
        });
      }
      // Hold final artwork frame briefly
      await new Promise((r) => setTimeout(r, 600));
      recorder.stop();
      const blob = await donePromise;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${docName.replace(/[^a-zA-Z0-9_-]/g, '_')}_timelapse.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setExportStatus('Exported WebM time-lapse!');
    } catch (err) {
      setExportStatus(`Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Time-Lapse Process Replay"
      data-testid="timelapse-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3"
    >
      <div className="w-full max-w-2xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh] text-xs">
        <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
          <h2 className="font-semibold flex items-center gap-2">
            <Film className="w-4 h-4 text-[var(--ps-accent-bright)]" />
            <span>Time-Lapse Studio Replay ({frames.length} frames)</span>
          </h2>
          <button type="button" aria-label="Close time-lapse modal" onClick={onClose} className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          <div className="aspect-video w-full rounded bg-[#111318] border border-[var(--ps-border)] flex items-center justify-center overflow-hidden">
            {currentFrame ? (
              <img src={currentFrame.dataUrl} alt={currentFrame.label} className="max-w-full max-h-full object-contain" />
            ) : (
              <span className="text-[var(--ps-text-muted)]">Start painting or editing to record time-lapse frames automatically.</span>
            )}
          </div>

          {frames.length > 0 && (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (frameIdx >= frames.length - 1) setFrameIdx(0);
                    setPlaying((p) => !p);
                  }}
                  className="px-3 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold flex items-center gap-1 cursor-pointer"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{playing ? 'Pause' : 'Replay'}</span>
                </button>
                <input
                  type="range"
                  aria-label="Time-lapse scrubber"
                  min={0}
                  max={Math.max(0, frames.length - 1)}
                  value={frameIdx}
                  onChange={(e) => {
                    setPlaying(false);
                    setFrameIdx(Number(e.target.value));
                  }}
                  className="flex-1 ps-slider"
                />
                <span className="font-mono-num text-[10.5px] text-[var(--ps-text-muted)] w-14 text-right">
                  {frameIdx + 1}/{frames.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--ps-border)]">
                <div className="flex items-center gap-1.5">
                  <span className="text-[var(--ps-text-muted)]">Speed:</span>
                  {[4, 8, 15, 24].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setFps(rate)}
                      className={`px-2 py-1 rounded font-mono-num text-[10.5px] cursor-pointer ${
                        fps === rate ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
                      }`}
                    >
                      {rate}fps
                    </button>
                  ))}
                  {currentFrame && (
                    <span className="text-[10px] text-[var(--ps-text-dim)] ml-2 truncate max-w-[160px]">
                      {currentFrame.label}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onClearFrames}
                    className="px-2.5 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-red-600/30 text-[var(--ps-text-muted)] hover:text-red-300 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                  <button
                    type="button"
                    disabled={exporting || frames.length === 0}
                    onClick={handleExportWebm}
                    className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{exporting ? 'Rendering…' : 'Export .WebM'}</span>
                  </button>
                </div>
              </div>
              {exportStatus && (
                <div className="text-[11px] text-[var(--ps-accent-bright)]">{exportStatus}</div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
