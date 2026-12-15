import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  Cloud,
  CloudOff,
  Contrast,
  ExternalLink,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Grid,
  Layers,
  Maximize2,
  Minus,
  Move,
  Paintbrush,
  PanelTop,
  Plus,
  RotateCcw,
  RotateCw,
  Ruler,
  Scissors,
  Sliders,
  Sparkles,
  SquareDashed,
  Upload,
  Users,
  Wand2,
  X,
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
import { cloneCanvas, compositeDocument } from '../engine/compositor';
import {
  applyPressureGamma,
  captureStrokeSampleBuffer,
  computePulledStringPoint,
  createWetMixReservoir,
  drawBrushDab,
  drawBrushSegment,
} from '../engine/brush';
import type { BrushMode, StrokeSampleBuffer, WetMixReservoir } from '../engine/brush';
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
import {
  GpuDisplayPresenter,
  computeAdaptivePerformanceBudget,
  type ActiveGpuBackend,
  type AdaptivePerformanceBudget,
} from '../engine/gpuEngine';
import type { GpuBackendPreference, MobilePerformanceMode } from '../engine/layerImport';
import { findOpaqueContentBounds } from '../engine/layerImport';
import {
  applyQuickSelectBrushDab,
  createMagicWandMaskSelection,
  extractMaskBoundaryPoints,
  renderSelectionToMaskCanvas,
} from '../engine/selectionMask';
import { computeCompositionOverlayLines, type CompositionGuideType } from '../engine/studioProFeatures';
import { computeRulerMeasurement } from '../engine/proFilters';
import { clampFloatRect, type DocumentWindowState, type FloatWindowRect } from '../engine/documentTabs';

export interface CanvasGuide {
  id: string;
  axis: 'h' | 'v';
  pos: number;
}

