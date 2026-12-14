import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Cloud,
  CloudOff,
  Contrast,
  FlipHorizontal2,
  Grid,
  Minus,
  Move,
  Paintbrush,
  Plus,
  RotateCcw,
  RotateCw,
  Sliders,
  Sparkles,
  Upload,
  Users,
  Wand2,
} from 'lucide-react';
import type {
  BrushSettings,
  CollaboratorPresence,
  CursorStyle,
  FreeTransformState,
  Layer,
  SelectionRegion,
  SpongeMode,
  SymmetryMode,
  ToolId,
  TracingReferenceState,
  VectorAnchor,
  VectorShape,
} from '../types/editor';
import type { ChannelVisibility, DirtyRect } from '../engine/compositor';
import { compositeDocument } from '../engine/compositor';
import { applyPressureGamma, computePulledStringPoint, createWetMixReservoir, drawBrushDab, drawBrushSegment } from '../engine/brush';
import type { BrushMode, WetMixReservoir } from '../engine/brush';
import { hexToRgb, rgbToHex, GRADIENT_PRESETS } from '../engine/color';
import { floodFillPixels, hitTestVectorShape } from '../engine/vector';
import { generateVectorInkSplat } from '../engine/vectorTrace';
import { computeStylusDynamics, shouldRejectPalm } from '../engine/tablet';
import type { TabletSettings } from '../engine/tablet';
import {
  computeLiveBrushCursorGeometry,
  drawBrushCursorOverlay,
  isBrushCursorTool,
  type HoverStylusState,
} from '../engine/cursorPreview';
import type { ShapeToolOptions, TextToolOptions } from './OptionsBar';

