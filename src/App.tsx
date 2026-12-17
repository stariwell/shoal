import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdjustmentKind,
  AuthUser,
  BrushSettings,
  CanvasPaperSettings,
  CloudProjectSummary,
  CursorOptions,
  CursorStyle,
  ExportFormat,
  FilterDialogType,
  FreeTransformState,
  HistorySnapshot,
  Layer,
  LayerColorTag,
  LayerComp,
  LayerEffects,
  LocaleCode,
  PatternPresetId,
  PerspectiveGridState,
  ProofMode,
  RigBone,
  RigSkeleton,
  RigTemplateId,
  RigToolMode,
  RigWeightPaintMode,
  SafeFrameGuide,
  SavedSelectionChannel,
  SelectionRegion,
  SerializedProject,
  SharedLayerOwnerSummary,
  AnimationState,
  ShortcutBinding,
  SpongeMode,
  StudioActionMacro,
  StudioActionStep,
  SymmetryMode,
  ToolId,
  TracingReferenceState,
  UITheme,
  VectorAnchor,
  VectorBooleanOp,
  VectorShape,
} from './types/editor';
import { createDefaultAnimationState, createDefaultLayerEffects } from './types/editor';
import {
  buildSerializedProject,
  buildSerializedProjectAsync,
  cloneCanvas,
  compositeDocument,
  createOffscreenCanvas,
  deserializeLayers,
  drawSingleLayer,
  generateLayerThumbnail,
  purgeCompositorPools,
  recomputeSmartObjectCanvas,
  renderWarpedLayerToCanvas,
  serializeLayers,
} from './engine/compositor';
import type { ChannelVisibility } from './engine/compositor';
import { ADJUSTMENT_LABELS, ALL_ADJUSTMENT_KINDS, createDefaultAdjustmentData } from './engine/adjustments';
import {
  applyBrightnessContrast,
  applyFindEdges,
  applyGaussianBlur,
  applyGrayscale,
  applyInvert,
  applySepia,
} from './engine/filters';
import {
  BRUSH_PRESETS,
  createDefaultBrushSettings,
  drawBrushDab,
  drawBrushSegment,
  parseBrushPack,
  purgeBrushCaches,
} from './engine/brush';
import type { BrushPreset } from './engine/brush';
import { abrBrushToDataUrl, parseAbrBuffer } from './engine/abr';
import {
  computeAlignedLayerOffset,
  computePlacedLayerRect,
  findOpaqueContentBounds,
  resolveDroppedFileAction,
  sanitizeStudioUserSettings,
  type CanvasAlignEdge,
  type StudioUserSettings,
} from './engine/layerImport';
import {
  createCoWEntry,
  estimateStudioMemoryStats,
  formatBytesCompact,
  restoreFromCoWEntry,
  trimHistoryPoolToBudget,
  type HistoryMemoryEntry,
} from './engine/memoryEngine';
// PSD engine (ag-psd) is dynamically imported on demand to keep initial studio bundle lightweight.
import {
  ACCEPTED_IMPORT_EXTENSIONS,
  EXPORT_FORMAT_META,
  decodeBmp,
  decodeTga,
  decodeTiff,
  encodeBmp,
  encodeIcoFromPng,
  encodePdfFromJpeg,
  encodeTga,
  encodeTiff,
  getFileExtension,
  parseShoalArchive,
  parseSvgToVectorShapes,
  serializeShoalArchive,
} from './engine/formats';
import {
  WORKSPACE_PRESETS,
  expandSection,
  focusLayersSection,
  getPresetLayout,
  isLayersFocused,
  moveDockSection,
  reorderDockSection,
  resetWorkspaceLayout,
  restoreAllDockSections,
  sanitizeWorkspaceLayout,
  setInspectorWidthState,
  setSectionHeightState,
  setToolbarWidthState,
  swapWorkspaceSides,
  toggleSectionCollapsed,
  toggleSectionHidden,
  type DockSectionId,
  type WorkspaceLayoutState,
  type WorkspacePresetId,
} from './engine/workspaceLayout';
import { floodFillPixels, vectorShapesToSvg } from './engine/vector';
import { hexToRgb } from './engine/color';
import { generateVectorInkSplat } from './engine/vectorTrace';
import { DEFAULT_TABLET_SETTINGS } from './engine/tablet';
import type { TabletSettings } from './engine/tablet';
import { cycleColorWheelMode, type ColorWheelMode } from './engine/colorWheel';
import {
  CURSOR_STYLE_OPTIONS,
  DEFAULT_CURSOR_OPTIONS,
  sanitizeCursorOptions,
} from './engine/cursorPreview';
import type { NewDocumentSpec } from './engine/documentUnits';
import {
  detectTouchDeviceMode,
  readBrowserDeviceEnv,
  type TouchDeviceFormFactor,
} from './engine/deviceDetect';
import { DEFAULT_SHORTCUTS, DEFAULT_TOOLBAR_ORDER, matchShortcut } from './engine/shortcuts';
import { useCollaboration } from './hooks/useCollaboration';
import type { RemoteCanvasEvent } from './hooks/useCollaboration';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { logClient } from './utils/logger';
import {
  deleteOfflineProject,
  listOfflineProjects,
  loadOfflineProject,
  saveOfflineProject,
} from './utils/offlineStorage';

import { applyCameraRaw } from './engine/cameraRaw';
import type { CameraRawParams } from './engine/cameraRaw';
import { applyCurves } from './engine/curves';
import type { CurvesState } from './engine/curves';
import { contentAwareFill } from './engine/inpaint';
import { MenuBar } from './components/MenuBar';
import type { MenuActionHandlers } from './components/MenuBar';
import { OptionsBar } from './components/OptionsBar';
import type { ShapeToolOptions, TextToolOptions } from './components/OptionsBar';
import { TOOL_REGISTRY, Toolbar } from './components/Toolbar';
import { CanvasViewport, type CanvasGuide, type DocumentTabSummary } from './components/CanvasViewport';
import { RightPanels } from './components/RightPanels';
import { DEFAULT_FILTER_PARAMS, FilterModal, runFilterOnPixels } from './components/FilterModal';
import type { FilterParams } from './components/FilterModal';
import type { AnchorPosition } from './components/ResizeModal';
import { ContextMenu } from './components/ContextMenu';
import type { ContextMenuItem, ContextMenuState } from './components/ContextMenu';
import type { CommandPaletteItem } from './components/CommandPaletteModal';
const MobileWorkspace = lazy(() => import('./components/MobileWorkspace').then((m) => ({ default: m.MobileWorkspace })));
import { SmartCoachBanner } from './components/SmartCoachBanner';

const CameraRawModal = lazy(() => import('./components/CameraRawModal').then((m) => ({ default: m.CameraRawModal })));
const CurvesModal = lazy(() => import('./components/CurvesModal').then((m) => ({ default: m.CurvesModal })));
const LiquifyModal = lazy(() => import('./components/LiquifyModal').then((m) => ({ default: m.LiquifyModal })));
const ResizeModal = lazy(() => import('./components/ResizeModal').then((m) => ({ default: m.ResizeModal })));
const VectorTraceModal = lazy(() => import('./components/VectorTraceModal').then((m) => ({ default: m.VectorTraceModal })));
const BrushStudioModal = lazy(() => import('./components/BrushStudioModal').then((m) => ({ default: m.BrushStudioModal })));
const CommandPaletteModal = lazy(() => import('./components/CommandPaletteModal').then((m) => ({ default: m.CommandPaletteModal })));
const PaperSurfaceModal = lazy(() => import('./components/PaperSurfaceModal').then((m) => ({ default: m.PaperSurfaceModal })));
const McpSettingsModal = lazy(() => import('./components/McpSettingsModal').then((m) => ({ default: m.McpSettingsModal })));
const LayerStylesModal = lazy(() => import('./components/LayerStylesModal').then((m) => ({ default: m.LayerStylesModal })));
const FilterGalleryModal = lazy(() => import('./components/FilterGalleryModal').then((m) => ({ default: m.FilterGalleryModal })));
const AnimationTimeline = lazy(() => import('./components/AnimationTimeline').then((m) => ({ default: m.AnimationTimeline })));
const RiggingPanel = lazy(() => import('./components/RiggingPanel').then((m) => ({ default: m.RiggingPanel })));
const RiggingOverlay = lazy(() => import('./components/RiggingOverlay').then((m) => ({ default: m.RiggingOverlay })));
import { useMcpBridge } from './hooks/useMcpBridge';
import type {
  McpBridgeCommand,
  McpBridgeResult,
  McpVirtualCursorState,
} from './engine/mcpProtocol';
import {
  PendingLayerEventBuffer,
  computeSharedUndoPatch,
  mergeRemoteSnapshotLayers,
  type SettingConflictFeedback,
} from './engine/collabSync';
import {
  createDefaultCanvasPaperSettings,
  getCanvasPaperPreset,
  setActiveDocumentPaper,
} from './engine/paperTextures';
import {
  LAYER_COLOR_TAG_META,
  applyAutoWhiteBalance,
  buildLuminositySelectionMask,
  computeDocumentPixelStats,
  computeLayerAlignmentPosition,
  invertAlphaChannelBuffer,
  nextLayerColorTag,
  type DocumentPixelStats,
  type LuminosityRangeKind,
} from './engine/studioSuiteUltra20';
import {
  SAFE_FRAME_GUIDE_META,
  applyDefringeMatting,
  computeContentTightBounds,
  computeWhiteMarginTrimBounds,
  convertLayerPixelsToLuminanceMask,
  extractDominantPalette,
  generateSequentialLayerNames,
  reverseLayerStackOrder,
  type ExtractedSwatch,
} from './engine/studioSuiteApex20';
import {
  applyLayerCompToLayers,
  captureLayerComp,
  computeHorizonStraightenDeg,
  renderExportWithScaleAndMarks,
  type ExportPrintOptions,
} from './engine/studioSuiteNext20';
import { createDefaultCorners, createDefaultMeshPoints } from './engine/warpMesh';
import {
  appendSmartFilter,
  removeSmartFilter,
  reorderSmartFilter,
  runPixelFilterByType,
  toggleSmartFilter,
} from './engine/smartObjects';
import { executeVectorBoolean } from './engine/vectorBooleansAndPathText';
import {
  computeSpriteSheetLayout,
  encodeAnimatedGif89a,
  getAnimationFrameLayers,
  stepAnimationFrame,
} from './engine/animationEngine';
import {
  AUTOSAVE_SCHEMA_VERSION,
  clearAutosaveSession,
  formatRelativeAutosaveAge,
  readAutosaveSession,
  writeAutosaveSession,
} from './engine/autosaveEngine';
// LayerStylesModal, FilterGalleryModal, AnimationTimeline, RiggingPanel, RiggingOverlay are lazy-loaded above.
import {
  loadSavedSharedWorkspaces,
  persistSavedSharedWorkspaces,
  removeSavedSharedWorkspace,
  togglePinSavedSharedWorkspace,
  upsertSavedSharedWorkspace,
  type SavedSharedWorkspace,
} from './engine/sharedWorkspaces';
import {
  autoRigFromAlphaSilhouette,
  computeDefaultBoneWeights,
  deformImageWithSkeletonLBS,
  interpolateRigPoses,
  parseRigFromJson,
  resetRigPose,
  serializeRigToJson,
} from './engine/riggingEngine';
import {
  buildSpriteSheetAtlasJson,
  buildZipArchive,
  decodeAnimatedGif89a,
  encodeAnimatedPng,
  sliceSpriteSheetRgba,
} from './engine/animationFormats';
import {
  FloatingReferenceWindow,
  RefineEdgeModal,
  TimeLapseModal,
  type TimelapseFrame,
} from './components/ProStudioOverlays';
import {
  ActionsManagerModal,
  BUILTIN_STUDIO_ACTIONS,
  ContactSheetModal,
  MatchColorModal,
  NewGuideLayoutModal,
  PatternFillModal,
  SelectModifyModal,
  WatermarkModal,
  type MatchColorSourceOption,
  type SelectModifyOp,
} from './components/StudioFeatureModals';
import {
  CloudModal,
  CollabModal,
  ExportModal,
  NewDocModal,
  PreferencesModal,
  ShortcutsModal,
} from './components/StudioModals';
import type { ActiveGpuBackend } from './engine/gpuEngine';
import {
  computeMaskBounds,
  computeSelectionStrokeMask,
  computeSubjectSelectionFromBorders,
  createSelectionFromAlphaChannel,
  decontaminateCutoutRgba,
  refineSelectionMask,
  renderSelectionToMaskCanvas,
} from './engine/selectionMask';
import {
  COMPOSITION_GUIDE_OPTIONS,
  computeColorRangeMask,
  computeCompositeTrimBounds,
  type CompositionGuideType,
} from './engine/studioProFeatures';
import {
  applyAutoColor,
  applyAutoTone,
  applyEqualize,
  applyMatchColor,
  computeGrowOrSimilarSelection,
  renderProceduralClouds,
} from './engine/proFilters';
import { GRADIENT_PRESETS } from './engine/color';
import {
  PROOF_MODE_LABELS,
  buildContactSheetCanvas,
  combineSavedSelectionMasks,
  computeDistributedLayerPositions,
  renderPatternFill,
  renderWatermarkToCanvas,
  sampleVectorShapePoints,
  selectionFromAlphaMask,
  type WatermarkOptions,
} from './engine/studioSuite20';
import {
  buildGuideLayoutPositions,
  computeNextUntitledName,
  createDefaultFloatRect,
  pickNextActiveTabId,
  type FloatWindowRect,
  type GuideLayoutSpec,
  type StudioDocumentTab,
} from './engine/documentTabs';

const MAX_HISTORY = 25;

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createInitialLayers(width: number, height: number): Layer[] {
  const bgCanvas = createOffscreenCanvas(width, height);
  const bgCtx = bgCanvas.getContext('2d', { willReadFrequently: true });
  if (bgCtx) {
    bgCtx.fillStyle = '#ffffff';
    bgCtx.fillRect(0, 0, width, height);
  }

  const paintCanvas = createOffscreenCanvas(width, height);

  const paintLayer: Layer = {
    id: 'lyr_layer_1',
    name: 'Layer 1',
    type: 'raster',
    visible: true,
    locked: false,
    opacity: 100,
    fillOpacity: 100,
    blendMode: 'normal',
    x: 0,
    y: 0,
    width,
    height,
    canvas: paintCanvas,
    maskEnabled: false,
    effects: createDefaultLayerEffects(),
  };

  const bgLayer: Layer = {
    id: 'lyr_background',
    name: 'Background',
    type: 'raster',
    visible: true,
    locked: false,
    opacity: 100,
    fillOpacity: 100,
    blendMode: 'normal',
    x: 0,
    y: 0,
    width,
    height,
    canvas: bgCanvas,
    maskEnabled: false,
    effects: createDefaultLayerEffects(),
  };

  const all = [paintLayer, bgLayer];
  all.forEach((l) => {
    l.thumbnail = generateLayerThumbnail(l, width, height);
  });
  return all;
}

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function mergeShortcutsWithDefaults(stored: ShortcutBinding[]): ShortcutBinding[] {
  const existing = new Set(stored.map((s) => s.action));
  const missing = DEFAULT_SHORTCUTS.filter((s) => !existing.has(s.action));
  return [...stored, ...missing];
}

function mergeToolbarWithDefaults(stored: ToolId[]): ToolId[] {
  const valid = stored.filter((id) => id in TOOL_REGISTRY);
  const existing = new Set(valid);
  const missing = DEFAULT_TOOLBAR_ORDER.filter((id) => !existing.has(id));
  return [...valid, ...missing];
}

function applySelectionClip(
  ctx: CanvasRenderingContext2D,
  selection: SelectionRegion,
  offsetX: number,
  offsetY: number,
  docW: number,
  docH: number,
): void {
  ctx.beginPath();
  if (selection.inverted) {
    ctx.rect(-offsetX, -offsetY, docW, docH);
  }
  if (selection.type === 'rect') {
    ctx.rect(selection.x - offsetX, selection.y - offsetY, selection.width, selection.height);
  } else if (selection.type === 'ellipse') {
    ctx.ellipse(
      selection.x - offsetX + selection.width / 2,
      selection.y - offsetY + selection.height / 2,
      Math.max(1, selection.width / 2),
      Math.max(1, selection.height / 2),
      0,
      0,
      Math.PI * 2,
    );
  } else if (selection.type === 'lasso' && selection.points && selection.points.length > 2) {
    ctx.moveTo(selection.points[0].x - offsetX, selection.points[0].y - offsetY);
    for (let i = 1; i < selection.points.length; i++) {
      ctx.lineTo(selection.points[i].x - offsetX, selection.points[i].y - offsetY);
    }
    ctx.closePath();
  }
  if (selection.inverted) {
    ctx.clip('evenodd');
  } else {
    ctx.clip();
  }
}

function transformPoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  ft: FreeTransformState,
): { x: number; y: number } {
  const rad = ((ft.rotationDeg || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = (x - cx) * ft.scaleX;
  const sy = (y - cy) * ft.scaleY;
  const targetCx = ft.x + (ft.width * ft.scaleX) / 2;
  const targetCy = ft.y + (ft.height * ft.scaleY) / 2;
  return {
    x: targetCx + sx * cos - sy * sin,
    y: targetCy + sx * sin + sy * cos,
  };
}

export function App() {
  const isOnline = useOnlineStatus();

  // Document State (Clean Blank White Page at 1920×1080 @ 300 ppi)
  const [docId, setDocId] = useState<string>(() => uid('prj'));
  const [docName, setDocName] = useState('Untitled-1');
  const [docWidth, setDocWidth] = useState(1920);
  const [docHeight, setDocHeight] = useState(1080);
  const [dpi, setDpi] = useState(300);
  const [layers, setLayers] = useState<Layer[]>(() => createInitialLayers(1920, 1080));
  const [activeLayerId, setActiveLayerId] = useState<string>('lyr_layer_1');
  const [compositeTrigger, setCompositeTrigger] = useState(0);

  // Viewport, Artist View Controls & Guides
  const [zoom, setZoom] = useState(0.5);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 620 });
  const [showRulers, setShowRulers] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [viewRotationDeg, setViewRotationDeg] = useState(0);
  const [viewFlipX, setViewFlipX] = useState(false);
  const [grayscaleProof, setGrayscaleProof] = useState(false);
  const [showRightPanel, setShowRightPanel] = useState<boolean>(() =>
    typeof window === 'undefined' ? true : window.innerWidth >= 1024,
  );
  const [hideChrome, setHideChrome] = useState(false);
  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayoutState>(() =>
    sanitizeWorkspaceLayout(readStoredJson('shoal_workspace_layout_v2', null)),
  );
  const [channels, setChannels] = useState<ChannelVisibility>({ r: true, g: true, b: true });
  const [selection, setSelection] = useState<SelectionRegion | null>(null);
  const [pendingCrop, setPendingCrop] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [penAnchors, setPenAnchors] = useState<VectorAnchor[]>([]);
  const [freeTransform, setFreeTransform] = useState<FreeTransformState | null>(null);
  const [tracingRef, setTracingRef] = useState<TracingReferenceState>({
    dataUrl: null,
    name: '',
    opacity: 35,
    visible: true,
  });

  // Active Tool & Tool Settings
  const [activeTool, setActiveTool] = useState<ToolId>('brush');
  const [fgColor, setFgColorState] = useState('#18181b');
  const [recentColors, setRecentColors] = useState<string[]>([
    '#18181b',
    '#2563eb',
    '#e11d48',
    '#f59e0b',
    '#10b981',
    '#7c3aed',
  ]);
  const setFgColor = useCallback((hex: string) => {
    setFgColorState(hex);
    setRecentColors((prev) => {
      const normalized = hex.toLowerCase();
      return [normalized, ...prev.filter((c) => c.toLowerCase() !== normalized)].slice(0, 8);
    });
  }, []);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [brush, setBrush] = useState<BrushSettings>(() => createDefaultBrushSettings());
  const [cursorStyle, setCursorStyle] = useState<CursorStyle>(() =>
    readStoredJson<CursorStyle>('shoal_cursor_style', 'brush-tip-preview'),
  );
  const [cursorOptions, setCursorOptions] = useState<CursorOptions>(() =>
    sanitizeCursorOptions(readStoredJson<Partial<CursorOptions>>('shoal_cursor_options_v1', DEFAULT_CURSOR_OPTIONS)),
  );
  const [spongeMode, setSpongeMode] = useState<SpongeMode>('saturate');
  const [customBrushes, setCustomBrushes] = useState<BrushPreset[]>(() =>
    readStoredJson<BrushPreset[]>('shoal_custom_brushes', []),
  );
  useEffect(() => {
    try {
      localStorage.setItem('shoal_custom_brushes', JSON.stringify(customBrushes));
    } catch {
      // ignore storage quota
    }
  }, [customBrushes]);
  const [tabletSettings, setTabletSettings] = useState<TabletSettings>(() => ({
    ...DEFAULT_TABLET_SETTINGS,
    ...readStoredJson<Partial<TabletSettings>>('ps_tablet', {}),
  }));
  const [liveStylusInfo, setLiveStylusInfo] = useState({
    active: false,
    pressure: 0,
    tiltX: 0,
    tiltY: 0,
    pointerType: 'mouse',
  });
  const [symmetry, setSymmetry] = useState<SymmetryMode>('none');
  const [autoSelectLayer, setAutoSelectLayer] = useState(false);
  const [sampleAllLayers, setSampleAllLayers] = useState(true);
  const [editingMask, setEditingMask] = useState(false);

  const [shapeOpts, setShapeOpts] = useState<ShapeToolOptions>({
    fillEnabled: true,
    fillColor: '#31a8ff',
    strokeColor: '#ffffff',
    strokeWidth: 2,
    cornerRadius: 8,
    sides: 6,
  });
  const [textOpts, setTextOpts] = useState<TextToolOptions>({
    fontFamily: 'Plus Jakarta Sans',
    fontSize: 42,
    fontWeight: '700',
    fontStyle: 'normal',
    align: 'left',
    letterSpacing: 0,
    lineHeight: 1.25,
  });
  const [isEditingText, setIsEditingText] = useState(false);
  const [textEditTrigger, setTextEditTrigger] = useState<{ layerId: string; nonce: number } | null>(null);
  const textEditActionRef = useRef<{ commit: () => void; cancel: () => void } | null>(null);
  const [tolerance, setTolerance] = useState(36);
  const [gradientPresetId, setGradientPresetId] = useState('golden-hour');
  const [gradientRadial, setGradientRadial] = useState(false);

  // Right Panel Tabs (Navigator + Layers open by default on PC; Properties neatly minimized)
  const [topTab, setTopTab] = useState<'color' | 'swatches' | 'gradients' | 'mixpad' | 'navigator'>('navigator');
  const [midTab, setMidTab] = useState<'properties' | 'brush' | 'histogram' | 'rigging'>('properties');
  const [bottomTab, setBottomTab] = useState<'layers' | 'channels' | 'paths' | 'history' | 'collab'>('layers');

  // Saved Shared Workspaces History
  const [savedSharedWorkspaces, setSavedSharedWorkspaces] = useState<SavedSharedWorkspace[]>(() =>
    loadSavedSharedWorkspaces(),
  );

  // 2D Skeletal Auto-Rigger, IK/FK & Weight Painter State
  const [activeRig, setActiveRig] = useState<RigSkeleton | null>(null);
  const [rigMode, setRigMode] = useState<RigToolMode>('ik');
  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(null);
  const [weightBrushRadius, setWeightBrushRadius] = useState(76);
  const [weightBrushStrength, setWeightBrushStrength] = useState(0.45);
  const [weightPaintMode, setWeightPaintMode] = useState<RigWeightPaintMode>('add');
  const [showWeightHeatmap, setShowWeightHeatmap] = useState(false);
  const [tweenSteps, setTweenSteps] = useState(3);
  const rigBindCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rigPreviewRafRef = useRef<number | null>(null);
  const rigFileInputRef = useRef<HTMLInputElement>(null);

  // Animation Media / Sprite Sheet Slicer Modal State
  const [spriteSheetImportModal, setSpriteSheetImportModal] = useState<{
    open: boolean;
    fileName: string;
    imageUrl: string | null;
    imgWidth: number;
    imgHeight: number;
    columns: number;
    rows: number;
  }>({
    open: false,
    fileName: '',
    imageUrl: null,
    imgWidth: 0,
    imgHeight: 0,
    columns: 4,
    rows: 1,
  });
  const animImportInputRef = useRef<HTMLInputElement>(null);

  // Preferences & Localization
  const [theme, setTheme] = useState<UITheme>(() => readStoredJson<UITheme>('ps_theme', 'dark'));
  const [locale, setLocale] = useState<LocaleCode>(() => readStoredJson<LocaleCode>('ps_locale', 'en'));
  const [shortcuts, setShortcuts] = useState<ShortcutBinding[]>(() =>
    mergeShortcutsWithDefaults(readStoredJson('ps_shortcuts', DEFAULT_SHORTCUTS)),
  );
  const [visibleTools, setVisibleTools] = useState<ToolId[]>(() =>
    mergeToolbarWithDefaults(readStoredJson('ps_toolbar', DEFAULT_TOOLBAR_ORDER)),
  );

  // History Stack & Auto-Save Status
  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [autoSaveStatus, setAutoSaveStatus] = useState<string>('');

  // Context Menu & Modals
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [activeFilterModal, setActiveFilterModal] = useState<FilterDialogType | null>(null);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [showBrushStudio, setShowBrushStudio] = useState(false);
  const [showCameraRawModal, setShowCameraRawModal] = useState(false);
  const [showCurvesModal, setShowCurvesModal] = useState(false);
  const [showLiquifyModal, setShowLiquifyModal] = useState(false);
  const [resizeModalMode, setResizeModalMode] = useState<'image' | 'canvas' | null>(null);
  const [showVectorTraceModal, setShowVectorTraceModal] = useState(false);
  const [showNewDocModal, setShowNewDocModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showCloudModal, setShowCloudModal] = useState(false);
  const [showCollabModal, setShowCollabModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [shortcutsInitialTab, setShortcutsInitialTab] = useState<'shortcuts' | 'toolbar'>('shortcuts');
  const [guides, setGuides] = useState<CanvasGuide[]>([]);
  const [showGuides, setShowGuides] = useState(true);
  const [lockGuides, setLockGuides] = useState(false);
  const [snapToGuides, setSnapToGuides] = useState(true);
  const [showGuideLayoutModal, setShowGuideLayoutModal] = useState(false);
  const [selectModifyModal, setSelectModifyModal] = useState<{ open: boolean; op: SelectModifyOp }>({
    open: false,
    op: 'expand',
  });
  const [showMatchColorModal, setShowMatchColorModal] = useState(false);
  const [showActionsModal, setShowActionsModal] = useState(false);
  const [showPatternModal, setShowPatternModal] = useState(false);
  const [showWatermarkModal, setShowWatermarkModal] = useState(false);
  const [showContactSheetModal, setShowContactSheetModal] = useState(false);
  const [showLayerStylesModal, setShowLayerStylesModal] = useState(false);
  const [layerStylesTargetId, setLayerStylesTargetId] = useState<string | null>(null);
  const [showFilterGalleryModal, setShowFilterGalleryModal] = useState(false);
  const [animation, setAnimation] = useState<AnimationState>(() => createDefaultAnimationState());
  const animDirectionRef = useRef<1 | -1>(1);
  const [exportingAnimation, setExportingAnimation] = useState(false);
  const [autosaveNotice, setAutosaveNotice] = useState<{ savedAt: string } | null>(null);
  const autosaveHydratedRef = useRef(false);
  const [proofMode, setProofMode] = useState<ProofMode>('none');
  const [quickMaskActive, setQuickMaskActive] = useState(false);
  const quickMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [savedSelections, setSavedSelections] = useState<SavedSelectionChannel[]>([]);
  const [copiedLayerStyle, setCopiedLayerStyle] = useState<{
    effects: LayerEffects;
    blendIf?: Layer['blendIf'];
  } | null>(null);
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  const [historyBrushIndex, setHistoryBrushIndex] = useState(0);
  const [historyBrushCanvas, setHistoryBrushCanvas] = useState<HTMLCanvasElement | null>(null);
  const [beforeAfterSplit, setBeforeAfterSplit] = useState(false);
  const [beforeAfterDataUrl, setBeforeAfterDataUrl] = useState<string | null>(null);
  const [pixelLoupeEnabled, setPixelLoupeEnabled] = useState(false);
  const [tilePreviewMode, setTilePreviewMode] = useState(false);
  const [safeFrameGuide, setSafeFrameGuide] = useState<SafeFrameGuide>('none');
  const [docStatsModal, setDocStatsModal] = useState<DocumentPixelStats | null>(null);
  const [paletteModal, setPaletteModal] = useState<ExtractedSwatch[] | null>(null);
  const [customActions, setCustomActions] = useState<StudioActionMacro[]>(() =>
    readStoredJson<StudioActionMacro[]>('shoal_studio_actions_v1', []),
  );
  const [isRecordingAction, setIsRecordingAction] = useState(false);
  const [recordingSteps, setRecordingSteps] = useState<StudioActionStep[]>([]);
  const isRecordingActionRef = useRef(false);
  isRecordingActionRef.current = isRecordingAction;

  useEffect(() => {
    try {
      localStorage.setItem('shoal_studio_actions_v1', JSON.stringify(customActions));
    } catch {
      // ignore storage quota errors
    }
  }, [customActions]);

  // Multi-Document Tabs & Floating Pop-Out Windows
  const [docTabs, setDocTabs] = useState<StudioDocumentTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const docTabsRef = useRef<StudioDocumentTab[]>(docTabs);
  docTabsRef.current = docTabs;
  const activeTabIdRef = useRef<string | null>(activeTabId);
  activeTabIdRef.current = activeTabId;

  const [strokeModal, setStrokeModal] = useState<{
    open: boolean;
    width: number;
    color: string;
    location: 'inside' | 'center' | 'outside';
    opacity: number;
  }>({
    open: false,
    width: 4,
    color: '#ffffff',
    location: 'center',
    opacity: 100,
  });
  const [showPrefsModal, setShowPrefsModal] = useState(false);

  // Pro Studio Overlays, GPU Engine & Selection Refinement
  const [compositionGuide, setCompositionGuide] = useState<CompositionGuideType>('none');
  const [quickSelectMode, setQuickSelectMode] = useState<'add' | 'subtract'>('add');
  const [clonePickMode, setClonePickMode] = useState(false);
  const [activeGpuBackend, setActiveGpuBackend] = useState<ActiveGpuBackend>('canvas2d');
  const [referenceWindowOpen, setReferenceWindowOpen] = useState(false);
  const [refineEdgeModal, setRefineEdgeModal] = useState<{ open: boolean; mode: 'refine' | 'color-range' }>({
    open: false,
    mode: 'refine',
  });
  const [timelapseOpen, setTimelapseOpen] = useState(false);
  const [timelapseFrames, setTimelapseFrames] = useState<TimelapseFrame[]>([]);
  const lastTimelapseTsRef = useRef<number>(0);

  // Physical Paper Surface, Perspective Guide Grid, Procreate QuickShape, Background Eraser, Horizon & Layer Comps
  const [canvasPaper, setCanvasPaper] = useState<CanvasPaperSettings>(() =>
    createDefaultCanvasPaperSettings('smooth-studio'),
  );
  useEffect(() => {
    setActiveDocumentPaper(canvasPaper);
  }, [canvasPaper]);
  const [showPaperModal, setShowPaperModal] = useState(false);
  const [perspectiveGrid, setPerspectiveGrid] = useState<PerspectiveGridState>({
    mode: 'none',
    horizonY: 0.45,
    vp1X: 0.5,
    vp2X: 0.85,
    vp3Y: -0.25,
    density: 16,
    opacity: 45,
    color: '#38bdf8',
  });
  const [quickShapeEnabled, setQuickShapeEnabled] = useState(false);
  const [bgEraserProtectFg, setBgEraserProtectFg] = useState(true);
  const [measureLine, setMeasureLine] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [layerComps, setLayerComps] = useState<LayerComp[]>([]);

  // Optional Auth & Local/Cloud Vault (Bearer token strictly held in React memory)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [cloudProjects, setCloudProjects] = useState<CloudProjectSummary[]>([]);
  const [offlineProjects, setOfflineProjects] = useState<CloudProjectSummary[]>([]);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);

  // Workspace Mode: Default = Personal Local Workspace (Zero sign-in, no WS until switched to Shared)
  const [workspaceMode, setWorkspaceMode] = useState<'personal' | 'shared'>('personal');
  const [workspaceCode, setWorkspaceCode] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState('Team Design Session');
  const [collabName, setCollabName] = useState('Studio Designer');
  const [hiddenOwnerIds, setHiddenOwnerIds] = useState<string[]>([]);
  const hiddenOwnerIdSet = useMemo(() => new Set(hiddenOwnerIds), [hiddenOwnerIds]);

  // Owner-Isolated MCP Server Settings Modal + Procreate Preferences + Smart Setting-Conflict Coach
  const [showMcpSettingsModal, setShowMcpSettingsModal] = useState(false);
  const [colorDropThreshold, setColorDropThreshold] = useState(28);
  const [canvasBgColor, setCanvasBgColor] = useState('#ffffff');
  const [canvasBgVisible, setCanvasBgVisible] = useState(true);
  const [twoFingerUndo, setTwoFingerUndo] = useState(true);
  const [threeFingerRedo, setThreeFingerRedo] = useState(true);
  const [settingConflict, setSettingConflict] = useState<SettingConflictFeedback | null>(null);
  const settingConflictTimerRef = useRef<number | null>(null);
  const activeStrokeLayerIdRef = useRef<string | null>(null);
  const pendingLayerEventsRef = useRef<PendingLayerEventBuffer<RemoteCanvasEvent>>(
    new PendingLayerEventBuffer<RemoteCanvasEvent>(140, 8000),
  );
  const handleRemoteEventRef = useRef<(evt: RemoteCanvasEvent) => void>(() => {});

  const reportSettingConflict = useCallback((conflict: SettingConflictFeedback) => {
    setSettingConflict(conflict);
    if (settingConflictTimerRef.current !== null) {
      window.clearTimeout(settingConflictTimerRef.current);
    }
    settingConflictTimerRef.current = window.setTimeout(() => {
      setSettingConflict(null);
      settingConflictTimerRef.current = null;
    }, 7000);
  }, []);

  // Responsive Phone / Tablet / Desktop auto-detection (UA + viewport + coarse pointer)
  const [detectedFormFactor, setDetectedFormFactor] = useState<TouchDeviceFormFactor>(() =>
    detectTouchDeviceMode(readBrowserDeviceEnv()),
  );
  const [layoutDeviceMode, setLayoutDeviceMode] = useState<'auto' | 'mobile' | 'desktop'>('auto');
  const isMobileLayout =
    layoutDeviceMode === 'mobile' || (layoutDeviceMode === 'auto' && detectedFormFactor !== 'desktop');
  const touchFormFactor: 'phone' | 'tablet' = detectedFormFactor === 'phone' ? 'phone' : 'tablet';

  // Persisted Artist Color Wheel Mode (shared across Color Panel, Right-Click Stylus HUD, and Mobile Color Sheet)
  const [colorWheelMode, setColorWheelMode] = useState<ColorWheelMode>(() =>
    readStoredJson<ColorWheelMode>('shoal_color_wheel_mode', 'hsv-triangle'),
  );
  const [studioSettings, setStudioSettings] = useState<StudioUserSettings>(() =>
    sanitizeStudioUserSettings(readStoredJson('shoal_studio_settings_v1', null)),
  );

  // Toast & Refs
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const placeLayerInputRef = useRef<HTMLInputElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const clipboardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyLayersPoolRef = useRef<Map<string, HistoryMemoryEntry>>(new Map());
  const lastHistoryIdRef = useRef<string | null>(null);
  const layersRef = useRef<Layer[]>(layers);
  layersRef.current = layers;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Apply Shoal studio theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove(
      'dark',
      'theme-dark',
      'theme-darkest',
      'theme-tidal',
      'theme-nordic',
      'theme-ember',
      'theme-forest',
      'theme-medium',
      'theme-light',
      'theme-obsidian-rose',
      'theme-porcelain',
    );
    if (theme === 'light' || theme === 'porcelain') {
      root.classList.add(`theme-${theme}`);
    } else {
      root.classList.add('dark', `theme-${theme}`);
    }
    try {
      localStorage.setItem('ps_theme', JSON.stringify(theme));
    } catch {
      // ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('ps_locale', JSON.stringify(locale));
      localStorage.setItem('ps_shortcuts', JSON.stringify(shortcuts));
      localStorage.setItem('ps_toolbar', JSON.stringify(visibleTools));
      localStorage.setItem('ps_tablet', JSON.stringify(tabletSettings));
      localStorage.setItem('shoal_workspace_layout_v2', JSON.stringify(workspaceLayout));
      localStorage.setItem('shoal_color_wheel_mode', JSON.stringify(colorWheelMode));
      localStorage.setItem('shoal_cursor_style', JSON.stringify(cursorStyle));
      localStorage.setItem('shoal_cursor_options_v1', JSON.stringify(cursorOptions));
      localStorage.setItem('shoal_studio_settings_v1', JSON.stringify(studioSettings));
    } catch {
      // ignore
    }
  }, [locale, shortcuts, visibleTools, tabletSettings, workspaceLayout, colorWheelMode, cursorStyle, cursorOptions, studioSettings]);

  const fitCanvasToViewport = useCallback((w: number, h: number) => {
    const isTouch = detectTouchDeviceMode(readBrowserDeviceEnv()) !== 'desktop';
    const availW = isTouch
      ? window.innerWidth - 24
      : window.innerWidth >= 1024
        ? window.innerWidth - 380
        : window.innerWidth - 72;
    const availH = isTouch ? window.innerHeight - 108 : window.innerHeight - 150;
    const fit = Math.min(availW / Math.max(1, w), availH / Math.max(1, h), 1.0);
    setZoom(Math.max(0.2, Number((fit * (isTouch ? 0.96 : 0.92)).toFixed(2))));
    setPan({ x: 0, y: 0 });
  }, []);

  // Copy-on-Write (CoW) RAM-Friendly History Engine:
  // Untouched layers share exact canvas references across snapshots (0 extra RAM!) + hard RAM budget trimming.
  const pushHistory = useCallback(
    (
      label: string,
      targetLayers: Layer[],
      w: number,
      h: number,
      activeId: string,
      mutatedLayerIds?: string[],
    ) => {
      const snapId = uid('hist');
      const prevEntry = lastHistoryIdRef.current
        ? historyLayersPoolRef.current.get(lastHistoryIdRef.current)
        : null;
      const mutatedSet = mutatedLayerIds ? new Set(mutatedLayerIds) : null;
      const entry = createCoWEntry(snapId, targetLayers, mutatedSet, prevEntry);
      historyLayersPoolRef.current.set(snapId, entry);
      lastHistoryIdRef.current = snapId;

      const snap: HistorySnapshot = {
        id: snapId,
        label,
        timestamp: Date.now(),
        width: w,
        height: h,
        activeLayerId: activeId,
        layers: [],
      };
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const candidate = [...sliced, snap].slice(-MAX_HISTORY);
        const candidateIds = new Set(candidate.map((s) => s.id));
        for (const id of historyLayersPoolRef.current.keys()) {
          if (!candidateIds.has(id)) historyLayersPoolRef.current.delete(id);
        }
        const budgetBytes = Math.max(64, studioSettings.historyRamBudgetMb) * 1024 * 1024;
        const keptIds = new Set(
          trimHistoryPoolToBudget(
            historyLayersPoolRef.current,
            candidate.map((s) => s.id),
            budgetBytes,
            4,
          ),
        );
        const finalNext = candidate.filter((s) => keptIds.has(s.id));
        setHistoryIndex(Math.max(0, finalNext.length - 1));
        return finalNext;
      });

      // Capture lightweight Time-Lapse frame (throttled ~750ms, max 640px, capped at 120 frames)
      const now = Date.now();
      if (now - lastTimelapseTsRef.current >= 750) {
        lastTimelapseTsRef.current = now;
        try {
          const maxDim = 640;
          const scale = Math.min(1, maxDim / Math.max(1, w, h));
          const tw = Math.max(1, Math.round(w * scale));
          const th = Math.max(1, Math.round(h * scale));
          const thumb = createOffscreenCanvas(tw, th);
          const tctx = thumb.getContext('2d');
          if (tctx) {
            tctx.fillStyle = '#ffffff';
            tctx.fillRect(0, 0, tw, th);
            const src = displayCanvasRef.current;
            if (src && src.width > 0 && src.height > 0) {
              tctx.drawImage(src, 0, 0, tw, th);
            } else {
              const comp = createOffscreenCanvas(w, h);
              compositeDocument(comp, targetLayers, w, h);
              tctx.drawImage(comp, 0, 0, tw, th);
            }
            const dataUrl = thumb.toDataURL('image/jpeg', 0.72);
            setTimelapseFrames((prev) =>
              [...prev, { id: snapId, label, dataUrl, ts: now }].slice(-120),
            );
          }
        } catch {
          // ignore snapshot encode errors
        }
      }
    },
    [historyIndex, studioSettings.historyRamBudgetMb],
  );

  // Initialize clean blank white document, history root, and initial Document Tab on mount
  useEffect(() => {
    fitCanvasToViewport(1920, 1080);
    const initId = uid('hist');
    const initEntry = createCoWEntry(initId, layersRef.current, null, null);
    historyLayersPoolRef.current.clear();
    historyLayersPoolRef.current.set(initId, initEntry);
    lastHistoryIdRef.current = initId;
    const initHistory: HistorySnapshot[] = [
      {
        id: initId,
        label: 'New Blank Document',
        timestamp: Date.now(),
        width: 1920,
        height: 1080,
        activeLayerId: 'lyr_layer_1',
        layers: [],
      },
    ];
    setHistory(initHistory);
    setHistoryIndex(0);
    setCompositeTrigger((c) => c + 1);

    const firstTab: StudioDocumentTab = {
      id: docId,
      name: 'Untitled-1',
      width: 1920,
      height: 1080,
      dpi: 300,
      layers: layersRef.current,
      activeLayerId: 'lyr_layer_1',
      zoom: 0.5,
      pan: { x: 0, y: 0 },
      viewRotationDeg: 0,
      viewFlipX: false,
      guides: [],
      selection: null,
      history: initHistory,
      historyIndex: 0,
      historyPool: [initEntry],
      cloudSynced: false,
      windowState: 'docked',
      floatRect: createDefaultFloatRect(0),
    };
    setDocTabs([firstTab]);
    setActiveTabId(firstTab.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Multi-Document Tab Engine (Snapshot, Switch, New Tab, Pop-Out Float, Dock, Minimize, Restore, Close)
  const captureTabPreviewUrl = useCallback((): string | undefined => {
    try {
      const src = displayCanvasRef.current;
      if (!src || src.width <= 0 || src.height <= 0) return undefined;
      const maxDim = 240;
      const scale = Math.min(1, maxDim / Math.max(src.width, src.height));
      const tw = Math.max(1, Math.round(src.width * scale));
      const th = Math.max(1, Math.round(src.height * scale));
      const thumb = createOffscreenCanvas(tw, th);
      const tctx = thumb.getContext('2d');
      if (!tctx) return undefined;
      tctx.fillStyle = '#ffffff';
      tctx.fillRect(0, 0, tw, th);
      tctx.drawImage(src, 0, 0, tw, th);
      return thumb.toDataURL('image/jpeg', 0.72);
    } catch {
      return undefined;
    }
  }, []);

  const snapshotCurrentTab = useCallback(
    (tabs: StudioDocumentTab[]): StudioDocumentTab[] => {
      const curId = activeTabIdRef.current;
      if (!curId) return tabs;
      const preview = captureTabPreviewUrl();
      const poolArr = Array.from(historyLayersPoolRef.current.values());
      return tabs.map((t) =>
        t.id === curId
          ? {
              ...t,
              name: docName,
              width: docWidth,
              height: docHeight,
              dpi,
              layers: layersRef.current,
              activeLayerId,
              zoom,
              pan,
              viewRotationDeg,
              viewFlipX,
              guides,
              selection,
              history,
              historyIndex,
              historyPool: poolArr,
              cloudSynced,
              previewDataUrl: preview ?? t.previewDataUrl,
              paper: canvasPaper,
              layerComps,
            }
          : t,
      );
    },
    [
      captureTabPreviewUrl,
      docName,
      docWidth,
      docHeight,
      dpi,
      activeLayerId,
      zoom,
      pan,
      viewRotationDeg,
      viewFlipX,
      guides,
      selection,
      history,
      historyIndex,
      cloudSynced,
      canvasPaper,
      layerComps,
    ],
  );

  const loadTabIntoEditor = useCallback((tab: StudioDocumentTab) => {
    layersRef.current = tab.layers;
    setDocId(tab.id);
    setDocName(tab.name);
    setDocWidth(tab.width);
    setDocHeight(tab.height);
    setDpi(tab.dpi);
    setLayers(tab.layers);
    setActiveLayerId(tab.activeLayerId || tab.layers[0]?.id || '');
    setZoom(tab.zoom);
    setPan(tab.pan);
    setViewRotationDeg(tab.viewRotationDeg);
    setViewFlipX(tab.viewFlipX);
    setGuides(tab.guides);
    setSelection(tab.selection);
    setPendingCrop(null);
    setFreeTransform(null);
    setPenAnchors([]);
    setEditingMask(false);
    setCloudSynced(tab.cloudSynced);
    setCanvasPaper(tab.paper || createDefaultCanvasPaperSettings('smooth-studio'));
    setLayerComps(tab.layerComps || []);

    historyLayersPoolRef.current.clear();
    for (const entry of tab.historyPool) {
      historyLayersPoolRef.current.set(entry.id, entry);
    }
    const activeSnap = tab.history[tab.historyIndex];
    lastHistoryIdRef.current = activeSnap?.id || tab.history[tab.history.length - 1]?.id || null;
    setHistory(tab.history);
    setHistoryIndex(tab.historyIndex);
    setCompositeTrigger((c) => c + 1);
  }, []);

  const openNewDocumentTab = useCallback(
    (opts: {
      id?: string;
      name: string;
      width: number;
      height: number;
      dpi: number;
      layers: Layer[];
      activeLayerId?: string;
      cloudSynced?: boolean;
      historyLabel?: string;
      paper?: CanvasPaperSettings;
    }) => {
      const tabId = opts.id || uid('prj');
      const snapId = uid('hist');
      const initEntry = createCoWEntry(snapId, opts.layers, null, null);
      const initHist: HistorySnapshot[] = [
        {
          id: snapId,
          label: opts.historyLabel || `Open ${opts.name}`,
          timestamp: Date.now(),
          width: opts.width,
          height: opts.height,
          activeLayerId: opts.activeLayerId || opts.layers[0]?.id || '',
          layers: [],
        },
      ];
      const existing = snapshotCurrentTab(docTabsRef.current);
      const newTab: StudioDocumentTab = {
        id: tabId,
        name: opts.name,
        width: opts.width,
        height: opts.height,
        dpi: opts.dpi,
        layers: opts.layers,
        activeLayerId: opts.activeLayerId || opts.layers[0]?.id || '',
        zoom: 0.5,
        pan: { x: 0, y: 0 },
        viewRotationDeg: 0,
        viewFlipX: false,
        guides: [],
        selection: null,
        history: initHist,
        historyIndex: 0,
        historyPool: [initEntry],
        cloudSynced: Boolean(opts.cloudSynced),
        windowState: 'docked',
        floatRect: createDefaultFloatRect(existing.length, viewportSize.width || 1000, viewportSize.height || 660),
        paper: opts.paper || createDefaultCanvasPaperSettings('smooth-studio'),
        layerComps: [],
      };
      const nextTabs = [...existing, newTab];
      docTabsRef.current = nextTabs;
      setDocTabs(nextTabs);
      activeTabIdRef.current = newTab.id;
      setActiveTabId(newTab.id);
      loadTabIntoEditor(newTab);
      fitCanvasToViewport(opts.width, opts.height);
    },
    [snapshotCurrentTab, loadTabIntoEditor, fitCanvasToViewport, viewportSize.width, viewportSize.height],
  );

  const handleSelectDocTab = useCallback(
    (id: string) => {
      const snapped = snapshotCurrentTab(docTabsRef.current);
      const target = snapped.find((t) => t.id === id);
      if (!target) return;
      const updated = snapped.map((t) =>
        t.id === id && t.windowState === 'minimized' ? { ...t, windowState: 'docked' as const } : t,
      );
      docTabsRef.current = updated;
      setDocTabs(updated);
      if (id !== activeTabIdRef.current) {
        activeTabIdRef.current = id;
        setActiveTabId(id);
        loadTabIntoEditor(target);
      }
    },
    [snapshotCurrentTab, loadTabIntoEditor],
  );

  const handlePopOutDocTab = useCallback(
    (id: string) => {
      const snapped = snapshotCurrentTab(docTabsRef.current);
      const idx = snapped.findIndex((t) => t.id === id);
      if (idx < 0) return;
      const updated = snapped.map((t, i) =>
        t.id === id
          ? {
              ...t,
              windowState: 'floating' as const,
              floatRect:
                t.floatRect && t.floatRect.width >= 280
                  ? t.floatRect
                  : createDefaultFloatRect(i, viewportSize.width || 1000, viewportSize.height || 660),
            }
          : t,
      );
      docTabsRef.current = updated;
      setDocTabs(updated);
      if (id !== activeTabIdRef.current) {
        activeTabIdRef.current = id;
        setActiveTabId(id);
        loadTabIntoEditor(updated[idx]);
      }
      showToast(`Popped out "${updated[idx].name}" as floating window`);
    },
    [snapshotCurrentTab, loadTabIntoEditor, viewportSize.width, viewportSize.height, showToast],
  );

  const handleDockDocTab = useCallback(
    (id: string) => {
      const snapped = snapshotCurrentTab(docTabsRef.current);
      const updated = snapped.map((t) => (t.id === id ? { ...t, windowState: 'docked' as const } : t));
      docTabsRef.current = updated;
      setDocTabs(updated);
      if (id !== activeTabIdRef.current) {
        const target = updated.find((t) => t.id === id);
        if (target) {
          activeTabIdRef.current = id;
          setActiveTabId(id);
          loadTabIntoEditor(target);
        }
      }
      showToast('Docked window back to tab bar');
    },
    [snapshotCurrentTab, loadTabIntoEditor, showToast],
  );

  const handleMinimizeDocTab = useCallback(
    (id: string) => {
      const snapped = snapshotCurrentTab(docTabsRef.current);
      const updated = snapped.map((t) => (t.id === id ? { ...t, windowState: 'minimized' as const } : t));
      docTabsRef.current = updated;
      setDocTabs(updated);
      if (id === activeTabIdRef.current) {
        const nextId = pickNextActiveTabId(updated, id);
        activeTabIdRef.current = nextId;
        setActiveTabId(nextId);
        if (nextId) {
          const nextTab = updated.find((t) => t.id === nextId);
          if (nextTab) loadTabIntoEditor(nextTab);
        }
      }
      const target = updated.find((t) => t.id === id);
      if (target) showToast(`Minimized "${target.name}" to tray`);
    },
    [snapshotCurrentTab, loadTabIntoEditor, showToast],
  );

  const handleRestoreDocTab = useCallback(
    (id: string) => {
      const snapped = snapshotCurrentTab(docTabsRef.current);
      const updated = snapped.map((t) => (t.id === id ? { ...t, windowState: 'docked' as const } : t));
      docTabsRef.current = updated;
      setDocTabs(updated);
      const target = updated.find((t) => t.id === id);
      if (target) {
        activeTabIdRef.current = id;
        setActiveTabId(id);
        loadTabIntoEditor(target);
        showToast(`Restored "${target.name}"`);
      }
    },
    [snapshotCurrentTab, loadTabIntoEditor, showToast],
  );

  const handleCloseDocTab = useCallback(
    (id: string) => {
      const snapped = snapshotCurrentTab(docTabsRef.current);
      const closing = snapped.find((t) => t.id === id);
      const nextId = id === activeTabIdRef.current ? pickNextActiveTabId(snapped, id) : activeTabIdRef.current;
      const remaining = snapped.filter((t) => t.id !== id);
      docTabsRef.current = remaining;
      setDocTabs(remaining);
      if (id === activeTabIdRef.current) {
        activeTabIdRef.current = nextId;
        setActiveTabId(nextId);
        if (nextId) {
          const nextTab = remaining.find((t) => t.id === nextId);
          if (nextTab) loadTabIntoEditor(nextTab);
        }
      }
      if (closing) showToast(`Closed "${closing.name}"`);
    },
    [snapshotCurrentTab, loadTabIntoEditor, showToast],
  );

  const handleUpdateDocFloatRect = useCallback((id: string, rect: FloatWindowRect) => {
    setDocTabs((prev) => prev.map((t) => (t.id === id ? { ...t, floatRect: rect } : t)));
  }, []);

  const handleConsolidateAllTabs = useCallback(() => {
    const snapped = snapshotCurrentTab(docTabsRef.current);
    const updated = snapped.map((t) => ({ ...t, windowState: 'docked' as const }));
    docTabsRef.current = updated;
    setDocTabs(updated);
    if (!activeTabIdRef.current && updated.length > 0) {
      activeTabIdRef.current = updated[0].id;
      setActiveTabId(updated[0].id);
      loadTabIntoEditor(updated[0]);
    }
    showToast('Consolidated all document windows into tabs');
  }, [snapshotCurrentTab, loadTabIntoEditor, showToast]);

  const handleRestoreAllMinimized = useCallback(() => {
    const snapped = snapshotCurrentTab(docTabsRef.current);
    const firstMin = snapped.find((t) => t.windowState === 'minimized');
    const updated = snapped.map((t) =>
      t.windowState === 'minimized' ? { ...t, windowState: 'docked' as const } : t,
    );
    docTabsRef.current = updated;
    setDocTabs(updated);
    if (!activeTabIdRef.current && firstMin) {
      activeTabIdRef.current = firstMin.id;
      setActiveTabId(firstMin.id);
      loadTabIntoEditor({ ...firstMin, windowState: 'docked' });
    }
    showToast('Restored all minimized documents');
  }, [snapshotCurrentTab, loadTabIntoEditor, showToast]);

  const handleDuplicateDocument = useCallback(() => {
    const clonedLayers = layersRef.current.map((l) => ({
      ...l,
      id: uid('lyr'),
      canvas: cloneCanvas(l.canvas),
      maskCanvas: l.maskCanvas ? cloneCanvas(l.maskCanvas) : undefined,
      vectorShapes: l.vectorShapes ? JSON.parse(JSON.stringify(l.vectorShapes)) : undefined,
      textData: l.textData ? { ...l.textData } : undefined,
      effects: JSON.parse(JSON.stringify(l.effects)),
      adjustment: l.adjustment ? { ...l.adjustment } : undefined,
      blendIf: l.blendIf ? { ...l.blendIf } : undefined,
    }));
    const dupName = `${docName} copy`;
    openNewDocumentTab({
      name: dupName,
      width: docWidth,
      height: docHeight,
      dpi,
      layers: clonedLayers,
      activeLayerId: clonedLayers[0]?.id,
      historyLabel: `Duplicate "${docName}"`,
    });
    showToast(`Duplicated "${docName}" into new tab`);
  }, [docName, docWidth, docHeight, dpi, openNewDocumentTab, showToast]);

  // Keep active tab metadata (name, size, zoom) synced for the tab strip display
  const docTabSummaries = useMemo<DocumentTabSummary[]>(
    () =>
      docTabs.map((t) =>
        t.id === activeTabId
          ? {
              id: t.id,
              name: docName,
              width: docWidth,
              height: docHeight,
              zoom,
              windowState: t.windowState,
              floatRect: t.floatRect,
              previewDataUrl: t.previewDataUrl,
            }
          : {
              id: t.id,
              name: t.name,
              width: t.width,
              height: t.height,
              zoom: t.zoom,
              windowState: t.windowState,
              floatRect: t.floatRect,
              previewDataUrl: t.previewDataUrl,
            },
      ),
    [docTabs, activeTabId, docName, docWidth, docHeight, zoom],
  );

  const minimizedTabCount = useMemo(
    () => docTabs.filter((t) => t.windowState === 'minimized').length,
    [docTabs],
  );

  // Load offline local vault list on mount
  const refreshOfflineList = useCallback(async () => {
    const list = await listOfflineProjects();
    setOfflineProjects(list);
  }, []);

  useEffect(() => {
    refreshOfflineList();
  }, [refreshOfflineList]);

  // Remote Collaboration Tracking Refs
  const remoteStreamLastPtRef = useRef<Map<string, { x: number; y: number; pressure: number }>>(new Map());
  const applyingRemoteSyncRef = useRef(false);
  const provisionedPersonalLayerRef = useRef<string | null>(null);
  const collabSendStateSyncRef = useRef<((snap: SerializedProject, targetClientId?: string) => void) | null>(null);
  const collabClientIdRef = useRef<string>('');

  // Remote Collaboration Event Handler (active ONLY in Shared Workspace mode)
  const handleRemoteEvent = useCallback(
    (evt: RemoteCanvasEvent) => {
      if ((evt.action === 'stroke:stream' || evt.action === 'stroke:commit') && evt.payload?.layerId) {
        const { layerId, isMask } = evt.payload;
        // stroke:stream sends flat { layerId, isMask, tool, color, brush, points }; stroke:commit sends { layerId, isMask, stroke }
        const strokeData = evt.payload.stroke || evt.payload;
        const pts = Array.isArray(strokeData?.points) ? strokeData.points : [];
        const target = layersRef.current.find((l) => l.id === layerId);
        const streamKey = `${evt.senderId}:${layerId}:${isMask ? 'm' : 'p'}`;

        // If the remote layer is still asynchronously decoding from layer:upsert, buffer instead of dropping!
        if (!target) {
          pendingLayerEventsRef.current.enqueue(layerId, evt);
          return;
        }

        if (pts.length > 0) {
          let destCanvas: HTMLCanvasElement | undefined = isMask
            ? target.maskCanvas
            : target.type === 'raster'
              ? target.canvas
              : undefined;
          if (isMask && !destCanvas) {
            destCanvas = createOffscreenCanvas(docWidth, docHeight);
            const mctx = destCanvas.getContext('2d');
            if (mctx) {
              mctx.fillStyle = '#ffffff';
              mctx.fillRect(0, 0, docWidth, docHeight);
            }
            target.maskEnabled = true;
            target.maskCanvas = destCanvas;
          }
          const ctx = destCanvas?.getContext('2d');
          if (ctx) {
            const mode = strokeData.tool === 'eraser' ? 'eraser' : strokeData.tool === 'pencil' ? 'pencil' : 'brush';
            const alreadyStreamed = remoteStreamLastPtRef.current.has(streamKey);
            const prevPt = remoteStreamLastPtRef.current.get(streamKey);

            // On stroke:commit, skip redrawing if stroke:stream already painted every point (pixel-delta reconciles exact pixels)
            if (evt.action === 'stroke:stream' || !alreadyStreamed) {
              ctx.save();
              if (!isMask && target.alphaLock && mode !== 'eraser') {
                ctx.globalCompositeOperation = 'source-atop';
              }
              if (prevPt && evt.action === 'stroke:stream') {
                drawBrushSegment(ctx, prevPt, pts[0], strokeData.color, strokeData.brush, mode);
              } else {
                drawBrushDab(ctx, {
                  x: pts[0].x,
                  y: pts[0].y,
                  pressure: pts[0].pressure,
                  color: strokeData.color,
                  brush: strokeData.brush,
                  mode,
                });
              }
              for (let i = 1; i < pts.length; i++) {
                drawBrushSegment(ctx, pts[i - 1], pts[i], strokeData.color, strokeData.brush, mode);
              }
              ctx.restore();
            }

            if (evt.action === 'stroke:stream') {
              const lastPt = pts[pts.length - 1];
              remoteStreamLastPtRef.current.set(streamKey, {
                x: lastPt.x,
                y: lastPt.y,
                pressure: lastPt.pressure ?? 1,
              });
            } else {
              remoteStreamLastPtRef.current.delete(streamKey);
              target.thumbnail = generateLayerThumbnail(target, docWidth, docHeight);
              setLayers((prev) => prev.map((l) => (l.id === layerId ? { ...l, thumbnail: target.thumbnail } : l)));
            }
            setCompositeTrigger((c) => c + 1);
          }
        } else if (evt.action === 'stroke:commit') {
          remoteStreamLastPtRef.current.delete(streamKey);
        }
      } else if (evt.action === 'layer:pixel-delta' && evt.payload?.layerId && evt.payload?.dataUrl) {
        const { layerId, isMask, x = 0, y = 0, width, height, dataUrl } = evt.payload as {
          layerId: string;
          isMask?: boolean;
          x: number;
          y: number;
          width: number;
          height: number;
          dataUrl: string;
        };
        if (!layersRef.current.some((l) => l.id === layerId)) {
          pendingLayerEventsRef.current.enqueue(layerId, evt);
          return;
        }
        const img = new Image();
        img.onload = () => {
          const target = layersRef.current.find((l) => l.id === layerId);
          if (!target) {
            pendingLayerEventsRef.current.enqueue(layerId, evt);
            return;
          }
          let dest = isMask ? target.maskCanvas : target.canvas;
          if (isMask && !dest) {
            dest = createOffscreenCanvas(docWidth, docHeight);
            const mctx = dest.getContext('2d');
            if (mctx) {
              mctx.fillStyle = '#ffffff';
              mctx.fillRect(0, 0, docWidth, docHeight);
            }
            target.maskEnabled = true;
            target.maskCanvas = dest;
          }
          const ctx = dest?.getContext('2d');
          if (!ctx) return;
          const dw = Math.max(1, width || img.naturalWidth || docWidth);
          const dh = Math.max(1, height || img.naturalHeight || docHeight);
          ctx.clearRect(x, y, dw, dh);
          ctx.drawImage(img, x, y, dw, dh);
          target.thumbnail = generateLayerThumbnail(target, docWidth, docHeight);
          setLayers((prev) => prev.map((l) => (l.id === layerId ? { ...l, thumbnail: target.thumbnail } : l)));
          setCompositeTrigger((c) => c + 1);
        };
        img.src = dataUrl;
      } else if (evt.action === 'layer:upsert' && evt.payload?.layer) {
        const rawLayer = evt.payload.layer as SerializedProject['layers'][number];
        const insertIndex = typeof evt.payload.index === 'number' ? evt.payload.index : 0;
        const w = evt.payload.docWidth || docWidth;
        const h = evt.payload.docHeight || docHeight;

        const commitUpsertedLayer = (upserted: Layer) => {
          setLayers((prev) => {
            const idx = prev.findIndex((l) => l.id === upserted.id);
            const next =
              idx >= 0
                ? prev.map((l) => (l.id === upserted.id ? upserted : l))
                : (() => {
                    const copy = [...prev];
                    copy.splice(Math.max(0, Math.min(copy.length, insertIndex)), 0, upserted);
                    return copy;
                  })();
            layersRef.current = next;
            return next;
          });
          setCompositeTrigger((c) => c + 1);
          const buffered = pendingLayerEventsRef.current.drain(upserted.id);
          for (const queued of buffered) {
            handleRemoteEventRef.current(queued);
          }
        };

        // Fast synchronous path for empty raster layers so rapid concurrent strokes never wait on image decode
        if (rawLayer.type === 'raster' && !rawLayer.dataUrl && !rawLayer.maskDataUrl) {
          const syncLayer: Layer = {
            id: rawLayer.id,
            name: rawLayer.name,
            type: 'raster',
            visible: rawLayer.visible ?? true,
            locked: rawLayer.locked ?? false,
            positionLocked: rawLayer.positionLocked ?? false,
            alphaLock: rawLayer.alphaLock ?? false,
            clippingMask: rawLayer.clippingMask ?? false,
            isReference: rawLayer.isReference ?? false,
            drawingAssisted: rawLayer.drawingAssisted ?? false,
            colorTag: rawLayer.colorTag,
            opacity: rawLayer.opacity ?? 100,
            fillOpacity: rawLayer.fillOpacity ?? 100,
            blendMode: rawLayer.blendMode || 'normal',
            x: rawLayer.x ?? 0,
            y: rawLayer.y ?? 0,
            width: rawLayer.width || w,
            height: rawLayer.height || h,
            canvas: createOffscreenCanvas(rawLayer.width || w, rawLayer.height || h),
            maskEnabled: false,
            parentId: rawLayer.parentId,
            expanded: rawLayer.expanded,
            effects: rawLayer.effects || createDefaultLayerEffects(),
            blendIf: rawLayer.blendIf,
            ownerId: rawLayer.ownerId || evt.senderId,
            ownerName: rawLayer.ownerName || evt.senderName,
            ownerColor: rawLayer.ownerColor,
          };
          syncLayer.thumbnail = generateLayerThumbnail(syncLayer, w, h);
          commitUpsertedLayer(syncLayer);
          return;
        }

        void deserializeLayers([rawLayer], w, h).then((restored) => {
          const upserted = restored[0];
          if (!upserted) return;
          commitUpsertedLayer(upserted);
        });
      } else if (evt.action === 'layer:delete' && evt.payload?.id) {
        const delId = evt.payload.id as string;
        setLayers((prev) => {
          if (prev.length <= 1) return prev;
          const next = prev.filter((l) => l.id !== delId);
          layersRef.current = next;
          return next;
        });
        setActiveLayerId((cur) => {
          if (cur !== delId) return cur;
          const fallback = layersRef.current.find((l) => l.id !== delId);
          return fallback ? fallback.id : cur;
        });
        setCompositeTrigger((c) => c + 1);
      } else if (evt.action === 'layer:reorder' && evt.payload) {
        setLayers((prev) => {
          if (Array.isArray(evt.payload.order)) {
            const byId = new Map(prev.map((l) => [l.id, l]));
            const ordered: Layer[] = [];
            for (const id of evt.payload.order as string[]) {
              const found = byId.get(id);
              if (found) {
                ordered.push(found);
                byId.delete(id);
              }
            }
            for (const rest of byId.values()) ordered.push(rest);
            layersRef.current = ordered;
            return ordered;
          }
          if (evt.payload.fromId && evt.payload.toId) {
            const fromIdx = prev.findIndex((l) => l.id === evt.payload.fromId);
            const toIdx = prev.findIndex((l) => l.id === evt.payload.toId);
            if (fromIdx < 0 || toIdx < 0) return prev;
            const next = [...prev];
            const [item] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, item);
            layersRef.current = next;
            return next;
          }
          return prev;
        });
        setCompositeTrigger((c) => c + 1);
      } else if (evt.action === 'doc:paper' && evt.payload?.paper) {
        setCanvasPaper(evt.payload.paper as CanvasPaperSettings);
        setCompositeTrigger((c) => c + 1);
      } else if (evt.action === 'layer:update' && evt.payload?.id) {
        const targetId = evt.payload.id as string;
        if (!layersRef.current.some((l) => l.id === targetId)) {
          pendingLayerEventsRef.current.enqueue(targetId, evt);
          return;
        }
        setLayers((prev) => {
          const next = prev.map((l) => {
            if (l.id !== targetId) return l;
            const updated = { ...l, ...evt.payload.patch };
            updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
            return updated;
          });
          layersRef.current = next;
          return next;
        });
        setCompositeTrigger((c) => c + 1);
      } else if (evt.action === 'vector:add' && evt.payload?.shape) {
        setLayers((prev) => {
          const shape = evt.payload.shape as VectorShape;
          const vecLayer: Layer = {
            id: evt.payload.layerId || uid('lyr_vec'),
            name: `${evt.senderName || 'Shared'} ${shape.kind}`,
            type: 'vector',
            visible: true,
            locked: false,
            opacity: 100,
            fillOpacity: 100,
            blendMode: 'normal',
            x: 0,
            y: 0,
            width: docWidth,
            height: docHeight,
            canvas: createOffscreenCanvas(1, 1),
            maskEnabled: false,
            vectorShapes: [shape],
            effects: createDefaultLayerEffects(),
            ownerId: evt.payload.ownerId || evt.senderId,
            ownerName: evt.payload.ownerName || evt.senderName,
            ownerColor: evt.payload.ownerColor,
          };
          if (prev.some((l) => l.id === vecLayer.id)) {
            const next = prev.map((l) =>
              l.id === vecLayer.id
                ? {
                    ...l,
                    vectorShapes: [...(l.vectorShapes || []), shape],
                  }
                : l,
            );
            layersRef.current = next;
            return next;
          }
          vecLayer.thumbnail = generateLayerThumbnail(vecLayer, docWidth, docHeight);
          const next = [vecLayer, ...prev];
          layersRef.current = next;
          return next;
        });
        setCompositeTrigger((c) => c + 1);
      }
    },
    [docWidth, docHeight],
  );
  handleRemoteEventRef.current = handleRemoteEvent;

  const applyRemoteProjectSnapshot = useCallback(
    async (snapshot: SerializedProject, options?: { forceReplace?: boolean }) => {
      if (!snapshot || !Array.isArray(snapshot.layers) || snapshot.layers.length === 0) return;
      applyingRemoteSyncRef.current = true;
      try {
        const w = Math.max(16, Number(snapshot.width) || docWidth);
        const h = Math.max(16, Number(snapshot.height) || docHeight);
        const restored = await deserializeLayers(snapshot.layers, w, h);
        if (restored.length === 0) return;
        const dimensionsChanged = w !== docWidth || h !== docHeight;
        const merged = mergeRemoteSnapshotLayers(layersRef.current, restored, {
          localClientId: collabClientIdRef.current,
          activeStrokeLayerId: activeStrokeLayerIdRef.current,
          forceReplace: Boolean(options?.forceReplace || dimensionsChanged),
        });
        remoteStreamLastPtRef.current.clear();
        setDocId(snapshot.id || docId);
        setDocName(snapshot.name || docName);
        setDocWidth(w);
        setDocHeight(h);
        setDpi(snapshot.dpi || 72);
        layersRef.current = merged;
        setLayers(merged);
        setActiveLayerId((current) => {
          if (current && merged.some((l) => l.id === current)) return current;
          const myOwned = merged.find((l) => l.ownerId && l.ownerId === collabClientIdRef.current);
          if (myOwned) return myOwned.id;
          return snapshot.activeLayerId && merged.some((l) => l.id === snapshot.activeLayerId)
            ? snapshot.activeLayerId
            : merged[0].id;
        });
        setCompositeTrigger((c) => c + 1);
        for (const l of merged) {
          const queued = pendingLayerEventsRef.current.drain(l.id);
          for (const evt of queued) {
            handleRemoteEventRef.current(evt);
          }
        }
      } finally {
        window.setTimeout(() => {
          applyingRemoteSyncRef.current = false;
        }, 120);
      }
    },
    [docId, docName, docWidth, docHeight],
  );

  const handleCollabStateRequest = useCallback(
    (targetClientId: string) => {
      void buildSerializedProjectAsync(
        docId,
        docName,
        docWidth,
        docHeight,
        dpi,
        activeLayerId,
        layersRef.current,
      ).then((snap) => {
        collabSendStateSyncRef.current?.(snap, targetClientId);
      });
    },
    [docId, docName, docWidth, docHeight, dpi, activeLayerId],
  );

  const collab = useCollaboration({
    roomId: workspaceCode || 'personal',
    userName: user?.name || collabName,
    userColor: user?.color || '#31A8FF',
    enabled: workspaceMode === 'shared' && Boolean(workspaceCode) && isOnline,
    onRemoteEvent: handleRemoteEvent,
    onStateSync: (snap, meta) => {
      void applyRemoteProjectSnapshot(snap, { forceReplace: meta?.forceReplace });
    },
    onStateRequest: handleCollabStateRequest,
  });

  collabSendStateSyncRef.current = collab.sendStateSync;
  collabClientIdRef.current = collab.clientId;

  const { sendPresenceUpdate: collabSendPresenceUpdate } = collab;

  // Keep peer presence in sync when local active tool or active layer changes
  useEffect(() => {
    if (workspaceMode !== 'shared' || !collab.connected) return;
    collabSendPresenceUpdate({ tool: activeTool, activeLayerId });
  }, [workspaceMode, collab.connected, collabSendPresenceUpdate, activeTool, activeLayerId]);

  const getCurrentOwnerMeta = useCallback(() => {
    if (workspaceMode !== 'shared') return {};
    return {
      ownerId: collab.clientId,
      ownerName: user?.name || collabName,
      ownerColor: collab.assignedColor || user?.color || '#31A8FF',
    };
  }, [workspaceMode, collab.clientId, collab.assignedColor, user?.name, user?.color, collabName]);

  const broadcastLayerUpsert = useCallback(
    (layer: Layer, index = 0) => {
      if (workspaceMode !== 'shared') return;
      const serialized = serializeLayers([layer])[0];
      if (!serialized) return;
      collab.broadcastEvent('layer:upsert', {
        layer: serialized,
        index,
        docWidth,
        docHeight,
      });
    },
    [workspaceMode, collab, docWidth, docHeight],
  );

  const broadcastFullStateSync = useCallback(
    (
      targetLayers: Layer[],
      w = docWidth,
      h = docHeight,
      nextActiveId = activeLayerId,
      forceReplace = false,
    ) => {
      if (workspaceMode !== 'shared') return;
      void buildSerializedProjectAsync(docId, docName, w, h, dpi, nextActiveId, targetLayers).then((snap) => {
        collab.sendStateSync(snap, undefined, forceReplace);
      });
    },
    [workspaceMode, docId, docName, docWidth, docHeight, dpi, activeLayerId, collab],
  );

  // Auto-provision a dedicated personal layer for each user upon joining a shared workspace
  useEffect(() => {
    if (workspaceMode !== 'shared' || !workspaceCode || !collab.connected) return;
    const provisionKey = `${workspaceCode}:${collab.clientId}`;
    if (provisionedPersonalLayerRef.current === provisionKey) return;

    const timer = window.setTimeout(() => {
      if (provisionedPersonalLayerRef.current === provisionKey) return;
      provisionedPersonalLayerRef.current = provisionKey;

      const existingOwn = layersRef.current.find((l) => l.ownerId === collab.clientId);
      if (existingOwn) {
        setActiveLayerId(existingOwn.id);
        return;
      }

      const displayName = user?.name || collabName || 'Artist';
      const myColor = collab.assignedColor || user?.color || '#31A8FF';
      const personalLayer: Layer = {
        id: uid('lyr'),
        name: `${displayName}'s Layer`,
        type: 'raster',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        canvas: createOffscreenCanvas(docWidth, docHeight),
        maskEnabled: false,
        effects: createDefaultLayerEffects(),
        ownerId: collab.clientId,
        ownerName: displayName,
        ownerColor: myColor,
      };
      personalLayer.thumbnail = generateLayerThumbnail(personalLayer, docWidth, docHeight);
      const next = [personalLayer, ...layersRef.current];
      layersRef.current = next;
      setLayers(next);
      setActiveLayerId(personalLayer.id);
      setEditingMask(false);
      setCompositeTrigger((c) => c + 1);
      broadcastLayerUpsert(personalLayer, 0);
      showToast(`Created your personal layer "${personalLayer.name}"`);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [
    workspaceMode,
    workspaceCode,
    collab.connected,
    collab.clientId,
    collab.assignedColor,
    user?.name,
    user?.color,
    collabName,
    docWidth,
    docHeight,
    broadcastLayerUpsert,
    showToast,
  ]);

  // Debounced auto-persistence of shared workspace snapshot so late joiners and reloads always get fresh canvas state
  useEffect(() => {
    if (workspaceMode !== 'shared' || !workspaceCode || !collab.connected) return;
    if (applyingRemoteSyncRef.current) return;
    const timer = window.setTimeout(() => {
      if (applyingRemoteSyncRef.current) return;
      void buildSerializedProjectAsync(
        docId,
        docName,
        docWidth,
        docHeight,
        dpi,
        activeLayerId,
        layersRef.current,
      ).then((serialized) => {
        void fetch(`/api/workspaces/${encodeURIComponent(workspaceCode)}/snapshot`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payload: serialized }),
        }).catch(() => {
          // Non-fatal background sync
        });
      });
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [workspaceMode, workspaceCode, collab.connected, compositeTrigger, layers.length, docId, docName, docWidth, docHeight, dpi, activeLayerId]);

  // Build Per-User Layer Owners List (Shared Canvas + Self + Online Peers + Any Offline Layer Owners)
  const sharedLayerOwners = useMemo<SharedLayerOwnerSummary[]>(() => {
    if (workspaceMode !== 'shared') return [];
    const counts = new Map<string, number>();
    const meta = new Map<string, { name: string; color: string; isSelf: boolean; isOnline: boolean }>();

    for (const l of layers) {
      const key = l.ownerId || '__shared__';
      counts.set(key, (counts.get(key) || 0) + 1);
      if (l.ownerId && !meta.has(l.ownerId)) {
        meta.set(l.ownerId, {
          name: l.ownerName || 'Collaborator',
          color: l.ownerColor || '#94a3b8',
          isSelf: l.ownerId === collab.clientId,
          isOnline: false,
        });
      }
    }

    // Ensure self is always listed
    meta.set(collab.clientId, {
      name: user?.name || collabName || 'You',
      color: collab.assignedColor || user?.color || '#31A8FF',
      isSelf: true,
      isOnline: collab.connected,
    });

    // Ensure all currently connected peers are listed with up-to-date name & color
    for (const peer of collab.peers) {
      meta.set(peer.clientId, {
        name: peer.name,
        color: peer.color,
        isSelf: peer.clientId === collab.clientId,
        isOnline: true,
      });
    }

    const result: SharedLayerOwnerSummary[] = [];
    const sharedCount = counts.get('__shared__') || 0;
    if (sharedCount > 0) {
      result.push({
        id: '__shared__',
        name: 'Shared Canvas',
        color: '#94a3b8',
        layerCount: sharedCount,
        isSelf: false,
        isOnline: true,
        hidden: hiddenOwnerIdSet.has('__shared__'),
      });
    }

    // Put self first, then online peers, then offline contributors
    const entries = Array.from(meta.entries()).sort((a, b) => {
      if (a[1].isSelf !== b[1].isSelf) return a[1].isSelf ? -1 : 1;
      if (a[1].isOnline !== b[1].isOnline) return a[1].isOnline ? -1 : 1;
      return a[1].name.localeCompare(b[1].name);
    });

    for (const [id, info] of entries) {
      result.push({
        id,
        name: info.name,
        color: info.color,
        layerCount: counts.get(id) || 0,
        isSelf: info.isSelf,
        isOnline: info.isOnline,
        hidden: hiddenOwnerIdSet.has(id),
      });
    }
    return result;
  }, [
    workspaceMode,
    layers,
    collab.clientId,
    collab.assignedColor,
    collab.connected,
    collab.peers,
    user?.name,
    user?.color,
    collabName,
    hiddenOwnerIdSet,
  ]);

  const handleToggleHideOwnerLayers = useCallback(
    (ownerId: string) => {
      const owner = sharedLayerOwners.find((o) => o.id === ownerId);
      const label = owner?.name || (ownerId === '__shared__' ? 'Shared Canvas' : 'User');
      setHiddenOwnerIds((prev) => {
        const isHidden = prev.includes(ownerId);
        showToast(isHidden ? `Showing all layers from ${label}` : `Hid all layers from ${label}`);
        return isHidden ? prev.filter((id) => id !== ownerId) : [...prev, ownerId];
      });
      setCompositeTrigger((c) => c + 1);
    },
    [sharedLayerOwners, showToast],
  );

  const handleCycleOwnerLayers = useCallback(
    (ownerId: string | 'next' | 'prev') => {
      if (ownerId === 'next' || ownerId === 'prev') {
        const ownersWithLayers = sharedLayerOwners.filter((o) => o.layerCount > 0);
        if (ownersWithLayers.length === 0) return;
        const activeLayer = layersRef.current.find((l) => l.id === activeLayerId);
        const currentKey = activeLayer?.ownerId || '__shared__';
        const curIdx = ownersWithLayers.findIndex((o) => o.id === currentKey);
        const step = ownerId === 'next' ? 1 : -1;
        const nextOwner =
          ownersWithLayers[(curIdx + step + ownersWithLayers.length) % ownersWithLayers.length];
        const target = layersRef.current.find((l) => (l.ownerId || '__shared__') === nextOwner.id);
        if (target) {
          setActiveLayerId(target.id);
          setEditingMask(false);
          showToast(`Switched to ${nextOwner.name}: ${target.name}`);
        }
        return;
      }

      const matching = layersRef.current.filter((l) => (l.ownerId || '__shared__') === ownerId);
      if (matching.length === 0) {
        if (ownerId === collab.clientId) {
          // Create a personal layer on demand if user has none left
          const meta = getCurrentOwnerMeta();
          const created: Layer = {
            id: uid('lyr'),
            name: `${meta.ownerName || 'My'}'s Layer`,
            type: 'raster',
            visible: true,
            locked: false,
            opacity: 100,
            fillOpacity: 100,
            blendMode: 'normal',
            x: 0,
            y: 0,
            width: docWidth,
            height: docHeight,
            canvas: createOffscreenCanvas(docWidth, docHeight),
            maskEnabled: false,
            effects: createDefaultLayerEffects(),
            ...meta,
          };
          const next = [created, ...layersRef.current];
          layersRef.current = next;
          setLayers(next);
          setActiveLayerId(created.id);
          setEditingMask(false);
          setCompositeTrigger((c) => c + 1);
          broadcastLayerUpsert(created, 0);
          showToast(`Created ${created.name}`);
        } else {
          const owner = sharedLayerOwners.find((o) => o.id === ownerId);
          showToast(`${owner?.name || 'This user'} has no layers yet`);
        }
        return;
      }

      const curIdx = matching.findIndex((l) => l.id === activeLayerId);
      const nextLayer = matching[(curIdx + 1) % matching.length];
      setActiveLayerId(nextLayer.id);
      setEditingMask(false);
      const ownerLabel =
        ownerId === '__shared__'
          ? 'Shared'
          : sharedLayerOwners.find((o) => o.id === ownerId)?.name || 'User';
      showToast(`${ownerLabel} · ${nextLayer.name} (${((curIdx + 1) % matching.length) + 1}/${matching.length})`);
    },
    [
      sharedLayerOwners,
      activeLayerId,
      collab.clientId,
      getCurrentOwnerMeta,
      docWidth,
      docHeight,
      broadcastLayerUpsert,
      showToast,
    ],
  );

  const addSharedUnownedLayer = useCallback(() => {
    const newLayer: Layer = {
      id: uid('lyr'),
      name: `Shared Layer ${layersRef.current.length + 1}`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: createOffscreenCanvas(docWidth, docHeight),
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    const next = [newLayer, ...layersRef.current];
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(newLayer.id);
    setEditingMask(false);
    setCompositeTrigger((c) => c + 1);
    pushHistory(`New ${newLayer.name}`, next, docWidth, docHeight, newLayer.id);
    broadcastLayerUpsert(newLayer, 0);
    showToast(`Added ${newLayer.name} (Shared Canvas)`);
  }, [docWidth, docHeight, pushHistory, broadcastLayerUpsert, showToast]);

  const broadcastLayerCanvasDelta = useCallback(
    (layer: Layer) => {
      if (workspaceMode !== 'shared') return;
      if (layer.type !== 'raster') {
        const idx = layersRef.current.findIndex((l) => l.id === layer.id);
        broadcastLayerUpsert(layer, Math.max(0, idx));
        return;
      }
      collab.broadcastEvent('layer:pixel-delta', {
        layerId: layer.id,
        isMask: false,
        x: 0,
        y: 0,
        width: layer.canvas.width,
        height: layer.canvas.height,
        dataUrl: layer.canvas.toDataURL('image/png'),
      });
    },
    [workspaceMode, collab, broadcastLayerUpsert],
  );

  const recordSavedSharedWorkspace = useCallback(
    (code: string, name: string, displayName: string, role: 'host' | 'member') => {
      setSavedSharedWorkspaces((prev) => {
        const next = upsertSavedSharedWorkspace(prev, { code, name, displayName, role });
        persistSavedSharedWorkspaces(next);
        return next;
      });
    },
    [],
  );

  const handleTogglePinSavedWorkspace = useCallback((code: string) => {
    setSavedSharedWorkspaces((prev) => {
      const next = togglePinSavedSharedWorkspace(prev, code);
      persistSavedSharedWorkspaces(next);
      return next;
    });
  }, []);

  const handleRemoveSavedWorkspace = useCallback((code: string) => {
    setSavedSharedWorkspaces((prev) => {
      const next = removeSavedSharedWorkspace(prev, code);
      persistSavedSharedWorkspaces(next);
      return next;
    });
  }, []);

  // Shared Workspace Switcher API calls
  const handleCreateSharedWorkspace = useCallback(
    async (wsName: string, displayName: string): Promise<string | null> => {
      try {
        setCollabName(displayName);
        setHiddenOwnerIds([]);
        provisionedPersonalLayerRef.current = null;
        const serialized = buildSerializedProject(docId, docName, docWidth, docHeight, dpi, activeLayerId, layersRef.current);
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch('/api/workspaces', {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: wsName, payload: serialized }),
        });
        const data = await res.json();
        if (!res.ok) return data.error || 'Could not create shared workspace';
        const code = data.workspace.code as string;
        const resolvedName = (data.workspace.name || wsName) as string;
        setWorkspaceMode('shared');
        setWorkspaceCode(code);
        setWorkspaceName(resolvedName);
        recordSavedSharedWorkspace(code, resolvedName, displayName, 'host');
        const url = new URL(window.location.href);
        url.searchParams.set('workspace', code);
        window.history.replaceState({}, '', url.toString());
        showToast(`Created Shared Workspace ${code} — saved to your workspaces list!`);
        return null;
      } catch {
        return 'Network error while creating shared workspace.';
      }
    },
    [docId, docName, docWidth, docHeight, dpi, activeLayerId, authToken, recordSavedSharedWorkspace, showToast],
  );

  const handleJoinSharedWorkspace = useCallback(
    async (code: string, displayName: string): Promise<string | null> => {
      try {
        const clean = code.trim().toUpperCase();
        setCollabName(displayName);
        setHiddenOwnerIds([]);
        provisionedPersonalLayerRef.current = null;
        const res = await fetch(`/api/workspaces/${encodeURIComponent(clean)}`);
        const data = await res.json();
        if (!res.ok) return data.error || 'Shared workspace code not found.';
        const ws = data.workspace;
        const payload = data.payload ?? ws?.payload;
        if (payload && Array.isArray(payload.layers) && payload.layers.length > 0) {
          const restored = await deserializeLayers(payload.layers, payload.width, payload.height);
          setDocId(payload.id || uid('prj'));
          setDocName(payload.name || ws.name || 'Shared_Document');
          setDocWidth(payload.width);
          setDocHeight(payload.height);
          setDpi(payload.dpi || 72);
          layersRef.current = restored;
          setLayers(restored);
          setActiveLayerId(payload.activeLayerId || restored[0]?.id || '');
          setCompositeTrigger((c) => c + 1);
          fitCanvasToViewport(payload.width, payload.height);
        }
        const resolvedName = (ws.name || 'Shared Workspace') as string;
        setWorkspaceMode('shared');
        setWorkspaceCode(ws.code);
        setWorkspaceName(resolvedName);
        recordSavedSharedWorkspace(ws.code, resolvedName, displayName, 'member');
        const url = new URL(window.location.href);
        url.searchParams.set('workspace', ws.code);
        window.history.replaceState({}, '', url.toString());
        showToast(`Joined Shared Workspace ${ws.code}`);
        return null;
      } catch {
        return 'Network error while joining shared workspace.';
      }
    },
    [fitCanvasToViewport, recordSavedSharedWorkspace, showToast],
  );

  const handleSwitchToPersonal = useCallback(() => {
    setWorkspaceMode('personal');
    setWorkspaceCode(null);
    setHiddenOwnerIds([]);
    provisionedPersonalLayerRef.current = null;
    const url = new URL(window.location.href);
    url.searchParams.delete('workspace');
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
    showToast('Switched to Personal Local Workspace');
  }, [showToast]);

  const handleSyncWorkspaceSnapshot = useCallback(async () => {
    if (workspaceMode !== 'shared' || !workspaceCode) return;
    try {
      const serialized = await buildSerializedProjectAsync(
        docId,
        docName,
        docWidth,
        docHeight,
        dpi,
        activeLayerId,
        layersRef.current,
      );
      collab.sendStateSync(serialized);
      const res = await fetch(`/api/workspaces/${encodeURIComponent(workspaceCode)}/snapshot`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ payload: serialized }),
      });
      if (res.ok) showToast(`Synced canvas snapshot to ${workspaceCode}`);
      else showToast('Failed to sync snapshot');
    } catch {
      showToast('Network error syncing snapshot');
    }
  }, [workspaceMode, workspaceCode, docId, docName, docWidth, docHeight, dpi, activeLayerId, collab, showToast]);

  // Auto-join shared workspace if ?workspace=CODE is present in URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('workspace');
    if (code && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(code.trim())) {
      handleJoinSharedWorkspace(code.trim().toUpperCase(), 'Guest Designer');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Layer Mutations
  const updateLayer = useCallback(
    (id: string, patch: Partial<Layer>, broadcast = true) => {
      setLayers((prev) => {
        const next = prev.map((l) => {
          if (l.id !== id) return l;
          const updated = { ...l, ...patch };
          updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
          return updated;
        });
        layersRef.current = next;
        return next;
      });
      setCompositeTrigger((c) => c + 1);
      setCloudSynced(false);
      if (broadcast && workspaceMode === 'shared') {
        const safePatch: Record<string, unknown> = {};
        if (patch.name !== undefined) safePatch.name = patch.name;
        if (patch.visible !== undefined) safePatch.visible = patch.visible;
        if (patch.locked !== undefined) safePatch.locked = patch.locked;
        if (patch.positionLocked !== undefined) safePatch.positionLocked = patch.positionLocked;
        if (patch.alphaLock !== undefined) safePatch.alphaLock = patch.alphaLock;
        if (patch.clippingMask !== undefined) safePatch.clippingMask = patch.clippingMask;
        if (patch.colorTag !== undefined) safePatch.colorTag = patch.colorTag;
        if (patch.opacity !== undefined) safePatch.opacity = patch.opacity;
        if (patch.fillOpacity !== undefined) safePatch.fillOpacity = patch.fillOpacity;
        if (patch.blendMode !== undefined) safePatch.blendMode = patch.blendMode;
        if (patch.x !== undefined) safePatch.x = patch.x;
        if (patch.y !== undefined) safePatch.y = patch.y;
        if (patch.parentId !== undefined) safePatch.parentId = patch.parentId;
        if (patch.expanded !== undefined) safePatch.expanded = patch.expanded;
        if (patch.maskEnabled !== undefined) safePatch.maskEnabled = patch.maskEnabled;
        if (patch.textData !== undefined) safePatch.textData = patch.textData;
        if (patch.vectorShapes !== undefined) safePatch.vectorShapes = patch.vectorShapes;
        if (patch.adjustment !== undefined) safePatch.adjustment = patch.adjustment;
        if (patch.effects !== undefined) safePatch.effects = patch.effects;
        if (patch.blendIf !== undefined) safePatch.blendIf = patch.blendIf;
        if (patch.smartObject !== undefined) safePatch.smartObject = patch.smartObject;
        if (patch.isReference !== undefined) safePatch.isReference = patch.isReference;
        if (patch.drawingAssisted !== undefined) safePatch.drawingAssisted = patch.drawingAssisted;
        if (patch.ownerId !== undefined) safePatch.ownerId = patch.ownerId;
        if (patch.ownerName !== undefined) safePatch.ownerName = patch.ownerName;
        if (patch.ownerColor !== undefined) safePatch.ownerColor = patch.ownerColor;
        if (Object.keys(safePatch).length > 0) {
          collab.broadcastEvent('layer:update', { id, patch: safePatch });
        }
      }
    },
    [docWidth, docHeight, workspaceMode, collab],
  );

  const addRasterLayer = useCallback(() => {
    const ownerMeta = getCurrentOwnerMeta();
    const newLayer: Layer = {
      id: uid('lyr'),
      name: ownerMeta.ownerName
        ? `${ownerMeta.ownerName} Layer ${layersRef.current.filter((l) => l.ownerId === ownerMeta.ownerId).length + 1}`
        : `Layer ${layersRef.current.length + 1}`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: createOffscreenCanvas(docWidth, docHeight),
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
      ...ownerMeta,
    };
    const next = [newLayer, ...layersRef.current];
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(newLayer.id);
    setEditingMask(false);
    setCompositeTrigger((c) => c + 1);
    pushHistory(`New ${newLayer.name}`, next, docWidth, docHeight, newLayer.id);
    broadcastLayerUpsert(newLayer, 0);
    showToast(`Added ${newLayer.name}`);
  }, [docWidth, docHeight, getCurrentOwnerMeta, pushHistory, broadcastLayerUpsert, showToast]);

  const addVectorLayer = useCallback(() => {
    const ownerMeta = getCurrentOwnerMeta();
    const newLayer: Layer = {
      id: uid('lyr_vec'),
      name: `Vector Layer ${layersRef.current.length + 1}`,
      type: 'vector',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: createOffscreenCanvas(1, 1),
      maskEnabled: false,
      vectorShapes: [],
      effects: createDefaultLayerEffects(),
      ...ownerMeta,
    };
    const next = [newLayer, ...layersRef.current];
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(newLayer.id);
    setEditingMask(false);
    setActiveTool('shape-rect');
    pushHistory(`New ${newLayer.name}`, next, docWidth, docHeight, newLayer.id);
    broadcastLayerUpsert(newLayer, 0);
    showToast('Added Vector Layer — drag on canvas to draw shapes');
  }, [docWidth, docHeight, getCurrentOwnerMeta, pushHistory, broadcastLayerUpsert, showToast]);

  const addAdjustmentLayer = useCallback(
    (kind: AdjustmentKind) => {
      const label = ADJUSTMENT_LABELS[kind];
      const ownerMeta = getCurrentOwnerMeta();
      const newLayer: Layer = {
        id: uid('lyr_adj'),
        name: label,
        type: 'adjustment',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        canvas: createOffscreenCanvas(1, 1),
        maskEnabled: false,
        adjustment: createDefaultAdjustmentData(kind),
        effects: createDefaultLayerEffects(),
        ...ownerMeta,
      };
      const activeIdx = layersRef.current.findIndex((l) => l.id === activeLayerId);
      const insertAt = activeIdx >= 0 ? activeIdx : 0;
      const next = [...layersRef.current];
      next.splice(insertAt, 0, newLayer);
      layersRef.current = next;
      setLayers(next);
      setActiveLayerId(newLayer.id);
      setEditingMask(false);
      setMidTab('properties');
      setShowRightPanel(true);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Add ${label} Adjustment`, next, docWidth, docHeight, newLayer.id);
      broadcastLayerUpsert(newLayer, insertAt);
      showToast(`Added live ${label} Adjustment Layer`);
    },
    [activeLayerId, docWidth, docHeight, getCurrentOwnerMeta, pushHistory, broadcastLayerUpsert, showToast],
  );

  const addLayerGroup = useCallback(() => {
    const groupCount = layersRef.current.filter((l) => l.type === 'group').length + 1;
    const groupId = uid('grp');
    const ownerMeta = getCurrentOwnerMeta();
    const groupLayer: Layer = {
      id: groupId,
      name: `Group ${groupCount}`,
      type: 'group',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: createOffscreenCanvas(1, 1),
      maskEnabled: false,
      expanded: true,
      effects: createDefaultLayerEffects(),
      ...ownerMeta,
    };
    const activeIdx = layersRef.current.findIndex((l) => l.id === activeLayerId);
    const active = activeIdx >= 0 ? layersRef.current[activeIdx] : null;
    let next: Layer[];
    if (active && active.type !== 'group' && !active.parentId) {
      next = layersRef.current.map((l) => (l.id === active.id ? { ...l, parentId: groupId } : l));
      next.splice(activeIdx, 0, groupLayer);
      broadcastLayerUpsert(groupLayer, activeIdx);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('layer:update', { id: active.id, patch: { parentId: groupId } });
      }
    } else {
      next = [groupLayer, ...layersRef.current];
      broadcastLayerUpsert(groupLayer, 0);
    }
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(groupId);
    setEditingMask(false);
    setCompositeTrigger((c) => c + 1);
    pushHistory(`New ${groupLayer.name}`, next, docWidth, docHeight, groupId);
    showToast(`Created ${groupLayer.name}`);
  }, [activeLayerId, docWidth, docHeight, getCurrentOwnerMeta, pushHistory, broadcastLayerUpsert, workspaceMode, collab, showToast]);

  const addOrToggleLayerMask = useCallback(
    (layerId: string) => {
      const target = layersRef.current.find((l) => l.id === layerId);
      if (!target) return;
      if (!target.maskCanvas || !target.maskEnabled) {
        const maskC = createOffscreenCanvas(docWidth, docHeight);
        const mctx = maskC.getContext('2d');
        if (mctx) {
          mctx.fillStyle = '#ffffff';
          mctx.fillRect(0, 0, docWidth, docHeight);
        }
        const next = layersRef.current.map((l) =>
          l.id === layerId ? { ...l, maskEnabled: true, maskCanvas: maskC } : l,
        );
        const updatedLayer = next.find((l) => l.id === layerId);
        const idx = next.findIndex((l) => l.id === layerId);
        layersRef.current = next;
        setLayers(next);
        setActiveLayerId(layerId);
        setEditingMask(true);
        setCompositeTrigger((c) => c + 1);
        pushHistory(`Add Layer Mask (${target.name})`, next, docWidth, docHeight, layerId);
        if (updatedLayer) broadcastLayerUpsert(updatedLayer, Math.max(0, idx));
        showToast('Layer Mask active — paint Black to hide, White to reveal');
      } else {
        setActiveLayerId(layerId);
        setEditingMask((v) => {
          const nextVal = !v;
          showToast(nextVal ? 'Editing Layer Mask (Black hides, White reveals)' : 'Editing Layer Pixels');
          return nextVal;
        });
      }
    },
    [docWidth, docHeight, pushHistory, broadcastLayerUpsert, showToast],
  );

  const removeLayerMask = useCallback(
    (layerId: string) => {
      const next = layersRef.current.map((l) =>
        l.id === layerId ? { ...l, maskEnabled: false, maskCanvas: undefined } : l,
      );
      const updatedLayer = next.find((l) => l.id === layerId);
      const idx = next.findIndex((l) => l.id === layerId);
      layersRef.current = next;
      setLayers(next);
      setEditingMask(false);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Remove Layer Mask', next, docWidth, docHeight, layerId);
      if (updatedLayer) broadcastLayerUpsert(updatedLayer, Math.max(0, idx));
      showToast('Removed Layer Mask');
    },
    [docWidth, docHeight, pushHistory, broadcastLayerUpsert, showToast],
  );

  const placeTextLayer = useCallback(
    (x: number, y: number, content: string) => {
      const ownerMeta = getCurrentOwnerMeta();
      const newLayer: Layer = {
        id: uid('lyr_txt'),
        name: content.slice(0, 22) || 'Type Layer',
        type: 'text',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        canvas: createOffscreenCanvas(1, 1),
        maskEnabled: false,
        textData: {
          content,
          fontFamily: textOpts.fontFamily,
          fontSize: textOpts.fontSize,
          fontWeight: textOpts.fontWeight,
          fontStyle: textOpts.fontStyle,
          color: fgColor,
          align: textOpts.align,
          letterSpacing: textOpts.letterSpacing ?? 0,
          lineHeight: textOpts.lineHeight ?? 1.25,
          warpStyle: textOpts.warpStyle,
          warpBend: textOpts.warpBend,
          pathMode: textOpts.pathMode ?? 'none',
          pathRadius: textOpts.pathRadius ?? 160,
          pathOffset: textOpts.pathOffset ?? 0,
          pathFlip: textOpts.pathFlip ?? false,
          strokeColor: textOpts.strokeColor ?? '#000000',
          strokeWidth: textOpts.strokeWidth ?? 0,
          x,
          y,
        },
        effects: createDefaultLayerEffects(),
        ...ownerMeta,
      };
      newLayer.thumbnail = generateLayerThumbnail(newLayer, docWidth, docHeight);
      const next = [newLayer, ...layersRef.current];
      layersRef.current = next;
      setLayers(next);
      setActiveLayerId(newLayer.id);
      setEditingMask(false);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Type "${content.slice(0, 14)}"`, next, docWidth, docHeight, newLayer.id);
      broadcastLayerUpsert(newLayer, 0);
      showToast('Created Type Layer');
      return newLayer.id;
    },
    [docWidth, docHeight, textOpts, fgColor, getCurrentOwnerMeta, pushHistory, broadcastLayerUpsert, showToast],
  );

  const updateExistingTextLayer = useCallback(
    (layerId: string, content: string) => {
      const target = layersRef.current.find((l) => l.id === layerId && l.type === 'text' && l.textData);
      if (!target || !target.textData) return;
      let updatedLayer: Layer | null = null;
      const next = layersRef.current.map((l) => {
        if (l.id !== layerId || !l.textData) return l;
        const updated: Layer = {
          ...l,
          name: content.slice(0, 22) || l.name,
          textData: {
            ...l.textData,
            content,
            fontFamily: textOpts.fontFamily,
            fontSize: textOpts.fontSize,
            fontWeight: textOpts.fontWeight,
            fontStyle: textOpts.fontStyle,
            align: textOpts.align,
            letterSpacing: textOpts.letterSpacing ?? 0,
            lineHeight: textOpts.lineHeight ?? 1.25,
            warpStyle: textOpts.warpStyle,
            warpBend: textOpts.warpBend,
            pathMode: textOpts.pathMode ?? l.textData.pathMode ?? 'none',
            pathRadius: textOpts.pathRadius ?? l.textData.pathRadius ?? 160,
            pathOffset: textOpts.pathOffset ?? l.textData.pathOffset ?? 0,
            pathFlip: textOpts.pathFlip ?? l.textData.pathFlip ?? false,
            strokeColor: textOpts.strokeColor ?? l.textData.strokeColor,
            strokeWidth: textOpts.strokeWidth ?? l.textData.strokeWidth,
            color: fgColor,
          },
        };
        updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
        updatedLayer = updated;
        return updated;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Edit Type "${content.slice(0, 14)}"`, next, docWidth, docHeight, layerId);
      if (updatedLayer && workspaceMode === 'shared') {
        collab.broadcastEvent('layer:update', {
          id: layerId,
          patch: { name: (updatedLayer as Layer).name, textData: (updatedLayer as Layer).textData },
        });
      }
      showToast('Updated Type Layer');
    },
    [docWidth, docHeight, textOpts, fgColor, pushHistory, workspaceMode, collab, showToast],
  );

  const handleSyncTextStyle = useCallback(
    (opts: Partial<TextToolOptions>, color?: string) => {
      if (Object.keys(opts).length > 0) {
        setTextOpts((prev) => ({ ...prev, ...opts }));
      }
      if (color) {
        setFgColor(color);
      }
    },
    [setFgColor],
  );

  const handleEditTextOnCanvas = useCallback((layerId: string) => {
    setActiveLayerId(layerId);
    setActiveTool('text');
    setEditingMask(false);
    setTextEditTrigger({ layerId, nonce: Date.now() });
  }, []);

  const createAndEditTextLayer = useCallback(
    (defaultText = 'Type here') => {
      const id = placeTextLayer(Math.round(docWidth * 0.15), Math.round(docHeight * 0.2), defaultText);
      setActiveTool('text');
      window.setTimeout(() => {
        setTextEditTrigger({ layerId: id, nonce: Date.now() });
      }, 20);
    },
    [docWidth, docHeight, placeTextLayer],
  );

  const duplicateLayerInPlace = useCallback(
    (layerId: string): Layer | null => {
      const idx = layersRef.current.findIndex((l) => l.id === layerId);
      if (idx < 0) return null;
      const src = layersRef.current[idx];
      const copy: Layer = {
        ...src,
        id: uid('lyr'),
        name: `${src.name} copy`,
        canvas: cloneCanvas(src.canvas),
        maskCanvas: src.maskCanvas ? cloneCanvas(src.maskCanvas) : undefined,
        vectorShapes: src.vectorShapes ? src.vectorShapes.map((s) => ({ ...s, id: uid('shp') })) : undefined,
        textData: src.textData ? { ...src.textData } : undefined,
        effects: JSON.parse(JSON.stringify(src.effects)),
      };
      const next = [...layersRef.current];
      next.splice(idx, 0, copy);
      layersRef.current = next;
      setLayers(next);
      setActiveLayerId(copy.id);
      setCompositeTrigger((c) => c + 1);
      return copy;
    },
    [],
  );

  const addVectorShape = useCallback(
    (shape: VectorShape) => {
      const active = layersRef.current.find((l) => l.id === activeLayerId);
      let next: Layer[];
      let targetId: string;

      if (active && active.type === 'vector' && !active.locked) {
        targetId = active.id;
        next = layersRef.current.map((l) => {
          if (l.id !== active.id) return l;
          const updated = { ...l, vectorShapes: [...(l.vectorShapes || []), shape] };
          updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
          return updated;
        });
      } else {
        targetId = uid('lyr_shp');
        const ownerMeta = getCurrentOwnerMeta();
        const newLayer: Layer = {
          id: targetId,
          name: `${shape.kind.charAt(0).toUpperCase() + shape.kind.slice(1)} ${layersRef.current.length + 1}`,
          type: 'vector',
          visible: true,
          locked: false,
          opacity: 100,
          fillOpacity: 100,
          blendMode: 'normal',
          x: 0,
          y: 0,
          width: docWidth,
          height: docHeight,
          canvas: createOffscreenCanvas(1, 1),
          maskEnabled: false,
          vectorShapes: [shape],
          effects: createDefaultLayerEffects(),
          ...ownerMeta,
        };
        newLayer.thumbnail = generateLayerThumbnail(newLayer, docWidth, docHeight);
        next = [newLayer, ...layersRef.current];
      }

      layersRef.current = next;
      setLayers(next);
      setActiveLayerId(targetId);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Add Vector ${shape.kind}`, next, docWidth, docHeight, targetId);
      if (workspaceMode === 'shared') {
        const ownerMeta = getCurrentOwnerMeta();
        collab.broadcastEvent('vector:add', { layerId: targetId, shape, ...ownerMeta });
      }
    },
    [activeLayerId, docWidth, docHeight, getCurrentOwnerMeta, pushHistory, workspaceMode, collab],
  );

  const addVectorShapesBatch = useCallback(
    (shapes: VectorShape[], label: string) => {
      if (shapes.length === 0) return;
      const targetId = uid('lyr_trace');
      const newLayer: Layer = {
        id: targetId,
        name: label,
        type: 'vector',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        canvas: createOffscreenCanvas(1, 1),
        maskEnabled: false,
        vectorShapes: shapes,
        effects: createDefaultLayerEffects(),
      };
      newLayer.thumbnail = generateLayerThumbnail(newLayer, docWidth, docHeight);
      const next = [newLayer, ...layersRef.current];
      setLayers(next);
      setActiveLayerId(targetId);
      setEditingMask(false);
      setCompositeTrigger((c) => c + 1);
      pushHistory(label, next, docWidth, docHeight, targetId);
      showToast(`Created "${label}" (${shapes.length} editable Bezier paths)`);
    },
    [docWidth, docHeight, pushHistory, showToast],
  );

  const updateLayerVectorShapes = useCallback(
    (layerId: string, shapes: VectorShape[], recordHistory = false) => {
      const next = layersRef.current.map((l) => {
        if (l.id !== layerId) return l;
        const updated = { ...l, vectorShapes: shapes };
        updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
        return updated;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      if (recordHistory) {
        pushHistory('Edit Vector Path', next, docWidth, docHeight, layerId);
      }
    },
    [docWidth, docHeight, pushHistory],
  );

  const commitPenPath = useCallback(
    (closed: boolean) => {
      if (penAnchors.length < 2) {
        setPenAnchors([]);
        return;
      }
      addVectorShape({
        id: uid('path'),
        kind: 'path',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        fill: shapeOpts.fillColor,
        fillEnabled: closed && shapeOpts.fillEnabled,
        stroke: shapeOpts.strokeColor,
        strokeWidth: Math.max(1, shapeOpts.strokeWidth),
        cornerRadius: 0,
        sides: 0,
        anchors: penAnchors,
        closed,
      });
      setPenAnchors([]);
      showToast(closed ? 'Closed Bezier Vector Path' : 'Created Open Bezier Path');
    },
    [penAnchors, docWidth, docHeight, shapeOpts, addVectorShape, showToast],
  );

  // Free Transform (Ctrl+T) + 4-Corner Perspective Warp + 3×3 Bezier Mesh Warp
  const startFreeTransform = useCallback(
    (explicitLayerId?: string | unknown, initialMode: 'affine' | 'perspective' | 'mesh' = 'affine') => {
      const targetId = typeof explicitLayerId === 'string' ? explicitLayerId : activeLayerId;
      const active = layersRef.current.find((l) => l.id === targetId);
      if (!active || active.locked) {
        showToast('Select an unlocked layer to Transform or Warp');
        return;
      }
      const w = active.width || docWidth;
      const h = active.height || docHeight;
      setFreeTransform({
        layerId: active.id,
        x: active.x,
        y: active.y,
        width: w,
        height: h,
        scaleX: 1,
        scaleY: 1,
        rotationDeg: 0,
        mode: initialMode,
        corners: initialMode === 'perspective' ? createDefaultCorners(w, h) : undefined,
        meshPoints: initialMode === 'mesh' ? createDefaultMeshPoints(w, h) : undefined,
        warpPreset: 'custom',
      });
      showToast(
        initialMode === 'perspective'
          ? 'Perspective Warp active — drag the 4 corner pins, then press Enter'
          : initialMode === 'mesh'
            ? '3×3 Mesh Warp active — drag lattice nodes or choose a preset, then press Enter'
            : 'Free Transform active — drag handles, then press Enter to commit',
      );
    },
    [activeLayerId, docWidth, docHeight, showToast],
  );

  const commitFreeTransform = useCallback(() => {
    if (!freeTransform) return;
    const target = layersRef.current.find((l) => l.id === freeTransform.layerId);
    if (!target) {
      setFreeTransform(null);
      return;
    }
    const cx = target.x + (target.width || docWidth) / 2;
    const cy = target.y + (target.height || docHeight) / 2;
    const targetCx = freeTransform.x + (freeTransform.width * freeTransform.scaleX) / 2;
    const targetCy = freeTransform.y + (freeTransform.height * freeTransform.scaleY) / 2;
    const isWarpMode = freeTransform.mode === 'perspective' || freeTransform.mode === 'mesh';

    const next = layersRef.current.map((l) => {
      if (l.id !== target.id) return l;

      if (isWarpMode) {
        // Full-resolution Perspective / 3×3 Cubic Bezier Mesh Warp commit
        let sourceCanvas = l.canvas;
        if (l.type !== 'raster' || l.x !== 0 || l.y !== 0) {
          sourceCanvas = createOffscreenCanvas(docWidth, docHeight);
          const sCtx = sourceCanvas.getContext('2d');
          if (sCtx) {
            if (l.type === 'raster') {
              sCtx.drawImage(l.canvas, l.x, l.y);
            } else {
              drawSingleLayer(sCtx, l, null, layersRef.current);
            }
          }
        }
        const warped = renderWarpedLayerToCanvas(sourceCanvas, freeTransform);
        const transformed: Layer = {
          ...l,
          type: 'raster',
          x: 0,
          y: 0,
          width: warped.width,
          height: warped.height,
          canvas: warped,
          smartObject: undefined,
        };
        transformed.thumbnail = generateLayerThumbnail(transformed, docWidth, docHeight);
        return transformed;
      }

      if (l.type === 'raster') {
        const out = createOffscreenCanvas(docWidth, docHeight);
        const ctx = out.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.translate(targetCx, targetCy);
          ctx.rotate(((freeTransform.rotationDeg || 0) * Math.PI) / 180);
          ctx.scale(freeTransform.scaleX, freeTransform.scaleY);
          ctx.translate(-cx, -cy);
          ctx.drawImage(l.canvas, l.x, l.y);
          ctx.restore();
        }
        const transformed: Layer = { ...l, x: 0, y: 0, canvas: out };
        transformed.thumbnail = generateLayerThumbnail(transformed, docWidth, docHeight);
        return transformed;
      }
      if (l.type === 'vector' && l.vectorShapes) {
        const newShapes: VectorShape[] = l.vectorShapes.map((s) => {
          if (s.kind === 'path' && s.anchors) {
            return {
              ...s,
              anchors: s.anchors.map((a) => {
                const p = transformPoint(a.x, a.y, cx, cy, freeTransform);
                const cp1 =
                  a.cp1x !== undefined && a.cp1y !== undefined
                    ? transformPoint(a.cp1x, a.cp1y, cx, cy, freeTransform)
                    : undefined;
                const cp2 =
                  a.cp2x !== undefined && a.cp2y !== undefined
                    ? transformPoint(a.cp2x, a.cp2y, cx, cy, freeTransform)
                    : undefined;
                return {
                  x: p.x,
                  y: p.y,
                  ...(cp1 ? { cp1x: cp1.x, cp1y: cp1.y } : {}),
                  ...(cp2 ? { cp2x: cp2.x, cp2y: cp2.y } : {}),
                };
              }),
            };
          }
          const topLeft = transformPoint(s.x, s.y, cx, cy, freeTransform);
          return {
            ...s,
            x: topLeft.x,
            y: topLeft.y,
            width: Math.max(4, s.width * freeTransform.scaleX),
            height: Math.max(4, s.height * freeTransform.scaleY),
          };
        });
        const transformed: Layer = { ...l, vectorShapes: newShapes };
        transformed.thumbnail = generateLayerThumbnail(transformed, docWidth, docHeight);
        return transformed;
      }
      if (l.type === 'text' && l.textData) {
        const p = transformPoint(l.textData.x, l.textData.y, cx, cy, freeTransform);
        const avgScale = (Math.abs(freeTransform.scaleX) + Math.abs(freeTransform.scaleY)) / 2;
        const transformed: Layer = {
          ...l,
          textData: {
            ...l.textData,
            x: Math.round(p.x),
            y: Math.round(p.y),
            fontSize: Math.max(8, Math.round(l.textData.fontSize * avgScale)),
          },
        };
        transformed.thumbnail = generateLayerThumbnail(transformed, docWidth, docHeight);
        return transformed;
      }
      return l;
    });

    setLayers(next);
    setFreeTransform(null);
    setCompositeTrigger((c) => c + 1);
    const label =
      freeTransform.mode === 'perspective'
        ? 'Perspective Warp'
        : freeTransform.mode === 'mesh'
          ? 'Mesh Warp'
          : 'Free Transform';
    pushHistory(label, next, docWidth, docHeight, target.id);
    const transformedLayer = next.find((l) => l.id === target.id);
    if (transformedLayer) broadcastLayerCanvasDelta(transformedLayer);
    showToast(`Committed ${label}`);
  }, [freeTransform, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast]);

  // Clipboard Copy / Cut / Paste + Fill / Clear with Full Pixel-Mask & Path Selection Support
  const clearSelectionOrLayer = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active || active.locked || active.type !== 'raster') return;
    const ctx = active.canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    if (selection && selection.type === 'mask' && selection.mask) {
      const maskC = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(maskC, -active.x, -active.y);
    } else if (selection) {
      applySelectionClip(ctx, selection, active.x, active.y, docWidth, docHeight);
      ctx.clearRect(0, 0, active.canvas.width, active.canvas.height);
    } else {
      ctx.clearRect(0, 0, active.canvas.width, active.canvas.height);
    }
    ctx.restore();
    const next = layersRef.current.map((l) =>
      l.id === active.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
    );
    setLayers(next);
    setCompositeTrigger((c) => c + 1);
    pushHistory(selection ? 'Clear Selection' : 'Clear Layer', next, docWidth, docHeight, active.id);
    broadcastLayerCanvasDelta(active);
    showToast(selection ? 'Cleared selected pixels' : `Cleared ${active.name}`);
  }, [activeLayerId, selection, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast]);

  const fillSelectionOrLayer = useCallback(
    (colorHex: string, label: string) => {
      const active = layersRef.current.find((l) => l.id === activeLayerId);
      if (!active || active.locked || active.type !== 'raster') return;
      const targetCanvas = editingMask && active.maskEnabled && active.maskCanvas ? active.maskCanvas : active.canvas;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      if (selection && selection.type === 'mask' && selection.mask) {
        const maskC = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
        const fillTmp = createOffscreenCanvas(targetCanvas.width, targetCanvas.height);
        const fctx = fillTmp.getContext('2d');
        if (fctx) {
          fctx.fillStyle = colorHex;
          fctx.fillRect(0, 0, fillTmp.width, fillTmp.height);
          fctx.globalCompositeOperation = 'destination-in';
          fctx.drawImage(maskC, editingMask ? 0 : -active.x, editingMask ? 0 : -active.y);
          ctx.drawImage(fillTmp, 0, 0);
        }
      } else {
        if (selection) applySelectionClip(ctx, selection, active.x, active.y, docWidth, docHeight);
        ctx.fillStyle = colorHex;
        ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      }
      ctx.restore();
      const next = layersRef.current.map((l) =>
        l.id === active.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(label, next, docWidth, docHeight, active.id);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('layer:pixel-delta', {
          layerId: active.id,
          isMask: Boolean(editingMask && active.maskEnabled && active.maskCanvas),
          x: 0,
          y: 0,
          width: targetCanvas.width,
          height: targetCanvas.height,
          dataUrl: targetCanvas.toDataURL('image/png'),
        });
      }
      showToast(label);
    },
    [activeLayerId, editingMask, selection, docWidth, docHeight, pushHistory, workspaceMode, collab, showToast],
  );

  const handleCopy = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active) return;
    const clip = createOffscreenCanvas(docWidth, docHeight);
    const ctx = clip.getContext('2d');
    if (!ctx) return;
    ctx.save();
    if (selection && selection.type === 'mask' && selection.mask) {
      drawSingleLayer(ctx, active);
      ctx.globalCompositeOperation = 'destination-in';
      const maskC = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
      ctx.drawImage(maskC, 0, 0);
    } else {
      if (selection) applySelectionClip(ctx, selection, 0, 0, docWidth, docHeight);
      drawSingleLayer(ctx, active);
    }
    ctx.restore();
    clipboardCanvasRef.current = clip;
    showToast(selection ? 'Copied selection' : `Copied "${active.name}"`);
  }, [activeLayerId, docWidth, docHeight, selection, showToast]);

  const handleCopyMerged = useCallback(() => {
    const comp = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(comp, layersRef.current, docWidth, docHeight, channels, undefined, null, null, proofMode, canvasPaper);
    const clip = createOffscreenCanvas(docWidth, docHeight);
    const ctx = clip.getContext('2d');
    if (!ctx) return;
    ctx.save();
    if (selection && selection.type === 'mask' && selection.mask) {
      ctx.drawImage(comp, 0, 0);
      ctx.globalCompositeOperation = 'destination-in';
      const maskC = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
      ctx.drawImage(maskC, 0, 0);
    } else {
      if (selection) applySelectionClip(ctx, selection, 0, 0, docWidth, docHeight);
      ctx.drawImage(comp, 0, 0);
    }
    ctx.restore();
    clipboardCanvasRef.current = clip;
    showToast(selection ? 'Copied merged selection (Shift+Ctrl+C)' : 'Copied merged visible canvas (Shift+Ctrl+C)');
  }, [docWidth, docHeight, selection, channels, proofMode, canvasPaper, showToast]);

  const handleCut = useCallback(() => {
    handleCopy();
    clearSelectionOrLayer();
  }, [handleCopy, clearSelectionOrLayer]);

  const handlePaste = useCallback(() => {
    const clip = clipboardCanvasRef.current;
    if (!clip) {
      showToast('Clipboard is empty — Copy a layer or selection first (Ctrl+C)');
      return;
    }
    const ownerMeta = getCurrentOwnerMeta();
    const pasted: Layer = {
      id: uid('lyr_paste'),
      name: `Pasted Layer ${layersRef.current.length + 1}`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: cloneCanvas(clip),
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
      ...ownerMeta,
    };
    pasted.thumbnail = generateLayerThumbnail(pasted, docWidth, docHeight);
    const next = [pasted, ...layersRef.current];
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(pasted.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Paste Layer', next, docWidth, docHeight, pasted.id);
    broadcastLayerUpsert(pasted, 0);
    showToast('Pasted into new layer');
  }, [docWidth, docHeight, getCurrentOwnerMeta, pushHistory, broadcastLayerUpsert, showToast]);

  const handleCutAndPaste = useCallback(() => {
    handleCopy();
    clearSelectionOrLayer();
    handlePaste();
    showToast('Cut & Pasted to new layer');
  }, [handleCopy, clearSelectionOrLayer, handlePaste, showToast]);

  const duplicateActiveLayer = useCallback(
    (explicitLayerId?: string | unknown) => {
      const targetId = typeof explicitLayerId === 'string' ? explicitLayerId : activeLayerId;
      const active = layersRef.current.find((l) => l.id === targetId);
      if (!active) return;
      const ownerMeta = getCurrentOwnerMeta();
      const copy: Layer = {
        ...active,
        ...ownerMeta,
        id: uid('lyr'),
        name: `${active.name} copy`,
        canvas: cloneCanvas(active.canvas),
        maskCanvas: active.maskCanvas ? cloneCanvas(active.maskCanvas) : undefined,
        vectorShapes: active.vectorShapes ? JSON.parse(JSON.stringify(active.vectorShapes)) : undefined,
        textData: active.textData ? { ...active.textData } : undefined,
        effects: JSON.parse(JSON.stringify(active.effects)),
      };
      const idx = layersRef.current.findIndex((l) => l.id === active.id);
      const insertAt = Math.max(0, idx);
      const next = [...layersRef.current];
      next.splice(insertAt, 0, copy);
      layersRef.current = next;
      setLayers(next);
      setActiveLayerId(copy.id);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Duplicate ${active.name}`, next, docWidth, docHeight, copy.id);
      broadcastLayerUpsert(copy, insertAt);
      showToast(`Duplicated ${active.name}`);
    },
    [activeLayerId, docWidth, docHeight, getCurrentOwnerMeta, pushHistory, broadcastLayerUpsert, showToast],
  );

  const deleteLayer = useCallback(
    (id: string) => {
      if (layersRef.current.length <= 1) {
        reportSettingConflict({
          code: 'last-layer-delete',
          title: "Can't delete the only remaining layer",
          reason: 'Every canvas needs at least one layer. Add a new pixel layer first if you want to remove this one.',
          actionLabel: 'New Pixel Layer',
          actionKind: 'new-raster-layer',
        });
        return;
      }
      const next = layersRef.current.filter((l) => l.id !== id);
      const nextActive = next[0].id;
      layersRef.current = next;
      setLayers(next);
      setActiveLayerId(nextActive);
      setEditingMask(false);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Delete Layer', next, docWidth, docHeight, nextActive);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('layer:delete', { id });
      }
    },
    [docWidth, docHeight, pushHistory, workspaceMode, collab, reportSettingConflict],
  );

  const moveLayerOrder = useCallback(
    (id: string, dir: 'up' | 'down') => {
      const idx = layersRef.current.findIndex((l) => l.id === id);
      if (idx === -1) return;
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= layersRef.current.length) return;
      const next = [...layersRef.current];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      layersRef.current = next;
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Reorder Layer', next, docWidth, docHeight, id, []);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('layer:reorder', { order: next.map((l) => l.id) });
      }
    },
    [docWidth, docHeight, pushHistory, workspaceMode, collab],
  );

  const reorderLayer = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      const fromIdx = layersRef.current.findIndex((l) => l.id === fromId);
      const toIdx = layersRef.current.findIndex((l) => l.id === toId);
      if (fromIdx === -1 || toIdx === -1) return;
      const next = [...layersRef.current];
      const [item] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, item);
      layersRef.current = next;
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Reorder Layer', next, docWidth, docHeight, fromId, []);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('layer:reorder', { order: next.map((l) => l.id) });
      }
    },
    [docWidth, docHeight, pushHistory, workspaceMode, collab],
  );

  const rasterizeLayer = useCallback(
    (id: string) => {
      let rasterized: Layer | null = null;
      const next = layersRef.current.map((l) => {
        if (l.id !== id || l.type === 'raster') return l;
        const c = createOffscreenCanvas(docWidth, docHeight);
        const ctx = c.getContext('2d');
        if (ctx) drawSingleLayer(ctx, l);
        const raster: Layer = {
          ...l,
          type: 'raster',
          x: 0,
          y: 0,
          canvas: c,
          vectorShapes: undefined,
          textData: undefined,
        };
        raster.thumbnail = generateLayerThumbnail(raster, docWidth, docHeight);
        rasterized = raster;
        return raster;
      });
      layersRef.current = next;
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Rasterize Layer', next, docWidth, docHeight, id);
      if (rasterized) {
        const idx = next.findIndex((l) => l.id === id);
        broadcastLayerUpsert(rasterized, Math.max(0, idx));
      }
      showToast('Rasterized layer to pixels');
    },
    [docWidth, docHeight, pushHistory, broadcastLayerUpsert, showToast],
  );

  const mergeDown = useCallback(
    (explicitLayerId?: string | unknown) => {
      const targetId = typeof explicitLayerId === 'string' ? explicitLayerId : activeLayerId;
      const idx = layersRef.current.findIndex((l) => l.id === targetId);
      if (idx === -1 || idx >= layersRef.current.length - 1) {
        reportSettingConflict({
          code: 'bottom-layer-merge',
          title: 'No layer below to merge into',
          reason: 'Merge Down combines the selected layer with the one directly underneath it. This layer is already at the bottom.',
        });
        return;
      }
      const upper = layersRef.current[idx];
      const lower = layersRef.current[idx + 1];
      const mergedCanvas = createOffscreenCanvas(docWidth, docHeight);
      compositeDocument(mergedCanvas, [upper, lower], docWidth, docHeight);
      const merged: Layer = {
        ...lower,
        type: 'raster',
        x: 0,
        y: 0,
        canvas: mergedCanvas,
        vectorShapes: undefined,
        textData: undefined,
        opacity: 100,
        fillOpacity: 100,
      };
      merged.thumbnail = generateLayerThumbnail(merged, docWidth, docHeight);
      const next = [...layersRef.current];
      next.splice(idx, 2, merged);
      layersRef.current = next;
      setLayers(next);
      setActiveLayerId(merged.id);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Merge Down', next, docWidth, docHeight, merged.id);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('layer:delete', { id: upper.id });
        broadcastLayerUpsert(merged, idx);
      }
      showToast('Merged layer down');
    },
    [activeLayerId, docWidth, docHeight, pushHistory, workspaceMode, collab, broadcastLayerUpsert, showToast, reportSettingConflict],
  );

  const stampVisible = useCallback(() => {
    const visible = layersRef.current.filter((l) => l.visible);
    if (visible.length === 0) {
      showToast('No visible layers to stamp');
      return;
    }
    const stampCanvas = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(stampCanvas, layersRef.current, docWidth, docHeight);
    const stamped: Layer = {
      id: uid('lyr_stamp'),
      name: 'Stamped Visible',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: stampCanvas,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
      ...getCurrentOwnerMeta(),
    };
    stamped.thumbnail = generateLayerThumbnail(stamped, docWidth, docHeight);
    const next = [stamped, ...layersRef.current];
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(stamped.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Stamp Visible', next, docWidth, docHeight, stamped.id, [stamped.id]);
    broadcastLayerUpsert(stamped, 0);
    showToast('Stamped all visible layers to new top layer');
  }, [docWidth, docHeight, getCurrentOwnerMeta, pushHistory, broadcastLayerUpsert, showToast]);

  const mergeVisible = useCallback(() => {
    const visible = layersRef.current.filter((l) => l.visible);
    if (visible.length < 2) {
      showToast('Need at least 2 visible layers to merge');
      return;
    }
    const mergedCanvas = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(mergedCanvas, layersRef.current, docWidth, docHeight);
    const merged: Layer = {
      id: uid('lyr_merged'),
      name: 'Merged Visible',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: mergedCanvas,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
      ...getCurrentOwnerMeta(),
    };
    merged.thumbnail = generateLayerThumbnail(merged, docWidth, docHeight);
    const hidden = layersRef.current.filter((l) => !l.visible);
    const next = [merged, ...hidden];
    layersRef.current = next;
    setLayers(next);
    setActiveLayerId(merged.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Merge Visible', next, docWidth, docHeight, merged.id, [merged.id]);
    if (workspaceMode === 'shared') {
      broadcastLayerUpsert(merged, 0);
      for (const oldVis of visible) {
        collab.broadcastEvent('layer:delete', { id: oldVis.id });
      }
    }
    showToast(`Merged ${visible.length} visible layers`);
  }, [docWidth, docHeight, getCurrentOwnerMeta, pushHistory, workspaceMode, collab, broadcastLayerUpsert, showToast]);

  const alignActiveLayer = useCallback(
    (edge: CanvasAlignEdge) => {
      const active = layersRef.current.find((l) => l.id === activeLayerId);
      if (!active || active.locked) return;
      let bounds = { minX: 0, minY: 0, maxX: active.width, maxY: active.height };
      const ctx = active.canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        const img = ctx.getImageData(0, 0, active.canvas.width, active.canvas.height);
        const tight = findOpaqueContentBounds(img.data, img.width, img.height);
        if (tight) bounds = tight;
      }
      const nextPos = computeAlignedLayerOffset(
        bounds,
        { x: active.x, y: active.y },
        docWidth,
        docHeight,
        edge,
      );
      updateLayer(active.id, { x: nextPos.x, y: nextPos.y });
    },
    [activeLayerId, docWidth, docHeight, updateLayer],
  );

  const flattenImage = useCallback(() => {
    const flatCanvas = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(flatCanvas, layersRef.current, docWidth, docHeight);
    const flat: Layer = {
      id: uid('lyr_flat'),
      name: 'Background (Flattened)',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: flatCanvas,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    flat.thumbnail = generateLayerThumbnail(flat, docWidth, docHeight);
    layersRef.current = [flat];
    setLayers([flat]);
    setActiveLayerId(flat.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Flatten Image', [flat], docWidth, docHeight, flat.id);
    broadcastFullStateSync([flat], docWidth, docHeight, flat.id, true);
    showToast('Flattened all visible layers');
  }, [docWidth, docHeight, pushHistory, broadcastFullStateSync, showToast]);

  // History Jump / Undo / Redo (CoW reference-shared pool; conflict-free per-user patching in Shared mode!)
  const jumpToHistory = useCallback(
    async (index: number) => {
      if (index < 0 || index >= history.length) return;
      const snap = history[index];
      const cached = historyLayersPoolRef.current.get(snap.id);
      const restored = cached
        ? restoreFromCoWEntry(cached)
        : await deserializeLayers(snap.layers, snap.width, snap.height);

      // In Shared Workspace mode, Undo/Redo ONLY reverts this user's own layers/edits so other users' live work is never erased!
      if (workspaceMode === 'shared' && snap.width === docWidth && snap.height === docHeight) {
        const beforeSnap = history[historyIndex];
        let beforeLayers: Layer[] = layersRef.current;
        if (beforeSnap) {
          const beforeCached = historyLayersPoolRef.current.get(beforeSnap.id);
          if (beforeCached) {
            beforeLayers = restoreFromCoWEntry(beforeCached);
          } else if (beforeSnap.layers.length > 0) {
            beforeLayers = await deserializeLayers(beforeSnap.layers, beforeSnap.width, beforeSnap.height);
          }
        }
        const patch = computeSharedUndoPatch(
          layersRef.current,
          beforeLayers,
          restored,
          collab.clientId,
          snap.activeLayerId,
        );
        lastHistoryIdRef.current = snap.id;
        layersRef.current = patch.mergedLayers;
        setLayers(patch.mergedLayers);
        setActiveLayerId(
          patch.mergedLayers.some((l) => l.id === snap.activeLayerId)
            ? snap.activeLayerId
            : patch.mergedLayers[0]?.id || activeLayerId,
        );
        setHistoryIndex(index);
        setCompositeTrigger((c) => c + 1);
        for (const delId of patch.deletedLayerIds) {
          collab.broadcastEvent('layer:delete', { id: delId });
        }
        for (const up of patch.upsertedLayers) {
          broadcastLayerUpsert(up.layer, up.index);
        }
        return;
      }

      lastHistoryIdRef.current = snap.id;
      layersRef.current = restored;
      setDocWidth(snap.width);
      setDocHeight(snap.height);
      setLayers(restored);
      setActiveLayerId(snap.activeLayerId);
      setHistoryIndex(index);
      setCompositeTrigger((c) => c + 1);
      broadcastFullStateSync(restored, snap.width, snap.height, snap.activeLayerId, true);
    },
    [
      history,
      historyIndex,
      workspaceMode,
      docWidth,
      docHeight,
      collab,
      activeLayerId,
      broadcastLayerUpsert,
      broadcastFullStateSync,
    ],
  );

  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      void jumpToHistory(historyIndex - 1);
    } else {
      reportSettingConflict({
        code: 'empty-undo',
        title: 'Nothing left to undo',
        reason: 'You are already at the oldest recorded step in this session.',
      });
    }
  }, [historyIndex, jumpToHistory, reportSettingConflict]);

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      void jumpToHistory(historyIndex + 1);
    } else {
      reportSettingConflict({
        code: 'empty-redo',
        title: 'Nothing left to redo',
        reason: 'You are already at the newest edit in your history stack.',
      });
    }
  }, [historyIndex, history.length, jumpToHistory, reportSettingConflict]);

  // 1-Click Fix Handler for Smart Setting-Conflict Coach
  const handleResolveSettingConflict = useCallback(
    (conflict: SettingConflictFeedback) => {
      const targetId = conflict.targetLayerId || activeLayerId;
      switch (conflict.actionKind) {
        case 'unlock-layer':
          updateLayer(targetId, { locked: false }, true);
          showToast('Unlocked layer');
          break;
        case 'unlock-position':
          updateLayer(targetId, { positionLocked: false }, true);
          showToast('Unlocked layer position');
          break;
        case 'show-layer':
          updateLayer(targetId, { visible: true }, true);
          showToast('Layer visibility turned ON');
          break;
        case 'show-owner':
          if (conflict.targetOwnerId) {
            setHiddenOwnerIds((prev) => prev.filter((id) => id !== conflict.targetOwnerId));
            setCompositeTrigger((c) => c + 1);
            showToast('Restored hidden user layers');
          }
          break;
        case 'set-layer-opacity-100':
          updateLayer(targetId, { opacity: 100, fillOpacity: 100 }, true);
          showToast('Set layer opacity to 100%');
          break;
        case 'set-brush-opacity-100':
          setBrush((b) => ({ ...b, opacity: 100, flow: Math.max(10, b.flow) }));
          showToast('Set brush opacity to 100%');
          break;
        case 'rasterize-layer':
          rasterizeLayer(targetId);
          break;
        case 'new-raster-layer':
          addRasterLayer();
          break;
        case 'deselect':
          setSelection(null);
          showToast('Cleared active selection');
          break;
        case 'disable-alpha-lock':
          updateLayer(targetId, { alphaLock: false }, true);
          showToast('Turned Alpha Lock OFF');
          break;
        case 'enable-clone-pick':
          setClonePickMode(true);
          showToast('Tap or click on canvas to set Clone Stamp source');
          break;
        case 'enable-mask':
          updateLayer(targetId, { maskEnabled: true }, true);
          showToast('Enabled layer mask');
          break;
        default:
          break;
      }
      setSettingConflict(null);
    },
    [activeLayerId, updateLayer, rasterizeLayer, addRasterLayer, showToast],
  );

  const handlePurgeMemoryCaches = useCallback(() => {
    const before = estimateStudioMemoryStats(layersRef.current, historyLayersPoolRef.current.values());
    purgeBrushCaches();
    purgeCompositorPools();
    const currentSnap = history[historyIndex];
    const freshId = currentSnap?.id || uid('hist');
    const freshEntry = createCoWEntry(freshId, layersRef.current, null, null);
    historyLayersPoolRef.current.clear();
    historyLayersPoolRef.current.set(freshId, freshEntry);
    lastHistoryIdRef.current = freshId;
    setHistory([
      {
        id: freshId,
        label: currentSnap?.label || 'Compacted RAM State',
        timestamp: Date.now(),
        width: docWidth,
        height: docHeight,
        activeLayerId,
        layers: [],
      },
    ]);
    setHistoryIndex(0);
    const after = estimateStudioMemoryStats(layersRef.current, historyLayersPoolRef.current.values());
    const freed = Math.max(0, before.totalBytes - after.totalBytes);
    setCompositeTrigger((c) => c + 1);
    showToast(
      freed > 0
        ? `Purged caches & compacted RAM (freed ${formatBytesCompact(freed)})`
        : 'Purged brush & compositor caches',
    );
  }, [history, historyIndex, docWidth, docHeight, activeLayerId, showToast]);

  const handleToggleFocusLayers = useCallback(() => {
    setWorkspaceLayout((w) => {
      const focused = isLayersFocused(w);
      showToast(
        focused
          ? 'Restored all right-hand studio panels'
          : 'Layers Focus: minimized Color & Inspector panels',
      );
      return focused ? restoreAllDockSections(w) : focusLayersSection(w);
    });
  }, [showToast]);

  const handleToggleMobileWorkspace = useCallback(() => {
    setLayoutDeviceMode((prev) => {
      const next = prev === 'mobile' ? 'desktop' : prev === 'desktop' ? 'auto' : isMobileLayout ? 'desktop' : 'mobile';
      showToast(
        next === 'mobile'
          ? 'Switched to Procreate Touch Workspace'
          : next === 'desktop'
            ? 'Switched to Full Desktop Studio'
            : 'Auto-responsive workspace active',
      );
      return next;
    });
  }, [isMobileLayout, showToast]);

  const memorySummary = useMemo(() => {
    void compositeTrigger;
    void history.length;
    const stats = estimateStudioMemoryStats(layers, historyLayersPoolRef.current.values());
    return `${formatBytesCompact(stats.totalBytes)}${
      stats.savedByCoWPercent > 0 ? ` · CoW -${stats.savedByCoWPercent}%` : ''
    }`;
  }, [layers, history.length, compositeTrigger]);

  useEffect(() => {
    const onResize = () => {
      setDetectedFormFactor(detectTouchDeviceMode(readBrowserDeviceEnv()));
      fitCanvasToViewport(docWidth, docHeight);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [fitCanvasToViewport, docWidth, docHeight]);

  const isCanvasNonEmpty = (canvas: HTMLCanvasElement): boolean => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const u32 = new Uint32Array(data.buffer);
    // Fast 4-pixel stride check over 32-bit RGBA words: <0.4ms on 1080p and never misses thin strokes
    for (let i = 0; i < u32.length; i += 4) {
      if ((u32[i] >>> 24) > 0) return true;
    }
    return false;
  };

  const commitProcessedPixelsToLayer = useCallback(
    (target: Layer, processed: Uint8ClampedArray) => {
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const w = target.canvas.width;
      const h = target.canvas.height;
      const nextImg = new ImageData(new Uint8ClampedArray(processed), w, h);
      if (!selection) {
        ctx.putImageData(nextImg, 0, 0);
        return;
      }
      // Composite processed pixels strictly within the active selection clip (supports pixel-masks & inverted selections)
      const tmp = createOffscreenCanvas(w, h);
      const tctx = tmp.getContext('2d');
      if (!tctx) {
        ctx.putImageData(nextImg, 0, 0);
        return;
      }
      tctx.putImageData(nextImg, 0, 0);
      if (selection.type === 'mask' && selection.mask) {
        const maskC = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
        tctx.globalCompositeOperation = 'destination-in';
        tctx.drawImage(maskC, -target.x, -target.y);
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        ctx.drawImage(maskC, -target.x, -target.y);
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(tmp, 0, 0);
        ctx.restore();
        return;
      }
      ctx.save();
      applySelectionClip(ctx, selection, target.x, target.y, docWidth, docHeight);
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(tmp, 0, 0);
      ctx.restore();
    },
    [selection, docWidth, docHeight],
  );

  const getTargetRasterLayer = useCallback((): Layer | null => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (active && active.type === 'raster' && isCanvasNonEmpty(active.canvas)) return active;
    const nonEmptyRaster = layersRef.current.find((l) => l.type === 'raster' && isCanvasNonEmpty(l.canvas));
    if (nonEmptyRaster) return nonEmptyRaster;
    return layersRef.current.find((l) => l.type === 'raster') || null;
  }, [activeLayerId]);

  const recordActionStep = useCallback((step: Omit<StudioActionStep, 'id'>) => {
    if (!isRecordingActionRef.current) return;
    setRecordingSteps((prev) => [...prev, { ...step, id: uid('step') }]);
  }, []);

  const applyFilterDialog = useCallback(
    (type: FilterDialogType, params: FilterParams, title: string) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      const processed = runFilterOnPixels(type, img.data, target.canvas.width, target.canvas.height, params);
      commitProcessedPixelsToLayer(target, processed);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setActiveFilterModal(null);
      pushHistory(title, next, docWidth, docHeight, target.id);
      broadcastLayerCanvasDelta(target);
      recordActionStep({
        label: title,
        command: 'filter',
        payload: { ...params, type } as unknown as Record<string, unknown>,
      });
      showToast(`Applied ${title}`);
    },
    [getTargetRasterLayer, commitProcessedPixelsToLayer, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, recordActionStep, showToast],
  );

  const applyQuickFilter = useCallback(
    (
      kind:
        | 'invert'
        | 'grayscale'
        | 'sepia'
        | 'find-edges'
        | 'auto-contrast'
        | 'auto-tone'
        | 'auto-color'
        | 'equalize'
        | 'clouds'
        | 'difference-clouds',
    ) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const w = target.canvas.width;
      const h = target.canvas.height;
      const img = ctx.getImageData(0, 0, w, h);
      let out: Uint8ClampedArray;
      if (kind === 'invert') out = applyInvert(img.data);
      else if (kind === 'grayscale') out = applyGrayscale(img.data);
      else if (kind === 'sepia') out = applySepia(img.data);
      else if (kind === 'find-edges') out = applyFindEdges(img.data, w, h);
      else if (kind === 'auto-tone') out = applyAutoTone(img.data);
      else if (kind === 'auto-color') out = applyAutoColor(img.data);
      else if (kind === 'equalize') out = applyEqualize(img.data);
      else if (kind === 'clouds') out = renderProceduralClouds(w, h, fgColor, bgColor, Date.now(), false);
      else if (kind === 'difference-clouds') out = renderProceduralClouds(w, h, fgColor, bgColor, Date.now(), true, img.data);
      else out = applyBrightnessContrast(img.data, 4, 24);
      commitProcessedPixelsToLayer(target, out);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      const label = kind.replace('-', ' ');
      pushHistory(`Filter: ${label}`, next, docWidth, docHeight, target.id);
      broadcastLayerCanvasDelta(target);
      recordActionStep({ label: label.replace(/\b\w/g, (m) => m.toUpperCase()), command: kind });
      showToast(`Applied ${label}`);
    },
    [getTargetRasterLayer, commitProcessedPixelsToLayer, fgColor, bgColor, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, recordActionStep, showToast],
  );

  const handleRunStudioAction = useCallback(
    (action: StudioActionMacro) => {
      const target = getTargetRasterLayer();
      if (!target) {
        showToast('Select a raster layer to run action');
        return;
      }
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const w = target.canvas.width;
      const h = target.canvas.height;
      let buf: Uint8ClampedArray = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);

      for (const step of action.steps) {
        if (step.command === 'auto-tone') buf = applyAutoTone(buf);
        else if (step.command === 'auto-color') buf = applyAutoColor(buf);
        else if (step.command === 'equalize') buf = applyEqualize(buf);
        else if (step.command === 'invert') buf = applyInvert(buf);
        else if (step.command === 'grayscale') buf = applyGrayscale(buf);
        else if (step.command === 'sepia') buf = applySepia(buf);
        else if (step.command === 'find-edges') buf = applyFindEdges(buf, w, h);
        else if (step.command === 'auto-contrast') buf = applyBrightnessContrast(buf, 4, 24);
        else if (step.command === 'clouds') buf = renderProceduralClouds(w, h, fgColor, bgColor, Date.now(), false);
        else if (step.command === 'difference-clouds') buf = renderProceduralClouds(w, h, fgColor, bgColor, Date.now(), true, buf);
        else if (step.command === 'filter' && step.payload?.type) {
          const fType = step.payload.type as FilterDialogType;
          const merged: FilterParams = { ...DEFAULT_FILTER_PARAMS, ...(step.payload as Partial<FilterParams>) };
          buf = runFilterOnPixels(fType, buf, w, h, merged);
        }
      }

      commitProcessedPixelsToLayer(target, buf);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Action: ${action.name}`, next, docWidth, docHeight, target.id);
      broadcastLayerCanvasDelta(target);
      showToast(`Played action "${action.name}" (${action.steps.length} steps)`);
    },
    [getTargetRasterLayer, commitProcessedPixelsToLayer, fgColor, bgColor, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast],
  );

  const applyCameraRawFilter = useCallback(
    (params: CameraRawParams) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      const processed = applyCameraRaw(img.data, target.canvas.width, target.canvas.height, params);
      commitProcessedPixelsToLayer(target, processed);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setShowCameraRawModal(false);
      pushHistory('Camera Raw Filter', next, docWidth, docHeight, target.id);
      broadcastLayerCanvasDelta(target);
      showToast('Applied Camera Raw Filter');
    },
    [getTargetRasterLayer, commitProcessedPixelsToLayer, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast],
  );

  const applyCurvesFilter = useCallback(
    (curveState: CurvesState) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      const processed = applyCurves(img.data, curveState);
      commitProcessedPixelsToLayer(target, processed);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setShowCurvesModal(false);
      pushHistory('Curves Adjustment', next, docWidth, docHeight, target.id);
      broadcastLayerCanvasDelta(target);
      showToast('Applied Tone Curves');
    },
    [getTargetRasterLayer, commitProcessedPixelsToLayer, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast],
  );

  const applyLiquifyCanvas = useCallback(
    (warpedCanvas: HTMLCanvasElement) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      let finalCanvas = warpedCanvas;
      if (selection) {
        const masked = cloneCanvas(target.canvas);
        const mctx = masked.getContext('2d');
        if (mctx) {
          mctx.save();
          applySelectionClip(mctx, selection, target.x, target.y, docWidth, docHeight);
          mctx.clearRect(0, 0, masked.width, masked.height);
          mctx.drawImage(warpedCanvas, 0, 0);
          mctx.restore();
          finalCanvas = masked;
        }
      }
      const next = layersRef.current.map((l) => {
        if (l.id !== target.id) return l;
        const updated: Layer = { ...l, canvas: finalCanvas };
        updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
        return updated;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setShowLiquifyModal(false);
      pushHistory('Liquify Warp', next, docWidth, docHeight, target.id);
      const updated = next.find((l) => l.id === target.id);
      if (updated) broadcastLayerCanvasDelta(updated);
      showToast('Applied Liquify');
    },
    [getTargetRasterLayer, selection, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast],
  );

  const applyContentAwareFill = useCallback(() => {
    if (!selection) {
      showToast('Make a selection first (Marquee or Lasso), then run Content-Aware Fill');
      return;
    }
    const target = getTargetRasterLayer();
    if (!target || target.locked) {
      showToast('Select an unlocked raster layer for Content-Aware Fill');
      return;
    }
    const w = target.canvas.width;
    const h = target.canvas.height;
    const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    // Rasterize selection path or pixel mask into a binary mask
    const mask = new Uint8Array(w * h);
    if (selection.type === 'mask' && selection.mask) {
      const maskCanvas = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
      const aligned = createOffscreenCanvas(w, h);
      const actx = aligned.getContext('2d', { willReadFrequently: true });
      if (!actx) return;
      actx.drawImage(maskCanvas, -target.x, -target.y);
      const mp = actx.getImageData(0, 0, w, h).data;
      for (let p = 0; p < w * h; p++) {
        mask[p] = mp[p * 4 + 3] > 64 ? 1 : 0;
      }
    } else {
      const maskCanvas = createOffscreenCanvas(w, h);
      const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
      if (!mctx) return;
      mctx.save();
      applySelectionClip(mctx, selection, target.x, target.y, docWidth, docHeight);
      mctx.fillStyle = '#ffffff';
      mctx.fillRect(0, 0, w, h);
      mctx.restore();
      const maskPixels = mctx.getImageData(0, 0, w, h).data;
      for (let p = 0; p < w * h; p++) {
        mask[p] = maskPixels[p * 4 + 3] > 127 ? 1 : 0;
      }
    }

    const srcImg = ctx.getImageData(0, 0, w, h);
    const filled = contentAwareFill(srcImg.data, w, h, mask);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(filled), w, h), 0, 0);

    const next = layersRef.current.map((l) =>
      l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
    );
    setLayers(next);
    setSelection(null);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Content-Aware Fill', next, docWidth, docHeight, target.id);
    broadcastLayerCanvasDelta(target);
    showToast('Filled selection with Content-Aware Fill');
  }, [selection, getTargetRasterLayer, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast]);

  const applyImageSize = useCallback(
    (newW: number, newH: number, newDpi: number) => {
      const sx = newW / Math.max(1, docWidth);
      const sy = newH / Math.max(1, docHeight);
      const avgScale = (sx + sy) / 2;
      const next = layersRef.current.map((l) => {
        const c = createOffscreenCanvas(newW, newH);
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(l.canvas, 0, 0, newW, newH);
        }
        let nextMask: HTMLCanvasElement | undefined;
        if (l.maskCanvas) {
          nextMask = createOffscreenCanvas(newW, newH);
          const mctx = nextMask.getContext('2d');
          if (mctx) mctx.drawImage(l.maskCanvas, 0, 0, newW, newH);
        }
        const nextShapes = l.vectorShapes?.map((shp) => ({
          ...shp,
          x: shp.x * sx,
          y: shp.y * sy,
          width: shp.width * sx,
          height: shp.height * sy,
          strokeWidth: Math.max(1, shp.strokeWidth * avgScale),
          anchors: shp.anchors?.map((a) => ({
            x: a.x * sx,
            y: a.y * sy,
            cp1x: a.cp1x !== undefined ? a.cp1x * sx : undefined,
            cp1y: a.cp1y !== undefined ? a.cp1y * sy : undefined,
            cp2x: a.cp2x !== undefined ? a.cp2x * sx : undefined,
            cp2y: a.cp2y !== undefined ? a.cp2y * sy : undefined,
          })),
        }));
        const nextText = l.textData
          ? {
              ...l.textData,
              x: Math.round(l.textData.x * sx),
              y: Math.round(l.textData.y * sy),
              fontSize: Math.max(8, Math.round(l.textData.fontSize * avgScale)),
            }
          : undefined;
        const resized: Layer = {
          ...l,
          x: Math.round(l.x * sx),
          y: Math.round(l.y * sy),
          width: newW,
          height: newH,
          canvas: c,
          maskCanvas: nextMask,
          vectorShapes: nextShapes,
          textData: nextText,
        };
        resized.thumbnail = generateLayerThumbnail(resized, newW, newH);
        return resized;
      });
      setDocWidth(newW);
      setDocHeight(newH);
      setDpi(newDpi);
      setLayers(next);
      setSelection(null);
      setResizeModalMode(null);
      setCompositeTrigger((c) => c + 1);
      fitCanvasToViewport(newW, newH);
      pushHistory(`Image Size ${newW}×${newH}`, next, newW, newH, activeLayerId);
      showToast(`Resampled image to ${newW}×${newH} px (${newDpi} ppi)`);
    },
    [docWidth, docHeight, fitCanvasToViewport, pushHistory, activeLayerId, showToast],
  );

  const applyCanvasSize = useCallback(
    (newW: number, newH: number, anchor: AnchorPosition) => {
      const col = anchor[1]; // l, c, r
      const row = anchor[0]; // t, m, b
      const dx = col === 'l' ? 0 : col === 'r' ? newW - docWidth : Math.round((newW - docWidth) / 2);
      const dy = row === 't' ? 0 : row === 'b' ? newH - docHeight : Math.round((newH - docHeight) / 2);

      const next = layersRef.current.map((l) => {
        const c = createOffscreenCanvas(newW, newH);
        const ctx = c.getContext('2d');
        if (ctx) ctx.drawImage(l.canvas, dx, dy);
        let nextMask: HTMLCanvasElement | undefined;
        if (l.maskCanvas) {
          nextMask = createOffscreenCanvas(newW, newH);
          const mctx = nextMask.getContext('2d');
          if (mctx) {
            mctx.fillStyle = '#ffffff';
            mctx.fillRect(0, 0, newW, newH);
            mctx.drawImage(l.maskCanvas, dx, dy);
          }
        }
        const nextShapes = l.vectorShapes?.map((shp) => ({
          ...shp,
          x: shp.x + dx,
          y: shp.y + dy,
          anchors: shp.anchors?.map((a) => ({
            x: a.x + dx,
            y: a.y + dy,
            cp1x: a.cp1x !== undefined ? a.cp1x + dx : undefined,
            cp1y: a.cp1y !== undefined ? a.cp1y + dy : undefined,
            cp2x: a.cp2x !== undefined ? a.cp2x + dx : undefined,
            cp2y: a.cp2y !== undefined ? a.cp2y + dy : undefined,
          })),
        }));
        const nextText = l.textData ? { ...l.textData, x: l.textData.x + dx, y: l.textData.y + dy } : undefined;
        const resized: Layer = {
          ...l,
          width: newW,
          height: newH,
          canvas: c,
          maskCanvas: nextMask,
          vectorShapes: nextShapes,
          textData: nextText,
        };
        resized.thumbnail = generateLayerThumbnail(resized, newW, newH);
        return resized;
      });
      setDocWidth(newW);
      setDocHeight(newH);
      setLayers(next);
      setSelection(null);
      setResizeModalMode(null);
      setCompositeTrigger((c) => c + 1);
      fitCanvasToViewport(newW, newH);
      pushHistory(`Canvas Size ${newW}×${newH}`, next, newW, newH, activeLayerId);
      showToast(`Changed canvas size to ${newW}×${newH} px`);
    },
    [docWidth, docHeight, fitCanvasToViewport, pushHistory, activeLayerId, showToast],
  );

  // Canvas Geometry Transforms (Crop, Flip, Rotate)
  const applyPendingCrop = useCallback(
    (explicitRect?: { x: number; y: number; width: number; height: number }) => {
      const rect = explicitRect || pendingCrop;
      if (!rect) return;
      const { x, y, width, height } = rect;
      if (width < 8 || height < 8) return;
      const next = layersRef.current.map((l) => {
        const c = createOffscreenCanvas(width, height);
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.translate(-x, -y);
          drawSingleLayer(ctx, l);
          ctx.restore();
        }
        const cropped: Layer = {
          ...l,
          type: 'raster',
          x: 0,
          y: 0,
          width,
          height,
          canvas: c,
          vectorShapes: undefined,
          textData: undefined,
        };
        cropped.thumbnail = generateLayerThumbnail(cropped, width, height);
        return cropped;
      });
      setDocWidth(width);
      setDocHeight(height);
      setLayers(next);
      setPendingCrop(null);
      setSelection(null);
      setCompositeTrigger((c) => c + 1);
      fitCanvasToViewport(width, height);
      pushHistory(`Crop ${width}×${height}`, next, width, height, activeLayerId);
      showToast(`Cropped canvas to ${width}×${height}`);
    },
    [pendingCrop, fitCanvasToViewport, pushHistory, activeLayerId, showToast],
  );

  const flipCanvas = useCallback(
    (dir: 'horizontal' | 'vertical') => {
      const next = layersRef.current.map((l) => {
        if (l.type !== 'raster') return l;
        const c = createOffscreenCanvas(l.canvas.width, l.canvas.height);
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.translate(dir === 'horizontal' ? c.width : 0, dir === 'vertical' ? c.height : 0);
          ctx.scale(dir === 'horizontal' ? -1 : 1, dir === 'vertical' ? -1 : 1);
          ctx.drawImage(l.canvas, 0, 0);
        }
        const flipped = { ...l, canvas: c };
        flipped.thumbnail = generateLayerThumbnail(flipped, docWidth, docHeight);
        return flipped;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Flip ${dir}`, next, docWidth, docHeight, activeLayerId);
      showToast(`Flipped canvas ${dir}`);
    },
    [docWidth, docHeight, pushHistory, activeLayerId, showToast],
  );

  const rotateCanvasByAngle = useCallback(
    (mode: 'cw90' | 'ccw90' | '180') => {
      const swap = mode !== '180';
      const newW = swap ? docHeight : docWidth;
      const newH = swap ? docWidth : docHeight;
      const rad = mode === 'cw90' ? Math.PI / 2 : mode === 'ccw90' ? -Math.PI / 2 : Math.PI;
      const next = layersRef.current.map((l) => {
        const c = createOffscreenCanvas(newW, newH);
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.translate(newW / 2, newH / 2);
          ctx.rotate(rad);
          ctx.translate(-docWidth / 2, -docHeight / 2);
          drawSingleLayer(ctx, l);
        }
        const rotated: Layer = {
          ...l,
          type: 'raster',
          x: 0,
          y: 0,
          width: newW,
          height: newH,
          canvas: c,
          vectorShapes: undefined,
          textData: undefined,
        };
        rotated.thumbnail = generateLayerThumbnail(rotated, newW, newH);
        return rotated;
      });
      setDocWidth(newW);
      setDocHeight(newH);
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      fitCanvasToViewport(newW, newH);
      const label = mode === 'cw90' ? 'Rotate 90° CW' : mode === 'ccw90' ? 'Rotate 90° CCW' : 'Rotate 180°';
      pushHistory(label, next, newW, newH, activeLayerId);
      showToast(`Rotated canvas (${label})`);
    },
    [docWidth, docHeight, fitCanvasToViewport, pushHistory, activeLayerId, showToast],
  );

  const rotateCanvas90 = useCallback(() => rotateCanvasByAngle('cw90'), [rotateCanvasByAngle]);

  const handleStraightenActiveLayer = useCallback(
    (angleDeg: number) => {
      const target = getTargetRasterLayer();
      if (!target || target.locked) {
        showToast('Select an unlocked raster layer to straighten');
        return;
      }
      const w = target.canvas.width;
      const h = target.canvas.height;
      const rotated = createOffscreenCanvas(w, h);
      const ctx = rotated.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(w / 2, h / 2);
      ctx.rotate((angleDeg * Math.PI) / 180);
      ctx.drawImage(target.canvas, -w / 2, -h / 2);
      const next = layersRef.current.map((l) => {
        if (l.id !== target.id) return l;
        const upd = { ...l, canvas: rotated };
        upd.thumbnail = generateLayerThumbnail(upd, docWidth, docHeight);
        return upd;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Straighten (${angleDeg.toFixed(1)}°)`, next, docWidth, docHeight, target.id);
      const updated = next.find((l) => l.id === target.id);
      if (updated) broadcastLayerCanvasDelta(updated);
      showToast(`Straightened "${target.name}" by ${angleDeg.toFixed(1)}°`);
    },
    [getTargetRasterLayer, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast],
  );

  // Solo Layer (Alt+Click Eye), Delete Hidden Layers, Position Lock Toggle
  const handleSoloLayer = useCallback(
    (layerId: string) => {
      const othersVisible = layersRef.current.some((l) => l.id !== layerId && l.visible);
      const next = layersRef.current.map((l) => ({
        ...l,
        visible: othersVisible ? l.id === layerId : true,
      }));
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      const target = layersRef.current.find((l) => l.id === layerId);
      showToast(othersVisible ? `Soloed "${target?.name || 'Layer'}" (Alt+Click again to show all)` : 'Restored all layer visibility');
    },
    [showToast],
  );

  const handleDeleteHiddenLayers = useCallback(() => {
    const visible = layersRef.current.filter((l) => l.visible);
    const hiddenCount = layersRef.current.length - visible.length;
    if (hiddenCount === 0) {
      showToast('No hidden layers to delete');
      return;
    }
    if (visible.length === 0) {
      showToast('Cannot delete all layers — at least 1 layer must remain visible');
      return;
    }
    const nextActive = visible.some((l) => l.id === activeLayerId) ? activeLayerId : visible[0].id;
    setLayers(visible);
    setActiveLayerId(nextActive);
    setCompositeTrigger((c) => c + 1);
    pushHistory(`Delete ${hiddenCount} Hidden Layers`, visible, docWidth, docHeight, nextActive);
    showToast(`Deleted ${hiddenCount} hidden layer${hiddenCount === 1 ? '' : 's'}`);
  }, [activeLayerId, docWidth, docHeight, pushHistory, showToast]);

  const toggleActivePositionLock = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active) return;
    const nextVal = !active.positionLocked;
    updateLayer(active.id, { positionLocked: nextVal });
    showToast(nextVal ? `Position Lock ON (${active.name})` : `Position Lock OFF (${active.name})`);
  }, [activeLayerId, updateLayer, showToast]);

  // Select > Modify (Expand / Contract / Feather / Border) & Select > Grow / Similar
  const handleApplySelectModify = useCallback(
    (op: SelectModifyOp, radius: number) => {
      if (!selection) {
        showToast('Create a selection first');
        return;
      }
      if (op === 'border') {
        const { mask, bounds } = computeSelectionStrokeMask(selection, docWidth, docHeight, radius, 'center');
        if (!bounds) {
          setSelection(null);
          showToast('Border selection became empty');
          return;
        }
        setSelection({
          type: 'mask',
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
          mask,
          maskWidth: docWidth,
          maskHeight: docHeight,
        });
        setSelectModifyModal((prev) => ({ ...prev, open: false }));
        showToast(`Created ${radius}px selection border`);
        return;
      }

      const refined = refineSelectionMask(selection, docWidth, docHeight, {
        expandPx: op === 'expand' ? radius : op === 'contract' ? -radius : 0,
        featherPx: op === 'feather' ? radius : 0,
        smoothPx: 0,
      });
      setSelectModifyModal((prev) => ({ ...prev, open: false }));
      if (!refined) {
        setSelection(null);
        showToast('Selection became empty');
        return;
      }
      setSelection(refined);
      showToast(`Modified selection: ${op} ${radius}px`);
    },
    [selection, docWidth, docHeight, showToast],
  );

  const handleSelectGrowOrSimilar = useCallback(
    (mode: 'grow' | 'similar') => {
      if (!selection) {
        showToast(`Make a selection first to run Select > ${mode === 'grow' ? 'Grow' : 'Similar'}`);
        return;
      }
      const comp = createOffscreenCanvas(docWidth, docHeight);
      compositeDocument(comp, layersRef.current, docWidth, docHeight);
      const cCtx = comp.getContext('2d', { willReadFrequently: true });
      if (!cCtx) return;
      const compRgba = cCtx.getImageData(0, 0, docWidth, docHeight).data;

      const nextSel = computeGrowOrSimilarSelection(selection, compRgba, docWidth, docHeight, tolerance, mode);
      if (!nextSel) {
        showToast('No matching pixels found');
        return;
      }
      setSelection(nextSel);
      showToast(
        mode === 'grow'
          ? `Grew selection (${nextSel.width}×${nextSel.height} px)`
          : `Selected similar tones across canvas (${nextSel.width}×${nextSel.height} px)`,
      );
    },
    [selection, docWidth, docHeight, tolerance, showToast],
  );

  // Match Color across any open document tab or layer
  const matchColorSources = useMemo<MatchColorSourceOption[]>(() => {
    if (!showMatchColorModal) return [];
    const opts: MatchColorSourceOption[] = [];
    for (const tab of docTabs) {
      if (tab.id === activeTabId) continue;
      const c = createOffscreenCanvas(tab.width, tab.height);
      compositeDocument(c, tab.layers, tab.width, tab.height);
      opts.push({ id: `tab:${tab.id}`, label: `Document Tab: ${tab.name}`, canvas: c });
    }
    for (const l of layers) {
      if (l.type === 'raster' && l.id !== activeLayerId) {
        opts.push({ id: `lyr:${l.id}`, label: `Layer: ${l.name}`, canvas: l.canvas });
      }
    }
    // Always include current composite as fallback palette reference
    const curComp = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(curComp, layers, docWidth, docHeight);
    opts.push({ id: 'doc:composite', label: `Current Composite (${docName})`, canvas: curComp });
    return opts;
  }, [showMatchColorModal, docTabs, activeTabId, layers, activeLayerId, docWidth, docHeight, docName]);

  const handleApplyMatchColor = useCallback(
    (sourceCanvas: HTMLCanvasElement, opts: { luminance: number; colorIntensity: number; fade: number }) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const tCtx = target.canvas.getContext('2d', { willReadFrequently: true });
      const sCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
      if (!tCtx || !sCtx) return;
      const tImg = tCtx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      const sImg = sCtx.getImageData(0, 0, sourceCanvas.width, sourceCanvas.height);
      const matched = applyMatchColor(tImg.data, sImg.data, opts);
      commitProcessedPixelsToLayer(target, matched);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setShowMatchColorModal(false);
      pushHistory('Match Color', next, docWidth, docHeight, target.id);
      showToast('Matched color statistics to source');
    },
    [getTargetRasterLayer, commitProcessedPixelsToLayer, docWidth, docHeight, pushHistory, showToast],
  );

  // New Guide Layout Dialog handler
  const handleApplyNewGuideLayout = useCallback(
    (spec: GuideLayoutSpec, clearExisting: boolean) => {
      const positions = buildGuideLayoutPositions(docWidth, docHeight, spec);
      const newGuides: CanvasGuide[] = positions.map((p) => ({
        id: uid('guide'),
        axis: p.axis,
        pos: p.pos,
      }));
      setGuides((prev) => (clearExisting ? newGuides : [...prev, ...newGuides]));
      setShowGuides(true);
      setShowGuideLayoutModal(false);
      showToast(`Created Guide Layout (${newGuides.length} guides)`);
    },
    [docWidth, docHeight, showToast],
  );

  // Quick Export PNG & Export Visible Layers as Separate PNGs
  const handleQuickExportPng = useCallback(() => {
    const comp = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(comp, layersRef.current, docWidth, docHeight);
    comp.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${docName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Quick Exported ${docName}.png`);
    }, 'image/png');
  }, [docWidth, docHeight, docName, showToast]);

  const handleExportVisibleLayersPng = useCallback(async () => {
    const visibleLayers = layersRef.current.filter(
      (l) => l.visible && l.type !== 'adjustment' && l.type !== 'group',
    );
    if (visibleLayers.length === 0) {
      showToast('No visible drawable layers to export');
      return;
    }
    let count = 0;
    for (const l of visibleLayers) {
      const c = createOffscreenCanvas(docWidth, docHeight);
      const ctx = c.getContext('2d');
      if (ctx) drawSingleLayer(ctx, l);
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'));
      if (blob) {
        const safeName = l.name.replace(/[^a-zA-Z0-9_-]+/g, '_') || `layer_${count + 1}`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${docName}_${safeName}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        count++;
      }
    }
    showToast(`Exported ${count} visible layer${count === 1 ? '' : 's'} as PNG`);
  }, [docWidth, docHeight, docName, showToast]);

  // Pro Studio Handlers: Create Layer Mask from Selection, Refine Edge, Color Range, Trim Transparent, Flip Active Layer
  const handleCreateMaskFromSelection = useCallback(
    (overrideSelection?: SelectionRegion | null) => {
      const sel = overrideSelection ?? selection;
      if (!sel) {
        showToast('Create a selection first to convert to a Layer Mask');
        return;
      }
      const target = layersRef.current.find((l) => l.id === activeLayerId);
      if (!target) return;
      const maskCanvas = renderSelectionToMaskCanvas(sel, docWidth, docHeight);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, maskEnabled: true, maskCanvas } : l,
      );
      setLayers(next);
      setSelection(null);
      setEditingMask(true);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Mask from Selection', next, docWidth, docHeight, target.id);
      showToast(`Created Layer Mask on "${target.name}" from selection`);
    },
    [selection, activeLayerId, docWidth, docHeight, pushHistory, showToast],
  );

  const computeSubjectForActiveOrDoc = useCallback((): SelectionRegion | null => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    const sampleCanvas = createOffscreenCanvas(docWidth, docHeight);
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) return null;

    let usedActive = false;
    if (active && active.visible && active.type !== 'adjustment' && active.type !== 'group') {
      drawSingleLayer(sCtx, active);
      const data = sCtx.getImageData(0, 0, docWidth, docHeight).data;
      for (let i = 3; i < data.length; i += 64) {
        if (data[i] > 16) {
          usedActive = true;
          break;
        }
      }
    }
    if (!usedActive) {
      sCtx.clearRect(0, 0, docWidth, docHeight);
      compositeDocument(sampleCanvas, layersRef.current, docWidth, docHeight);
    }
    const rgba = sCtx.getImageData(0, 0, docWidth, docHeight).data;
    return computeSubjectSelectionFromBorders(rgba, docWidth, docHeight, 38);
  }, [activeLayerId, docWidth, docHeight]);

  const handleSelectSubject = useCallback(() => {
    const sel = computeSubjectForActiveOrDoc();
    if (!sel) {
      showToast('Could not detect a distinct subject — try painting or importing an image first');
      return;
    }
    setSelection(sel);
    showToast(`Selected subject (${sel.width}×${sel.height} px)`);
  }, [computeSubjectForActiveOrDoc, showToast]);

  const handleRemoveBackground = useCallback(() => {
    const sel = computeSubjectForActiveOrDoc();
    if (!sel) {
      showToast('No distinct foreground subject found to isolate');
      return;
    }
    // Apply subtle color spill decontamination to semi-transparent edge fringe on active raster layer
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (active && active.type === 'raster' && !active.locked && sel.mask) {
      const ctx = active.canvas.getContext('2d', { willReadFrequently: true });
      if (ctx && active.canvas.width === docWidth && active.canvas.height === docHeight) {
        const img = ctx.getImageData(0, 0, docWidth, docHeight);
        const decontam = decontaminateCutoutRgba(img.data, sel.mask, docWidth, docHeight, 0.8);
        img.data.set(decontam);
        ctx.putImageData(img, 0, 0);
      }
    }
    handleCreateMaskFromSelection(sel);
    showToast('Background removed with perceptual edge matting & color decontamination');
  }, [computeSubjectForActiveOrDoc, activeLayerId, docWidth, docHeight, handleCreateMaskFromSelection, showToast]);

  const handleSelectLayerPixels = useCallback(
    (layerId?: string) => {
      const target = layersRef.current.find((l) => l.id === (layerId ?? activeLayerId));
      if (!target) return;
      const scratch = createOffscreenCanvas(docWidth, docHeight);
      const sCtx = scratch.getContext('2d', { willReadFrequently: true });
      if (!sCtx) return;
      drawSingleLayer(sCtx, target);
      const img = sCtx.getImageData(0, 0, docWidth, docHeight);
      const sel = createSelectionFromAlphaChannel(img.data, docWidth, docHeight, 16);
      if (!sel) {
        showToast(`"${target.name}" has no visible pixels to select`);
        return;
      }
      setSelection(sel);
      showToast(`Selected pixels of "${target.name}" (${sel.width}×${sel.height} px)`);
    },
    [activeLayerId, docWidth, docHeight, showToast],
  );

  const handleOpenStrokeSelection = useCallback(() => {
    if (!selection) {
      showToast('Create a selection first to stroke its outline');
      return;
    }
    setStrokeModal((prev) => ({ ...prev, open: true, color: fgColor }));
  }, [selection, fgColor, showToast]);

  const handleApplyStrokeSelection = useCallback(
    (opts: { width: number; color: string; location: 'inside' | 'center' | 'outside'; opacity: number }) => {
      if (!selection) {
        showToast('No active selection to stroke');
        return;
      }
      const active = layersRef.current.find((l) => l.id === activeLayerId);
      if (!active || active.locked) {
        showToast('Unlock or select a raster layer to stroke');
        return;
      }
      if (active.type !== 'raster') {
        showToast('Select or rasterize a raster layer to stroke selection');
        return;
      }
      const { mask, bounds } = computeSelectionStrokeMask(selection, docWidth, docHeight, opts.width, opts.location);
      if (!bounds) {
        showToast('Selection stroke produced no pixels');
        return;
      }
      const ringCanvas = createOffscreenCanvas(docWidth, docHeight);
      const rCtx = ringCanvas.getContext('2d');
      if (!rCtx) return;
      const img = rCtx.createImageData(docWidth, docHeight);
      for (let i = 0; i < mask.length; i++) {
        const a = mask[i];
        if (a > 0) {
          const idx = i * 4;
          img.data[idx] = 255;
          img.data[idx + 1] = 255;
          img.data[idx + 2] = 255;
          img.data[idx + 3] = a;
        }
      }
      rCtx.putImageData(img, 0, 0);
      rCtx.globalCompositeOperation = 'source-in';
      rCtx.fillStyle = opts.color;
      rCtx.fillRect(0, 0, docWidth, docHeight);

      const lCtx = active.canvas.getContext('2d');
      if (!lCtx) return;
      lCtx.save();
      lCtx.globalAlpha = Math.max(0.01, Math.min(1, opts.opacity / 100));
      if (active.alphaLock) {
        lCtx.globalCompositeOperation = 'source-atop';
      }
      lCtx.drawImage(ringCanvas, -active.x, -active.y);
      lCtx.restore();

      const next = layersRef.current.map((l) =>
        l.id === active.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Stroke Selection (${opts.width}px)`, next, docWidth, docHeight, active.id, [active.id]);
      broadcastLayerCanvasDelta(active);
      showToast(`Stroked selection (${opts.width}px ${opts.location})`);
    },
    [selection, activeLayerId, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast],
  );

  const handleAddGuide = useCallback(
    (axis: 'h' | 'v', pos: number) => {
      const clamped = Math.round(Math.max(0, Math.min(axis === 'h' ? docHeight : docWidth, pos)));
      setGuides((prev) => [...prev, { id: uid('guide'), axis, pos: clamped }]);
      setShowGuides(true);
      showToast(`Added ${axis === 'h' ? 'Horizontal' : 'Vertical'} Guide at ${clamped} px`);
    },
    [docWidth, docHeight, showToast],
  );

  const handleUpdateGuide = useCallback((id: string, pos: number) => {
    setGuides((prev) => prev.map((g) => (g.id === id ? { ...g, pos: Math.round(pos) } : g)));
  }, []);

  const handleRemoveGuide = useCallback(
    (id: string) => {
      setGuides((prev) => prev.filter((g) => g.id !== id));
      showToast('Removed guide');
    },
    [showToast],
  );

  const handleClearGuides = useCallback(() => {
    setGuides([]);
    showToast('Cleared all guides');
  }, [showToast]);

  const handleApplyRefineEdge = useCallback(
    (opts: { expandPx: number; featherPx: number; smoothPx: number; createMask: boolean }) => {
      if (!selection) {
        showToast('No active selection to refine');
        return;
      }
      const refinedSel = refineSelectionMask(selection, docWidth, docHeight, {
        expandPx: opts.expandPx,
        featherPx: opts.featherPx,
        smoothPx: opts.smoothPx,
      });
      if (!refinedSel) {
        setSelection(null);
        showToast('Refined selection became empty');
        return;
      }
      if (opts.createMask) {
        handleCreateMaskFromSelection(refinedSel);
      } else {
        setSelection(refinedSel);
        showToast(`Refined selection (${refinedSel.width}×${refinedSel.height} px)`);
      }
    },
    [selection, docWidth, docHeight, handleCreateMaskFromSelection, showToast],
  );

  const handleApplyColorRange = useCallback(
    (opts: { hex: string; fuzziness: number; createMask: boolean }) => {
      const comp = createOffscreenCanvas(docWidth, docHeight);
      compositeDocument(comp, layersRef.current, docWidth, docHeight);
      const ctx = comp.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const pixels = ctx.getImageData(0, 0, docWidth, docHeight).data;
      const result = computeColorRangeMask(pixels, docWidth, docHeight, opts.hex, opts.fuzziness);
      const bounds = result.bounds || computeMaskBounds(result.mask, docWidth, docHeight);
      if (!bounds || result.matchedCount === 0) {
        showToast(`No pixels matched ${opts.hex.toUpperCase()} within fuzziness ${opts.fuzziness}`);
        return;
      }
      const sel: SelectionRegion = {
        type: 'mask',
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        mask: result.mask,
        maskWidth: docWidth,
        maskHeight: docHeight,
      };
      if (opts.createMask) {
        handleCreateMaskFromSelection(sel);
      } else {
        setSelection(sel);
        showToast(`Selected Color Range ${opts.hex.toUpperCase()} (${bounds.width}×${bounds.height} px)`);
      }
    },
    [docWidth, docHeight, handleCreateMaskFromSelection, showToast],
  );

  const handleTrimTransparent = useCallback(() => {
    const comp = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(comp, layersRef.current, docWidth, docHeight);
    const ctx = comp.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const pixels = ctx.getImageData(0, 0, docWidth, docHeight).data;
    const bounds = computeCompositeTrimBounds(pixels, docWidth, docHeight);
    if (!bounds) {
      showToast('Canvas is completely transparent — nothing to trim');
      return;
    }
    if (bounds.x === 0 && bounds.y === 0 && bounds.width === docWidth && bounds.height === docHeight) {
      showToast('No transparent borders found to trim');
      return;
    }
    applyPendingCrop(bounds);
  }, [docWidth, docHeight, applyPendingCrop, showToast]);

  const handleFlipActiveLayer = useCallback(
    (dir: 'horizontal' | 'vertical') => {
      const active = layersRef.current.find((l) => l.id === activeLayerId);
      if (!active || active.locked) return;
      if (active.type !== 'raster') {
        showToast('Flip layer is available for raster layers');
        return;
      }
      const c = createOffscreenCanvas(active.canvas.width, active.canvas.height);
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.translate(dir === 'horizontal' ? c.width : 0, dir === 'vertical' ? c.height : 0);
        ctx.scale(dir === 'horizontal' ? -1 : 1, dir === 'vertical' ? -1 : 1);
        ctx.drawImage(active.canvas, 0, 0);
      }
      const next = layersRef.current.map((l) => {
        if (l.id !== active.id) return l;
        const flipped = { ...l, canvas: c };
        flipped.thumbnail = generateLayerThumbnail(flipped, docWidth, docHeight);
        return flipped;
      });
      setLayers(next);
      setCompositeTrigger((v) => v + 1);
      pushHistory(`Flip Layer ${dir}`, next, docWidth, docHeight, active.id);
      const flippedLayer = next.find((l) => l.id === active.id);
      if (flippedLayer) broadcastLayerCanvasDelta(flippedLayer);
      showToast(`Flipped "${active.name}" ${dir}`);
    },
    [activeLayerId, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast],
  );

  // Sync History Brush (Y) source canvas from selected history snapshot
  useEffect(() => {
    const snap = history[historyBrushIndex] || history[0];
    if (!snap) {
      setHistoryBrushCanvas(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const cached = historyLayersPoolRef.current.get(snap.id);
        const restored = cached
          ? restoreFromCoWEntry(cached)
          : await deserializeLayers(snap.layers, snap.width, snap.height);
        if (cancelled) return;
        const c = createOffscreenCanvas(snap.width, snap.height);
        compositeDocument(c, restored, snap.width, snap.height);
        setHistoryBrushCanvas(c);
      } catch {
        if (!cancelled) setHistoryBrushCanvas(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [history, historyBrushIndex]);

  // 1. Quick Mask Mode (Q) — Paint selection with Brush/Eraser in Ruby Overlay
  const handleToggleQuickMask = useCallback(() => {
    if (!quickMaskActive) {
      const qCanvas = createOffscreenCanvas(docWidth, docHeight);
      if (selection) {
        const maskC = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
        const qctx = qCanvas.getContext('2d');
        if (qctx) qctx.drawImage(maskC, 0, 0);
        setSelection(null);
      }
      quickMaskCanvasRef.current = qCanvas;
      setQuickMaskActive(true);
      if (activeTool !== 'brush' && activeTool !== 'eraser' && activeTool !== 'pencil') {
        setActiveTool('brush');
      }
      setCompositeTrigger((c) => c + 1);
      showToast('Quick Mask Mode ON — paint with Brush/Eraser, press Q again to convert to Selection');
    } else {
      const qCanvas = quickMaskCanvasRef.current;
      if (qCanvas) {
        const qctx = qCanvas.getContext('2d', { willReadFrequently: true });
        if (qctx) {
          const img = qctx.getImageData(0, 0, docWidth, docHeight);
          const alpha = new Uint8Array(docWidth * docHeight);
          for (let i = 0; i < alpha.length; i++) {
            alpha[i] = img.data[i * 4 + 3];
          }
          const nextSel = selectionFromAlphaMask(alpha, docWidth, docHeight);
          setSelection(nextSel);
          showToast(nextSel ? 'Converted Quick Mask to Selection' : 'Exited Quick Mask Mode (no area painted)');
        }
      }
      setQuickMaskActive(false);
      setCompositeTrigger((c) => c + 1);
    }
  }, [quickMaskActive, docWidth, docHeight, selection, activeTool, showToast]);

  // 2. Saved Selections (Alpha Channels)
  const handleSaveSelection = useCallback(() => {
    if (!selection) {
      showToast('Make a selection first to save an Alpha Channel');
      return;
    }
    const maskC = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
    const mctx = maskC.getContext('2d', { willReadFrequently: true });
    if (!mctx) return;
    const img = mctx.getImageData(0, 0, docWidth, docHeight);
    const mask = new Uint8Array(docWidth * docHeight);
    for (let i = 0; i < mask.length; i++) mask[i] = img.data[i * 4 + 3];
    const ch: SavedSelectionChannel = {
      id: uid('alpha'),
      name: `Alpha ${savedSelections.length + 1}`,
      width: docWidth,
      height: docHeight,
      mask,
      createdAt: new Date().toISOString(),
    };
    setSavedSelections((prev) => [ch, ...prev]);
    setBottomTab('channels');
    showToast(`Saved selection as "${ch.name}" in Channels`);
  }, [selection, docWidth, docHeight, savedSelections.length, showToast]);

  const handleLoadSavedSelection = useCallback(
    (id: string, op: 'replace' | 'add' | 'subtract' | 'intersect') => {
      const ch = savedSelections.find((s) => s.id === id);
      if (!ch) return;
      let existingMask: Uint8Array | null = null;
      if (selection && op !== 'replace') {
        const mc = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
        const mctx = mc.getContext('2d', { willReadFrequently: true });
        if (mctx) {
          const img = mctx.getImageData(0, 0, docWidth, docHeight);
          existingMask = new Uint8Array(docWidth * docHeight);
          for (let i = 0; i < existingMask.length; i++) existingMask[i] = img.data[i * 4 + 3];
        }
      }
      // Resample saved mask if document dimensions changed
      let incoming = ch.mask;
      if (ch.width !== docWidth || ch.height !== docHeight) {
        const tmp = new Uint8Array(docWidth * docHeight);
        const minW = Math.min(ch.width, docWidth);
        const minH = Math.min(ch.height, docHeight);
        for (let y = 0; y < minH; y++) {
          for (let x = 0; x < minW; x++) {
            tmp[y * docWidth + x] = ch.mask[y * ch.width + x];
          }
        }
        incoming = tmp;
      }
      const combined = combineSavedSelectionMasks(existingMask, incoming, op);
      const nextSel = selectionFromAlphaMask(combined, docWidth, docHeight);
      setSelection(nextSel);
      showToast(`Loaded "${ch.name}" (${op})`);
    },
    [savedSelections, selection, docWidth, docHeight, showToast],
  );

  const handleDeleteSavedSelection = useCallback(
    (id: string) => {
      setSavedSelections((prev) => prev.filter((s) => s.id !== id));
      showToast('Deleted saved selection channel');
    },
    [showToast],
  );

  // 4. Copy / Paste / Clear Layer Style
  const handleCopyLayerStyle = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active) return;
    setCopiedLayerStyle({
      effects: JSON.parse(JSON.stringify(active.effects)),
      blendIf: active.blendIf ? { ...active.blendIf } : undefined,
    });
    showToast(`Copied layer style from "${active.name}"`);
  }, [activeLayerId, showToast]);

  const handlePasteLayerStyle = useCallback(() => {
    if (!copiedLayerStyle) {
      showToast('No copied layer style in clipboard');
      return;
    }
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active) return;
    updateLayer(
      active.id,
      {
        effects: JSON.parse(JSON.stringify(copiedLayerStyle.effects)),
        blendIf: copiedLayerStyle.blendIf ? { ...copiedLayerStyle.blendIf } : undefined,
      },
      true,
    );
    showToast(`Pasted layer style onto "${active.name}"`);
  }, [copiedLayerStyle, activeLayerId, updateLayer, showToast]);

  const handleClearLayerStyle = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active) return;
    updateLayer(active.id, { effects: createDefaultLayerEffects(), blendIf: undefined }, true);
    showToast(`Cleared layer style on "${active.name}"`);
  }, [activeLayerId, updateLayer, showToast]);

  // 5. Quick-Flip & Rotate Individual Active Layer
  const handleTransformActiveLayer = useCallback(
    (op: 'flip-h' | 'flip-v' | 'rot-cw' | 'rot-ccw' | 'rot-180') => {
      if (op === 'flip-h') {
        handleFlipActiveLayer('horizontal');
        return;
      }
      if (op === 'flip-v') {
        handleFlipActiveLayer('vertical');
        return;
      }
      const active = layersRef.current.find((l) => l.id === activeLayerId);
      if (!active || active.locked) return;
      if (active.type !== 'raster') {
        showToast('Quick rotate is available for raster layers (rasterize first)');
        return;
      }
      const actx = active.canvas.getContext('2d', { willReadFrequently: true });
      const bounds = actx
        ? findOpaqueContentBounds(
            actx.getImageData(0, 0, active.canvas.width, active.canvas.height).data,
            active.canvas.width,
            active.canvas.height,
          )
        : null;
      const cx = bounds ? (bounds.minX + bounds.maxX) / 2 : active.canvas.width / 2;
      const cy = bounds ? (bounds.minY + bounds.maxY) / 2 : active.canvas.height / 2;
      const out = createOffscreenCanvas(active.canvas.width, active.canvas.height);
      const octx = out.getContext('2d');
      if (octx) {
        octx.save();
        octx.translate(cx, cy);
        const rad = op === 'rot-cw' ? Math.PI / 2 : op === 'rot-ccw' ? -Math.PI / 2 : Math.PI;
        octx.rotate(rad);
        octx.drawImage(active.canvas, -cx, -cy);
        octx.restore();
      }
      const label = op === 'rot-cw' ? 'Rotate Layer 90° CW' : op === 'rot-ccw' ? 'Rotate Layer 90° CCW' : 'Rotate Layer 180°';
      const next = layersRef.current.map((l) => {
        if (l.id !== active.id) return l;
        const rotated = { ...l, canvas: out };
        rotated.thumbnail = generateLayerThumbnail(rotated, docWidth, docHeight);
        return rotated;
      });
      setLayers(next);
      setCompositeTrigger((v) => v + 1);
      pushHistory(label, next, docWidth, docHeight, active.id);
      showToast(`${label} ("${active.name}")`);
    },
    [activeLayerId, docWidth, docHeight, handleFlipActiveLayer, pushHistory, showToast],
  );

  // 7. Procedural Pattern Fill & Solid / Gradient Fill Layers
  const handleApplyPatternFill = useCallback(
    (opts: {
      preset: PatternPresetId;
      scale: number;
      angle: number;
      fgColor: string;
      bgColor: string;
      createNewLayer: boolean;
    }) => {
      if (opts.createNewLayer) {
        const c = createOffscreenCanvas(docWidth, docHeight);
        const cctx = c.getContext('2d');
        if (cctx) {
          const px = renderPatternFill(docWidth, docHeight, opts.preset, opts.fgColor, opts.bgColor, opts.scale, opts.angle);
          cctx.putImageData(new ImageData(new Uint8ClampedArray(px), docWidth, docHeight), 0, 0);
        }
        const layer: Layer = {
          id: uid('lyr'),
          name: `Pattern (${opts.preset})`,
          type: 'raster',
          visible: true,
          locked: false,
          opacity: 100,
          fillOpacity: 100,
          blendMode: 'normal',
          x: 0,
          y: 0,
          width: docWidth,
          height: docHeight,
          canvas: c,
          maskEnabled: false,
          effects: createDefaultLayerEffects(),
        };
        layer.thumbnail = generateLayerThumbnail(layer, docWidth, docHeight);
        const next = [layer, ...layersRef.current];
        setLayers(next);
        setActiveLayerId(layer.id);
        setCompositeTrigger((v) => v + 1);
        pushHistory(`Pattern Fill Layer (${opts.preset})`, next, docWidth, docHeight, layer.id);
        showToast(`Created Pattern Fill Layer (${opts.preset})`);
      } else {
        const target = getTargetRasterLayer();
        if (!target) return;
        const temp = createOffscreenCanvas(docWidth, docHeight);
        const tmpCtx = temp.getContext('2d');
        if (tmpCtx) {
          const px = renderPatternFill(docWidth, docHeight, opts.preset, opts.fgColor, opts.bgColor, opts.scale, opts.angle);
          tmpCtx.putImageData(new ImageData(new Uint8ClampedArray(px), docWidth, docHeight), 0, 0);
        }
        const ctx = target.canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          if (selection) {
            const maskC = renderSelectionToMaskCanvas(selection, docWidth, docHeight);
            const tctx = temp.getContext('2d');
            if (tctx) {
              tctx.globalCompositeOperation = 'destination-in';
              tctx.drawImage(maskC, 0, 0);
            }
          }
          ctx.drawImage(temp, -target.x, -target.y);
          ctx.restore();
        }
        const next = layersRef.current.map((l) =>
          l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
        );
        setLayers(next);
        setCompositeTrigger((v) => v + 1);
        pushHistory(`Pattern Fill (${opts.preset})`, next, docWidth, docHeight, target.id);
        showToast(`Filled "${target.name}" with ${opts.preset} pattern`);
      }
      setShowPatternModal(false);
    },
    [docWidth, docHeight, getTargetRasterLayer, selection, pushHistory, showToast],
  );

  const handleAddSolidFillLayer = useCallback(() => {
    const c = createOffscreenCanvas(docWidth, docHeight);
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = fgColor;
      ctx.fillRect(0, 0, docWidth, docHeight);
    }
    const layer: Layer = {
      id: uid('lyr'),
      name: `Solid Fill ${fgColor.toUpperCase()}`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: c,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    layer.thumbnail = generateLayerThumbnail(layer, docWidth, docHeight);
    const next = [layer, ...layersRef.current];
    setLayers(next);
    setActiveLayerId(layer.id);
    setCompositeTrigger((v) => v + 1);
    pushHistory('New Solid Fill Layer', next, docWidth, docHeight, layer.id);
    showToast(`Added Solid Fill Layer (${fgColor.toUpperCase()})`);
  }, [docWidth, docHeight, fgColor, pushHistory, showToast]);

  const handleAddGradientFillLayer = useCallback(() => {
    const preset = GRADIENT_PRESETS.find((g) => g.id === gradientPresetId) || GRADIENT_PRESETS[0];
    const c = createOffscreenCanvas(docWidth, docHeight);
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, docWidth, docHeight);
      for (const st of preset.stops) grad.addColorStop(st.offset, st.color);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, docWidth, docHeight);
    }
    const layer: Layer = {
      id: uid('lyr'),
      name: `Gradient (${preset.name})`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: c,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    layer.thumbnail = generateLayerThumbnail(layer, docWidth, docHeight);
    const next = [layer, ...layersRef.current];
    setLayers(next);
    setActiveLayerId(layer.id);
    setCompositeTrigger((v) => v + 1);
    pushHistory('New Gradient Fill Layer', next, docWidth, docHeight, layer.id);
    showToast(`Added Gradient Fill Layer (${preset.name})`);
  }, [docWidth, docHeight, gradientPresetId, pushHistory, showToast]);

  // 15. Multi-Layer Selection, Linking, Grouping & Distribute H/V
  const handleToggleSelectLayer = useCallback(
    (id: string, additive: boolean, range: boolean) => {
      const all = layersRef.current;
      if (range) {
        const aIdx = all.findIndex((l) => l.id === activeLayerId);
        const bIdx = all.findIndex((l) => l.id === id);
        if (aIdx >= 0 && bIdx >= 0) {
          const [start, end] = aIdx < bIdx ? [aIdx, bIdx] : [bIdx, aIdx];
          setSelectedLayerIds(all.slice(start, end + 1).map((l) => l.id));
          setActiveLayerId(id);
          return;
        }
      }
      if (additive) {
        setSelectedLayerIds((prev) => {
          const base = prev.length > 0 ? prev : activeLayerId ? [activeLayerId] : [];
          return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
        });
        setActiveLayerId(id);
        return;
      }
      setSelectedLayerIds([id]);
      setActiveLayerId(id);
    },
    [activeLayerId],
  );

  const handleToggleLinkSelectedLayers = useCallback(() => {
    const ids = selectedLayerIds.length >= 2 ? selectedLayerIds : [activeLayerId];
    if (ids.length < 2) {
      showToast('Ctrl/Shift+Click at least 2 layers to link or unlink them');
      return;
    }
    const targets = layersRef.current.filter((l) => ids.includes(l.id));
    const firstLink = targets[0]?.linkedGroupId;
    const allSameLinked = Boolean(firstLink) && targets.every((l) => l.linkedGroupId === firstLink);
    const nextLinkId = allSameLinked ? undefined : uid('link');
    const next = layersRef.current.map((l) => (ids.includes(l.id) ? { ...l, linkedGroupId: nextLinkId } : l));
    setLayers(next);
    pushHistory(allSameLinked ? 'Unlink Layers' : 'Link Layers', next, docWidth, docHeight, activeLayerId);
    showToast(allSameLinked ? `Unlinked ${ids.length} layers` : `Linked ${ids.length} layers — they now move together`);
  }, [selectedLayerIds, activeLayerId, docWidth, docHeight, pushHistory, showToast]);

  const handleGroupSelectedLayers = useCallback(() => {
    const ids = selectedLayerIds.length >= 2 ? selectedLayerIds : activeLayerId ? [activeLayerId] : [];
    const groupId = uid('grp');
    const groupLayer: Layer = {
      id: groupId,
      name: `Group ${layersRef.current.filter((l) => l.type === 'group').length + 1}`,
      type: 'group',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: createOffscreenCanvas(1, 1),
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
      expanded: true,
    };
    const next: Layer[] = [
      groupLayer,
      ...layersRef.current.map((l) => (ids.includes(l.id) && l.type !== 'group' ? { ...l, parentId: groupId } : l)),
    ];
    setLayers(next);
    setActiveLayerId(groupId);
    setSelectedLayerIds([groupId]);
    setCompositeTrigger((v) => v + 1);
    pushHistory('Group Selected Layers', next, docWidth, docHeight, groupId);
    showToast(`Grouped ${ids.length} layer(s) into "${groupLayer.name}"`);
  }, [selectedLayerIds, activeLayerId, docWidth, docHeight, pushHistory, showToast]);

  const handleDistributeLayers = useCallback(
    (axis: 'horizontal' | 'vertical') => {
      const ids = selectedLayerIds.length >= 3 ? selectedLayerIds : layersRef.current.filter((l) => l.visible && l.type !== 'group' && l.type !== 'adjustment').slice(0, 5).map((l) => l.id);
      if (ids.length < 3) {
        showToast('Select at least 3 layers (Ctrl/Shift+Click) to distribute evenly');
        return;
      }
      const items = layersRef.current
        .filter((l) => ids.includes(l.id) && l.type !== 'group' && l.type !== 'adjustment')
        .map((l) => {
          const lctx = l.type === 'raster' ? l.canvas.getContext('2d', { willReadFrequently: true }) : null;
          const b = lctx
            ? findOpaqueContentBounds(
                lctx.getImageData(0, 0, l.canvas.width, l.canvas.height).data,
                l.canvas.width,
                l.canvas.height,
              )
            : null;
          return {
            id: l.id,
            x: l.x + (b ? b.minX : 0),
            y: l.y + (b ? b.minY : 0),
            width: b ? b.maxX - b.minX + 1 : l.width,
            height: b ? b.maxY - b.minY + 1 : l.height,
            offsetX: b ? b.minX : 0,
            offsetY: b ? b.minY : 0,
          };
        });
      if (items.length < 3) {
        showToast('Need at least 3 content layers to distribute');
        return;
      }
      const updatesArr = computeDistributedLayerPositions(items, axis);
      const updates = new Map(updatesArr.map((u) => [u.id, u]));
      const offsetById = new Map(items.map((it) => [it.id, it]));
      const next = layersRef.current.map((l) => {
        const u = updates.get(l.id);
        const orig = offsetById.get(l.id);
        if (!u || !orig) return l;
        return { ...l, x: u.x - orig.offsetX, y: u.y - orig.offsetY };
      });
      setLayers(next);
      setCompositeTrigger((v) => v + 1);
      pushHistory(`Distribute ${axis === 'horizontal' ? 'Horizontally' : 'Vertically'}`, next, docWidth, docHeight, activeLayerId);
      showToast(`Distributed ${items.length} layers ${axis === 'horizontal' ? 'horizontally' : 'vertically'}`);
    },
    [selectedLayerIds, docWidth, docHeight, activeLayerId, pushHistory, showToast],
  );

  // Move Layer with Linked Layer & Multi-Select Propagation
  const handleMoveLayerLinked = useCallback(
    (id: string, nextX: number, nextY: number) => {
      const target = layersRef.current.find((l) => l.id === id);
      if (!target) return;
      const dx = nextX - target.x;
      const dy = nextY - target.y;
      const linkGroup = target.linkedGroupId;
      const multiSet = selectedLayerIds.includes(id) && selectedLayerIds.length >= 2 ? new Set(selectedLayerIds) : null;
      if (!linkGroup && !multiSet) {
        updateLayer(id, { x: nextX, y: nextY }, false);
        return;
      }
      const next = layersRef.current.map((l) => {
        if (l.id === id) return { ...l, x: nextX, y: nextY };
        if (l.locked || l.type === 'group') return l;
        if ((linkGroup && l.linkedGroupId === linkGroup) || (multiSet && multiSet.has(l.id))) {
          return { ...l, x: l.x + dx, y: l.y + dy };
        }
        return l;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
    },
    [selectedLayerIds, updateLayer],
  );

  // 16. Vector Path -> Selection & Stroke Path with Active Brush
  const handleMakeSelectionFromPath = useCallback(
    (layerId?: string, shapeId?: string) => {
      const layer =
        (layerId ? layersRef.current.find((l) => l.id === layerId) : null) ||
        layersRef.current.find((l) => l.id === activeLayerId && l.vectorShapes?.length) ||
        layersRef.current.find((l) => (l.vectorShapes?.length || 0) > 0);
      if (!layer || !layer.vectorShapes?.length) {
        showToast('No vector path found — draw a shape or Pen path first');
        return;
      }
      const shapes = shapeId ? layer.vectorShapes.filter((s) => s.id === shapeId) : layer.vectorShapes;
      const maskC = createOffscreenCanvas(docWidth, docHeight);
      const mctx = maskC.getContext('2d', { willReadFrequently: true });
      if (!mctx) return;
      mctx.fillStyle = '#ffffff';
      for (const shape of shapes) {
        const pts = sampleVectorShapePoints(shape, 18);
        if (pts.length < 3) continue;
        mctx.beginPath();
        mctx.moveTo(pts[0].x + layer.x, pts[0].y + layer.y);
        for (let i = 1; i < pts.length; i++) {
          mctx.lineTo(pts[i].x + layer.x, pts[i].y + layer.y);
        }
        mctx.closePath();
        mctx.fill();
      }
      const img = mctx.getImageData(0, 0, docWidth, docHeight);
      const alpha = new Uint8Array(docWidth * docHeight);
      for (let i = 0; i < alpha.length; i++) alpha[i] = img.data[i * 4 + 3];
      const nextSel = selectionFromAlphaMask(alpha, docWidth, docHeight);
      if (!nextSel) {
        showToast('Vector path has no enclosed area to select');
        return;
      }
      setSelection(nextSel);
      showToast(`Created Selection from "${layer.name}" vector path`);
    },
    [activeLayerId, docWidth, docHeight, showToast],
  );

  const handleStrokePathWithBrush = useCallback(
    (layerId?: string, shapeId?: string) => {
      const layer =
        (layerId ? layersRef.current.find((l) => l.id === layerId) : null) ||
        layersRef.current.find((l) => l.id === activeLayerId && l.vectorShapes?.length) ||
        layersRef.current.find((l) => (l.vectorShapes?.length || 0) > 0);
      if (!layer || !layer.vectorShapes?.length) {
        showToast('No vector path found — draw a Pen or Shape path first');
        return;
      }
      const shapes = shapeId ? layer.vectorShapes.filter((s) => s.id === shapeId) : layer.vectorShapes;
      const strokeCanvas = createOffscreenCanvas(docWidth, docHeight);
      const sctx = strokeCanvas.getContext('2d', { willReadFrequently: true });
      if (!sctx) return;
      for (const shape of shapes) {
        const pts = sampleVectorShapePoints(shape, 24);
        if (pts.length < 2) continue;
        for (let i = 1; i < pts.length; i++) {
          const p0 = { x: pts[i - 1].x + layer.x, y: pts[i - 1].y + layer.y };
          const p1 = { x: pts[i].x + layer.x, y: pts[i].y + layer.y };
          drawBrushSegment(sctx, p0, p1, fgColor, brush, 'brush', 0.85, 0.85);
        }
      }
      const strokedLayer: Layer = {
        id: uid('lyr'),
        name: `Brush Stroke (${layer.name})`,
        type: 'raster',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        canvas: strokeCanvas,
        maskEnabled: false,
        effects: createDefaultLayerEffects(),
      };
      strokedLayer.thumbnail = generateLayerThumbnail(strokedLayer, docWidth, docHeight);
      const next = [strokedLayer, ...layersRef.current];
      setLayers(next);
      setActiveLayerId(strokedLayer.id);
      setCompositeTrigger((v) => v + 1);
      pushHistory('Stroke Path with Brush', next, docWidth, docHeight, strokedLayer.id);
      showToast(`Stroked path with active brush (${brush.size}px)`);
    },
    [activeLayerId, docWidth, docHeight, brush, fgColor, pushHistory, showToast],
  );

  // 13. Before / After Split-Screen Comparison Curtain (\)
  const handleToggleBeforeAfter = useCallback(async () => {
    if (beforeAfterSplit) {
      setBeforeAfterSplit(false);
      return;
    }
    const baseSnap = history[0];
    if (baseSnap) {
      try {
        const cached = historyLayersPoolRef.current.get(baseSnap.id);
        const restored = cached
          ? restoreFromCoWEntry(cached)
          : await deserializeLayers(baseSnap.layers, baseSnap.width, baseSnap.height);
        const c = createOffscreenCanvas(baseSnap.width, baseSnap.height);
        compositeDocument(c, restored, baseSnap.width, baseSnap.height);
        setBeforeAfterDataUrl(c.toDataURL('image/png'));
      } catch {
        setBeforeAfterDataUrl(null);
      }
    }
    setBeforeAfterSplit(true);
    showToast('Before / After Split Comparison ON — drag the center handle or press \\ to exit');
  }, [beforeAfterSplit, history, showToast]);

  // 20a. Watermark Stamp Studio
  const handleApplyWatermark = useCallback(
    (opts: WatermarkOptions) => {
      const c = createOffscreenCanvas(docWidth, docHeight);
      const wctx = c.getContext('2d');
      if (wctx) renderWatermarkToCanvas(wctx, docWidth, docHeight, opts);
      const wmLayer: Layer = {
        id: uid('lyr'),
        name: `Watermark (${opts.text.slice(0, 18) || 'Studio'})`,
        type: 'raster',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        canvas: c,
        maskEnabled: false,
        effects: createDefaultLayerEffects(),
      };
      wmLayer.thumbnail = generateLayerThumbnail(wmLayer, docWidth, docHeight);
      const next = [wmLayer, ...layersRef.current];
      setLayers(next);
      setActiveLayerId(wmLayer.id);
      setCompositeTrigger((v) => v + 1);
      pushHistory('Stamp Watermark Layer', next, docWidth, docHeight, wmLayer.id);
      setShowWatermarkModal(false);
      showToast('Stamped non-destructive Watermark layer');
    },
    [docWidth, docHeight, pushHistory, showToast],
  );

  // Frequency Separation (Low Tone + High Linear-Light Detail Group)
  const handleRunFrequencySeparation = useCallback(() => {
    const target = getTargetRasterLayer();
    if (!target) {
      showToast('Select a raster layer for Frequency Separation');
      return;
    }
    const w = target.canvas.width;
    const h = target.canvas.height;
    const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const orig = ctx.getImageData(0, 0, w, h).data;
    const lowData = applyGaussianBlur(orig, w, h, 6);
    const highData = new Uint8ClampedArray(orig.length);
    for (let i = 0; i < orig.length; i += 4) {
      highData[i] = Math.max(0, Math.min(255, Math.round(128 + (orig[i] - lowData[i]) * 0.5)));
      highData[i + 1] = Math.max(0, Math.min(255, Math.round(128 + (orig[i + 1] - lowData[i + 1]) * 0.5)));
      highData[i + 2] = Math.max(0, Math.min(255, Math.round(128 + (orig[i + 2] - lowData[i + 2]) * 0.5)));
      highData[i + 3] = orig[i + 3];
    }

    const lowCanvas = createOffscreenCanvas(w, h);
    lowCanvas.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(lowData), w, h), 0, 0);
    const highCanvas = createOffscreenCanvas(w, h);
    highCanvas.getContext('2d')?.putImageData(new ImageData(highData, w, h), 0, 0);

    const groupId = uid('grp_fs');
    const groupLayer: Layer = {
      id: groupId,
      name: `Freq Sep (${target.name})`,
      type: 'group',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: createOffscreenCanvas(1, 1),
      maskEnabled: false,
      expanded: true,
      effects: createDefaultLayerEffects(),
    };
    const highLayer: Layer = {
      id: uid('lyr_fs_hi'),
      name: 'High Frequency (Texture)',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'hard-light',
      parentId: groupId,
      x: target.x,
      y: target.y,
      width: w,
      height: h,
      canvas: highCanvas,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    highLayer.thumbnail = generateLayerThumbnail(highLayer, docWidth, docHeight);

    const lowLayer: Layer = {
      id: uid('lyr_fs_lo'),
      name: 'Low Frequency (Tone)',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      parentId: groupId,
      x: target.x,
      y: target.y,
      width: w,
      height: h,
      canvas: lowCanvas,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    lowLayer.thumbnail = generateLayerThumbnail(lowLayer, docWidth, docHeight);

    const next = [groupLayer, highLayer, lowLayer, ...layersRef.current];
    setLayers(next);
    setActiveLayerId(highLayer.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Frequency Separation', next, docWidth, docHeight, highLayer.id);
    broadcastLayerUpsert(lowLayer, 0);
    broadcastLayerUpsert(highLayer, 0);
    broadcastLayerUpsert(groupLayer, 0);
    showToast('Split into Low Frequency Tone + High Frequency Linear-Light Texture');
  }, [getTargetRasterLayer, docWidth, docHeight, pushHistory, broadcastLayerUpsert, showToast]);

  // Ultra 20 Studio Actions: Auto White Balance, Luminosity Masks, Doc Stats, Clipboard PNG, Layer Helpers
  const handleAutoWhiteBalance = useCallback(() => {
    const target = getTargetRasterLayer();
    if (!target) {
      showToast('Select a raster layer for Auto White Balance');
      return;
    }
    const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
    applyAutoWhiteBalance(img.data, 85);
    ctx.putImageData(img, 0, 0);
    const next = layersRef.current.map((l) =>
      l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
    );
    setLayers(next);
    setCompositeTrigger((c) => c + 1);
    setCloudSynced(false);
    pushHistory('Auto White Balance', next, docWidth, docHeight, target.id);
    broadcastLayerCanvasDelta(target);
    showToast('Applied Auto White Balance');
  }, [getTargetRasterLayer, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast]);

  const handleSelectLuminosity = useCallback(
    (range: LuminosityRangeKind) => {
      const flat = createOffscreenCanvas(docWidth, docHeight);
      compositeDocument(flat, layersRef.current, docWidth, docHeight, channels);
      const fctx = flat.getContext('2d', { willReadFrequently: true });
      if (!fctx) return;
      const img = fctx.getImageData(0, 0, docWidth, docHeight);
      const res = buildLuminositySelectionMask(img.data, docWidth, docHeight, range);
      if (!res.bounds || res.pixelCount === 0) {
        showToast(`No ${range} pixels found on canvas`);
        return;
      }
      setSelection({
        type: 'mask',
        x: res.bounds.x,
        y: res.bounds.y,
        width: res.bounds.width,
        height: res.bounds.height,
        mask: res.mask,
        maskWidth: docWidth,
        maskHeight: docHeight,
      });
      showToast(`Selected luminosity ${range} (${res.pixelCount.toLocaleString()} px)`);
    },
    [docWidth, docHeight, channels, showToast],
  );

  const handleOpenDocStats = useCallback(() => {
    const flat = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(flat, layersRef.current, docWidth, docHeight, channels);
    const fctx = flat.getContext('2d', { willReadFrequently: true });
    if (!fctx) return;
    const img = fctx.getImageData(0, 0, docWidth, docHeight);
    const stats = computeDocumentPixelStats(img.data, docWidth, docHeight, layersRef.current.length);
    setDocStatsModal(stats);
  }, [docWidth, docHeight, channels]);

  const handleCopyFlattenedClipboard = useCallback(async () => {
    try {
      const flat = createOffscreenCanvas(docWidth, docHeight);
      compositeDocument(flat, layersRef.current, docWidth, docHeight, channels);
      const blob = await new Promise<Blob | null>((resolve) => flat.toBlob(resolve, 'image/png'));
      if (blob && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Copied flattened PNG to system clipboard');
        return;
      }
      handleCopyMerged();
      showToast('Copied flattened composite to Studio clipboard');
    } catch {
      handleCopyMerged();
      showToast('Copied flattened composite to Studio clipboard');
    }
  }, [docWidth, docHeight, channels, handleCopyMerged, showToast]);

  const handleCenterActiveLayer = useCallback(
    (mode: 'center-both' | 'center-h' | 'center-v' = 'center-both') => {
      const layer = layersRef.current.find((l) => l.id === activeLayerId);
      if (!layer) return;
      const pos = computeLayerAlignmentPosition(docWidth, docHeight, layer.width, layer.height, layer.x, layer.y, mode);
      updateLayer(layer.id, { x: pos.x, y: pos.y }, true);
      const next = layersRef.current.map((l) => (l.id === layer.id ? { ...l, x: pos.x, y: pos.y } : l));
      pushHistory('Center Layer', next, docWidth, docHeight, layer.id);
      showToast(`Centered "${layer.name}" on canvas`);
    },
    [activeLayerId, docWidth, docHeight, updateLayer, pushHistory, showToast],
  );

  const handleCycleLayerColorTag = useCallback(() => {
    const layer = layersRef.current.find((l) => l.id === activeLayerId);
    if (!layer) return;
    const nextTag = nextLayerColorTag(layer.colorTag);
    updateLayer(layer.id, { colorTag: nextTag }, true);
    showToast(`Layer tag: ${LAYER_COLOR_TAG_META[nextTag].label}`);
  }, [activeLayerId, updateLayer, showToast]);

  const handleInvertActiveLayerMask = useCallback(() => {
    const layer = layersRef.current.find((l) => l.id === activeLayerId);
    if (!layer || !layer.maskEnabled || !layer.maskCanvas) {
      showToast('Active layer does not have a Layer Mask yet');
      return;
    }
    const mctx = layer.maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!mctx) return;
    const img = mctx.getImageData(0, 0, layer.maskCanvas.width, layer.maskCanvas.height);
    invertAlphaChannelBuffer(img.data);
    mctx.putImageData(img, 0, 0);
    const next = layersRef.current.map((l) =>
      l.id === layer.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
    );
    setLayers(next);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Invert Layer Mask', next, docWidth, docHeight, layer.id);
    if (workspaceMode === 'shared') {
      collab.broadcastEvent('layer:pixel-delta', {
        layerId: layer.id,
        isMask: true,
        x: 0,
        y: 0,
        width: layer.maskCanvas.width,
        height: layer.maskCanvas.height,
        dataUrl: layer.maskCanvas.toDataURL('image/png'),
      });
    }
    showToast('Inverted active Layer Mask');
  }, [activeLayerId, docWidth, docHeight, pushHistory, workspaceMode, collab, showToast]);

  const handleUnlockAllLayers = useCallback(() => {
    let unlockedCount = 0;
    const next = layersRef.current.map((l) => {
      if (l.locked || l.alphaLock || l.positionLocked) {
        unlockedCount++;
        return { ...l, locked: false, alphaLock: false, positionLocked: false };
      }
      return l;
    });
    if (unlockedCount === 0) {
      showToast('All layers are already unlocked');
      return;
    }
    setLayers(next);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Unlock All Layers', next, docWidth, docHeight, activeLayerId);
    showToast(`Unlocked ${unlockedCount} layer${unlockedCount === 1 ? '' : 's'}`);
  }, [docWidth, docHeight, activeLayerId, pushHistory, showToast]);

  // Apex 20 Studio Actions: Auto-Crop White Margins, Palette Extractor, Defringe, Lum→Mask, Trim Layer, Batch Rename, Reverse Stack
  const handleAutoCropWhiteMargins = useCallback(() => {
    const flat = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(flat, layersRef.current, docWidth, docHeight, channels);
    const fctx = flat.getContext('2d', { willReadFrequently: true });
    if (!fctx) return;
    const img = fctx.getImageData(0, 0, docWidth, docHeight);
    const bounds = computeWhiteMarginTrimBounds(img.data, docWidth, docHeight, 24);
    if (!bounds || (bounds.x === 0 && bounds.y === 0 && bounds.width === docWidth && bounds.height === docHeight)) {
      showToast('No solid paper or border margins detected to crop');
      return;
    }
    applyPendingCrop(bounds);
    showToast(`Auto-cropped margins to ${bounds.width}×${bounds.height} px`);
  }, [docWidth, docHeight, channels, applyPendingCrop, showToast]);

  const handleExtractDominantPalette = useCallback(() => {
    const flat = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(flat, layersRef.current, docWidth, docHeight, channels);
    const fctx = flat.getContext('2d', { willReadFrequently: true });
    if (!fctx) return;
    const img = fctx.getImageData(0, 0, docWidth, docHeight);
    const swatches = extractDominantPalette(img.data, docWidth, docHeight, 8);
    if (swatches.length === 0) {
      showToast('Canvas is transparent — paint or open an image to extract colors');
      return;
    }
    setPaletteModal(swatches);
  }, [docWidth, docHeight, channels, showToast]);

  const handleDefringeActiveLayer = useCallback(() => {
    const target = getTargetRasterLayer();
    if (!target) {
      showToast('Select a raster layer to defringe edge halos');
      return;
    }
    const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
    applyDefringeMatting(img.data, target.canvas.width, target.canvas.height, 2);
    ctx.putImageData(img, 0, 0);
    const next = layersRef.current.map((l) =>
      l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
    );
    setLayers(next);
    setCompositeTrigger((c) => c + 1);
    setCloudSynced(false);
    pushHistory('Matting: Defringe Layer', next, docWidth, docHeight, target.id);
    broadcastLayerCanvasDelta(target);
    showToast('Defringed 2px cutout halo on active layer');
  }, [getTargetRasterLayer, docWidth, docHeight, pushHistory, broadcastLayerCanvasDelta, showToast]);

  const handleLayerLuminanceToMask = useCallback(() => {
    const target = getTargetRasterLayer();
    if (!target) {
      showToast('Select a raster layer to convert luminance into a mask');
      return;
    }
    const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
    const maskPixels = convertLayerPixelsToLuminanceMask(img.data);
    const maskCanvas = createOffscreenCanvas(target.canvas.width, target.canvas.height);
    const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!mctx) return;
    const maskImg = mctx.createImageData(target.canvas.width, target.canvas.height);
    maskImg.data.set(maskPixels);
    mctx.putImageData(maskImg, 0, 0);
    const next = layersRef.current.map((l) => {
      if (l.id !== target.id) return l;
      const updated = { ...l, maskCanvas, maskEnabled: true };
      return { ...updated, thumbnail: generateLayerThumbnail(updated, docWidth, docHeight) };
    });
    setLayers(next);
    setCompositeTrigger((c) => c + 1);
    setCloudSynced(false);
    pushHistory('Convert Luminance to Mask', next, docWidth, docHeight, target.id);
    showToast('Converted active layer luminance into a non-destructive Layer Mask');
  }, [getTargetRasterLayer, docWidth, docHeight, pushHistory, showToast]);

  const handleTrimLayerToContent = useCallback(() => {
    const target = getTargetRasterLayer();
    if (!target) {
      showToast('Select a raster layer to trim transparent padding');
      return;
    }
    const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
    const bounds = computeContentTightBounds(img.data, target.canvas.width, target.canvas.height);
    if (!bounds) {
      showToast('Active layer has no visible pixels to trim');
      return;
    }
    if (
      bounds.x === 0 &&
      bounds.y === 0 &&
      bounds.width === target.canvas.width &&
      bounds.height === target.canvas.height
    ) {
      showToast('Active layer bounds are already tight to content');
      return;
    }
    const trimmed = createOffscreenCanvas(bounds.width, bounds.height);
    const tctx = trimmed.getContext('2d');
    if (!tctx) return;
    tctx.drawImage(target.canvas, bounds.x, bounds.y, bounds.width, bounds.height, 0, 0, bounds.width, bounds.height);
    const next = layersRef.current.map((l) => {
      if (l.id !== target.id) return l;
      const updated = {
        ...l,
        canvas: trimmed,
        x: l.x + bounds.x,
        y: l.y + bounds.y,
        width: bounds.width,
        height: bounds.height,
      };
      return { ...updated, thumbnail: generateLayerThumbnail(updated, docWidth, docHeight) };
    });
    setLayers(next);
    setCompositeTrigger((c) => c + 1);
    setCloudSynced(false);
    pushHistory('Trim Layer Bounds', next, docWidth, docHeight, target.id);
    showToast(`Trimmed "${target.name}" to ${bounds.width}×${bounds.height} px`);
  }, [getTargetRasterLayer, docWidth, docHeight, pushHistory, showToast]);

  const handleBatchRenameLayers = useCallback(() => {
    const renamed = generateSequentialLayerNames(layersRef.current, 'Layer');
    const nameMap = new Map(renamed.map((r) => [r.id, r.name]));
    const next = layersRef.current.map((l) => ({ ...l, name: nameMap.get(l.id) || l.name }));
    setLayers(next);
    pushHistory('Batch Auto-Rename Layers', next, docWidth, docHeight, activeLayerId);
    showToast(`Batch renamed ${next.length} layers`);
  }, [docWidth, docHeight, activeLayerId, pushHistory, showToast]);

  const handleReverseLayerOrder = useCallback(() => {
    if (layersRef.current.length < 2) {
      showToast('Need at least 2 layers to reverse stack order');
      return;
    }
    const next = reverseLayerStackOrder(layersRef.current);
    setLayers(next);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Reverse Layer Stack Order', next, docWidth, docHeight, activeLayerId);
    showToast('Reversed layer stack order');
  }, [docWidth, docHeight, activeLayerId, pushHistory, showToast]);

  // Vector Boolean Ops (Unite / Subtract / Intersect / Exclude) via Planar CSG Engine
  const handleVectorBooleanOp = useCallback(
    (layerId: string, op: VectorBooleanOp) => {
      const layer = layersRef.current.find((l) => l.id === layerId && l.type === 'vector');
      if (!layer || !layer.vectorShapes || layer.vectorShapes.length < 2) {
        showToast('Draw at least 2 shapes on this Vector Layer to run Boolean operations');
        return;
      }
      const shapes = layer.vectorShapes;
      const shapeA = shapes[shapes.length - 2];
      const shapeB = shapes[shapes.length - 1];
      const combined = executeVectorBoolean([shapeA, shapeB], op);
      if (!combined || combined.length === 0) {
        showToast(`Boolean ${op} produced an empty path`);
        return;
      }
      const nextShapes: VectorShape[] = [...shapes.slice(0, -2), ...combined];
      updateLayerVectorShapes(layerId, nextShapes, true);
      if (workspaceMode === 'shared') {
        const updated = layersRef.current.find((l) => l.id === layerId);
        if (updated) broadcastLayerUpsert({ ...updated, vectorShapes: nextShapes }, layersRef.current.indexOf(updated));
      }
      showToast(`Vector Boolean ${op} applied`);
    },
    [updateLayerVectorShapes, workspaceMode, broadcastLayerUpsert, showToast],
  );

  // Flagship: Open Live Layer Styles (fx) Studio
  const handleOpenLayerStyles = useCallback(
    (explicitLayerId?: string) => {
      const targetId = explicitLayerId || activeLayerId;
      const layer = layersRef.current.find((l) => l.id === targetId);
      if (!layer) return;
      setLayerStylesTargetId(layer.id);
      setShowLayerStylesModal(true);
    },
    [activeLayerId],
  );

  // Flagship: Non-Destructive Smart Objects & Re-Editable Smart Filter Stack
  const handleConvertToSmartObject = useCallback(
    (explicitLayerId?: string) => {
      const targetId = explicitLayerId || activeLayerId;
      const target = layersRef.current.find((l) => l.id === targetId);
      if (!target || target.type === 'group' || target.type === 'adjustment') {
        showToast('Select a Raster, Vector, or Type layer to convert to a Smart Object');
        return;
      }
      if (target.smartObject) {
        showToast(`"${target.name}" is already a Smart Object`);
        return;
      }
      const baked = createOffscreenCanvas(docWidth, docHeight);
      const bCtx = baked.getContext('2d');
      if (bCtx) {
        if (target.type === 'raster') {
          bCtx.drawImage(target.canvas, target.x, target.y);
        } else {
          drawSingleLayer(bCtx, target, null, layersRef.current);
        }
      }
      const sourceDataUrl = baked.toDataURL('image/png');
      const sourceType: 'raster' | 'vector' | 'text' =
        target.type === 'vector' || target.type === 'text' ? target.type : 'raster';
      const next = layersRef.current.map((l) => {
        if (l.id !== target.id) return l;
        const converted: Layer = {
          ...l,
          type: 'raster',
          x: 0,
          y: 0,
          width: docWidth,
          height: docHeight,
          canvas: baked,
          smartObject: {
            sourceDataUrl,
            sourceWidth: docWidth,
            sourceHeight: docHeight,
            sourceType,
            filters: [],
            revision: 1,
          },
        };
        converted.thumbnail = generateLayerThumbnail(converted, docWidth, docHeight);
        return converted;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Convert "${target.name}" to Smart Object`, next, docWidth, docHeight, target.id);
      showToast(`Converted "${target.name}" to Smart Object — filters are now non-destructive`);
    },
    [activeLayerId, docWidth, docHeight, pushHistory, showToast],
  );

  const handleRasterizeSmartObject = useCallback(
    (explicitLayerId?: string) => {
      const targetId = explicitLayerId || activeLayerId;
      const target = layersRef.current.find((l) => l.id === targetId && Boolean(l.smartObject));
      if (!target) {
        showToast('Active layer is not a Smart Object');
        return;
      }
      const next = layersRef.current.map((l) => {
        if (l.id !== target.id) return l;
        const rasterized: Layer = {
          ...l,
          canvas: cloneCanvas(l.canvas),
          smartObject: undefined,
        };
        rasterized.thumbnail = generateLayerThumbnail(rasterized, docWidth, docHeight);
        return rasterized;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Rasterize Smart Object "${target.name}"`, next, docWidth, docHeight, target.id);
      showToast(`Rasterized Smart Object "${target.name}"`);
    },
    [activeLayerId, docWidth, docHeight, pushHistory, showToast],
  );

  const recomputeAndCommitSmartObject = useCallback(
    async (layerId: string, nextSmartObj: NonNullable<Layer['smartObject']>, historyLabel: string) => {
      const target = layersRef.current.find((l) => l.id === layerId && Boolean(l.smartObject));
      if (!target) return;
      const workCanvas = createOffscreenCanvas(nextSmartObj.sourceWidth || docWidth, nextSmartObj.sourceHeight || docHeight);
      const tempLayer: Layer = { ...target, canvas: workCanvas, smartObject: nextSmartObj };
      await recomputeSmartObjectCanvas(tempLayer);
      const next = layersRef.current.map((l) => {
        if (l.id !== layerId) return l;
        const updated: Layer = {
          ...l,
          canvas: tempLayer.canvas,
          smartObject: nextSmartObj,
        };
        updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
        return updated;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(historyLabel, next, docWidth, docHeight, layerId);
    },
    [docWidth, docHeight, pushHistory],
  );

  const handleApplyFilterGallery = useCallback(
    async (
      filterType: FilterDialogType,
      label: string,
      params: Record<string, number | string | boolean>,
      asSmartFilter: boolean,
    ) => {
      const target = getTargetRasterLayer();
      if (!target) {
        showToast('Select an unlocked raster layer to apply filters');
        return;
      }
      setShowFilterGalleryModal(false);

      if (asSmartFilter || Boolean(target.smartObject)) {
        let baseLayer = target;
        if (!baseLayer.smartObject) {
          const baked = createOffscreenCanvas(docWidth, docHeight);
          const bCtx = baked.getContext('2d');
          if (bCtx) bCtx.drawImage(baseLayer.canvas, baseLayer.x, baseLayer.y);
          baseLayer = {
            ...baseLayer,
            x: 0,
            y: 0,
            width: docWidth,
            height: docHeight,
            canvas: baked,
            smartObject: {
              sourceDataUrl: baked.toDataURL('image/png'),
              sourceWidth: docWidth,
              sourceHeight: docHeight,
              sourceType: 'raster',
              filters: [],
              revision: 1,
            },
          };
          layersRef.current = layersRef.current.map((l) => (l.id === baseLayer.id ? baseLayer : l));
        }
        const nextSo = appendSmartFilter(baseLayer.smartObject!, {
          filterType,
          label,
          enabled: true,
          opacity: 100,
          params,
        });
        await recomputeAndCommitSmartObject(baseLayer.id, nextSo, `Smart Filter: ${label}`);
        showToast(`Applied Smart Filter "${label}" (toggle or remove anytime in Layers)`);
        return;
      }

      // Direct raster filter application
      const w = target.canvas.width;
      const h = target.canvas.height;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const srcImg = ctx.getImageData(0, 0, w, h);
      const outRgba = runPixelFilterByType(srcImg.data, w, h, filterType, params);
      const nextCanvas = createOffscreenCanvas(w, h);
      const nCtx = nextCanvas.getContext('2d');
      if (nCtx) {
        nCtx.putImageData(new ImageData(new Uint8ClampedArray(outRgba), w, h), 0, 0);
      }
      const next = layersRef.current.map((l) => {
        if (l.id !== target.id) return l;
        const updated: Layer = { ...l, canvas: nextCanvas };
        updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
        return updated;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Filter: ${label}`, next, docWidth, docHeight, target.id);
      const updatedTarget = next.find((l) => l.id === target.id);
      if (updatedTarget) broadcastLayerCanvasDelta(updatedTarget);
      showToast(`Applied Filter "${label}"`);
    },
    [getTargetRasterLayer, docWidth, docHeight, pushHistory, recomputeAndCommitSmartObject, broadcastLayerCanvasDelta, showToast],
  );

  const handleToggleSmartFilter = useCallback(
    (layerId: string, filterId: string) => {
      const target = layersRef.current.find((l) => l.id === layerId && Boolean(l.smartObject));
      if (!target?.smartObject) return;
      const nextSo = toggleSmartFilter(target.smartObject, filterId);
      void recomputeAndCommitSmartObject(layerId, nextSo, 'Toggle Smart Filter');
    },
    [recomputeAndCommitSmartObject],
  );

  const handleRemoveSmartFilter = useCallback(
    (layerId: string, filterId: string) => {
      const target = layersRef.current.find((l) => l.id === layerId && Boolean(l.smartObject));
      if (!target?.smartObject) return;
      const nextSo = removeSmartFilter(target.smartObject, filterId);
      void recomputeAndCommitSmartObject(layerId, nextSo, 'Remove Smart Filter');
    },
    [recomputeAndCommitSmartObject],
  );

  const handleReorderSmartFilter = useCallback(
    (layerId: string, filterId: string, dir: 'up' | 'down') => {
      const target = layersRef.current.find((l) => l.id === layerId && Boolean(l.smartObject));
      if (!target?.smartObject) return;
      const nextSo = reorderSmartFilter(target.smartObject, filterId, dir === 'up' ? -1 : 1);
      void recomputeAndCommitSmartObject(layerId, nextSo, 'Reorder Smart Filter');
    },
    [recomputeAndCommitSmartObject],
  );

  // Flagship: 2D Animation Timeline (Onion Skinning, Playback Loop, Frame Ops, GIF89a & Sprite Sheet Export)
  const handleSelectAnimationFrame = useCallback(
    (frameIdx: number) => {
      const frames = getAnimationFrameLayers(layersRef.current, animation);
      if (frames.length === 0) return;
      const clamped = Math.max(0, Math.min(frames.length - 1, frameIdx));
      const targetLayer = frames[clamped];
      const nextLayers = layersRef.current.map((l) => {
        if (animation.pinnedBgLayerId && l.id === animation.pinnedBgLayerId) {
          return { ...l, visible: true };
        }
        if (animation.pinnedFgLayerId && l.id === animation.pinnedFgLayerId) {
          return { ...l, visible: true };
        }
        if (frames.some((f) => f.id === l.id)) {
          return { ...l, visible: l.id === targetLayer.id };
        }
        return l;
      });
      setLayers(nextLayers);
      setActiveLayerId(targetLayer.id);
      setAnimation((a) => ({ ...a, activeFrameIndex: clamped }));
      setCompositeTrigger((c) => c + 1);
    },
    [animation],
  );

  const handleAddAnimationFrame = useCallback(() => {
    const frames = getAnimationFrameLayers(layersRef.current, animation);
    const frameNum = frames.length + 1;
    const newLayer: Layer = {
      id: uid('layer'),
      name: `Frame ${frameNum}`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: createOffscreenCanvas(docWidth, docHeight),
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    const nextLayers = [
      newLayer,
      ...layersRef.current.map((l) =>
        animation.pinnedBgLayerId && l.id === animation.pinnedBgLayerId
          ? { ...l, visible: true }
          : frames.some((f) => f.id === l.id)
            ? { ...l, visible: false }
            : l,
      ),
    ];
    const nextFrames = getAnimationFrameLayers(nextLayers, animation);
    const nextIdx = Math.max(0, nextFrames.length - 1);
    setLayers(nextLayers);
    setActiveLayerId(newLayer.id);
    setAnimation((a) => ({ ...a, enabled: true, activeFrameIndex: nextIdx }));
    setCompositeTrigger((c) => c + 1);
    pushHistory(`Add Animation Frame ${frameNum}`, nextLayers, docWidth, docHeight, newLayer.id);
    showToast(`Added Frame ${frameNum}`);
  }, [animation, docWidth, docHeight, pushHistory, showToast]);

  const handleDuplicateAnimationFrame = useCallback(() => {
    const frames = getAnimationFrameLayers(layersRef.current, animation);
    const current = frames[Math.min(animation.activeFrameIndex, Math.max(0, frames.length - 1))];
    if (!current) return;
    const dup: Layer = {
      ...current,
      id: uid('layer'),
      name: `Frame ${frames.length + 1}`,
      visible: true,
      canvas: cloneCanvas(current.canvas),
      maskCanvas: current.maskCanvas ? cloneCanvas(current.maskCanvas) : undefined,
      vectorShapes: current.vectorShapes ? JSON.parse(JSON.stringify(current.vectorShapes)) : undefined,
      textData: current.textData ? { ...current.textData } : undefined,
    };
    dup.thumbnail = generateLayerThumbnail(dup, docWidth, docHeight);
    const nextLayers = [
      dup,
      ...layersRef.current.map((l) =>
        frames.some((f) => f.id === l.id) ? { ...l, visible: false } : l,
      ),
    ];
    const nextFrames = getAnimationFrameLayers(nextLayers, animation);
    setLayers(nextLayers);
    setActiveLayerId(dup.id);
    setAnimation((a) => ({ ...a, activeFrameIndex: Math.max(0, nextFrames.length - 1) }));
    setCompositeTrigger((c) => c + 1);
    pushHistory('Duplicate Frame', nextLayers, docWidth, docHeight, dup.id);
    showToast(`Duplicated Frame ${frames.length + 1}`);
  }, [animation, docWidth, docHeight, pushHistory, showToast]);

  const handleDeleteAnimationFrame = useCallback(() => {
    const frames = getAnimationFrameLayers(layersRef.current, animation);
    if (frames.length <= 1) return;
    const target = frames[Math.min(animation.activeFrameIndex, frames.length - 1)];
    if (!target) return;
    const nextLayers = layersRef.current.filter((l) => l.id !== target.id);
    const nextFrames = getAnimationFrameLayers(nextLayers, animation);
    const nextIdx = Math.min(animation.activeFrameIndex, Math.max(0, nextFrames.length - 1));
    const activeFrame = nextFrames[nextIdx];
    const synced = nextLayers.map((l) =>
      nextFrames.some((f) => f.id === l.id) ? { ...l, visible: l.id === activeFrame?.id } : l,
    );
    setLayers(synced);
    if (activeFrame) setActiveLayerId(activeFrame.id);
    setAnimation((a) => ({ ...a, activeFrameIndex: nextIdx }));
    setCompositeTrigger((c) => c + 1);
    pushHistory('Delete Animation Frame', synced, docWidth, docHeight, activeFrame?.id || synced[0]?.id || '');
  }, [animation, docWidth, docHeight, pushHistory]);

  // Playback timer when Animation Timeline is playing
  useEffect(() => {
    if (!animation.enabled || !animation.playing) return;
    const intervalMs = Math.max(20, Math.round(1000 / Math.max(1, animation.fps)));
    const timer = window.setInterval(() => {
      setAnimation((prev) => {
        const frames = getAnimationFrameLayers(layersRef.current, prev);
        if (frames.length <= 1) return prev;
        const stepped = stepAnimationFrame(prev.activeFrameIndex, frames.length, prev.loopMode, animDirectionRef.current);
        animDirectionRef.current = stepped.nextDirection;
        const targetFrame = frames[stepped.nextIndex];
        if (targetFrame) {
          const nextLayers = layersRef.current.map((l) => {
            if (prev.pinnedBgLayerId && l.id === prev.pinnedBgLayerId) {
              return { ...l, visible: true };
            }
            if (prev.pinnedFgLayerId && l.id === prev.pinnedFgLayerId) {
              return { ...l, visible: true };
            }
            if (frames.some((f) => f.id === l.id)) {
              return { ...l, visible: l.id === targetFrame.id };
            }
            return l;
          });
          setLayers(nextLayers);
          setActiveLayerId(targetFrame.id);
          setCompositeTrigger((c) => c + 1);
        }
        return {
          ...prev,
          activeFrameIndex: stepped.nextIndex,
          playing: !stepped.shouldStop,
        };
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [animation.enabled, animation.playing, animation.fps]);

  const renderAnimationFrameBuffers = useCallback(
    (maxDim: number) => {
      const frames = getAnimationFrameLayers(layersRef.current, animation);
      const scale = Math.min(1, maxDim / Math.max(1, docWidth, docHeight));
      const outW = Math.max(1, Math.round(docWidth * scale));
      const outH = Math.max(1, Math.round(docHeight * scale));
      const fullCanvas = createOffscreenCanvas(docWidth, docHeight);
      const scaledCanvas = createOffscreenCanvas(outW, outH);
      const sCtx = scaledCanvas.getContext('2d', { willReadFrequently: true });
      const buffers: Uint8ClampedArray[] = [];
      const canvases: HTMLCanvasElement[] = [];

      for (const frame of frames) {
        const frameLayers = layersRef.current.map((l) => {
          if (animation.pinnedBgLayerId && l.id === animation.pinnedBgLayerId) {
            return { ...l, visible: true };
          }
          if (animation.pinnedFgLayerId && l.id === animation.pinnedFgLayerId) {
            return { ...l, visible: true };
          }
          if (frames.some((f) => f.id === l.id)) {
            return { ...l, visible: l.id === frame.id };
          }
          return l;
        });
        compositeDocument(fullCanvas, frameLayers, docWidth, docHeight, { r: true, g: true, b: true }, undefined, null, null, 'none', canvasPaper, null);
        if (sCtx) {
          sCtx.clearRect(0, 0, outW, outH);
          sCtx.drawImage(fullCanvas, 0, 0, outW, outH);
          buffers.push(new Uint8ClampedArray(sCtx.getImageData(0, 0, outW, outH).data));
          canvases.push(cloneCanvas(scaledCanvas));
        }
      }
      return { outW, outH, buffers, canvases };
    },
    [animation, docWidth, docHeight, canvasPaper],
  );

  const handleExportAnimationGif = useCallback(() => {
    setExportingAnimation(true);
    window.setTimeout(() => {
      try {
        const { outW, outH, buffers } = renderAnimationFrameBuffers(640);
        if (buffers.length === 0) {
          showToast('Add at least 1 frame to export GIF');
          return;
        }
        const delayCs = Math.max(2, Math.round(100 / Math.max(1, animation.fps)));
        const gifBytes = encodeAnimatedGif89a(
          outW,
          outH,
          buffers.map((rgba) => ({ rgba, delayCs })),
          animation.loopMode === 'once' ? 1 : 0,
          true,
        );
        const blob = new Blob([gifBytes.buffer as ArrayBuffer], { type: 'image/gif' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${docName.replace(/[^a-z0-9_-]+/gi, '_')}_animation.gif`;
        a.click();
        URL.revokeObjectURL(url);
        showToast(`Exported Animated GIF (${buffers.length} frames @ ${animation.fps} FPS)`);
      } finally {
        setExportingAnimation(false);
      }
    }, 30);
  }, [renderAnimationFrameBuffers, animation.fps, animation.loopMode, docName, showToast]);

  const handleExportAnimationSpriteSheet = useCallback(() => {
    setExportingAnimation(true);
    window.setTimeout(async () => {
      try {
        const { outW, outH, canvases } = renderAnimationFrameBuffers(512);
        if (canvases.length === 0) {
          showToast('Add at least 1 animation frame first');
          return;
        }
        const layout = computeSpriteSheetLayout(canvases.length, outW, outH);
        const sheet = createOffscreenCanvas(layout.sheetWidth, layout.sheetHeight);
        const ctx = sheet.getContext('2d');
        if (ctx) {
          canvases.forEach((fc, idx) => {
            const col = idx % layout.columns;
            const row = Math.floor(idx / layout.columns);
            ctx.drawImage(fc, col * outW, row * outH);
          });
        }
        const pngBlob = await new Promise<Blob | null>((res) => sheet.toBlob(res, 'image/png'));
        if (!pngBlob) return;
        const safeBase = docName.replace(/[^a-z0-9_-]+/gi, '_') || 'shoal';
        const pngName = `${safeBase}_spritesheet_${layout.columns}x${layout.rows}.png`;
        const atlasJson = buildSpriteSheetAtlasJson(
          safeBase,
          pngName,
          outW,
          outH,
          layout.columns,
          layout.rows,
          canvases.length,
          animation.fps,
        );
        const zipBytes = buildZipArchive([
          { name: pngName, data: new Uint8Array(await pngBlob.arrayBuffer()) },
          { name: `${safeBase}_atlas.json`, data: new TextEncoder().encode(atlasJson) },
        ]);
        const blob = new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeBase}_spritesheet_atlas.zip`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast(
          `Exported Sprite Sheet + JSON Atlas ZIP (${canvases.length} frames, ${layout.sheetWidth}×${layout.sheetHeight})`,
        );
      } finally {
        setExportingAnimation(false);
      }
    }, 30);
  }, [renderAnimationFrameBuffers, animation.fps, docName, showToast]);

  const handleExportAnimationApng = useCallback(() => {
    setExportingAnimation(true);
    window.setTimeout(() => {
      try {
        const { outW, outH, buffers } = renderAnimationFrameBuffers(640);
        if (buffers.length === 0) {
          showToast('Add at least 1 frame to export APNG');
          return;
        }
        const delayMs = Math.max(20, Math.round(1000 / Math.max(1, animation.fps)));
        const apngBytes = encodeAnimatedPng(
          outW,
          outH,
          buffers.map((rgba) => ({ rgba, delayMs })),
          animation.loopMode === 'once' ? 1 : 0,
        );
        const blob = new Blob([apngBytes.buffer as ArrayBuffer], { type: 'image/apng' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${docName.replace(/[^a-z0-9_-]+/gi, '_')}_animation.apng`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast(`Exported Lossless 24-bit APNG (${buffers.length} frames @ ${animation.fps} FPS)`);
      } finally {
        setExportingAnimation(false);
      }
    }, 30);
  }, [renderAnimationFrameBuffers, animation.fps, animation.loopMode, docName, showToast]);

  const handleExportAnimationPngSequenceZip = useCallback(() => {
    setExportingAnimation(true);
    window.setTimeout(async () => {
      try {
        const { outW, outH, canvases } = renderAnimationFrameBuffers(1024);
        if (canvases.length === 0) {
          showToast('Add at least 1 frame to export PNG sequence');
          return;
        }
        const safeBase = docName.replace(/[^a-z0-9_-]+/gi, '_') || 'shoal';
        const entries: Array<{ name: string; data: Uint8Array }> = [];
        for (let i = 0; i < canvases.length; i++) {
          const blob = await new Promise<Blob | null>((res) => canvases[i].toBlob(res, 'image/png'));
          if (!blob) continue;
          entries.push({
            name: `${safeBase}_frame_${String(i + 1).padStart(3, '0')}.png`,
            data: new Uint8Array(await blob.arrayBuffer()),
          });
        }
        const manifest = JSON.stringify(
          {
            app: 'Shoal Studio',
            name: docName,
            width: outW,
            height: outH,
            fps: animation.fps,
            loopMode: animation.loopMode,
            frameCount: entries.length,
          },
          null,
          2,
        );
        entries.push({ name: 'animation_manifest.json', data: new TextEncoder().encode(manifest) });
        const zipBytes = buildZipArchive(entries);
        const blob = new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeBase}_png_sequence.zip`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast(`Exported PNG Sequence ZIP (${canvases.length} lossless frames)`);
      } finally {
        setExportingAnimation(false);
      }
    }, 30);
  }, [renderAnimationFrameBuffers, animation.fps, animation.loopMode, docName, showToast]);

  const handleExportAnimationWebm = useCallback(async () => {
    if (typeof MediaRecorder === 'undefined') {
      showToast('This browser does not support MediaRecorder WebM export — use APNG or GIF');
      return;
    }
    const { outW, outH, canvases } = renderAnimationFrameBuffers(960);
    if (canvases.length === 0) {
      showToast('Add at least 1 frame to export WebM video');
      return;
    }
    setExportingAnimation(true);
    try {
      const stage = createOffscreenCanvas(outW, outH);
      const sCtx = stage.getContext('2d');
      if (!sCtx || typeof stage.captureStream !== 'function') {
        showToast('Canvas captureStream unsupported in this browser — try APNG or GIF');
        return;
      }
      const stream = stage.captureStream(Math.max(12, animation.fps));
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
          ? 'video/webm;codecs=vp8'
          : 'video/webm';
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      const donePromise = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });
      recorder.start();
      const frameMs = Math.max(25, Math.round(1000 / Math.max(1, animation.fps)));
      for (let i = 0; i < canvases.length; i++) {
        sCtx.clearRect(0, 0, outW, outH);
        sCtx.drawImage(canvases[i], 0, 0);
        await new Promise((r) => window.setTimeout(r, frameMs));
      }
      recorder.stop();
      await donePromise;
      const videoBlob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(videoBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${docName.replace(/[^a-z0-9_-]+/gi, '_')}_animation.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Exported WebM Video (${canvases.length} frames @ ${animation.fps} FPS)`);
    } catch {
      showToast('WebM recording failed — exported frames remain safe; try APNG or GIF');
    } finally {
      setExportingAnimation(false);
    }
  }, [renderAnimationFrameBuffers, animation.fps, docName, showToast]);

  // 2D Skeletal Auto-Rigger, Live LBS Preview, Weight Painter & Pose Tweening
  const applyRigDeformationToCanvas = useCallback(
    (rig: RigSkeleton, targetCanvas: HTMLCanvasElement, previewMaxDim?: number) => {
      const bindCanvas = rigBindCanvasRef.current;
      if (!bindCanvas) return;
      const fullW = bindCanvas.width;
      const fullH = bindCanvas.height;
      const dstCtx = targetCanvas.getContext('2d');
      if (!dstCtx) return;

      if (previewMaxDim && Math.max(fullW, fullH) > previewMaxDim) {
        const scale = previewMaxDim / Math.max(fullW, fullH);
        const pw = Math.max(32, Math.round(fullW * scale));
        const ph = Math.max(32, Math.round(fullH * scale));
        const smallSrc = createOffscreenCanvas(pw, ph);
        const sCtx = smallSrc.getContext('2d', { willReadFrequently: true });
        if (!sCtx) return;
        sCtx.drawImage(bindCanvas, 0, 0, pw, ph);
        const srcImg = sCtx.getImageData(0, 0, pw, ph);

        const scaledRig: RigSkeleton = {
          ...rig,
          bones: rig.bones.map((b) => ({
            ...b,
            bindX: b.bindX * scale,
            bindY: b.bindY * scale,
            length: b.length * scale,
            poseOffsetX: b.poseOffsetX * scale,
            poseOffsetY: b.poseOffsetY * scale,
          })),
          weights: {
            ...rig.weights,
            boundsX: rig.weights.boundsX * scale,
            boundsY: rig.weights.boundsY * scale,
            boundsW: rig.weights.boundsW * scale,
            boundsH: rig.weights.boundsH * scale,
          },
        };
        const deformed = deformImageWithSkeletonLBS(srcImg.data, pw, ph, scaledRig);
        const smallOut = createOffscreenCanvas(pw, ph);
        const oCtx = smallOut.getContext('2d');
        if (!oCtx) return;
        oCtx.putImageData(new ImageData(new Uint8ClampedArray(deformed), pw, ph), 0, 0);
        dstCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
        dstCtx.imageSmoothingEnabled = true;
        dstCtx.imageSmoothingQuality = 'medium';
        dstCtx.drawImage(smallOut, 0, 0, targetCanvas.width, targetCanvas.height);
        return;
      }

      const bCtx = bindCanvas.getContext('2d', { willReadFrequently: true });
      if (!bCtx) return;
      const srcImg = bCtx.getImageData(0, 0, fullW, fullH);
      const deformed = deformImageWithSkeletonLBS(srcImg.data, fullW, fullH, rig);
      dstCtx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
      dstCtx.putImageData(new ImageData(new Uint8ClampedArray(deformed), fullW, fullH), 0, 0);
    },
    [],
  );

  const handleAutoRigActiveLayer = useCallback(
    (template: RigTemplateId) => {
      let target = layersRef.current.find((l) => l.id === activeLayerId);
      if (!target || target.type !== 'raster') {
        target =
          layersRef.current.find((l) => l.type === 'raster' && !l.locked && l.name !== 'Background') ||
          layersRef.current.find((l) => l.type === 'raster' && !l.locked);
        if (target) {
          setActiveLayerId(target.id);
        }
      }
      if (!target || target.type !== 'raster') {
        showToast('Add or select a raster character layer to Auto-Rig');
        return;
      }
      // Capture pristine bind-pose snapshot
      rigBindCanvasRef.current = cloneCanvas(target.canvas);
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      const rgba = ctx
        ? ctx.getImageData(0, 0, target.canvas.width, target.canvas.height).data
        : new Uint8ClampedArray(docWidth * docHeight * 4);
      const rig = autoRigFromAlphaSilhouette(
        rgba,
        target.canvas.width,
        target.canvas.height,
        target.id,
        template,
        14,
        14,
      );
      setActiveRig(rig);
      setSelectedBoneId(rig.bones[0]?.id ?? null);
      setRigMode('ik');
      setMidTab('rigging');
      setShowRightPanel(true);
      setWorkspaceLayout((w) => expandSection(w, 'inspector-brush'));
      showToast(`Auto-Rigged "${target.name}" (${template}, ${rig.bones.length} bones) — drag joints to pose!`);
    },
    [activeLayerId, docWidth, docHeight, showToast],
  );

  const handleUpdateActiveRig = useCallback(
    (nextRig: RigSkeleton) => {
      setActiveRig(nextRig);
      if (rigPreviewRafRef.current) cancelAnimationFrame(rigPreviewRafRef.current);
      rigPreviewRafRef.current = requestAnimationFrame(() => {
        const target = layersRef.current.find((l) => l.id === nextRig.layerId);
        if (!target || target.type !== 'raster') return;
        applyRigDeformationToCanvas(nextRig, target.canvas, 360);
        setCompositeTrigger((c) => c + 1);
      });
    },
    [applyRigDeformationToCanvas],
  );

  const handleResetRigPose = useCallback(() => {
    if (!activeRig) return;
    const nextRig: RigSkeleton = { ...activeRig, bones: resetRigPose(activeRig.bones) };
    setActiveRig(nextRig);
    const target = layersRef.current.find((l) => l.id === activeRig.layerId);
    if (target && rigBindCanvasRef.current) {
      const ctx = target.canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, target.canvas.width, target.canvas.height);
        ctx.drawImage(rigBindCanvasRef.current, 0, 0);
      }
      setCompositeTrigger((c) => c + 1);
    }
    showToast('Reset skeleton back to bind pose');
  }, [activeRig, showToast]);

  const handleResetRigWeights = useCallback(() => {
    if (!activeRig) return;
    const nextWeights = computeDefaultBoneWeights(
      activeRig.bones,
      activeRig.weights.boundsX,
      activeRig.weights.boundsY,
      activeRig.weights.boundsW,
      activeRig.weights.boundsH,
      activeRig.weights.cols,
      activeRig.weights.rows,
    );
    handleUpdateActiveRig({ ...activeRig, weights: nextWeights });
    showToast('Recomputed smooth capsule skin weights');
  }, [activeRig, handleUpdateActiveRig, showToast]);

  const handleDeleteSelectedBone = useCallback(() => {
    if (!activeRig || activeRig.bones.length <= 1 || !selectedBoneId) return;
    const removing = activeRig.bones.find((b) => b.id === selectedBoneId);
    if (!removing) return;
    const nextBones = activeRig.bones
      .filter((b) => b.id !== selectedBoneId)
      .map((b) => (b.parentId === selectedBoneId ? { ...b, parentId: removing.parentId } : b));
    const nextWeights = computeDefaultBoneWeights(
      nextBones,
      activeRig.weights.boundsX,
      activeRig.weights.boundsY,
      activeRig.weights.boundsW,
      activeRig.weights.boundsH,
      activeRig.weights.cols,
      activeRig.weights.rows,
    );
    setSelectedBoneId(nextBones[0]?.id ?? null);
    handleUpdateActiveRig({ ...activeRig, bones: nextBones, weights: nextWeights });
    showToast(`Deleted bone "${removing.name}"`);
  }, [activeRig, selectedBoneId, handleUpdateActiveRig, showToast]);

  const handleRecordRigKeyframe = useCallback(() => {
    if (!activeRig) return;
    const map: Record<string, { rotation: number; offsetX: number; offsetY: number }> = {};
    for (const b of activeRig.bones) {
      map[b.id] = { rotation: b.poseRotation, offsetX: b.poseOffsetX, offsetY: b.poseOffsetY };
    }
    const key = {
      id: uid('rkey'),
      name: `Pose ${activeRig.keyframes.length + 1}`,
      frameIndex: animation.activeFrameIndex,
      boneRotations: map,
    };
    setActiveRig((prev) => (prev ? { ...prev, keyframes: [...prev.keyframes, key] } : null));
    showToast(`Recorded Rig Keyframe #${activeRig.keyframes.length + 1}`);
  }, [activeRig, animation.activeFrameIndex, showToast]);

  const handleBakePoseToFrame = useCallback(() => {
    if (!activeRig || !rigBindCanvasRef.current) return;
    const outCanvas = createOffscreenCanvas(docWidth, docHeight);
    applyRigDeformationToCanvas(activeRig, outCanvas);
    const frameNum = getAnimationFrameLayers(layersRef.current, animation).length + 1;
    const bakedLayer: Layer = {
      id: uid('lyr_pose'),
      name: `Rig Pose F${frameNum}`,
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: docWidth,
      height: docHeight,
      canvas: outCanvas,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    bakedLayer.thumbnail = generateLayerThumbnail(bakedLayer, docWidth, docHeight);
    const nextLayers = [...layersRef.current, bakedLayer];
    setLayers(nextLayers);
    const nextFrames = getAnimationFrameLayers(nextLayers, animation);
    setAnimation((prev) => ({
      ...prev,
      enabled: true,
      playing: false,
      activeFrameIndex: Math.max(0, nextFrames.length - 1),
    }));
    setCompositeTrigger((c) => c + 1);
    pushHistory(`Bake Rig Pose F${frameNum}`, nextLayers, docWidth, docHeight, activeLayerId);
    showToast(`Baked posed character to Animation Frame #${nextFrames.length}`);
  }, [activeRig, docWidth, docHeight, animation, activeLayerId, applyRigDeformationToCanvas, pushHistory, showToast]);

  const handleGenerateRigInBetweens = useCallback(() => {
    if (!activeRig || !rigBindCanvasRef.current || activeRig.keyframes.length < 2) {
      showToast('Save at least 2 Rig Keyframes first to auto-generate in-betweens');
      return;
    }
    const keyA = activeRig.keyframes[activeRig.keyframes.length - 2];
    const keyB = activeRig.keyframes[activeRig.keyframes.length - 1];
    const applyKeyToBones = (
      bones: RigBone[],
      key: typeof keyA,
    ): RigBone[] =>
      bones.map((b) => {
        const k = key.boneRotations[b.id];
        return k
          ? { ...b, poseRotation: k.rotation, poseOffsetX: k.offsetX, poseOffsetY: k.offsetY }
          : { ...b };
      });

    const bonesA = applyKeyToBones(activeRig.bones, keyA);
    const bonesB = applyKeyToBones(activeRig.bones, keyB);
    const created: Layer[] = [];
    const totalFrames = tweenSteps + 2; // includes start + in-betweens + end

    for (let step = 0; step < totalFrames; step++) {
      const t = step / Math.max(1, totalFrames - 1);
      const interpBones = interpolateRigPoses(bonesA, bonesB, t);
      const frameCanvas = createOffscreenCanvas(docWidth, docHeight);
      applyRigDeformationToCanvas({ ...activeRig, bones: interpBones }, frameCanvas);
      const lyr: Layer = {
        id: uid('lyr_tween'),
        name: `Tween ${step + 1}/${totalFrames}`,
        type: 'raster',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: docWidth,
        height: docHeight,
        canvas: frameCanvas,
        maskEnabled: false,
        effects: createDefaultLayerEffects(),
      };
      lyr.thumbnail = generateLayerThumbnail(lyr, docWidth, docHeight);
      created.push(lyr);
    }

    const nextLayers = [...layersRef.current, ...created];
    setLayers(nextLayers);
    const nextFrames = getAnimationFrameLayers(nextLayers, animation);
    setAnimation((prev) => ({
      ...prev,
      enabled: true,
      playing: false,
      activeFrameIndex: Math.max(0, nextFrames.length - created.length),
    }));
    setCompositeTrigger((c) => c + 1);
    pushHistory(`Auto-Tween ${created.length} Rig Frames`, nextLayers, docWidth, docHeight, activeLayerId);
    showToast(`Generated ${created.length} smooth skeletal in-between frames on Timeline!`);
  }, [activeRig, tweenSteps, docWidth, docHeight, animation, activeLayerId, applyRigDeformationToCanvas, pushHistory, showToast]);

  const handleCommitRigToActiveLayer = useCallback(() => {
    if (!activeRig || !rigBindCanvasRef.current) return;
    const target = layersRef.current.find((l) => l.id === activeRig.layerId);
    if (!target || target.type !== 'raster') return;
    applyRigDeformationToCanvas(activeRig, target.canvas);
    const nextLayers = layersRef.current.map((l) =>
      l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
    );
    setLayers(nextLayers);
    setActiveRig(null);
    rigBindCanvasRef.current = null;
    setCompositeTrigger((c) => c + 1);
    pushHistory(`Apply 2D Rig Pose to "${target.name}"`, nextLayers, docWidth, docHeight, target.id);
    showToast(`Applied high-resolution rig deformation to "${target.name}"`);
  }, [activeRig, docWidth, docHeight, applyRigDeformationToCanvas, pushHistory, showToast]);

  const handleClearActiveRig = useCallback(() => {
    if (activeRig && rigBindCanvasRef.current) {
      const target = layersRef.current.find((l) => l.id === activeRig.layerId);
      if (target && target.type === 'raster') {
        const ctx = target.canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, target.canvas.width, target.canvas.height);
          ctx.drawImage(rigBindCanvasRef.current, 0, 0);
        }
      }
    }
    setActiveRig(null);
    rigBindCanvasRef.current = null;
    setCompositeTrigger((c) => c + 1);
  }, [activeRig]);

  const handleExportRigJson = useCallback(() => {
    if (!activeRig) {
      showToast('Create or auto-rig a skeleton first to export .rig.json');
      return;
    }
    const json = serializeRigToJson(activeRig, docName, docWidth, docHeight);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docName.replace(/[^a-z0-9_-]+/gi, '_')}.rig.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast(`Exported 2D Skeletal Rig (${activeRig.bones.length} bones) as .rig.json`);
  }, [activeRig, docName, docWidth, docHeight, showToast]);

  const handleImportRigJsonFile = useCallback(
    async (file: File) => {
      const target = layersRef.current.find((l) => l.id === activeLayerId);
      if (!target || target.type !== 'raster') {
        showToast('Select a raster layer before importing a .rig.json skeleton');
        return;
      }
      const text = await file.text();
      const parsed = parseRigFromJson(text, target.id);
      if (!parsed) {
        showToast('Could not parse .rig.json skeleton file');
        return;
      }
      rigBindCanvasRef.current = cloneCanvas(target.canvas);
      setActiveRig(parsed);
      setSelectedBoneId(parsed.bones[0]?.id ?? null);
      setRigMode('ik');
      setMidTab('rigging');
      setShowRightPanel(true);
      setWorkspaceLayout((w) => expandSection(w, 'inspector-brush'));
      showToast(`Imported 2D Rig "${file.name}" (${parsed.bones.length} bones)`);
    },
    [activeLayerId, showToast],
  );

  const handleImportAnimationMediaFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.rig.json') || lower.endsWith('.json')) {
        await handleImportRigJsonFile(file);
        return;
      }
      if (lower.endsWith('.gif')) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const decoded = decodeAnimatedGif89a(bytes);
        if (decoded && decoded.frames.length > 0) {
          const frameLayers: Layer[] = decoded.frames.map((fr, idx) => {
            const c = createOffscreenCanvas(decoded.width, decoded.height);
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.putImageData(
                new ImageData(new Uint8ClampedArray(fr.rgba), decoded.width, decoded.height),
                0,
                0,
              );
            }
            const lyr: Layer = {
              id: uid('lyr_gif'),
              name: `GIF Frame ${idx + 1}`,
              type: 'raster',
              visible: true,
              locked: false,
              opacity: 100,
              fillOpacity: 100,
              blendMode: 'normal',
              x: 0,
              y: 0,
              width: decoded.width,
              height: decoded.height,
              canvas: c,
              maskEnabled: false,
              effects: createDefaultLayerEffects(),
            };
            lyr.thumbnail = generateLayerThumbnail(lyr, decoded.width, decoded.height);
            return lyr;
          });
          const avgCs =
            decoded.frames.reduce((acc, f) => acc + Math.max(2, f.delayCs), 0) /
            decoded.frames.length;
          const detectedFps = Math.max(4, Math.min(30, Math.round(100 / avgCs)));
          const baseName = file.name.replace(/\.[^.]+$/, '') || 'Imported_GIF';
          openNewDocumentTab({
            name: baseName,
            width: decoded.width,
            height: decoded.height,
            dpi: 72,
            layers: frameLayers,
            activeLayerId: frameLayers[0].id,
            historyLabel: `Import Animated GIF (${frameLayers.length} frames)`,
          });
          setAnimation((prev) => ({
            ...prev,
            enabled: true,
            playing: false,
            fps: detectedFps,
            activeFrameIndex: 0,
          }));
          showToast(`Imported Animated GIF "${file.name}" (${frameLayers.length} frames @ ${detectedFps} FPS)`);
          return;
        }
      }
      // Otherwise open Sprite Sheet Slicer modal for PNG/WEBP/JPG sprite sheets
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const autoCols = img.naturalWidth > img.naturalHeight * 1.6
          ? Math.max(2, Math.min(16, Math.round(img.naturalWidth / Math.max(1, img.naturalHeight))))
          : 4;
        setSpriteSheetImportModal({
          open: true,
          fileName: file.name,
          imageUrl: url,
          imgWidth: img.naturalWidth,
          imgHeight: img.naturalHeight,
          columns: autoCols,
          rows: 1,
        });
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast(`Could not load "${file.name}" as animation media`);
      };
      img.src = url;
    },
    [handleImportRigJsonFile, openNewDocumentTab, showToast],
  );

  const handleConfirmSliceSpriteSheet = useCallback(() => {
    const { imageUrl, fileName, imgWidth, imgHeight, columns, rows } = spriteSheetImportModal;
    if (!imageUrl || imgWidth <= 0 || imgHeight <= 0) return;
    const img = new Image();
    img.onload = () => {
      const tmp = createOffscreenCanvas(imgWidth, imgHeight);
      const tCtx = tmp.getContext('2d', { willReadFrequently: true });
      if (!tCtx) return;
      tCtx.drawImage(img, 0, 0);
      const rgba = tCtx.getImageData(0, 0, imgWidth, imgHeight).data;
      const sliced = sliceSpriteSheetRgba(rgba, imgWidth, imgHeight, columns, rows);
      const frameLayers: Layer[] = sliced.frames.map((buf, idx) => {
        const c = createOffscreenCanvas(sliced.frameWidth, sliced.frameHeight);
        const cCtx = c.getContext('2d');
        if (cCtx) {
          cCtx.putImageData(
            new ImageData(new Uint8ClampedArray(buf), sliced.frameWidth, sliced.frameHeight),
            0,
            0,
          );
        }
        const lyr: Layer = {
          id: uid('lyr_sheet'),
          name: `Sprite F${idx + 1}`,
          type: 'raster',
          visible: true,
          locked: false,
          opacity: 100,
          fillOpacity: 100,
          blendMode: 'normal',
          x: 0,
          y: 0,
          width: sliced.frameWidth,
          height: sliced.frameHeight,
          canvas: c,
          maskEnabled: false,
          effects: createDefaultLayerEffects(),
        };
        lyr.thumbnail = generateLayerThumbnail(lyr, sliced.frameWidth, sliced.frameHeight);
        return lyr;
      });
      const baseName = fileName.replace(/\.[^.]+$/, '') || 'SpriteSheet';
      openNewDocumentTab({
        name: baseName,
        width: sliced.frameWidth,
        height: sliced.frameHeight,
        dpi: 72,
        layers: frameLayers,
        activeLayerId: frameLayers[0]?.id || '',
        historyLabel: `Import Sprite Sheet (${frameLayers.length} frames)`,
      });
      setAnimation((prev) => ({
        ...prev,
        enabled: true,
        playing: false,
        activeFrameIndex: 0,
      }));
      URL.revokeObjectURL(imageUrl);
      setSpriteSheetImportModal((prev) => ({ ...prev, open: false, imageUrl: null }));
      showToast(`Sliced Sprite Sheet into ${frameLayers.length} Animation Frames (${sliced.frameWidth}×${sliced.frameHeight}px)`);
    };
    img.src = imageUrl;
  }, [spriteSheetImportModal, openNewDocumentTab, showToast]);

  // Layer Comps (Snapshot & Restore Visibility/Opacity/Position States)
  const handleCaptureLayerComp = useCallback(
    (name: string) => {
      const comp = captureLayerComp(name || `Comp ${layerComps.length + 1}`, layersRef.current);
      setLayerComps((prev) => [comp, ...prev]);
      showToast(`Captured Layer Comp "${comp.name}"`);
    },
    [layerComps.length, showToast],
  );

  const handleApplyLayerComp = useCallback(
    (compId: string) => {
      const comp = layerComps.find((c) => c.id === compId);
      if (!comp) return;
      const next = applyLayerCompToLayers(layersRef.current, comp);
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Apply Comp "${comp.name}"`, next, docWidth, docHeight, activeLayerId);
      if (workspaceMode === 'shared') {
        for (const l of next) {
          collab.broadcastEvent('layer:update', {
            id: l.id,
            patch: { visible: l.visible, opacity: l.opacity, x: l.x, y: l.y },
          });
        }
      }
      showToast(`Restored Layer Comp "${comp.name}"`);
    },
    [layerComps, docWidth, docHeight, activeLayerId, pushHistory, workspaceMode, collab, showToast],
  );

  const handleDeleteLayerComp = useCallback(
    (compId: string) => {
      setLayerComps((prev) => prev.filter((c) => c.id !== compId));
      showToast('Removed Layer Comp');
    },
    [showToast],
  );

  const handleUpdateCanvasPaper = useCallback(
    (nextPaper: CanvasPaperSettings) => {
      setCanvasPaper(nextPaper);
      setCompositeTrigger((c) => c + 1);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('doc:paper', { paper: nextPaper });
      }
    },
    [workspaceMode, collab],
  );

  // 20b. Automate: Contact Sheet Generator (All Open Document Tabs)
  const handleGenerateContactSheet = useCallback(
    (opts: { columns: number; cellSize: number; bgColor: string; action: 'tab' | 'download' }) => {
      const snappedTabs = snapshotCurrentTab(docTabsRef.current);
      const sources = snappedTabs.length > 0 ? snappedTabs : [
        {
          id: docId,
          name: docName,
          width: docWidth,
          height: docHeight,
          layers: layersRef.current,
        },
      ];
      const items = sources.map((tab) => {
        const comp = createOffscreenCanvas(tab.width, tab.height);
        compositeDocument(comp, tab.layers, tab.width, tab.height);
        return { name: tab.name, width: tab.width, height: tab.height, canvas: comp };
      });
      const sheet = buildContactSheetCanvas(
        items,
        opts.columns,
        opts.cellSize,
        Math.round(opts.cellSize * 0.8),
        opts.bgColor,
      );
      setShowContactSheetModal(false);
      if (opts.action === 'download') {
        sheet.toBlob((blob) => {
          if (blob) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Contact_Sheet_${items.length}_Tabs.png`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            showToast(`Exported Contact Sheet PNG (${items.length} documents)`);
          }
        }, 'image/png');
        return;
      }
      const sheetLayer: Layer = {
        id: uid('lyr'),
        name: 'Contact Sheet',
        type: 'raster',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: sheet.width,
        height: sheet.height,
        canvas: sheet,
        maskEnabled: false,
        effects: createDefaultLayerEffects(),
      };
      sheetLayer.thumbnail = generateLayerThumbnail(sheetLayer, sheet.width, sheet.height);
      openNewDocumentTab({
        name: `Contact_Sheet_${items.length}`,
        width: sheet.width,
        height: sheet.height,
        dpi,
        layers: [sheetLayer],
        activeLayerId: sheetLayer.id,
        historyLabel: 'Generate Contact Sheet',
      });
      showToast(`Opened Contact Sheet (${items.length} tabs) in new document tab`);
    },
    [snapshotCurrentTab, docId, docName, docWidth, docHeight, dpi, openNewDocumentTab, showToast],
  );

  // Export & PSD Handlers
  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  // Universal 18-Format Export Studio Handler (with Print Scale, Trim, Bleed & Animation/Rig Pipelines)
  const handleExport = useCallback(
    async (format: ExportFormat, quality = 0.92, printOpts?: ExportPrintOptions) => {
      if (format === 'gif') {
        handleExportAnimationGif();
        return;
      }
      if (format === 'apng') {
        handleExportAnimationApng();
        return;
      }
      if (format === 'webm') {
        await handleExportAnimationWebm();
        return;
      }
      if (format === 'spritesheet-atlas') {
        handleExportAnimationSpriteSheet();
        return;
      }
      if (format === 'png-sequence-zip') {
        handleExportAnimationPngSequenceZip();
        return;
      }
      if (format === 'rig-json') {
        handleExportRigJson();
        return;
      }

      const comp = createOffscreenCanvas(docWidth, docHeight);
      compositeDocument(comp, layersRef.current, docWidth, docHeight, channels, undefined, null, null, proofMode, canvasPaper);
      const exportCanvas = printOpts ? renderExportWithScaleAndMarks(comp, printOpts) : comp;
      const outW = exportCanvas.width;
      const outH = exportCanvas.height;

      if (format === 'shoal') {
        const serialized = buildSerializedProject(docId, docName, docWidth, docHeight, dpi, activeLayerId, layersRef.current);
        const text = serializeShoalArchive(serialized);
        triggerDownload(new Blob([text], { type: 'application/json' }), `${docName}.shoal`);
        showToast(`Exported lossless native project ${docName}.shoal`);
        return;
      }

      if (format === 'psd') {
        try {
          const { exportDocumentToPsd } = await import('./engine/psd');
          const blob = exportDocumentToPsd(layersRef.current, docWidth, docHeight, comp);
          triggerDownload(blob, `${docName}.psd`);
          showToast(`Exported layered ${docName}.psd`);
        } catch (err) {
          logClient('ERROR', 'psd.export', String(err), true);
          showToast('PSD export failed — check console log');
        }
        return;
      }

      if (format === 'svg') {
        const shapes = layersRef.current.flatMap((l) => l.vectorShapes || []);
        const svg =
          shapes.length > 0 && !printOpts?.cropMarks && !printOpts?.trimTransparent
            ? vectorShapesToSvg(shapes, docWidth, docHeight)
            : `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${outW} ${outH}"><image href="${exportCanvas.toDataURL('image/png')}" width="${outW}" height="${outH}"/></svg>`;
        triggerDownload(new Blob([svg], { type: 'image/svg+xml' }), `${docName}.svg`);
        showToast(`Exported ${docName}.svg`);
        return;
      }

      if (format === 'bmp' || format === 'tga' || format === 'tiff') {
        const ctx = exportCanvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        const img = ctx.getImageData(0, 0, outW, outH);
        if (format === 'bmp') {
          const bytes = encodeBmp(img.data, outW, outH);
          triggerDownload(new Blob([bytes as BlobPart], { type: 'image/bmp' }), `${docName}.bmp`);
          showToast(`Exported 32-bit ${docName}.bmp`);
        } else if (format === 'tga') {
          const bytes = encodeTga(img.data, outW, outH);
          triggerDownload(new Blob([bytes as BlobPart], { type: 'image/x-tga' }), `${docName}.tga`);
          showToast(`Exported 32-bit Targa ${docName}.tga`);
        } else {
          const bytes = encodeTiff(img.data, outW, outH, dpi);
          triggerDownload(new Blob([bytes as BlobPart], { type: 'image/tiff' }), `${docName}.tiff`);
          showToast(`Exported uncompressed 32-bit ${docName}.tiff`);
        }
        return;
      }

      if (format === 'ico') {
        const iconSize = Math.min(256, Math.max(outW, outH));
        const iconCanvas = createOffscreenCanvas(iconSize, iconSize);
        const ictx = iconCanvas.getContext('2d');
        if (ictx) {
          const scale = Math.min(iconSize / outW, iconSize / outH);
          const dw = outW * scale;
          const dh = outH * scale;
          ictx.drawImage(exportCanvas, (iconSize - dw) / 2, (iconSize - dh) / 2, dw, dh);
        }
        const pngBlob = await new Promise<Blob | null>((res) => iconCanvas.toBlob(res, 'image/png'));
        if (pngBlob) {
          const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
          const icoBytes = encodeIcoFromPng(pngBytes, iconSize, iconSize);
          triggerDownload(new Blob([icoBytes as BlobPart], { type: 'image/x-icon' }), `${docName}.ico`);
          showToast(`Exported ${iconSize}×${iconSize} ${docName}.ico`);
        }
        return;
      }

      if (format === 'pdf') {
        // Composite over white background for clean print PDF JPEG stream
        const flat = createOffscreenCanvas(outW, outH);
        const fctx = flat.getContext('2d');
        if (fctx) {
          fctx.fillStyle = '#ffffff';
          fctx.fillRect(0, 0, outW, outH);
          fctx.drawImage(exportCanvas, 0, 0);
        }
        const jpgBlob = await new Promise<Blob | null>((res) => flat.toBlob(res, 'image/jpeg', quality));
        if (jpgBlob) {
          const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
          const pdfBytes = encodePdfFromJpeg(jpgBytes, outW, outH, dpi);
          triggerDownload(new Blob([pdfBytes as BlobPart], { type: 'application/pdf' }), `${docName}.pdf`);
          showToast(`Exported print-ready ${docName}.pdf (${dpi} ppi)`);
        }
        return;
      }

      const meta = EXPORT_FORMAT_META.find((m) => m.id === format);
      const mime = meta?.mime || 'image/png';
      const ext = meta?.ext || format;
      exportCanvas.toBlob(
        (blob) => {
          if (blob) {
            // Browser AVIF encoder fallback check
            if (format === 'avif' && blob.type !== 'image/avif') {
              exportCanvas.toBlob((wb) => {
                if (wb) {
                  triggerDownload(wb, `${docName}.webp`);
                  showToast('Browser lacks native AVIF encoder — saved optimized WebP instead');
                }
              }, 'image/webp', quality);
              return;
            }
            triggerDownload(blob, `${docName}.${ext}`);
            showToast(`Exported ${docName}.${ext} (${outW}×${outH}px)`);
          }
        },
        mime,
        quality,
      );
    },
    [
      docId,
      docWidth,
      docHeight,
      dpi,
      docName,
      activeLayerId,
      channels,
      proofMode,
      canvasPaper,
      showToast,
      handleExportAnimationGif,
      handleExportAnimationApng,
      handleExportAnimationWebm,
      handleExportAnimationSpriteSheet,
      handleExportAnimationPngSequenceZip,
      handleExportRigJson,
    ],
  );

  // Universal File Importer (PSD, SHOAL, SVG, BMP, TGA, TIFF, PNG, JPG, WEBP, AVIF, GIF, ICO)
  const importSingleFile = useCallback(
    async (file: File) => {
      const ext = getFileExtension(file.name);
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'Imported_Document';

      const loadBitmapAsDocument = (w: number, h: number, data: Uint8ClampedArray) => {
        const canvas = createOffscreenCanvas(w, h);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
        }
        const layer: Layer = {
          id: uid('lyr'),
          name: baseName,
          type: 'raster',
          visible: true,
          locked: false,
          opacity: 100,
          fillOpacity: 100,
          blendMode: 'normal',
          x: 0,
          y: 0,
          width: w,
          height: h,
          canvas,
          maskEnabled: false,
          effects: createDefaultLayerEffects(),
        };
        layer.thumbnail = generateLayerThumbnail(layer, w, h);
        openNewDocumentTab({
          name: baseName,
          width: w,
          height: h,
          dpi: 72,
          layers: [layer],
          activeLayerId: layer.id,
          historyLabel: `Open ${file.name}`,
        });
        showToast(`Opened ${file.name} in new tab (${w}×${h}px)`);
      };

      // 1. Native Lossless .shoal Archive
      if (ext === 'shoal') {
        const text = await file.text();
        const parsed = parseShoalArchive(text);
        if (!parsed) {
          showToast('Invalid or corrupted .shoal project file');
          return;
        }
        const restored = await deserializeLayers(parsed.layers, parsed.width, parsed.height);
        openNewDocumentTab({
          id: parsed.id,
          name: parsed.name,
          width: parsed.width,
          height: parsed.height,
          dpi: parsed.dpi || 72,
          layers: restored,
          activeLayerId: parsed.activeLayerId || restored[0]?.id || '',
          historyLabel: `Open ${file.name}`,
        });
        showToast(`Opened Shoal project "${parsed.name}" in new tab (${restored.length} layers)`);
        return;
      }

      // 2. Layered Adobe Photoshop .psd
      if (ext === 'psd') {
        try {
          const buf = await file.arrayBuffer();
          const { importPsdFromBuffer } = await import('./engine/psd');
          const imported = importPsdFromBuffer(buf, file.name);
          imported.layers.forEach((l) => {
            l.thumbnail = generateLayerThumbnail(l, imported.width, imported.height);
          });
          openNewDocumentTab({
            name: imported.name,
            width: imported.width,
            height: imported.height,
            dpi: 72,
            layers: imported.layers,
            activeLayerId: imported.layers[0]?.id || '',
            historyLabel: `Import ${file.name}`,
          });
          showToast(`Opened PSD "${file.name}" in new tab (${imported.layers.length} layers)`);
        } catch (err) {
          logClient('ERROR', 'psd.import', String(err), true);
          showToast('Could not parse PSD file');
        }
        return;
      }

      // 3. Binary TGA / BMP / TIFF decoders
      if (ext === 'tga' || ext === 'bmp' || ext === 'tif' || ext === 'tiff') {
        const buf = await file.arrayBuffer();
        const decoded = ext === 'tga' ? decodeTga(buf) : ext === 'bmp' ? decodeBmp(buf) : decodeTiff(buf);
        if (decoded) {
          loadBitmapAsDocument(decoded.width, decoded.height, decoded.data);
          return;
        }
        if (ext === 'tga') {
          showToast('Unsupported TGA variant (supports 24/32-bit uncompressed & RLE)');
          return;
        }
      }

      // 4. SVG Vector Import (opens vector shapes in a new tabbed document)
      if (ext === 'svg') {
        const svgText = await file.text();
        const vbMatch = svgText.match(/viewBox\s*=\s*["'][\d.\-+\s,]*?\s([\d.]+)[,\s]+([\d.]+)["']/i);
        const targetW = Math.max(256, Math.min(2048, Math.round(vbMatch ? Number(vbMatch[1]) || 1024 : 1024)));
        const targetH = Math.max(256, Math.min(2048, Math.round(vbMatch ? Number(vbMatch[2]) || 1024 : 1024)));
        const shapes = parseSvgToVectorShapes(svgText, targetW, targetH);
        if (shapes.length > 0) {
          const vecLayer: Layer = {
            id: uid('lyr_svg'),
            name: `${baseName} (SVG Vector)`,
            type: 'vector',
            visible: true,
            locked: false,
            opacity: 100,
            fillOpacity: 100,
            blendMode: 'normal',
            x: 0,
            y: 0,
            width: targetW,
            height: targetH,
            canvas: createOffscreenCanvas(1, 1),
            maskEnabled: false,
            vectorShapes: shapes,
            effects: createDefaultLayerEffects(),
          };
          vecLayer.thumbnail = generateLayerThumbnail(vecLayer, targetW, targetH);
          openNewDocumentTab({
            name: baseName,
            width: targetW,
            height: targetH,
            dpi: 72,
            layers: [vecLayer],
            activeLayerId: vecLayer.id,
            historyLabel: `Open ${file.name}`,
          });
          setBottomTab('paths');
          showToast(`Opened SVG "${file.name}" in new tab (${shapes.length} vector shapes)`);
          return;
        }
      }

      // 4b. 2D Skeletal Rig JSON (.rig.json)
      if (file.name.toLowerCase().endsWith('.rig.json') || ext === 'json') {
        await handleImportRigJsonFile(file);
        return;
      }

      // 4c. Animated GIF89a Multi-Frame Import -> Opens directly into Animation Timeline!
      if (ext === 'gif') {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const decoded = decodeAnimatedGif89a(bytes);
        if (decoded && decoded.frames.length > 1) {
          const frameLayers: Layer[] = decoded.frames.map((fr, idx) => {
            const c = createOffscreenCanvas(decoded.width, decoded.height);
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.putImageData(
                new ImageData(new Uint8ClampedArray(fr.rgba), decoded.width, decoded.height),
                0,
                0,
              );
            }
            const lyr: Layer = {
              id: uid('lyr_gif'),
              name: `GIF Frame ${idx + 1}`,
              type: 'raster',
              visible: true,
              locked: false,
              opacity: 100,
              fillOpacity: 100,
              blendMode: 'normal',
              x: 0,
              y: 0,
              width: decoded.width,
              height: decoded.height,
              canvas: c,
              maskEnabled: false,
              effects: createDefaultLayerEffects(),
            };
            lyr.thumbnail = generateLayerThumbnail(lyr, decoded.width, decoded.height);
            return lyr;
          });
          const avgCs =
            decoded.frames.reduce((acc, f) => acc + Math.max(2, f.delayCs), 0) /
            decoded.frames.length;
          const detectedFps = Math.max(4, Math.min(30, Math.round(100 / avgCs)));
          openNewDocumentTab({
            name: baseName,
            width: decoded.width,
            height: decoded.height,
            dpi: 72,
            layers: frameLayers,
            activeLayerId: frameLayers[0].id,
            historyLabel: `Import Animated GIF (${frameLayers.length} frames)`,
          });
          setAnimation((prev) => ({
            ...prev,
            enabled: true,
            playing: false,
            fps: detectedFps,
            activeFrameIndex: 0,
          }));
          showToast(`Imported Animated GIF "${file.name}" (${frameLayers.length} frames @ ${detectedFps} FPS)`);
          return;
        }
      }

      // 5. Standard Browser Image Decoder (PNG, JPEG, WEBP, AVIF, GIF, ICO, complex SVG)
      const decodedCanvas = await (async (): Promise<HTMLCanvasElement | null> => {
        if (typeof createImageBitmap === 'function' && ext !== 'svg') {
          try {
            const bmp = await createImageBitmap(file);
            const w = Math.max(1, Math.min(4096, bmp.width));
            const h = Math.max(1, Math.min(4096, bmp.height));
            const c = createOffscreenCanvas(w, h);
            c.getContext('2d')?.drawImage(bmp, 0, 0, w, h);
            bmp.close?.();
            return c;
          } catch {
            // Fall through to HTMLImageElement decoder
          }
        }
        return new Promise<HTMLCanvasElement | null>((resolve) => {
          const url = URL.createObjectURL(file);
          const img = new Image();
          img.onload = async () => {
            try {
              await img.decode?.();
            } catch {
              // ignore decode rejection after onload
            }
            const w = Math.max(1, Math.min(4096, img.naturalWidth || 1280));
            const h = Math.max(1, Math.min(4096, img.naturalHeight || 720));
            const c = createOffscreenCanvas(w, h);
            c.getContext('2d')?.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(url);
            resolve(c);
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(null);
          };
          img.src = url;
        });
      })();

      if (!decodedCanvas) {
        showToast(`Could not decode ${file.name}`);
        return;
      }

      const w = decodedCanvas.width;
      const h = decodedCanvas.height;
      const layer: Layer = {
        id: uid('lyr'),
        name: baseName,
        type: 'raster',
        visible: true,
        locked: false,
        opacity: 100,
        fillOpacity: 100,
        blendMode: 'normal',
        x: 0,
        y: 0,
        width: w,
        height: h,
        canvas: decodedCanvas,
        maskEnabled: false,
        effects: createDefaultLayerEffects(),
      };
      layer.thumbnail = generateLayerThumbnail(layer, w, h);
      openNewDocumentTab({
        name: baseName,
        width: w,
        height: h,
        dpi: 72,
        layers: [layer],
        activeLayerId: layer.id,
        historyLabel: `Open ${file.name}`,
      });
      showToast(`Opened ${file.name} in new tab (${w}×${h}px)`);
    },
    [openNewDocumentTab, handleImportRigJsonFile, showToast],
  );

  // Place Embedded / Import Images, PSD, SHOAL, SVG, & Brush Packs as New Layer(s) in Current Document
  const importFilesAsLayers = useCallback(
    async (fileList: File[] | FileList) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const createdLayers: Layer[] = [];
      let importedBrushCount = 0;

      const createPlacedBitmapLayer = (name: string, srcCanvas: HTMLCanvasElement, srcW: number, srcH: number): Layer => {
        const rect = computePlacedLayerRect(srcW, srcH, docWidth, docHeight, studioSettings.placeScaleMode);
        const layerCanvas = createOffscreenCanvas(docWidth, docHeight);
        const lctx = layerCanvas.getContext('2d');
        if (lctx) {
          lctx.imageSmoothingEnabled = true;
          lctx.imageSmoothingQuality = 'high';
          lctx.drawImage(srcCanvas, 0, 0, srcW, srcH, rect.x, rect.y, rect.width, rect.height);
        }
        const layer: Layer = {
          id: uid('lyr_placed'),
          name,
          type: 'raster',
          visible: true,
          locked: false,
          opacity: 100,
          fillOpacity: 100,
          blendMode: 'normal',
          x: 0,
          y: 0,
          width: docWidth,
          height: docHeight,
          canvas: layerCanvas,
          maskEnabled: false,
          effects: createDefaultLayerEffects(),
        };
        layer.thumbnail = generateLayerThumbnail(layer, docWidth, docHeight);
        return layer;
      };

      for (const file of files) {
        const ext = getFileExtension(file.name);
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'Placed_Image';

        // 1. Brush Packs (.abr / .shoalbrush) -> auto-import directly into Brush Studio
        if (ext === 'abr') {
          try {
            const buf = await file.arrayBuffer();
            const parsed = parseAbrBuffer(buf);
            if (parsed.length > 0) {
              const presets: BrushPreset[] = parsed.slice(0, 32).map((b, idx) => ({
                id: `abr-${Date.now()}-${idx}`,
                name: b.name || `${baseName} #${idx + 1}`,
                category: 'Custom',
                description: `Imported from ${file.name} (${b.width}×${b.height}px)`,
                isCustom: true,
                settings: createDefaultBrushSettings({
                  tipShape: 'custom',
                  customTipDataUrl: abrBrushToDataUrl(b),
                  size: Math.max(8, Math.min(180, Math.round(Math.max(b.width, b.height) * 0.4))),
                  spacing: 18,
                  hardness: 85,
                }),
              }));
              setCustomBrushes((prev) => [...presets, ...prev]);
              importedBrushCount += presets.length;
            }
          } catch (err) {
            logClient('ERROR', 'abr.drop', String(err), true);
          }
          continue;
        }

        if (ext === 'shoalbrush') {
          const text = await file.text();
          const pack = parseBrushPack(text);
          if (pack && pack.length > 0) {
            setCustomBrushes((prev) => [...pack, ...prev]);
            importedBrushCount += pack.length;
          }
          continue;
        }

        // 2. Native .shoal Archive -> insert all layers into current document
        if (ext === 'shoal') {
          const text = await file.text();
          const parsed = parseShoalArchive(text);
          if (parsed) {
            const restored = await deserializeLayers(parsed.layers, parsed.width, parsed.height);
            for (const l of restored) {
              const placed = createPlacedBitmapLayer(l.name, l.canvas, l.canvas.width, l.canvas.height);
              placed.opacity = l.opacity;
              placed.blendMode = l.blendMode;
              placed.visible = l.visible;
              createdLayers.push(placed);
            }
          }
          continue;
        }

        // 3. Multi-Layer PSD -> insert layers scaled & centered into current document
        if (ext === 'psd') {
          try {
            const buf = await file.arrayBuffer();
            const { importPsdFromBuffer } = await import('./engine/psd');
            const imported = importPsdFromBuffer(buf, file.name);
            for (const l of imported.layers) {
              const placed = createPlacedBitmapLayer(l.name, l.canvas, l.canvas.width, l.canvas.height);
              placed.opacity = l.opacity;
              placed.blendMode = l.blendMode;
              placed.visible = l.visible;
              createdLayers.push(placed);
            }
          } catch (err) {
            logClient('ERROR', 'psd.place', String(err), true);
            showToast(`Could not parse PSD "${file.name}"`);
          }
          continue;
        }

        // 4. Binary TGA / BMP / TIFF
        if (ext === 'tga' || ext === 'bmp' || ext === 'tif' || ext === 'tiff') {
          const buf = await file.arrayBuffer();
          const decoded = ext === 'tga' ? decodeTga(buf) : ext === 'bmp' ? decodeBmp(buf) : decodeTiff(buf);
          if (decoded) {
            const src = createOffscreenCanvas(decoded.width, decoded.height);
            const sctx = src.getContext('2d');
            if (sctx) {
              sctx.putImageData(new ImageData(new Uint8ClampedArray(decoded.data), decoded.width, decoded.height), 0, 0);
            }
            createdLayers.push(createPlacedBitmapLayer(baseName, src, decoded.width, decoded.height));
            continue;
          }
        }

        // 5. SVG Vector Import -> editable vector shapes layer (fallback to raster image)
        if (ext === 'svg') {
          const svgText = await file.text();
          const shapes = parseSvgToVectorShapes(svgText, docWidth, docHeight);
          if (shapes.length > 0) {
            addVectorShapesBatch(shapes, `${baseName} (SVG Vector)`);
            continue;
          }
        }

        // 6. Standard Raster Images (PNG, JPEG, WEBP, AVIF, GIF, ICO, complex SVG)
        const decodedLayer = await (async (): Promise<Layer | null> => {
          if (typeof createImageBitmap === 'function' && ext !== 'svg') {
            try {
              const bmp = await createImageBitmap(file);
              const sw = Math.max(1, bmp.width);
              const sh = Math.max(1, bmp.height);
              const src = createOffscreenCanvas(sw, sh);
              src.getContext('2d')?.drawImage(bmp, 0, 0, sw, sh);
              bmp.close?.();
              return createPlacedBitmapLayer(baseName, src, sw, sh);
            } catch {
              // Fall through to HTMLImageElement decoder
            }
          }
          return new Promise<Layer | null>((resolve) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = async () => {
              try {
                await img.decode?.();
              } catch {
                // ignore decode rejection after onload
              }
              const sw = Math.max(1, img.naturalWidth || 512);
              const sh = Math.max(1, img.naturalHeight || 512);
              const src = createOffscreenCanvas(sw, sh);
              const sctx = src.getContext('2d');
              sctx?.drawImage(img, 0, 0, sw, sh);
              URL.revokeObjectURL(url);
              resolve(createPlacedBitmapLayer(baseName, src, sw, sh));
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              resolve(null);
            };
            img.src = url;
          });
        })();

        if (decodedLayer) {
          createdLayers.push(decodedLayer);
        } else {
          showToast(`Could not decode "${file.name}"`);
        }
      }

      if (importedBrushCount > 0) {
        showToast(`Installed ${importedBrushCount} custom brush${importedBrushCount > 1 ? 'es' : ''} into Brush Studio`);
      }

      if (createdLayers.length > 0) {
        const ownerMeta = getCurrentOwnerMeta();
        const taggedLayers =
          workspaceMode === 'shared'
            ? createdLayers.map((l) => (l.ownerId ? l : { ...l, ...ownerMeta }))
            : createdLayers;
        const current = layersRef.current;
        const foundIdx = current.findIndex((l) => l.id === activeLayerId);
        let insertAt = foundIdx >= 0 ? foundIdx : 0;
        while (insertAt > 0 && current[insertAt]?.clippingMask) {
          insertAt--;
        }
        const next = [...current];
        next.splice(insertAt, 0, ...taggedLayers);
        const topPlaced = taggedLayers[0];
        layersRef.current = next;
        setLayers(next);
        setActiveLayerId(topPlaced.id);
        setEditingMask(false);
        setCompositeTrigger((c) => c + 1);
        pushHistory(
          taggedLayers.length === 1 ? `Place "${topPlaced.name}"` : `Place ${taggedLayers.length} Layers`,
          next,
          docWidth,
          docHeight,
          topPlaced.id,
          taggedLayers.map((l) => l.id),
        );
        if (workspaceMode === 'shared') {
          for (let i = taggedLayers.length - 1; i >= 0; i--) {
            broadcastLayerUpsert(taggedLayers[i], insertAt);
          }
        }
        showToast(
          taggedLayers.length === 1
            ? `Placed "${topPlaced.name}" as new layer`
            : `Placed ${taggedLayers.length} new layers`,
        );
      }
    },
    [docWidth, docHeight, activeLayerId, studioSettings.placeScaleMode, getCurrentOwnerMeta, pushHistory, workspaceMode, broadcastLayerUpsert, addVectorShapesBatch, showToast],
  );

  const handleFileOpen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const ext = getFileExtension(file.name);
    if (ext === 'abr' || ext === 'shoalbrush') {
      await importFilesAsLayers([file]);
      return;
    }
    await importSingleFile(file);
  };

  const handlePlaceLayerFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const copied = Array.from(files);
    e.target.value = '';
    await importFilesAsLayers(copied);
  };

  const handleDropFiles = useCallback(
    (files: FileList, dropZone: 'auto' | 'place-layer' | 'open-document' = 'auto') => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const effectiveZone: 'auto' | 'place-layer' | 'open-document' =
        activeTabIdRef.current === null ? 'open-document' : dropZone;

      const brushFiles: File[] = [];
      const placeFiles: File[] = [];
      const openFiles: File[] = [];

      for (const f of list) {
        const action = resolveDroppedFileAction(f.name, effectiveZone, studioSettings.defaultDropBehavior);
        if (action === 'import-brushes') brushFiles.push(f);
        else if (action === 'open-document') openFiles.push(f);
        else placeFiles.push(f);
      }

      if (brushFiles.length > 0) {
        void importFilesAsLayers(brushFiles);
      }
      if (openFiles.length > 0) {
        void (async () => {
          for (const fileToOpen of openFiles) {
            await importSingleFile(fileToOpen);
          }
        })();
      }
      if (placeFiles.length > 0) {
        void importFilesAsLayers(placeFiles);
      }
    },
    [studioSettings.defaultDropBehavior, importFilesAsLayers, importSingleFile],
  );

  // OS Clipboard Image Paste (Ctrl+V an image copied from any website, screenshot, or desktop app -> new centered layer!)
  useEffect(() => {
    const onWindowPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            const ext = blob.type.split('/')[1] || 'png';
            imageFiles.push(new File([blob], `Pasted_Image.${ext}`, { type: blob.type }));
          }
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        void importFilesAsLayers(imageFiles);
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [importFilesAsLayers]);

  const handleLoadTracingRefFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setTracingRef({ dataUrl: reader.result, name: file.name, opacity: 35, visible: true });
        setActiveTool('pen');
        showToast(`Loaded "${file.name}" as dimmed Tracing Reference`);
      }
    };
    reader.readAsDataURL(file);
  };

  // Optional Cloud Auth & Persistence Handlers
  const fetchCloudProjects = useCallback(async (token: string) => {
    setCloudLoading(true);
    try {
      const res = await fetch('/api/projects', { headers: { Authorization: `Bearer ${token}` } });
      if (res.ok) {
        const data = await res.json();
        setCloudProjects((data.projects || []).map((p: CloudProjectSummary) => ({ ...p, source: 'cloud' })));
      }
    } finally {
      setCloudLoading(false);
    }
  }, []);

  const handleLogin = async (email: string, password: string): Promise<string | null> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Sign in failed';
      setAuthToken(data.token);
      setUser(data.user);
      setCollabName(data.user.name);
      await fetchCloudProjects(data.token);
      showToast(`Signed in as ${data.user.name}`);
      return null;
    } catch {
      return 'Network error while signing in.';
    }
  };

  const handleRegister = async (name: string, email: string, password: string): Promise<string | null> => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Registration failed';
      setAuthToken(data.token);
      setUser(data.user);
      setCollabName(data.user.name);
      await fetchCloudProjects(data.token);
      showToast(`Welcome, ${data.user.name}`);
      return null;
    } catch {
      return 'Network error while creating account.';
    }
  };

  const buildThumbnailDataUrl = useCallback((): string => {
    const thumb = createOffscreenCanvas(200, Math.max(80, Math.round((docHeight / Math.max(1, docWidth)) * 200)));
    const comp = createOffscreenCanvas(docWidth, docHeight);
    compositeDocument(comp, layersRef.current, docWidth, docHeight);
    const ctx = thumb.getContext('2d');
    ctx?.drawImage(comp, 0, 0, thumb.width, thumb.height);
    return thumb.toDataURL('image/jpeg', 0.72);
  }, [docWidth, docHeight]);

  const handleSaveOffline = useCallback(async () => {
    const serialized = buildSerializedProject(docId, docName, docWidth, docHeight, dpi, activeLayerId, layersRef.current);
    await saveOfflineProject(serialized, buildThumbnailDataUrl());
    await refreshOfflineList();
    showToast(`Saved "${docName}" to Local Vault`);
  }, [docId, docName, docWidth, docHeight, dpi, activeLayerId, buildThumbnailDataUrl, refreshOfflineList, showToast]);

  // Crash-Safe IndexedDB Autosave Recovery on Boot (restores unsaved work immediately across refreshes!)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const saved = await readAutosaveSession();
      if (cancelled) return;
      if (saved && saved.project && saved.project.layers.length > 0) {
        const proj = saved.project;
        try {
          const restored = await deserializeLayers(proj.layers, proj.width, proj.height);
          if (cancelled || restored.length === 0) return;
          // Re-evaluate any Smart Object layers cleanly
          const hydrated = await Promise.all(
            restored.map(async (layer) => {
              if (layer.smartObject) {
                const updated: Layer = { ...layer, canvas: cloneCanvas(layer.canvas) };
                await recomputeSmartObjectCanvas(updated);
                updated.thumbnail = generateLayerThumbnail(updated, proj.width, proj.height);
                return updated;
              }
              return layer;
            }),
          );
          if (cancelled) return;
          layersRef.current = hydrated;
          setDocId(proj.id);
          setDocName(proj.name);
          setDocWidth(proj.width);
          setDocHeight(proj.height);
          setDpi(proj.dpi || 300);
          setLayers(hydrated);
          setActiveLayerId(proj.activeLayerId || hydrated[0].id);
          if (saved.paper) setCanvasPaper(saved.paper);
          if (saved.animation) setAnimation({ ...saved.animation, playing: false });
          const snapId = uid('hist');
          const entry = createCoWEntry(snapId, hydrated, null, null);
          historyLayersPoolRef.current.clear();
          historyLayersPoolRef.current.set(snapId, entry);
          lastHistoryIdRef.current = snapId;
          setHistory([
            {
              id: snapId,
              label: 'Restored Autosave',
              timestamp: Date.now(),
              width: proj.width,
              height: proj.height,
              activeLayerId: proj.activeLayerId || hydrated[0].id,
              layers: [],
            },
          ]);
          setHistoryIndex(0);
          setCompositeTrigger((c) => c + 1);
          fitCanvasToViewport(proj.width, proj.height);
          setAutosaveNotice({ savedAt: saved.savedAt });
          setAutoSaveStatus(`Restored ${formatRelativeAutosaveAge(saved.savedAt)}`);
        } catch {
          // fallback cleanly to blank document
        }
      }
      autosaveHydratedRef.current = true;
    })();
    return () => {
      cancelled = true;
    };
  }, [fitCanvasToViewport]);

  // Debounced Crash-Safe IndexedDB Autosave (writes 1.4s after edits so refreshes never lose work)
  useEffect(() => {
    if (!autosaveHydratedRef.current) return;
    if (animation.playing) return;
    if (historyIndex < 1 && !autosaveNotice) return;
    const timer = window.setTimeout(async () => {
      try {
        const savedAt = new Date().toISOString();
        const project = await buildSerializedProjectAsync(
          docId,
          docName,
          docWidth,
          docHeight,
          dpi,
          activeLayerId,
          layersRef.current,
        );
        const ok = await writeAutosaveSession({
          schemaVersion: AUTOSAVE_SCHEMA_VERSION,
          savedAt,
          project,
          paper: canvasPaper,
          animation: { ...animation, playing: false },
          fgColor,
          bgColor,
        });
        if (ok) {
          const now = new Date();
          const hh = String(now.getHours()).padStart(2, '0');
          const mm = String(now.getMinutes()).padStart(2, '0');
          setAutoSaveStatus(`Autosaved ${hh}:${mm}`);
        }
      } catch {
        // ignore storage quota errors silently
      }
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [historyIndex, compositeTrigger, docId, docName, docWidth, docHeight, dpi, activeLayerId, canvasPaper, animation, autosaveNotice, fgColor, bgColor]);

  const handleStartFreshFromAutosave = useCallback(async () => {
    await clearAutosaveSession();
    setAutosaveNotice(null);
    const freshLayers = createInitialLayers(1920, 1080);
    layersRef.current = freshLayers;
    setDocId(uid('prj'));
    setDocName('Untitled-1');
    setDocWidth(1920);
    setDocHeight(1080);
    setDpi(300);
    setLayers(freshLayers);
    setActiveLayerId(freshLayers[0].id);
    setAnimation(createDefaultAnimationState());
    setCanvasPaper(createDefaultCanvasPaperSettings('smooth-studio'));
    const snapId = uid('hist');
    historyLayersPoolRef.current.clear();
    historyLayersPoolRef.current.set(snapId, createCoWEntry(snapId, freshLayers, null, null));
    lastHistoryIdRef.current = snapId;
    setHistory([
      {
        id: snapId,
        label: 'New Document',
        timestamp: Date.now(),
        width: 1920,
        height: 1080,
        activeLayerId: freshLayers[0].id,
        layers: [],
      },
    ]);
    setHistoryIndex(0);
    setCompositeTrigger((c) => c + 1);
    fitCanvasToViewport(1920, 1080);
    setAutoSaveStatus('');
    showToast('Started a fresh canvas and cleared crash-recovery snapshot');
  }, [fitCanvasToViewport, showToast]);

  // Artist QoL Layer Toggles (Alpha Lock & Clipping Mask)
  const toggleActiveAlphaLock = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active) return;
    const nextVal = !active.alphaLock;
    updateLayer(active.id, { alphaLock: nextVal });
    showToast(nextVal ? `Alpha Lock ON (${active.name})` : `Alpha Lock OFF (${active.name})`);
  }, [activeLayerId, updateLayer, showToast]);

  const toggleActiveClippingMask = useCallback(() => {
    const idx = layersRef.current.findIndex((l) => l.id === activeLayerId);
    if (idx === -1) return;
    const active = layersRef.current[idx];
    if (!active.clippingMask && idx >= layersRef.current.length - 1) {
      showToast('Clipping Mask requires a base layer underneath');
      return;
    }
    const nextVal = !active.clippingMask;
    updateLayer(active.id, { clippingMask: nextVal });
    showToast(nextVal ? `Clipped "${active.name}" to layer below` : `Released Clipping Mask on "${active.name}"`);
  }, [activeLayerId, updateLayer, showToast]);

  const handleSaveCloud = useCallback(async () => {
    if (!authToken || !user) {
      await handleSaveOffline();
      setShowCloudModal(true);
      return;
    }
    setCloudLoading(true);
    try {
      const serialized = buildSerializedProject(docId, docName, docWidth, docHeight, dpi, activeLayerId, layersRef.current);
      const thumbnail = buildThumbnailDataUrl();
      await saveOfflineProject(serialized, thumbnail);
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          id: docId,
          name: docName,
          width: docWidth,
          height: docHeight,
          layerCount: layersRef.current.length,
          thumbnail,
          payload: serialized,
        }),
      });
      if (res.ok) {
        setCloudSynced(true);
        await fetchCloudProjects(authToken);
        await refreshOfflineList();
        showToast(`Synced "${docName}" to Cloud`);
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Cloud sync failed — saved locally');
      }
    } catch {
      await handleSaveOffline();
      showToast('Offline — saved to local vault');
    } finally {
      setCloudLoading(false);
    }
  }, [authToken, user, docId, docName, docWidth, docHeight, dpi, activeLayerId, buildThumbnailDataUrl, fetchCloudProjects, refreshOfflineList, handleSaveOffline, showToast]);

  const handleOpenSavedProject = async (proj: CloudProjectSummary) => {
    try {
      let serialized = null;
      if (proj.source === 'offline') {
        serialized = await loadOfflineProject(proj.id);
      } else if (authToken) {
        const res = await fetch(`/api/projects/${proj.id}`, { headers: { Authorization: `Bearer ${authToken}` } });
        if (res.ok) {
          const data = await res.json();
          serialized = data.project?.payload || null;
        }
      }
      if (!serialized) {
        showToast('Could not load project data');
        return;
      }
      const restored = await deserializeLayers(serialized.layers, serialized.width, serialized.height);
      openNewDocumentTab({
        id: serialized.id,
        name: serialized.name,
        width: serialized.width,
        height: serialized.height,
        dpi: serialized.dpi || 72,
        layers: restored,
        activeLayerId: serialized.activeLayerId || restored[0]?.id || '',
        cloudSynced: proj.source === 'cloud',
        historyLabel: `Open "${serialized.name}"`,
      });
      setShowCloudModal(false);
      showToast(`Opened "${serialized.name}" in new tab`);
    } catch (err) {
      logClient('ERROR', 'project.open', String(err), true);
      showToast('Failed to open project');
    }
  };

  const handleDeleteSavedProject = async (proj: CloudProjectSummary) => {
    if (proj.source === 'offline') {
      await deleteOfflineProject(proj.id);
      await refreshOfflineList();
    } else if (authToken) {
      await fetch(`/api/projects/${proj.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      await fetchCloudProjects(authToken);
    }
    showToast(`Deleted "${proj.name}"`);
  };

  const handleCreateNewDoc = (opts: NewDocumentSpec) => {
    const c = createOffscreenCanvas(opts.width, opts.height);
    const ctx = c.getContext('2d');
    if (ctx) {
      if (opts.bg === 'white') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, opts.width, opts.height);
      } else if (opts.bg === 'black') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, opts.width, opts.height);
      } else if (opts.bg === 'dark') {
        ctx.fillStyle = '#1e1e1e';
        ctx.fillRect(0, 0, opts.width, opts.height);
      } else if (opts.bg === 'custom' && opts.customBgColor) {
        ctx.fillStyle = opts.customBgColor;
        ctx.fillRect(0, 0, opts.width, opts.height);
      }
    }
    const baseLayer: Layer = {
      id: uid('lyr'),
      name: opts.templateUrl ? 'Background Photo' : 'Background',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: opts.width,
      height: opts.height,
      canvas: c,
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };
    const paintLayer: Layer = {
      id: uid('lyr'),
      name: 'Layer 1',
      type: 'raster',
      visible: true,
      locked: false,
      opacity: 100,
      fillOpacity: 100,
      blendMode: 'normal',
      x: 0,
      y: 0,
      width: opts.width,
      height: opts.height,
      canvas: createOffscreenCanvas(opts.width, opts.height),
      maskEnabled: false,
      effects: createDefaultLayerEffects(),
    };

    const finishSetup = (nextLayers: Layer[]) => {
      nextLayers.forEach((l) => {
        l.thumbnail = generateLayerThumbnail(l, opts.width, opts.height);
      });
      const existingNames = docTabsRef.current.map((t) => (t.id === activeTabIdRef.current ? docName : t.name));
      const trimmed = opts.name.trim();
      const finalName =
        !trimmed || trimmed.toLowerCase() === 'untitled-1'
          ? computeNextUntitledName(existingNames)
          : trimmed;
      const finalPaper = opts.paperPreset
        ? createDefaultCanvasPaperSettings(opts.paperPreset)
        : createDefaultCanvasPaperSettings('smooth-studio');
      openNewDocumentTab({
        name: finalName,
        width: opts.width,
        height: opts.height,
        dpi: opts.dpi,
        layers: nextLayers,
        activeLayerId: nextLayers[0].id,
        historyLabel: `New ${finalName}`,
        paper: finalPaper,
      });
      setTimelapseFrames([]);
      setShowNewDocModal(false);
      showToast(`Opened "${finalName}" in new tab (${opts.width}×${opts.height} px @ ${opts.dpi} ppi)`);
    };

    if (opts.templateUrl) {
      const img = new Image();
      img.onload = () => {
        if (ctx) {
          const scale = Math.max(opts.width / img.width, opts.height / img.height);
          const dw = img.width * scale;
          const dh = img.height * scale;
          ctx.drawImage(img, (opts.width - dw) / 2, (opts.height - dh) / 2, dw, dh);
        }
        finishSetup([paintLayer, baseLayer]);
      };
      img.src = opts.templateUrl;
    } else {
      finishSetup([paintLayer, baseLayer]);
    }
  };

  // Context-Aware Right-Click Menus (Canvas, Layer Row, Left Toolbar Flyout)
  const handleCanvasContextMenu = useCallback(
    (e: React.MouseEvent, docPt: { x: number; y: number }) => {
      e.preventDefault();
      const brushTools: ToolId[] = [
        'brush',
        'pencil',
        'eraser',
        'healing',
        'clone',
        'blur-tool',
        'sharpen-tool',
        'smudge',
        'dodge',
        'burn',
        'sponge',
      ];
      const selectionTools: ToolId[] = ['quick-select', 'marquee-rect', 'marquee-ellipse', 'lasso', 'lasso-poly', 'magic-wand'];
      const vectorTools: ToolId[] = ['pen', 'path-select', 'shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'];

      // 1. Brush / Retouch tools -> Authentic Photoshop Floating Brush Popover
      if (brushTools.includes(activeTool) && !selection) {
        setContextMenu({
          x: e.clientX,
          y: e.clientY,
          kind: 'brush-popover',
          title: `${TOOL_REGISTRY[activeTool].label} Settings`,
          items: [
            { label: 'Free Transform', shortcut: 'Ctrl+T', onClick: startFreeTransform },
            { label: 'Fill with Foreground', shortcut: 'Alt+Bksp', onClick: () => fillSelectionOrLayer(fgColor, 'Fill Foreground') },
            {
              label: symmetry === 'none' ? 'Enable Vertical Symmetry' : 'Disable Symmetry',
              onClick: () => setSymmetry((s) => (s === 'none' ? 'vertical' : 'none')),
            },
            { label: 'Add / Toggle Layer Mask', onClick: () => addOrToggleLayerMask(activeLayerId) },
          ],
        });
        return;
      }

      // 2. Selection active OR selection tool active -> Selection Context Menu
      if (selection || selectionTools.includes(activeTool)) {
        const items: ContextMenuItem[] = [
          { label: 'Deselect', shortcut: 'Ctrl+D', disabled: !selection, onClick: () => setSelection(null) },
          { label: 'Select All', shortcut: 'Ctrl+A', onClick: () => setSelection({ type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight }) },
          {
            label: 'Inverse Selection',
            shortcut: 'Shift+Ctrl+I',
            onClick: () => {
              setSelection((s) =>
                s
                  ? { ...s, inverted: !s.inverted }
                  : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight },
              );
              showToast('Inverted selection');
            },
          },
          { divider: true },
          {
            label: 'Select & Mask (Refine Edge)...',
            disabled: !selection,
            onClick: () => setRefineEdgeModal({ open: true, mode: 'refine' }),
          },
          {
            label: 'Select by Color Range...',
            onClick: () => setRefineEdgeModal({ open: true, mode: 'color-range' }),
          },
          {
            label: 'Create Layer Mask from Selection',
            disabled: !selection,
            onClick: () => handleCreateMaskFromSelection(),
          },
          { divider: true },
          { label: 'Content-Aware Fill...', shortcut: 'Shift+F5', disabled: !selection, onClick: applyContentAwareFill },
          { label: 'Stroke Selection...', disabled: !selection, onClick: handleOpenStrokeSelection },
          { label: 'Fill with Foreground', shortcut: 'Alt+Bksp', onClick: () => fillSelectionOrLayer(fgColor, 'Fill Foreground') },
          { label: 'Fill with Background', shortcut: 'Ctrl+Bksp', onClick: () => fillSelectionOrLayer(bgColor, 'Fill Background') },
          { label: 'Clear Selected Pixels', shortcut: 'Delete', onClick: clearSelectionOrLayer },
          { divider: true },
          { label: 'Copy', shortcut: 'Ctrl+C', onClick: handleCopy },
          { label: 'Copy Merged', shortcut: 'Shift+Ctrl+C', onClick: handleCopyMerged },
          { label: 'Cut', shortcut: 'Ctrl+X', onClick: handleCut },
          { label: 'Paste to New Layer', shortcut: 'Ctrl+V', onClick: handlePaste },
          { divider: true },
          { label: 'Free Transform', shortcut: 'Ctrl+T', onClick: startFreeTransform },
          ...(selection && selection.width >= 16 && selection.height >= 16
            ? [
                {
                  label: 'Crop Canvas to Selection',
                  onClick: () => applyPendingCrop({ x: Math.round(selection.x), y: Math.round(selection.y), width: Math.round(selection.width), height: Math.round(selection.height) }),
                },
              ]
            : []),
        ];
        setContextMenu({ x: e.clientX, y: e.clientY, kind: 'menu', title: 'Selection Options', items });
        return;
      }

      // 3. Vector / Pen / Shape tools -> Vector & Tracing Context Menu
      if (vectorTools.includes(activeTool)) {
        const items: ContextMenuItem[] = [
          { label: 'Close & Fill Bezier Path', disabled: penAnchors.length < 2, onClick: () => commitPenPath(true) },
          { label: 'Stroke Open Bezier Path', disabled: penAnchors.length < 2, onClick: () => commitPenPath(false) },
          { label: 'Cancel Active Path', disabled: penAnchors.length === 0, onClick: () => setPenAnchors([]) },
          { divider: true },
          { label: 'Image Trace Studio (Hyper-Detail)...', shortcut: 'Shift+Ctrl+K', onClick: () => setShowVectorTraceModal(true) },
          {
            label: 'Stamp Vector Ink Splat Here',
            onClick: () => {
              const splat = generateVectorInkSplat(docPt.x, docPt.y, Math.max(40, brush.size * 2.5), fgColor, Date.now());
              addVectorShapesBatch(splat, 'Vector Ink Splat');
            },
          },
          { label: 'Direct Anchor Selection', shortcut: 'A', onClick: () => setActiveTool('path-select') },
          { divider: true },
          { label: 'Free Transform', shortcut: 'Ctrl+T', onClick: startFreeTransform },
          { label: 'Rasterize Active Layer', onClick: () => rasterizeLayer(activeLayerId) },
          { label: 'Export Vector Paths (.svg)', onClick: () => handleExport('svg') },
        ];
        setContextMenu({ x: e.clientX, y: e.clientY, kind: 'menu', title: 'Vector & Path Options', items });
        return;
      }

      // 4. General Canvas / Move / Type / View Context Menu
      const items: ContextMenuItem[] = [
        { label: 'Free Transform', shortcut: 'Ctrl+T', onClick: startFreeTransform },
        { label: 'Duplicate Active Layer', shortcut: 'Ctrl+J', onClick: duplicateActiveLayer },
        { label: 'Add / Edit Layer Mask', onClick: () => addOrToggleLayerMask(activeLayerId) },
        { divider: true },
        { label: 'Camera Raw Filter...', shortcut: 'Shift+Ctrl+A', onClick: () => setShowCameraRawModal(true) },
        { label: 'Curves...', shortcut: 'Ctrl+M', onClick: () => setShowCurvesModal(true) },
        { label: 'Liquify...', shortcut: 'Shift+Ctrl+X', onClick: () => setShowLiquifyModal(true) },
        { divider: true },
        { label: 'Copy', shortcut: 'Ctrl+C', onClick: handleCopy },
        { label: 'Cut', shortcut: 'Ctrl+X', onClick: handleCut },
        { label: 'Paste', shortcut: 'Ctrl+V', onClick: handlePaste },
        { divider: true },
        { label: 'Image Trace to Vector...', shortcut: 'Shift+Ctrl+K', onClick: () => setShowVectorTraceModal(true) },
        { label: 'Flip Horizontal', onClick: () => flipCanvas('horizontal') },
        { divider: true },
        { label: 'Fit on Screen', shortcut: 'Ctrl+0', onClick: () => fitCanvasToViewport(docWidth, docHeight) },
        { label: '100% Actual Pixels', shortcut: 'Ctrl+1', onClick: () => { setZoom(1); setPan({ x: 0, y: 0 }); } },
        { label: 'Rulers', shortcut: 'Ctrl+R', checked: showRulers, onClick: () => setShowRulers((v) => !v) },
        { label: 'Pixel Grid', shortcut: "Ctrl+'", checked: showGrid, onClick: () => setShowGrid((v) => !v) },
      ];
      setContextMenu({ x: e.clientX, y: e.clientY, kind: 'menu', title: 'Canvas Options', items });
    },
    [
      activeTool,
      selection,
      symmetry,
      fgColor,
      bgColor,
      docWidth,
      docHeight,
      penAnchors.length,
      brush.size,
      activeLayerId,
      showRulers,
      showGrid,
      startFreeTransform,
      applyContentAwareFill,
      fillSelectionOrLayer,
      addOrToggleLayerMask,
      clearSelectionOrLayer,
      handleCopy,
      handleCopyMerged,
      handleCut,
      handlePaste,
      applyPendingCrop,
      commitPenPath,
      addVectorShapesBatch,
      rasterizeLayer,
      handleExport,
      duplicateActiveLayer,
      flipCanvas,
      fitCanvasToViewport,
      handleCreateMaskFromSelection,
      handleOpenStrokeSelection,
      showToast,
    ],
  );

  const handleLayerContextMenu = useCallback(
    (e: React.MouseEvent, layer: Layer) => {
      e.preventDefault();
      setActiveLayerId(layer.id);
      const colorTagItems: ContextMenuItem[] = (
        [
          ['none', 'No Color Tag'],
          ['red', 'Tag: Red'],
          ['orange', 'Tag: Orange'],
          ['yellow', 'Tag: Yellow'],
          ['green', 'Tag: Green'],
          ['blue', 'Tag: Blue'],
          ['violet', 'Tag: Violet'],
          ['gray', 'Tag: Gray'],
        ] as Array<[LayerColorTag, string]>
      ).map(([tag, label]) => ({
        label,
        checked: (layer.colorTag || 'none') === tag,
        onClick: () => updateLayer(layer.id, { colorTag: tag }),
      }));

      const items: ContextMenuItem[] = [
        { label: 'Duplicate Layer', shortcut: 'Ctrl+J', onClick: () => duplicateActiveLayer(layer.id) },
        { label: 'Free Transform', shortcut: 'Ctrl+T', onClick: () => startFreeTransform(layer.id) },
        { label: 'Select Layer Pixels', shortcut: 'Ctrl+Click', onClick: () => handleSelectLayerPixels(layer.id) },
        { label: 'Solo / Unsolo Layer', shortcut: 'Alt+Click Eye', onClick: () => handleSoloLayer(layer.id) },
        { label: 'Remove Background (1-Click Mask)', onClick: handleRemoveBackground },
        { divider: true },
        { label: layer.maskEnabled ? 'Toggle Edit Layer Mask' : 'Add Layer Mask', onClick: () => addOrToggleLayerMask(layer.id) },
        ...(layer.maskEnabled ? [{ label: 'Remove Layer Mask', onClick: () => removeLayerMask(layer.id) }] : []),
        { label: layer.alphaLock ? 'Disable Alpha Lock' : 'Enable Alpha Lock', shortcut: '/', onClick: () => updateLayer(layer.id, { alphaLock: !layer.alphaLock }) },
        { label: layer.positionLocked ? 'Unlock Layer Position' : 'Lock Layer Position', onClick: () => updateLayer(layer.id, { positionLocked: !layer.positionLocked }) },
        { label: layer.clippingMask ? 'Release Clipping Mask' : 'Create Clipping Mask', shortcut: 'Alt+Ctrl+G', onClick: () => updateLayer(layer.id, { clippingMask: !layer.clippingMask }) },
        ...(layer.type !== 'raster' ? [{ label: 'Rasterize Layer', onClick: () => rasterizeLayer(layer.id) }] : []),
        { label: layer.locked ? 'Unlock Layer' : 'Lock Layer', onClick: () => updateLayer(layer.id, { locked: !layer.locked }) },
        { divider: true },
        ...colorTagItems,
        { divider: true },
        { label: 'Move Layer Up', onClick: () => moveLayerOrder(layer.id, 'up') },
        { label: 'Move Layer Down', onClick: () => moveLayerOrder(layer.id, 'down') },
        { label: 'Merge Down', shortcut: 'Ctrl+E', onClick: () => mergeDown(layer.id) },
        { label: 'Flatten Image', onClick: flattenImage },
        { divider: true },
        {
          label: 'Delete Layer',
          danger: true,
          disabled: layersRef.current.length <= 1,
          onClick: () => deleteLayer(layer.id),
        },
      ];
      setContextMenu({ x: e.clientX, y: e.clientY, kind: 'menu', title: layer.name, items });
    },
    [
      duplicateActiveLayer,
      startFreeTransform,
      handleSelectLayerPixels,
      handleSoloLayer,
      handleRemoveBackground,
      addOrToggleLayerMask,
      removeLayerMask,
      rasterizeLayer,
      updateLayer,
      moveLayerOrder,
      mergeDown,
      flattenImage,
      deleteLayer,
    ],
  );

  const handleToolContextMenu = useCallback((e: React.MouseEvent, toolId: ToolId) => {
    const meta = TOOL_REGISTRY[toolId];
    if (!meta?.group || meta.group.length <= 1) return;
    e.preventDefault();
    const items: ContextMenuItem[] = meta.group.map((id) => {
      const m = TOOL_REGISTRY[id];
      return {
        label: m.label,
        shortcut: m.shortcut,
        checked: activeTool === id,
        onClick: () => setActiveTool(id),
      };
    });
    setContextMenu({ x: e.clientX, y: e.clientY, kind: 'menu', title: 'Tool Group', items });
  }, [activeTool]);

  // Global Authentic Photoshop Keyboard Shortcuts Engine
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Always allow Ctrl+K / Cmd+K to toggle Command Palette
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
        return;
      }

      if (e.key === 'Escape') {
        if (refineEdgeModal.open) {
          setRefineEdgeModal((prev) => ({ ...prev, open: false }));
          return;
        }
        if (timelapseOpen) {
          setTimelapseOpen(false);
          return;
        }
        if (strokeModal.open) {
          setStrokeModal((prev) => ({ ...prev, open: false }));
          return;
        }
        if (showGuideLayoutModal) {
          setShowGuideLayoutModal(false);
          return;
        }
        if (selectModifyModal.open) {
          setSelectModifyModal((prev) => ({ ...prev, open: false }));
          return;
        }
        if (showMatchColorModal) {
          setShowMatchColorModal(false);
          return;
        }
        if (showActionsModal) {
          setShowActionsModal(false);
          return;
        }
        if (docStatsModal) {
          setDocStatsModal(null);
          return;
        }
        if (paletteModal) {
          setPaletteModal(null);
          return;
        }
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setPixelLoupeEnabled((v) => {
          showToast(!v ? '4× Pixel Loupe Magnifier ON (Alt+Z)' : '4× Pixel Loupe Magnifier OFF');
          return !v;
        });
        return;
      }

      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        showCommandPalette ||
        showShortcutsModal ||
        showVectorTraceModal ||
        showCameraRawModal ||
        showCurvesModal ||
        showLiquifyModal ||
        showBrushStudio ||
        showNewDocModal ||
        showExportModal ||
        showPrefsModal ||
        showCloudModal ||
        showCollabModal ||
        refineEdgeModal.open ||
        timelapseOpen ||
        strokeModal.open ||
        showGuideLayoutModal ||
        selectModifyModal.open ||
        showMatchColorModal ||
        showActionsModal ||
        showPatternModal ||
        showWatermarkModal ||
        showContactSheetModal ||
        Boolean(docStatsModal) ||
        Boolean(paletteModal) ||
        Boolean(activeFilterModal) ||
        Boolean(resizeModalMode) ||
        showLayerStylesModal ||
        showFilterGalleryModal
      ) {
        return;
      }

      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        setTilePreviewMode((v) => {
          showToast(!v ? 'Seamless 3×3 Tile Preview ON (Shift+W)' : 'Seamless 3×3 Tile Preview OFF');
          return !v;
        });
        return;
      }

      // Enter / Escape for active Free Transform, Crop, Pen Path, Reference Window, or Context Menu
      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        if (freeTransform) {
          setFreeTransform(null);
          showToast('Cancelled Free Transform');
          return;
        }
        if (pendingCrop) {
          setPendingCrop(null);
          return;
        }
        if (penAnchors.length > 0) {
          setPenAnchors([]);
          return;
        }
        if (referenceWindowOpen) {
          setReferenceWindowOpen(false);
          return;
        }
      }

      if (e.key === 'Enter') {
        if (freeTransform) {
          e.preventDefault();
          commitFreeTransform();
          return;
        }
        if (pendingCrop) {
          e.preventDefault();
          applyPendingCrop();
          return;
        }
        if (penAnchors.length >= 2) {
          e.preventDefault();
          commitPenPath(true);
          return;
        }
      }

      // Tab toggles Photoshop chrome visibility
      if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setHideChrome((v) => !v);
        return;
      }

      // Photoshop Arrow-Key Layer Nudge (1px, or 10px with Shift)
      if (
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey
      ) {
        const active = layersRef.current.find((l) => l.id === activeLayerId);
        if (active && !active.locked && active.type !== 'group') {
          e.preventDefault();
          const step = e.shiftKey ? 10 : 1;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          updateLayer(active.id, { x: active.x + dx, y: active.y + dy }, false);
          return;
        }
      }

      // Fill FG (Alt+Backspace), Fill BG (Ctrl+Backspace), Clear (Delete / Backspace)
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        if (e.altKey) {
          fillSelectionOrLayer(fgColor, 'Fill Foreground');
        } else if (e.ctrlKey || e.metaKey) {
          fillSelectionOrLayer(bgColor, 'Fill Background');
        } else {
          clearSelectionOrLayer();
        }
        return;
      }

      // Shift+Ctrl+C Copy Merged (Photoshop shortcut)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        handleCopyMerged();
        return;
      }

      // Ctrl+; Show/Hide Guides, Alt+Ctrl+; Lock Guides, Shift+Ctrl+; Snap to Guides
      if ((e.ctrlKey || e.metaKey) && e.key === ';') {
        e.preventDefault();
        if (e.altKey) {
          setLockGuides((v) => {
            showToast(!v ? 'Guides locked' : 'Guides unlocked');
            return !v;
          });
        } else if (e.shiftKey) {
          setSnapToGuides((v) => {
            showToast(!v ? 'Snap to Guides ON' : 'Snap to Guides OFF');
            return !v;
          });
        } else {
          setShowGuides((v) => {
            showToast(!v ? 'Guides shown' : 'Guides hidden');
            return !v;
          });
        }
        return;
      }

      // Ctrl+W Close Active Document Tab
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'w') {
        if (activeTabIdRef.current) {
          e.preventDefault();
          handleCloseDocTab(activeTabIdRef.current);
          return;
        }
      }

      // Ctrl+G groups selected layers (or creates a new Layer Group folder)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (selectedLayerIds.length >= 2) {
          handleGroupSelectedLayers();
        } else {
          addLayerGroup();
        }
        return;
      }

      // Q: Toggle Quick Mask Mode, Y: History Brush, \: Before/After Split Comparison
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'q') {
          e.preventDefault();
          handleToggleQuickMask();
          return;
        }
        if (lower === 'y') {
          e.preventDefault();
          setActiveTool('history-brush');
          return;
        }
        if (e.key === '\\') {
          e.preventDefault();
          void handleToggleBeforeAfter();
          return;
        }
      }

      // 1-9 / 0 Photoshop Opacity Keys (no modifiers)
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && /^[0-9]$/.test(e.key)) {
        e.preventDefault();
        const opacity = e.key === '0' ? 100 : Number(e.key) * 10;
        const active = layersRef.current.find((l) => l.id === activeLayerId);
        if (active) {
          updateLayer(active.id, { opacity });
          showToast(`Layer Opacity: ${opacity}%`);
        }
        return;
      }

      const matched = matchShortcut(e, shortcuts);
      if (!matched) return;
      e.preventDefault();

      if (matched.action.startsWith('tool:')) {
        const nextTool = matched.action.slice(5) as ToolId;
        setActiveTool(nextTool);
      } else if (matched.action === 'edit:undo') {
        handleUndo();
      } else if (matched.action === 'edit:redo') {
        handleRedo();
      } else if (matched.action === 'edit:copy') {
        handleCopy();
      } else if (matched.action === 'edit:cut') {
        handleCut();
      } else if (matched.action === 'edit:paste') {
        handlePaste();
      } else if (matched.action === 'edit:free-transform') {
        startFreeTransform();
      } else if (matched.action === 'edit:select-all') {
        setSelection({ type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight });
      } else if (matched.action === 'edit:deselect') {
        setSelection(null);
      } else if (matched.action === 'edit:inverse-selection') {
        setSelection((s) =>
          s
            ? { ...s, inverted: !s.inverted }
            : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight },
        );
        showToast('Inverted selection');
      } else if (matched.action === 'edit:invert-colors') {
        applyQuickFilter('invert');
      } else if (matched.action === 'edit:levels') {
        setActiveFilterModal('levels');
      } else if (matched.action === 'edit:curves') {
        setShowCurvesModal(true);
      } else if (matched.action === 'edit:hue-sat') {
        setActiveFilterModal('hue-saturation');
      } else if (matched.action === 'edit:content-aware-fill') {
        applyContentAwareFill();
      } else if (matched.action === 'filter:camera-raw') {
        setShowCameraRawModal(true);
      } else if (matched.action === 'filter:liquify') {
        setShowLiquifyModal(true);
      } else if (matched.action === 'image:image-size') {
        setResizeModalMode('image');
      } else if (matched.action === 'image:canvas-size') {
        setResizeModalMode('canvas');
      } else if (matched.action === 'edit:swap-colors') {
        setFgColor(bgColor);
        setBgColor(fgColor);
      } else if (matched.action === 'edit:reset-colors') {
        setFgColor('#000000');
        setBgColor('#ffffff');
      } else if (matched.action === 'brush:decrease') {
        setBrush((b) => ({ ...b, size: Math.max(1, b.size - 4) }));
      } else if (matched.action === 'brush:increase') {
        setBrush((b) => ({ ...b, size: Math.min(200, b.size + 4) }));
      } else if (matched.action === 'brush:softer') {
        setBrush((b) => ({ ...b, hardness: Math.max(0, b.hardness - 10) }));
      } else if (matched.action === 'brush:harder') {
        setBrush((b) => ({ ...b, hardness: Math.min(100, b.hardness + 10) }));
      } else if (matched.action === 'file:new') {
        setShowNewDocModal(true);
      } else if (matched.action === 'file:open') {
        fileInputRef.current?.click();
      } else if (matched.action === 'file:place') {
        placeLayerInputRef.current?.click();
      } else if (matched.action === 'file:save') {
        handleSaveOffline();
      } else if (matched.action === 'file:export') {
        setShowExportModal(true);
      } else if (matched.action === 'ui:command-palette') {
        setShowCommandPalette((v) => !v);
      } else if (matched.action === 'ui:brush-studio') {
        setShowBrushStudio((v) => !v);
      } else if (matched.action === 'layer:new') {
        addRasterLayer();
      } else if (matched.action === 'layer:duplicate') {
        duplicateActiveLayer();
      } else if (matched.action === 'layer:merge-down') {
        mergeDown();
      } else if (matched.action === 'layer:stamp-visible') {
        stampVisible();
      } else if (matched.action === 'layer:merge-visible') {
        mergeVisible();
      } else if (matched.action === 'layer:alpha-lock') {
        toggleActiveAlphaLock();
      } else if (matched.action === 'layer:clipping-mask') {
        toggleActiveClippingMask();
      } else if (matched.action === 'layer:vector-trace') {
        setShowVectorTraceModal(true);
      } else if (matched.action === 'view:flip-horizontal') {
        setViewFlipX((v) => !v);
      } else if (matched.action === 'view:grayscale-proof') {
        setGrayscaleProof((v) => !v);
      } else if (matched.action === 'view:zoom-in') {
        setZoom((z) => Math.min(8, Number((z * 1.2).toFixed(2))));
      } else if (matched.action === 'view:zoom-out') {
        setZoom((z) => Math.max(0.1, Number((z / 1.2).toFixed(2))));
      } else if (matched.action === 'view:fit-screen') {
        fitCanvasToViewport(docWidth, docHeight);
      } else if (matched.action === 'view:actual-pixels') {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      } else if (matched.action === 'view:toggle-rulers') {
        setShowRulers((v) => !v);
      } else if (matched.action === 'view:toggle-grid') {
        setShowGrid((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    shortcuts,
    showCommandPalette,
    showShortcutsModal,
    showVectorTraceModal,
    showCameraRawModal,
    selectModifyModal.open,
    showActionsModal,
    showPatternModal,
    showWatermarkModal,
    showContactSheetModal,
    docStatsModal,
    paletteModal,
    showGuideLayoutModal,
    showMatchColorModal,
    showCurvesModal,
    showLiquifyModal,
    showFilterGalleryModal,
    showLayerStylesModal,
    showBrushStudio,
    showNewDocModal,
    showExportModal,
    showPrefsModal,
    showCloudModal,
    showCollabModal,
    refineEdgeModal.open,
    timelapseOpen,
    strokeModal.open,
    referenceWindowOpen,
    activeFilterModal,
    resizeModalMode,
    contextMenu,
    freeTransform,
    pendingCrop,
    penAnchors.length,
    activeLayerId,
    selectedLayerIds.length,
    fgColor,
    bgColor,
    docWidth,
    docHeight,
    handleUndo,
    handleRedo,
    handleCopy,
    handleCopyMerged,
    handleCut,
    handlePaste,
    startFreeTransform,
    commitFreeTransform,
    applyPendingCrop,
    commitPenPath,
    applyContentAwareFill,
    fillSelectionOrLayer,
    clearSelectionOrLayer,
    updateLayer,
    handleSaveOffline,
    addRasterLayer,
    addLayerGroup,
    handleGroupSelectedLayers,
    handleToggleQuickMask,
    handleToggleBeforeAfter,
    duplicateActiveLayer,
    mergeDown,
    stampVisible,
    mergeVisible,
    toggleActiveAlphaLock,
    toggleActiveClippingMask,
    applyQuickFilter,
    fitCanvasToViewport,
    handleCloseDocTab,
    setFgColor,
    showToast,
  ]);

  const handleSelectWorkspacePreset = useCallback(
    (preset: WorkspacePresetId) => {
      setWorkspaceLayout(getPresetLayout(preset));
      setShowRightPanel(true);
      setHideChrome(false);
      if (preset === 'shoal-modern') {
        setTopTab('navigator');
        setMidTab('properties');
        setBottomTab('layers');
      } else if (preset === 'illustration') {
        setTopTab('color');
        setMidTab('brush');
        setBottomTab('layers');
      } else if (preset === 'photography') {
        setTopTab('navigator');
        setMidTab('histogram');
        setBottomTab('layers');
      } else if (preset === 'vector') {
        setTopTab('navigator');
        setMidTab('properties');
        setBottomTab('paths');
      } else if (preset === 'animation') {
        setMidTab('rigging');
        setBottomTab('layers');
        setAnimation((prev) => ({ ...prev, enabled: true }));
      } else if (preset === 'minimal') {
        setBottomTab('layers');
      }
      const meta = WORKSPACE_PRESETS.find((p) => p.id === preset);
      showToast(`Workspace switched to ${meta?.name || preset}`);
    },
    [showToast],
  );

  const handleResetWorkspaceLayout = useCallback(() => {
    setWorkspaceLayout(resetWorkspaceLayout());
    setTopTab('navigator');
    setMidTab('properties');
    setBottomTab('layers');
    setShowRightPanel(true);
    setHideChrome(false);
    setViewRotationDeg(0);
    setViewFlipX(false);
    setGrayscaleProof(false);
    showToast('Reset Shoal UI layout to default');
  }, [showToast]);

  const commandPaletteItems = useMemo<CommandPaletteItem[]>(() => {
    const items: CommandPaletteItem[] = [
      // Core Studio & Filters
      { id: 'cmd-brush-studio', label: 'Brush Studio & Custom Brush Creator', category: 'Brush', shortcut: 'F5', keywords: 'oil watercolor bristle rake wet paint grain tip creator custom corel rebelle hard to mixer', run: () => setShowBrushStudio(true) },
      ...BRUSH_PRESETS.map((bp) => ({
        id: `cmd-brush-${bp.id}`,
        label: `Brush: ${bp.name}`,
        category: 'Brush',
        keywords: `${bp.category} ${bp.description}`,
        run: () => {
          setActiveTool('brush');
          setBrush(createDefaultBrushSettings({ ...bp.settings, presetId: bp.id }));
          showToast(`Selected brush: ${bp.name}`);
        },
      })),
      { id: 'cmd-filter-gallery', label: 'Visual Filter Gallery (Live Thumbnails & Smart Filters)', category: 'Filter', keywords: 'gallery visual preview thumbnails smart filter risograph halftone oil glitch', run: () => setShowFilterGalleryModal(true) },
      { id: 'cmd-layer-styles', label: 'Layer Styles (fx) Studio (Satin, Pattern, Bevel, Glow, Presets)', category: 'Layer', keywords: 'fx drop shadow inner glow bevel emboss satin pattern overlay gold neon', run: () => handleOpenLayerStyles() },
      { id: 'cmd-perspective-warp', label: 'Perspective Warp (4-Corner Homography)', category: 'Edit', keywords: 'transform perspective 4 corner homography distort pin', run: () => startFreeTransform(undefined, 'perspective') },
      { id: 'cmd-mesh-warp', label: 'Mesh Warp (3×3 Cubic Bezier Lattice)', category: 'Edit', keywords: 'transform mesh warp arc flag bulge cylinder bezier', run: () => startFreeTransform(undefined, 'mesh') },
      { id: 'cmd-smart-object', label: 'Convert Layer to Smart Object (Non-Destructive)', category: 'Layer', keywords: 'smart object non destructive filter stack', run: () => handleConvertToSmartObject() },
      { id: 'cmd-anim-timeline', label: 'Toggle 2D Animation Timeline & Onion Skin', category: 'Window', keywords: 'animation timeline frames onion skin gif sprite sheet fps', run: () => setAnimation((a) => ({ ...a, enabled: !a.enabled, playing: false })) },
      { id: 'cmd-camera-raw', label: 'Camera Raw Filter Studio', category: 'Filter', shortcut: 'Shift+Ctrl+A', keywords: 'raw photo exposure temperature color grading', run: () => setShowCameraRawModal(true) },
      { id: 'cmd-curves', label: 'Tone Curves Adjustment', category: 'Adjust', shortcut: 'Ctrl+M', keywords: 'rgb spline contrast shadows highlights', run: () => setShowCurvesModal(true) },
      { id: 'cmd-liquify', label: 'Liquify Warp Studio', category: 'Filter', shortcut: 'Shift+Ctrl+X', keywords: 'push bloat pucker twirl warp', run: () => setShowLiquifyModal(true) },
      ...(
        [
          ['black-and-white', 'Adjust: Black & White (6-Channel Mixer)', 'bw monochrome reds yellows greens blues'],
          ['channel-mixer', 'Adjust: Channel Mixer (3×3 RGB Matrix)', 'rgb matrix channel mixer monochrome'],
          ['selective-color', 'Adjust: Selective Color (CMYK Per-Range)', 'selective cmyk tint grade'],
          ['shadows-highlights', 'Adjust: Shadows / Highlights Recovery', 'hdr shadow lift highlight recover'],
          ['spherize', 'Filter: Distort → Spherize / Pinch', 'bulge pinch lens distort'],
          ['twirl', 'Filter: Distort → Twirl', 'swirl spiral distort'],
          ['wave', 'Filter: Distort → Wave', 'sine ripple warp distort'],
          ['high-pass', 'Filter: High Pass (Sharpening / Frequency Separation)', 'sharpen detail texture overlay'],
          ['radial-blur', 'Filter: Radial Blur (Spin / Zoom)', 'spin zoom motion speed blur'],
          ['surface-blur', 'Filter: Surface Blur (Edge-Preserving Smooth)', 'skin smooth denoise bilateral'],
          ['sharpen', 'Filter: Unsharp Mask (Amount / Radius / Threshold)', 'sharpen crisp detail'],
          ['halftone', 'Filter: Halftone Screen (Comic / Print Dots)', 'print comic dots retro screen'],
          ['chromatic-aberration', 'Filter: Chromatic Aberration (RGB Lens Split)', 'lens glitch rgb fringe'],
          ['oil-paint', 'Filter: Oil Paint (Kuwahara Painterly)', 'painterly brush strokes oil'],
          ['offset', 'Filter: Offset (Seamless Tile Wrap)', 'tile pattern seamless repeat'],
          ['tilt-shift', 'Filter: Blur → Tilt-Shift / Iris Depth of Field', 'miniature bokeh dof focus blur'],
          ['lens-flare', 'Filter: Render → Lens Flare & Studio Spotlight', 'flare sun beam spotlight render'],
          ['crystallize', 'Filter: Pixelate → Crystallize (Voronoi Facets)', 'voronoi polygon mosaic crystal'],
          ['poster-edges', 'Filter: Stylize → Poster Edges (Comic Ink)', 'comic cartoon posterize outline edges'],
          ['solarize', 'Filter: Stylize → Solarize (Sabattier)', 'sabattier darkroom invert solarize'],
          ['glitch', 'Filter: Stylize → Glitch & RGB Channel Shift', 'glitch rgb scanline cyberpunk distortion'],
          ['bloom', 'Filter: Lens → Bloom & Dreamy Highlight Glow', 'bloom glow highlights dreamy procreate'],
          ['film-halation', 'Filter: Lens → Analog Film Halation & Grain', 'film halation 35mm kodak analog grain'],
          ['dehaze', 'Filter: Lens → Atmospheric Dehaze & Clarity', 'dehaze fog haze clarity local contrast'],
          ['polar-coords', 'Filter: Distort → Polar Coordinates (Tiny Planet)', 'polar tiny planet unwrap distort'],
          ['kaleidoscope', 'Filter: Distort → Kaleidoscope Radial Mirror', 'kaleidoscope mirror mandala radial prism'],
          ['median-despeckle', 'Filter: Noise → Median Despeckle (Denoise)', 'median despeckle denoise salt pepper clean'],
          ['woodcut', 'Filter: Stylize → Woodcut / Linocut Engraving', 'woodcut linocut engraving etching print'],
          ['duotone', 'Adjust: Duotone Print Ink', 'duotone tritone risograph print ink cyanotype'],
          ['vibrance', 'Adjust: Vibrance (Skin-Safe Smart Saturation)', 'vibrance saturation skin tone color boost'],
          ['risograph', 'Filter: Risograph 2-Plate Print', 'risograph print ink misregistration grain zine'],
          ['bayer-dither', 'Filter: Bayer Ordered Retro Dithering', 'bayer dither pixel art retro 1bit gameboy cga'],
          ['pencil-sketch', 'Filter: Graphite Pencil Sketch', 'pencil sketch graphite drawing hatching contour'],
          ['thermal-vision', 'Filter: Thermal FLIR & Infrared Aerochrome', 'thermal infrared flir heat vision aerochrome'],
          ['lens-distortion', 'Lens: Barrel / Pincushion Distortion Correction', 'lens distortion barrel pincushion fisheye wide angle'],
          ['starburst', 'Lens: Optical Starburst Diffraction Spikes', 'starburst diffraction lens gleam starlight'],
          ['motion-echo', 'Blur: Motion Echo Velocity Trail', 'motion echo ghost speed trail strobe'],
          ['bilateral-denoise', 'Noise: Bilateral Skin & Surface Denoise', 'bilateral denoise smooth skin edge preserving'],
          ['exposure-offset', 'Adjust: Cinema Exposure / Offset / Gamma', 'exposure ev stops offset gamma cinema'],
          ['temp-tint', 'Adjust: Temperature & Tint (Kelvin)', 'kelvin temperature warm cool tint magenta green'],
          ['channel-swap', 'Adjust: Swap RGB Color Channels', 'channel swap bgr rbg grb rgb infrared'],
        ] as Array<[FilterDialogType, string, string]>
      ).map(([fid, label, keywords]) => ({
        id: `cmd-filter-${fid}`,
        label,
        category: 'Filter',
        keywords,
        run: () => setActiveFilterModal(fid),
      })),
      { id: 'cmd-auto-crop-white', label: 'Image: Auto-Crop White / Paper Margins', category: 'Image', keywords: 'autocrop trim white paper scanner margin border', run: handleAutoCropWhiteMargins },
      { id: 'cmd-extract-palette', label: 'Image: Extract Dominant Color Palette (8 Swatches)...', category: 'Image', keywords: 'palette swatches extract dominant colors hex', run: handleExtractDominantPalette },
      { id: 'cmd-defringe-layer', label: 'Layer: Matting → Defringe Layer Edges (Remove Halo)', category: 'Layer', keywords: 'matting defringe halo fringe cutout cleanup', run: handleDefringeActiveLayer },
      { id: 'cmd-lum-to-mask', label: 'Layer: Convert Layer Luminance to Mask', category: 'Layer', keywords: 'luminance mask alpha convert layer brightness', run: handleLayerLuminanceToMask },
      { id: 'cmd-trim-layer', label: 'Layer: Trim Active Layer Bounds to Content', category: 'Layer', keywords: 'trim layer bounds crop transparent padding', run: handleTrimLayerToContent },
      { id: 'cmd-batch-rename', label: 'Layer: Batch Auto-Rename Layers (01, 02...)', category: 'Layer', keywords: 'batch rename layers sequential organize', run: handleBatchRenameLayers },
      { id: 'cmd-reverse-stack', label: 'Layer: Reverse Layer Stack Order', category: 'Layer', keywords: 'reverse invert layer stack order', run: handleReverseLayerOrder },
      {
        id: 'cmd-tile-preview',
        label: 'View: Toggle Seamless 3×3 Tile Preview (Wrap)',
        category: 'View',
        shortcut: 'Shift+W',
        keywords: 'seamless tile pattern wrap around texture preview',
        run: () => setTilePreviewMode((v) => !v),
      },
      ...(Object.keys(SAFE_FRAME_GUIDE_META) as SafeFrameGuide[]).map((sg) => ({
        id: `cmd-safe-frame-${sg}`,
        label: `View: ${SAFE_FRAME_GUIDE_META[sg].label}`,
        category: 'View',
        keywords: `safe frame broadcast 16:9 reels 9:16 portrait 4:5 print bleed crop guide ${SAFE_FRAME_GUIDE_META[sg].description}`,
        run: () => {
          setSafeFrameGuide(sg);
          showToast(SAFE_FRAME_GUIDE_META[sg].label);
        },
      })),
      { id: 'cmd-auto-wb', label: 'Image: Auto White Balance (Gray-World Neutralizer)', category: 'Adjust', keywords: 'white balance gray world color cast fix', run: handleAutoWhiteBalance },
      { id: 'cmd-lum-high', label: 'Select: Luminosity Mask → Highlights', category: 'Select', keywords: 'luminosity mask highlights bright zone selection', run: () => handleSelectLuminosity('highlights') },
      { id: 'cmd-lum-mid', label: 'Select: Luminosity Mask → Midtones', category: 'Select', keywords: 'luminosity mask midtones zone selection', run: () => handleSelectLuminosity('midtones') },
      { id: 'cmd-lum-shad', label: 'Select: Luminosity Mask → Shadows', category: 'Select', keywords: 'luminosity mask shadows dark zone selection', run: () => handleSelectLuminosity('shadows') },
      { id: 'cmd-doc-stats', label: 'Image: Document Color & Pixel Statistics...', category: 'Image', keywords: 'stats analytics pixel colors dynamic range ram memory', run: handleOpenDocStats },
      { id: 'cmd-copy-sys-png', label: 'Edit: Copy Flattened Image to System Clipboard', category: 'Edit', keywords: 'copy clipboard png flattened share', run: () => void handleCopyFlattenedClipboard() },
      { id: 'cmd-center-layer', label: 'Layer: Center Active Layer on Canvas', category: 'Layer', keywords: 'center align layer canvas', run: () => handleCenterActiveLayer('center-both') },
      { id: 'cmd-cycle-tag', label: 'Layer: Cycle Layer Color Tag', category: 'Layer', keywords: 'color tag label organize layer', run: handleCycleLayerColorTag },
      { id: 'cmd-invert-mask', label: 'Layer: Invert Active Layer Mask', category: 'Layer', keywords: 'invert layer mask alpha flip', run: handleInvertActiveLayerMask },
      { id: 'cmd-unlock-all', label: 'Layer: Unlock All Layers', category: 'Layer', keywords: 'unlock all layers alpha position lock', run: handleUnlockAllLayers },
      {
        id: 'cmd-pixel-loupe',
        label: 'View: Toggle 4× Pixel Loupe Magnifier',
        category: 'View',
        shortcut: 'Alt+Z',
        keywords: 'pixel loupe magnifier zoom inspector grid',
        run: () => setPixelLoupeEnabled((v) => !v),
      },
      { id: 'cmd-quick-mask', label: 'Select: Edit in Quick Mask Mode', category: 'Select', shortcut: 'Q', keywords: 'quick mask ruby paint selection', run: handleToggleQuickMask },
      { id: 'cmd-save-sel', label: 'Select: Save Selection (Alpha Channel)', category: 'Select', keywords: 'alpha channel save selection mask', run: handleSaveSelection },
      { id: 'cmd-before-after', label: 'View: Before / After Split Comparison', category: 'View', shortcut: '\\', keywords: 'compare before after curtain split', run: () => void handleToggleBeforeAfter() },
      { id: 'cmd-pattern-fill', label: 'Edit: Procedural Pattern Fill / New Fill Layer...', category: 'Layer', keywords: 'pattern fill checker stripes dots brick hex', run: () => setShowPatternModal(true) },
      { id: 'cmd-watermark', label: 'File: Automate → Watermark Stamp Studio...', category: 'File', keywords: 'watermark copyright stamp proof', run: () => setShowWatermarkModal(true) },
      { id: 'cmd-contact-sheet', label: 'File: Automate → Contact Sheet (All Open Tabs)...', category: 'File', keywords: 'contact sheet grid collage batch', run: () => setShowContactSheetModal(true) },
      { id: 'cmd-copy-style', label: 'Layer: Copy Layer Style (fx + Blend If)', category: 'Layer', keywords: 'copy style fx drop shadow bevel glow', run: handleCopyLayerStyle },
      { id: 'cmd-paste-style', label: 'Layer: Paste Layer Style', category: 'Layer', keywords: 'paste style fx', run: handlePasteLayerStyle },
      { id: 'cmd-path-sel', label: 'Select: Make Selection from Vector Path', category: 'Select', keywords: 'vector pen path selection', run: () => handleMakeSelectionFromPath() },
      { id: 'cmd-stroke-path', label: 'Layer: Stroke Vector Path with Active Brush', category: 'Layer', keywords: 'stroke vector path brush pen', run: () => handleStrokePathWithBrush() },
      ...(Object.keys(PROOF_MODE_LABELS) as ProofMode[]).map((mode) => ({
        id: `cmd-proof-${mode}`,
        label: `View: Soft Proof → ${PROOF_MODE_LABELS[mode]}`,
        category: 'View',
        keywords: 'proof colorblind protanopia deuteranopia tritanopia cmyk gamut',
        run: () => {
          setProofMode(mode);
          showToast(`Soft Proof: ${PROOF_MODE_LABELS[mode]}`);
        },
      })),
      { id: 'cmd-auto-tone', label: 'Image: Auto Tone (Per-Channel Stretch)', category: 'Adjust', keywords: 'auto tone levels contrast', run: () => applyQuickFilter('auto-tone') },
      { id: 'cmd-auto-color', label: 'Image: Auto Color (Neutral Gray Balance)', category: 'Adjust', keywords: 'auto color white balance cast', run: () => applyQuickFilter('auto-color') },
      { id: 'cmd-equalize', label: 'Adjust: Equalize Histogram', category: 'Adjust', keywords: 'cdf histogram equalize contrast', run: () => applyQuickFilter('equalize') },
      { id: 'cmd-match-color', label: 'Adjust: Match Color Across Tabs / Layers...', category: 'Adjust', keywords: 'color transfer grade match', run: () => setShowMatchColorModal(true) },
      { id: 'cmd-render-clouds', label: 'Filter: Render → Clouds (FG/BG)', category: 'Filter', keywords: 'perlin fbm procedural clouds texture', run: () => applyQuickFilter('clouds') },
      { id: 'cmd-diff-clouds', label: 'Filter: Render → Difference Clouds', category: 'Filter', keywords: 'marble clouds texture difference', run: () => applyQuickFilter('difference-clouds') },
      { id: 'cmd-dup-doc', label: 'Image: Duplicate Document into New Tab', category: 'File', keywords: 'clone document tab copy', run: handleDuplicateDocument },
      { id: 'cmd-rot-ccw', label: 'Image: Rotate Canvas 90° CCW', category: 'Image', keywords: 'rotate counter clockwise', run: () => rotateCanvasByAngle('ccw90') },
      { id: 'cmd-rot-180', label: 'Image: Rotate Canvas 180°', category: 'Image', keywords: 'rotate upside down 180', run: () => rotateCanvasByAngle('180') },
      { id: 'cmd-sel-modify', label: 'Select: Modify (Expand / Contract / Feather / Border)...', category: 'Select', keywords: 'expand contract feather border', run: () => setSelectModifyModal({ open: true, op: 'expand' }) },
      { id: 'cmd-sel-grow', label: 'Select: Grow Contiguous Selection', category: 'Select', keywords: 'grow selection contiguous', run: () => handleSelectGrowOrSimilar('grow') },
      { id: 'cmd-sel-similar', label: 'Select: Similar Colors Across Canvas', category: 'Select', keywords: 'similar selection color', run: () => handleSelectGrowOrSimilar('similar') },
      { id: 'cmd-guide-layout', label: 'View: New Guide Layout (Columns / Rows / Margins)...', category: 'View', keywords: 'guides grid columns margins layout', run: () => setShowGuideLayoutModal(true) },
      { id: 'cmd-actions', label: 'Window: Actions (Macro Recorder & Player)...', category: 'Workspace', keywords: 'macro record replay batch actions', run: () => setShowActionsModal(true) },
      { id: 'cmd-quick-png', label: 'File: Quick Export as PNG', category: 'Export', keywords: 'quick png save instant', run: handleQuickExportPng },
      { id: 'cmd-export-layers', label: 'File: Export All Visible Layers as Separate PNGs', category: 'Export', keywords: 'batch layers png export', run: () => void handleExportVisibleLayersPng() },
      { id: 'cmd-del-hidden', label: 'Layer: Delete All Hidden Layers', category: 'Layer', keywords: 'cleanup hidden layers', run: handleDeleteHiddenLayers },
      { id: 'cmd-float-doc', label: 'Window: Pop Out Active Document as Floating Window', category: 'Workspace', keywords: 'float pop out tab window', run: () => activeTabId && handlePopOutDocTab(activeTabId) },
      { id: 'cmd-consolidate-tabs', label: 'Window: Consolidate All Windows to Tabs', category: 'Workspace', keywords: 'dock tabs windows consolidate', run: handleConsolidateAllTabs },
      ...CURSOR_STYLE_OPTIONS.map((opt) => ({
        id: `cmd-cursor-${opt.id}`,
        label: `Cursor Style: ${opt.label}`,
        category: 'Cursor',
        keywords: `crosshair brush outline reticle cursor ${opt.description}`,
        run: () => {
          setCursorStyle(opt.id);
          showToast(`Cursor style: ${opt.label}`);
        },
      })),
      { id: 'cmd-caf', label: 'Content-Aware Fill', category: 'Edit', shortcut: 'Shift+F5', keywords: 'inpaint remove object heal', run: applyContentAwareFill },
      { id: 'cmd-trace', label: 'Image Trace to Editable Vector', category: 'Vector', shortcut: 'Shift+Ctrl+K', keywords: 'logo trace bezier svg splat', run: () => setShowVectorTraceModal(true) },
      { id: 'cmd-ft', label: 'Free Transform', category: 'Edit', shortcut: 'Ctrl+T', keywords: 'scale rotate resize layer', run: startFreeTransform },
      { id: 'cmd-imgsize', label: 'Image Size (Resample)', category: 'Image', shortcut: 'Alt+Ctrl+I', keywords: 'dpi resolution resize width height', run: () => setResizeModalMode('image') },
      { id: 'cmd-canvassize', label: 'Canvas Size (Anchor Expand)', category: 'Image', shortcut: 'Alt+Ctrl+C', keywords: 'crop expand border', run: () => setResizeModalMode('canvas') },
      // Artist Painting QoL & Non-Destructive Layers
      { id: 'cmd-place-layer', label: 'Place Embedded (Import Image / File as New Layer)', category: 'File', shortcut: 'Shift+Ctrl+P', keywords: 'import photo insert image drop layer psd png jpg', run: () => placeLayerInputRef.current?.click() },
      { id: 'cmd-stamp-visible', label: 'Stamp Visible to New Top Layer', category: 'Layer', shortcut: 'Shift+Alt+Ctrl+E', keywords: 'merge copy composite visible snapshot', run: stampVisible },
      { id: 'cmd-merge-visible', label: 'Merge Visible Layers', category: 'Layer', shortcut: 'Shift+Alt+Ctrl+M', keywords: 'combine flatten visible layers', run: mergeVisible },
      { id: 'cmd-crop-sel', label: 'Crop Canvas to Active Selection', category: 'Image', keywords: 'trim crop selection bounds', run: () => {
        if (!selection) {
          showToast('Make a selection first to crop to selection');
          return;
        }
        applyPendingCrop({ x: Math.round(selection.x), y: Math.round(selection.y), width: Math.round(selection.width), height: Math.round(selection.height) });
      } },
      { id: 'cmd-layer-group', label: 'New Layer Group Folder', category: 'Layer', shortcut: 'Ctrl+G', keywords: 'folder organize group layers', run: addLayerGroup },
      ...ALL_ADJUSTMENT_KINDS.map((kind) => ({
        id: `cmd-adj-${kind}`,
        label: `New Live Adjustment Layer: ${ADJUSTMENT_LABELS[kind]}`,
        category: 'Adjust',
        keywords: `non-destructive adjustment layer live ${kind}`,
        run: () => addAdjustmentLayer(kind),
      })),
      { id: 'cmd-alphalock', label: 'Toggle Layer Alpha Lock', category: 'Artist QoL', shortcut: '/', keywords: 'preserve transparency paint inside silhouette', run: toggleActiveAlphaLock },
      { id: 'cmd-clipmask', label: 'Create / Release Clipping Mask', category: 'Artist QoL', shortcut: 'Alt+Ctrl+G', keywords: 'clip layer mask beneath', run: toggleActiveClippingMask },
      { id: 'cmd-flipview', label: 'Flip Canvas View Horizontally (Non-Destructive)', category: 'Artist QoL', shortcut: 'Shift+H', keywords: 'mirror anatomy check painting', run: () => setViewFlipX((v) => !v) },
      { id: 'cmd-grayscale', label: 'Grayscale Value Check (Artist Proof)', category: 'Artist QoL', shortcut: 'Shift+Y', keywords: 'black white values luminance contrast', run: () => setGrayscaleProof((v) => !v) },
      { id: 'cmd-rot0', label: 'Reset Canvas View Rotation (0°)', category: 'Artist QoL', keywords: 'straighten canvas rotate', run: () => setViewRotationDeg(0) },
      { id: 'cmd-ref-win', label: 'Toggle Floating Artist Reference Window', category: 'Artist QoL', keywords: 'reference image moodboard eyedropper value flip', run: () => setReferenceWindowOpen((v) => !v) },
      { id: 'cmd-timelapse', label: 'Open Time-Lapse Replay & WebM Export', category: 'Artist QoL', keywords: 'video recording process replay speedpaint webm', run: () => setTimelapseOpen(true) },
      { id: 'cmd-select-subject', label: 'Select Subject (Auto Cutout)', category: 'Select', keywords: 'subject foreground isolate auto cutout mask', run: handleSelectSubject },
      { id: 'cmd-remove-bg', label: 'Remove Background (1-Click Layer Mask)', category: 'Select', keywords: 'remove background transparent cutout eraser mask', run: handleRemoveBackground },
      { id: 'cmd-select-layer-px', label: 'Select Active Layer Pixels', category: 'Select', shortcut: 'Ctrl+Click Thumb', keywords: 'alpha channel transparency select layer pixels', run: () => handleSelectLayerPixels() },
      { id: 'cmd-stroke-selection', label: 'Stroke Selection Outline...', category: 'Edit', keywords: 'outline border stroke selection path', run: handleOpenStrokeSelection },
      { id: 'cmd-copy-merged', label: 'Copy Merged (Visible Composite)', category: 'Edit', shortcut: 'Shift+Ctrl+C', keywords: 'copy flattened visible merged clipboard', run: handleCopyMerged },
      { id: 'cmd-toggle-guides', label: 'Show / Hide Ruler Guides', category: 'View', shortcut: 'Ctrl+;', keywords: 'guides cyan snap rulers', run: () => setShowGuides((v) => !v) },
      { id: 'cmd-clear-guides', label: 'Clear All Ruler Guides', category: 'View', keywords: 'remove delete clear guides', run: handleClearGuides },
      { id: 'cmd-refine-edge', label: 'Select & Mask — Refine Selection Edge', category: 'Select', keywords: 'feather expand contract smooth mask cutout', run: () => setRefineEdgeModal({ open: true, mode: 'refine' }) },
      { id: 'cmd-color-range', label: 'Select by Color Range...', category: 'Select', keywords: 'chroma key hue match fuzziness select color', run: () => setRefineEdgeModal({ open: true, mode: 'color-range' }) },
      { id: 'cmd-mask-from-sel', label: 'Create Layer Mask from Selection', category: 'Select', keywords: 'cutout isolate non-destructive mask', run: () => handleCreateMaskFromSelection() },
      { id: 'cmd-trim-transparent', label: 'Trim Transparent Canvas Borders', category: 'Image', keywords: 'autocrop trim edges transparent png', run: handleTrimTransparent },
      ...COMPOSITION_GUIDE_OPTIONS.map((g) => ({
        id: `cmd-guide-${g.id}`,
        label: `Composition Guide: ${g.label}`,
        category: 'View',
        keywords: 'thirds golden ratio spiral diagonal perspective grid guide',
        run: () => {
          setCompositionGuide(g.id);
          showToast(`Composition guide: ${g.label}`);
        },
      })),
      // Workspace & UI Rearrangement
      { id: 'cmd-cycle-wheel', label: 'Cycle Artist Color Wheel (HSV Tri / Box / RYB / Disc)', category: 'Artist QoL', keywords: 'color wheel hue ryb triangle disc harmony', run: () => setColorWheelMode((m) => cycleColorWheelMode(m, 1)) },
      { id: 'cmd-focus-layers', label: 'Toggle Focus Layers Mode (Compact Right Panels)', category: 'Workspace', keywords: 'minimize collapse layers maximize sidebar', run: handleToggleFocusLayers },
      { id: 'cmd-purge-ram', label: 'Purge RAM, Brush & Compositor Caches', category: 'Performance', keywords: 'memory ram free compact speed cache', run: handlePurgeMemoryCaches },
      { id: 'cmd-mobile-mode', label: 'Toggle Mobile Touch Workspace Mode', category: 'Workspace', keywords: 'phone tablet touch mobile photoshop app', run: handleToggleMobileWorkspace },
      { id: 'cmd-reset-ui', label: 'Reset Workspace Layout (1-Click)', category: 'Workspace', keywords: 'restore default panels ui', run: handleResetWorkspaceLayout },
      { id: 'cmd-swap-sides', label: 'Swap Toolbar & Panels (Left ↔ Right)', category: 'Workspace', keywords: 'left handed tablet layout flip ui', run: () => setWorkspaceLayout((w) => swapWorkspaceSides(w)) },
      { id: 'cmd-toggle-float', label: 'Toggle Floating Contextual Taskbar', category: 'Workspace', keywords: 'floating bar taskbar hud', run: () => setWorkspaceLayout((w) => ({ ...w, showFloatingBar: !w.showFloatingBar })) },
      ...WORKSPACE_PRESETS.map((p) => ({
        id: `cmd-ws-${p.id}`,
        label: `Workspace Preset: ${p.name}`,
        category: 'Workspace',
        keywords: p.subtitle,
        run: () => handleSelectWorkspacePreset(p.id),
      })),
      // Universal Export Studio & Direct Formats
      { id: 'cmd-export-modal', label: 'Open Universal Export Studio (18 Formats)', category: 'Export', shortcut: 'Shift+Ctrl+E', keywords: 'save download share apng gif webm spritesheet rig', run: () => setShowExportModal(true) },
      ...EXPORT_FORMAT_META.map((m) => ({
        id: `cmd-exp-${m.id}`,
        label: `Export as .${m.ext.toUpperCase()} (${m.label})`,
        category: 'Export',
        keywords: `${m.category} ${m.description}`,
        run: () => handleExport(m.id, 0.92),
      })),
      // Studio Themes
      ...(
        [
          ['dark', 'Shoal Midnight'],
          ['darkest', 'Abyssal OLED'],
          ['tidal', 'Deep Reef'],
          ['nordic', 'Nordic Frost'],
          ['ember', 'Darkroom Amber'],
          ['forest', 'Evergreen Studio'],
          ['medium', 'Neutral Mid-Gray'],
          ['light', 'Daylight Alabaster'],
          ['obsidian-rose', 'Obsidian Rose'],
          ['porcelain', 'Studio Porcelain'],
        ] as Array<[UITheme, string]>
      ).map(([id, name]) => ({
        id: `cmd-theme-${id}`,
        label: `Theme: ${name}`,
        category: 'Theme',
        keywords: 'color dark light mode appearance',
        run: () => {
          setTheme(id);
          showToast(`Theme switched to ${name}`);
        },
      })),
      { id: 'cmd-paper-surface', label: 'Paper & Canvas Surface Texture Studio...', category: 'Artist QoL', keywords: 'paper watercolor fabriano cold press canvas grain linen', run: () => setShowPaperModal(true) },
      { id: 'cmd-freq-sep', label: 'Frequency Separation (Low Tone + High Detail)', category: 'Retouch', keywords: 'skin retouch frequency separation linear light texture', run: handleRunFrequencySeparation },
      { id: 'cmd-perspective-2pt', label: 'Perspective Grid: 2-Point Horizon', category: 'View', keywords: 'perspective vanishing point horizon architecture', run: () => setPerspectiveGrid((p) => ({ ...p, mode: p.mode === '2-point' ? 'none' : '2-point' })) },
      { id: 'cmd-perspective-1pt', label: 'Perspective Grid: 1-Point Vanishing', category: 'View', keywords: 'perspective vanishing point 1pt', run: () => setPerspectiveGrid((p) => ({ ...p, mode: p.mode === '1-point' ? 'none' : '1-point' })) },
      // Tools
      ...Object.values(TOOL_REGISTRY).map((t) => ({
        id: `cmd-tool-${t.id}`,
        label: t.label,
        category: 'Tool',
        shortcut: t.shortcut,
        run: () => setActiveTool(t.id),
      })),
    ];
    return items;
  }, [
    applyContentAwareFill,
    startFreeTransform,
    stampVisible,
    mergeVisible,
    selection,
    applyPendingCrop,
    addLayerGroup,
    addAdjustmentLayer,
    toggleActiveAlphaLock,
    toggleActiveClippingMask,
    handleToggleFocusLayers,
    handlePurgeMemoryCaches,
    handleToggleMobileWorkspace,
    handleResetWorkspaceLayout,
    handleSelectWorkspacePreset,
    handleExport,
    handleCreateMaskFromSelection,
    handleSelectSubject,
    handleRemoveBackground,
    handleSelectLayerPixels,
    handleOpenStrokeSelection,
    handleCopyMerged,
    handleClearGuides,
    handleTrimTransparent,
    applyQuickFilter,
    handleDuplicateDocument,
    rotateCanvasByAngle,
    handleSelectGrowOrSimilar,
    handleQuickExportPng,
    handleExportVisibleLayersPng,
    handleDeleteHiddenLayers,
    activeTabId,
    handlePopOutDocTab,
    handleConsolidateAllTabs,
    handleToggleQuickMask,
    handleSaveSelection,
    handleToggleBeforeAfter,
    handleCopyLayerStyle,
    handlePasteLayerStyle,
    handleMakeSelectionFromPath,
    handleStrokePathWithBrush,
    handleRunFrequencySeparation,
    handleAutoWhiteBalance,
    handleSelectLuminosity,
    handleOpenDocStats,
    handleCopyFlattenedClipboard,
    handleCenterActiveLayer,
    handleCycleLayerColorTag,
    handleInvertActiveLayerMask,
    handleUnlockAllLayers,
    handleAutoCropWhiteMargins,
    handleExtractDominantPalette,
    handleDefringeActiveLayer,
    handleLayerLuminanceToMask,
    handleTrimLayerToContent,
    handleBatchRenameLayers,
    handleReverseLayerOrder,
    handleConvertToSmartObject,
    handleOpenLayerStyles,
    showToast,
  ]);

  // Procreate Layer Actions (Select Contents, Fill Layer, Invert Layer) + Single-Reference Enforcement
  const handleSelectLayerContents = useCallback(
    (layerId: string) => {
      const target = layersRef.current.find((l) => l.id === layerId);
      if (!target || target.type !== 'raster') {
        showToast('Select Contents requires a raster layer');
        return;
      }
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        showToast('Unable to read layer pixels');
        return;
      }
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      const bounds = findOpaqueContentBounds(img.data, target.canvas.width, target.canvas.height);
      if (!bounds) {
        showToast('Layer has no opaque pixels to select');
        return;
      }
      setSelection({
        type: 'rect',
        x: Math.max(0, Math.round(target.x + bounds.minX)),
        y: Math.max(0, Math.round(target.y + bounds.minY)),
        width: Math.max(1, Math.round(bounds.maxX - bounds.minX + 1)),
        height: Math.max(1, Math.round(bounds.maxY - bounds.minY + 1)),
      });
      showToast(`Selected contents of "${target.name}"`);
    },
    [showToast],
  );

  const handleFillSpecificLayer = useCallback(
    (layerId: string) => {
      const target = layersRef.current.find((l) => l.id === layerId);
      if (!target || target.type !== 'raster' || target.locked) {
        showToast('Fill Layer requires an unlocked raster layer');
        return;
      }
      const ctx = target.canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      if (target.alphaLock) ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = fgColor;
      ctx.fillRect(0, 0, target.canvas.width, target.canvas.height);
      ctx.restore();
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      layersRef.current = next;
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setCloudSynced(false);
      pushHistory(`Fill Layer (${target.name})`, next, docWidth, docHeight, target.id, [target.id]);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('layer:pixel-delta', {
          layerId: target.id,
          isMask: false,
          x: 0,
          y: 0,
          width: target.canvas.width,
          height: target.canvas.height,
          dataUrl: target.canvas.toDataURL('image/png'),
        });
      }
      showToast(`Filled "${target.name}" with ${fgColor.toUpperCase()}`);
    },
    [fgColor, docWidth, docHeight, pushHistory, workspaceMode, collab, showToast],
  );

  const handleInvertSpecificLayer = useCallback(
    (layerId: string) => {
      const target = layersRef.current.find((l) => l.id === layerId);
      if (!target || target.type !== 'raster' || target.locked) {
        showToast('Invert Layer requires an unlocked raster layer');
        return;
      }
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      applyInvert(img.data);
      ctx.putImageData(img, 0, 0);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      layersRef.current = next;
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setCloudSynced(false);
      pushHistory(`Invert Layer (${target.name})`, next, docWidth, docHeight, target.id, [target.id]);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('layer:pixel-delta', {
          layerId: target.id,
          isMask: false,
          x: 0,
          y: 0,
          width: target.canvas.width,
          height: target.canvas.height,
          dataUrl: target.canvas.toDataURL('image/png'),
        });
      }
      showToast(`Inverted colors on "${target.name}"`);
    },
    [docWidth, docHeight, pushHistory, workspaceMode, collab, showToast],
  );

  const handleProcreateUpdateLayer = useCallback(
    (id: string, patch: Partial<Layer>) => {
      if (patch.isReference) {
        for (const l of layersRef.current) {
          if (l.id !== id && l.isReference) {
            updateLayer(l.id, { isReference: false }, false);
          }
        }
      }
      updateLayer(id, patch, true);
    },
    [updateLayer],
  );

  // Live Studio Executor for Owner-Isolated MCP Server (full tools + virtual cursor)
  const mcpStateRef = useRef({
    activeTool,
    fgColor,
    bgColor,
    brush,
    symmetry,
    docWidth,
    docHeight,
    dpi,
    activeLayerId,
    canvasBgColor,
    canvasBgVisible,
    colorDropThreshold,
  });
  mcpStateRef.current = {
    activeTool,
    fgColor,
    bgColor,
    brush,
    symmetry,
    docWidth,
    docHeight,
    dpi,
    activeLayerId,
    canvasBgColor,
    canvasBgVisible,
    colorDropThreshold,
  };

  const executeMcpCommand = useCallback(
    async (
      cmd: McpBridgeCommand,
      setVirtualCursor: (
        updater: McpVirtualCursorState | ((prev: McpVirtualCursorState) => McpVirtualCursorState),
      ) => void,
    ): Promise<McpBridgeResult> => {
      const args = cmd.args || {};
      const st = mcpStateRef.current;

      const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

      const ensureActiveRasterLayer = (): Layer => {
        const cur = layersRef.current.find((l) => l.id === mcpStateRef.current.activeLayerId);
        if (cur && cur.type === 'raster' && !cur.locked) return cur;
        const fallback = layersRef.current.find((l) => l.type === 'raster' && !l.locked);
        if (fallback) {
          setActiveLayerId(fallback.id);
          return fallback;
        }
        const ownerMeta = getCurrentOwnerMeta();
        const fresh: Layer = {
          id: uid('lyr_mcp'),
          name: 'MCP Layer',
          type: 'raster',
          visible: true,
          locked: false,
          opacity: 100,
          fillOpacity: 100,
          blendMode: 'normal',
          x: 0,
          y: 0,
          width: st.docWidth,
          height: st.docHeight,
          canvas: createOffscreenCanvas(st.docWidth, st.docHeight),
          maskEnabled: false,
          effects: createDefaultLayerEffects(),
          ...ownerMeta,
        };
        const next = [fresh, ...layersRef.current];
        layersRef.current = next;
        setLayers(next);
        setActiveLayerId(fresh.id);
        broadcastLayerUpsert(fresh, 0);
        return fresh;
      };

      const commitRasterLayer = (target: Layer, historyLabel: string) => {
        const thumb = generateLayerThumbnail(target, st.docWidth, st.docHeight);
        target.thumbnail = thumb;
        const next = layersRef.current.map((l) => (l.id === target.id ? { ...target, thumbnail: thumb } : l));
        layersRef.current = next;
        setLayers(next);
        setCompositeTrigger((c) => c + 1);
        setCloudSynced(false);
        pushHistory(historyLabel, next, st.docWidth, st.docHeight, target.id, [target.id]);
        if (workspaceMode === 'shared') {
          collab.broadcastEvent('layer:pixel-delta', {
            layerId: target.id,
            isMask: false,
            x: 0,
            y: 0,
            width: target.canvas.width,
            height: target.canvas.height,
            dataUrl: target.canvas.toDataURL('image/png'),
          });
        }
      };

      switch (cmd.tool) {
        case 'get_canvas_state': {
          const summary = {
            document: {
              name: docName,
              width: st.docWidth,
              height: st.docHeight,
              dpi: st.dpi,
              backgroundColor: st.canvasBgColor,
              backgroundVisible: st.canvasBgVisible,
            },
            activeTool: st.activeTool,
            fgColor: st.fgColor,
            bgColor: st.bgColor,
            symmetry: st.symmetry,
            colorDropThreshold: st.colorDropThreshold,
            activeLayerId: st.activeLayerId,
            brush: {
              size: st.brush.size,
              opacity: st.brush.opacity,
              flow: st.brush.flow,
              hardness: st.brush.hardness,
              smoothing: st.brush.smoothing,
              streamline: st.brush.streamline ?? 0,
              motionFiltering: st.brush.motionFiltering ?? 0,
              tipShape: st.brush.tipShape,
            },
            layers: layersRef.current.map((l, index) => ({
              index,
              id: l.id,
              name: l.name,
              type: l.type,
              visible: l.visible,
              locked: l.locked,
              opacity: l.opacity,
              blendMode: l.blendMode,
              alphaLock: Boolean(l.alphaLock),
              clippingMask: Boolean(l.clippingMask),
              isReference: Boolean(l.isReference),
              drawingAssisted: Boolean(l.drawingAssisted),
            })),
          };
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Canvas ${st.docWidth}x${st.docHeight}px (${layersRef.current.length} layers, tool: ${st.activeTool})`,
            data: summary,
          };
        }

        case 'cursor_move': {
          const x = Math.max(0, Math.min(st.docWidth, Number(args.x ?? 0)));
          const y = Math.max(0, Math.min(st.docHeight, Number(args.y ?? 0)));
          const pressed = Boolean(args.pressed);
          const label = typeof args.label === 'string' && args.label.trim() ? args.label.trim().slice(0, 32) : 'MCP Pilot';
          const durationMs = Math.max(0, Math.min(800, Number(args.durationMs ?? 120)));
          if (durationMs > 20) {
            let startX = x;
            let startY = y;
            setVirtualCursor((prev) => {
              if (prev.visible) {
                startX = prev.x;
                startY = prev.y;
              }
              return {
                ...prev,
                visible: true,
                label,
                tool: st.activeTool,
                color: st.fgColor,
                brushSize: st.brush.size,
                pressed,
                updatedAt: Date.now(),
              };
            });
            const steps = Math.max(2, Math.min(10, Math.round(durationMs / 24)));
            for (let i = 1; i <= steps; i++) {
              const t = i / steps;
              const ease = t * (2 - t);
              setVirtualCursor((prev) => ({
                ...prev,
                visible: true,
                x: startX + (x - startX) * ease,
                y: startY + (y - startY) * ease,
                pressed,
                label,
                tool: st.activeTool,
                color: st.fgColor,
                brushSize: st.brush.size,
                updatedAt: Date.now(),
              }));
              await sleep(Math.round(durationMs / steps));
            }
          } else {
            setVirtualCursor((prev) => ({
              ...prev,
              visible: true,
              x,
              y,
              pressed,
              label,
              tool: st.activeTool,
              color: st.fgColor,
              brushSize: st.brush.size,
              updatedAt: Date.now(),
            }));
          }
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Moved MCP cursor to (${Math.round(x)}, ${Math.round(y)})`,
            data: { x, y, pressed, label },
          };
        }

        case 'cursor_hide': {
          setVirtualCursor((prev) => ({ ...prev, visible: false, pressed: false, updatedAt: Date.now() }));
          return {
            requestId: cmd.requestId,
            ok: true,
            text: 'Hid MCP virtual cursor',
          };
        }

        case 'select_tool': {
          const tool = String(args.tool || '').trim() as ToolId;
          if (!tool) {
            return { requestId: cmd.requestId, ok: false, error: 'Missing required "tool" argument.' };
          }
          setActiveTool(tool);
          setVirtualCursor((prev) => ({ ...prev, tool, updatedAt: Date.now() }));
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Switched tool to ${tool}`,
            data: { tool },
          };
        }

        case 'set_color': {
          const fg = typeof args.fgColor === 'string' && /^#[0-9a-f]{6}$/i.test(args.fgColor) ? args.fgColor : null;
          const bg = typeof args.bgColor === 'string' && /^#[0-9a-f]{6}$/i.test(args.bgColor) ? args.bgColor : null;
          if (!fg && !bg) {
            return { requestId: cmd.requestId, ok: false, error: 'Provide valid #RRGGBB fgColor and/or bgColor.' };
          }
          if (fg) setFgColor(fg);
          if (bg) setBgColor(bg);
          if (fg) {
            setVirtualCursor((prev) => ({ ...prev, color: fg, updatedAt: Date.now() }));
          }
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Updated color ${fg ? `FG ${fg}` : ''} ${bg ? `BG ${bg}` : ''}`.trim(),
            data: { fgColor: fg ?? st.fgColor, bgColor: bg ?? st.bgColor },
          };
        }

        case 'set_brush': {
          let nextBrush: BrushSettings = { ...st.brush };
          const presetId = typeof args.presetId === 'string' ? args.presetId.trim() : '';
          let loadedPresetName: string | null = null;
          if (presetId) {
            const preset = BRUSH_PRESETS.find((p) => p.id === presetId);
            if (!preset) {
              return { requestId: cmd.requestId, ok: false, error: `Unknown brush presetId "${presetId}".` };
            }
            nextBrush = createDefaultBrushSettings(preset.settings);
            loadedPresetName = preset.name;
          }
          if (typeof args.size === 'number') nextBrush.size = Math.max(1, Math.min(500, args.size));
          if (typeof args.opacity === 'number') nextBrush.opacity = Math.max(1, Math.min(100, args.opacity));
          if (typeof args.flow === 'number') nextBrush.flow = Math.max(1, Math.min(100, args.flow));
          if (typeof args.hardness === 'number') nextBrush.hardness = Math.max(0, Math.min(100, args.hardness));
          if (typeof args.smoothing === 'number') {
            const sm = Math.max(0, Math.min(100, args.smoothing));
            nextBrush.smoothing = sm;
            nextBrush.streamline = sm;
          }
          if (typeof args.taperStart === 'number') nextBrush.taperStart = Math.max(0, Math.min(100, args.taperStart));
          if (typeof args.taperEnd === 'number') nextBrush.taperEnd = Math.max(0, Math.min(100, args.taperEnd));
          if (typeof args.wetness === 'number') nextBrush.wetness = Math.max(0, Math.min(100, args.wetness));
          if (typeof args.scatter === 'number') nextBrush.scatter = Math.max(0, Math.min(100, args.scatter));
          setBrush(nextBrush);
          setVirtualCursor((prev) => ({ ...prev, brushSize: nextBrush.size, updatedAt: Date.now() }));
          return {
            requestId: cmd.requestId,
            ok: true,
            text: loadedPresetName
              ? `Loaded brush "${loadedPresetName}" (${Math.round(nextBrush.size)}px)`
              : `Configured brush (${Math.round(nextBrush.size)}px, ${Math.round(nextBrush.opacity)}% opacity)`,
            data: { presetName: loadedPresetName, size: nextBrush.size, opacity: nextBrush.opacity },
          };
        }

        case 'draw_stroke': {
          const rawPts = Array.isArray(args.points) ? args.points : [];
          const pts = rawPts
            .map((p) => {
              const obj = p as Record<string, unknown>;
              return {
                x: Number(obj?.x),
                y: Number(obj?.y),
                pressure: typeof obj?.pressure === 'number' ? Math.max(0.05, Math.min(1, obj.pressure)) : 1,
              };
            })
            .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
          if (pts.length === 0) {
            return { requestId: cmd.requestId, ok: false, error: 'draw_stroke requires at least one valid {x, y} point.' };
          }
          const target = ensureActiveRasterLayer();
          const ctx = target.canvas.getContext('2d');
          if (!ctx) return { requestId: cmd.requestId, ok: false, error: 'Canvas 2D context unavailable.' };

          const strokeMode =
            args.mode === 'eraser' || args.mode === 'pencil' || args.mode === 'smudge' ? args.mode : 'brush';
          const strokeColor =
            typeof args.color === 'string' && /^#[0-9a-f]{6}$/i.test(args.color) ? args.color : st.fgColor;
          const strokeBrush: BrushSettings = {
            ...st.brush,
            ...(typeof args.size === 'number' ? { size: Math.max(1, Math.min(500, args.size)) } : {}),
            ...(typeof args.opacity === 'number' ? { opacity: Math.max(1, Math.min(100, args.opacity)) } : {}),
          };
          const label = typeof args.label === 'string' && args.label.trim() ? args.label.trim() : `MCP ${strokeMode} stroke`;
          const stepDelayMs = Math.max(0, Math.min(60, Number(args.stepDelayMs ?? 12)));

          ctx.save();
          if (target.alphaLock && strokeMode !== 'eraser') {
            ctx.globalCompositeOperation = 'source-atop';
          }
          const p0 = { x: pts[0].x - target.x, y: pts[0].y - target.y };
          setVirtualCursor({
            visible: true,
            x: pts[0].x,
            y: pts[0].y,
            pressed: true,
            tool: strokeMode,
            color: strokeColor,
            brushSize: strokeBrush.size,
            label,
            updatedAt: Date.now(),
          });
          drawBrushDab(ctx, {
            x: p0.x,
            y: p0.y,
            color: strokeColor,
            bgColor: st.bgColor,
            brush: strokeBrush,
            mode: strokeMode,
            pressure: pts[0].pressure,
            alphaLock: Boolean(target.alphaLock),
            sampleCanvas: displayCanvasRef.current,
          });
          for (let i = 1; i < pts.length; i++) {
            const from = { x: pts[i - 1].x - target.x, y: pts[i - 1].y - target.y };
            const to = { x: pts[i].x - target.x, y: pts[i].y - target.y };
            drawBrushSegment(ctx, from, to, strokeColor, strokeBrush, strokeMode, pts[i - 1].pressure, pts[i].pressure, displayCanvasRef.current, {
              bgColor: st.bgColor,
              alphaLock: Boolean(target.alphaLock),
            });
            setVirtualCursor((prev) => ({
              ...prev,
              visible: true,
              x: pts[i].x,
              y: pts[i].y,
              pressed: true,
              tool: strokeMode,
              color: strokeColor,
              brushSize: strokeBrush.size,
              label,
              updatedAt: Date.now(),
            }));
            if (stepDelayMs > 0 && (i % 2 === 0 || i === pts.length - 1)) {
              setCompositeTrigger((c) => c + 1);
              await sleep(stepDelayMs);
            }
          }
          ctx.restore();
          setVirtualCursor((prev) => ({ ...prev, pressed: false, updatedAt: Date.now() }));
          commitRasterLayer(target, label);
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Painted ${pts.length}-point ${strokeMode} stroke on "${target.name}"`,
            data: { layerId: target.id, pointCount: pts.length, mode: strokeMode },
          };
        }

        case 'draw_shape': {
          const kind = String(args.kind || '');
          const target = ensureActiveRasterLayer();
          const ctx = target.canvas.getContext('2d');
          if (!ctx) return { requestId: cmd.requestId, ok: false, error: 'Canvas 2D context unavailable.' };

          const fillColor = typeof args.fillColor === 'string' ? args.fillColor : '';
          const fillColor2 = typeof args.fillColor2 === 'string' ? args.fillColor2 : '';
          const strokeColor = typeof args.strokeColor === 'string' ? args.strokeColor : '';
          const strokeWidth = Math.max(0, Math.min(200, Number(args.strokeWidth ?? (strokeColor ? 4 : 0))));
          const opacity = Math.max(0.05, Math.min(1, Number(args.opacity ?? 1)));
          const label = typeof args.label === 'string' && args.label.trim() ? args.label.trim() : `MCP ${kind}`;

          const cx = Number(args.x ?? st.docWidth / 2);
          const cy = Number(args.y ?? st.docHeight / 2);
          setVirtualCursor({
            visible: true,
            x: cx,
            y: cy,
            pressed: true,
            tool: `shape-${kind}`,
            color: fillColor || strokeColor || st.fgColor,
            brushSize: Math.max(14, strokeWidth * 2),
            label,
            updatedAt: Date.now(),
          });

          ctx.save();
          ctx.globalAlpha = opacity;
          if (target.alphaLock) ctx.globalCompositeOperation = 'source-atop';
          ctx.translate(-target.x, -target.y);

          const applyFillAndStroke = (
            gx0: number,
            gy0: number,
            gx1: number,
            gy1: number,
            path2d?: Path2D,
          ) => {
            if (fillColor) {
              if (fillColor2) {
                const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
                grad.addColorStop(0, fillColor);
                grad.addColorStop(1, fillColor2);
                ctx.fillStyle = grad;
              } else {
                ctx.fillStyle = fillColor;
              }
              if (path2d) ctx.fill(path2d);
              else ctx.fill();
            }
            if (strokeColor && strokeWidth > 0) {
              ctx.strokeStyle = strokeColor;
              ctx.lineWidth = strokeWidth;
              ctx.lineCap = 'round';
              ctx.lineJoin = 'round';
              if (path2d) ctx.stroke(path2d);
              else ctx.stroke();
            }
          };

          if (kind === 'circle') {
            const r = Math.max(1, Number(args.r ?? 40));
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            applyFillAndStroke(cx, cy - r, cx, cy + r);
          } else if (kind === 'ellipse') {
            const rx = Math.max(1, Number(args.rx ?? 60));
            const ry = Math.max(1, Number(args.ry ?? 40));
            const rot = ((Number(args.rotationDeg ?? 0) || 0) * Math.PI) / 180;
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
            applyFillAndStroke(cx, cy - ry, cx, cy + ry);
          } else if (kind === 'rect') {
            const w = Math.max(1, Number(args.width ?? 120));
            const h = Math.max(1, Number(args.height ?? 80));
            const cr = Math.max(0, Math.min(Math.min(w, h) / 2, Number(args.cornerRadius ?? 0)));
            const rot = ((Number(args.rotationDeg ?? 0) || 0) * Math.PI) / 180;
            ctx.save();
            ctx.translate(cx + w / 2, cy + h / 2);
            if (rot) ctx.rotate(rot);
            ctx.beginPath();
            if (cr > 0 && typeof ctx.roundRect === 'function') {
              ctx.roundRect(-w / 2, -h / 2, w, h, cr);
            } else {
              ctx.rect(-w / 2, -h / 2, w, h);
            }
            applyFillAndStroke(0, -h / 2, 0, h / 2);
            ctx.restore();
          } else if (kind === 'polygon') {
            const polyPts = Array.isArray(args.points)
              ? (args.points as Array<{ x: number; y: number }>).filter(
                  (p) => Number.isFinite(Number(p?.x)) && Number.isFinite(Number(p?.y)),
                )
              : [];
            if (polyPts.length < 2) {
              ctx.restore();
              return { requestId: cmd.requestId, ok: false, error: 'polygon requires at least 2 points.' };
            }
            let minY = polyPts[0].y;
            let maxY = polyPts[0].y;
            ctx.beginPath();
            ctx.moveTo(polyPts[0].x, polyPts[0].y);
            for (let i = 1; i < polyPts.length; i++) {
              ctx.lineTo(polyPts[i].x, polyPts[i].y);
              if (polyPts[i].y < minY) minY = polyPts[i].y;
              if (polyPts[i].y > maxY) maxY = polyPts[i].y;
            }
            ctx.closePath();
            applyFillAndStroke(polyPts[0].x, minY, polyPts[0].x, maxY);
          } else if (kind === 'path' && typeof args.pathData === 'string' && args.pathData.trim()) {
            const p2d = new Path2D(args.pathData.trim());
            applyFillAndStroke(0, 0, 0, st.docHeight, p2d);
          } else {
            ctx.restore();
            return { requestId: cmd.requestId, ok: false, error: `Unsupported shape kind "${kind}".` };
          }
          ctx.restore();
          setVirtualCursor((prev) => ({ ...prev, pressed: false, updatedAt: Date.now() }));
          commitRasterLayer(target, label);
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Drew ${kind} (${label}) on "${target.name}"`,
            data: { layerId: target.id, kind },
          };
        }

        case 'flood_fill': {
          const x = Math.round(Number(args.x ?? 0));
          const y = Math.round(Number(args.y ?? 0));
          const hex = typeof args.color === 'string' && /^#[0-9a-f]{6}$/i.test(args.color) ? args.color : st.fgColor;
          const threshold = Math.max(0, Math.min(100, Number(args.threshold ?? st.colorDropThreshold)));
          const target = ensureActiveRasterLayer();
          const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return { requestId: cmd.requestId, ok: false, error: 'Canvas 2D context unavailable.' };
          const lx = Math.round(x - target.x);
          const ly = Math.round(y - target.y);
          if (lx < 0 || ly < 0 || lx >= target.canvas.width || ly >= target.canvas.height) {
            return { requestId: cmd.requestId, ok: false, error: 'Fill point is outside the layer bounds.' };
          }
          setVirtualCursor({
            visible: true,
            x,
            y,
            pressed: true,
            tool: 'bucket',
            color: hex,
            brushSize: 24,
            label: `ColorDrop ${hex.toUpperCase()}`,
            updatedAt: Date.now(),
          });
          const rgb = hexToRgb(hex);
          const refLayer = layersRef.current.find(
            (l) => l.isReference && l.visible && l.type === 'raster' && l.id !== target.id,
          );
          let filledCount = 0;
          if (refLayer) {
            const refCtx = refLayer.canvas.getContext('2d', { willReadFrequently: true });
            if (refCtx) {
              const rw = refLayer.canvas.width;
              const rh = refLayer.canvas.height;
              const rx = Math.round(x - refLayer.x);
              const ry = Math.round(y - refLayer.y);
              if (rx >= 0 && ry >= 0 && rx < rw && ry < rh) {
                const refImg = refCtx.getImageData(0, 0, rw, rh);
                const seedIdx = (ry * rw + rx) * 4;
                const sentinel = {
                  r: refImg.data[seedIdx] ^ 0x80,
                  g: refImg.data[seedIdx + 1] ^ 0x80,
                  b: refImg.data[seedIdx + 2] ^ 0x40,
                  a: refImg.data[seedIdx + 3] === 255 ? 254 : 255,
                };
                const maskCopy = new Uint8ClampedArray(refImg.data);
                const res = floodFillPixels(maskCopy, rw, rh, rx, ry, sentinel, threshold);
                filledCount = res.filledCount;
                if (filledCount > 0) {
                  const targetImg = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
                  const td = targetImg.data;
                  const tw = target.canvas.width;
                  const th = target.canvas.height;
                  const ox = Math.round(refLayer.x - target.x);
                  const oy = Math.round(refLayer.y - target.y);
                  for (let yy = 0; yy < rh; yy++) {
                    const ty = yy + oy;
                    if (ty < 0 || ty >= th) continue;
                    for (let xx = 0; xx < rw; xx++) {
                      const tx = xx + ox;
                      if (tx < 0 || tx >= tw) continue;
                      const si = (yy * rw + xx) * 4;
                      if (
                        maskCopy[si] !== refImg.data[si] ||
                        maskCopy[si + 1] !== refImg.data[si + 1] ||
                        maskCopy[si + 2] !== refImg.data[si + 2] ||
                        maskCopy[si + 3] !== refImg.data[si + 3]
                      ) {
                        const di = (ty * tw + tx) * 4;
                        td[di] = rgb.r;
                        td[di + 1] = rgb.g;
                        td[di + 2] = rgb.b;
                        td[di + 3] = 255;
                      }
                    }
                  }
                  ctx.putImageData(targetImg, 0, 0);
                }
              }
            }
          } else {
            const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
            const res = floodFillPixels(
              img.data,
              target.canvas.width,
              target.canvas.height,
              lx,
              ly,
              { r: rgb.r, g: rgb.g, b: rgb.b, a: 255 },
              threshold,
            );
            filledCount = res.filledCount;
            ctx.putImageData(img, 0, 0);
          }
          setVirtualCursor((prev) => ({ ...prev, pressed: false, updatedAt: Date.now() }));
          commitRasterLayer(target, refLayer ? 'MCP ColorDrop (Reference)' : 'MCP ColorDrop Fill');
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Filled ${filledCount} pixels at (${x}, ${y}) with ${hex.toUpperCase()}`,
            data: { layerId: target.id, filledCount, usedReference: Boolean(refLayer) },
          };
        }

        case 'manage_layer': {
          const action = String(args.action || '');
          const layerId = typeof args.layerId === 'string' && args.layerId ? args.layerId : st.activeLayerId;
          if (action === 'create') {
            const ownerMeta = getCurrentOwnerMeta();
            const fresh: Layer = {
              id: uid('lyr_mcp'),
              name: typeof args.name === 'string' && args.name.trim() ? args.name.trim().slice(0, 48) : `Layer ${layersRef.current.length + 1}`,
              type: 'raster',
              visible: args.visible !== undefined ? Boolean(args.visible) : true,
              locked: Boolean(args.locked),
              opacity: typeof args.opacity === 'number' ? Math.max(0, Math.min(100, args.opacity)) : 100,
              fillOpacity: 100,
              blendMode: (typeof args.blendMode === 'string' ? args.blendMode : 'normal') as Layer['blendMode'],
              alphaLock: Boolean(args.alphaLock),
              clippingMask: Boolean(args.clippingMask),
              isReference: Boolean(args.isReference),
              drawingAssisted: Boolean(args.drawingAssisted),
              x: 0,
              y: 0,
              width: st.docWidth,
              height: st.docHeight,
              canvas: createOffscreenCanvas(st.docWidth, st.docHeight),
              maskEnabled: false,
              effects: createDefaultLayerEffects(),
              ...ownerMeta,
            };
            const base = fresh.isReference
              ? layersRef.current.map((l) => (l.isReference ? { ...l, isReference: false } : l))
              : layersRef.current;
            const next = [fresh, ...base];
            layersRef.current = next;
            setLayers(next);
            setActiveLayerId(fresh.id);
            setEditingMask(false);
            setCompositeTrigger((c) => c + 1);
            pushHistory(`MCP New Layer (${fresh.name})`, next, st.docWidth, st.docHeight, fresh.id, [fresh.id]);
            broadcastLayerUpsert(fresh, 0);
            return {
              requestId: cmd.requestId,
              ok: true,
              text: `Created layer "${fresh.name}"`,
              data: { layerId: fresh.id, name: fresh.name },
            };
          }
          if (action === 'select') {
            const exists = layersRef.current.find((l) => l.id === layerId);
            if (!exists) return { requestId: cmd.requestId, ok: false, error: `Layer "${layerId}" not found.` };
            setActiveLayerId(exists.id);
            setEditingMask(false);
            return { requestId: cmd.requestId, ok: true, text: `Selected layer "${exists.name}"`, data: { layerId: exists.id } };
          }
          if (action === 'update') {
            const exists = layersRef.current.find((l) => l.id === layerId);
            if (!exists) return { requestId: cmd.requestId, ok: false, error: `Layer "${layerId}" not found.` };
            const patch: Partial<Layer> = {};
            if (typeof args.name === 'string') patch.name = args.name.trim().slice(0, 48);
            if (typeof args.visible === 'boolean') patch.visible = args.visible;
            if (typeof args.locked === 'boolean') patch.locked = args.locked;
            if (typeof args.alphaLock === 'boolean') patch.alphaLock = args.alphaLock;
            if (typeof args.clippingMask === 'boolean') patch.clippingMask = args.clippingMask;
            if (typeof args.isReference === 'boolean') patch.isReference = args.isReference;
            if (typeof args.drawingAssisted === 'boolean') patch.drawingAssisted = args.drawingAssisted;
            if (typeof args.opacity === 'number') patch.opacity = Math.max(0, Math.min(100, args.opacity));
            if (typeof args.blendMode === 'string') patch.blendMode = args.blendMode as Layer['blendMode'];
            handleProcreateUpdateLayer(exists.id, patch);
            return { requestId: cmd.requestId, ok: true, text: `Updated layer "${exists.name}"`, data: { layerId: exists.id, patch } };
          }
          if (action === 'duplicate') {
            duplicateActiveLayer();
            return { requestId: cmd.requestId, ok: true, text: 'Duplicated active layer' };
          }
          if (action === 'merge_down') {
            mergeDown();
            return { requestId: cmd.requestId, ok: true, text: 'Merged active layer down' };
          }
          if (action === 'delete') {
            deleteLayer(layerId);
            return { requestId: cmd.requestId, ok: true, text: `Deleted layer ${layerId}` };
          }
          if (action === 'clear') {
            const target = layersRef.current.find((l) => l.id === layerId);
            if (!target || target.type !== 'raster') {
              return { requestId: cmd.requestId, ok: false, error: 'Target layer is not a raster layer.' };
            }
            const ctx = target.canvas.getContext('2d');
            ctx?.clearRect(0, 0, target.canvas.width, target.canvas.height);
            commitRasterLayer(target, `MCP Clear Layer (${target.name})`);
            return { requestId: cmd.requestId, ok: true, text: `Cleared layer "${target.name}"` };
          }
          if (action === 'reorder') {
            const dir = args.direction === 'down' ? 'down' : 'up';
            moveLayerOrder(layerId, dir);
            return { requestId: cmd.requestId, ok: true, text: `Moved layer ${dir}` };
          }
          return { requestId: cmd.requestId, ok: false, error: `Unknown manage_layer action "${action}".` };
        }

        case 'add_text': {
          const text = typeof args.text === 'string' ? args.text.trim() : '';
          if (!text) return { requestId: cmd.requestId, ok: false, error: 'add_text requires non-empty "text".' };
          const x = Math.round(Number(args.x ?? st.docWidth / 2));
          const y = Math.round(Number(args.y ?? st.docHeight / 2));
          const fontSize = Math.max(8, Math.min(320, Number(args.fontSize ?? textOpts.fontSize)));
          const fontFamily = typeof args.fontFamily === 'string' && args.fontFamily.trim() ? args.fontFamily.trim() : textOpts.fontFamily;
          const color = typeof args.color === 'string' && /^#[0-9a-f]{6}$/i.test(args.color) ? args.color : st.fgColor;
          setVirtualCursor({
            visible: true,
            x,
            y,
            pressed: false,
            tool: 'text',
            color,
            brushSize: Math.min(48, fontSize),
            label: `Type "${text.slice(0, 14)}"`,
            updatedAt: Date.now(),
          });
          const ownerMeta = getCurrentOwnerMeta();
          const newLayer: Layer = {
            id: uid('lyr_txt'),
            name: text.slice(0, 22),
            type: 'text',
            visible: true,
            locked: false,
            opacity: 100,
            fillOpacity: 100,
            blendMode: 'normal',
            x: 0,
            y: 0,
            width: st.docWidth,
            height: st.docHeight,
            canvas: createOffscreenCanvas(1, 1),
            maskEnabled: false,
            textData: {
              content: text,
              fontFamily,
              fontSize,
              fontWeight: textOpts.fontWeight,
              fontStyle: textOpts.fontStyle,
              color,
              align: textOpts.align,
              letterSpacing: textOpts.letterSpacing ?? 0,
              lineHeight: textOpts.lineHeight ?? 1.25,
              warpStyle: textOpts.warpStyle,
              warpBend: textOpts.warpBend,
              pathMode: textOpts.pathMode ?? 'none',
              pathRadius: textOpts.pathRadius ?? 160,
              pathOffset: textOpts.pathOffset ?? 0,
              pathFlip: textOpts.pathFlip ?? false,
              strokeColor: textOpts.strokeColor ?? '#000000',
              strokeWidth: textOpts.strokeWidth ?? 0,
              x,
              y,
            },
            effects: createDefaultLayerEffects(),
            ...ownerMeta,
          };
          const next = [newLayer, ...layersRef.current];
          layersRef.current = next;
          setLayers(next);
          setActiveLayerId(newLayer.id);
          setCompositeTrigger((c) => c + 1);
          pushHistory(`MCP Text: ${text.slice(0, 18)}`, next, st.docWidth, st.docHeight, newLayer.id, [newLayer.id]);
          broadcastLayerUpsert(newLayer, 0);
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Added text "${text}" at (${x}, ${y})`,
            data: { layerId: newLayer.id },
          };
        }

        case 'apply_adjustment': {
          const filterType = String(args.filter || '') as FilterDialogType;
          const target = layersRef.current.find((l) => l.id === st.activeLayerId);
          if (!target || target.type !== 'raster' || target.locked) {
            return { requestId: cmd.requestId, ok: false, error: 'Active layer must be an unlocked raster layer.' };
          }
          const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) return { requestId: cmd.requestId, ok: false, error: 'Canvas 2D context unavailable.' };
          const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
          const params: FilterParams = { ...DEFAULT_FILTER_PARAMS };
          if (typeof args.amount === 'number') {
            params.amount = args.amount;
            params.bloomIntensity = args.amount;
            params.glitchSlice = args.amount;
            params.glitchShift = Math.max(1, Math.round(args.amount / 6));
            params.strength = Math.max(1, Math.round(args.amount / 8));
          }
          if (typeof args.radius === 'number') {
            params.radius = args.radius;
            params.cellSize = Math.max(2, args.radius);
          }
          if (typeof args.threshold === 'number') params.bloomThreshold = args.threshold;
          if (typeof args.hue === 'number') params.hue = args.hue;
          if (typeof args.saturation === 'number') params.saturation = args.saturation;
          if (typeof args.brightness === 'number') params.brightness = args.brightness;
          if (typeof args.contrast === 'number') params.contrast = args.contrast;

          const outData = runFilterOnPixels(filterType, img.data, target.canvas.width, target.canvas.height, params);
          ctx.putImageData(new ImageData(new Uint8ClampedArray(outData), target.canvas.width, target.canvas.height), 0, 0);
          commitRasterLayer(target, `MCP Filter: ${filterType}`);
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Applied "${filterType}" to "${target.name}"`,
            data: { layerId: target.id, filter: filterType },
          };
        }

        case 'canvas_action': {
          const action = String(args.action || '');
          if (action === 'undo') {
            handleUndo();
            return { requestId: cmd.requestId, ok: true, text: 'Executed Undo' };
          }
          if (action === 'redo') {
            handleRedo();
            return { requestId: cmd.requestId, ok: true, text: 'Executed Redo' };
          }
          if (action === 'flip_horizontal') {
            flipCanvas('horizontal');
            return { requestId: cmd.requestId, ok: true, text: 'Flipped canvas horizontally' };
          }
          if (action === 'flip_vertical') {
            flipCanvas('vertical');
            return { requestId: cmd.requestId, ok: true, text: 'Flipped canvas vertically' };
          }
          if (action === 'zoom_fit') {
            fitCanvasToViewport(st.docWidth, st.docHeight);
            return { requestId: cmd.requestId, ok: true, text: 'Fitted canvas to viewport' };
          }
          if (action === 'set_symmetry') {
            const rawSym = String(args.symmetry || 'none');
            const mapped: SymmetryMode =
              rawSym === 'radial-6'
                ? 'radial6'
                : rawSym === 'radial-8'
                  ? 'radial8'
                  : (rawSym as SymmetryMode);
            setSymmetry(mapped);
            return { requestId: cmd.requestId, ok: true, text: `Set symmetry to ${mapped}`, data: { symmetry: mapped } };
          }
          if (action === 'set_canvas_background') {
            const bg = String(args.backgroundColor || '').trim();
            if (bg.toLowerCase() === 'transparent') {
              setCanvasBgVisible(false);
              return { requestId: cmd.requestId, ok: true, text: 'Set canvas background to transparent' };
            }
            if (/^#[0-9a-f]{6}$/i.test(bg)) {
              setCanvasBgColor(bg);
              setCanvasBgVisible(true);
              return { requestId: cmd.requestId, ok: true, text: `Set canvas background to ${bg.toUpperCase()}` };
            }
            return { requestId: cmd.requestId, ok: false, error: 'backgroundColor must be #RRGGBB or "transparent".' };
          }
          return { requestId: cmd.requestId, ok: false, error: `Unknown canvas_action "${action}".` };
        }

        case 'capture_canvas_png': {
          const maxDim = Math.max(64, Math.min(1536, Number(args.maxDimension ?? 768)));
          const src = createOffscreenCanvas(st.docWidth, st.docHeight);
          const sctx = src.getContext('2d');
          if (sctx && st.canvasBgVisible) {
            sctx.fillStyle = st.canvasBgColor;
            sctx.fillRect(0, 0, st.docWidth, st.docHeight);
          }
          const comp = createOffscreenCanvas(st.docWidth, st.docHeight);
          compositeDocument(
            comp,
            layersRef.current,
            st.docWidth,
            st.docHeight,
            undefined,
            undefined,
            null,
            null,
            'none',
            undefined,
            null,
            hiddenOwnerIdSet,
          );
          sctx?.drawImage(comp, 0, 0);

          const scale = Math.min(1, maxDim / Math.max(st.docWidth, st.docHeight));
          const w = Math.max(16, Math.round(st.docWidth * scale));
          const h = Math.max(16, Math.round(st.docHeight * scale));
          const out = createOffscreenCanvas(w, h);
          const octx = out.getContext('2d');
          if (!octx) return { requestId: cmd.requestId, ok: false, error: 'Could not encode canvas PNG.' };
          octx.drawImage(src, 0, 0, w, h);
          const dataUrl = out.toDataURL('image/png');
          const imageBase64 = dataUrl.replace(/^data:image\/png;base64,/, '');
          return {
            requestId: cmd.requestId,
            ok: true,
            text: `Captured composited canvas (${w}x${h} PNG)`,
            imageBase64,
            mimeType: 'image/png',
            data: { width: w, height: h },
          };
        }

        default:
          return {
            requestId: cmd.requestId,
            ok: false,
            error: `Unhandled MCP tool "${cmd.tool}".`,
          };
      }
    },
    [
      docName,
      getCurrentOwnerMeta,
      broadcastLayerUpsert,
      pushHistory,
      workspaceMode,
      collab,
      handleProcreateUpdateLayer,
      duplicateActiveLayer,
      mergeDown,
      deleteLayer,
      moveLayerOrder,
      textOpts,
      handleUndo,
      handleRedo,
      flipCanvas,
      fitCanvasToViewport,
      hiddenOwnerIdSet,
      setFgColor,
    ],
  );

  const mcp = useMcpBridge({ onExecuteCommand: executeMcpCommand });

  const menuHandlers: MenuActionHandlers = {
    onNewDocument: () => setShowNewDocModal(true),
    onOpenFile: () => fileInputRef.current?.click(),
    onPlaceFileAsLayer: () => placeLayerInputRef.current?.click(),
    onSaveCloud: () => handleSaveCloud(),
    onSaveOffline: () => handleSaveOffline(),
    onExportPsd: () => handleExport('psd'),
    onExportShoal: () => handleExport('shoal'),
    onQuickExportPng: handleQuickExportPng,
    onExportVisibleLayersPng: () => void handleExportVisibleLayersPng(),
    onCloseActiveTab: () => activeTabId && handleCloseDocTab(activeTabId),
    onOpenExportModal: () => setShowExportModal(true),
    onOpenCloudModal: () => {
      refreshOfflineList();
      if (authToken) fetchCloudProjects(authToken);
      setShowCloudModal(true);
    },
    onOpenCommandPalette: () => setShowCommandPalette(true),
    onUndo: handleUndo,
    onRedo: handleRedo,
    onCopy: handleCopy,
    onCut: handleCut,
    onPaste: handlePaste,
    onFreeTransform: startFreeTransform,
    onClearLayer: clearSelectionOrLayer,
    onFillForeground: () => fillSelectionOrLayer(fgColor, 'Fill Foreground'),
    onFillBackground: () => fillSelectionOrLayer(bgColor, 'Fill Background'),
    onContentAwareFill: applyContentAwareFill,
    onOpenShortcuts: () => {
      setShortcutsInitialTab('shortcuts');
      setShowShortcutsModal(true);
    },
    onOpenCustomizeToolbar: () => {
      setShortcutsInitialTab('toolbar');
      setShowShortcutsModal(true);
    },
    onOpenPreferences: () => setShowPrefsModal(true),
    onOpenMcpSettings: () => setShowMcpSettingsModal(true),
    onOpenCameraRaw: () => setShowCameraRawModal(true),
    onOpenCurves: () => setShowCurvesModal(true),
    onOpenLiquify: () => setShowLiquifyModal(true),
    onOpenImageSize: () => setResizeModalMode('image'),
    onOpenCanvasSize: () => setResizeModalMode('canvas'),
    onCropToSelection: () => {
      if (!selection) {
        showToast('Make a selection first to crop canvas to selection');
        return;
      }
      applyPendingCrop({
        x: Math.round(selection.x),
        y: Math.round(selection.y),
        width: Math.round(selection.width),
        height: Math.round(selection.height),
      });
    },
    onOpenFilter: (type) => setActiveFilterModal(type),
    onQuickFilter: applyQuickFilter,
    onOpenMatchColor: () => setShowMatchColorModal(true),
    onDuplicateDocument: handleDuplicateDocument,
    onFlipCanvas: flipCanvas,
    onRotateCanvas90: rotateCanvas90,
    onRotateCanvasCCW: () => rotateCanvasByAngle('ccw90'),
    onRotateCanvas180: () => rotateCanvasByAngle('180'),
    onAddLayer: addRasterLayer,
    onAddVectorLayer: addVectorLayer,
    onAddTextLayer: () => createAndEditTextLayer('Type here'),
    onAddOrToggleMask: () => addOrToggleLayerMask(activeLayerId),
    onToggleAlphaLock: toggleActiveAlphaLock,
    onTogglePositionLock: toggleActivePositionLock,
    onToggleClippingMask: toggleActiveClippingMask,
    onSoloActiveLayer: () => handleSoloLayer(activeLayerId),
    onDeleteHiddenLayers: handleDeleteHiddenLayers,
    onRasterizeLayer: () => rasterizeLayer(activeLayerId),
    onDuplicateLayer: duplicateActiveLayer,
    onDeleteLayer: () => deleteLayer(activeLayerId),
    onMergeDown: mergeDown,
    onMergeVisible: mergeVisible,
    onStampVisible: stampVisible,
    onFlattenImage: flattenImage,
    onOpenVectorTrace: () => setShowVectorTraceModal(true),
    onLoadTracingRef: () => refInputRef.current?.click(),
    onSelectAll: () => setSelection({ type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight }),
    onDeselect: () => setSelection(null),
    onInvertSelection: () => {
      setSelection((s) =>
        s
          ? { ...s, inverted: !s.inverted }
          : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight },
      );
      showToast('Inverted selection');
    },
    onOpenSelectModify: (op = 'expand') => setSelectModifyModal({ open: true, op }),
    onSelectGrow: () => handleSelectGrowOrSimilar('grow'),
    onSelectSimilar: () => handleSelectGrowOrSimilar('similar'),
    onZoomIn: () => setZoom((z) => Math.min(8, Number((z * 1.2).toFixed(2)))),
    onZoomOut: () => setZoom((z) => Math.max(0.1, Number((z / 1.2).toFixed(2)))),
    onZoomFit: () => fitCanvasToViewport(docWidth, docHeight),
    onZoom100: () => {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    },
    onToggleRulers: () => setShowRulers((v) => !v),
    onToggleGrid: () => setShowGrid((v) => !v),
    onOpenNewGuideLayout: () => setShowGuideLayoutModal(true),
    onToggleLockGuides: () =>
      setLockGuides((v) => {
        showToast(!v ? 'Guides locked' : 'Guides unlocked');
        return !v;
      }),
    onToggleSnapToGuides: () =>
      setSnapToGuides((v) => {
        showToast(!v ? 'Snap to Guides ON' : 'Snap to Guides OFF');
        return !v;
      }),
    onToggleViewFlip: () => setViewFlipX((v) => !v),
    onToggleGrayscaleProof: () => setGrayscaleProof((v) => !v),
    onResetViewRotation: () => setViewRotationDeg(0),
    onChangeCursorStyle: (style) => {
      setCursorStyle(style);
      const label = CURSOR_STYLE_OPTIONS.find((o) => o.id === style)?.label || style;
      showToast(`Cursor style: ${label}`);
    },
    onSelectWorkspacePreset: handleSelectWorkspacePreset,
    onSwapWorkspaceSides: () => {
      setWorkspaceLayout((w) => swapWorkspaceSides(w));
      showToast('Swapped Toolbar & Panels Left ↔ Right');
    },
    onToggleFloatingBar: () =>
      setWorkspaceLayout((w) => ({ ...w, showFloatingBar: !w.showFloatingBar })),
    onToggleOptionsBar: () =>
      setWorkspaceLayout((w) => ({ ...w, showOptionsBar: !w.showOptionsBar })),
    onResetWorkspaceLayout: handleResetWorkspaceLayout,
    onToggleRightPanel: () => setShowRightPanel((v) => !v),
    onOpenCollabModal: () => setShowCollabModal(true),
    onOpenActionsModal: () => setShowActionsModal(true),
    onFloatActiveDocument: () => activeTabId && handlePopOutDocTab(activeTabId),
    onConsolidateAllTabs: handleConsolidateAllTabs,
    onMinimizeActiveDocument: () => activeTabId && handleMinimizeDocTab(activeTabId),
    onRestoreAllMinimized: handleRestoreAllMinimized,
    onSwitchRightTab: (tab) => {
      setShowRightPanel(true);
      setHideChrome(false);
      if (tab === 'color' || tab === 'swatches' || tab === 'gradients' || tab === 'mixpad' || tab === 'navigator') {
        setTopTab(tab);
        setWorkspaceLayout((w) => ({
          ...w,
          hiddenSections: w.hiddenSections.filter((x) => x !== 'navigator-color'),
          collapsedSections: { ...w.collapsedSections, 'navigator-color': false },
        }));
      }
      if (tab === 'properties' || tab === 'brush' || tab === 'histogram' || tab === 'rigging') {
        setMidTab(tab);
        setWorkspaceLayout((w) => ({
          ...w,
          hiddenSections: w.hiddenSections.filter((x) => x !== 'inspector-brush'),
          collapsedSections: { ...w.collapsedSections, 'inspector-brush': false },
        }));
      }
      if (tab === 'layers' || tab === 'channels' || tab === 'paths' || tab === 'history' || tab === 'collab') {
        setBottomTab(tab);
        setWorkspaceLayout((w) => ({
          ...w,
          hiddenSections: w.hiddenSections.filter((x) => x !== 'layers-history'),
          collapsedSections: { ...w.collapsedSections, 'layers-history': false },
        }));
      }
    },
    onPurgeMemory: handlePurgeMemoryCaches,
    onToggleMobileWorkspace: handleToggleMobileWorkspace,
    onOpenDocsHelp: () => setShowPrefsModal(true),
    onCopyMerged: handleCopyMerged,
    onStrokeSelection: handleOpenStrokeSelection,
    onSelectSubject: handleSelectSubject,
    onRemoveBackground: handleRemoveBackground,
    onSelectActiveLayerPixels: () => handleSelectLayerPixels(),
    onToggleGuides: () => setShowGuides((v) => !v),
    onClearGuides: handleClearGuides,
    onTrimTransparent: handleTrimTransparent,
    onOpenRefineEdge: () => setRefineEdgeModal({ open: true, mode: 'refine' }),
    onOpenColorRange: () => setRefineEdgeModal({ open: true, mode: 'color-range' }),
    onCreateMaskFromSelection: () => handleCreateMaskFromSelection(),
    onChangeCompositionGuide: (g) => {
      setCompositionGuide(g);
      const opt = COMPOSITION_GUIDE_OPTIONS.find((o) => o.id === g);
      showToast(`Composition guide: ${opt?.label || g}`);
    },
    onToggleReferenceWindow: () => setReferenceWindowOpen((v) => !v),
    onOpenTimelapse: () => setTimelapseOpen(true),
    onOpenContactSheet: () => setShowContactSheetModal(true),
    onOpenWatermark: () => setShowWatermarkModal(true),
    onOpenPatternFill: () => setShowPatternModal(true),
    onAddSolidFillLayer: handleAddSolidFillLayer,
    onAddGradientFillLayer: handleAddGradientFillLayer,
    onTransformActiveLayer: handleTransformActiveLayer,
    onCopyLayerStyle: handleCopyLayerStyle,
    onPasteLayerStyle: handlePasteLayerStyle,
    onClearLayerStyle: handleClearLayerStyle,
    onToggleLinkSelectedLayers: handleToggleLinkSelectedLayers,
    onGroupSelectedLayers: handleGroupSelectedLayers,
    onDistributeLayers: handleDistributeLayers,
    onToggleQuickMask: handleToggleQuickMask,
    onSaveSelection: handleSaveSelection,
    onMakeSelectionFromActivePath: () => handleMakeSelectionFromPath(),
    onStrokeActivePathWithBrush: () => handleStrokePathWithBrush(),
    onToggleBeforeAfter: () => void handleToggleBeforeAfter(),
    onChangeProofMode: (mode) => {
      setProofMode(mode);
      setCompositeTrigger((c) => c + 1);
      showToast(`Soft Proof: ${PROOF_MODE_LABELS[mode]}`);
    },
    onOpenPaperSurface: () => setShowPaperModal(true),
    onChangePerspectiveGrid: (mode) => {
      setPerspectiveGrid((prev) => ({ ...prev, mode }));
      showToast(mode === 'none' ? 'Perspective Grid OFF' : `Perspective Grid: ${mode.toUpperCase()}`);
    },
    onRunFrequencySeparation: handleRunFrequencySeparation,
    onCopyFlattenedClipboard: () => void handleCopyFlattenedClipboard(),
    onAutoWhiteBalance: handleAutoWhiteBalance,
    onOpenDocStats: handleOpenDocStats,
    onCenterActiveLayer: handleCenterActiveLayer,
    onCycleLayerColorTag: handleCycleLayerColorTag,
    onInvertActiveLayerMask: handleInvertActiveLayerMask,
    onUnlockAllLayers: handleUnlockAllLayers,
    onSelectLuminosity: handleSelectLuminosity,
    onTogglePixelLoupe: () =>
      setPixelLoupeEnabled((v) => {
        showToast(!v ? '4× Pixel Loupe Magnifier ON (Alt+Z)' : '4× Pixel Loupe Magnifier OFF');
        return !v;
      }),
    onAutoCropWhiteMargins: handleAutoCropWhiteMargins,
    onExtractDominantPalette: handleExtractDominantPalette,
    onDefringeActiveLayer: handleDefringeActiveLayer,
    onLayerLuminanceToMask: handleLayerLuminanceToMask,
    onTrimLayerToContent: handleTrimLayerToContent,
    onBatchRenameLayers: handleBatchRenameLayers,
    onReverseLayerOrder: handleReverseLayerOrder,
    onToggleTilePreview: () =>
      setTilePreviewMode((v) => {
        showToast(!v ? 'Seamless 3×3 Tile Preview ON (Shift+W)' : 'Seamless 3×3 Tile Preview OFF');
        return !v;
      }),
    onChangeSafeFrameGuide: (guide) => {
      setSafeFrameGuide(guide);
      showToast(SAFE_FRAME_GUIDE_META[guide].label);
    },
    onOpenFilterGallery: () => setShowFilterGalleryModal(true),
    onOpenLayerStyles: () => handleOpenLayerStyles(),
    onConvertToSmartObject: () => handleConvertToSmartObject(),
    onRasterizeSmartObject: () => handleRasterizeSmartObject(),
    onVectorBoolean: (op) => handleVectorBooleanOp(activeLayerId, op),
    onToggleAnimationTimeline: () =>
      setAnimation((a) => ({
        ...a,
        enabled: !a.enabled,
        playing: false,
      })),
    onOpenPerspectiveWarp: () => startFreeTransform(undefined, 'perspective'),
    onOpenMeshWarp: () => startFreeTransform(undefined, 'mesh'),
  };

  const targetFilterLayer =
    activeFilterModal || showCameraRawModal || showCurvesModal || showLiquifyModal || showFilterGalleryModal
      ? getTargetRasterLayer()
      : null;

  const layerStylesTargetLayer = showLayerStylesModal
    ? layers.find((l) => l.id === (layerStylesTargetId || activeLayerId)) || layers[0] || null
    : null;

  const canvasViewportEl = (
    <CanvasViewport
      docName={docName}
      docWidth={docWidth}
      docHeight={docHeight}
      dpi={dpi}
      layers={layers}
      activeLayerId={activeLayerId}
      activeTool={activeTool}
      fgColor={fgColor}
      bgColor={bgColor}
      brush={brush}
      cursorStyle={cursorStyle}
      cursorOptions={cursorOptions}
      tilePreviewMode={tilePreviewMode}
      safeFrameGuide={safeFrameGuide}
      spongeMode={spongeMode}
      tabletSettings={tabletSettings}
      symmetry={symmetry}
      autoSelectLayer={autoSelectLayer}
      sampleAllLayers={sampleAllLayers}
      editingMask={editingMask}
      shapeOpts={shapeOpts}
      textOpts={textOpts}
      tolerance={tolerance}
      gradientPresetId={gradientPresetId}
      gradientRadial={gradientRadial}
      zoom={zoom}
      pan={pan}
      showRulers={isMobileLayout ? false : showRulers}
      showGrid={showGrid}
      viewRotationDeg={viewRotationDeg}
      viewFlipX={viewFlipX}
      grayscaleProof={grayscaleProof}
      showFloatingBar={!isMobileLayout && !hideChrome && workspaceLayout.showFloatingBar}
      showStatusBar={!isMobileLayout && workspaceLayout.showStatusBar}
      hideDesktopChrome={isMobileLayout}
      autoSaveStatus={autoSaveStatus}
      selection={selection}
      channels={channels}
      pendingCrop={pendingCrop}
      penAnchors={penAnchors}
      freeTransform={freeTransform}
      tracingRef={tracingRef}
      remotePeers={collab.remotePeers}
      workspaceMode={workspaceMode}
      workspaceCode={workspaceCode}
      isOnline={isOnline}
      cloudSynced={cloudSynced}
      compositeTrigger={compositeTrigger}
      onChangeZoom={setZoom}
      onChangePan={setPan}
      onChangeViewRotation={setViewRotationDeg}
      onToggleViewFlip={() => setViewFlipX((v) => !v)}
      onToggleGrayscaleProof={() => setGrayscaleProof((v) => !v)}
      onToggleAlphaLock={toggleActiveAlphaLock}
      onOpenCameraRaw={() => setShowCameraRawModal(true)}
      onOpenCurves={() => setShowCurvesModal(true)}
      onOpenBrushStudio={() => setShowBrushStudio(true)}
      onContentAwareFill={applyContentAwareFill}
      onFreeTransform={startFreeTransform}
      onOpenVectorTrace={() => setShowVectorTraceModal(true)}
      onInvertSelection={() => {
        setSelection((s) =>
          s
            ? { ...s, inverted: !s.inverted }
            : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight },
        );
        showToast('Inverted selection');
      }}
      onDeselect={() => setSelection(null)}
      onDropFiles={handleDropFiles}
      onViewportResize={setViewportSize}
      onSelectLayer={setActiveLayerId}
      onSampleColor={(hex) => {
        setFgColor(hex);
        showToast(`Sampled ${hex.toUpperCase()}`);
      }}
      onSelectionChange={setSelection}
      onPendingCropChange={setPendingCrop}
      onPenAnchorsChange={setPenAnchors}
      onUpdateVectorShapes={updateLayerVectorShapes}
      onAddVectorShapesBatch={addVectorShapesBatch}
      onLayerMove={handleMoveLayerLinked}
      onChangeFreeTransform={(patch) => setFreeTransform((ft) => (ft ? { ...ft, ...patch } : null))}
      onAddVectorShape={addVectorShape}
      onPlaceTextAt={placeTextLayer}
      onCommitRasterMutation={(label, broadcastData) => {
        const next = layersRef.current.map((l) =>
          l.id === activeLayerId ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
        );
        setLayers(next);
        setCompositeTrigger((c) => c + 1);
        setCloudSynced(false);
        pushHistory(label, next, docWidth, docHeight, activeLayerId, [activeLayerId]);
        if (workspaceMode === 'shared' && broadcastData?.stroke) {
          collab.broadcastEvent('stroke:commit', broadcastData);
        }
      }}
      onStylusTelemetry={setLiveStylusInfo}
      onCanvasContextMenu={handleCanvasContextMenu}
      onUndo={handleUndo}
      onRedo={handleRedo}
      onNotify={showToast}
      onCursorMove={(x, y, isDrawing, brushSize) => {
        if (workspaceMode === 'shared') collab.sendCursor(x, y, activeTool, activeLayerId, isDrawing, brushSize);
      }}
      onCursorLeave={() => {
        if (workspaceMode === 'shared') collab.sendCursorLeave();
      }}
      hiddenOwnerIds={hiddenOwnerIdSet}
      onDisplayCanvasReady={(c) => {
        displayCanvasRef.current = c;
      }}
      gpuBackendPreference={studioSettings.gpuBackendPreference}
      mobilePerformanceMode={studioSettings.mobilePerformanceMode}
      isMobileLayout={isMobileLayout}
      compositionGuide={compositionGuide}
      quickSelectMode={quickSelectMode}
      clonePickMode={clonePickMode}
      onCloneSourcePicked={() => setClonePickMode(false)}
      onUpdateExistingTextLayer={updateExistingTextLayer}
      onSyncTextStyle={handleSyncTextStyle}
      onDuplicateLayerInPlace={duplicateLayerInPlace}
      textEditTrigger={textEditTrigger}
      onTextEditingChange={setIsEditingText}
      textEditActionRef={textEditActionRef}
      onSelectTool={setActiveTool}
      onCommitPenPath={() => commitPenPath(true)}
      onCommitPenPathOpen={() => commitPenPath(false)}
      onCancelPenPath={() => setPenAnchors([])}
      onCommitFreeTransform={commitFreeTransform}
      onCancelFreeTransform={() => setFreeTransform(null)}
      onFlipActiveLayer={handleFlipActiveLayer}
      onApplyCrop={() => applyPendingCrop()}
      onCancelCrop={() => setPendingCrop(null)}
      onRemoveBackground={handleRemoveBackground}
      onStrokeSelection={handleOpenStrokeSelection}
      onCreateMaskFromSelection={() => handleCreateMaskFromSelection()}
      guides={guides}
      showGuides={showGuides}
      lockGuides={lockGuides}
      snapToGuides={snapToGuides}
      onAddGuide={handleAddGuide}
      onUpdateGuide={handleUpdateGuide}
      onRemoveGuide={handleRemoveGuide}
      onGpuBackendReady={setActiveGpuBackend}
      onStraightenActiveLayer={handleStraightenActiveLayer}
      docTabs={docTabSummaries}
      activeTabId={activeTabId}
      onSelectDocTab={handleSelectDocTab}
      onNewDocTab={() => setShowNewDocModal(true)}
      onOpenFileDocTab={() => fileInputRef.current?.click()}
      onPopOutDocTab={handlePopOutDocTab}
      onDockDocTab={handleDockDocTab}
      onMinimizeDocTab={handleMinimizeDocTab}
      onRestoreDocTab={handleRestoreDocTab}
      onCloseDocTab={handleCloseDocTab}
      onUpdateDocFloatRect={handleUpdateDocFloatRect}
      proofMode={proofMode}
      quickMaskActive={quickMaskActive}
      quickMaskCanvas={quickMaskCanvasRef.current}
      historyBrushCanvas={historyBrushCanvas}
      beforeAfterSplit={beforeAfterSplit}
      beforeAfterDataUrl={beforeAfterDataUrl}
      onCloseBeforeAfter={() => setBeforeAfterSplit(false)}
      canvasPaper={canvasPaper}
      perspectiveGrid={perspectiveGrid}
      onChangePerspectiveGrid={(patch) => setPerspectiveGrid((prev) => ({ ...prev, ...patch }))}
      quickShapeEnabled={quickShapeEnabled}
      bgEraserProtectFg={bgEraserProtectFg}
      onMeasureLineChange={setMeasureLine}
      currentUserId={collab.clientId}
      chatMessages={collab.chatMessages}
      onSendChat={collab.sendChat}
      onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
      onLiveStrokeChunk={(payload) => {
        if (workspaceMode === 'shared') {
          collab.broadcastEvent('stroke:stream', payload);
        }
      }}
      onLayerPixelDelta={(payload) => {
        if (workspaceMode === 'shared') {
          collab.broadcastEvent('layer:pixel-delta', payload);
        }
      }}
      pixelLoupeEnabled={pixelLoupeEnabled}
      animation={animation}
      onSettingConflict={reportSettingConflict}
      onActiveStrokeLayerChange={(id) => {
        activeStrokeLayerIdRef.current = id;
      }}
      mcpVirtualCursor={mcp.config.enabled && mcp.config.showVirtualCursorOverlay ? mcp.virtualCursor : null}
      canvasBgColor={canvasBgColor}
      canvasBgVisible={canvasBgVisible}
      twoFingerUndo={twoFingerUndo}
      threeFingerRedo={threeFingerRedo}
      rigOverlayNode={
        activeRig ? (
          <Suspense fallback={null}>
            <RiggingOverlay
              rig={activeRig}
              rigMode={rigMode}
              selectedBoneId={selectedBoneId}
              weightBrushRadius={weightBrushRadius}
              weightBrushStrength={weightBrushStrength}
              weightPaintMode={weightPaintMode}
              showWeightHeatmap={showWeightHeatmap}
              docWidth={docWidth}
              docHeight={docHeight}
              zoom={zoom}
              onSelectBone={setSelectedBoneId}
              onUpdateRig={handleUpdateActiveRig}
            />
          </Suspense>
        ) : null
      }
    />
  );

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          handleDropFiles(e.dataTransfer.files, 'open-document');
        }
      }}
      className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--ps-bg-app)] text-[var(--ps-text)]"
    >
      {/* Hidden Universal File Importers */}
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_IMPORT_EXTENSIONS}
        aria-label="Open PSD, SHOAL, SVG, TIFF, BMP, TGA, or image file"
        onChange={handleFileOpen}
        className="hidden"
      />
      <input
        ref={placeLayerInputRef}
        type="file"
        multiple
        accept={ACCEPTED_IMPORT_EXTENSIONS}
        aria-label="Place image, PSD, SVG, or file as new layer"
        onChange={handlePlaceLayerFiles}
        className="hidden"
      />
      <input
        ref={refInputRef}
        type="file"
        accept="image/*"
        aria-label="Load tracing reference image"
        onChange={handleLoadTracingRefFile}
        className="hidden"
      />

      {isMobileLayout ? (
        <Suspense fallback={null}>
        <MobileWorkspace
          docName={docName}
          zoom={zoom}
          canUndo={historyIndex > 0}
          canRedo={historyIndex < history.length - 1}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onZoomFit={() => fitCanvasToViewport(docWidth, docHeight)}
          activeTool={activeTool}
          onSelectTool={setActiveTool}
          fgColor={fgColor}
          bgColor={bgColor}
          colorWheelMode={colorWheelMode}
          onChangeColorWheelMode={setColorWheelMode}
          onChangeFgColor={setFgColor}
          onSwapColors={() => {
            setFgColor(bgColor);
            setBgColor(fgColor);
          }}
          brush={brush}
          customBrushes={customBrushes}
          onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
          symmetry={symmetry}
          onChangeSymmetry={setSymmetry}
          selection={selection}
          onInvertSelection={() => {
            setSelection((s) =>
              s
                ? { ...s, inverted: !s.inverted }
                : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight },
            );
            showToast('Inverted selection');
          }}
          onDeselect={() => setSelection(null)}
          onContentAwareFill={applyContentAwareFill}
          onClearLayer={clearSelectionOrLayer}
          onFreeTransform={startFreeTransform}
          onCenterActiveLayer={() => {
            alignActiveLayer('center-h');
            alignActiveLayer('center-v');
            showToast('Centered layer on canvas');
          }}
          viewFlipX={viewFlipX}
          grayscaleProof={grayscaleProof}
          onToggleViewFlip={() => setViewFlipX((v) => !v)}
          onToggleGrayscaleProof={() => setGrayscaleProof((v) => !v)}
          studioSettings={studioSettings}
          onChangeStudioSettings={(patch) => setStudioSettings((s) => sanitizeStudioUserSettings({ ...s, ...patch }))}
          layers={layers}
          activeLayerId={activeLayerId}
          onSelectLayer={(id) => {
            setActiveLayerId(id);
            setEditingMask(false);
          }}
          onUpdateLayer={handleProcreateUpdateLayer}
          onAddLayer={addRasterLayer}
          onPlaceFileAsLayer={() => placeLayerInputRef.current?.click()}
          onAddTextLayer={() => createAndEditTextLayer('Headline')}
          onAddLayerGroup={addLayerGroup}
          onAddAdjustmentLayer={addAdjustmentLayer}
          onAddOrToggleLayerMask={addOrToggleLayerMask}
          onDuplicateLayer={duplicateActiveLayer}
          onMergeDown={mergeDown}
          onStampVisible={stampVisible}
          onDeleteLayer={deleteLayer}
          onMoveLayerOrder={moveLayerOrder}
          onDropFiles={handleDropFiles}
          onOpenNewDoc={() => setShowNewDocModal(true)}
          onOpenFile={() => fileInputRef.current?.click()}
          onOpenExport={() => setShowExportModal(true)}
          onOpenBrushStudio={() => setShowBrushStudio(true)}
          onOpenCameraRaw={() => setShowCameraRawModal(true)}
          onOpenCurves={() => setShowCurvesModal(true)}
          onOpenLiquify={() => setShowLiquifyModal(true)}
          onOpenFilter={(type) => setActiveFilterModal(type)}
          onOpenFilterGallery={() => setShowFilterGalleryModal(true)}
          onOpenVectorTrace={() => setShowVectorTraceModal(true)}
          onOpenCollab={() => setShowCollabModal(true)}
          onOpenPreferences={() => setShowPrefsModal(true)}
          onSwitchToDesktopLayout={() => setLayoutDeviceMode('desktop')}
          freeTransform={freeTransform}
          onChangeFreeTransform={(patch) => setFreeTransform((ft) => (ft ? { ...ft, ...patch } : null))}
          onCommitFreeTransform={commitFreeTransform}
          onCancelFreeTransform={() => setFreeTransform(null)}
          onFlipActiveLayer={handleFlipActiveLayer}
          hasPendingCrop={Boolean(pendingCrop)}
          onApplyCrop={() => applyPendingCrop()}
          onCancelCrop={() => setPendingCrop(null)}
          editingMask={editingMask}
          onToggleEditingMask={() => setEditingMask((v) => !v)}
          quickSelectMode={quickSelectMode}
          onChangeQuickSelectMode={setQuickSelectMode}
          onOpenRefineEdge={() => setRefineEdgeModal({ open: true, mode: 'refine' })}
          onOpenColorRange={() => setRefineEdgeModal({ open: true, mode: 'color-range' })}
          onCreateMaskFromSelection={() => handleCreateMaskFromSelection()}
          clonePickMode={clonePickMode}
          onToggleClonePickMode={() => setClonePickMode((v) => !v)}
          shapeOpts={shapeOpts}
          onChangeShapeOpts={(patch) => setShapeOpts((s) => ({ ...s, ...patch }))}
          textOpts={textOpts}
          onChangeTextOpts={(patch) => setTextOpts((t) => ({ ...t, ...patch }))}
          isEditingText={isEditingText}
          onCommitTextEdit={() => textEditActionRef.current?.commit()}
          onCancelTextEdit={() => textEditActionRef.current?.cancel()}
          compositionGuide={compositionGuide}
          onChangeCompositionGuide={setCompositionGuide}
          onToggleReferenceWindow={() => setReferenceWindowOpen((v) => !v)}
          onOpenTimelapse={() => setTimelapseOpen(true)}
          onTrimTransparent={handleTrimTransparent}
          onFlattenImage={flattenImage}
          onRemoveBackground={handleRemoveBackground}
          onSelectSubject={handleSelectSubject}
          onStrokeSelection={handleOpenStrokeSelection}
          docTabs={docTabSummaries}
          activeTabId={activeTabId}
          onSelectDocTab={handleSelectDocTab}
          onCloseDocTab={handleCloseDocTab}
          onQuickProFilter={applyQuickFilter}
          onOpenActionsModal={() => setShowActionsModal(true)}
          onQuickExportPng={handleQuickExportPng}
          quickMaskActive={quickMaskActive}
          onToggleQuickMask={handleToggleQuickMask}
          beforeAfterSplit={beforeAfterSplit}
          onToggleBeforeAfter={() => void handleToggleBeforeAfter()}
          onOpenPatternFill={() => setShowPatternModal(true)}
          onOpenWatermark={() => setShowWatermarkModal(true)}
          canvasPaper={canvasPaper}
          onOpenPaperModal={() => setShowPaperModal(true)}
          perspectiveGrid={perspectiveGrid}
          onChangePerspectiveGrid={(patch) => setPerspectiveGrid((prev) => ({ ...prev, ...patch }))}
          quickShapeEnabled={quickShapeEnabled}
          onToggleQuickShape={() => setQuickShapeEnabled((v) => !v)}
          onRunFrequencySeparation={handleRunFrequencySeparation}
          workspaceMode={workspaceMode}
          workspaceCode={workspaceCode}
          deviceFormFactor={touchFormFactor}
          viewRotationDeg={viewRotationDeg}
          onResetViewRotation={() => setViewRotationDeg(0)}
          peers={collab.peers}
          sharedLayerOwners={sharedLayerOwners}
          onToggleHideOwnerLayers={handleToggleHideOwnerLayers}
          onCycleOwnerLayers={handleCycleOwnerLayers}
          onAddSharedLayer={addSharedUnownedLayer}
          onOpenLayerStyles={handleOpenLayerStyles}
          currentUserId={collab.clientId}
          chatMessages={collab.chatMessages}
          onSendChat={collab.sendChat}
          mcpEnabled={mcp.config.enabled}
          onOpenMcpSettings={() => setShowMcpSettingsModal(true)}
          colorDropThreshold={colorDropThreshold}
          onChangeColorDropThreshold={setColorDropThreshold}
          canvasBgColor={canvasBgColor}
          canvasBgVisible={canvasBgVisible}
          onChangeCanvasBgColor={setCanvasBgColor}
          onToggleCanvasBgVisible={() => setCanvasBgVisible((v) => !v)}
          onSelectLayerContents={handleSelectLayerContents}
          onFillLayer={handleFillSpecificLayer}
          onInvertLayer={handleInvertSpecificLayer}
          docWidth={docWidth}
          docHeight={docHeight}
          docDpi={dpi}
          twoFingerUndo={twoFingerUndo}
          threeFingerRedo={threeFingerRedo}
          onToggleTwoFingerUndo={() => setTwoFingerUndo((v) => !v)}
          onToggleThreeFingerRedo={() => setThreeFingerRedo((v) => !v)}
          tabletSettings={tabletSettings}
          onChangeTabletSettings={(patch) => setTabletSettings((t) => ({ ...t, ...patch }))}
          liveStylusInfo={liveStylusInfo}
          onCopyLayerOrSelection={handleCopy}
          onCutLayerOrSelection={handleCut}
          onCopyAllCanvas={handleCopyMerged}
          onCutAndPaste={handleCutAndPaste}
          onPasteClipboard={handlePaste}
        >
          {canvasViewportEl}
        </MobileWorkspace>
        </Suspense>
      ) : (
        <>
          {/* Top Application Menu Bar */}
          <MenuBar
            locale={locale}
            user={user}
            canUndo={historyIndex > 0}
            canRedo={historyIndex < history.length - 1}
            showRulers={showRulers}
            showGrid={showGrid}
            showGuides={showGuides}
            lockGuides={lockGuides}
            snapToGuides={snapToGuides}
            guidesCount={guides.length}
            minimizedTabCount={minimizedTabCount}
            isRecordingAction={isRecordingAction}
            viewFlipX={viewFlipX}
            grayscaleProof={grayscaleProof}
            proofMode={proofMode}
            beforeAfterSplit={beforeAfterSplit}
            quickMaskActive={quickMaskActive}
            hasCopiedLayerStyle={Boolean(copiedLayerStyle)}
            cursorStyle={cursorStyle}
            showRightPanel={showRightPanel}
            workspaceLayout={workspaceLayout}
            isOnline={isOnline}
            workspaceMode={workspaceMode}
            workspaceCode={workspaceCode}
            peerCount={collab.remotePeers.length}
            compositionGuide={compositionGuide}
            perspectiveGridMode={perspectiveGrid.mode}
            paperPresetLabel={getCanvasPaperPreset(canvasPaper.presetId).name}
            referenceWindowOpen={referenceWindowOpen}
            pixelLoupeEnabled={pixelLoupeEnabled}
            tilePreviewMode={tilePreviewMode}
            safeFrameGuide={safeFrameGuide}
            animationTimelineOpen={animation.enabled}
            mcpEnabled={mcp.config.enabled}
            handlers={menuHandlers}
          />

          {/* Quiet Non-Blocking Crash-Safe Autosave Recovery Banner */}
          {autosaveNotice && (
            <div
              data-testid="autosave-recovery-banner"
              role="status"
              className="h-6 px-3 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between text-[10.5px] text-[var(--ps-text)] shrink-0 z-30"
            >
              <div className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>
                  Restored unsaved studio session ({formatRelativeAutosaveAge(autosaveNotice.savedAt)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="autosave-start-fresh-btn"
                  onClick={() => void handleStartFreshFromAutosave()}
                  className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[10px] font-medium cursor-pointer"
                >
                  Start Fresh
                </button>
                <button
                  type="button"
                  aria-label="Dismiss autosave recovery banner"
                  onClick={() => setAutosaveNotice(null)}
                  className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer text-[10px]"
                >
                  Keep Editing
                </button>
              </div>
            </div>
          )}

          {/* Contextual Tool Options Bar */}
          {!hideChrome && workspaceLayout.showOptionsBar && (
            <OptionsBar
              locale={locale}
              activeTool={activeTool}
              brush={brush}
              cursorStyle={cursorStyle}
              onChangeCursorStyle={setCursorStyle}
              cursorOptions={cursorOptions}
              onChangeCursorOptions={(patch) =>
                setCursorOptions((prev) => sanitizeCursorOptions({ ...prev, ...patch }))
              }
              spongeMode={spongeMode}
              onChangeSpongeMode={setSpongeMode}
              viewRotationDeg={viewRotationDeg}
              onChangeViewRotation={setViewRotationDeg}
              customBrushes={customBrushes}
              onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
              onOpenBrushStudio={() => setShowBrushStudio(true)}
              tabletSettings={tabletSettings}
              onChangeTabletSettings={(patch) => setTabletSettings((t) => ({ ...t, ...patch }))}
              liveStylusInfo={liveStylusInfo}
              symmetry={symmetry}
              onChangeSymmetry={setSymmetry}
              autoSelectLayer={autoSelectLayer}
              onToggleAutoSelectLayer={() => setAutoSelectLayer((v) => !v)}
              sampleAllLayers={sampleAllLayers}
              onToggleSampleAllLayers={() => setSampleAllLayers((v) => !v)}
              editingMask={editingMask}
              onToggleEditingMask={() => setEditingMask((v) => !v)}
              shapeOpts={shapeOpts}
              onChangeShapeOpts={(patch) => setShapeOpts((s) => ({ ...s, ...patch }))}
              textOpts={textOpts}
              onChangeTextOpts={(patch) => setTextOpts((t) => ({ ...t, ...patch }))}
              tolerance={tolerance}
              onChangeTolerance={setTolerance}
              gradientPresetId={gradientPresetId}
              onChangeGradientPreset={setGradientPresetId}
              gradientRadial={gradientRadial}
              onToggleGradientRadial={() => setGradientRadial((v) => !v)}
              hasSelection={Boolean(selection)}
              onDeselect={() => setSelection(null)}
              hasPendingCrop={Boolean(pendingCrop)}
              onApplyCrop={() => applyPendingCrop()}
              onCancelCrop={() => setPendingCrop(null)}
              hasPendingPenPath={penAnchors.length > 0}
              onCommitPenPath={commitPenPath}
              onCancelPenPath={() => setPenAnchors([])}
              freeTransform={freeTransform}
              onChangeFreeTransform={(patch) => setFreeTransform((ft) => (ft ? { ...ft, ...patch } : null))}
              onCommitFreeTransform={commitFreeTransform}
              onCancelFreeTransform={() => setFreeTransform(null)}
              tracingRef={tracingRef}
              onChangeTracingRef={(patch) => setTracingRef((tr) => ({ ...tr, ...patch }))}
              onOpenVectorTrace={() => setShowVectorTraceModal(true)}
              onAlignLayer={(dir) => {
                const map: Record<typeof dir, CanvasAlignEdge> = {
                  left: 'left',
                  centerX: 'center-h',
                  right: 'right',
                  top: 'top',
                  centerY: 'center-v',
                  bottom: 'bottom',
                };
                alignActiveLayer(map[dir]);
              }}
              onZoomFit={() => fitCanvasToViewport(docWidth, docHeight)}
              onZoom100={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              quickSelectMode={quickSelectMode}
              onChangeQuickSelectMode={setQuickSelectMode}
              onOpenRefineEdge={() => setRefineEdgeModal({ open: true, mode: 'refine' })}
              clonePickMode={clonePickMode}
              onToggleClonePickMode={() => setClonePickMode((v) => !v)}
              fgColor={fgColor}
              onChangeFgColor={setFgColor}
              isEditingText={isEditingText}
              onCommitTextEdit={() => textEditActionRef.current?.commit()}
              onCancelTextEdit={() => textEditActionRef.current?.cancel()}
              quickMaskActive={quickMaskActive}
              onToggleQuickMask={handleToggleQuickMask}
              historyBrushSourceLabel={history[historyBrushIndex]?.label || history[0]?.label || 'Initial State'}
              selectedLayerCount={selectedLayerIds.length}
              onToggleLinkSelectedLayers={handleToggleLinkSelectedLayers}
              onDistributeLayers={handleDistributeLayers}
              quickShapeEnabled={quickShapeEnabled}
              onToggleQuickShape={() => setQuickShapeEnabled((v) => !v)}
              bgEraserProtectFg={bgEraserProtectFg}
              onToggleBgEraserProtectFg={() => setBgEraserProtectFg((v) => !v)}
              hasMeasureLine={Boolean(measureLine)}
              onStraightenHorizon={() => {
                if (!measureLine) return;
                const deg = computeHorizonStraightenDeg(
                  { x: measureLine.x1, y: measureLine.y1 },
                  { x: measureLine.x2, y: measureLine.y2 },
                );
                handleStraightenActiveLayer(deg);
                setMeasureLine(null);
              }}
              onVectorBoolean={(op) => handleVectorBooleanOp(activeLayerId, op)}
            />
          )}

          {/* Main Modular Workspace (Supports Swapping Toolbar & Panels Left <-> Right) */}
          <div
            className={`flex-1 flex min-h-0 overflow-hidden relative ${
              workspaceLayout.toolbarSide === 'right' ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            {!hideChrome && (
              <Toolbar
                activeTool={activeTool}
                visibleTools={visibleTools}
                fgColor={fgColor}
                bgColor={bgColor}
                dockSide={workspaceLayout.toolbarSide}
                width={workspaceLayout.toolbarWidth}
                onResizeWidth={(w) => setWorkspaceLayout((prev) => setToolbarWidthState(prev, w))}
                onSelectTool={setActiveTool}
                onToolContextMenu={handleToolContextMenu}
                onChangeFgColor={setFgColor}
                onChangeBgColor={setBgColor}
                onSwapColors={() => {
                  setFgColor(bgColor);
                  setBgColor(fgColor);
                }}
                onResetColors={() => {
                  setFgColor('#000000');
                  setBgColor('#ffffff');
                }}
                quickMaskActive={quickMaskActive}
                onToggleQuickMask={handleToggleQuickMask}
                remotePeers={collab.remotePeers}
                onOpenCustomize={() => {
                  setShortcutsInitialTab('toolbar');
                  setShowShortcutsModal(true);
                }}
              />
            )}

            {canvasViewportEl}

            {!hideChrome && (
              <RightPanels
                locale={locale}
                open={showRightPanel}
                onCloseMobile={() => setShowRightPanel(false)}
                fgColor={fgColor}
                recentColors={recentColors}
                onChangeFgColor={setFgColor}
                colorWheelMode={colorWheelMode}
                onChangeColorWheelMode={setColorWheelMode}
                workspaceLayout={workspaceLayout}
                onReorderDock={(fromId: DockSectionId, toId: DockSectionId) =>
                  setWorkspaceLayout((w) => ({
                    ...w,
                    dockOrder: reorderDockSection(w.dockOrder, fromId, toId),
                  }))
                }
                onMoveDock={(id: DockSectionId, dir: 'up' | 'down') =>
                  setWorkspaceLayout((w) => ({
                    ...w,
                    dockOrder: moveDockSection(w.dockOrder, id, dir),
                  }))
                }
                onToggleDockCollapsed={(id: DockSectionId) =>
                  setWorkspaceLayout((w) => toggleSectionCollapsed(w, id))
                }
                onExpandDock={(id: DockSectionId) =>
                  setWorkspaceLayout((w) => expandSection(w, id))
                }
                onToggleFocusLayers={handleToggleFocusLayers}
                onToggleDockHidden={(id: DockSectionId) =>
                  setWorkspaceLayout((w) => toggleSectionHidden(w, id))
                }
                onResizeInspectorWidth={(w) => setWorkspaceLayout((prev) => setInspectorWidthState(prev, w))}
                onResizeSectionHeight={(id, h) => setWorkspaceLayout((prev) => setSectionHeightState(prev, id, h))}
                onResetWorkspaceLayout={handleResetWorkspaceLayout}
                gradientPresetId={gradientPresetId}
                onSelectGradientPreset={(id) => {
                  setGradientPresetId(id);
                  setActiveTool('gradient');
                }}
                brush={brush}
                customBrushes={customBrushes}
                onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
                onOpenBrushStudio={() => setShowBrushStudio(true)}
                tabletSettings={tabletSettings}
                onChangeTabletSettings={(patch) => setTabletSettings((t) => ({ ...t, ...patch }))}
                layers={layers}
                activeLayerId={activeLayerId}
                editingMask={editingMask}
                onToggleEditingMask={() => setEditingMask((v) => !v)}
                onAddOrToggleLayerMask={addOrToggleLayerMask}
                onSelectLayer={(id) => {
                  setActiveLayerId(id);
                  setSelectedLayerIds([id]);
                  setEditingMask(false);
                }}
                onUpdateLayer={(id, patch) => updateLayer(id, patch, true)}
                onLayerContextMenu={handleLayerContextMenu}
                onAddLayer={addRasterLayer}
                onPlaceFileAsLayer={() => placeLayerInputRef.current?.click()}
                onAddVectorLayer={addVectorLayer}
                onAddTextLayer={() => createAndEditTextLayer('Headline')}
                onEditTextLayerOnCanvas={handleEditTextOnCanvas}
                onSelectLayerPixels={handleSelectLayerPixels}
                onAddAdjustmentLayer={addAdjustmentLayer}
                onAddLayerGroup={addLayerGroup}
                onDuplicateLayer={duplicateActiveLayer}
                onDeleteLayer={deleteLayer}
                onMoveLayerOrder={moveLayerOrder}
                onReorderLayer={reorderLayer}
                onMergeDown={mergeDown}
                onRasterizeLayer={rasterizeLayer}
                onExportVectorsSvg={() => handleExport('svg')}
                onOpenVectorTrace={() => setShowVectorTraceModal(true)}
                channels={channels}
                onChangeChannels={(ch) => {
                  setChannels(ch);
                  setCompositeTrigger((c) => c + 1);
                }}
                history={history}
                historyIndex={historyIndex}
                onJumpHistory={jumpToHistory}
                displayCanvas={displayCanvasRef.current}
                docWidth={docWidth}
                docHeight={docHeight}
                zoom={zoom}
                pan={pan}
                viewportSize={viewportSize}
                onChangeZoom={setZoom}
                onChangePan={setPan}
                onZoomFit={() => fitCanvasToViewport(docWidth, docHeight)}
                onZoom100={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
                compositeTrigger={compositeTrigger}
                activeTopTab={topTab}
                onChangeTopTab={setTopTab}
                activeMidTab={midTab}
                onChangeMidTab={setMidTab}
                activeBottomTab={bottomTab}
                onChangeBottomTab={setBottomTab}
                workspaceMode={workspaceMode}
                workspaceCode={workspaceCode}
                collabEnabled={workspaceMode === 'shared'}
                collabConnected={collab.connected}
                peers={collab.peers}
                currentUserId={collab.clientId}
                sharedLayerOwners={sharedLayerOwners}
                onToggleHideOwnerLayers={handleToggleHideOwnerLayers}
                onCycleOwnerLayers={handleCycleOwnerLayers}
                onAddSharedLayer={addSharedUnownedLayer}
                chatMessages={collab.chatMessages}
                onSendChat={collab.sendChat}
                onOpenCollabModal={() => setShowCollabModal(true)}
                onSoloLayer={handleSoloLayer}
                onOpenActionsModal={() => setShowActionsModal(true)}
                selectedLayerIds={selectedLayerIds}
                onToggleSelectLayer={handleToggleSelectLayer}
                onToggleLinkSelectedLayers={handleToggleLinkSelectedLayers}
                onGroupSelectedLayers={handleGroupSelectedLayers}
                onDistributeLayers={handleDistributeLayers}
                hasCopiedLayerStyle={Boolean(copiedLayerStyle)}
                onCopyLayerStyle={handleCopyLayerStyle}
                onPasteLayerStyle={handlePasteLayerStyle}
                onClearLayerStyle={handleClearLayerStyle}
                savedSelections={savedSelections}
                hasSelection={Boolean(selection)}
                onSaveSelection={handleSaveSelection}
                onLoadSavedSelection={handleLoadSavedSelection}
                onDeleteSavedSelection={handleDeleteSavedSelection}
                historyBrushIndex={historyBrushIndex}
                onSetHistoryBrushIndex={(idx) => {
                  setHistoryBrushIndex(idx);
                  showToast(`History Brush source set to #${idx + 1} (${history[idx]?.label || 'State'})`);
                }}
                onMakeSelectionFromPath={handleMakeSelectionFromPath}
                onStrokePathWithBrush={handleStrokePathWithBrush}
                canvasPaper={canvasPaper}
                onChangeCanvasPaper={(patch) => handleUpdateCanvasPaper({ ...canvasPaper, ...patch })}
                onOpenPaperModal={() => setShowPaperModal(true)}
                onVectorBooleanOp={handleVectorBooleanOp}
                layerComps={layerComps}
                onCaptureLayerComp={handleCaptureLayerComp}
                onApplyLayerComp={handleApplyLayerComp}
                onDeleteLayerComp={handleDeleteLayerComp}
                onOpenLayerStyles={handleOpenLayerStyles}
                onConvertToSmartObject={handleConvertToSmartObject}
                onRasterizeSmartObject={handleRasterizeSmartObject}
                onToggleSmartFilter={handleToggleSmartFilter}
                onRemoveSmartFilter={handleRemoveSmartFilter}
                onReorderSmartFilter={handleReorderSmartFilter}
                onOpenFilterGallery={() => setShowFilterGalleryModal(true)}
                riggingPanelNode={
                  <Suspense fallback={null}>
                    <RiggingPanel
                      rig={activeRig}
                      rigMode={rigMode}
                      selectedBoneId={selectedBoneId}
                      weightBrushRadius={weightBrushRadius}
                      weightBrushStrength={weightBrushStrength}
                      weightPaintMode={weightPaintMode}
                      showWeightHeatmap={showWeightHeatmap}
                      tweenSteps={tweenSteps}
                      onChangeRigMode={(mode) => {
                        setRigMode(mode);
                        if (mode === 'weight-paint') setShowWeightHeatmap(true);
                      }}
                      onSelectBone={setSelectedBoneId}
                      onChangeWeightBrushRadius={setWeightBrushRadius}
                      onChangeWeightBrushStrength={setWeightBrushStrength}
                      onChangeWeightPaintMode={setWeightPaintMode}
                      onToggleWeightHeatmap={() => setShowWeightHeatmap((v) => !v)}
                      onChangeTweenSteps={setTweenSteps}
                      onAutoRig={handleAutoRigActiveLayer}
                      onResetPose={handleResetRigPose}
                      onResetWeights={handleResetRigWeights}
                      onDeleteSelectedBone={handleDeleteSelectedBone}
                      onClearRig={handleClearActiveRig}
                      onRecordKeyframe={handleRecordRigKeyframe}
                      onBakePoseToFrame={handleBakePoseToFrame}
                      onGenerateInBetweens={handleGenerateRigInBetweens}
                      onExportRigJson={handleExportRigJson}
                      onImportRigJson={() => rigFileInputRef.current?.click()}
                      onCommitRigToActiveLayer={handleCommitRigToActiveLayer}
                    />
                  </Suspense>
                }
              />
            )}
          </div>

          {/* Docked 2D Animation Assist Timeline (Onion Skinning + APNG/GIF/WebM/Atlas/ZIP + Rigging) */}
          {!hideChrome && animation.enabled && (
            <Suspense fallback={null}>
              <AnimationTimeline
                layers={layers}
                animation={animation}
                hasActiveRig={Boolean(activeRig)}
                onChangeAnimation={(patch) => setAnimation((prev) => ({ ...prev, ...patch }))}
                onSelectFrame={handleSelectAnimationFrame}
                onAddFrame={handleAddAnimationFrame}
                onDuplicateFrame={handleDuplicateAnimationFrame}
                onDeleteFrame={handleDeleteAnimationFrame}
                onExportGif={handleExportAnimationGif}
                onExportApng={handleExportAnimationApng}
                onExportWebm={() => void handleExportAnimationWebm()}
                onExportSpriteSheet={handleExportAnimationSpriteSheet}
                onExportPngSequenceZip={handleExportAnimationPngSequenceZip}
                onImportAnimationMedia={() => animImportInputRef.current?.click()}
                onOpenRiggingTools={() => {
                  setShowRightPanel(true);
                  setMidTab('rigging');
                  setWorkspaceLayout((w) => expandSection(w, 'inspector-brush'));
                }}
                onClose={() => setAnimation((prev) => ({ ...prev, enabled: false, playing: false }))}
                exporting={exportingAnimation}
              />
            </Suspense>
          )}
        </>
      )}

      {/* Universal Command Palette (Ctrl+K) */}
      {showCommandPalette && (
        <Suspense fallback={null}>
          <CommandPaletteModal
            open={showCommandPalette}
            onClose={() => setShowCommandPalette(false)}
            commands={commandPaletteItems}
          />
        </Suspense>
      )}

      {/* Right-Click Context Menu & Drawing-Tablet Stylus Brush + Color Wheel HUD */}
      <ContextMenu
        menu={contextMenu}
        brush={brush}
        customBrushes={customBrushes}
        fgColor={fgColor}
        bgColor={bgColor}
        recentColors={recentColors}
        colorWheelMode={colorWheelMode}
        onChangeColorWheelMode={setColorWheelMode}
        onChangeFgColor={setFgColor}
        onSwapColors={() => {
          setFgColor(bgColor);
          setBgColor(fgColor);
        }}
        symmetry={symmetry}
        onChangeSymmetry={setSymmetry}
        viewFlipX={viewFlipX}
        onToggleViewFlip={() => setViewFlipX((v) => !v)}
        alphaLock={Boolean(layers.find((l) => l.id === activeLayerId)?.alphaLock)}
        onToggleAlphaLock={toggleActiveAlphaLock}
        onOpenBrushStudio={() => setShowBrushStudio(true)}
        tabletSettings={tabletSettings}
        onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
        onChangeTabletSettings={(patch) => setTabletSettings((t) => ({ ...t, ...patch }))}
        onClose={() => setContextMenu(null)}
      />

      {/* Lazy-Loaded Heavy Studio Modals */}
      <Suspense fallback={null}>
        {/* Hyper-Detail Logo & Ink Splat Vector Tracing Studio */}
        {showVectorTraceModal && displayCanvasRef.current && (
          <VectorTraceModal
            sourceCanvas={displayCanvasRef.current}
            docWidth={docWidth}
            docHeight={docHeight}
            onCommitVectors={(shapes, layerName) => {
              addVectorShapesBatch(shapes, layerName);
              setBottomTab('paths');
              setShowVectorTraceModal(false);
            }}
            onSetTracingRef={(dataUrl, name) => {
              setTracingRef({ dataUrl, name, opacity: 35, visible: true });
              setActiveTool('pen');
              setShowVectorTraceModal(false);
              showToast(`Loaded "${name}" as dimmed Tracing Reference`);
            }}
            onClose={() => setShowVectorTraceModal(false)}
          />
        )}

        {/* Live Preview Filter / Adjustment Dialog */}
        {activeFilterModal && targetFilterLayer && (
          <FilterModal
            type={activeFilterModal}
            sourceCanvas={targetFilterLayer.canvas}
            onApply={applyFilterDialog}
            onClose={() => setActiveFilterModal(null)}
          />
        )}

        {/* Visual Filter Gallery (24 Live Filters with Thumbnails, Split Compare & Smart Filter Support) */}
        {showFilterGalleryModal && targetFilterLayer && (
          <FilterGalleryModal
            layer={targetFilterLayer}
            onApply={(filterType, label, params, asSmart) => void handleApplyFilterGallery(filterType, label, params, asSmart)}
            onClose={() => setShowFilterGalleryModal(false)}
          />
        )}

        {/* Live Layer Styles (fx) Studio Modal */}
        {showLayerStylesModal && layerStylesTargetLayer && (
          <LayerStylesModal
            layer={layerStylesTargetLayer}
            onLivePreview={(nextEffects) => {
              setLayers((prev) => prev.map((l) => (l.id === layerStylesTargetLayer.id ? { ...l, effects: nextEffects } : l)));
              setCompositeTrigger((c) => c + 1);
            }}
            onCommit={(nextEffects) => {
              updateLayer(layerStylesTargetLayer.id, { effects: nextEffects }, true);
              setShowLayerStylesModal(false);
              showToast(`Applied Layer Styles (fx) to "${layerStylesTargetLayer.name}"`);
            }}
            onCancel={(originalEffects) => {
              setLayers((prev) => prev.map((l) => (l.id === layerStylesTargetLayer.id ? { ...l, effects: originalEffects } : l)));
              setCompositeTrigger((c) => c + 1);
              setShowLayerStylesModal(false);
            }}
          />
        )}

        {/* Shoal Brush Studio & Creator Engine (F5) */}
        {showBrushStudio && (
          <BrushStudioModal
            brush={brush}
            fgColor={fgColor}
            bgColor={bgColor}
            customBrushes={customBrushes}
            tabletSettings={tabletSettings}
            onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
            onChangeTabletSettings={(patch) => setTabletSettings((t) => ({ ...t, ...patch }))}
            onSaveCustomBrush={(preset) => setCustomBrushes((prev) => [preset, ...prev])}
            onDeleteCustomBrush={(id) => {
              setCustomBrushes((prev) => prev.filter((p) => p.id !== id));
              showToast('Deleted custom brush');
            }}
            onImportCustomBrushes={(presets) => setCustomBrushes((prev) => [...presets, ...prev])}
            onNotify={showToast}
            onClose={() => setShowBrushStudio(false)}
          />
        )}

        {/* Shoal Camera Raw Filter Studio (Shift+Ctrl+A) */}
        {showCameraRawModal && targetFilterLayer && (
          <CameraRawModal
            layer={targetFilterLayer}
            onApply={applyCameraRawFilter}
            onClose={() => setShowCameraRawModal(false)}
          />
        )}

        {/* Interactive Tone Curves Dialog (Ctrl+M) */}
        {showCurvesModal && targetFilterLayer && (
          <CurvesModal
            layer={targetFilterLayer}
            onApply={applyCurvesFilter}
            onClose={() => setShowCurvesModal(false)}
          />
        )}

        {/* Interactive Liquify Warp Studio (Shift+Ctrl+X) */}
        {showLiquifyModal && targetFilterLayer && (
          <LiquifyModal
            layer={targetFilterLayer}
            onApply={applyLiquifyCanvas}
            onClose={() => setShowLiquifyModal(false)}
          />
        )}

        {/* Image Size (Alt+Ctrl+I) & Canvas Size (Alt+Ctrl+C) */}
        {resizeModalMode && (
          <ResizeModal
            mode={resizeModalMode}
            currentWidth={docWidth}
            currentHeight={docHeight}
            currentDpi={dpi}
            onApplyImageSize={applyImageSize}
            onApplyCanvasSize={applyCanvasSize}
            onClose={() => setResizeModalMode(null)}
          />
        )}
      </Suspense>

      {showNewDocModal && (
        <NewDocModal onCreate={handleCreateNewDoc} onClose={() => setShowNewDocModal(false)} />
      )}

      {showExportModal && (
        <ExportModal
          docName={docName}
          docWidth={docWidth}
          docHeight={docHeight}
          onExportImage={handleExport}
          onCopyToClipboard={async () => {
            try {
              const comp = createOffscreenCanvas(docWidth, docHeight);
              compositeDocument(comp, layersRef.current, docWidth, docHeight);
              const blob = await new Promise<Blob | null>((resolve) => comp.toBlob(resolve, 'image/png'));
              if (blob && navigator.clipboard && 'ClipboardItem' in window) {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                return true;
              }
              return false;
            } catch {
              return false;
            }
          }}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {showCloudModal && (
        <CloudModal
          user={user}
          cloudProjects={cloudProjects}
          offlineProjects={offlineProjects}
          loading={cloudLoading}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onLogout={() => {
            setAuthToken(null);
            setUser(null);
            setCloudProjects([]);
            showToast('Signed out');
          }}
          onSaveCloud={handleSaveCloud}
          onSaveOffline={handleSaveOffline}
          onOpenProject={handleOpenSavedProject}
          onDeleteProject={handleDeleteSavedProject}
          onClose={() => setShowCloudModal(false)}
        />
      )}

      {showCollabModal && (
        <CollabModal
          workspaceMode={workspaceMode}
          workspaceCode={workspaceCode}
          workspaceName={workspaceName}
          connected={collab.connected}
          userName={user?.name || collabName}
          peerCount={collab.remotePeers.length}
          user={user}
          savedWorkspaces={savedSharedWorkspaces}
          onCreateSharedWorkspace={handleCreateSharedWorkspace}
          onJoinSharedWorkspace={handleJoinSharedWorkspace}
          onTogglePinSavedWorkspace={handleTogglePinSavedWorkspace}
          onRemoveSavedWorkspace={handleRemoveSavedWorkspace}
          onSwitchToPersonal={handleSwitchToPersonal}
          onSyncWorkspaceSnapshot={handleSyncWorkspaceSnapshot}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onLogout={() => {
            setAuthToken(null);
            setUser(null);
            setCloudProjects([]);
            showToast('Signed out');
          }}
          onClose={() => setShowCollabModal(false)}
        />
      )}

      {/* Hidden File Inputs for 2D Rig (.rig.json) & Animation Media (GIF / Sprite Sheet) */}
      <input
        ref={rigFileInputRef}
        type="file"
        accept=".rig.json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportRigJsonFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={animImportInputRef}
        type="file"
        accept=".gif,.png,.webp,.jpg,.jpeg,.rig.json,.json,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportAnimationMediaFile(f);
          e.target.value = '';
        }}
      />

      {/* Sprite Sheet Grid Slicer Importer Modal */}
      {spriteSheetImportModal.open && spriteSheetImportModal.imageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Slice Sprite Sheet into Animation Frames"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
        >
          <div className="w-full max-w-md bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden text-xs">
            <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
              <h2 className="font-semibold">Slice Sprite Sheet to Frames</h2>
              <button
                type="button"
                onClick={() => {
                  if (spriteSheetImportModal.imageUrl) URL.revokeObjectURL(spriteSheetImportModal.imageUrl);
                  setSpriteSheetImportModal((p) => ({ ...p, open: false, imageUrl: null }));
                }}
                className="text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="relative rounded border border-[var(--ps-border)] ps-checkerboard overflow-hidden max-h-48 flex items-center justify-center">
                <img
                  src={spriteSheetImportModal.imageUrl}
                  alt={spriteSheetImportModal.fileName}
                  className="max-h-48 object-contain"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--ps-text-muted)]">Columns</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={spriteSheetImportModal.columns}
                    onChange={(e) =>
                      setSpriteSheetImportModal((p) => ({
                        ...p,
                        columns: Math.max(1, Math.min(32, Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--ps-text-muted)]">Rows</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={spriteSheetImportModal.rows}
                    onChange={(e) =>
                      setSpriteSheetImportModal((p) => ({
                        ...p,
                        rows: Math.max(1, Math.min(32, Number(e.target.value) || 1)),
                      }))
                    }
                    className="w-full px-2 py-1 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
                  />
                </label>
              </div>
              <div className="text-[11px] font-mono-num text-[var(--ps-text-muted)]">
                Output: {spriteSheetImportModal.columns * spriteSheetImportModal.rows} frames ·{' '}
                {Math.floor(spriteSheetImportModal.imgWidth / Math.max(1, spriteSheetImportModal.columns))}×
                {Math.floor(spriteSheetImportModal.imgHeight / Math.max(1, spriteSheetImportModal.rows))}px each
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--ps-border)]">
                <button
                  type="button"
                  onClick={() => {
                    if (spriteSheetImportModal.imageUrl) URL.revokeObjectURL(spriteSheetImportModal.imageUrl);
                    setSpriteSheetImportModal((p) => ({ ...p, open: false, imageUrl: null }));
                  }}
                  className="px-3 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSliceSpriteSheet}
                  className="px-3 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-semibold cursor-pointer"
                >
                  Slice &amp; Open in Timeline
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showShortcutsModal && (
        <ShortcutsModal
          shortcuts={shortcuts}
          visibleTools={visibleTools}
          initialTab={shortcutsInitialTab}
          onUpdateShortcuts={setShortcuts}
          onUpdateVisibleTools={setVisibleTools}
          onClose={() => setShowShortcutsModal(false)}
        />
      )}

      {showPrefsModal && (
        <PreferencesModal
          theme={theme}
          locale={locale}
          cursorStyle={cursorStyle}
          colorWheelMode={colorWheelMode}
          studioSettings={studioSettings}
          tabletSettings={tabletSettings}
          workspaceLayout={workspaceLayout}
          showRulers={showRulers}
          showGrid={showGrid}
          memorySummary={memorySummary}
          activeGpuBackend={activeGpuBackend}
          onChangeTheme={setTheme}
          onChangeLocale={setLocale}
          onChangeCursorStyle={setCursorStyle}
          onChangeColorWheelMode={setColorWheelMode}
          onChangeStudioSettings={(patch) => setStudioSettings((s) => sanitizeStudioUserSettings({ ...s, ...patch }))}
          onChangeTabletSettings={(patch) => setTabletSettings((t) => ({ ...t, ...patch }))}
          onToggleFloatingBar={() => setWorkspaceLayout((w) => ({ ...w, showFloatingBar: !w.showFloatingBar }))}
          onToggleOptionsBar={() => setWorkspaceLayout((w) => ({ ...w, showOptionsBar: !w.showOptionsBar }))}
          onToggleRulers={() => setShowRulers((v) => !v)}
          onToggleGrid={() => setShowGrid((v) => !v)}
          onSwapWorkspaceSides={() => setWorkspaceLayout((w) => swapWorkspaceSides(w))}
          onResetWorkspaceLayout={handleResetWorkspaceLayout}
          onPurgeMemory={handlePurgeMemoryCaches}
          onOpenShortcuts={() => {
            setShortcutsInitialTab('shortcuts');
            setShowShortcutsModal(true);
          }}
          onOpenCustomizeToolbar={() => {
            setShortcutsInitialTab('toolbar');
            setShowShortcutsModal(true);
          }}
          onClose={() => setShowPrefsModal(false)}
        />
      )}

      {/* Floating Artist Reference Window (Zoom, Pan, Flip, B&W Value Check, Eyedropper) */}
      {referenceWindowOpen && (
        <FloatingReferenceWindow
          isMobile={isMobileLayout}
          onSampleColor={(hex) => {
            setFgColor(hex);
            showToast(`Sampled ${hex.toUpperCase()} from Reference`);
          }}
          onClose={() => setReferenceWindowOpen(false)}
        />
      )}

      {/* Select & Mask — Refine Edge & Color Range Modal */}
      {refineEdgeModal.open && (
        <RefineEdgeModal
          hasSelection={Boolean(selection)}
          initialMode={refineEdgeModal.mode}
          fgColor={fgColor}
          selection={selection}
          onApplyRefine={handleApplyRefineEdge}
          onApplyColorRange={handleApplyColorRange}
          onClose={() => setRefineEdgeModal((prev) => ({ ...prev, open: false }))}
        />
      )}

      {/* Time-Lapse Process Replay & WebM Export Modal */}
      {timelapseOpen && (
        <TimeLapseModal
          docName={docName}
          docWidth={docWidth}
          docHeight={docHeight}
          frames={timelapseFrames}
          onClearFrames={() => {
            setTimelapseFrames([]);
            showToast('Cleared recorded time-lapse frames');
          }}
          onClose={() => setTimelapseOpen(false)}
        />
      )}

      {/* New Guide Layout Modal */}
      {showGuideLayoutModal && (
        <NewGuideLayoutModal
          docWidth={docWidth}
          docHeight={docHeight}
          onApply={handleApplyNewGuideLayout}
          onClose={() => setShowGuideLayoutModal(false)}
        />
      )}

      {/* Select > Modify (Expand / Contract / Feather / Border) Modal */}
      {selectModifyModal.open && (
        <SelectModifyModal
          initialOp={selectModifyModal.op}
          onApply={handleApplySelectModify}
          onClose={() => setSelectModifyModal((prev) => ({ ...prev, open: false }))}
        />
      )}

      {/* Match Color Modal */}
      {showMatchColorModal && (
        <MatchColorModal
          sources={matchColorSources}
          onApply={handleApplyMatchColor}
          onClose={() => setShowMatchColorModal(false)}
        />
      )}

      {/* Actions (Macro Recorder & Player) Modal */}
      {showActionsModal && (
        <ActionsManagerModal
          actions={[...customActions, ...BUILTIN_STUDIO_ACTIONS]}
          isRecording={isRecordingAction}
          recordingSteps={recordingSteps}
          onStartRecording={() => {
            setRecordingSteps([]);
            setIsRecordingAction(true);
            showToast('Recording Action — run any filters or adjustments, then Save in Actions');
          }}
          onStopAndSaveRecording={(name) => {
            const created: StudioActionMacro = {
              id: uid('act'),
              name,
              createdAt: new Date().toLocaleTimeString(),
              steps: recordingSteps,
            };
            setCustomActions((prev) => [created, ...prev]);
            setIsRecordingAction(false);
            setRecordingSteps([]);
            showToast(`Saved action "${name}" (${created.steps.length} steps)`);
          }}
          onCancelRecording={() => {
            setIsRecordingAction(false);
            setRecordingSteps([]);
            showToast('Discarded action recording');
          }}
          onRunAction={handleRunStudioAction}
          onDeleteAction={(id) => {
            setCustomActions((prev) => prev.filter((a) => a.id !== id));
            showToast('Deleted custom action');
          }}
          onClose={() => setShowActionsModal(false)}
        />
      )}

      {/* Procedural Pattern Fill & New Pattern Fill Layer Modal */}
      {showPatternModal && (
        <PatternFillModal
          defaultFgColor={fgColor}
          defaultBgColor={bgColor}
          onApply={handleApplyPatternFill}
          onClose={() => setShowPatternModal(false)}
        />
      )}

      {/* Automate: Watermark Stamp Studio Modal */}
      {showWatermarkModal && (
        <WatermarkModal
          onApply={handleApplyWatermark}
          onClose={() => setShowWatermarkModal(false)}
        />
      )}

      {/* Automate: Contact Sheet Generator Modal */}
      {showContactSheetModal && (
        <ContactSheetModal
          openTabNames={docTabs.length > 0 ? docTabs.map((t) => t.name) : [docName]}
          onGenerate={handleGenerateContactSheet}
          onClose={() => setShowContactSheetModal(false)}
        />
      )}

      {/* Photoshop Edit > Stroke Selection Modal */}
      {strokeModal.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Stroke Selection"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setStrokeModal((prev) => ({ ...prev, open: false }))}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-xl bg-[var(--ps-bg-panel)] border border-[var(--ps-border)] shadow-2xl overflow-hidden text-[12px]"
          >
            <div className="px-3.5 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
              <span className="font-semibold">Stroke Selection</span>
              <button
                type="button"
                onClick={() => setStrokeModal((prev) => ({ ...prev, open: false }))}
                className="text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-3.5 space-y-3">
              <label className="block space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--ps-text-muted)]">
                  <span>Width</span>
                  <span className="font-mono-num text-[var(--ps-text)]">{strokeModal.width} px</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={40}
                  value={strokeModal.width}
                  onChange={(e) => setStrokeModal((prev) => ({ ...prev, width: Number(e.target.value) }))}
                  className="w-full accent-[var(--ps-accent)]"
                />
              </label>

              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[var(--ps-text-muted)]">Color</span>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="color"
                    value={strokeModal.color}
                    onChange={(e) => setStrokeModal((prev) => ({ ...prev, color: e.target.value }))}
                    className="w-7 h-6 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer"
                  />
                  <span className="font-mono-num text-[11px] uppercase">{strokeModal.color}</span>
                </label>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-[var(--ps-text-muted)]">Location</span>
                <div className="grid grid-cols-3 gap-1">
                  {(['inside', 'center', 'outside'] as const).map((loc) => (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => setStrokeModal((prev) => ({ ...prev, location: loc }))}
                      className={`py-1.5 rounded text-[11px] capitalize cursor-pointer border ${
                        strokeModal.location === loc
                          ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)] font-semibold'
                          : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text)]'
                      }`}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--ps-text-muted)]">
                  <span>Opacity</span>
                  <span className="font-mono-num text-[var(--ps-text)]">{strokeModal.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={strokeModal.opacity}
                  onChange={(e) => setStrokeModal((prev) => ({ ...prev, opacity: Number(e.target.value) }))}
                  className="w-full accent-[var(--ps-accent)]"
                />
              </label>
            </div>
            <div className="px-3.5 py-2.5 bg-[var(--ps-bg-app)] border-t border-[var(--ps-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setStrokeModal((prev) => ({ ...prev, open: false }))}
                className="px-3 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[11px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const opts = {
                    width: strokeModal.width,
                    color: strokeModal.color,
                    location: strokeModal.location,
                    opacity: strokeModal.opacity,
                  };
                  setStrokeModal((prev) => ({ ...prev, open: false }));
                  handleApplyStrokeSelection(opts);
                }}
                className="px-3.5 py-1 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[11px] font-semibold cursor-pointer"
              >
                Apply Stroke
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Canvas Paper & Surface Texture Studio */}
      {showPaperModal && (
        <Suspense fallback={null}>
          <PaperSurfaceModal
            paper={canvasPaper}
            onChange={handleUpdateCanvasPaper}
            onClose={() => setShowPaperModal(false)}
          />
        </Suspense>
      )}

      {/* Document Color & Pixel Statistics Modal */}
      {docStatsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Document Color and Pixel Statistics"
          data-testid="doc-stats-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-sm bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded-md shadow-2xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--ps-text)]">Document Color & Pixel Statistics</h2>
              <button
                type="button"
                aria-label="Close statistics modal"
                onClick={() => setDocStatsModal(null)}
                className="text-xs px-1.5 py-0.5 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 space-y-2 text-[11.5px]">
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 rounded bg-[var(--ps-bg-control)]">
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Dimensions</div>
                  <div className="font-mono-num font-semibold">{docWidth} × {docHeight} px</div>
                </div>
                <div className="p-2 rounded bg-[var(--ps-bg-control)]">
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Total Pixels</div>
                  <div className="font-mono-num font-semibold">{docStatsModal.totalPixels.toLocaleString()}</div>
                </div>
                <div className="p-2 rounded bg-[var(--ps-bg-control)]">
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Opaque Coverage</div>
                  <div className="font-mono-num font-semibold">{(100 - docStatsModal.transparentPercent).toFixed(1)}%</div>
                </div>
                <div className="p-2 rounded bg-[var(--ps-bg-control)]">
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Transparent Area</div>
                  <div className="font-mono-num font-semibold">{docStatsModal.transparentPercent}%</div>
                </div>
                <div className="p-2 rounded bg-[var(--ps-bg-control)]">
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Unique Color Bins</div>
                  <div className="font-mono-num font-semibold">{docStatsModal.approxUniqueColors.toLocaleString()}</div>
                </div>
                <div className="p-2 rounded bg-[var(--ps-bg-control)]">
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Mean Luminance</div>
                  <div className="font-mono-num font-semibold">{docStatsModal.averageLuminance} / 255</div>
                </div>
                <div className="p-2 rounded bg-[var(--ps-bg-control)]">
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Dynamic Range</div>
                  <div className="font-mono-num font-semibold">
                    {docStatsModal.minLuminance} – {docStatsModal.maxLuminance}
                  </div>
                </div>
                <div className="p-2 rounded bg-[var(--ps-bg-control)]">
                  <div className="text-[10px] text-[var(--ps-text-muted)]">Est. Layer RAM</div>
                  <div className="font-mono-num font-semibold">{docStatsModal.estimatedRamMB} MB ({layers.length} layers)</div>
                </div>
              </div>
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => setDocStatsModal(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dominant Color Palette Extractor Modal */}
      {paletteModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Extracted Dominant Color Palette"
          data-testid="palette-extract-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4"
        >
          <div className="shoal-modal w-full max-w-md rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--ps-text)]">Dominant Color Palette ({paletteModal.length} Swatches)</h2>
              <button
                type="button"
                aria-label="Close dominant palette modal"
                onClick={() => setPaletteModal(null)}
                className="text-xs px-1.5 py-0.5 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-4 space-y-3 text-[11.5px]">
              <p className="text-[10.5px] text-[var(--ps-text-muted)]">
                Click any extracted swatch to load it as your active Foreground Color, or add the full palette to your Recent Swatches.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {paletteModal.map((sw) => (
                  <button
                    key={sw.hex}
                    type="button"
                    onClick={() => {
                      setFgColor(sw.hex);
                      showToast(`Loaded ${sw.hex.toUpperCase()} (${sw.percent}%)`);
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-lg bg-[var(--ps-bg-app)] border border-[var(--ps-border-subtle)] hover:border-[var(--ps-accent-bright)] transition-colors text-left cursor-pointer"
                  >
                    <span
                      className="w-8 h-8 rounded-md border border-white/15 shrink-0"
                      style={{ backgroundColor: sw.hex }}
                    />
                    <div className="min-w-0">
                      <div className="font-mono-num font-semibold text-[11px] uppercase text-[var(--ps-text)]">{sw.hex}</div>
                      <div className="text-[10px] text-[var(--ps-text-muted)] font-mono-num">{sw.percent}% coverage</div>
                    </div>
                  </button>
                ))}
              </div>
              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[var(--ps-border-subtle)]">
                <button
                  type="button"
                  onClick={() => {
                    const hexes = paletteModal.map((s) => s.hex.toLowerCase());
                    setRecentColors((prev) => [
                      ...hexes,
                      ...prev.filter((c) => !hexes.includes(c.toLowerCase())),
                    ].slice(0, 8));
                    showToast(`Added ${paletteModal.length} dominant colors to Swatches`);
                    setPaletteModal(null);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white cursor-pointer"
                >
                  Add All to Swatches
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteModal(null)}
                  className="px-3 py-1.5 text-xs rounded-md bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Isolated Configurable MCP Server Settings Modal */}
      {showMcpSettingsModal && (
        <Suspense fallback={null}>
          <McpSettingsModal
            config={mcp.config}
            endpointUrl={mcp.endpointUrl}
            bearerToken={mcp.bearerToken}
            bridgeConnected={mcp.bridgeConnected}
            busy={mcp.busy}
            lastError={mcp.lastError}
            auditLog={mcp.auditLog}
            onToggleEnabled={mcp.setMcpEnabled}
            onUpdateConfig={mcp.updateConfig}
            onRotateToken={mcp.rotateToken}
            onRevokeSession={mcp.revokeSession}
            onClearAuditLog={mcp.clearAuditLog}
            onClose={() => setShowMcpSettingsModal(false)}
          />
        </Suspense>
      )}

      {/* Smart Setting-Conflict Coach with 1-Click Fix */}
      <SmartCoachBanner
        feedback={settingConflict}
        onAction={handleResolveSettingConflict}
        onDismiss={() => setSettingConflict(null)}
      />

      {/* Non-intrusive Studio Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed max-md:top-14 max-md:bottom-auto md:bottom-[104px] left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-lg shoal-glass text-[12px] text-[var(--ps-text)] shadow-2xl pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