export interface DocumentTabSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  zoom: number;
  windowState: DocumentWindowState;
  floatRect: FloatWindowRect;
  previewDataUrl?: string;
}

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
  gpuBackendPreference?: GpuBackendPreference;
  mobilePerformanceMode?: MobilePerformanceMode;
  isMobileLayout?: boolean;
  compositionGuide?: CompositionGuideType;
  quickSelectMode?: 'add' | 'subtract';
  clonePickMode?: boolean;
  onCloneSourcePicked?: () => void;
  onUpdateExistingTextLayer?: (layerId: string, content: string) => void;
  onSyncTextStyle?: (opts: Partial<TextToolOptions>, color?: string) => void;
  onDuplicateLayerInPlace?: (layerId: string) => Layer | null;
  textEditTrigger?: { layerId: string; nonce: number } | null;
  onTextEditingChange?: (editing: boolean) => void;
  textEditActionRef?: React.MutableRefObject<{ commit: () => void; cancel: () => void } | null>;
  onSelectTool?: (tool: ToolId) => void;
  onCommitPenPath?: () => void;
  onCommitPenPathOpen?: () => void;
  onCancelPenPath?: () => void;
  onCommitFreeTransform?: () => void;
  onCancelFreeTransform?: () => void;
  onFlipActiveLayer?: (axis: 'horizontal' | 'vertical') => void;
  onApplyCrop?: () => void;
  onCancelCrop?: () => void;
  onRemoveBackground?: () => void;
  onStrokeSelection?: () => void;
  onCreateMaskFromSelection?: () => void;
  guides?: CanvasGuide[];
  showGuides?: boolean;
  lockGuides?: boolean;
  snapToGuides?: boolean;
  onAddGuide?: (axis: 'h' | 'v', pos: number) => void;
  onUpdateGuide?: (id: string, pos: number) => void;
  onRemoveGuide?: (id: string) => void;
  onGpuBackendReady?: (backend: ActiveGpuBackend) => void;
  onStraightenActiveLayer?: (angleDeg: number) => void;
  // Multi-Document Tab & Pop-Out Window Props
  docTabs?: DocumentTabSummary[];
  activeTabId?: string | null;
  onSelectDocTab?: (id: string) => void;
  onNewDocTab?: () => void;
  onOpenFileDocTab?: () => void;
  onPopOutDocTab?: (id: string) => void;
  onDockDocTab?: (id: string) => void;
  onMinimizeDocTab?: (id: string) => void;
  onRestoreDocTab?: (id: string) => void;
  onCloseDocTab?: (id: string) => void;
  onUpdateDocFloatRect?: (id: string, rect: FloatWindowRect) => void;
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
  textOpts,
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
  gpuBackendPreference = 'auto',
  mobilePerformanceMode = 'adaptive',
  isMobileLayout = false,
  compositionGuide = 'none',
  quickSelectMode = 'add',
  clonePickMode = false,
  onCloneSourcePicked,
  onUpdateExistingTextLayer,
  onSyncTextStyle,
  onDuplicateLayerInPlace,
  textEditTrigger,
  onTextEditingChange,
  textEditActionRef,
  onSelectTool,
  onCommitPenPath,
  onCommitPenPathOpen,
  onCancelPenPath,
  onCommitFreeTransform,
  onCancelFreeTransform,
  onFlipActiveLayer,
  onApplyCrop,
  onCancelCrop,
  onRemoveBackground,
  onStrokeSelection,
  onCreateMaskFromSelection,
  guides = [],
  showGuides = true,
  lockGuides = false,
  snapToGuides = true,
  onAddGuide,
  onUpdateGuide,
  onRemoveGuide,
  onGpuBackendReady,
  onStraightenActiveLayer,
  docTabs,
  activeTabId,
  onSelectDocTab,
  onNewDocTab,
  onOpenFileDocTab,
  onPopOutDocTab,
  onDockDocTab,
  onMinimizeDocTab,
  onRestoreDocTab,
  onCloseDocTab,
  onUpdateDocFloatRect,
}) => {
  const workspaceStageRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement>(null);
  const gpuCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const topRulerRef = useRef<HTMLCanvasElement>(null);
  const leftRulerRef = useRef<HTMLCanvasElement>(null);
  const coordReadoutRef = useRef<HTMLSpanElement>(null);
  const colorReadoutRef = useRef<HTMLSpanElement>(null);
  const colorSwatchRef = useRef<HTMLSpanElement>(null);
  const lastColorSampleMsRef = useRef<number>(0);
  const liveTextAreaRef = useRef<HTMLTextAreaElement>(null);

  const [gpuActiveBackend, setGpuActiveBackend] = useState<ActiveGpuBackend>('canvas2d');
  const [spacePressed, setSpacePressed] = useState(false);
  const [inlineTextPrompt, setInlineTextPrompt] = useState<{
    x: number;
    y: number;
    value: string;
    editingLayerId?: string;
  } | null>(null);
  const [polyLassoPts, setPolyLassoPts] = useState<Array<{ x: number; y: number }>>([]);
  const [measureLine, setMeasureLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const measureLineRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  measureLineRef.current = measureLine;
  const [dragFileOver, setDragFileOver] = useState(false);
  const [dropZoneHover, setDropZoneHover] = useState<'place-layer' | 'open-document'>('place-layer');

  const startFloatingWindowDrag = (
    e: React.PointerEvent,
    tabId: string,
    initRect: FloatWindowRect,
    mode: 'move' | 'resize',
  ) => {
    if (!onUpdateDocFloatRect) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startY = e.clientY;
    const stageBounds = workspaceStageRef.current?.getBoundingClientRect();
    const boundsW = stageBounds?.width || window.innerWidth - 300;
    const boundsH = stageBounds?.height || window.innerHeight - 120;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const next: FloatWindowRect =
        mode === 'move'
          ? { ...initRect, x: initRect.x + dx, y: initRect.y + dy }
          : { ...initRect, width: initRect.width + dx, height: initRect.height + dy };
      onUpdateDocFloatRect(tabId, clampFloatRect(next, boundsW, boundsH));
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

  // Imperative refs eliminate full React re-renders on every 120-240Hz pointermove!
  const cursorDocRef = useRef<{ x: number; y: number } | null>(null);
  const smartGuidesRef = useRef<{ x: number | null; y: number | null }>({ x: null, y: null });
  const draggingGuideRef = useRef<{ id?: string; axis: 'h' | 'v'; pos: number } | null>(null);
  const draftSelectionRef = useRef<SelectionRegion | null>(null);
  const rafOverlayRef = useRef<number | null>(null);
  const gpuPresenterRef = useRef<GpuDisplayPresenter | null>(null);
  const lastCompositeMsRef = useRef<number>(6);
  const activePerfBudgetRef = useRef<AdaptivePerformanceBudget | undefined>(undefined);

  // Cached pixel-mask canvas & marching-ants boundary points for fast selection rendering & clipping
  const selectionMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectionEdgePtsRef = useRef<Int32Array | null>(null);
  const maskedStrokeBackupRef = useRef<HTMLCanvasElement | null>(null);
  const maskedStrokeWorkRef = useRef<HTMLCanvasElement | null>(null);

  // Quick Select stroke state
  const quickSelectSourceRef = useRef<Uint8ClampedArray | null>(null);
  const quickSelectLastMsRef = useRef<number>(0);

  // Clean pre-stroke Clone Stamp snapshot & feathered dab scratch
  const cloneSnapshotRef = useRef<HTMLCanvasElement | null>(null);
  const cloneDabScratchRef = useRef<HTMLCanvasElement | null>(null);
  const cloneLiveReticleRef = useRef<{ x: number; y: number } | null>(null);

  // Interactive Crop drag mode
  const cropDragRef = useRef<{
    mode: 'new' | 'move' | 'tl' | 'tr' | 'bl' | 'br' | 't' | 'b' | 'l' | 'r';
    startDoc: { x: number; y: number };
    init: { x: number; y: number; width: number; height: number };
  } | null>(null);

  const isDrawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const lastMoveTimeRef = useRef<number>(0);
  const lastCommittedStrokeEndRef = useRef<{ x: number; y: number } | null>(null);
  const lastPressureRef = useRef<number>(1);
  const startPtRef = useRef<{ x: number; y: number } | null>(null);
  const smoothPtRef = useRef<{ x: number; y: number } | null>(null);
  const dragPanStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const moveStartRef = useRef<{
    layerId: string;
    layerX: number;
    layerY: number;
    docX: number;
    docY: number;
    bounds: { minX: number; minY: number; maxX: number; maxY: number };
  } | null>(null);
  const cloneSourceRef = useRef<{ x: number; y: number } | null>(null);
  const lassoPointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const strokePointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const wetReservoirRef = useRef<WetMixReservoir>({ r: 0, g: 0, b: 0, initialized: false });
  const strokeSampleBufRef = useRef<StrokeSampleBuffer | undefined>(undefined);
  const rafCompositeRef = useRef<number | null>(null);
  const pendingDirtyRectRef = useRef<DirtyRect | null>(null);
  const activeTouchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{
    startDist: number;
    startAngle: number;
    startZoom: number;
    startCenter: { x: number; y: number };
    startPan: { x: number; y: number };
    ftInit?: FreeTransformState;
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
    mode:
      | 'move'
      | 'scale-tl'
      | 'scale-tr'
      | 'scale-bl'
      | 'scale-br'
      | 'scale-t'
      | 'scale-b'
      | 'scale-l'
      | 'scale-r'
      | 'rotate';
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
  const eyedropperLiveRef = useRef<{
    docX: number;
    docY: number;
    hex: string;
    prevHex: string;
    quickAlt: boolean;
  } | null>(null);
  const gradientDragEndRef = useRef<{ x: number; y: number } | null>(null);
  const zoomScrubRef = useRef<{ startClientX: number; startZoom: number; moved: boolean } | null>(null);
  const inlineTextPromptRef = useRef(inlineTextPrompt);
  inlineTextPromptRef.current = inlineTextPrompt;

  const commitInlineText = useCallback(
    (draft?: { x: number; y: number; value: string; editingLayerId?: string } | null) => {
      const target = draft !== undefined ? draft : inlineTextPromptRef.current;
      if (!target) return;
      const cleaned = target.value.replace(/\s+$/, '');
      if (cleaned.trim()) {
        if (target.editingLayerId && onUpdateExistingTextLayer) {
          onUpdateExistingTextLayer(target.editingLayerId, cleaned);
        } else {
          onPlaceTextAt(target.x, target.y, cleaned);
        }
      }
      setInlineTextPrompt(null);
    },
    [onPlaceTextAt, onUpdateExistingTextLayer],
  );

  const cancelInlineText = useCallback(() => {
    setInlineTextPrompt(null);
  }, []);

  // Expose live commit/cancel actions to OptionsBar & Mobile contextual bar
  useEffect(() => {
    onTextEditingChange?.(Boolean(inlineTextPrompt));
    if (textEditActionRef) {
      textEditActionRef.current = inlineTextPrompt
        ? { commit: () => commitInlineText(), cancel: cancelInlineText }
        : null;
    }
  }, [inlineTextPrompt, onTextEditingChange, textEditActionRef, commitInlineText, cancelInlineText]);

  // Auto-commit active on-page text when switching away from Type tool
  useEffect(() => {
    if (activeTool !== 'text' && inlineTextPromptRef.current) {
      commitInlineText(inlineTextPromptRef.current);
    }
  }, [activeTool, commitInlineText]);

  // External trigger (e.g., Properties "Edit on Canvas" or Layers Panel double-click on Text icon)
  useEffect(() => {
    if (!textEditTrigger) return;
    const target = layers.find((l) => l.id === textEditTrigger.layerId && l.type === 'text' && l.textData);
    if (!target || !target.textData) return;
    onSyncTextStyle?.(
      {
        fontFamily: target.textData.fontFamily,
        fontSize: target.textData.fontSize,
        fontWeight: target.textData.fontWeight,
        fontStyle: target.textData.fontStyle,
        align: target.textData.align,
        letterSpacing: target.textData.letterSpacing ?? 0,
        lineHeight: target.textData.lineHeight ?? 1.25,
      },
      target.textData.color,
    );
    setInlineTextPrompt({
      x: Math.round(target.x + target.textData.x),
      y: Math.round(target.y + target.textData.y),
      value: target.textData.content,
      editingLayerId: target.id,
    });
    window.setTimeout(() => {
      liveTextAreaRef.current?.focus();
    }, 10);
  }, [textEditTrigger, layers, onSyncTextStyle]);

  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[0];
  const onGpuBackendReadyRef = useRef(onGpuBackendReady);
  onGpuBackendReadyRef.current = onGpuBackendReady;
  const channelsRef = useRef(channels);
  channelsRef.current = channels;
  const grayscaleProofRef = useRef(grayscaleProof);
  grayscaleProofRef.current = grayscaleProof;

  // Initialize WebGPU -> WebGL2 -> Canvas2D hybrid display presenter
  useEffect(() => {
    const gpuCanvas = gpuCanvasRef.current;
    if (!gpuCanvas) return;
    let cancelled = false;
    const presenter = new GpuDisplayPresenter(gpuCanvas);
    gpuPresenterRef.current = presenter;
    presenter.init(gpuBackendPreference).then((backend) => {
      if (cancelled) {
        presenter.dispose();
        return;
      }
      setGpuActiveBackend(backend);
      onGpuBackendReadyRef.current?.(backend);
      if (backend !== 'canvas2d' && displayCanvasRef.current) {
        presenter.present(displayCanvasRef.current, channelsRef.current, grayscaleProofRef.current);
      }
    });
    return () => {
      cancelled = true;
      presenter.dispose();
      if (gpuPresenterRef.current === presenter) {
        gpuPresenterRef.current = null;
      }
    };
  }, [gpuBackendPreference]);

  // Cache pixel-mask canvas & marching-ants contour whenever active selection changes
  useEffect(() => {
    if (!selection) {
      selectionMaskCanvasRef.current = null;
      selectionEdgePtsRef.current = null;
      return;
    }
    if (selection.type === 'mask' && selection.mask) {
      selectionMaskCanvasRef.current = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
      selectionEdgePtsRef.current = extractMaskBoundaryPoints(
        selection.mask,
        selection.maskWidth || docWidth,
        selection.maskHeight || docHeight,
        { x: selection.x, y: selection.y, width: selection.width, height: selection.height },
      );
    } else if (selection.featherPx && selection.featherPx > 0) {
      selectionMaskCanvasRef.current = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
      selectionEdgePtsRef.current = null;
    } else {
      selectionMaskCanvasRef.current = null;
      selectionEdgePtsRef.current = null;
    }
  }, [selection, docWidth, docHeight]);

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

  const presentFrame = useCallback(
    (dirty?: DirtyRect) => {
      if (!displayCanvasRef.current) return;
      const t0 = performance.now();
      const useGpuPost = gpuPresenterRef.current && gpuPresenterRef.current.getActiveBackend() !== 'canvas2d';
      // When WebGPU/WebGL2 handles channel isolation & grayscale proof in shaders, skip CPU channel pixel loop!
      const compChannels = useGpuPost ? { r: true, g: true, b: true } : channels;
      compositeDocument(
        displayCanvasRef.current,
        layers,
        docWidth,
        docHeight,
        compChannels,
        dirty,
        freeTransform,
        inlineTextPrompt?.editingLayerId ?? null,
      );
      if (useGpuPost && gpuPresenterRef.current) {
        const ok = gpuPresenterRef.current.present(displayCanvasRef.current, channels, grayscaleProof, dirty);
        if (!ok) {
          setGpuActiveBackend('canvas2d');
        }
      }
      const elapsed = performance.now() - t0;
      lastCompositeMsRef.current = lastCompositeMsRef.current * 0.7 + elapsed * 0.3;
    },
    [layers, docWidth, docHeight, channels, grayscaleProof, freeTransform, inlineTextPrompt?.editingLayerId],
  );

  // Re-composite full document on structural / layer / channel / proof changes
  useEffect(() => {
    pendingDirtyRectRef.current = null;
    presentFrame();
  }, [presentFrame, compositeTrigger, gpuActiveBackend]);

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
  const scheduleComposite = () => {
    if (rafCompositeRef.current !== null) return;
    rafCompositeRef.current = window.requestAnimationFrame(() => {
      rafCompositeRef.current = null;
      const dirty = pendingDirtyRectRef.current || undefined;
      pendingDirtyRectRef.current = null;
      presentFrame(dirty);
    });
  };

  const scheduleOverlayRender = () => {
    if (rafOverlayRef.current !== null) return;
    rafOverlayRef.current = window.requestAnimationFrame(() => {
      rafOverlayRef.current = null;
      renderOverlay();
      if (showRulers) drawRulers();
    });
  };

  useEffect(() => {
    return () => {
      if (rafCompositeRef.current !== null) window.cancelAnimationFrame(rafCompositeRef.current);
      if (rafOverlayRef.current !== null) window.cancelAnimationFrame(rafOverlayRef.current);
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

  // Imperative Dynamic Photoshop Rulers (zero React re-renders on pointermove!)
  const drawRulers = () => {
    if (!showRulers || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const step = zoom >= 2 ? 25 : zoom >= 0.75 ? 50 : 100;
    const cur = cursorDocRef.current;

    if (topRulerRef.current) {
      const c = topRulerRef.current;
      const tw = Math.max(1, Math.floor(rect.width));
      if (c.width !== tw || c.height !== 18) {
        c.width = tw;
        c.height = 18;
      }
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
        if (cur) {
          const cx = canvasOriginX + cur.x * zoom;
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
      const th = Math.max(1, Math.floor(rect.height));
      if (c.width !== 18 || c.height !== th) {
        c.width = 18;
        c.height = th;
      }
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
        if (cur) {
          const cy = canvasOriginY + cur.y * zoom;
          ctx.strokeStyle = '#31A8FF';
          ctx.beginPath();
          ctx.moveTo(0, cy);
          ctx.lineTo(18, cy);
          ctx.stroke();
        }
      }
    }
  };

  useEffect(() => {
    drawRulers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showRulers, zoom, pan, docWidth, docHeight]);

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

    // Composition & Perspective Artist Guides
    if (compositionGuide && compositionGuide !== 'none') {
      const lines = computeCompositionOverlayLines(compositionGuide, docWidth, docHeight);
      if (lines.length > 0) {
        ctx.save();
        ctx.lineWidth = 1.15 / zoom;
        for (const seg of lines) {
          ctx.strokeStyle = seg.accent ? 'rgba(56, 189, 248, 0.72)' : 'rgba(255, 255, 255, 0.34)';
          ctx.beginPath();
          ctx.moveTo(seg.x1, seg.y1);
          ctx.lineTo(seg.x2, seg.y2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Custom Draggable Photoshop Ruler Guides (Cyan)
    if (showGuides && (guides.length > 0 || draggingGuideRef.current)) {
      ctx.save();
      ctx.lineWidth = 1.15 / zoom;
      for (const g of guides) {
        if (draggingGuideRef.current?.id === g.id) continue;
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.85)';
        ctx.beginPath();
        if (g.axis === 'h') {
          ctx.moveTo(0, g.pos);
          ctx.lineTo(docWidth, g.pos);
        } else {
          ctx.moveTo(g.pos, 0);
          ctx.lineTo(g.pos, docHeight);
        }
        ctx.stroke();
      }
      const dg = draggingGuideRef.current;
      if (dg) {
        const outOfBounds = dg.axis === 'h' ? dg.pos < 0 || dg.pos > docHeight : dg.pos < 0 || dg.pos > docWidth;
        ctx.strokeStyle = outOfBounds ? '#f87171' : '#38bdf8';
        ctx.lineWidth = 1.6 / zoom;
        ctx.setLineDash([6 / zoom, 3 / zoom]);
        ctx.beginPath();
        if (dg.axis === 'h') {
          ctx.moveTo(0, dg.pos);
          ctx.lineTo(docWidth, dg.pos);
        } else {
          ctx.moveTo(dg.pos, 0);
          ctx.lineTo(dg.pos, docHeight);
        }
        ctx.stroke();
        ctx.setLineDash([]);
        // Crisp coordinate readout pill along dragged guide
        const label = outOfBounds
          ? 'Release to remove guide'
          : `${dg.axis === 'h' ? 'Y' : 'X'}: ${Math.round(dg.pos)} px`;
        const fontPx = Math.max(10, Math.round(11 / zoom));
        ctx.font = `600 ${fontPx}px ui-monospace, monospace`;
        const tw = ctx.measureText(label).width;
        const padX = 7 / zoom;
        const boxH = 19 / zoom;
        const boxW = tw + padX * 2;
        const lx =
          dg.axis === 'h'
            ? Math.max(8 / zoom, Math.min(docWidth - boxW - 8 / zoom, (cursorDocRef.current?.x ?? docWidth / 2) + 12 / zoom))
            : Math.max(8 / zoom, Math.min(docWidth - boxW - 8 / zoom, dg.pos + 8 / zoom));
        const ly =
          dg.axis === 'h'
            ? Math.max(8 / zoom, Math.min(docHeight - boxH - 8 / zoom, dg.pos - boxH - 6 / zoom))
            : Math.max(8 / zoom, Math.min(docHeight - boxH - 8 / zoom, (cursorDocRef.current?.y ?? docHeight / 2) + 12 / zoom));
        ctx.fillStyle = outOfBounds ? 'rgba(127,29,29,0.92)' : 'rgba(12,18,28,0.9)';
        ctx.fillRect(lx, ly, boxW, boxH);
        ctx.strokeStyle = outOfBounds ? '#f87171' : '#38bdf8';
        ctx.lineWidth = 1 / zoom;
        ctx.strokeRect(lx, ly, boxW, boxH);
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, lx + padX, ly + boxH / 2);
      }
      ctx.restore();
    }

    // Active or In-Progress Selection Marquee (supports true pixel-mask marching ants!)
    const activeSel = draftSelectionRef.current || selection;
    if (activeSel) {
      ctx.save();
      if (activeSel.type === 'mask' && activeSel.mask) {
        const edgePts =
          activeSel === selection && selectionEdgePtsRef.current
            ? selectionEdgePtsRef.current
            : extractMaskBoundaryPoints(
                activeSel.mask,
                activeSel.maskWidth || docWidth,
                activeSel.maskHeight || docHeight,
                { x: activeSel.x, y: activeSel.y, width: activeSel.width, height: activeSel.height },
              );
        const isLiveQuickSelect = activeTool === 'quick-select' && isDrawingRef.current;
        const dotSz = Math.max(1, (isLiveQuickSelect ? 1.8 : 1.35) / zoom);
        for (let i = 0; i < edgePts.length; i += 2) {
          const ex = edgePts[i];
          const ey = edgePts[i + 1];
          const stripe = ((ex + ey) >> 2) & 1;
          ctx.fillStyle = isLiveQuickSelect
            ? stripe
              ? '#38bdf8'
              : '#ffffff'
            : stripe
              ? '#ffffff'
              : '#0f172a';
          ctx.fillRect(ex, ey, dotSz, dotSz);
        }
        if (activeSel.inverted) {
          const inset = 1 / zoom;
          ctx.lineWidth = 1.5 / zoom;
          ctx.strokeStyle = '#ffffff';
          ctx.setLineDash([5 / zoom, 5 / zoom]);
          ctx.strokeRect(inset, inset, Math.max(1, docWidth - inset * 2), Math.max(1, docHeight - inset * 2));
        }
      } else {
        ctx.lineWidth = 1.5 / zoom;
        ctx.strokeStyle = '#ffffff';
        ctx.setLineDash([5 / zoom, 5 / zoom]);
        ctx.beginPath();
        if (activeSel.inverted) {
          const inset = 1 / zoom;
          ctx.rect(inset, inset, Math.max(1, docWidth - inset * 2), Math.max(1, docHeight - inset * 2));
        }
        if (activeSel.type === 'rect') {
          ctx.rect(activeSel.x, activeSel.y, activeSel.width, activeSel.height);
        } else if (activeSel.type === 'ellipse') {
          ctx.ellipse(
            activeSel.x + activeSel.width / 2,
            activeSel.y + activeSel.height / 2,
            Math.abs(activeSel.width) / 2,
            Math.abs(activeSel.height) / 2,
            0,
            0,
            Math.PI * 2,
          );
        } else if (activeSel.type === 'lasso' && activeSel.points && activeSel.points.length > 1) {
          ctx.moveTo(activeSel.points[0].x, activeSel.points[0].y);
          for (let i = 1; i < activeSel.points.length; i++) ctx.lineTo(activeSel.points[i].x, activeSel.points[i].y);
          ctx.closePath();
        }
        ctx.stroke();
        ctx.strokeStyle = '#000000';
        ctx.lineDashOffset = 5 / zoom;
        ctx.stroke();

        // Live Marquee W × H pixel dimensions HUD while dragging
        if (
          draftSelectionRef.current &&
          (activeSel.type === 'rect' || activeSel.type === 'ellipse') &&
          (activeSel.width >= 6 || activeSel.height >= 6)
        ) {
          ctx.setLineDash([]);
          const dimText = `${Math.round(activeSel.width)} × ${Math.round(activeSel.height)} px`;
          const fs = Math.max(9.5, 11 / zoom);
          ctx.font = `600 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          const tw = ctx.measureText(dimText).width;
          const px = 6 / zoom;
          const py = 3 / zoom;
          const bx = activeSel.x + activeSel.width + 8 / zoom;
          const by = activeSel.y + activeSel.height + 8 / zoom;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(bx, by, tw + px * 2, fs + py * 2);
          ctx.fillStyle = '#f8fafc';
          ctx.textBaseline = 'top';
          ctx.textAlign = 'left';
          ctx.fillText(dimText, bx + px, by + py);
        }
      }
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
      if (cursorDocRef.current) ctx.lineTo(cursorDocRef.current.x, cursorDocRef.current.y);
      ctx.stroke();
      const r = 3.5 / zoom;
      ctx.fillStyle = '#ffffff';
      for (const p of polyLassoPts) {
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
      ctx.restore();
    }

    // Pending Crop Overlay with Draggable Photoshop Corner/Edge Handles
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
      // Crisp corner & midpoint resize handles
      const hs = 5 / zoom;
      const cx0 = pendingCrop.x;
      const cy0 = pendingCrop.y;
      const cx1 = pendingCrop.x + pendingCrop.width;
      const cy1 = pendingCrop.y + pendingCrop.height;
      const cmx = (cx0 + cx1) / 2;
      const cmy = (cy0 + cy1) / 2;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 1.5 / zoom;
      for (const [hx, hy] of [
        [cx0, cy0],
        [cx1, cy0],
        [cx0, cy1],
        [cx1, cy1],
        [cmx, cy0],
        [cmx, cy1],
        [cx0, cmy],
        [cx1, cmy],
      ]) {
        ctx.fillRect(hx - hs, hy - hs, hs * 2, hs * 2);
        ctx.strokeRect(hx - hs, hy - hs, hs * 2, hs * 2);
      }
      // Crisp live pixel dimensions badge inside Crop overlay
      const dimLabel = `${Math.round(pendingCrop.width)} × ${Math.round(pendingCrop.height)} px`;
      const fontSize = Math.max(10, 12 / zoom);
      ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const textW = ctx.measureText(dimLabel).width;
      const padX = 7 / zoom;
      const padY = 4 / zoom;
      const boxW = textW + padX * 2;
      const boxH = fontSize + padY * 2;
      if (pendingCrop.width > boxW * 1.1 && pendingCrop.height > boxH * 1.2) {
        const bx = cmx - boxW / 2;
        const by = cy0 + 8 / zoom;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 1 / zoom;
        ctx.strokeRect(bx, by, boxW, boxH);
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(dimLabel, cmx, by + boxH / 2);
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

      // Live Pen Tool Rubber-Band Bezier Preview to Cursor + Close-Path Highlight
      if (activeTool === 'pen' && cursorDocRef.current && !isDrawingRef.current) {
        const last = penAnchors[penAnchors.length - 1];
        const curPt = cursorDocRef.current;
        const nearStart =
          penAnchors.length >= 3 && Math.hypot(curPt.x - penAnchors[0].x, curPt.y - penAnchors[0].y) <= 12 / Math.max(0.1, zoom);
        const dest = nearStart ? penAnchors[0] : curPt;
        ctx.save();
        ctx.strokeStyle = nearStart ? '#38bdf8' : 'rgba(49, 168, 255, 0.72)';
        ctx.setLineDash([4 / zoom, 3 / zoom]);
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.bezierCurveTo(
          last.cp2x ?? last.x,
          last.cp2y ?? last.y,
          nearStart ? penAnchors[0].cp1x ?? dest.x : dest.x,
          nearStart ? penAnchors[0].cp1y ?? dest.y : dest.y,
          dest.x,
          dest.y,
        );
        ctx.stroke();
        if (nearStart) {
          ctx.setLineDash([]);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2 / zoom;
          ctx.beginPath();
          ctx.arc(penAnchors[0].x, penAnchors[0].y, 8 / zoom, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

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

    // Live Vector Shape Drag Preview + Pixel Dimensions Readout
    if (previewShapeRef.current) {
      const s = previewShapeRef.current;
      ctx.save();
      ctx.strokeStyle = '#31A8FF';
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      if (s.kind === 'rect') {
        ctx.strokeRect(Math.min(s.x, s.x + s.width), Math.min(s.y, s.y + s.height), Math.abs(s.width), Math.abs(s.height));
      } else if (s.kind === 'polygon') {
        const sides = Math.max(3, s.sides || 6);
        const pcx = s.x + s.width / 2;
        const pcy = s.y + s.height / 2;
        const rx = Math.abs(s.width) / 2;
        const ry = Math.abs(s.height) / 2;
        ctx.beginPath();
        for (let i = 0; i < sides; i++) {
          const ang = -Math.PI / 2 + (i * Math.PI * 2) / sides;
          const px = pcx + Math.cos(ang) * rx;
          const py = pcy + Math.sin(ang) * ry;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      } else if (s.kind === 'ellipse' || s.kind === 'path') {
        ctx.beginPath();
        ctx.ellipse(s.x + s.width / 2, s.y + s.height / 2, Math.abs(s.width) / 2, Math.abs(s.height) / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (s.kind === 'line') {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x + s.width, s.y + s.height);
        ctx.stroke();
      }
      // Live dimensions / length readout near drag end
      ctx.setLineDash([]);
      const dimLabel =
        s.kind === 'line'
          ? `${Math.round(Math.hypot(s.width, s.height))} px · ${Math.round((Math.atan2(s.height, s.width) * 180) / Math.PI)}°`
          : `${Math.round(Math.abs(s.width))} × ${Math.round(Math.abs(s.height))} px`;
      const fs = Math.max(9.5, 11 / zoom);
      ctx.font = `600 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = ctx.measureText(dimLabel).width;
      const padX = 6 / zoom;
      const padY = 3 / zoom;
      const bx = s.x + s.width + 8 / zoom;
      const by = s.y + s.height + 8 / zoom;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(bx, by, tw + padX * 2, fs + padY * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(dimLabel, bx + padX, by + padY);
      ctx.restore();
    }

    // Live Photoshop Gradient Vector Drag Preview Line + Stops + Radial Radius Ring
    if (activeTool === 'gradient' && isDrawingRef.current && startPtRef.current && gradientDragEndRef.current) {
      const gs = startPtRef.current;
      const ge = gradientDragEndRef.current;
      const preset = GRADIENT_PRESETS.find((g) => g.id === gradientPresetId) || GRADIENT_PRESETS[0];
      const startColor = preset.id === 'fg-bg' ? fgColor : preset.stops[0]?.color || fgColor;
      const endColor = preset.id === 'fg-bg' ? bgColor : preset.stops[preset.stops.length - 1]?.color || bgColor;
      const dist = Math.hypot(ge.x - gs.x, ge.y - gs.y);
      const deg = Math.round((Math.atan2(ge.y - gs.y, ge.x - gs.x) * 180) / Math.PI);
      ctx.save();
      if (gradientRadial && dist > 4) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = 1.2 / zoom;
        ctx.setLineDash([5 / zoom, 4 / zoom]);
        ctx.beginPath();
        ctx.arc(gs.x, gs.y, dist, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.lineWidth = 3 / zoom;
      ctx.beginPath();
      ctx.moveTo(gs.x, gs.y);
      ctx.lineTo(ge.x, ge.y);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 / zoom;
      ctx.beginPath();
      ctx.moveTo(gs.x, gs.y);
      ctx.lineTo(ge.x, ge.y);
      ctx.stroke();
      const hr = 5.5 / zoom;
      for (const [hx, hy, col] of [
        [gs.x, gs.y, startColor],
        [ge.x, ge.y, endColor],
      ] as const) {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6 / zoom;
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      const gLabel = `${Math.round(dist)} px · ${deg}°`;
      const fs = Math.max(9.5, 11 / zoom);
      ctx.font = `600 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = ctx.measureText(gLabel).width;
      const px = 6 / zoom;
      const py = 3 / zoom;
      const bx = ge.x + 10 / zoom;
      const by = ge.y + 10 / zoom;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(bx, by, tw + px * 2, fs + py * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText(gLabel, bx + px, by + py);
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
      const hs = (isMobileLayout ? 8 : 5) / zoom;
      ctx.fillStyle = '#31A8FF';
      ctx.beginPath();
      ctx.arc(0, -h / 2 - stalk, hs, 0, Math.PI * 2);
      ctx.fill();
      // 4 Corner + 4 Edge-Midpoint scale handles (touch-friendly on mobile!)
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#31A8FF';
      for (const [hx, hy] of [
        [-w / 2, -h / 2],
        [w / 2, -h / 2],
        [-w / 2, h / 2],
        [w / 2, h / 2],
        [0, -h / 2],
        [0, h / 2],
        [-w / 2, 0],
        [w / 2, 0],
      ]) {
        ctx.fillRect(hx - hs, hy - hs, hs * 2, hs * 2);
        ctx.strokeRect(hx - hs, hy - hs, hs * 2, hs * 2);
      }
      ctx.restore();
    }

    // Clone Stamp source crosshair indicator (follows live offset while stroking!)
    if (activeTool === 'clone' && (cloneLiveReticleRef.current || cloneSourceRef.current)) {
      const s = cloneLiveReticleRef.current || cloneSourceRef.current!;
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
    if (smartGuidesRef.current.x !== null || smartGuidesRef.current.y !== null) {
      ctx.save();
      ctx.strokeStyle = '#ff2bd6';
      ctx.lineWidth = 1.2 / zoom;
      ctx.beginPath();
      if (smartGuidesRef.current.x !== null) {
        ctx.moveTo(smartGuidesRef.current.x, 0);
        ctx.lineTo(smartGuidesRef.current.x, docHeight);
      }
      if (smartGuidesRef.current.y !== null) {
        ctx.moveTo(0, smartGuidesRef.current.y);
        ctx.lineTo(docWidth, smartGuidesRef.current.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Ruler Measure Tool Vector Overlay
    if (measureLineRef.current) {
      const ml = measureLineRef.current;
      ctx.save();
      // Horizontal horizon reference dashed line
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1 / zoom;
      ctx.setLineDash([4 / zoom, 3 / zoom]);
      ctx.beginPath();
      ctx.moveTo(ml.x1, ml.y1);
      ctx.lineTo(ml.x2, ml.y1);
      ctx.stroke();
      ctx.setLineDash([]);
      // Main cyan ruler line
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3 / zoom;
      ctx.beginPath();
      ctx.moveTo(ml.x1, ml.y1);
      ctx.lineTo(ml.x2, ml.y2);
      ctx.stroke();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.6 / zoom;
      ctx.beginPath();
      ctx.moveTo(ml.x1, ml.y1);
      ctx.lineTo(ml.x2, ml.y2);
      ctx.stroke();
      // Endpoint crosshairs
      const cr = 5 / zoom;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4 / zoom;
      for (const [ex, ey] of [
        [ml.x1, ml.y1],
        [ml.x2, ml.y2],
      ]) {
        ctx.beginPath();
        ctx.moveTo(ex - cr, ey);
        ctx.lineTo(ex + cr, ey);
        ctx.moveTo(ex, ey - cr);
        ctx.lineTo(ex, ey + cr);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Live Photoshop Eyedropper Color Sampling Ring Loupe (Eyedropper tool OR Alt+Click/Drag quick sampler)
    if (eyedropperLiveRef.current) {
      const ed = eyedropperLiveRef.current;
      const outerR = 36 / zoom;
      const ringW = 9 / zoom;
      const midR = outerR - ringW / 2;
      ctx.save();
      // Outer dark halo
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = ringW + 3 / zoom;
      ctx.beginPath();
      ctx.arc(ed.docX, ed.docY, midR, 0, Math.PI * 2);
      ctx.stroke();
      // Top half: newly sampled color
      ctx.strokeStyle = ed.hex;
      ctx.lineWidth = ringW;
      ctx.beginPath();
      ctx.arc(ed.docX, ed.docY, midR, Math.PI, Math.PI * 2);
      ctx.stroke();
      // Bottom half: previous foreground color
      ctx.strokeStyle = ed.prevHex;
      ctx.lineWidth = ringW;
      ctx.beginPath();
      ctx.arc(ed.docX, ed.docY, midR, 0, Math.PI);
      ctx.stroke();
      // Crisp white inner/outer rims
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.lineWidth = 1.1 / zoom;
      ctx.beginPath();
      ctx.arc(ed.docX, ed.docY, outerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ed.docX, ed.docY, outerR - ringW, 0, Math.PI * 2);
      ctx.stroke();
      // Tiny center pixel crosshair
      const ch = 4 / zoom;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2 / zoom;
      ctx.beginPath();
      ctx.moveTo(ed.docX - ch, ed.docY);
      ctx.lineTo(ed.docX + ch, ed.docY);
      ctx.moveTo(ed.docX, ed.docY - ch);
      ctx.lineTo(ed.docX, ed.docY + ch);
      ctx.stroke();
      // Hex readout pill beneath ring
      const hexLabel = ed.hex.toUpperCase();
      const fs = Math.max(9.5, 11 / zoom);
      ctx.font = `600 ${fs}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      const tw = ctx.measureText(hexLabel).width;
      const px = 6 / zoom;
      const py = 3 / zoom;
      const bx = ed.docX - (tw + px * 2) / 2;
      const by = ed.docY + outerR + 6 / zoom;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(bx, by, tw + px * 2, fs + py * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(hexLabel, ed.docX, by + py);
      ctx.restore();
    }

    // Exact Brush-Shape & Tablet-Aware Cursor Overlay (single crisp stroke, zero dual crosshair)
    const cur = cursorDocRef.current;
    if (cur && !freeTransform && !spacePressed && !eyedropperLiveRef.current && isBrushCursorTool(activeTool)) {
      const geom = computeLiveBrushCursorGeometry(
        brush,
        hoverStylusRef.current,
        tabletSettings,
        cursorHeadingDegRef.current,
        activeTool,
      );
      drawBrushCursorOverlay(ctx, cur.x, cur.y, zoom, geom, cursorStyle, activeTool);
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

  const applyClipSelection = (ctx: CanvasRenderingContext2D, layerX = 0, layerY = 0) => {
    if (!selection || selection.type === 'mask') return;
    ctx.beginPath();
    if (selection.inverted) {
      ctx.rect(-layerX, -layerY, docWidth, docHeight);
    }
    if (selection.type === 'rect') {
      ctx.rect(selection.x - layerX, selection.y - layerY, selection.width, selection.height);
    } else if (selection.type === 'ellipse') {
      ctx.ellipse(
        selection.x - layerX + selection.width / 2,
        selection.y - layerY + selection.height / 2,
        Math.abs(selection.width) / 2,
        Math.abs(selection.height) / 2,
        0,
        0,
        Math.PI * 2,
      );
    } else if (selection.type === 'lasso' && selection.points && selection.points.length > 2) {
      ctx.moveTo(selection.points[0].x - layerX, selection.points[0].y - layerY);
      for (let i = 1; i < selection.points.length; i++) {
        ctx.lineTo(selection.points[i].x - layerX, selection.points[i].y - layerY);
      }
      ctx.closePath();
    }
    if (selection.inverted) {
      ctx.clip('evenodd');
    } else {
      ctx.clip();
    }
  };

  /**
   * Applies pixel-mask selection clipping to a target canvas after mutating a stroke/fill
   * by blending the mutated canvas through the pixel mask over the pre-mutation backup.
   */
  const flushPixelMaskSelectionOnLayer = (
    targetCanvas: HTMLCanvasElement,
    layerX: number,
    layerY: number,
  ) => {
    const maskCanvas = selectionMaskCanvasRef.current;
    const backup = maskedStrokeBackupRef.current;
    const work = maskedStrokeWorkRef.current;
    if (!maskCanvas || !backup || !work) return;
    const wCtx = work.getContext('2d');
    const tCtx = targetCanvas.getContext('2d');
    if (!wCtx || !tCtx) return;

    // 1) Mask the mutated result with the pixel selection matte
    wCtx.save();
    wCtx.globalCompositeOperation = 'source-over';
    wCtx.clearRect(0, 0, work.width, work.height);
    wCtx.drawImage(targetCanvas, 0, 0);
    wCtx.globalCompositeOperation = 'destination-in';
    wCtx.drawImage(maskCanvas, -layerX, -layerY);
    wCtx.restore();

    // 2) Cut out the selected area from the backup, then draw the masked mutation over it
    tCtx.save();
    tCtx.globalCompositeOperation = 'source-over';
    tCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
    tCtx.drawImage(backup, 0, 0);
    tCtx.globalCompositeOperation = 'destination-out';
    tCtx.drawImage(maskCanvas, -layerX, -layerY);
    tCtx.globalCompositeOperation = 'source-over';
    tCtx.drawImage(work, 0, 0);
    tCtx.restore();
  };

  const drawSoftCloneDab = (
    ctx: CanvasRenderingContext2D,
    srcCanvas: HTMLCanvasElement,
    srcX: number,
    srcY: number,
    dstX: number,
    dstY: number,
    size: number,
    hardness: number,
    opacity: number,
    alphaLock: boolean,
  ) => {
    const r = Math.max(2, size / 2);
    const dim = Math.ceil(r * 2);
    if (!cloneDabScratchRef.current) {
      cloneDabScratchRef.current = document.createElement('canvas');
    }
    const scratch = cloneDabScratchRef.current;
    if (scratch.width < dim || scratch.height < dim) {
      scratch.width = Math.max(scratch.width, dim);
      scratch.height = Math.max(scratch.height, dim);
    }
    const pCtx = scratch.getContext('2d');
    if (!pCtx) return;

    const innerStop = Math.max(0.05, Math.min(0.95, hardness / 100));
    pCtx.save();
    pCtx.clearRect(0, 0, dim, dim);
    pCtx.globalCompositeOperation = 'source-over';
    pCtx.drawImage(srcCanvas, srcX - r, srcY - r, dim, dim, 0, 0, dim, dim);
    pCtx.globalCompositeOperation = 'destination-in';
    const grad = pCtx.createRadialGradient(r, r, r * innerStop, r, r, r);
    grad.addColorStop(0, `rgba(0,0,0,${Math.max(0.05, Math.min(1, opacity / 100))})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    pCtx.fillStyle = grad;
    pCtx.fillRect(0, 0, dim, dim);
    pCtx.restore();

    ctx.save();
    ctx.globalCompositeOperation = alphaLock ? 'source-atop' : 'source-over';
    ctx.drawImage(scratch, 0, 0, dim, dim, dstX - r, dstY - r, dim, dim);
    ctx.restore();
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
        const lines = l.textData.content.split('\n');
        const maxLen = Math.max(4, ...lines.map((s) => s.length));
        const approxW = Math.max(80, maxLen * l.textData.fontSize * 0.65);
        const approxH = Math.max(
          l.textData.fontSize * 1.4,
          lines.length * l.textData.fontSize * (l.textData.lineHeight || 1.25),
        );
        const minX =
          l.textData.align === 'center' ? tx - approxW / 2 : l.textData.align === 'right' ? tx - approxW : tx;
        const maxX = minX + approxW;
        if (pt.x >= minX - 14 && pt.x <= maxX + 14 && pt.y >= ty - 14 && pt.y <= ty + approxH + 14) {
          return l;
        }
      } else if (l.type === 'vector' && l.vectorShapes) {
        if (l.vectorShapes.some((s) => hitTestVectorShape(s, pt.x - l.x, pt.y - l.y, 12))) {
          return l;
        }
      } else if (l.type === 'raster') {
        const lx = Math.floor(pt.x - l.x);
        const ly = Math.floor(pt.y - l.y);
        if (lx >= 0 && ly >= 0 && lx < l.canvas.width && ly < l.canvas.height) {
          const ctx = l.canvas.getContext('2d');
          if (ctx && ctx.getImageData(lx, ly, 1, 1).data[3] > 16) return l;
        }
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore right-click here; handled by onContextMenu
    if (e.button === 2) return;

    // Multi-Touch Gesture Engine: 2-finger pinch-zoom/pan (or 2-finger Free Transform scale+rotate!), 2-finger tap Undo, 3-finger tap Redo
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
        ftDragRef.current = null;
        if (count === 2) {
          const pts = Array.from(activeTouchesRef.current.values());
          const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
          const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
          pinchStateRef.current = {
            startDist: dist,
            startAngle: angle,
            startZoom: zoom,
            startCenter: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
            startPan: { ...pan },
            ftInit: freeTransform ? { ...freeTransform } : undefined,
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
    cursorDocRef.current = pt;
    if (pt.x < -250 || pt.y < -250 || pt.x > docWidth + 250 || pt.y > docHeight + 250) return;

    // Free Transform interaction takes priority while active (rotated local-space hit testing for 8 handles + rotate knob!)
    if (freeTransform) {
      const w = freeTransform.width * freeTransform.scaleX;
      const h = freeTransform.height * freeTransform.scaleY;
      const cx = freeTransform.x + w / 2;
      const cy = freeTransform.y + h / 2;
      const rad = (-freeTransform.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const relX = pt.x - cx;
      const relY = pt.y - cy;
      const lx = relX * cos - relY * sin;
      const ly = relX * sin + relY * cos;

      const hitTol = (isMobileLayout ? 24 : 16) / Math.max(0.1, zoom);
      const rotY = -h / 2 - (isMobileLayout ? 30 : 24) / Math.max(0.1, zoom);
      let mode:
        | 'move'
        | 'scale-tl'
        | 'scale-tr'
        | 'scale-bl'
        | 'scale-br'
        | 'scale-t'
        | 'scale-b'
        | 'scale-l'
        | 'scale-r'
        | 'rotate' = 'move';
      if (Math.hypot(lx, ly - rotY) <= hitTol) mode = 'rotate';
      else if (Math.hypot(lx + w / 2, ly + h / 2) <= hitTol) mode = 'scale-tl';
      else if (Math.hypot(lx - w / 2, ly + h / 2) <= hitTol) mode = 'scale-tr';
      else if (Math.hypot(lx + w / 2, ly - h / 2) <= hitTol) mode = 'scale-bl';
      else if (Math.hypot(lx - w / 2, ly - h / 2) <= hitTol) mode = 'scale-br';
      else if (Math.hypot(lx, ly + h / 2) <= hitTol) mode = 'scale-t';
      else if (Math.hypot(lx, ly - h / 2) <= hitTol) mode = 'scale-b';
      else if (Math.hypot(lx + w / 2, ly) <= hitTol) mode = 'scale-l';
      else if (Math.hypot(lx - w / 2, ly) <= hitTol) mode = 'scale-r';

      ftDragRef.current = { mode, startDoc: pt, init: { ...freeTransform } };
      isDrawingRef.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    // Clicking anywhere on canvas while direct on-page typing is active commits the text cleanly!
    if (inlineTextPromptRef.current) {
      commitInlineText(inlineTextPromptRef.current);
      if (activeTool === 'text') {
        return;
      }
    }

    if (activeTool === 'zoom') {
      zoomScrubRef.current = { startClientX: e.clientX, startZoom: zoom, moved: false };
      isDrawingRef.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    const canQuickAltSample =
      e.altKey &&
      (activeTool === 'brush' ||
        activeTool === 'pencil' ||
        activeTool === 'eraser' ||
        activeTool === 'bucket' ||
        activeTool === 'gradient' ||
        activeTool === 'smudge' ||
        activeTool === 'blur-tool' ||
        activeTool === 'sharpen-tool' ||
        activeTool === 'dodge' ||
        activeTool === 'burn' ||
        activeTool === 'sponge' ||
        activeTool === 'healing');

    if (activeTool === 'measure') {
      const nextLine = { x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
      measureLineRef.current = nextLine;
      setMeasureLine(nextLine);
      isDrawingRef.current = true;
      scheduleOverlayRender();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'eyedropper' || canQuickAltSample) {
      const ctx = displayCanvasRef.current?.getContext('2d');
      if (ctx) {
        const sx = Math.max(0, Math.min(docWidth - 1, Math.floor(pt.x)));
        const sy = Math.max(0, Math.min(docHeight - 1, Math.floor(pt.y)));
        const pixel = ctx.getImageData(sx, sy, 1, 1).data;
        const hex = rgbToHex(pixel[0], pixel[1], pixel[2]);
        eyedropperLiveRef.current = {
          docX: pt.x,
          docY: pt.y,
          hex,
          prevHex: fgColor,
          quickAlt: canQuickAltSample,
        };
        onSyncTextStyle?.({}, hex);
        isDrawingRef.current = true;
        scheduleOverlayRender();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }
      return;
    }

    if (activeTool === 'text') {
      // Edit existing text layer directly on the page if clicking on one!
      const hitLayer = findLayerAtPoint(pt);
      if (hitLayer && hitLayer.type === 'text' && hitLayer.textData && onUpdateExistingTextLayer) {
        onSelectLayer(hitLayer.id);
        onSyncTextStyle?.(
          {
            fontFamily: hitLayer.textData.fontFamily,
            fontSize: hitLayer.textData.fontSize,
            fontWeight: hitLayer.textData.fontWeight,
            fontStyle: hitLayer.textData.fontStyle,
            align: hitLayer.textData.align,
            letterSpacing: hitLayer.textData.letterSpacing ?? 0,
            lineHeight: hitLayer.textData.lineHeight ?? 1.25,
          },
          hitLayer.textData.color,
        );
        setInlineTextPrompt({
          x: Math.round(hitLayer.x + hitLayer.textData.x),
          y: Math.round(hitLayer.y + hitLayer.textData.y),
          value: hitLayer.textData.content,
          editingLayerId: hitLayer.id,
        });
      } else {
        setInlineTextPrompt({ x: Math.round(pt.x), y: Math.round(pt.y), value: '' });
      }
      window.setTimeout(() => {
        liveTextAreaRef.current?.focus();
      }, 10);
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
      // Close Bezier path cleanly when clicking on the first anchor!
      if (
        penAnchors.length >= 3 &&
        Math.hypot(pt.x - penAnchors[0].x, pt.y - penAnchors[0].y) <= 12 / Math.max(0.1, zoom) &&
        onCommitPenPath
      ) {
        onCommitPenPath();
        return;
      }
      const nextAnchors = [...penAnchors, { x: pt.x, y: pt.y }];
      onPenAnchorsChange(nextAnchors);
      isDrawingRef.current = true;
      startPtRef.current = pt;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'move') {
      // Allow grabbing an existing cyan ruler guide to reposition or drag off canvas to delete (unless locked)
      if (showGuides && !lockGuides && guides.length > 0) {
        const gTol = 7 / Math.max(0.1, zoom);
        const hitGuide = guides.find((g) =>
          g.axis === 'h' ? Math.abs(pt.y - g.pos) <= gTol : Math.abs(pt.x - g.pos) <= gTol,
        );
        if (hitGuide) {
          draggingGuideRef.current = { id: hitGuide.id, axis: hitGuide.axis, pos: hitGuide.pos };
          isDrawingRef.current = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          scheduleOverlayRender();
          return;
        }
      }
      let targetLayer = activeLayer;
      if (autoSelectLayer) {
        const hit = findLayerAtPoint(pt);
        if (hit) {
          targetLayer = hit;
          if (hit.id !== activeLayerId) onSelectLayer(hit.id);
        }
      }
      if (!targetLayer || targetLayer.locked) return;
      if (targetLayer.positionLocked) {
        onNotify(`"${targetLayer.name}" position is locked`);
        return;
      }
      // Photoshop Alt+Drag duplicates the layer in place and drags the copy!
      if (e.altKey && onDuplicateLayerInPlace) {
        const dup = onDuplicateLayerInPlace(targetLayer.id);
        if (dup) targetLayer = dup;
      }
      // Compute tight opaque content bounds once at drag start so smart guides snap real artwork edges!
      let bounds = { minX: 0, minY: 0, maxX: targetLayer.width, maxY: targetLayer.height };
      if (targetLayer.type === 'raster') {
        const rctx = targetLayer.canvas.getContext('2d', { willReadFrequently: true });
        if (rctx) {
          const img = rctx.getImageData(0, 0, targetLayer.canvas.width, targetLayer.canvas.height);
          const tight = findOpaqueContentBounds(img.data, img.width, img.height);
          if (tight) {
            bounds = tight;
          }
        }
      } else if (targetLayer.type === 'text' && targetLayer.textData) {
        const lines = targetLayer.textData.content.split('\n');
        const maxLen = Math.max(2, ...lines.map((s) => s.length));
        const approxW = Math.max(40, maxLen * targetLayer.textData.fontSize * 0.6);
        const approxH = Math.max(
          targetLayer.textData.fontSize * 1.25,
          lines.length * targetLayer.textData.fontSize * targetLayer.textData.lineHeight,
        );
        bounds = {
          minX: targetLayer.textData.x,
          minY: targetLayer.textData.y,
          maxX: targetLayer.textData.x + approxW,
          maxY: targetLayer.textData.y + approxH,
        };
      } else if (targetLayer.type === 'vector' && targetLayer.vectorShapes && targetLayer.vectorShapes.length > 0) {
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const s of targetLayer.vectorShapes) {
          if (s.anchors && s.anchors.length > 0) {
            for (const a of s.anchors) {
              minX = Math.min(minX, a.x);
              minY = Math.min(minY, a.y);
              maxX = Math.max(maxX, a.x);
              maxY = Math.max(maxY, a.y);
            }
          } else {
            minX = Math.min(minX, s.x, s.x + s.width);
            minY = Math.min(minY, s.y, s.y + s.height);
            maxX = Math.max(maxX, s.x, s.x + s.width);
            maxY = Math.max(maxY, s.y, s.y + s.height);
          }
        }
        if (isFinite(minX)) {
          bounds = { minX, minY, maxX, maxY };
        }
      }
      moveStartRef.current = {
        layerId: targetLayer.id,
        layerX: targetLayer.x,
        layerY: targetLayer.y,
        docX: pt.x,
        docY: pt.y,
        bounds,
      };
      isDrawingRef.current = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'crop') {
      isDrawingRef.current = true;
      startPtRef.current = pt;
      if (pendingCrop) {
        const hitTol = (isMobileLayout ? 22 : 14) / Math.max(0.1, zoom);
        const { x, y, width: w, height: h } = pendingCrop;
        let mode: 'new' | 'move' | 'tl' | 'tr' | 'bl' | 'br' | 't' | 'b' | 'l' | 'r' = 'new';
        if (Math.hypot(pt.x - x, pt.y - y) <= hitTol) mode = 'tl';
        else if (Math.hypot(pt.x - (x + w), pt.y - y) <= hitTol) mode = 'tr';
        else if (Math.hypot(pt.x - x, pt.y - (y + h)) <= hitTol) mode = 'bl';
        else if (Math.hypot(pt.x - (x + w), pt.y - (y + h)) <= hitTol) mode = 'br';
        else if (Math.hypot(pt.x - (x + w / 2), pt.y - y) <= hitTol) mode = 't';
        else if (Math.hypot(pt.x - (x + w / 2), pt.y - (y + h)) <= hitTol) mode = 'b';
        else if (Math.hypot(pt.x - x, pt.y - (y + h / 2)) <= hitTol) mode = 'l';
        else if (Math.hypot(pt.x - (x + w), pt.y - (y + h / 2)) <= hitTol) mode = 'r';
        else if (pt.x >= x && pt.x <= x + w && pt.y >= y && pt.y <= y + h) mode = 'move';
        cropDragRef.current = { mode, startDoc: pt, init: { ...pendingCrop } };
      } else {
        cropDragRef.current = {
          mode: 'new',
          startDoc: pt,
          init: { x: Math.round(pt.x), y: Math.round(pt.y), width: 8, height: 8 },
        };
      }
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') {
      isDrawingRef.current = true;
      startPtRef.current = pt;
      draftSelectionRef.current = {
        type: activeTool === 'marquee-rect' ? 'rect' : 'ellipse',
        x: pt.x,
        y: pt.y,
        width: 1,
        height: 1,
      };
      scheduleOverlayRender();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'lasso') {
      isDrawingRef.current = true;
      lassoPointsRef.current = [pt];
      draftSelectionRef.current = {
        type: 'lasso',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        points: [pt],
      };
      scheduleOverlayRender();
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
      const ctx = srcCanvas?.getContext('2d');
      if (!ctx || !srcCanvas) return;
      // Align RGBA buffer to document coordinates so pixel mask always matches docWidth x docHeight
      let docRgba: Uint8ClampedArray;
      if (
        srcCanvas.width === docWidth &&
        srcCanvas.height === docHeight &&
        (sampleAllLayers || (activeLayer?.x === 0 && activeLayer?.y === 0))
      ) {
        docRgba = ctx.getImageData(0, 0, docWidth, docHeight).data;
      } else {
        const tmp = document.createElement('canvas');
        tmp.width = docWidth;
        tmp.height = docHeight;
        const tctx = tmp.getContext('2d');
        if (!tctx) return;
        const ox = !sampleAllLayers && activeLayer?.type === 'raster' ? activeLayer.x : 0;
        const oy = !sampleAllLayers && activeLayer?.type === 'raster' ? activeLayer.y : 0;
        tctx.drawImage(srcCanvas, ox, oy);
        docRgba = tctx.getImageData(0, 0, docWidth, docHeight).data;
      }
      const { selection: sel } = createMagicWandMaskSelection(
        docRgba,
        docWidth,
        docHeight,
        pt.x,
        pt.y,
        tolerance,
        true,
      );
      if (sel) {
        onSelectionChange(sel);
        onNotify(`Magic Wand selected ${sel.width}×${sel.height}px exact pixel contour`);
      } else {
        onNotify('No matching pixels found at cursor');
      }
      return;
    }

    if (activeTool === 'quick-select') {
      const srcCanvas = sampleAllLayers
        ? displayCanvasRef.current
        : activeLayer?.type === 'raster'
          ? activeLayer.canvas
          : displayCanvasRef.current;
      const ctx = srcCanvas?.getContext('2d');
      if (!ctx || !srcCanvas) return;
      // Read full document RGBA once at pointerdown so dragging Quick Select stays silky smooth
      let docRgba: Uint8ClampedArray;
      if (srcCanvas.width === docWidth && srcCanvas.height === docHeight && (sampleAllLayers || (activeLayer?.x === 0 && activeLayer?.y === 0))) {
        docRgba = ctx.getImageData(0, 0, docWidth, docHeight).data;
      } else {
        const tmp = document.createElement('canvas');
        tmp.width = docWidth;
        tmp.height = docHeight;
        const tctx = tmp.getContext('2d');
        if (!tctx) return;
        const ox = !sampleAllLayers && activeLayer?.type === 'raster' ? activeLayer.x : 0;
        const oy = !sampleAllLayers && activeLayer?.type === 'raster' ? activeLayer.y : 0;
        tctx.drawImage(srcCanvas, ox, oy);
        docRgba = tctx.getImageData(0, 0, docWidth, docHeight).data;
      }
      quickSelectSourceRef.current = docRgba;
      const existingMask = selection?.type === 'mask' && selection.mask && selection.maskWidth === docWidth && selection.maskHeight === docHeight
        ? new Uint8Array(selection.mask)
        : null;
      const qsMode: 'add' | 'subtract' = e.altKey ? 'subtract' : quickSelectMode;
      const { selection: nextSel } = applyQuickSelectBrushDab({
        existingMask,
        rgba: docRgba,
        width: docWidth,
        height: docHeight,
        cx: pt.x,
        cy: pt.y,
        brushRadius: Math.max(8, brush.size / 2),
        tolerance,
        mode: qsMode,
      });
      draftSelectionRef.current = nextSel;
      if (nextSel?.mask) {
        selectionEdgePtsRef.current = extractMaskBoundaryPoints(nextSel.mask, docWidth, docHeight, {
          x: nextSel.x,
          y: nextSel.y,
          width: nextSel.width,
          height: nextSel.height,
        });
      } else {
        selectionEdgePtsRef.current = null;
      }
      quickSelectLastMsRef.current = performance.now();
      isDrawingRef.current = true;
      scheduleOverlayRender();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'bucket') {
      if (!activeLayer || activeLayer.locked || activeLayer.type !== 'raster') {
        onNotify('Select an unlocked Raster layer to use Paint Bucket');
        return;
      }
      const ctx = activeLayer.canvas.getContext('2d');
      if (!ctx) return;
      const rgb = hexToRgb(fgColor);
      const lw = activeLayer.canvas.width;
      const lh = activeLayer.canvas.height;
      const fillCanvas = document.createElement('canvas');
      fillCanvas.width = lw;
      fillCanvas.height = lh;
      const fctx = fillCanvas.getContext('2d');
      if (!fctx) return;

      let filled = false;
      if (sampleAllLayers && displayCanvasRef.current) {
        const compCtx = displayCanvasRef.current.getContext('2d');
        if (!compCtx) return;
        const compData = new Uint8ClampedArray(compCtx.getImageData(0, 0, docWidth, docHeight).data);
        const seedX = Math.max(0, Math.min(docWidth - 1, Math.floor(pt.x)));
        const seedY = Math.max(0, Math.min(docHeight - 1, Math.floor(pt.y)));
        const seedIdx = (seedY * docWidth + seedX) * 4;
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
        const hasPixelMask = Boolean(selectionMaskCanvasRef.current);
        if (hasPixelMask) {
          maskedStrokeBackupRef.current = cloneCanvas(activeLayer.canvas);
          if (!maskedStrokeWorkRef.current || maskedStrokeWorkRef.current.width !== lw || maskedStrokeWorkRef.current.height !== lh) {
            const wc = document.createElement('canvas');
            wc.width = lw;
            wc.height = lh;
            maskedStrokeWorkRef.current = wc;
          }
        }
        ctx.save();
        applyClipSelection(ctx, activeLayer.x, activeLayer.y);
        if (activeLayer.alphaLock) {
          ctx.globalCompositeOperation = 'source-atop';
        }
        ctx.drawImage(fillCanvas, 0, 0);
        ctx.restore();
        if (hasPixelMask) {
          flushPixelMaskSelectionOnLayer(activeLayer.canvas, activeLayer.x, activeLayer.y);
          maskedStrokeBackupRef.current = null;
        }
        presentFrame();
        onCommitRasterMutation('Paint Bucket Fill');
      }
      return;
    }

    if (activeTool === 'gradient') {
      if (!activeLayer || activeLayer.locked || activeLayer.type !== 'raster') {
        onNotify('Select an unlocked Raster layer to apply a Gradient');
        return;
      }
      isDrawingRef.current = true;
      startPtRef.current = pt;
      gradientDragEndRef.current = pt;
      scheduleOverlayRender();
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

    // Clone Stamp source picker with Alt+Click OR mobile/desktop Pick Source toggle
    if (activeTool === 'clone' && (e.altKey || clonePickMode)) {
      cloneSourceRef.current = pt;
      cloneLiveReticleRef.current = null;
      onCloneSourcePicked?.();
      onNotify(`Clone source set at (${Math.round(pt.x)}, ${Math.round(pt.y)})`);
      scheduleOverlayRender();
      return;
    }
    if (activeTool === 'clone' && !cloneSourceRef.current) {
      onNotify(isMobileLayout ? 'Tap "Pick Source" first to set Clone Stamp origin' : 'Alt+Click on the canvas first to define the Clone Stamp source');
      return;
    }

    // Raster Brush / Pencil / Eraser / Dodge / Burn / Healing / Clone / Blur / Sharpen / Smudge / Sponge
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

    // Compute adaptive mobile/desktop 60fps performance budget once at stroke start
    const mode = editingMask
      ? fgColor.toLowerCase() === '#000000' || dyn.isEraserEnd
        ? 'eraser'
        : 'brush'
      : resolveBrushMode(dyn.isEraserEnd);
    const isHeavyPhysics =
      !editingMask &&
      activeTool !== 'clone' &&
      (mode === 'smudge' ||
        mode === 'blur' ||
        (mode === 'brush' &&
          ((brush.wetness || 0) > 0 ||
            (brush.autoMixOnHold || 0) > 0 ||
            Boolean(brush.pigmentMix) ||
            (brush.impastoDepth || 0) > 0)));
    activePerfBudgetRef.current = computeAdaptivePerformanceBudget({
      isMobile: isMobileLayout,
      performanceMode: mobilePerformanceMode,
      docWidth,
      docHeight,
      brushSize: brush.size,
      isHeavyPhysics,
      recentFrameMs: lastCompositeMsRef.current,
    });

    isDrawingRef.current = true;
    const strokeStartMs = performance.now();
    // Pre-capture RGBA sample buffer ONCE at stroke start for wet/mixer/impasto/smudge brushes (ZERO per-dab GPU stalls!)
    strokeSampleBufRef.current = isHeavyPhysics
      ? captureStrokeSampleBuffer(targetCanvas, displayCanvasRef.current, activeLayer.x, activeLayer.y)
      : undefined;
    wetReservoirRef.current = createWetMixReservoir(strokeStartMs, strokeSampleBufRef.current ?? null);
    const localPt = { x: pt.x - activeLayer.x, y: pt.y - activeLayer.y };
    lastPtRef.current = localPt;
    lastMoveTimeRef.current = strokeStartMs;
    lastPressureRef.current = dyn.normalizedPressure;
    smoothPtRef.current = localPt;
    startPtRef.current = localPt;
    strokePointsRef.current = [localPt];
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);

    // Prepare pixel-mask backup if a pixel-mask or feathered selection is active
    const hasPixelMask = Boolean(selectionMaskCanvasRef.current);
    if (hasPixelMask) {
      maskedStrokeBackupRef.current = cloneCanvas(targetCanvas);
      if (
        !maskedStrokeWorkRef.current ||
        maskedStrokeWorkRef.current.width !== targetCanvas.width ||
        maskedStrokeWorkRef.current.height !== targetCanvas.height
      ) {
        const wc = document.createElement('canvas');
        wc.width = targetCanvas.width;
        wc.height = targetCanvas.height;
        maskedStrokeWorkRef.current = wc;
      }
    } else {
      maskedStrokeBackupRef.current = null;
    }

    // Snapshot clean canvas for Clone Stamp so strokes don't recursively smear over themselves
    if (activeTool === 'clone' && displayCanvasRef.current) {
      cloneSnapshotRef.current = cloneCanvas(displayCanvasRef.current);
      cloneLiveReticleRef.current = cloneSourceRef.current ? { ...cloneSourceRef.current } : null;
    } else {
      cloneSnapshotRef.current = null;
      cloneLiveReticleRef.current = null;
    }

    const ctx = targetCanvas.getContext('2d');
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
      applyClipSelection(ctx, activeLayer.x, activeLayer.y);
      const useAlphaLock = !editingMask && Boolean(activeLayer.alphaLock);
      if (useAlphaLock && activeTool !== 'clone') {
        ctx.globalCompositeOperation = 'source-atop';
      }
      if (activeTool === 'clone' && cloneSourceRef.current && cloneSnapshotRef.current) {
        const src = cloneSourceRef.current;
        drawSoftCloneDab(
          ctx,
          cloneSnapshotRef.current,
          src.x,
          src.y,
          localPt.x,
          localPt.y,
          effectiveBrush.size,
          effectiveBrush.hardness,
          effectiveBrush.opacity,
          useAlphaLock,
        );
      } else {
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
              performanceBudget: activePerfBudgetRef.current,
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
              performanceBudget: activePerfBudgetRef.current,
              nowMs: strokeStartMs,
            });
          }
        }
      }
      ctx.restore();
      if (hasPixelMask) {
        flushPixelMaskSelectionOnLayer(targetCanvas, activeLayer.x, activeLayer.y);
      }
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
        const angle = (Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x) * 180) / Math.PI;
        const center = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const scaleRatio = dist / Math.max(10, pinchStateRef.current.startDist);
        const panDx = center.x - pinchStateRef.current.startCenter.x;
        const panDy = center.y - pinchStateRef.current.startCenter.y;
        const dAngle = angle - pinchStateRef.current.startAngle;
        if (Math.abs(dist - pinchStateRef.current.startDist) > 10 || Math.hypot(panDx, panDy) > 10 || Math.abs(dAngle) > 4) {
          multiTouchTapRef.current.moved = true;
        }
        // In Photoshop Mobile Free Transform mode, 2 fingers pinch-scale, twist-rotate, and move the layer!
        if (freeTransform && pinchStateRef.current.ftInit) {
          const init = pinchStateRef.current.ftInit;
          const nextScaleX = Math.max(0.08, Math.min(8, Number((init.scaleX * scaleRatio).toFixed(3))));
          const nextScaleY = Math.max(0.08, Math.min(8, Number((init.scaleY * scaleRatio).toFixed(3))));
          const oldCx = init.x + (init.width * init.scaleX) / 2;
          const oldCy = init.y + (init.height * init.scaleY) / 2;
          const newCx = oldCx + panDx / Math.max(0.1, zoom);
          const newCy = oldCy + panDy / Math.max(0.1, zoom);
          onChangeFreeTransform({
            scaleX: nextScaleX,
            scaleY: nextScaleY,
            rotationDeg: Math.round(init.rotationDeg + dAngle),
            x: Math.round(newCx - (init.width * nextScaleX) / 2),
            y: Math.round(newCy - (init.height * nextScaleY) / 2),
          });
          return;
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
    // Zero-React-re-render cursor tracking! Updates DOM readout & rAF overlay directly
    cursorDocRef.current = pt;
    if (coordReadoutRef.current) {
      coordReadoutRef.current.textContent = `X: ${Math.round(pt.x)}  Y: ${Math.round(pt.y)}`;
    }
    const nowSample = performance.now();
    if (
      !isDrawingRef.current &&
      nowSample - lastColorSampleMsRef.current >= 55 &&
      pt.x >= 0 &&
      pt.y >= 0 &&
      pt.x < docWidth &&
      pt.y < docHeight &&
      displayCanvasRef.current &&
      colorReadoutRef.current
    ) {
      lastColorSampleMsRef.current = nowSample;
      const dCtx = displayCanvasRef.current.getContext('2d');
      if (dCtx) {
        const px = dCtx.getImageData(Math.floor(pt.x), Math.floor(pt.y), 1, 1).data;
        const hex = rgbToHex(px[0], px[1], px[2]).toUpperCase();
        colorReadoutRef.current.textContent = `${hex} · RGB(${px[0]},${px[1]},${px[2]})`;
        if (colorSwatchRef.current) {
          colorSwatchRef.current.style.backgroundColor = `rgba(${px[0]},${px[1]},${px[2]},${(px[3] / 255).toFixed(2)})`;
        }
      }
    }
    scheduleOverlayRender();
    onCursorMove(pt.x, pt.y);

    if (!isDrawingRef.current) return;

    if (activeTool === 'measure' && measureLineRef.current) {
      const next = { ...measureLineRef.current, x2: pt.x, y2: pt.y };
      measureLineRef.current = next;
      setMeasureLine(next);
      scheduleOverlayRender();
      return;
    }

    // Photoshop Scrubby Zoom (drag right to zoom in, left to zoom out)
    if (zoomScrubRef.current) {
      const dx = e.clientX - zoomScrubRef.current.startClientX;
      if (Math.abs(dx) > 4) {
        zoomScrubRef.current.moved = true;
        const factor = Math.pow(2, dx / 180);
        const nextZ = Math.max(0.1, Math.min(8, Number((zoomScrubRef.current.startZoom * factor).toFixed(2))));
        onChangeZoom(nextZ);
      }
      return;
    }

    // Live Eyedropper / Alt+Drag Quick Color Sampling Ring Loupe
    if (eyedropperLiveRef.current) {
      const ctx = displayCanvasRef.current?.getContext('2d');
      if (ctx) {
        const sx = Math.max(0, Math.min(docWidth - 1, Math.floor(pt.x)));
        const sy = Math.max(0, Math.min(docHeight - 1, Math.floor(pt.y)));
        const pixel = ctx.getImageData(sx, sy, 1, 1).data;
        const hex = rgbToHex(pixel[0], pixel[1], pixel[2]);
        eyedropperLiveRef.current = {
          ...eyedropperLiveRef.current,
          docX: pt.x,
          docY: pt.y,
          hex,
        };
        onSyncTextStyle?.({}, hex);
        scheduleOverlayRender();
      }
      return;
    }

    // Free Transform handle drag (supports 4 corners + 4 edge midpoints + Shift aspect lock + opposite-corner anchoring!)
    if (freeTransform && ftDragRef.current) {
      const drag = ftDragRef.current;
      const init = drag.init;
      const dx = pt.x - drag.startDoc.x;
      const dy = pt.y - drag.startDoc.y;
      if (drag.mode === 'move') {
        onChangeFreeTransform({ x: Math.round(init.x + dx), y: Math.round(init.y + dy) });
      } else if (drag.mode === 'rotate') {
        const cx = init.x + (init.width * init.scaleX) / 2;
        const cy = init.y + (init.height * init.scaleY) / 2;
        let angle = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI + 90;
        if (e.shiftKey) angle = Math.round(angle / 15) * 15;
        onChangeFreeTransform({ rotationDeg: Math.round(angle) });
      } else {
        // Project drag delta into the transform box's rotated local frame
        const rad = (-init.rotationDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const ldx = dx * cos - dy * sin;
        const ldy = dx * sin + dy * cos;

        const baseW = Math.max(20, init.width);
        const baseH = Math.max(20, init.height);
        let nextScaleX = init.scaleX;
        let nextScaleY = init.scaleY;
        const isLeft = drag.mode === 'scale-tl' || drag.mode === 'scale-bl' || drag.mode === 'scale-l';
        const isRight = drag.mode === 'scale-tr' || drag.mode === 'scale-br' || drag.mode === 'scale-r';
        const isTop = drag.mode === 'scale-tl' || drag.mode === 'scale-tr' || drag.mode === 'scale-t';
        const isBottom = drag.mode === 'scale-bl' || drag.mode === 'scale-br' || drag.mode === 'scale-b';

        if (isLeft) nextScaleX = Math.max(0.05, init.scaleX - ldx / baseW);
        else if (isRight) nextScaleX = Math.max(0.05, init.scaleX + ldx / baseW);

        if (isTop) nextScaleY = Math.max(0.05, init.scaleY - ldy / baseH);
        else if (isBottom) nextScaleY = Math.max(0.05, init.scaleY + ldy / baseH);

        // Shift key locks aspect ratio on corner drags
        if (e.shiftKey && (isLeft || isRight) && (isTop || isBottom)) {
          const ratioX = nextScaleX / Math.max(0.01, init.scaleX);
          const ratioY = nextScaleY / Math.max(0.01, init.scaleY);
          const uniform = Math.abs(ratioX - 1) > Math.abs(ratioY - 1) ? ratioX : ratioY;
          nextScaleX = Math.max(0.05, init.scaleX * uniform);
          nextScaleY = Math.max(0.05, init.scaleY * uniform);
        }

        // Keep opposite edge/corner anchored
        const dw = (nextScaleX - init.scaleX) * init.width;
        const dh = (nextScaleY - init.scaleY) * init.height;
        const shiftX = isLeft ? -dw : 0;
        const shiftY = isTop ? -dh : 0;
        onChangeFreeTransform({
          x: Math.round(init.x + shiftX),
          y: Math.round(init.y + shiftY),
          scaleX: Number(nextScaleX.toFixed(3)),
          scaleY: Number(nextScaleY.toFixed(3)),
        });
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

    if (draggingGuideRef.current) {
      const dg = draggingGuideRef.current;
      dg.pos = Math.round(dg.axis === 'h' ? pt.y : pt.x);
      scheduleOverlayRender();
      return;
    }

    if (activeTool === 'move' && moveStartRef.current) {
      const ms = moveStartRef.current;
      let moveDx = pt.x - ms.docX;
      let moveDy = pt.y - ms.docY;
      // Shift constrains Move drag to horizontal or vertical axis
      if (e.shiftKey) {
        if (Math.abs(moveDx) >= Math.abs(moveDy)) moveDy = 0;
        else moveDx = 0;
      }
      let nx = Math.round(ms.layerX + moveDx);
      let ny = Math.round(ms.layerY + moveDy);
      const snapTol = Math.max(4, Math.round(8 / zoom));
      let guideX: number | null = null;
      let guideY: number | null = null;

      // Snap tight artwork content bounds to document edges, center, AND custom Photoshop ruler guides!
      const cMinX = ms.bounds.minX;
      const cMaxX = ms.bounds.maxX;
      const cMidX = (cMinX + cMaxX) / 2;
      const cMinY = ms.bounds.minY;
      const cMaxY = ms.bounds.maxY;
      const cMidY = (cMinY + cMaxY) / 2;
      const docCx = Math.round(docWidth / 2);
      const docCy = Math.round(docHeight / 2);

      const xTargets: number[] = snapToGuides ? [0, docCx, docWidth] : [];
      const yTargets: number[] = snapToGuides ? [0, docCy, docHeight] : [];
      if (snapToGuides && showGuides && guides.length > 0) {
        for (const g of guides) {
          if (g.axis === 'v') xTargets.push(g.pos);
          else yTargets.push(g.pos);
        }
      }

      let bestXDist = snapTol + 1;
      for (const tx of xTargets) {
        for (const edge of [cMinX, cMidX, cMaxX]) {
          const dist = Math.abs(nx + edge - tx);
          if (dist < bestXDist) {
            bestXDist = dist;
            nx = Math.round(tx - edge);
            guideX = tx;
          }
        }
      }

      let bestYDist = snapTol + 1;
      for (const ty of yTargets) {
        for (const edge of [cMinY, cMidY, cMaxY]) {
          const dist = Math.abs(ny + edge - ty);
          if (dist < bestYDist) {
            bestYDist = dist;
            ny = Math.round(ty - edge);
            guideY = ty;
          }
        }
      }

      smartGuidesRef.current = { x: guideX, y: guideY };
      onLayerMove(ms.layerId, nx, ny);
      scheduleOverlayRender();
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
      let w = Math.abs(pt.x - s.x);
      let h = Math.abs(pt.y - s.y);
      if (e.shiftKey) {
        const side = Math.max(w, h);
        w = side;
        h = side;
      }
      let rx: number;
      let ry: number;
      if (e.altKey) {
        // Alt+Drag draws marquee symmetrically from center
        rx = s.x - w;
        ry = s.y - h;
        w = w * 2;
        h = h * 2;
      } else {
        rx = pt.x >= s.x ? s.x : s.x - w;
        ry = pt.y >= s.y ? s.y : s.y - h;
      }
      draftSelectionRef.current = {
        type: activeTool === 'marquee-rect' ? 'rect' : 'ellipse',
        x: rx,
        y: ry,
        width: w,
        height: h,
      };
      scheduleOverlayRender();
      return;
    }

    if (activeTool === 'crop' && cropDragRef.current) {
      const cd = cropDragRef.current;
      const dx = pt.x - cd.startDoc.x;
      const dy = pt.y - cd.startDoc.y;
      if (cd.mode === 'new') {
        const s = cd.startDoc;
        const x = Math.max(0, Math.min(docWidth, Math.min(s.x, pt.x)));
        const y = Math.max(0, Math.min(docHeight, Math.min(s.y, pt.y)));
        const w = Math.min(docWidth - x, Math.abs(pt.x - s.x));
        const h = Math.min(docHeight - y, Math.abs(pt.y - s.y));
        onPendingCropChange({
          x: Math.round(x),
          y: Math.round(y),
          width: Math.max(8, Math.round(w)),
          height: Math.max(8, Math.round(h)),
        });
      } else if (cd.mode === 'move') {
        const nx = Math.max(0, Math.min(docWidth - cd.init.width, Math.round(cd.init.x + dx)));
        const ny = Math.max(0, Math.min(docHeight - cd.init.height, Math.round(cd.init.y + dy)));
        onPendingCropChange({ x: nx, y: ny, width: cd.init.width, height: cd.init.height });
      } else {
        let left = cd.init.x;
        let top = cd.init.y;
        let right = cd.init.x + cd.init.width;
        let bottom = cd.init.y + cd.init.height;
        if (cd.mode === 'tl' || cd.mode === 'bl' || cd.mode === 'l') {
          left = Math.max(0, Math.min(right - 16, Math.round(cd.init.x + dx)));
        }
        if (cd.mode === 'tr' || cd.mode === 'br' || cd.mode === 'r') {
          right = Math.min(docWidth, Math.max(left + 16, Math.round(cd.init.x + cd.init.width + dx)));
        }
        if (cd.mode === 'tl' || cd.mode === 'tr' || cd.mode === 't') {
          top = Math.max(0, Math.min(bottom - 16, Math.round(cd.init.y + dy)));
        }
        if (cd.mode === 'bl' || cd.mode === 'br' || cd.mode === 'b') {
          bottom = Math.min(docHeight, Math.max(top + 16, Math.round(cd.init.y + cd.init.height + dy)));
        }
        onPendingCropChange({ x: left, y: top, width: right - left, height: bottom - top });
      }
      return;
    }

    if (activeTool === 'lasso') {
      const prev = lassoPointsRef.current[lassoPointsRef.current.length - 1];
      if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 2) {
        lassoPointsRef.current.push(pt);
        draftSelectionRef.current = {
          type: 'lasso',
          x: 0,
          y: 0,
          width: docWidth,
          height: docHeight,
          points: lassoPointsRef.current,
        };
        scheduleOverlayRender();
      }
      return;
    }

    if (activeTool === 'quick-select' && quickSelectSourceRef.current) {
      const now = performance.now();
      if (now - quickSelectLastMsRef.current < 45) return;
      quickSelectLastMsRef.current = now;
      const qsMode: 'add' | 'subtract' = e.altKey ? 'subtract' : quickSelectMode;
      const curMask = draftSelectionRef.current?.type === 'mask' && draftSelectionRef.current.mask ? draftSelectionRef.current.mask : null;
      const { selection: nextSel } = applyQuickSelectBrushDab({
        existingMask: curMask,
        rgba: quickSelectSourceRef.current,
        width: docWidth,
        height: docHeight,
        cx: pt.x,
        cy: pt.y,
        brushRadius: Math.max(8, brush.size / 2),
        tolerance,
        mode: qsMode,
      });
      draftSelectionRef.current = nextSel;
      if (nextSel?.mask) {
        selectionEdgePtsRef.current = extractMaskBoundaryPoints(nextSel.mask, docWidth, docHeight, {
          x: nextSel.x,
          y: nextSel.y,
          width: nextSel.width,
          height: nextSel.height,
        });
      } else {
        selectionEdgePtsRef.current = null;
      }
      scheduleOverlayRender();
      return;
    }

    if (activeTool === 'gradient' && startPtRef.current) {
      const s = startPtRef.current;
      let gx = pt.x;
      let gy = pt.y;
      if (e.shiftKey) {
        const dist = Math.hypot(pt.x - s.x, pt.y - s.y);
        const snapped = Math.round(Math.atan2(pt.y - s.y, pt.x - s.x) / (Math.PI / 4)) * (Math.PI / 4);
        gx = s.x + Math.cos(snapped) * dist;
        gy = s.y + Math.sin(snapped) * dist;
      }
      gradientDragEndRef.current = { x: gx, y: gy };
      scheduleOverlayRender();
      return;
    }

    if (previewShapeRef.current && startPtRef.current) {
      const s = startPtRef.current;
      let w = pt.x - s.x;
      let h = pt.y - s.y;
      if (e.shiftKey && previewShapeRef.current.kind === 'line') {
        const len = Math.hypot(w, h);
        const snapped = Math.round(Math.atan2(h, w) / (Math.PI / 4)) * (Math.PI / 4);
        w = Math.cos(snapped) * len;
        h = Math.sin(snapped) * len;
      } else if (e.shiftKey) {
        const side = Math.max(Math.abs(w), Math.abs(h));
        w = (w >= 0 ? 1 : -1) * side;
        h = (h >= 0 ? 1 : -1) * side;
      }
      if (e.altKey && previewShapeRef.current.kind !== 'line') {
        previewShapeRef.current = {
          ...previewShapeRef.current,
          x: s.x - Math.abs(w),
          y: s.y - Math.abs(h),
          width: Math.abs(w) * 2,
          height: Math.abs(h) * 2,
        };
      } else {
        previewShapeRef.current = {
          ...previewShapeRef.current,
          x: s.x,
          y: s.y,
          width: w,
          height: h,
        };
      }
      scheduleOverlayRender();
      return;
    }

    // High-frequency coalesced drawing tablet & mouse strokes (Zero-lag!)
    if (!activeLayer || (!editingMask && activeLayer.type !== 'raster') || !lastPtRef.current) return;
    const targetCanvas = editingMask && activeLayer.maskCanvas ? activeLayer.maskCanvas : activeLayer.canvas;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    const nativeEvt = e.nativeEvent as PointerEvent;
    const coalesced = typeof nativeEvt.getCoalescedEvents === 'function' ? nativeEvt.getCoalescedEvents() : [];
    const samples = coalesced.length > 0 ? coalesced : [nativeEvt];

    const useAlphaLock = !editingMask && Boolean(activeLayer.alphaLock);
    const hasPixelMask = Boolean(selectionMaskCanvasRef.current && maskedStrokeBackupRef.current);
    ctx.save();
    applyClipSelection(ctx, activeLayer.x, activeLayer.y);
    if (useAlphaLock && activeTool !== 'clone') {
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

      if (Math.hypot(nextPt.x - lastPtRef.current!.x, nextPt.y - lastPtRef.current!.y) < 0.35) {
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

      if (activeTool === 'clone' && cloneSourceRef.current && startPtRef.current && cloneSnapshotRef.current) {
        const from = lastPtRef.current!;
        const segLen = Math.hypot(nextPt.x - from.x, nextPt.y - from.y);
        const step = Math.max(2, effectiveBrush.size * Math.max(0.12, effectiveBrush.spacing / 100));
        const steps = Math.max(1, Math.min(24, Math.ceil(segLen / step)));
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const cx = from.x + (nextPt.x - from.x) * t;
          const cy = from.y + (nextPt.y - from.y) * t;
          const sx = cloneSourceRef.current.x + (cx - startPtRef.current.x);
          const sy = cloneSourceRef.current.y + (cy - startPtRef.current.y);
          drawSoftCloneDab(
            ctx,
            cloneSnapshotRef.current,
            sx,
            sy,
            cx,
            cy,
            effectiveBrush.size,
            effectiveBrush.hardness,
            effectiveBrush.opacity,
            useAlphaLock,
          );
          if (i === steps) {
            cloneLiveReticleRef.current = { x: sx, y: sy };
          }
        }
      } else {
        const mode = editingMask
          ? fgColor.toLowerCase() === '#000000' || dyn.isEraserEnd
            ? 'eraser'
            : 'brush'
          : resolveBrushMode(dyn.isEraserEnd);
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
              performanceBudget: activePerfBudgetRef.current,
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
    if (hasPixelMask) {
      flushPixelMaskSelectionOnLayer(targetCanvas, activeLayer.x, activeLayer.y);
    }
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

    if (draggingGuideRef.current) {
      const dg = draggingGuideRef.current;
      draggingGuideRef.current = null;
      const maxLim = dg.axis === 'h' ? docHeight : docWidth;
      if (dg.pos < 0 || dg.pos > maxLim) {
        if (dg.id) onRemoveGuide?.(dg.id);
      } else if (dg.id) {
        onUpdateGuide?.(dg.id, dg.pos);
      } else {
        onAddGuide?.(dg.axis, dg.pos);
      }
      scheduleOverlayRender();
      return;
    }

    if (zoomScrubRef.current) {
      const z = zoomScrubRef.current;
      zoomScrubRef.current = null;
      if (!z.moved) {
        const next = e?.altKey ? Math.max(0.1, zoom / 1.25) : Math.min(8, zoom * 1.25);
        onChangeZoom(Number(next.toFixed(2)));
      }
      return;
    }

    if (activeTool === 'measure') {
      scheduleOverlayRender();
      return;
    }

    if (eyedropperLiveRef.current) {
      const sampled = eyedropperLiveRef.current;
      eyedropperLiveRef.current = null;
      onSampleColor(sampled.hex);
      scheduleOverlayRender();
      return;
    }

    if (ftDragRef.current) {
      ftDragRef.current = null;
      return;
    }

    if (cropDragRef.current) {
      cropDragRef.current = null;
      startPtRef.current = null;
      return;
    }

    if (activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') {
      const draft = draftSelectionRef.current;
      draftSelectionRef.current = null;
      startPtRef.current = null;
      if (draft && (draft.width >= 2 || draft.height >= 2)) {
        onSelectionChange(draft);
      } else {
        onSelectionChange(null);
      }
      scheduleOverlayRender();
      return;
    }

    if (activeTool === 'lasso') {
      const draft = draftSelectionRef.current;
      draftSelectionRef.current = null;
      if (draft && draft.points && draft.points.length >= 3) {
        onSelectionChange({ ...draft, points: [...draft.points] });
      }
      lassoPointsRef.current = [];
      scheduleOverlayRender();
      return;
    }

    if (activeTool === 'quick-select') {
      const draft = draftSelectionRef.current;
      draftSelectionRef.current = null;
      quickSelectSourceRef.current = null;
      onSelectionChange(draft);
      if (draft) {
        onNotify(`Quick Select updated (${draft.width}×${draft.height}px)`);
      }
      scheduleOverlayRender();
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
      smartGuidesRef.current = { x: null, y: null };
      scheduleOverlayRender();
      onCommitRasterMutation('Move Layer');
      return;
    }

    if (
      activeTool === 'gradient' &&
      startPtRef.current &&
      cursorDocRef.current &&
      activeLayer &&
      activeLayer.type === 'raster' &&
      !activeLayer.locked
    ) {
      const ctx = activeLayer.canvas.getContext('2d');
      if (ctx) {
        const preset = GRADIENT_PRESETS.find((g) => g.id === gradientPresetId) || GRADIENT_PRESETS[0];
        const s = startPtRef.current;
        const ePt = gradientDragEndRef.current || cursorDocRef.current;
        gradientDragEndRef.current = null;
        const hasPixelMask = Boolean(selectionMaskCanvasRef.current);
        if (hasPixelMask) {
          maskedStrokeBackupRef.current = cloneCanvas(activeLayer.canvas);
          if (
            !maskedStrokeWorkRef.current ||
            maskedStrokeWorkRef.current.width !== activeLayer.canvas.width ||
            maskedStrokeWorkRef.current.height !== activeLayer.canvas.height
          ) {
            const wc = document.createElement('canvas');
            wc.width = activeLayer.canvas.width;
            wc.height = activeLayer.canvas.height;
            maskedStrokeWorkRef.current = wc;
          }
        }
        ctx.save();
        applyClipSelection(ctx, activeLayer.x, activeLayer.y);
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
        if (hasPixelMask) {
          flushPixelMaskSelectionOnLayer(activeLayer.canvas, activeLayer.x, activeLayer.y);
          maskedStrokeBackupRef.current = null;
        }
        presentFrame();
        scheduleOverlayRender();
        onCommitRasterMutation('Gradient Fill');
      }
      startPtRef.current = null;
      gradientDragEndRef.current = null;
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
        // Normalize negative drag coordinates for non-line shapes so hit testing & bounds are always accurate!
        const normalized: VectorShape =
          s.kind === 'line'
            ? s
            : {
                ...s,
                x: s.width < 0 ? s.x + s.width : s.x,
                y: s.height < 0 ? s.y + s.height : s.y,
                width: Math.abs(s.width),
                height: Math.abs(s.height),
              };
        onAddVectorShape(normalized);
      }
      scheduleOverlayRender();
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
      strokeSampleBufRef.current = undefined;
      cloneSnapshotRef.current = null;
      cloneLiveReticleRef.current = null;
      maskedStrokeBackupRef.current = null;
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
      scheduleOverlayRender();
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

  const allDocTabs: DocumentTabSummary[] =
    docTabs && docTabs.length > 0
      ? docTabs
      : [
          {
            id: activeTabId || 'active',
            name: docName,
            width: docWidth,
            height: docHeight,
            zoom,
            windowState: 'docked',
            floatRect: { x: 48, y: 36, width: 680, height: 480 },
          },
        ];
  const activeTabObj = allDocTabs.find((t) => t.id === activeTabId) || (activeTabId === null ? null : allDocTabs[0]);
  const openBarTabs = allDocTabs.filter((t) => t.windowState !== 'minimized');
  const minimizedTabs = allDocTabs.filter((t) => t.windowState === 'minimized');
  const backgroundFloatingTabs = allDocTabs.filter(
    (t) => t.windowState === 'floating' && (!activeTabObj || t.id !== activeTabObj.id),
  );
  const isActiveFloating = !hideDesktopChrome && activeTabObj?.windowState === 'floating';

  const renderCanvasSurface = () => (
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
        onDoubleClick={(e) => {
          if (activeTool === 'lasso-poly' && polyLassoPts.length >= 3) {
            onSelectionChange({ type: 'lasso', x: 0, y: 0, width: docWidth, height: docHeight, points: polyLassoPts });
            setPolyLassoPts([]);
            return;
          }
          // Double-clicking a Text layer with Move tool enters direct on-page WYSIWYG typing!
          if (activeTool === 'move') {
            const pt = clientToDoc(e.clientX, e.clientY);
            const hit = findLayerAtPoint(pt);
            if (hit && hit.type === 'text' && hit.textData && onUpdateExistingTextLayer) {
              onSelectLayer(hit.id);
              onSelectTool?.('text');
              onSyncTextStyle?.(
                {
                  fontFamily: hit.textData.fontFamily,
                  fontSize: hit.textData.fontSize,
                  fontWeight: hit.textData.fontWeight,
                  fontStyle: hit.textData.fontStyle,
                  align: hit.textData.align,
                  letterSpacing: hit.textData.letterSpacing ?? 0,
                  lineHeight: hit.textData.lineHeight ?? 1.25,
                },
                hit.textData.color,
              );
              setInlineTextPrompt({
                x: Math.round(hit.x + hit.textData.x),
                y: Math.round(hit.y + hit.textData.y),
                value: hit.textData.content,
                editingLayerId: hit.id,
              });
              window.setTimeout(() => liveTextAreaRef.current?.focus(), 10);
            }
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          onCanvasContextMenu(e, clientToDoc(e.clientX, e.clientY));
        }}
        onPointerLeave={() => {
          cursorDocRef.current = null;
          if (coordReadoutRef.current) coordReadoutRef.current.textContent = 'X: —  Y: —';
          scheduleOverlayRender();
        }}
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

        {/* Top & Left Draggable Rulers (Drag out to pull cyan Photoshop Guides!) */}
        {showRulers && (
          <>
            <div className="absolute top-0 left-0 w-[18px] h-[18px] bg-[var(--ps-ruler-bg)] border-r border-b border-[var(--ps-border)] z-20" />
            <canvas
              ref={topRulerRef}
              title="Drag down to pull a Horizontal Guide"
              onPointerDown={(e) => {
                e.stopPropagation();
                if (lockGuides) {
                  onNotify('Guides are locked (Alt+Ctrl+; to unlock)');
                  return;
                }
                const pt = clientToDoc(e.clientX, e.clientY);
                draggingGuideRef.current = { axis: 'h', pos: Math.round(pt.y) };
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                scheduleOverlayRender();
              }}
              onPointerMove={(e) => {
                if (!draggingGuideRef.current || draggingGuideRef.current.axis !== 'h') return;
                e.stopPropagation();
                const pt = clientToDoc(e.clientX, e.clientY);
                cursorDocRef.current = pt;
                draggingGuideRef.current.pos = Math.round(pt.y);
                scheduleOverlayRender();
              }}
              onPointerUp={(e) => {
                const dg = draggingGuideRef.current;
                if (!dg || dg.axis !== 'h') return;
                e.stopPropagation();
                draggingGuideRef.current = null;
                if (dg.pos >= 0 && dg.pos <= docHeight) {
                  onAddGuide?.('h', dg.pos);
                }
                scheduleOverlayRender();
              }}
              className="absolute top-0 left-0 right-0 h-[18px] bg-[var(--ps-ruler-bg)] border-b border-[var(--ps-border)] z-10 cursor-row-resize"
            />
            <canvas
              ref={leftRulerRef}
              title="Drag right to pull a Vertical Guide"
              onPointerDown={(e) => {
                e.stopPropagation();
                if (lockGuides) {
                  onNotify('Guides are locked (Alt+Ctrl+; to unlock)');
                  return;
                }
                const pt = clientToDoc(e.clientX, e.clientY);
                draggingGuideRef.current = { axis: 'v', pos: Math.round(pt.x) };
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                scheduleOverlayRender();
              }}
              onPointerMove={(e) => {
                if (!draggingGuideRef.current || draggingGuideRef.current.axis !== 'v') return;
                e.stopPropagation();
                const pt = clientToDoc(e.clientX, e.clientY);
                cursorDocRef.current = pt;
                draggingGuideRef.current.pos = Math.round(pt.x);
                scheduleOverlayRender();
              }}
              onPointerUp={(e) => {
                const dg = draggingGuideRef.current;
                if (!dg || dg.axis !== 'v') return;
                e.stopPropagation();
                draggingGuideRef.current = null;
                if (dg.pos >= 0 && dg.pos <= docWidth) {
                  onAddGuide?.('v', dg.pos);
                }
                scheduleOverlayRender();
              }}
              className="absolute top-0 left-0 bottom-0 w-[18px] bg-[var(--ps-ruler-bg)] border-r border-[var(--ps-border)] z-10 cursor-col-resize"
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
            className={`w-full h-full block ${gpuActiveBackend !== 'canvas2d' ? 'opacity-0' : ''}`}
            style={{
              imageRendering: zoom >= 3 ? 'pixelated' : 'auto',
              filter: gpuActiveBackend === 'canvas2d' && grayscaleProof ? 'grayscale(100%)' : 'none',
            }}
          />

          {/* Hardware-Accelerated WebGPU / WebGL2 Presentation Surface */}
          <canvas
            key={gpuBackendPreference}
            ref={gpuCanvasRef}
            data-gpu-backend={gpuActiveBackend}
            width={docWidth}
            height={docHeight}
            className={`absolute inset-0 w-full h-full block pointer-events-none ${gpuActiveBackend === 'canvas2d' ? 'hidden' : ''}`}
            style={{
              imageRendering: zoom >= 3 ? 'pixelated' : 'auto',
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

          {/* Direct On-Canvas WYSIWYG Live Type Editor (renders right on the page in exact chosen font, size, weight, color, and alignment!) */}
          {inlineTextPrompt && (() => {
            const lines = (inlineTextPrompt.value || ' ').split('\n');
            const longest = Math.max(4, ...lines.map((s) => s.length));
            const scaledFontPx = Math.max(8, textOpts.fontSize * zoom);
            const lh = textOpts.lineHeight ?? 1.25;
            const trackingPx = (textOpts.letterSpacing ?? 0) * zoom;
            const estWidth = Math.max(
              scaledFontPx * 2.5,
              longest * (scaledFontPx * 0.68 + Math.max(0, trackingPx)) + scaledFontPx * 1.2,
            );
            const estHeight = Math.max(scaledFontPx * lh, lines.length * scaledFontPx * lh + 4);
            const alignTranslate =
              textOpts.align === 'center'
                ? 'translateX(-50%)'
                : textOpts.align === 'right'
                  ? 'translateX(-100%)'
                  : 'none';
            return (
              <div
                data-testid="direct-canvas-text-editor"
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-40"
                style={{
                  left: inlineTextPrompt.x * zoom,
                  top: inlineTextPrompt.y * zoom,
                  transform: alignTranslate,
                }}
              >
                {/* Unobtrusive micro Commit/Cancel pills tucked neatly above the live text */}
                <div
                  className="absolute -top-7 left-0 flex items-center gap-1 select-none"
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <button
                    type="button"
                    aria-label="Commit text"
                    onClick={() => commitInlineText()}
                    className="h-5 px-2 rounded-full bg-[#1473e6] hover:bg-[#2680eb] text-white text-[10px] font-semibold shadow-md flex items-center gap-0.5 cursor-pointer whitespace-nowrap"
                  >
                    ✓ Done
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel text"
                    onClick={cancelInlineText}
                    className="h-5 px-1.5 rounded-full bg-black/70 hover:bg-black/90 text-white/90 text-[10px] shadow-md cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <textarea
                  ref={liveTextAreaRef}
                  autoFocus
                  spellCheck={false}
                  aria-label="Type directly on canvas"
                  placeholder="Type..."
                  value={inlineTextPrompt.value}
                  onChange={(e) => setInlineTextPrompt({ ...inlineTextPrompt, value: e.target.value })}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelInlineText();
                    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      commitInlineText();
                    }
                  }}
                  className="bg-transparent outline-none resize-none overflow-hidden p-0 m-0 border border-dashed border-[#31A8FF]/75 focus:border-[#31A8FF] rounded-[2px] placeholder:opacity-35"
                  style={{
                    width: Math.min(Math.max(120, estWidth), Math.max(240, docWidth * zoom * 0.96)),
                    height: estHeight,
                    fontFamily: `"${textOpts.fontFamily}", sans-serif`,
                    fontSize: `${scaledFontPx}px`,
                    fontWeight: textOpts.fontWeight,
                    fontStyle: textOpts.fontStyle,
                    lineHeight: lh,
                    letterSpacing: `${trackingPx}px`,
                    textAlign: textOpts.align,
                    color: fgColor,
                    caretColor: fgColor,
                    whiteSpace: 'pre',
                  }}
                />
              </div>
            );
          })()}

          {/* Anchored On-Canvas Confirm Transform HUD (sits right beside the transform bounding box—impossible to miss!) */}
          {!isMobileLayout && freeTransform && (() => {
            const w = freeTransform.width * freeTransform.scaleX;
            const h = freeTransform.height * freeTransform.scaleY;
            const cx = freeTransform.x + w / 2;
            const cy = freeTransform.y + h / 2;
            const rad = (freeTransform.rotationDeg * Math.PI) / 180;
            const cos = Math.abs(Math.cos(rad));
            const sin = Math.abs(Math.sin(rad));
            const visualHalfH = (w * sin + h * cos) / 2;
            const topEdgePx = (cy - visualHalfH) * zoom;
            const bottomEdgePx = (cy + visualHalfH) * zoom;
            const placeAbove = bottomEdgePx + 58 > docHeight * zoom && topEdgePx > 58;
            const anchorTop = placeAbove
              ? Math.max(8, topEdgePx - 48)
              : Math.min(Math.max(8, docHeight * zoom - 44), bottomEdgePx + 14);
            const anchorLeft = Math.max(
              Math.min(180, docWidth * zoom * 0.5),
              Math.min(docWidth * zoom - Math.min(180, docWidth * zoom * 0.5), cx * zoom),
            );
            return (
              <div
                data-testid="anchored-transform-hud"
                onPointerDown={(e) => e.stopPropagation()}
                onDoubleClick={(e) => e.stopPropagation()}
                className="absolute z-40 flex items-center gap-1 px-2 py-1.5 rounded-full bg-[#151923]/95 border border-[#31A8FF]/70 shadow-[0_12px_32px_rgba(0,0,0,0.72),0_0_0_1px_rgba(49,168,255,0.28)] backdrop-blur-md text-[11px] text-white select-none whitespace-nowrap"
                style={{
                  left: anchorLeft,
                  top: anchorTop,
                  transform: `translateX(-50%) scaleX(${viewFlipX ? -1 : 1})`,
                }}
              >
                <button
                  type="button"
                  onClick={() => onCommitFreeTransform?.()}
                  title="Apply Free Transform (Enter)"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1473e6] hover:bg-[#2680eb] active:scale-95 text-white font-semibold shadow-[0_0_16px_rgba(20,115,230,0.6)] cursor-pointer transition-all"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  <span>Confirm</span>
                  <kbd className="hidden sm:inline text-[9px] font-mono bg-white/20 px-1 py-0.2 rounded">↵</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => onCancelFreeTransform?.()}
                  title="Cancel Transform (Esc)"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/8 hover:bg-red-500/25 hover:text-red-200 text-white/85 font-medium cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <div className="h-4 w-px bg-white/15 mx-0.5" />
                <button
                  type="button"
                  title="Rotate +90°"
                  onClick={() => onChangeFreeTransform({ rotationDeg: Math.round((freeTransform.rotationDeg + 90) % 360) })}
                  className="p-1.5 rounded-full hover:bg-white/12 text-white/85 hover:text-white cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Flip Layer Horizontally"
                  onClick={() => onFlipActiveLayer?.('horizontal')}
                  className="p-1.5 rounded-full hover:bg-white/12 text-white/85 hover:text-white cursor-pointer"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Flip Layer Vertically"
                  onClick={() => onFlipActiveLayer?.('vertical')}
                  className="p-1.5 rounded-full hover:bg-white/12 text-white/85 hover:text-white cursor-pointer"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Reset Scale & Rotation"
                  onClick={() => onChangeFreeTransform({ scaleX: 1, scaleY: 1, rotationDeg: 0 })}
                  className="px-2 py-1 rounded-full hover:bg-white/12 text-[10px] text-white/75 hover:text-white cursor-pointer"
                >
                  Reset
                </button>
                <span className="hidden md:inline font-mono-num text-[10px] text-[#7cc4ff] pl-1 pr-1">
                  {Math.round(freeTransform.scaleX * 100)}%×{Math.round(freeTransform.scaleY * 100)}% · {Math.round(freeTransform.rotationDeg)}°
                </span>
              </div>
            );
          })()}

          {/* Anchored On-Canvas Confirm Crop HUD */}
          {!isMobileLayout && pendingCrop && !freeTransform && (() => {
            const cx = (pendingCrop.x + pendingCrop.width / 2) * zoom;
            const bottomPx = (pendingCrop.y + pendingCrop.height) * zoom;
            const topPx = pendingCrop.y * zoom;
            const placeAbove = bottomPx + 52 > docHeight * zoom && topPx > 52;
            const anchorTop = placeAbove
              ? Math.max(8, topPx - 44)
              : Math.min(Math.max(8, docHeight * zoom - 40), bottomPx + 12);
            const anchorLeft = Math.max(
              Math.min(130, docWidth * zoom * 0.5),
              Math.min(docWidth * zoom - Math.min(130, docWidth * zoom * 0.5), cx),
            );
            return (
              <div
                data-testid="anchored-crop-hud"
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-40 flex items-center gap-1.5 px-2 py-1.5 rounded-full bg-[#151923]/95 border border-[#31A8FF]/70 shadow-[0_12px_30px_rgba(0,0,0,0.7)] backdrop-blur-md text-[11px] text-white select-none whitespace-nowrap"
                style={{
                  left: anchorLeft,
                  top: anchorTop,
                  transform: `translateX(-50%) scaleX(${viewFlipX ? -1 : 1})`,
                }}
              >
                <button
                  type="button"
                  onClick={() => onApplyCrop?.()}
                  title="Apply Crop (Enter)"
                  className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1473e6] hover:bg-[#2680eb] text-white font-semibold shadow-[0_0_14px_rgba(20,115,230,0.55)] cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  <span>Apply Crop</span>
                  <kbd className="hidden sm:inline text-[9px] font-mono bg-white/20 px-1 rounded">↵</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => onCancelCrop?.()}
                  title="Cancel Crop (Esc)"
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/8 hover:bg-red-500/25 hover:text-red-200 text-white/85 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <span className="font-mono-num text-[10px] text-[#7cc4ff] pr-1">
                  {Math.round(pendingCrop.width)}×{Math.round(pendingCrop.height)}px
                </span>
              </div>
            );
          })()}

          {/* Anchored On-Canvas Pen Path Confirm HUD */}
          {!isMobileLayout && activeTool === 'pen' && penAnchors.length >= 2 && !freeTransform && (() => {
            const last = penAnchors[penAnchors.length - 1];
            const anchorLeft = Math.max(
              Math.min(130, docWidth * zoom * 0.5),
              Math.min(docWidth * zoom - Math.min(130, docWidth * zoom * 0.5), last.x * zoom),
            );
            const anchorTop = Math.min(Math.max(8, docHeight * zoom - 44), last.y * zoom + 20);
            return (
              <div
                data-testid="anchored-pen-hud"
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-40 flex items-center gap-1 px-2 py-1 rounded-full bg-[#151923]/95 border border-[#31A8FF]/70 shadow-[0_10px_28px_rgba(0,0,0,0.7)] backdrop-blur-md text-[11px] text-white select-none whitespace-nowrap"
                style={{
                  left: anchorLeft,
                  top: anchorTop,
                  transform: `translateX(-50%) scaleX(${viewFlipX ? -1 : 1})`,
                }}
              >
                <span className="font-mono-num text-[10px] text-[#7cc4ff] pl-1 pr-0.5">{penAnchors.length} pts</span>
                <button
                  type="button"
                  onClick={() => onCommitPenPath?.()}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1473e6] hover:bg-[#2680eb] text-white font-semibold cursor-pointer"
                >
                  <Check className="w-3 h-3 stroke-[2.75]" /> Close &amp; Fill
                </button>
                {onCommitPenPathOpen && (
                  <button
                    type="button"
                    onClick={() => onCommitPenPathOpen()}
                    className="px-2 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white/90 cursor-pointer"
                  >
                    Open Stroke
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onCancelPenPath?.()}
                  className="p-1 rounded-full hover:bg-red-500/25 text-white/80 hover:text-red-200 cursor-pointer"
                  title="Discard Path (Esc)"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })()}

          {/* Anchored Ruler Measure Tool HUD (Distance, ΔX, ΔY, Angle + 1-Click Straighten Layer!) */}
          {measureLine && (() => {
            const m = computeRulerMeasurement(measureLine.x1, measureLine.y1, measureLine.x2, measureLine.y2);
            if (m.distance < 3) return null;
            const midX = ((measureLine.x1 + measureLine.x2) / 2) * zoom;
            const midY = ((measureLine.y1 + measureLine.y2) / 2) * zoom;
            const anchorLeft = Math.max(
              Math.min(165, docWidth * zoom * 0.5),
              Math.min(docWidth * zoom - Math.min(165, docWidth * zoom * 0.5), midX),
            );
            const anchorTop = Math.min(Math.max(10, docHeight * zoom - 44), midY + 18);
            return (
              <div
                data-testid="ruler-measure-hud"
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute z-40 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#151923]/95 border border-[#38bdf8]/75 shadow-[0_10px_28px_rgba(0,0,0,0.7)] backdrop-blur-md text-[10.5px] text-white select-none whitespace-nowrap"
                style={{
                  left: anchorLeft,
                  top: anchorTop,
                  transform: `translateX(-50%) scaleX(${viewFlipX ? -1 : 1})`,
                }}
              >
                <Ruler className="w-3 h-3 text-[#38bdf8]" />
                <span className="font-mono-num font-semibold">{m.distance}px</span>
                <span className="font-mono-num text-white/70">
                  ΔX {m.dx} · ΔY {m.dy} · {m.angleDeg}°
                </span>
                {onStraightenActiveLayer && Math.abs(m.straightenDeg) >= 0.2 && (
                  <button
                    type="button"
                    onClick={() => {
                      onStraightenActiveLayer(m.straightenDeg);
                      setMeasureLine(null);
                    }}
                    className="px-2 py-0.5 rounded-full bg-[#1473e6] hover:bg-[#2680eb] text-white font-semibold cursor-pointer"
                  >
                    Straighten ({m.straightenDeg > 0 ? `+${m.straightenDeg}` : m.straightenDeg}°)
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Clear measurement"
                  onClick={() => setMeasureLine(null)}
                  className="p-0.5 rounded-full hover:bg-white/15 text-white/75 hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })()}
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
                {onStrokeSelection && (
                  <button
                    type="button"
                    onClick={onStrokeSelection}
                    title="Stroke Selection Outline (Edit > Stroke Selection)"
                    className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)] whitespace-nowrap cursor-pointer"
                  >
                    <SquareDashed className="w-2.5 h-2.5 text-[var(--ps-accent-bright)]" /> Stroke
                  </button>
                )}
                {onCreateMaskFromSelection && (
                  <button
                    type="button"
                    onClick={onCreateMaskFromSelection}
                    title="Create Non-Destructive Layer Mask from Selection"
                    className="flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)] whitespace-nowrap cursor-pointer"
                  >
                    <Layers className="w-2.5 h-2.5 text-[var(--ps-accent-bright)]" /> Mask
                  </button>
                )}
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
                {onRemoveBackground && (
                  <button
                    type="button"
                    onClick={onRemoveBackground}
                    title="1-Click Remove Background (Creates Non-Destructive Layer Mask)"
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <Scissors className="w-3 h-3" /> Remove BG
                  </button>
                )}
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
  );

  return (
    <main className="flex-1 flex flex-col min-w-0 bg-[var(--ps-bg-canvas)] relative overflow-hidden">
      {/* Multi-Document Tab Strip (Supports New Tabs, Pop-Out, Dock, Minimize, Close) */}
      {!hideDesktopChrome && (
        <div
          role="tablist"
          aria-label="Open documents"
          data-testid="document-tab-strip"
          className="h-7 bg-[var(--ps-bg-app)] border-b border-[var(--ps-border)] flex items-center justify-between px-1 shrink-0 gap-1"
        >
          <div className="flex items-center gap-0.5 min-w-0 overflow-x-auto flex-1">
            {openBarTabs.map((tab) => {
              const isAct = activeTabObj?.id === tab.id;
              const isFloat = tab.windowState === 'floating';
              const displayZoom = isAct ? zoom : tab.zoom;
              return (
                <div
                  key={tab.id}
                  role="tab"
                  aria-selected={isAct}
                  data-testid={`doc-tab-${tab.id}`}
                  onClick={() => onSelectDocTab?.(tab.id)}
                  className={`group h-6 px-2 rounded-t-[4px] border-t-2 border-r border-r-[var(--ps-border)] flex items-center gap-1.5 text-[10.5px] max-w-[260px] shrink-0 cursor-pointer select-none transition-colors ${
                    isAct
                      ? 'bg-[var(--ps-bg-panel)] border-t-[var(--ps-accent-bright)] text-[var(--ps-text)]'
                      : 'bg-[var(--ps-bg-app)] border-t-transparent text-[var(--ps-text-muted)] hover:bg-[var(--ps-bg-control)]/50 hover:text-[var(--ps-text)]'
                  }`}
                >
                  <span className="truncate font-medium">{tab.name}.shoal</span>
                  <span className="font-mono-num text-[9.5px] text-[var(--ps-text-muted)] shrink-0">
                    @ {Math.round(displayZoom * 100)}%
                  </span>
                  <div className="flex items-center gap-0.5 ml-0.5 shrink-0">
                    {isFloat ? (
                      <button
                        type="button"
                        aria-label={`Dock ${tab.name} to tab bar`}
                        title="Dock back to tab bar"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDockDocTab?.(tab.id);
                        }}
                        className="p-0.5 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-accent-bright)] cursor-pointer"
                      >
                        <PanelTop className="w-2.5 h-2.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Pop out ${tab.name} into floating window`}
                        title="Pop out into floating window"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPopOutDocTab?.(tab.id);
                        }}
                        className="p-0.5 rounded opacity-65 group-hover:opacity-100 hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                      >
                        <ExternalLink className="w-2.5 h-2.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Minimize ${tab.name}`}
                      title="Minimize document window"
                      onClick={(e) => {
                        e.stopPropagation();
                        onMinimizeDocTab?.(tab.id);
                      }}
                      className="p-0.5 rounded opacity-65 group-hover:opacity-100 hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                    >
                      <Minus className="w-2.5 h-2.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Close ${tab.name}`}
                      title="Close document (Ctrl+W)"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseDocTab?.(tab.id);
                      }}
                      className="p-0.5 rounded opacity-65 group-hover:opacity-100 hover:bg-rose-600/80 text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {onNewDocTab && (
              <button
                type="button"
                aria-label="New Document Tab"
                title="New Document Tab (Ctrl+N)"
                onClick={onNewDocTab}
                className="h-6 w-6 rounded flex items-center justify-center text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] cursor-pointer shrink-0 ml-0.5"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}

            {viewFlipX && (
              <button
                type="button"
                onClick={onToggleViewFlip}
                className="ml-1 px-1.5 py-0.5 rounded bg-[var(--ps-accent)] text-white text-[9px] font-semibold cursor-pointer shrink-0"
                title="Click to restore normal view orientation (Shift+H)"
              >
                FLIPPED
              </button>
            )}
            {grayscaleProof && (
              <button
                type="button"
                onClick={onToggleGrayscaleProof}
                className="px-1.5 py-0.5 rounded bg-amber-500 text-black text-[9px] font-semibold cursor-pointer shrink-0"
                title="Click to exit Grayscale Value Check (Shift+Y)"
              >
                B&amp;W PROOF
              </button>
            )}
            {viewRotationDeg !== 0 && (
              <button
                type="button"
                onClick={() => onChangeViewRotation(0)}
                className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] text-[var(--ps-accent-bright)] text-[9px] font-mono-num cursor-pointer shrink-0"
                title="Click to reset canvas view rotation to 0°"
              >
                {viewRotationDeg}° ↺
              </button>
            )}
          </div>

          {workspaceMode === 'shared' && workspaceCode && (
            <div className="px-2 text-[10px] font-mono-num text-[var(--ps-accent-bright)] whitespace-nowrap shrink-0">
              Shared · {workspaceCode}
            </div>
          )}
        </div>
      )}

      {/* Workspace Stage: Docked Canvas, Pop-Out Floating Windows, or Empty Start Screen */}
      <div ref={workspaceStageRef} className="flex-1 flex flex-col relative overflow-hidden bg-[var(--ps-bg-canvas)]">
        {/* Background Popped-Out Floating Documents (click any window to bring it active!) */}
        {!hideDesktopChrome &&
          backgroundFloatingTabs.map((tab) => (
            <div
              key={tab.id}
              data-testid={`floating-doc-bg-${tab.id}`}
              onPointerDown={() => onSelectDocTab?.(tab.id)}
              style={{
                left: tab.floatRect.x,
                top: tab.floatRect.y,
                width: tab.floatRect.width,
                height: tab.floatRect.height,
              }}
              className="absolute z-20 flex flex-col rounded-lg border border-[var(--ps-border-subtle)] bg-[var(--ps-bg-panel)] shadow-2xl overflow-hidden opacity-90 hover:opacity-100"
            >
              <div
                onPointerDown={(e) => {
                  onSelectDocTab?.(tab.id);
                  startFloatingWindowDrag(e, tab.id, tab.floatRect, 'move');
                }}
                className="h-7 px-2 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between gap-2 cursor-move select-none shrink-0"
              >
                <span className="text-[10.5px] font-medium text-[var(--ps-text)] truncate">
                  {tab.name}.shoal · {tab.width}×{tab.height}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="Dock to Tab Bar"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDockDocTab?.(tab.id);
                    }}
                    className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                  >
                    <PanelTop className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Minimize Window"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMinimizeDocTab?.(tab.id);
                    }}
                    className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    title="Close Window"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCloseDocTab?.(tab.id);
                    }}
                    className="p-1 rounded hover:bg-rose-600 text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-[var(--ps-bg-canvas)] flex items-center justify-center p-4 overflow-hidden">
                {tab.previewDataUrl ? (
                  <img
                    src={tab.previewDataUrl}
                    alt={tab.name}
                    className="max-w-full max-h-full object-contain shadow-lg ps-checkerboard border border-black/50 pointer-events-none"
                  />
                ) : (
                  <span className="text-[11px] text-[var(--ps-text-muted)]">Click window to edit {tab.name}</span>
                )}
              </div>
            </div>
          ))}

        {/* Active Document: Empty State vs Floating Pop-Out Window vs Full-Bleed Docked Tab */}
        {!activeTabObj ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-4">
            <div className="max-w-md space-y-1.5">
              <h2 className="text-base font-semibold text-[var(--ps-text)]">No Open Document Active</h2>
              <p className="text-xs text-[var(--ps-text-muted)]">
                Create a new document tab, open an image or PSD/SHOAL file, or restore a minimized window below.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {onNewDocTab && (
                <button
                  type="button"
                  onClick={onNewDocTab}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> New Document (Ctrl+N)
                </button>
              )}
              {onOpenFileDocTab && (
                <button
                  type="button"
                  onClick={onOpenFileDocTab}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] text-xs font-medium border border-[var(--ps-border-subtle)] cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5" /> Open Image / File (Ctrl+O)
                </button>
              )}
            </div>
            {minimizedTabs.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <div className="text-[10.5px] text-[var(--ps-text-muted)]">Minimized Documents</div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {minimizedTabs.map((mt) => (
                    <button
                      key={mt.id}
                      type="button"
                      onClick={() => onRestoreDocTab?.(mt.id)}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] hover:border-[var(--ps-accent-bright)] text-[11px] cursor-pointer"
                    >
                      <Maximize2 className="w-3 h-3 text-[var(--ps-accent-bright)]" />
                      <span>Restore {mt.name}.shoal</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : isActiveFloating ? (
          <div
            data-testid={`floating-doc-active-${activeTabObj.id}`}
            style={{
              left: activeTabObj.floatRect.x,
              top: activeTabObj.floatRect.y,
              width: activeTabObj.floatRect.width,
              height: activeTabObj.floatRect.height,
            }}
            className="absolute z-30 flex flex-col rounded-lg border border-[var(--ps-accent-bright)]/80 bg-[var(--ps-bg-canvas)] shadow-[0_20px_54px_rgba(0,0,0,0.75)] overflow-hidden"
          >
            {/* Floating Document Draggable Title Bar */}
            <div
              onPointerDown={(e) => startFloatingWindowDrag(e, activeTabObj.id, activeTabObj.floatRect, 'move')}
              onDoubleClick={() => onDockDocTab?.(activeTabObj.id)}
              className="h-7 px-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between gap-2 cursor-move select-none shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[11px] font-semibold text-[var(--ps-text)] truncate">
                  {docName}.shoal
                </span>
                <span className="font-mono-num text-[9.5px] text-[var(--ps-text-muted)] shrink-0">
                  @ {Math.round(zoom * 100)}% ({docWidth}×{docHeight})
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  title="Dock back to Tab Bar (or double-click header)"
                  aria-label="Dock window to tab bar"
                  onClick={() => onDockDocTab?.(activeTabObj.id)}
                  className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[10px] flex items-center gap-1 cursor-pointer"
                >
                  <PanelTop className="w-3 h-3" /> Dock
                </button>
                <button
                  type="button"
                  title="Minimize Document Window"
                  aria-label="Minimize floating window"
                  onClick={() => onMinimizeDocTab?.(activeTabObj.id)}
                  className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  title="Close Document"
                  aria-label="Close floating window"
                  onClick={() => onCloseDocTab?.(activeTabObj.id)}
                  className="p-1 rounded hover:bg-rose-600 text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            {/* Live Interactive Canvas inside Pop-Out Window */}
            {renderCanvasSurface()}
            {/* Bottom-Right Resize Corner Grip */}
            <div
              title="Drag to resize floating document window"
              onPointerDown={(e) => startFloatingWindowDrag(e, activeTabObj.id, activeTabObj.floatRect, 'resize')}
              className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-40 flex items-end justify-end p-0.5"
            >
              <span className="w-2.5 h-2.5 border-r-2 border-b-2 border-[var(--ps-accent-bright)]/80 rounded-br-[2px]" />
            </div>
          </div>
        ) : (
          renderCanvasSurface()
        )}

        {/* Minimized Documents Tray (Bottom-Left) */}
        {!hideDesktopChrome && minimizedTabs.length > 0 && (
          <div
            data-testid="minimized-docs-tray"
            className="absolute bottom-2 left-2 z-40 flex flex-wrap items-center gap-1.5 max-w-[70%]"
          >
            {minimizedTabs.map((mt) => (
              <div
                key={mt.id}
                className="shoal-glass flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-md border border-[var(--ps-border-subtle)] shadow-lg text-[10.5px] text-[var(--ps-text)]"
              >
                {mt.previewDataUrl && (
                  <img
                    src={mt.previewDataUrl}
                    alt=""
                    className="w-5 h-4 object-cover rounded-[2px] border border-black/40 ps-checkerboard"
                  />
                )}
                <button
                  type="button"
                  onClick={() => onRestoreDocTab?.(mt.id)}
                  title={`Restore ${mt.name}.shoal`}
                  className="font-medium hover:text-[var(--ps-accent-bright)] truncate max-w-[120px] cursor-pointer"
                >
                  {mt.name}
                </button>
                <button
                  type="button"
                  aria-label={`Restore ${mt.name}`}
                  title="Restore document"
                  onClick={() => onRestoreDocTab?.(mt.id)}
                  className="p-0.5 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-accent-bright)] cursor-pointer"
                >
                  <Maximize2 className="w-2.5 h-2.5" />
                </button>
                <button
                  type="button"
                  aria-label={`Close minimized ${mt.name}`}
                  title="Close document"
                  onClick={() => onCloseDocTab?.(mt.id)}
                  className="p-0.5 rounded hover:bg-rose-600/80 text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Document Status Bar (with Live Cursor RGB/Hex Info Readout) */}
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

            <span ref={coordReadoutRef} className="hidden lg:inline font-mono-num whitespace-nowrap">
              X: —  Y: —
            </span>

            <span className="hidden xl:inline-flex items-center gap-1 font-mono-num whitespace-nowrap">
              <span
                ref={colorSwatchRef}
                className="w-2.5 h-2.5 rounded-[2px] border border-white/30 inline-block shrink-0"
              />
              <span ref={colorReadoutRef}>#—</span>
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