interface CanvasViewportProps {
  docName: string;
  docWidth: number;
  docHeight: number;
  dpi: number;
  layers: Layer[];
  activeLayerId: string;
  activeTool: ToolId;
  fgColor: string;
  bgColor: string;
  brush: BrushSettings;
  cursorStyle: CursorStyle;
  spongeMode: SpongeMode;
  tabletSettings: TabletSettings;
  symmetry: SymmetryMode;
  autoSelectLayer: boolean;
  sampleAllLayers: boolean;
  editingMask: boolean;
  shapeOpts: ShapeToolOptions;
  textOpts: TextToolOptions;
  tolerance: number;
  gradientPresetId: string;
  gradientRadial: boolean;
  zoom: number;
  pan: { x: number; y: number };
  showRulers: boolean;
  showGrid: boolean;
  viewRotationDeg: number;
  viewFlipX: boolean;
  grayscaleProof: boolean;
  showFloatingBar: boolean;
  showStatusBar: boolean;
  autoSaveStatus?: string;
  selection: SelectionRegion | null;
  channels: ChannelVisibility;
  pendingCrop: { x: number; y: number; width: number; height: number } | null;
  penAnchors: VectorAnchor[];
  freeTransform: FreeTransformState | null;
  tracingRef: TracingReferenceState;
  remotePeers: CollaboratorPresence[];
  workspaceMode: 'personal' | 'shared';
  workspaceCode: string | null;
  isOnline: boolean;
  cloudSynced: boolean;
  compositeTrigger: number;
  onChangeZoom: (z: number) => void;
  onChangePan: (p: { x: number; y: number }) => void;
  onChangeViewRotation: (deg: number) => void;
  onToggleViewFlip: () => void;
  onToggleGrayscaleProof: () => void;
  onToggleAlphaLock: () => void;
  onOpenCameraRaw: () => void;
  onOpenCurves: () => void;
  onOpenBrushStudio?: () => void;
  onContentAwareFill: () => void;
  onFreeTransform: () => void;
  onOpenVectorTrace: () => void;
  onInvertSelection: () => void;
  onDeselect: () => void;
  onDropFiles: (files: FileList, dropZone?: 'auto' | 'place-layer' | 'open-document') => void;
  onViewportResize: (size: { width: number; height: number }) => void;
  onSelectLayer: (id: string) => void;
  onSampleColor: (hex: string) => void;
  onSelectionChange: (sel: SelectionRegion | null) => void;
  onPendingCropChange: (rect: { x: number; y: number; width: number; height: number } | null) => void;
  onPenAnchorsChange: (anchors: VectorAnchor[]) => void;
  onUpdateVectorShapes: (layerId: string, shapes: VectorShape[], recordHistory?: boolean) => void;
  onAddVectorShapesBatch: (shapes: VectorShape[], label: string) => void;
  onLayerMove: (layerId: string, x: number, y: number) => void;
  onChangeFreeTransform: (patch: Partial<FreeTransformState>) => void;
  onAddVectorShape: (shape: VectorShape) => void;
  onPlaceTextAt: (x: number, y: number, text: string) => void;
  onCommitRasterMutation: (label: string, broadcastData?: { layerId: string; stroke?: any }) => void;
  onStylusTelemetry: (info: { active: boolean; pressure: number; tiltX: number; tiltY: number; pointerType: string }) => void;
  onCanvasContextMenu: (e: React.MouseEvent, docPt: { x: number; y: number }) => void;
  onNotify: (msg: string) => void;
  onCursorMove: (x: number, y: number) => void;
  onDisplayCanvasReady: (canvas: HTMLCanvasElement) => void;
  hideDesktopChrome?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

function getSymmetryTransforms(
  pt: { x: number; y: number },
  w: number,
  h: number,
  mode: SymmetryMode,
): Array<{ x: number; y: number }> {
  if (mode === 'none') return [pt];
  if (mode === 'vertical') return [pt, { x: w - pt.x, y: pt.y }];
  if (mode === 'horizontal') return [pt, { x: pt.x, y: h - pt.y }];
  if (mode === 'quad') {
    return [
      pt,
      { x: w - pt.x, y: pt.y },
      { x: pt.x, y: h - pt.y },
      { x: w - pt.x, y: h - pt.y },
    ];
  }
  const cx = w / 2;
  const cy = h / 2;
  const dx = pt.x - cx;
  const dy = pt.y - cy;
  const out: Array<{ x: number; y: number }> = [];
  if (mode === 'radial8') {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI * 2) / 8;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      out.push({ x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos });
    }
    return out;
  }
  if (mode === 'snowflake') {
    // Krita 12-way Kaleidoscope: 6 rotational arms + mirrored reflection across each arm
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      out.push({ x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos });
      // Mirror across X axis prior to rotation
      const mdx = -dx;
      out.push({ x: cx + mdx * cos - dy * sin, y: cy + mdx * sin + dy * cos });
    }
    return out;
  }
  // radial6 around document center
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    out.push({ x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos });
  }
  return out;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({
  docName,
  docWidth,
  docHeight,
  dpi,
  layers,
  activeLayerId,
  activeTool,
  fgColor,
  bgColor,
  brush,
  cursorStyle,
  spongeMode,
  tabletSettings,
  symmetry,
  autoSelectLayer,
  sampleAllLayers,
  editingMask,
  shapeOpts,
  textOpts: _textOpts,
  tolerance,
  gradientPresetId,
  gradientRadial,
  zoom,
  pan,
  showRulers,
  showGrid,
  viewRotationDeg,
  viewFlipX,
  grayscaleProof,
  showFloatingBar,
  showStatusBar,
  autoSaveStatus,
  selection,
  channels,
  pendingCrop,
  penAnchors,
  freeTransform,
  tracingRef,
  remotePeers,
  workspaceMode,
  workspaceCode,
  isOnline,
  cloudSynced,
  compositeTrigger,
  onChangeZoom,
  onChangePan,
  onChangeViewRotation,
  onToggleViewFlip,
  onToggleGrayscaleProof,
  onToggleAlphaLock,
  onOpenCameraRaw,
  onOpenCurves,
  onOpenBrushStudio,
  onContentAwareFill,
  onFreeTransform,
  onOpenVectorTrace,
  onInvertSelection,
  onDeselect,
  onDropFiles,
  onViewportResize,
  onSelectLayer,
  onSampleColor,
  onSelectionChange,
  onPendingCropChange,
  onPenAnchorsChange,
  onUpdateVectorShapes,
  onAddVectorShapesBatch,
  onLayerMove,
  onChangeFreeTransform,
  onAddVectorShape,
  onPlaceTextAt,
  onCommitRasterMutation,
  onStylusTelemetry,
  onCanvasContextMenu,
  onNotify,
  onCursorMove,
  onDisplayCanvasReady,
  hideDesktopChrome = false,
  onUndo,
  onRedo,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const topRulerRef = useRef<HTMLCanvasElement>(null);
  const leftRulerRef = useRef<HTMLCanvasElement>(null);

  const [cursorDoc, setCursorDoc] = useState<{ x: number; y: number } | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [inlineTextPrompt, setInlineTextPrompt] = useState<{ x: number; y: number; value: string } | null>(null);
  const [polyLassoPts, setPolyLassoPts] = useState<Array<{ x: number; y: number }>>([]);
  const [smartGuides, setSmartGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const [dragFileOver, setDragFileOver] = useState(false);
  const [dropZoneHover, setDropZoneHover] = useState<'place-layer' | 'open-document'>('place-layer');

  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const lastMoveTimeRef = useRef<number>(0);
  const lastCommittedStrokeEndRef = useRef<{ x: number; y: number } | null>(null);
  const lastPressureRef = useRef<number>(1);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const smoothPtRef = useRef<{ x: number; y: number } | null>(null);
  const dragPanStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const moveStartRef = useRef<{ layerId: string; layerX: number; layerY: number; docX: number; docY: number } | null>(null);
  const cloneSourceRef = useRef<{ x: number; y: number } | null>(null);
  const lassoPointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const strokePointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const wetReservoirRef = useRef<WetMixReservoir>({ r: 0, g: 0, b: 0, initialized: false });
  const rafCompositeRef = useRef<number | null>(null);
  const pendingDirtyRectRef = useRef<DirtyRect | null>(null);
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    startDist: number;
    startZoom: number;
    startCenter: { x: number; y: number };
    startPan: { x: number; y: number };
  } | null>(null);
  const multiTouchTapRef = useRef<{
    maxFingers: number;
    startTime: number;
    moved: boolean;
  }>({ maxFingers: 0, startTime: 0, moved: false });
  const previewShapeRef = useRef<VectorShape | null>(null);
  const dragAnchorRef = useRef<{
    layerId: string;
    shapeIdx: number;
    anchorIdx: number;
    handle: 'anchor' | 'cp1' | 'cp2';
  } | null>(null);
  const ftDragRef = useRef<{
    mode: 'move' | 'scale-tl' | 'scale-tr' | 'scale-bl' | 'scale-br' | 'rotate';
    startDoc: { x: number; y: number };
    init: FreeTransformState;
  } | null>(null);
  const hoverStylusRef = useRef<HoverStylusState>({
    pointerType: 'mouse',
    pressure: 0,
    tiltX: 0,
    tiltY: 0,
    twist: 0,
    isPressed: false,
  });
  const cursorHeadingDegRef = useRef<number>(0);
  const prevCursorDocRef = useRef<{ x: number; y: number } | null>(null);
  const rotateViewStartRef = useRef<{ startAngle: number; startRot: number } | null>(null);

  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[0];

  useEffect(() => {
    if (displayCanvasRef.current) {
      onDisplayCanvasReady(displayCanvasRef.current);
    }
  }, [onDisplayCanvasReady]);

  // Measure viewport container for accurate Navigator proxy rectangle
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const report = () => {
      const r = el.getBoundingClientRect();
      onViewportResize({ width: Math.round(r.width), height: Math.round(r.height) });
    };
    report();
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onViewportResize]);

  // Clear pending polygonal lasso when switching tools
  useEffect(() => {
    if (activeTool !== 'lasso-poly' && polyLassoPts.length > 0) {
      setPolyLassoPts([]);
    }
  }, [activeTool, polyLassoPts.length]);

  // Re-composite full document on structural / layer changes
  useEffect(() => {
    if (!displayCanvasRef.current) return;
    pendingDirtyRectRef.current = null;
    compositeDocument(displayCanvasRef.current, layers, docWidth, docHeight, channels);
  }, [layers, docWidth, docHeight, channels, compositeTrigger]);

  // Expand pending dirty rect in document space for scissored partial re-compositing
  const expandDirtyRect = (docX: number, docY: number, radius: number) => {
    const pad = Math.ceil(radius + 8);
    const x1 = Math.max(0, Math.floor(docX - pad));
    const y1 = Math.max(0, Math.floor(docY - pad));
    const x2 = Math.min(docWidth, Math.ceil(docX + pad));
    const y2 = Math.min(docHeight, Math.ceil(docY + pad));
    if (x2 <= x1 || y2 <= y1) return;
    const prev = pendingDirtyRectRef.current;
    if (!prev) {
      pendingDirtyRectRef.current = { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    } else {
      const nx1 = Math.min(prev.x, x1);
      const ny1 = Math.min(prev.y, y1);
      const nx2 = Math.max(prev.x + prev.width, x2);
      const ny2 = Math.max(prev.y + prev.height, y2);
      pendingDirtyRectRef.current = { x: nx1, y: ny1, width: nx2 - nx1, height: ny2 - ny1 };
    }
  };

  // Coalesce high-frequency pointer painting composites onto display refresh rate (60/120Hz rAF)
  // Uses scissored dirty-rect partial compositing when available for ultra-low latency on large canvases.
  const scheduleComposite = () => {
    if (rafCompositeRef.current !== null) return;
    rafCompositeRef.current = window.requestAnimationFrame(() => {
      rafCompositeRef.current = null;
      if (displayCanvasRef.current) {
        const dirty = pendingDirtyRectRef.current || undefined;
        pendingDirtyRectRef.current = null;
        compositeDocument(displayCanvasRef.current, layers, docWidth, docHeight, channels, dirty);
      }
    });
  };

  useEffect(() => {
    return () => {
      if (rafCompositeRef.current !== null) {
        window.cancelAnimationFrame(rafCompositeRef.current);
      }
    };
  }, []);

  // Spacebar pan + Enter to close polygonal lasso
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') setSpacePressed(true);
      if (e.key === 'Enter' && polyLassoPts.length >= 3) {
        onSelectionChange({ type: 'lasso', x: 0, y: 0, width: docWidth, height: docHeight, points: polyLassoPts });
        setPolyLassoPts([]);
      }
      if (e.key === 'Escape' && polyLassoPts.length > 0) {
        setPolyLassoPts([]);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [polyLassoPts, docWidth, docHeight, onSelectionChange]);

  // Dynamic Photoshop Rulers
  useEffect(() => {
    if (!showRulers || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const step = zoom >= 2 ? 25 : zoom >= 0.75 ? 50 : 100;

    if (topRulerRef.current) {
      const c = topRulerRef.current;
      c.width = Math.max(1, Math.floor(rect.width));
      c.height = 18;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, c.width, c.height);
        const canvasOriginX = rect.width / 2 + pan.x - (docWidth * zoom) / 2;
        ctx.strokeStyle = '#737373';
        ctx.fillStyle = '#9e9e9e';
        ctx.font = '9px "JetBrains Mono", monospace';
        const minDoc = Math.floor(-canvasOriginX / zoom / step) * step;
        const maxDoc = Math.ceil((c.width - canvasOriginX) / zoom / step) * step;
        for (let d = minDoc; d <= maxDoc; d += step / 5) {
          const sx = Math.round(canvasOriginX + d * zoom) + 0.5;
          if (sx < 0 || sx > c.width) continue;
          const isMajor = Math.abs(d % step) < 0.001;
          ctx.beginPath();
          ctx.moveTo(sx, isMajor ? 2 : 11);
          ctx.lineTo(sx, 18);
          ctx.stroke();
          if (isMajor) ctx.fillText(String(Math.round(d)), sx + 3, 10);
        }
        if (cursorDoc) {
          const cx = canvasOriginX + cursorDoc.x * zoom;
          ctx.strokeStyle = '#31A8FF';
          ctx.beginPath();
          ctx.moveTo(cx, 0);
          ctx.lineTo(cx, 18);
          ctx.stroke();
        }
      }
    }

    if (leftRulerRef.current) {
      const c = leftRulerRef.current;
      c.width = 18;
      c.height = Math.max(1, Math.floor(rect.height));
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, c.width, c.height);
        const canvasOriginY = rect.height / 2 + pan.y - (docHeight * zoom) / 2;
        ctx.strokeStyle = '#737373';
        ctx.fillStyle = '#9e9e9e';
        ctx.font = '9px "JetBrains Mono", monospace';
        const minDoc = Math.floor(-canvasOriginY / zoom / step) * step;
        const maxDoc = Math.ceil((c.height - canvasOriginY) / zoom / step) * step;
        for (let d = minDoc; d <= maxDoc; d += step / 5) {
          const sy = Math.round(canvasOriginY + d * zoom) + 0.5;
          if (sy < 0 || sy > c.height) continue;
          const isMajor = Math.abs(d % step) < 0.001;
          ctx.beginPath();
          ctx.moveTo(isMajor ? 2 : 11, sy);
          ctx.lineTo(18, sy);
          ctx.stroke();
          if (isMajor) {
            ctx.save();
            ctx.translate(10, sy + 3);
            ctx.rotate(-Math.PI / 2);
            ctx.fillText(String(Math.round(d)), -18, 0);
            ctx.restore();
          }
        }
        if (cursorDoc) {
          const cy = canvasOriginY + cursorDoc.y * zoom;
          ctx.strokeStyle = '#31A8FF';
          ctx.beginPath();
          ctx.moveTo(0, cy);
          ctx.lineTo(18, cy);
          ctx.stroke();
        }
      }
    }
  }, [showRulers, zoom, pan, docWidth, docHeight, cursorDoc]);

  // Overlay renderer (grid, symmetry axes, selection, polygonal lasso, crop, pen path, direct path anchors, Free Transform box, clone reticle, brush ring)
  const renderOverlay = () => {
    const c = overlayCanvasRef.current;
    if (!c) return;
    if (c.width !== docWidth || c.height !== docHeight) {
      c.width = docWidth;
      c.height = docHeight;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, docWidth, docHeight);

    // Optional Pixel Grid
    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1 / zoom;
      const gridStep = 40;
      for (let x = gridStep; x < docWidth; x += gridStep) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, docHeight);
        ctx.stroke();
      }
      for (let y = gridStep; y < docHeight; y += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(docWidth, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Symmetry Guide Axes
    if (symmetry !== 'none') {
      ctx.save();
      ctx.strokeStyle = 'rgba(49, 168, 255, 0.55)';
      ctx.lineWidth = 1.2 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      if (symmetry === 'vertical' || symmetry === 'quad') {
        ctx.beginPath();
        ctx.moveTo(docWidth / 2, 0);
        ctx.lineTo(docWidth / 2, docHeight);
        ctx.stroke();
      }
      if (symmetry === 'horizontal' || symmetry === 'quad') {
        ctx.beginPath();
        ctx.moveTo(0, docHeight / 2);
        ctx.lineTo(docWidth, docHeight / 2);
        ctx.stroke();
      }
      if (symmetry === 'radial6' || symmetry === 'radial8' || symmetry === 'snowflake') {
        const cx = docWidth / 2;
        const cy = docHeight / 2;
        const r = Math.hypot(cx, cy);
        const rays = symmetry === 'radial8' ? 8 : symmetry === 'snowflake' ? 12 : 6;
        for (let i = 0; i < rays; i++) {
          const a = (i * Math.PI * 2) / rays;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Active Selection Marquee (supports genuine inverted outer + inner marching ants)
    if (selection) {
      ctx.save();
      ctx.lineWidth = 1.5 / zoom;
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([5 / zoom, 5 / zoom]);
      ctx.beginPath();
      if (selection.inverted) {
        const inset = 1 / zoom;
        ctx.rect(inset, inset, Math.max(1, docWidth - inset * 2), Math.max(1, docHeight - inset * 2));
      }
      if (selection.type === 'rect') {
        ctx.rect(selection.x, selection.y, selection.width, selection.height);
      } else if (selection.type === 'ellipse') {
        ctx.ellipse(
          selection.x + selection.width / 2,
          selection.y + selection.height / 2,
          Math.abs(selection.width) / 2,
          Math.abs(selection.height) / 2,
          0,
          0,
          Math.PI * 2,
        );
      } else if (selection.type === 'lasso' && selection.points && selection.points.length > 1) {
        ctx.moveTo(selection.points[0].x, selection.points[0].y);
        for (let i = 1; i < selection.points.length; i++) ctx.lineTo(selection.points[i].x, selection.points[i].y);
        ctx.closePath();
      }
      ctx.stroke();
      ctx.strokeStyle = '#000000';
      ctx.lineDashOffset = 5 / zoom;
      ctx.stroke();
      ctx.restore();
    }

    // Polygonal Lasso in-progress polyline
    if (polyLassoPts.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#31A8FF';
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      ctx.moveTo(polyLassoPts[0].x, polyLassoPts[0].y);
      for (let i = 1; i < polyLassoPts.length; i++) ctx.lineTo(polyLassoPts[i].x, polyLassoPts[i].y);
      if (cursorDoc) ctx.lineTo(cursorDoc.x, cursorDoc.y);
      ctx.stroke();
      const r = 3.5 / zoom;
      ctx.fillStyle = '#ffffff';
      for (const p of polyLassoPts) {
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.restore();
    }

    // Pending Crop Overlay
    if (pendingCrop) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, 0, docWidth, pendingCrop.y);
      ctx.fillRect(0, pendingCrop.y + pendingCrop.height, docWidth, docHeight - (pendingCrop.y + pendingCrop.height));
      ctx.fillRect(0, pendingCrop.y, pendingCrop.x, pendingCrop.height);
      ctx.fillRect(pendingCrop.x + pendingCrop.width, pendingCrop.y, docWidth - (pendingCrop.x + pendingCrop.width), pendingCrop.height);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 / zoom;
      ctx.strokeRect(pendingCrop.x, pendingCrop.y, pendingCrop.width, pendingCrop.height);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1 / zoom;
      for (let i = 1; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(pendingCrop.x + (pendingCrop.width * i) / 3, pendingCrop.y);
        ctx.lineTo(pendingCrop.x + (pendingCrop.width * i) / 3, pendingCrop.y + pendingCrop.height);
        ctx.moveTo(pendingCrop.x, pendingCrop.y + (pendingCrop.height * i) / 3);
        ctx.lineTo(pendingCrop.x + pendingCrop.width, pendingCrop.y + (pendingCrop.height * i) / 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Direct Path Selection Tool (A): show interactive anchors & Bezier handles for active vector layer
    if (activeTool === 'path-select' && activeLayer && activeLayer.type === 'vector' && activeLayer.vectorShapes) {
      ctx.save();
      ctx.translate(activeLayer.x, activeLayer.y);
      const sz = 4.5 / zoom;
      for (const shp of activeLayer.vectorShapes) {
        if (shp.kind !== 'path' || !shp.anchors) continue;
        ctx.strokeStyle = '#31A8FF';
        ctx.lineWidth = 1.2 / zoom;
        for (const a of shp.anchors) {
          if (a.cp1x !== undefined && a.cp1y !== undefined) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(a.cp1x, a.cp1y);
            ctx.stroke();
            ctx.fillStyle = '#31A8FF';
            ctx.beginPath();
            ctx.arc(a.cp1x, a.cp1y, sz * 0.72, 0, Math.PI * 2);
            ctx.fill();
          }
          if (a.cp2x !== undefined && a.cp2y !== undefined) {
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(a.cp2x, a.cp2y);
            ctx.stroke();
            ctx.fillStyle = '#31A8FF';
            ctx.beginPath();
            ctx.arc(a.cp2x, a.cp2y, sz * 0.72, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#31A8FF';
          ctx.fillRect(a.x - sz, a.y - sz, sz * 2, sz * 2);
          ctx.strokeRect(a.x - sz, a.y - sz, sz * 2, sz * 2);
        }
      }
      ctx.restore();
    }

    // Pending Pen Tool Bezier Path + Anchors
    if (penAnchors.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#31A8FF';
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      ctx.moveTo(penAnchors[0].x, penAnchors[0].y);
      for (let i = 1; i < penAnchors.length; i++) {
        const p = penAnchors[i - 1];
        const curr = penAnchors[i];
        ctx.bezierCurveTo(
          p.cp2x ?? p.x,
          p.cp2y ?? p.y,
          curr.cp1x ?? curr.x,
          curr.cp1y ?? curr.y,
          curr.x,
          curr.y,
        );
      }
      ctx.stroke();

      const sz = 4 / zoom;
      for (const a of penAnchors) {
        if (a.cp1x !== undefined && a.cp1y !== undefined) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(a.cp1x, a.cp1y);
          ctx.stroke();
          ctx.fillStyle = '#31A8FF';
          ctx.beginPath();
          ctx.arc(a.cp1x, a.cp1y, sz * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        if (a.cp2x !== undefined && a.cp2y !== undefined) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(a.cp2x, a.cp2y);
          ctx.stroke();
          ctx.fillStyle = '#31A8FF';
          ctx.beginPath();
          ctx.arc(a.cp2x, a.cp2y, sz * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#31A8FF';
        ctx.fillRect(a.x - sz, a.y - sz, sz * 2, sz * 2);
        ctx.strokeRect(a.x - sz, a.y - sz, sz * 2, sz * 2);
      }
      ctx.restore();
    }

    // Live Vector Shape Drag Preview
    if (previewShapeRef.current) {
      const s = previewShapeRef.current;
      ctx.save();
      ctx.strokeStyle = '#31A8FF';
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      if (s.kind === 'rect') {
        ctx.strokeRect(Math.min(s.x, s.x + s.width), Math.min(s.y, s.y + s.height), Math.abs(s.width), Math.abs(s.height));
      } else if (s.kind === 'ellipse' || s.kind === 'polygon' || s.kind === 'path') {
        ctx.beginPath();
        ctx.ellipse(s.x + s.width / 2, s.y + s.height / 2, Math.abs(s.width) / 2, Math.abs(s.height) / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.kind === 'line') {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + s.width, s.y + s.height);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Free Transform (Ctrl+T) Interactive Bounding Box
    if (freeTransform) {
      const cx = freeTransform.x + (freeTransform.width * freeTransform.scaleX) / 2;
      const cy = freeTransform.y + (freeTransform.height * freeTransform.scaleY) / 2;
      const w = freeTransform.width * freeTransform.scaleX;
      const h = freeTransform.height * freeTransform.scaleY;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((freeTransform.rotationDeg * Math.PI) / 180);
      ctx.strokeStyle = '#31A8FF';
      ctx.lineWidth = 1.8 / zoom;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      // Crosshair diagonals
      ctx.strokeStyle = 'rgba(49, 168, 255, 0.35)';
      ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      ctx.moveTo(-w / 2, -h / 2);
      ctx.lineTo(w / 2, h / 2);
      ctx.moveTo(w / 2, -h / 2);
      ctx.lineTo(-w / 2, h / 2);
      ctx.stroke();
      // Rotation handle stalk above top center
      const stalk = 24 / zoom;
      ctx.strokeStyle = '#31A8FF';
      ctx.lineWidth = 1.5 / zoom;
      ctx.beginPath();
      ctx.moveTo(0, -h / 2);
      ctx.lineTo(0, -h / 2 - stalk);
      ctx.stroke();
      const hs = 5 / zoom;
      ctx.fillStyle = '#31A8FF';
      ctx.beginPath();
      ctx.arc(0, -h / 2 - stalk, hs, 0, Math.PI * 2);
      ctx.fill();
      // 4 Corner scale handles
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#31A8FF';
      for (const [hx, hy] of [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [-w / 2, h / 2],
        [w / 2, h / 2],
      ]) {
        ctx.fillRect(hx - hs, hy - hs, hs * 2, hs * 2);
        ctx.strokeRect(hx - hs, hy - hs, hs * 2, hs * 2);
      }
      ctx.restore();
    }

    // Clone Stamp source crosshair indicator
    if (activeTool === 'clone' && cloneSourceRef.current) {
      const s = cloneSourceRef.current;
      const cr = 8 / zoom;
      ctx.save();
      ctx.strokeStyle = '#31A8FF';
      ctx.lineWidth = 1.4 / zoom;
      ctx.beginPath();
      ctx.arc(s.x, s.y, cr, 0, Math.PI * 2);
      ctx.moveTo(s.x - cr * 1.6, s.y);
      ctx.lineTo(s.x + cr * 1.6, s.y);
      ctx.moveTo(s.x, s.y - cr * 1.6);
      ctx.lineTo(s.x, s.y + cr * 1.6);
      ctx.stroke();
      ctx.restore();
    }

    // Magnetic Smart Guides (Photoshop magenta alignment lines)
    if (smartGuides.x !== null || smartGuides.y !== null) {
      ctx.save();
      ctx.strokeStyle = '#ff2bd6';
      ctx.lineWidth = 1.2 / zoom;
      ctx.beginPath();
      if (smartGuides.x !== null) {
        ctx.moveTo(smartGuides.x, 0);
        ctx.lineTo(smartGuides.x, docHeight);
      }
      if (smartGuides.y !== null) {
        ctx.moveTo(0, smartGuides.y);
        ctx.lineTo(docWidth, smartGuides.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Exact Brush-Shape & Tablet-Aware Cursor Overlay (single crisp stroke, zero dual crosshair)
    if (cursorDoc && !freeTransform && !spacePressed && isBrushCursorTool(activeTool)) {
      const geom = computeLiveBrushCursorGeometry(
        brush,
        hoverStylusRef.current,
        tabletSettings,
        cursorHeadingDegRef.current,
        activeTool,
      );
      drawBrushCursorOverlay(ctx, cursorDoc.x, cursorDoc.y, zoom, geom, cursorStyle, activeTool);
    }
  };

  useEffect(() => {
    renderOverlay();
  });

  const clientToDoc = (clientX: number, clientY: number): { x: number; y: number } => {
    const container = containerRef.current;
    if (!container) return { x: 0, y: 0 };
    const rect = container.getBoundingClientRect();
    const cx = rect.left + rect.width / 2 + pan.x;
    const cy = rect.top + rect.height / 2 + pan.y;
    const dx = clientX - cx;
    const dy = clientY - cy;
    // Invert artboard CSS transform: rotate(viewRotationDeg) scaleX(viewFlipX ? -1 : 1)
    const rad = (-viewRotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let rx = dx * cos - dy * sin;
    const ry = dx * sin + dy * cos;
    if (viewFlipX) rx = -rx;
    return {
      x: rx / Math.max(0.05, zoom) + docWidth / 2,
      y: ry / Math.max(0.05, zoom) + docHeight / 2,
    };
  };

  const applyClipSelection = (ctx: CanvasRenderingContext2D) => {
    if (!selection) return;
    ctx.beginPath();
    if (selection.inverted) {
      ctx.rect(0, 0, docWidth, docHeight);
    }
    if (selection.type === 'rect') {
      ctx.rect(selection.x, selection.y, selection.width, selection.height);
    } else if (selection.type === 'ellipse') {
      ctx.ellipse(
        selection.x + selection.width / 2,
        selection.y + selection.height / 2,
        Math.abs(selection.width) / 2,
        Math.abs(selection.height) / 2,
        0,
        0,
        Math.PI * 2,
      );
    } else if (selection.type === 'lasso' && selection.points && selection.points.length > 2) {
      ctx.moveTo(selection.points[0].x, selection.points[0].y);
      for (let i = 1; i < selection.points.length; i++) ctx.lineTo(selection.points[i].x, selection.points[i].y);
      ctx.closePath();
    }
    if (selection.inverted) {
      ctx.clip('evenodd');
    } else {
      ctx.clip();
    }
  };

  const resolveBrushMode = (isEraserEnd: boolean): BrushMode => {
    if (isEraserEnd || activeTool === 'eraser') return 'eraser';
    if (activeTool === 'pencil') return 'pencil';
    if (activeTool === 'dodge') return 'dodge';
    if (activeTool === 'burn') return 'burn';
    if (activeTool === 'blur-tool') return 'blur';
    if (activeTool === 'sharpen-tool') return 'sharpen';
    if (activeTool === 'sponge') return spongeMode === 'desaturate' ? 'sponge-desaturate' : 'sponge-saturate';
    if (activeTool === 'smudge') return 'smudge';
    if (activeTool === 'healing') return 'healing';
    return 'brush';
  };

  const findLayerAtPoint = (pt: { x: number; y: number }): Layer | null => {
    for (const l of layers) {
      if (!l.visible) continue;
      if (l.type === 'text' && l.textData) {
        const tx = l.x + l.textData.x;
        const ty = l.y + l.textData.y;
        const approxW = Math.max(80, l.textData.content.length * l.textData.fontSize * 0.65);
        const approxH = l.textData.fontSize * 1.4;
        if (pt.x >= tx - 10 && pt.x <= tx + approxW && pt.y >= ty - 10 && pt.y <= ty + approxH) {
          return l;
        }
      } else if (l.type === 'vector' && l.vectorShapes) {
        if (l.vectorShapes.some((s) => hitTestVectorShape(s, pt.x - l.x, pt.y - l.y, 10))) {
          return l;
        }
      } else if (l.type === 'raster') {
        const lx = Math.floor(pt.x - l.x);
        const ly = Math.floor(pt.y - l.y);
        if (lx >= 0 && ly >= 0 && lx < l.canvas.width && ly < l.canvas.height) {
          const ctx = l.canvas.getContext('2d', { willReadFrequently: true });
          if (ctx && ctx.getImageData(lx, ly, 1, 1).data[3] > 16) return l;
        }
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore right-click here; handled by onContextMenu
    if (e.button === 2) return;

    // Multi-Touch Gesture Engine: 2-finger pinch-zoom/pan, 2-finger tap Undo, 3-finger tap Redo
    if (e.pointerType === 'touch') {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const count = activeTouchesRef.current.size;
      if (count === 1) {
        multiTouchTapRef.current = { maxFingers: 1, startTime: performance.now(), moved: false };
      } else {
        multiTouchTapRef.current.maxFingers = Math.max(multiTouchTapRef.current.maxFingers, count);
        // Cancel any in-progress single-finger brush draw when 2nd finger lands
        isDrawingRef.current = false;
        dragPanStartRef.current = null;
        if (count === 2) {
          const pts = Array.from(activeTouchesRef.current.values());
          const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          pinchStateRef.current = {
            startDist: dist,
            startZoom: zoom,
            startCenter: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
            startPan: { ...pan },
          };
        }
        return;
      }
    }

    // Palm rejection: ignore raw touch drawing when palm rejection is enabled (allow 1-finger pan instead)
    if (shouldRejectPalm(e.pointerType, tabletSettings)) {
      dragPanStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (e.button === 1 || spacePressed || activeTool === 'hand') {
      dragPanStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'rotate-view') {
      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        const cx = rect.left + rect.width / 2 + pan.x;
        const cy = rect.top + rect.height / 2 + pan.y;
        const startAngle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
        rotateViewStartRef.current = { startAngle, startRot: viewRotationDeg };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }
      return;
    }

    hoverStylusRef.current = {
      pointerType: e.pointerType,
      pressure: e.pressure,
      tiltX: e.tiltX,
      tiltY: e.tiltY,
      twist: (e.nativeEvent as PointerEvent).twist || 0,
      isPressed: true,
    };

    const pt = clientToDoc(e.clientX, e.clientY);
    if (pt.x < -250 || pt.y < -250 || pt.x > docWidth + 250 || pt.y > docHeight + 250) return;

    // Free Transform interaction takes priority while active
    if (freeTransform) {
      const w = freeTransform.width * freeTransform.scaleX;
      const h = freeTransform.height * freeTransform.scaleY;
      const cx = freeTransform.x + w / 2;
      const cy = freeTransform.y + h / 2;
      const hitTol = 16 / zoom;
      const rotPt = { x: cx, y: cy - h / 2 - 24 / zoom };
      let mode: 'move' | 'scale-tl' | 'scale-tr' | 'scale-bl' | 'scale-br' | 'rotate' = 'move';
      if (Math.hypot(pt.x - rotPt.x, pt.y - rotPt.y) <= hitTol) mode = 'rotate';
      else if (Math.hypot(pt.x - freeTransform.x, pt.y - freeTransform.y) <= hitTol) mode = 'scale-tl';
      else if (Math.hypot(pt.x - (freeTransform.x + w), pt.y - freeTransform.y) <= hitTol) mode = 'scale-tr';
      else if (Math.hypot(pt.x - freeTransform.x, pt.y - (freeTransform.y + h)) <= hitTol) mode = 'scale-bl';
      else if (Math.hypot(pt.x - (freeTransform.x + w), pt.y - (freeTransform.y + h)) <= hitTol) mode = 'scale-br';

      ftDragRef.current = { mode, startDoc: pt, init: { ...freeTransform } };
      isDrawingRef.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'zoom') {
      const next = e.altKey ? Math.max(0.1, zoom / 1.25) : Math.min(8, zoom * 1.25);
      onChangeZoom(Number(next.toFixed(2)));
      return;
    }

    if (activeTool === 'eyedropper') {
      const ctx = displayCanvasRef.current?.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const sx = Math.max(0, Math.min(docWidth - 1, Math.floor(pt.x)));
        const sy = Math.max(0, Math.min(docHeight - 1, Math.floor(pt.y)));
        const pixel = ctx.getImageData(sx, sy, 1, 1).data;
        onSampleColor(rgbToHex(pixel[0], pixel[1], pixel[2]));
      }
      return;
    }

    if (activeTool === 'text') {
      setInlineTextPrompt({ x: Math.round(pt.x), y: Math.round(pt.y), value: '' });
      return;
    }

    if (activeTool === 'path-select') {
      if (!activeLayer || activeLayer.type !== 'vector' || !activeLayer.vectorShapes) {
        onNotify('Select a Vector layer to edit Bezier anchor points');
        return;
      }
      const lx = pt.x - activeLayer.x;
      const ly = pt.y - activeLayer.y;
      const hitR = 12 / zoom;
      for (let si = 0; si < activeLayer.vectorShapes.length; si++) {
        const shp = activeLayer.vectorShapes[si];
        if (!shp.anchors) continue;
        for (let ai = 0; ai < shp.anchors.length; ai++) {
          const a = shp.anchors[ai];
          if (a.cp1x !== undefined && a.cp1y !== undefined && Math.hypot(lx - a.cp1x, ly - a.cp1y) <= hitR) {
            dragAnchorRef.current = { layerId: activeLayer.id, shapeIdx: si, anchorIdx: ai, handle: 'cp1' };
            isDrawingRef.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            return;
          }
          if (a.cp2x !== undefined && a.cp2y !== undefined && Math.hypot(lx - a.cp2x, ly - a.cp2y) <= hitR) {
            dragAnchorRef.current = { layerId: activeLayer.id, shapeIdx: si, anchorIdx: ai, handle: 'cp2' };
            isDrawingRef.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            return;
          }
          if (Math.hypot(lx - a.x, ly - a.y) <= hitR) {
            dragAnchorRef.current = { layerId: activeLayer.id, shapeIdx: si, anchorIdx: ai, handle: 'anchor' };
            isDrawingRef.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            return;
          }
        }
      }
      return;
    }

    if (activeTool === 'pen') {
      const nextAnchors = [...penAnchors, { x: pt.x, y: pt.y }];
      onPenAnchorsChange(nextAnchors);
      isDrawingRef.current = true;
      startPtRef.current = pt;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'move') {
      let targetLayer = activeLayer;
      if (autoSelectLayer) {
        const hit = findLayerAtPoint(pt);
        if (hit) {
          targetLayer = hit;
          if (hit.id !== activeLayerId) onSelectLayer(hit.id);
        }
      }
      if (!targetLayer || targetLayer.locked) return;
      moveStartRef.current = { layerId: targetLayer.id, layerX: targetLayer.x, layerY: targetLayer.y, docX: pt.x, docY: pt.y };
      isDrawingRef.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse' || activeTool === 'crop') {
      isDrawingRef.current = true;
      startPtRef.current = pt;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'lasso') {
      isDrawingRef.current = true;
      lassoPointsRef.current = [pt];
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'lasso-poly') {
      if (polyLassoPts.length >= 3 && Math.hypot(pt.x - polyLassoPts[0].x, pt.y - polyLassoPts[0].y) < 12 / zoom) {
        onSelectionChange({ type: 'lasso', x: 0, y: 0, width: docWidth, height: docHeight, points: polyLassoPts });
        setPolyLassoPts([]);
      } else {
        setPolyLassoPts((prev) => [...prev, pt]);
      }
      return;
    }

    if (activeTool === 'magic-wand') {
      const srcCanvas = sampleAllLayers
        ? displayCanvasRef.current
        : activeLayer?.type === 'raster'
          ? activeLayer.canvas
          : displayCanvasRef.current;
      const ctx = srcCanvas?.getContext('2d', { willReadFrequently: true });
      if (!ctx || !srcCanvas) return;
      const img = ctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
      const copy = new Uint8ClampedArray(img.data);
      const res = floodFillPixels(copy, srcCanvas.width, srcCanvas.height, pt.x, pt.y, { r: 1, g: 2, b: 3, a: 255 }, tolerance);
      if (res.filledCount > 0) {
        onSelectionChange({ type: 'rect', ...res.bounds });
        onNotify(`Magic Wand selected ${res.bounds.width}×${res.bounds.height}px region`);
      }
      return;
    }

    if (activeTool === 'bucket') {
      if (!activeLayer || activeLayer.locked || activeLayer.type !== 'raster') {
        onNotify('Select an unlocked Raster layer to use Paint Bucket');
        return;
      }
      const ctx = activeLayer.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const rgb = hexToRgb(fgColor);
      const lw = activeLayer.canvas.width;
      const lh = activeLayer.canvas.height;
      const fillCanvas = document.createElement('canvas');
      fillCanvas.width = lw;
      fillCanvas.height = lh;
      const fctx = fillCanvas.getContext('2d', { willReadFrequently: true });
      if (!fctx) return;

      let filled = false;
      if (sampleAllLayers && displayCanvasRef.current) {
        const compCtx = displayCanvasRef.current.getContext('2d', { willReadFrequently: true });
        if (!compCtx) return;
        const compData = new Uint8ClampedArray(compCtx.getImageData(0, 0, docWidth, docHeight).data);
        const seedX = Math.max(0, Math.min(docWidth - 1, Math.floor(pt.x)));
        const seedY = Math.max(0, Math.min(docHeight - 1, Math.floor(pt.y)));
        const seedIdx = (seedY * docWidth + seedX) * 4;
        // Pick a sentinel color guaranteed distinct from seed pixel (so filling magenta works!)
        const sentinel = {
          r: compData[seedIdx] ^ 0x80,
          g: compData[seedIdx + 1] ^ 0x80,
          b: compData[seedIdx + 2] ^ 0x40,
          a: 255,
        };
        const maskCopy = new Uint8ClampedArray(compData);
        const res = floodFillPixels(maskCopy, docWidth, docHeight, pt.x, pt.y, sentinel, tolerance);
        if (res.filledCount > 0) {
          const outImg = fctx.createImageData(lw, lh);
          const od = outImg.data;
          for (let dy = 0; dy < docHeight; dy++) {
            const ly = dy - activeLayer.y;
            if (ly < 0 || ly >= lh) continue;
            for (let dx = 0; dx < docWidth; dx++) {
              const lx = dx - activeLayer.x;
              if (lx < 0 || lx >= lw) continue;
              const si = (dy * docWidth + dx) * 4;
              if (
                maskCopy[si] !== compData[si] ||
                maskCopy[si + 1] !== compData[si + 1] ||
                maskCopy[si + 2] !== compData[si + 2] ||
                maskCopy[si + 3] !== compData[si + 3]
              ) {
                const di = (ly * lw + lx) * 4;
                od[di] = rgb.r;
                od[di + 1] = rgb.g;
                od[di + 2] = rgb.b;
                od[di + 3] = 255;
              }
            }
          }
          fctx.putImageData(outImg, 0, 0);
          filled = true;
        }
      } else {
        const srcImg = ctx.getImageData(0, 0, lw, lh);
        const lx = Math.floor(pt.x - activeLayer.x);
        const ly = Math.floor(pt.y - activeLayer.y);
        if (lx >= 0 && ly >= 0 && lx < lw && ly < lh) {
          const seedIdx = (ly * lw + lx) * 4;
          const sentinel = {
            r: srcImg.data[seedIdx] ^ 0x80,
            g: srcImg.data[seedIdx + 1] ^ 0x80,
            b: srcImg.data[seedIdx + 2] ^ 0x40,
            a: srcImg.data[seedIdx + 3] === 255 ? 254 : 255,
          };
          const maskCopy = new Uint8ClampedArray(srcImg.data);
          const res = floodFillPixels(maskCopy, lw, lh, lx, ly, sentinel, tolerance);
          if (res.filledCount > 0) {
            const outImg = fctx.createImageData(lw, lh);
            const od = outImg.data;
            for (let i = 0; i < maskCopy.length; i += 4) {
              if (
                maskCopy[i] !== srcImg.data[i] ||
                maskCopy[i + 1] !== srcImg.data[i + 1] ||
                maskCopy[i + 2] !== srcImg.data[i + 2] ||
                maskCopy[i + 3] !== srcImg.data[i + 3]
              ) {
                od[i] = rgb.r;
                od[i + 1] = rgb.g;
                od[i + 2] = rgb.b;
                od[i + 3] = 255;
              }
            }
            fctx.putImageData(outImg, 0, 0);
            filled = true;
          }
        }
      }

      if (filled) {
        ctx.save();
        applyClipSelection(ctx);
        if (activeLayer.alphaLock) {
          ctx.globalCompositeOperation = 'source-atop';
        }
        ctx.drawImage(fillCanvas, 0, 0);
        ctx.restore();
        if (displayCanvasRef.current) compositeDocument(displayCanvasRef.current, layers, docWidth, docHeight, channels);
        onCommitRasterMutation('Paint Bucket Fill');
      }
      return;
    }

    if (activeTool === 'gradient') {
      isDrawingRef.current = true;
      startPtRef.current = pt;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (
      activeTool === 'shape-rect' ||
      activeTool === 'shape-ellipse' ||
      activeTool === 'shape-line' ||
      activeTool === 'shape-polygon' ||
      activeTool === 'shape-splat'
    ) {
      isDrawingRef.current = true;
      startPtRef.current = pt;
      const kind = activeTool === 'shape-splat' ? 'path' : (activeTool.replace('shape-', '') as VectorShape['kind']);
      previewShapeRef.current = {
        id: `shp_${Date.now().toString(36)}`,
        kind,
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
        fill: shapeOpts.fillColor,
        fillEnabled: shapeOpts.fillEnabled,
        stroke: shapeOpts.strokeColor,
        strokeWidth: shapeOpts.strokeWidth,
        cornerRadius: shapeOpts.cornerRadius,
        sides: shapeOpts.sides,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // Clone Stamp source picker with Alt+Click
    if (activeTool === 'clone' && e.altKey) {
      cloneSourceRef.current = pt;
      onNotify(`Clone source set at (${Math.round(pt.x)}, ${Math.round(pt.y)})`);
      renderOverlay();
      return;
    }
    if (activeTool === 'clone' && !cloneSourceRef.current) {
      onNotify('Alt+Click on the canvas first to define the Clone Stamp source');
      return;
    }

    // Raster Brush / Pencil / Eraser / Dodge / Burn / Healing / Clone / Blur / Smudge
    if (!activeLayer || activeLayer.locked) {
      onNotify('Active layer is locked');
      return;
    }
    if (!editingMask && activeLayer.type !== 'raster') {
      if (activeLayer.type === 'adjustment') {
        onNotify('Adjustment layers are live & non-destructive — tweak sliders in Properties or add a Mask to paint');
      } else if (activeLayer.type === 'group') {
        onNotify('Select a Raster layer inside the folder to paint');
      } else {
        onNotify('Select a Raster layer or Rasterize this layer to paint');
      }
      return;
    }

    const targetCanvas = editingMask && activeLayer.maskCanvas ? activeLayer.maskCanvas : activeLayer.canvas;
    const rawPressure = e.pointerType === 'pen' ? applyPressureGamma(e.pressure, brush.pressureGamma ?? 1) : e.pressure;
    const dyn = computeStylusDynamics(
      brush,
      {
        x: pt.x,
        y: pt.y,
        pressure: rawPressure,
        tiltX: e.tiltX,
        tiltY: e.tiltY,
        twist: (e.nativeEvent as PointerEvent).twist || 0,
        pointerType: e.pointerType,
        buttons: e.buttons,
        button: e.button,
      },
      tabletSettings,
    );
    if (e.pointerType === 'pen') {
      onStylusTelemetry({
        active: true,
        pressure: dyn.normalizedPressure,
        tiltX: e.tiltX,
        tiltY: e.tiltY,
        pointerType: 'pen',
      });
    }

    isDrawingRef.current = true;
    const strokeStartMs = performance.now();
    wetReservoirRef.current = createWetMixReservoir(strokeStartMs);
    const localPt = { x: pt.x - activeLayer.x, y: pt.y - activeLayer.y };
    lastPtRef.current = localPt;
    lastMoveTimeRef.current = strokeStartMs;
    lastPressureRef.current = dyn.normalizedPressure;
    smoothPtRef.current = localPt;
    startPtRef.current = localPt;
    strokePointsRef.current = [localPt];
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      const effectiveBrush: BrushSettings = {
        ...brush,
        size: dyn.size,
        opacity: dyn.opacity,
        flow: dyn.flow,
        angle: dyn.angle,
        roundness: dyn.roundness,
      };
      ctx.save();
      applyClipSelection(ctx);
      const useAlphaLock = !editingMask && Boolean(activeLayer.alphaLock);
      if (useAlphaLock) {
        ctx.globalCompositeOperation = 'source-atop';
      }
      if (activeTool === 'clone' && cloneSourceRef.current) {
        const src = cloneSourceRef.current;
        const r = effectiveBrush.size / 2;
        ctx.beginPath();
        ctx.arc(localPt.x, localPt.y, r, 0, Math.PI * 2);
        ctx.clip();
        if (displayCanvasRef.current) {
          ctx.drawImage(
            displayCanvasRef.current,
            src.x - r,
            src.y - r,
            effectiveBrush.size,
            effectiveBrush.size,
            localPt.x - r,
            localPt.y - r,
            effectiveBrush.size,
            effectiveBrush.size,
          );
        }
      } else {
        const mode = editingMask ? (fgColor.toLowerCase() === '#000000' || dyn.isEraserEnd ? 'eraser' : 'brush') : resolveBrushMode(dyn.isEraserEnd);
        const paintColor = editingMask ? '#ffffff' : fgColor;
        // Shift+Click Straight Line Painting from previous stroke endpoint
        if (e.shiftKey && lastCommittedStrokeEndRef.current && (mode === 'brush' || mode === 'pencil' || mode === 'eraser')) {
          const symFrom = getSymmetryTransforms(lastCommittedStrokeEndRef.current, docWidth, docHeight, symmetry);
          const symTo = getSymmetryTransforms(localPt, docWidth, docHeight, symmetry);
          for (let k = 0; k < symFrom.length; k++) {
            drawBrushSegment(ctx, symFrom[k], symTo[k], paintColor, effectiveBrush, mode, 1, 1, displayCanvasRef.current, {
              bgColor,
              alphaLock: useAlphaLock,
              reservoir: wetReservoirRef.current,
              progressStart: 0,
              progressEnd: 1,
              nowMs: strokeStartMs,
            });
          }
        } else {
          const symPts = getSymmetryTransforms(localPt, docWidth, docHeight, symmetry);
          for (const sp of symPts) {
            drawBrushDab(ctx, {
              x: sp.x,
              y: sp.y,
              color: paintColor,
              bgColor,
              brush: effectiveBrush,
              mode,
              pressure: 1,
              alphaLock: useAlphaLock,
              reservoir: wetReservoirRef.current,
              sampleCanvas: displayCanvasRef.current,
              nowMs: strokeStartMs,
            });
          }
        }
      }
      ctx.restore();
      const dirtyRadius =
        effectiveBrush.size * (1 + (effectiveBrush.scatter / 100) * 1.4 + (effectiveBrush.sizeJitter / 100) * 0.5) * 0.75 +
        (activeLayer.effects?.dropShadow?.enabled ? activeLayer.effects.dropShadow.blur + 16 : 0);
      for (const sp of getSymmetryTransforms(localPt, docWidth, docHeight, symmetry)) {
        expandDirtyRect(sp.x + activeLayer.x, sp.y + activeLayer.y, dirtyRadius);
      }
      if (e.shiftKey && lastCommittedStrokeEndRef.current) {
        for (const sp of getSymmetryTransforms(lastCommittedStrokeEndRef.current, docWidth, docHeight, symmetry)) {
          expandDirtyRect(sp.x + activeLayer.x, sp.y + activeLayer.y, dirtyRadius);
        }
      }
      scheduleComposite();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && activeTouchesRef.current.has(e.pointerId)) {
      activeTouchesRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activeTouchesRef.current.size >= 2 && pinchStateRef.current) {
        const pts = Array.from(activeTouchesRef.current.values());
        const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const scaleRatio = dist / Math.max(10, pinchStateRef.current.startDist);
        const panDx = center.x - pinchStateRef.current.startCenter.x;
        const panDy = center.y - pinchStateRef.current.startCenter.y;
        if (Math.abs(dist - pinchStateRef.current.startDist) > 12 || Math.hypot(panDx, panDy) > 12) {
          multiTouchTapRef.current.moved = true;
        }
        const nextZoom = Math.max(0.15, Math.min(8, Number((pinchStateRef.current.startZoom * scaleRatio).toFixed(2))));
        onChangeZoom(nextZoom);
        onChangePan({
          x: Math.round(pinchStateRef.current.startPan.x + panDx),
          y: Math.round(pinchStateRef.current.startPan.y + panDy),
        });
        return;
      }
    }

    if (dragPanStartRef.current) {
      const dx = e.clientX - dragPanStartRef.current.x;
      const dy = e.clientY - dragPanStartRef.current.y;
      onChangePan({ x: dragPanStartRef.current.panX + dx, y: dragPanStartRef.current.panY + dy });
      return;
    }

    if (rotateViewStartRef.current) {
      const container = containerRef.current;
      if (container) {
        const rect = container.getBoundingClientRect();
        const cx = rect.left + rect.width / 2 + pan.x;
        const cy = rect.top + rect.height / 2 + pan.y;
        const angle = (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI;
        let nextRot = rotateViewStartRef.current.startRot + (angle - rotateViewStartRef.current.startAngle);
        if (e.shiftKey) {
          nextRot = Math.round(nextRot / 15) * 15;
        }
        nextRot = ((nextRot % 360) + 540) % 360 - 180;
        onChangeViewRotation(Math.round(nextRot));
      }
      return;
    }

    const pt = clientToDoc(e.clientX, e.clientY);
    if (prevCursorDocRef.current) {
      const hdx = pt.x - prevCursorDocRef.current.x;
      const hdy = pt.y - prevCursorDocRef.current.y;
      if (Math.hypot(hdx, hdy) >= 2) {
        cursorHeadingDegRef.current = (Math.atan2(hdy, hdx) * 180) / Math.PI;
        prevCursorDocRef.current = pt;
      }
    } else {
      prevCursorDocRef.current = pt;
    }
    hoverStylusRef.current = {
      pointerType: e.pointerType,
      pressure: e.pressure,
      tiltX: e.tiltX,
      tiltY: e.tiltY,
      twist: (e.nativeEvent as PointerEvent).twist || 0,
      isPressed: isDrawingRef.current || e.buttons > 0,
    };
    setCursorDoc(pt);
    onCursorMove(pt.x, pt.y);

    if (!isDrawingRef.current) return;

    // Free Transform handle drag
    if (freeTransform && ftDragRef.current) {
      const drag = ftDragRef.current;
      const dx = pt.x - drag.startDoc.x;
      const dy = pt.y - drag.startDoc.y;
      if (drag.mode === 'move') {
        onChangeFreeTransform({ x: Math.round(drag.init.x + dx), y: Math.round(drag.init.y + dy) });
      } else if (drag.mode === 'rotate') {
        const cx = drag.init.x + (drag.init.width * drag.init.scaleX) / 2;
        const cy = drag.init.y + (drag.init.height * drag.init.scaleY) / 2;
        const angle = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI + 90;
        onChangeFreeTransform({ rotationDeg: Math.round(angle) });
      } else {
        const sxSign = drag.mode === 'scale-tl' || drag.mode === 'scale-bl' ? -1 : 1;
        const sySign = drag.mode === 'scale-tl' || drag.mode === 'scale-tr' ? -1 : 1;
        const nextScaleX = Math.max(0.08, drag.init.scaleX + (dx * sxSign) / Math.max(20, drag.init.width));
        const nextScaleY = Math.max(0.08, drag.init.scaleY + (dy * sySign) / Math.max(20, drag.init.height));
        onChangeFreeTransform({ scaleX: Number(nextScaleX.toFixed(3)), scaleY: Number(nextScaleY.toFixed(3)) });
      }
      return;
    }

    // Direct Path Selection (A) anchor/handle drag
    if (activeTool === 'path-select' && dragAnchorRef.current && activeLayer && activeLayer.vectorShapes) {
      const ref = dragAnchorRef.current;
      const lx = pt.x - activeLayer.x;
      const ly = pt.y - activeLayer.y;
      const nextShapes = activeLayer.vectorShapes.map((shp, si) => {
        if (si !== ref.shapeIdx || !shp.anchors) return shp;
        const nextAnchors = shp.anchors.map((a, ai) => {
          if (ai !== ref.anchorIdx) return a;
          if (ref.handle === 'cp1') return { ...a, cp1x: lx, cp1y: ly };
          if (ref.handle === 'cp2') return { ...a, cp2x: lx, cp2y: ly };
          const ddx = lx - a.x;
          const ddy = ly - a.y;
          return {
            x: lx,
            y: ly,
            cp1x: a.cp1x !== undefined ? a.cp1x + ddx : undefined,
            cp1y: a.cp1y !== undefined ? a.cp1y + ddy : undefined,
            cp2x: a.cp2x !== undefined ? a.cp2x + ddx : undefined,
            cp2y: a.cp2y !== undefined ? a.cp2y + ddy : undefined,
          };
        });
        return { ...shp, anchors: nextAnchors };
      });
      onUpdateVectorShapes(ref.layerId, nextShapes, false);
      return;
    }

    if (activeTool === 'move' && moveStartRef.current) {
      let nx = Math.round(moveStartRef.current.layerX + (pt.x - moveStartRef.current.docX));
      let ny = Math.round(moveStartRef.current.layerY + (pt.y - moveStartRef.current.docY));
      const snapTol = Math.max(4, Math.round(8 / zoom));
      let guideX: number | null = null;
      let guideY: number | null = null;

      // Snap layer edges or center to document edges or center
      const lyr = layers.find((l) => l.id === moveStartRef.current?.layerId);
      const lw = lyr ? lyr.width : docWidth;
      const lh = lyr ? lyr.height : docHeight;
      const docCx = Math.round(docWidth / 2);
      const docCy = Math.round(docHeight / 2);

      if (Math.abs(nx) <= snapTol) {
        nx = 0;
        guideX = 0;
      } else if (Math.abs(nx + lw / 2 - docCx) <= snapTol) {
        nx = Math.round(docCx - lw / 2);
        guideX = docCx;
      } else if (Math.abs(nx + lw - docWidth) <= snapTol) {
        nx = docWidth - lw;
        guideX = docWidth;
      }

      if (Math.abs(ny) <= snapTol) {
        ny = 0;
        guideY = 0;
      } else if (Math.abs(ny + lh / 2 - docCy) <= snapTol) {
        ny = Math.round(docCy - lh / 2);
        guideY = docCy;
      } else if (Math.abs(ny + lh - docHeight) <= snapTol) {
        ny = docHeight - lh;
        guideY = docHeight;
      }

      setSmartGuides({ x: guideX, y: guideY });
      onLayerMove(moveStartRef.current.layerId, nx, ny);
      return;
    }

    if (activeTool === 'pen' && startPtRef.current && penAnchors.length > 0) {
      const last = penAnchors[penAnchors.length - 1];
      const dx = pt.x - last.x;
      const dy = pt.y - last.y;
      const updated = [...penAnchors];
      updated[updated.length - 1] = {
        ...last,
        cp2x: last.x + dx,
        cp2y: last.y + dy,
        cp1x: last.x - dx,
        cp1y: last.y - dy,
      };
      onPenAnchorsChange(updated);
      return;
    }

    if ((activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') && startPtRef.current) {
      const s = startPtRef.current;
      onSelectionChange({
        type: activeTool === 'marquee-rect' ? 'rect' : 'ellipse',
        x: Math.min(s.x, pt.x),
        y: Math.min(s.y, pt.y),
        width: Math.abs(pt.x - s.x),
        height: Math.abs(pt.y - s.y),
      });
      return;
    }

    if (activeTool === 'crop' && startPtRef.current) {
      const s = startPtRef.current;
      const x = Math.max(0, Math.min(docWidth, Math.min(s.x, pt.x)));
      const y = Math.max(0, Math.min(docHeight, Math.min(s.y, pt.y)));
      const w = Math.min(docWidth - x, Math.abs(pt.x - s.x));
      const h = Math.min(docHeight - y, Math.abs(pt.y - s.y));
      onPendingCropChange({ x: Math.round(x), y: Math.round(y), width: Math.max(8, Math.round(w)), height: Math.max(8, Math.round(h)) });
      return;
    }

    if (activeTool === 'lasso') {
      lassoPointsRef.current.push(pt);
      onSelectionChange({ type: 'lasso', x: 0, y: 0, width: docWidth, height: docHeight, points: [...lassoPointsRef.current] });
      return;
    }

    if (previewShapeRef.current && startPtRef.current) {
      previewShapeRef.current = {
        ...previewShapeRef.current,
        width: pt.x - startPtRef.current.x,
        height: pt.y - startPtRef.current.y,
      };
      renderOverlay();
      return;
    }

    // High-frequency coalesced drawing tablet & mouse strokes
    if (!activeLayer || (!editingMask && activeLayer.type !== 'raster') || !lastPtRef.current) return;
    const targetCanvas = editingMask && activeLayer.maskCanvas ? activeLayer.maskCanvas : activeLayer.canvas;
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const nativeEvt = e.nativeEvent as PointerEvent;
    const coalesced = typeof nativeEvt.getCoalescedEvents === 'function' ? nativeEvt.getCoalescedEvents() : [];
    const samples = coalesced.length > 0 ? coalesced : [nativeEvt];

    const useAlphaLock = !editingMask && Boolean(activeLayer.alphaLock);
    ctx.save();
    applyClipSelection(ctx);
    if (useAlphaLock) {
      ctx.globalCompositeOperation = 'source-atop';
    }

    for (const ev of samples) {
      const sDoc = clientToDoc(ev.clientX, ev.clientY);
      const rawLocal = { x: sDoc.x - activeLayer.x, y: sDoc.y - activeLayer.y };
      const prevSmooth = smoothPtRef.current || rawLocal;
      let nextPt: { x: number; y: number };
      if (brush.pullString && brush.smoothing > 0) {
        const stringLen = Math.max(2, (brush.smoothing / 100) * 44);
        nextPt = computePulledStringPoint(prevSmooth, rawLocal, stringLen);
      } else {
        const alpha = Math.max(0.08, 1 - brush.smoothing / 100);
        nextPt = {
          x: prevSmooth.x + (rawLocal.x - prevSmooth.x) * alpha,
          y: prevSmooth.y + (rawLocal.y - prevSmooth.y) * alpha,
        };
      }
      smoothPtRef.current = nextPt;

      if (Math.hypot(nextPt.x - lastPtRef.current!.x, nextPt.y - lastPtRef.current!.y) < 0.25) {
        continue;
      }

      const rawMovePressure =
        ev.pointerType === 'pen' ? applyPressureGamma(ev.pressure, brush.pressureGamma ?? 1) : ev.pressure;
      const dyn = computeStylusDynamics(
        brush,
        {
          x: sDoc.x,
          y: sDoc.y,
          pressure: rawMovePressure,
          tiltX: ev.tiltX,
          tiltY: ev.tiltY,
          twist: ev.twist || 0,
          pointerType: ev.pointerType,
          buttons: ev.buttons,
          button: ev.button,
        },
        tabletSettings,
      );

      const effectiveBrush: BrushSettings = {
        ...brush,
        size: dyn.size,
        opacity: dyn.opacity,
        flow: dyn.flow,
        angle: dyn.angle,
        roundness: dyn.roundness,
      };

      if (activeTool === 'clone' && cloneSourceRef.current && startPtRef.current) {
        const dx = nextPt.x - startPtRef.current.x;
        const dy = nextPt.y - startPtRef.current.y;
        const sx = cloneSourceRef.current.x + dx;
        const sy = cloneSourceRef.current.y + dy;
        const r = effectiveBrush.size / 2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(nextPt.x, nextPt.y, r, 0, Math.PI * 2);
        ctx.clip();
        if (displayCanvasRef.current) {
          ctx.drawImage(
            displayCanvasRef.current,
            sx - r,
            sy - r,
            effectiveBrush.size,
            effectiveBrush.size,
            nextPt.x - r,
            nextPt.y - r,
            effectiveBrush.size,
            effectiveBrush.size,
          );
        }
        ctx.restore();
      } else {
        const mode = editingMask ? (fgColor.toLowerCase() === '#000000' || dyn.isEraserEnd ? 'eraser' : 'brush') : resolveBrushMode(dyn.isEraserEnd);
        const paintColor = editingMask ? '#ffffff' : fgColor;
        const nowMs = performance.now();
        const dtMs = Math.max(1, nowMs - (lastMoveTimeRef.current || nowMs - 16));
        const segDist = Math.hypot(nextPt.x - lastPtRef.current!.x, nextPt.y - lastPtRef.current!.y);
        const velocityPxPerMs = segDist / dtMs;
        lastMoveTimeRef.current = nowMs;

        const symFrom = getSymmetryTransforms(lastPtRef.current!, docWidth, docHeight, symmetry);
        const symTo = getSymmetryTransforms(nextPt, docWidth, docHeight, symmetry);
        for (let k = 0; k < symFrom.length; k++) {
          drawBrushSegment(
            ctx,
            symFrom[k],
            symTo[k],
            paintColor,
            effectiveBrush,
            mode,
            1,
            1,
            displayCanvasRef.current,
            {
              bgColor,
              alphaLock: useAlphaLock,
              reservoir: wetReservoirRef.current,
              velocityPxPerMs,
              nowMs,
            },
          );
        }
      }

      const dirtyRadius =
        effectiveBrush.size * (1 + (effectiveBrush.scatter / 100) * 1.4 + (effectiveBrush.sizeJitter / 100) * 0.5) * 0.75 +
        (activeLayer.effects?.dropShadow?.enabled ? activeLayer.effects.dropShadow.blur + 16 : 0);
      for (const sp of getSymmetryTransforms(lastPtRef.current!, docWidth, docHeight, symmetry)) {
        expandDirtyRect(sp.x + activeLayer.x, sp.y + activeLayer.y, dirtyRadius);
      }
      for (const sp of getSymmetryTransforms(nextPt, docWidth, docHeight, symmetry)) {
        expandDirtyRect(sp.x + activeLayer.x, sp.y + activeLayer.y, dirtyRadius);
      }

      lastPtRef.current = nextPt;
      lastPressureRef.current = dyn.normalizedPressure;
      strokePointsRef.current.push(nextPt);
    }

    ctx.restore();
    if (e.pointerType === 'pen') {
      onStylusTelemetry({
        active: true,
        pressure: lastPressureRef.current,
        tiltX: e.tiltX,
        tiltY: e.tiltY,
        pointerType: 'pen',
      });
    }
    scheduleComposite();
  };

  const handlePointerUp = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (e && e.pointerType === 'touch') {
      activeTouchesRef.current.delete(e.pointerId);
      if (activeTouchesRef.current.size < 2) {
        pinchStateRef.current = null;
      }
      if (activeTouchesRef.current.size === 0 && multiTouchTapRef.current.maxFingers >= 2) {
        const elapsed = performance.now() - multiTouchTapRef.current.startTime;
        const maxF = multiTouchTapRef.current.maxFingers;
        const moved = multiTouchTapRef.current.moved;
        multiTouchTapRef.current = { maxFingers: 0, startTime: 0, moved: false };
        if (!moved && elapsed < 280) {
          if (maxF === 2) {
            onUndo?.();
            onNotify('2-Finger Tap: Undo');
          } else if (maxF >= 3) {
            onRedo?.();
            onNotify('3-Finger Tap: Redo');
          }
        }
        return;
      }
    }

    hoverStylusRef.current = { ...hoverStylusRef.current, isPressed: false, pressure: 0 };

    if (dragPanStartRef.current) {
      dragPanStartRef.current = null;
      return;
    }
    if (rotateViewStartRef.current) {
      rotateViewStartRef.current = null;
      return;
    }
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (ftDragRef.current) {
      ftDragRef.current = null;
      return;
    }

    if (dragAnchorRef.current && activeLayer && activeLayer.vectorShapes) {
      const layerId = dragAnchorRef.current.layerId;
      dragAnchorRef.current = null;
      onUpdateVectorShapes(layerId, activeLayer.vectorShapes, true);
      return;
    }

    if (activeTool === 'move' && moveStartRef.current) {
      moveStartRef.current = null;
      setSmartGuides({ x: null, y: null });
      onCommitRasterMutation('Move Layer');
      return;
    }

    if (activeTool === 'gradient' && startPtRef.current && cursorDoc && activeLayer && activeLayer.type === 'raster' && !activeLayer.locked) {
      const ctx = activeLayer.canvas.getContext('2d');
      if (ctx) {
        const preset = GRADIENT_PRESETS.find((g) => g.id === gradientPresetId) || GRADIENT_PRESETS[0];
        const s = startPtRef.current;
        const ePt = cursorDoc;
        ctx.save();
        applyClipSelection(ctx);
        if (activeLayer.alphaLock) {
          ctx.globalCompositeOperation = 'source-atop';
        }
        const grad = gradientRadial
          ? ctx.createRadialGradient(
              s.x - activeLayer.x,
              s.y - activeLayer.y,
              0,
              s.x - activeLayer.x,
              s.y - activeLayer.y,
              Math.max(10, Math.hypot(ePt.x - s.x, ePt.y - s.y)),
            )
          : ctx.createLinearGradient(s.x - activeLayer.x, s.y - activeLayer.y, ePt.x - activeLayer.x, ePt.y - activeLayer.y);
        if (preset.id === 'fg-bg') {
          grad.addColorStop(0, fgColor);
          grad.addColorStop(1, bgColor);
        } else {
          preset.stops.forEach((st) => grad.addColorStop(st.offset, st.color));
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, activeLayer.canvas.width, activeLayer.canvas.height);
        ctx.restore();
        if (displayCanvasRef.current) compositeDocument(displayCanvasRef.current, layers, docWidth, docHeight, channels);
        onCommitRasterMutation('Gradient Fill');
      }
      startPtRef.current = null;
      return;
    }

    if (previewShapeRef.current) {
      const s = previewShapeRef.current;
      previewShapeRef.current = null;
      if (activeTool === 'shape-splat') {
        const radius = Math.max(28, Math.hypot(s.width, s.height) * 0.75);
        const cx = s.x + s.width / 2;
        const cy = s.y + s.height / 2;
        const splats = generateVectorInkSplat(cx, cy, radius, shapeOpts.fillColor, Math.floor(Date.now() % 99999));
        onAddVectorShapesBatch(splats, 'Vector Ink Splat');
      } else if (Math.abs(s.width) > 3 || Math.abs(s.height) > 3) {
        onAddVectorShape(s);
      }
      renderOverlay();
      return;
    }

    if (isBrushCursorTool(activeTool)) {
      const pts = strokePointsRef.current;
      if (pts.length > 0) {
        lastCommittedStrokeEndRef.current = pts[pts.length - 1];
      }
      strokePointsRef.current = [];
      lastPtRef.current = null;
      smoothPtRef.current = null;
      if (activeLayer && pts.length > 0) {
        onCommitRasterMutation(editingMask ? 'Paint Layer Mask' : `${activeTool.replace(/-/g, ' ')} Stroke`, {
          layerId: activeLayer.id,
          stroke: {
            tool: activeTool,
            color: fgColor,
            brush: { ...brush },
            points: pts.slice(0, 400),
          },
        });
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      onChangeZoom(Math.max(0.1, Math.min(8, Number((zoom * factor).toFixed(2)))));
    } else {
      onChangePan({ x: pan.x - e.deltaX * 0.6, y: pan.y - e.deltaY * 0.6 });
    }
  };

  const cursorClass =
    spacePressed || activeTool === 'hand' || activeTool === 'rotate-view'
      ? 'cursor-grab'
      : !freeTransform && isBrushCursorTool(activeTool)
        ? 'cursor-none'
        : activeTool === 'move' || activeTool === 'path-select'
          ? 'cursor-move'
          : activeTool === 'zoom'
            ? 'cursor-zoom-in'
            : activeTool === 'text'
              ? 'cursor-text'
              : 'cursor-crosshair';

  return (
    <main className="flex-1 flex flex-col min-w-0 bg-[var(--ps-bg-canvas)] relative overflow-hidden">
      {/* Document Tab Strip */}
      {!hideDesktopChrome && (
      <div className="h-6 bg-[var(--ps-bg-app)] border-b border-[var(--ps-border)] flex items-center justify-between px-1 shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <div className="h-6 px-2.5 bg-[var(--ps-bg-panel)] border-t-2 border-t-[var(--ps-accent-bright)] border-r border-r-[var(--ps-border)] flex items-center gap-1.5 text-[10.5px] text-[var(--ps-text)] max-w-[340px]">
            <span className="truncate font-medium">{docName}.shoal</span>
            <span className="font-mono-num text-[9.5px] text-[var(--ps-text-muted)] shrink-0">
              @ {Math.round(zoom * 100)}% (RGB/8)
            </span>
          </div>
          {viewFlipX && (
            <button
              type="button"
              onClick={onToggleViewFlip}
              className="px-1.5 py-0.5 rounded bg-[var(--ps-accent)] text-white text-[9px] font-semibold cursor-pointer"
              title="Click to restore normal view orientation (Shift+H)"
            >
              FLIPPED VIEW
            </button>
          )}
          {grayscaleProof && (
            <button
              type="button"
              onClick={onToggleGrayscaleProof}
              className="px-1.5 py-0.5 rounded bg-amber-500 text-black text-[9px] font-semibold cursor-pointer"
              title="Click to exit Grayscale Value Check (Shift+Y)"
            >
              VALUE CHECK (B&amp;W)
            </button>
          )}
          {viewRotationDeg !== 0 && (
            <button
              type="button"
              onClick={() => onChangeViewRotation(0)}
              className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] text-[var(--ps-accent-bright)] text-[9px] font-mono-num cursor-pointer"
              title="Click to reset canvas view rotation to 0°"
            >
              {viewRotationDeg}° ↺
            </button>
          )}
        </div>
        {workspaceMode === 'shared' && workspaceCode && (
          <div className="px-2 text-[10px] font-mono-num text-[var(--ps-accent-bright)] whitespace-nowrap shrink-0">
            Shared Workspace · {workspaceCode}
          </div>
        )}
      </div>
      )}

      {/* Canvas + Rulers Region with Universal Drag-and-Drop Import */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            setDragFileOver(true);
            const rect = e.currentTarget.getBoundingClientRect();
            const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
            setDropZoneHover(relY > 0.76 ? 'open-document' : 'place-layer');
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node)) {
            setDragFileOver(false);
            setDropZoneHover('place-layer');
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const rect = e.currentTarget.getBoundingClientRect();
          const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
          const targetZone: 'place-layer' | 'open-document' = relY > 0.76 ? 'open-document' : 'place-layer';
          setDragFileOver(false);
          setDropZoneHover('place-layer');
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onDropFiles(e.dataTransfer.files, targetZone);
          }
        }}
        onDoubleClick={() => {
          if (activeTool === 'lasso-poly' && polyLassoPts.length >= 3) {
            onSelectionChange({ type: 'lasso', x: 0, y: 0, width: docWidth, height: docHeight, points: polyLassoPts });
            setPolyLassoPts([]);
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onCanvasContextMenu(e, clientToDoc(e.clientX, e.clientY));
        }}
        onPointerLeave={() => setCursorDoc(null)}
        className={`flex-1 relative overflow-hidden touch-none ${cursorClass}`}
      >
        {/* Dual-Zone Universal File Drop Overlay (Place as Layer vs Open as New Document) */}
        {dragFileOver && (
          <div className="absolute inset-3 z-50 flex flex-col gap-2.5 pointer-events-none">
            <div
              className={`flex-1 rounded-xl shoal-glass border-2 border-dashed flex flex-col items-center justify-center gap-2 px-4 text-center transition-colors ${
                dropZoneHover === 'place-layer'
                  ? 'border-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]/50'
                  : 'border-[var(--ps-border-subtle)] opacity-75'
              }`}
            >
              <Upload className="w-8 h-8 text-[var(--ps-accent-bright)]" />
              <div className="text-sm font-semibold text-[var(--ps-text)]">
                Drop Here to Place as New Layer(s)
              </div>
              <div className="text-[11px] text-[var(--ps-text-muted)] max-w-md">
                Multi-file PNG, JPG, WEBP, SVG, PSD, SHOAL, TIFF, BMP, TGA · Dropping .ABR or .shoalbrush auto-installs brushes
              </div>
            </div>
            <div
              className={`h-20 rounded-xl shoal-glass border-2 border-dashed flex items-center justify-center gap-2 px-4 text-center transition-colors ${
                dropZoneHover === 'open-document'
                  ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                  : 'border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)]'
              }`}
            >
              <span className="text-xs font-semibold">
                Or drop in this bottom bar to Open as New Document (replaces canvas)
              </span>
            </div>
          </div>
        )}

        {/* Top & Left Rulers */}
        {showRulers && (
          <>
            <div className="absolute top-0 left-0 w-[18px] h-[18px] bg-[var(--ps-ruler-bg)] border-r border-b border-[var(--ps-border)] z-20" />
            <canvas
              ref={topRulerRef}
              className="absolute top-0 left-0 right-0 h-[18px] bg-[var(--ps-ruler-bg)] border-b border-[var(--ps-border)] z-10 pointer-events-none"
            />
            <canvas
              ref={leftRulerRef}
              className="absolute top-0 left-0 bottom-0 w-[18px] bg-[var(--ps-ruler-bg)] border-r border-[var(--ps-border)] z-10 pointer-events-none"
            />
          </>
        )}

        {/* Centered Zoomed, Rotatable & Flippable Artboard */}
        <div
          className="absolute left-1/2 top-1/2 shadow-[0_14px_44px_rgba(0,0,0,0.62)] ring-1 ring-black/60 ps-checkerboard"
          style={{
            width: docWidth * zoom,
            height: docHeight * zoom,
            transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) rotate(${viewRotationDeg}deg) scaleX(${viewFlipX ? -1 : 1})`,
          }}
        >
          <canvas
            ref={displayCanvasRef}
            data-testid="studio-canvas"
            width={docWidth}
            height={docHeight}
            className="w-full h-full block"
            style={{
              imageRendering: zoom >= 3 ? 'pixelated' : 'auto',
              filter: grayscaleProof ? 'grayscale(100%)' : 'none',
            }}
          />

          {/* Dimmed Tracing Reference Overlay (for manual hyper-detail logo tracing) */}
          {tracingRef.visible && tracingRef.dataUrl && (
            <img
              src={tracingRef.dataUrl}
              alt={tracingRef.name || 'Tracing reference'}
              className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
              style={{ opacity: tracingRef.opacity / 100 }}
            />
          )}

          <canvas
            ref={overlayCanvasRef}
            width={docWidth}
            height={docHeight}
            className="absolute inset-0 w-full h-full pointer-events-none"
          />

          {/* Live Remote Collaborator Cursors (only in Shared Workspace) */}
          {workspaceMode === 'shared' &&
            remotePeers
              .filter((p) => p.cursor)
              .map((peer) => (
                <div
                  key={peer.clientId}
                  className="absolute pointer-events-none z-30 transition-transform duration-75"
                  style={{
                    left: peer.cursor!.x * zoom,
                    top: peer.cursor!.y * zoom,
                  }}
                >
                  <div
                    className="w-3 h-3 rounded-full border-2 border-white shadow"
                    style={{ backgroundColor: peer.color }}
                  />
                  <div
                    className="mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium text-white whitespace-nowrap shadow"
                    style={{ backgroundColor: peer.color }}
                  >
                    {peer.name}
                  </div>
                </div>
              ))}

          {/* Inline Text Tool Input */}
          {inlineTextPrompt && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (inlineTextPrompt.value.trim()) {
                  onPlaceTextAt(inlineTextPrompt.x, inlineTextPrompt.y, inlineTextPrompt.value.trim());
                }
                setInlineTextPrompt(null);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute z-40 flex items-center gap-1 bg-[var(--ps-bg-panel)] border border-[#31A8FF] p-1 rounded shadow-xl"
              style={{
                left: Math.max(8, Math.min(docWidth * zoom - 220, inlineTextPrompt.x * zoom)),
                top: Math.max(8, Math.min(docHeight * zoom - 44, inlineTextPrompt.y * zoom)),
              }}
            >
              <input
                type="text"
                autoFocus
                aria-label="Enter text for type layer"
                placeholder="Type text..."
                value={inlineTextPrompt.value}
                onChange={(e) => setInlineTextPrompt({ ...inlineTextPrompt, value: e.target.value })}
                className="w-40 px-2 py-1 text-xs bg-[var(--ps-bg-control)] text-[var(--ps-text)] rounded outline-none"
              />
              <button type="submit" className="px-2 py-1 text-[11px] bg-[var(--ps-accent)] text-white rounded cursor-pointer">
                Add
              </button>
              <button
                type="button"
                onClick={() => setInlineTextPrompt(null)}
                className="px-1.5 py-1 text-[11px] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
              >
                ×
              </button>
            </form>
          )}
        </div>

        {/* Cutting-Edge Floating Contextual Taskbar (Slim Pill) */}
        {!hideDesktopChrome && showFloatingBar && (
          <div
            role="toolbar"
            aria-label="Floating contextual taskbar"
            onPointerDown={(e) => e.stopPropagation()}
            className="shoal-glass absolute bottom-2 left-1/2 -translate-x-1/2 z-30 rounded-full px-2 py-0.5 flex items-center gap-0.5 text-[10px] max-w-[94%] overflow-x-auto"
          >
            {selection ? (
              <>
                <button
                  type="button"
                  onClick={onContentAwareFill}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold whitespace-nowrap cursor-pointer"
                >
                  <Sparkles className="w-2.5 h-2.5" /> Content-Aware Fill
                </button>
                <button
                  type="button"
                  onClick={onInvertSelection}
                  className={`px-2 py-0.5 rounded-full whitespace-nowrap cursor-pointer ${
                    selection.inverted
                      ? 'bg-[var(--ps-accent-soft)] text-[var(--ps-accent-bright)] font-semibold'
                      : 'hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)]'
                  }`}
                >
                  {selection.inverted ? 'Inverted ✓' : 'Invert'}
                </button>
                <button
                  type="button"
                  onClick={onDeselect}
                  className="px-2 py-0.5 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] whitespace-nowrap cursor-pointer"
                >
                  Deselect
                </button>
              </>
            ) : (
              <>
                {onOpenBrushStudio && (
                  <button
                    type="button"
                    onClick={onOpenBrushStudio}
                    title="Brush Studio & Creator Engine (F5)"
                    className="flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)] whitespace-nowrap cursor-pointer"
                  >
                    <Paintbrush className="w-3 h-3 text-[var(--ps-accent-bright)]" /> Brush Studio
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCameraRaw}
                  title="Camera Raw Filter (Shift+Ctrl+A)"
                  className="flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)] whitespace-nowrap cursor-pointer"
                >
                  <Sliders className="w-3 h-3 text-[var(--ps-accent-bright)]" /> Camera Raw
                </button>
                <button
                  type="button"
                  onClick={onOpenCurves}
                  title="Curves Adjustment (Ctrl+M)"
                  className="flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)] whitespace-nowrap cursor-pointer"
                >
                  <Activity className="w-3 h-3 text-[var(--ps-accent-bright)]" /> Curves
                </button>
                <button
                  type="button"
                  onClick={onFreeTransform}
                  title="Free Transform (Ctrl+T)"
                  className="flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)] whitespace-nowrap cursor-pointer"
                >
                  <Move className="w-3 h-3" /> Transform
                </button>
                <button
                  type="button"
                  onClick={onOpenVectorTrace}
                  title="Image Trace to Vector (Shift+Ctrl+K)"
                  className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)] whitespace-nowrap cursor-pointer"
                >
                  <Wand2 className="w-3 h-3" /> Trace
                </button>
              </>
            )}

            <div className="h-3.5 w-px bg-[var(--ps-border-subtle)] mx-0.5 shrink-0" />

            {/* Artist Painting QoL Quick Controls */}
            <button
              type="button"
              onClick={onToggleAlphaLock}
              title="Toggle Layer Alpha Lock (/)"
              className={`flex items-center gap-1 px-2 py-1 rounded-full whitespace-nowrap cursor-pointer ${
                activeLayer?.alphaLock
                  ? 'bg-[var(--ps-accent)] text-white font-semibold'
                  : 'hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              <Grid className="w-3 h-3" />
              <span className="hidden md:inline">α Lock</span>
            </button>
            <button
              type="button"
              onClick={onToggleViewFlip}
              title="Flip View Horizontally — Non-Destructive (Shift+H)"
              className={`flex items-center gap-1 px-2 py-1 rounded-full whitespace-nowrap cursor-pointer ${
                viewFlipX
                  ? 'bg-[var(--ps-accent)] text-white font-semibold'
                  : 'hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              <FlipHorizontal2 className="w-3 h-3" />
              <span className="hidden md:inline">Flip View</span>
            </button>
            <button
              type="button"
              onClick={onToggleGrayscaleProof}
              title="Grayscale Value Check — Non-Destructive (Shift+Y)"
              className={`flex items-center gap-1 px-2 py-1 rounded-full whitespace-nowrap cursor-pointer ${
                grayscaleProof
                  ? 'bg-amber-500 text-black font-semibold'
                  : 'hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              <Contrast className="w-3 h-3" />
              <span className="hidden lg:inline">Values</span>
            </button>
            <div className="flex items-center gap-0.5 pl-0.5 shrink-0">
              <button
                type="button"
                aria-label="Rotate canvas view counter-clockwise 15 degrees"
                title="Rotate View -15°"
                onClick={() => onChangeViewRotation(((viewRotationDeg - 15 + 180) % 360 + 360) % 360 - 180)}
                className="p-1 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
              <button
                type="button"
                title="Reset Canvas View Rotation to 0°"
                onClick={() => onChangeViewRotation(0)}
                className="px-1 font-mono-num text-[10px] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
              >
                {viewRotationDeg}°
              </button>
              <button
                type="button"
                aria-label="Rotate canvas view clockwise 15 degrees"
                title="Rotate View +15°"
                onClick={() => onChangeViewRotation(((viewRotationDeg + 15 + 180) % 360 + 360) % 360 - 180)}
                className="p-1 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
              >
                <RotateCw className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Document Status Bar */}
      {!hideDesktopChrome && showStatusBar && (
        <footer className="h-5 mb-12 md:mb-0 bg-[var(--ps-bg-app)] border-t border-[var(--ps-border)] flex items-center justify-between px-2 text-[10px] text-[var(--ps-text-muted)] shrink-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => onChangeZoom(Math.max(0.1, Number((zoom / 1.2).toFixed(2))))}
                className="p-0.5 hover:text-[var(--ps-text)] cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="font-mono-num text-[var(--ps-text)] w-11 text-center">{Math.round(zoom * 100)}%</span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => onChangeZoom(Math.min(8, Number((zoom * 1.2).toFixed(2))))}
                className="p-0.5 hover:text-[var(--ps-text)] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            <span className="hidden sm:inline font-mono-num whitespace-nowrap">
              Doc: {docWidth} × {docHeight} px ({dpi} ppi)
            </span>

            <span className="hidden lg:inline font-mono-num whitespace-nowrap">
              {cursorDoc ? `X: ${Math.round(cursorDoc.x)}  Y: ${Math.round(cursorDoc.y)}` : 'X: —  Y: —'}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {autoSaveStatus && (
              <span className="hidden md:inline text-[10px] text-emerald-400/90 whitespace-nowrap">
                {autoSaveStatus}
              </span>
            )}
            {workspaceMode === 'shared' && (
              <span className="flex items-center gap-1 text-[var(--ps-accent-bright)] whitespace-nowrap">
                <Users className="w-3 h-3" />
                <span className="font-mono-num">{remotePeers.length + 1} in {workspaceCode}</span>
              </span>
            )}
            <span className="flex items-center gap-1 whitespace-nowrap">
              {isOnline ? (
                <Cloud className={`w-3 h-3 ${cloudSynced ? 'text-[var(--ps-accent-bright)]' : 'text-[var(--ps-text-muted)]'}`} />
              ) : (
                <CloudOff className="w-3 h-3 text-amber-400" />
              )}
              <span>
                {!isOnline
                  ? 'Offline Draft'
                  : workspaceMode === 'shared'
                    ? 'Shared Live'
                    : cloudSynced
                      ? 'Saved'
                      : 'Personal Local'}
              </span>
            </span>
          </div>
        </footer>
      )}
    </main>
  );
};
