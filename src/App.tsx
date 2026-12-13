import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdjustmentKind,
  AuthUser,
  BrushSettings,
  CloudProjectSummary,
  ExportFormat,
  FilterDialogType,
  FreeTransformState,
  HistorySnapshot,
  Layer,
  LocaleCode,
  SelectionRegion,
  ShortcutBinding,
  SymmetryMode,
  ToolId,
  TracingReferenceState,
  UITheme,
  VectorAnchor,
  VectorShape,
} from './types/editor';
import { createDefaultLayerEffects } from './types/editor';
import {
  buildSerializedProject,
  cloneCanvas,
  compositeDocument,
  createOffscreenCanvas,
  deserializeLayers,
  drawSingleLayer,
  generateLayerThumbnail,
} from './engine/compositor';
import type { ChannelVisibility } from './engine/compositor';
import { ADJUSTMENT_LABELS, ALL_ADJUSTMENT_KINDS, createDefaultAdjustmentData } from './engine/adjustments';
import {
  applyBrightnessContrast,
  applyFindEdges,
  applyGrayscale,
  applyInvert,
  applySepia,
} from './engine/filters';
import { BRUSH_PRESETS, createDefaultBrushSettings, drawBrushDab, drawBrushSegment } from './engine/brush';
import type { BrushPreset } from './engine/brush';
import { exportDocumentToPsd, importPsdFromBuffer } from './engine/psd';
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
  getPresetLayout,
  moveDockSection,
  reorderDockSection,
  resetWorkspaceLayout,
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
import { vectorShapesToSvg } from './engine/vector';
import { generateVectorInkSplat } from './engine/vectorTrace';
import { DEFAULT_TABLET_SETTINGS } from './engine/tablet';
import type { TabletSettings } from './engine/tablet';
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
import { CanvasViewport } from './components/CanvasViewport';
import { RightPanels } from './components/RightPanels';
import { FilterModal, runFilterOnPixels } from './components/FilterModal';
import type { FilterParams } from './components/FilterModal';
import { CameraRawModal } from './components/CameraRawModal';
import { CurvesModal } from './components/CurvesModal';
import { LiquifyModal } from './components/LiquifyModal';
import { ResizeModal } from './components/ResizeModal';
import type { AnchorPosition } from './components/ResizeModal';
import { ContextMenu } from './components/ContextMenu';
import type { ContextMenuItem, ContextMenuState } from './components/ContextMenu';
import { VectorTraceModal } from './components/VectorTraceModal';
import { BrushStudioModal } from './components/BrushStudioModal';
import { CommandPaletteModal, type CommandPaletteItem } from './components/CommandPaletteModal';
import {
  CloudModal,
  CollabModal,
  ExportModal,
  NewDocModal,
  PreferencesModal,
  ShortcutsModal,
} from './components/StudioModals';

import samplePavilionUrl from './assets/images/sample_editorial_photo_1797175685409.jpg';

const MAX_HISTORY = 25;

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createInitialLayers(width: number, height: number): Layer[] {
  const bgCanvas = createOffscreenCanvas(width, height);
  const bgCtx = bgCanvas.getContext('2d', { willReadFrequently: true });
  if (bgCtx) {
    const grad = bgCtx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.5, '#334155');
    grad.addColorStop(1, '#0f172a');
    bgCtx.fillStyle = grad;
    bgCtx.fillRect(0, 0, width, height);
  }

  const paintCanvas = createOffscreenCanvas(width, height);

  const vectorLayer: Layer = {
    id: 'lyr_vector_frame',
    name: 'Architectural Frame',
    type: 'vector',
    visible: true,
    locked: false,
    opacity: 85,
    fillOpacity: 100,
    blendMode: 'normal',
    x: 0,
    y: 0,
    width,
    height,
    canvas: createOffscreenCanvas(width, height),
    maskEnabled: false,
    vectorShapes: [
      {
        id: 'shp_frame_1',
        kind: 'rect',
        x: 42,
        y: 42,
        width: width - 84,
        height: height - 84,
        fill: '#ffffff',
        fillEnabled: false,
        stroke: 'rgba(255,255,255,0.45)',
        strokeWidth: 2,
        cornerRadius: 0,
        sides: 4,
      },
    ],
    effects: createDefaultLayerEffects(),
  };

  const titleEffects = createDefaultLayerEffects();
  titleEffects.dropShadow = { enabled: true, color: 'rgba(0,0,0,0.65)', blur: 18, offsetX: 0, offsetY: 4, opacity: 70 };

  const textLayer: Layer = {
    id: 'lyr_title_type',
    name: 'Editorial Title',
    type: 'text',
    visible: true,
    locked: false,
    opacity: 96,
    fillOpacity: 100,
    blendMode: 'normal',
    x: 0,
    y: 0,
    width,
    height,
    canvas: createOffscreenCanvas(width, height),
    maskEnabled: false,
    textData: {
      content: 'COASTAL PAVILION',
      fontFamily: 'Plus Jakarta Sans',
      fontSize: 44,
      fontWeight: '700',
      fontStyle: 'normal',
      color: '#ffffff',
      align: 'left',
      letterSpacing: 2,
      lineHeight: 1.2,
      x: 72,
      y: height - 130,
    },
    effects: titleEffects,
  };

  const paintLayer: Layer = {
    id: 'lyr_retouch_paint',
    name: 'Retouch & Paint',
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
    name: 'Background Photo',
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

  const all = [textLayer, vectorLayer, paintLayer, bgLayer];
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

function applySelectionClip(ctx: CanvasRenderingContext2D, selection: SelectionRegion, offsetX: number, offsetY: number): void {
  ctx.beginPath();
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
  ctx.clip();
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

  // Document State
  const [docId, setDocId] = useState<string>(() => uid('prj'));
  const [docName, setDocName] = useState('Coastal_Pavilion');
  const [docWidth, setDocWidth] = useState(1280);
  const [docHeight, setDocHeight] = useState(720);
  const [dpi, setDpi] = useState(72);
  const [layers, setLayers] = useState<Layer[]>(() => createInitialLayers(1280, 720));
  const [activeLayerId, setActiveLayerId] = useState<string>('lyr_retouch_paint');
  const [compositeTrigger, setCompositeTrigger] = useState(0);

  // Viewport, Artist View Controls & Guides
  const [zoom, setZoom] = useState(0.72);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [viewportSize, setViewportSize] = useState({ width: 900, height: 620 });
  const [showRulers, setShowRulers] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [viewRotationDeg, setViewRotationDeg] = useState(0);
  const [viewFlipX, setViewFlipX] = useState(false);
  const [grayscaleProof, setGrayscaleProof] = useState(false);
  const [showRightPanel, setShowRightPanel] = useState(false);
  const [hideChrome, setHideChrome] = useState(false);
  const [workspaceLayout, setWorkspaceLayout] = useState<WorkspaceLayoutState>(() =>
    sanitizeWorkspaceLayout(readStoredJson('shoal_workspace_layout', null)),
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
  const [fgColor, setFgColorState] = useState('#38bdf8');
  const [recentColors, setRecentColors] = useState<string[]>([
    '#38bdf8',
    '#f59e0b',
    '#10b981',
    '#f43f5e',
    '#a855f7',
    '#ffffff',
  ]);
  const setFgColor = useCallback((hex: string) => {
    setFgColorState(hex);
    setRecentColors((prev) => {
      const normalized = hex.toLowerCase();
      return [normalized, ...prev.filter((c) => c.toLowerCase() !== normalized)].slice(0, 8);
    });
  }, []);
  const [bgColor, setBgColor] = useState('#111827');
  const [brush, setBrush] = useState<BrushSettings>(() => createDefaultBrushSettings());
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
  });
  const [tolerance, setTolerance] = useState(36);
  const [gradientPresetId, setGradientPresetId] = useState('golden-hour');
  const [gradientRadial, setGradientRadial] = useState(false);

  // Right Panel Tabs (Navigator immediately accessible in top panel)
  const [topTab, setTopTab] = useState<'color' | 'swatches' | 'gradients' | 'navigator'>('color');
  const [midTab, setMidTab] = useState<'properties' | 'brush' | 'histogram'>('properties');
  const [bottomTab, setBottomTab] = useState<'layers' | 'channels' | 'paths' | 'history' | 'collab'>('layers');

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
  const [showPrefsModal, setShowPrefsModal] = useState(false);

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

  // Toast & Refs
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);
  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const clipboardCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyLayersPoolRef = useRef<Map<string, Layer[]>>(new Map());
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
    );
    if (theme === 'light') {
      root.classList.add('theme-light');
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
      localStorage.setItem('shoal_workspace_layout', JSON.stringify(workspaceLayout));
    } catch {
      // ignore
    }
  }, [locale, shortcuts, visibleTools, tabletSettings, workspaceLayout]);

  const fitCanvasToViewport = useCallback((w: number, h: number) => {
    const availW = window.innerWidth >= 1024 ? window.innerWidth - 380 : window.innerWidth - 72;
    const availH = window.innerHeight - 150;
    const fit = Math.min(availW / Math.max(1, w), availH / Math.max(1, h), 1.0);
    setZoom(Math.max(0.2, Number((fit * 0.92).toFixed(2))));
    setPan({ x: 0, y: 0 });
  }, []);

  const cloneLayersForHistory = useCallback((sourceLayers: Layer[]): Layer[] => {
    return sourceLayers.map((l) => ({
      ...l,
      canvas: cloneCanvas(l.canvas),
      maskCanvas: l.maskCanvas ? cloneCanvas(l.maskCanvas) : undefined,
      vectorShapes: l.vectorShapes ? JSON.parse(JSON.stringify(l.vectorShapes)) : undefined,
      textData: l.textData ? { ...l.textData } : undefined,
      adjustment: l.adjustment ? { ...l.adjustment } : undefined,
      effects: JSON.parse(JSON.stringify(l.effects)),
    }));
  }, []);

  // Zero-freeze in-memory GPU canvas snapshot history (avoids synchronous PNG toDataURL after every stroke)
  const pushHistory = useCallback(
    (label: string, targetLayers: Layer[], w: number, h: number, activeId: string) => {
      const snapId = uid('hist');
      historyLayersPoolRef.current.set(snapId, cloneLayersForHistory(targetLayers));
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
        const next = [...sliced, snap].slice(-MAX_HISTORY);
        const keepIds = new Set(next.map((s) => s.id));
        for (const id of historyLayersPoolRef.current.keys()) {
          if (!keepIds.has(id)) historyLayersPoolRef.current.delete(id);
        }
        setHistoryIndex(next.length - 1);
        return next;
      });
    },
    [historyIndex, cloneLayersForHistory],
  );

  // Load high-res coastal pavilion starter into Background layer
  useEffect(() => {
    fitCanvasToViewport(1280, 720);
    const img = new Image();
    img.onload = () => {
      setLayers((prev) => {
        const next = prev.map((l) => {
          if (l.id !== 'lyr_background') return l;
          const ctx = l.canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.clearRect(0, 0, l.width, l.height);
            const scale = Math.max(l.width / img.width, l.height / img.height);
            const dw = img.width * scale;
            const dh = img.height * scale;
            ctx.drawImage(img, (l.width - dw) / 2, (l.height - dh) / 2, dw, dh);
          }
          return { ...l, thumbnail: generateLayerThumbnail(l, 1280, 720) };
        });
        const initId = uid('hist');
        historyLayersPoolRef.current.clear();
        historyLayersPoolRef.current.set(initId, cloneLayersForHistory(next));
        setHistory([
          {
            id: initId,
            label: 'Open Coastal_Pavilion.psd',
            timestamp: Date.now(),
            width: 1280,
            height: 720,
            activeLayerId: 'lyr_retouch_paint',
            layers: [],
          },
        ]);
        setHistoryIndex(0);
        return next;
      });
      setCompositeTrigger((c) => c + 1);
    };
    img.src = samplePavilionUrl;
  }, [fitCanvasToViewport, cloneLayersForHistory]);

  // Load offline local vault list on mount
  const refreshOfflineList = useCallback(async () => {
    const list = await listOfflineProjects();
    setOfflineProjects(list);
  }, []);

  useEffect(() => {
    refreshOfflineList();
  }, [refreshOfflineList]);

  // Remote Collaboration Event Handler (active ONLY in Shared Workspace mode)
  const handleRemoteEvent = useCallback(
    (evt: RemoteCanvasEvent) => {
      if (evt.action === 'stroke:commit' && evt.payload?.layerId && evt.payload?.stroke) {
        const { layerId, stroke } = evt.payload;
        const target = layersRef.current.find((l) => l.id === layerId && l.type === 'raster');
        if (target) {
          const ctx = target.canvas.getContext('2d');
          if (ctx && Array.isArray(stroke.points) && stroke.points.length > 0) {
            const mode = stroke.tool === 'eraser' ? 'eraser' : stroke.tool === 'pencil' ? 'pencil' : 'brush';
            drawBrushDab(ctx, { x: stroke.points[0].x, y: stroke.points[0].y, color: stroke.color, brush: stroke.brush, mode });
            for (let i = 1; i < stroke.points.length; i++) {
              drawBrushSegment(ctx, stroke.points[i - 1], stroke.points[i], stroke.color, stroke.brush, mode);
            }
            setCompositeTrigger((c) => c + 1);
          }
        }
      } else if (evt.action === 'layer:update' && evt.payload?.id) {
        setLayers((prev) => prev.map((l) => (l.id === evt.payload.id ? { ...l, ...evt.payload.patch } : l)));
        setCompositeTrigger((c) => c + 1);
      } else if (evt.action === 'vector:add' && evt.payload?.shape) {
        setLayers((prev) => {
          const shape = evt.payload.shape as VectorShape;
          const vecLayer: Layer = {
            id: evt.payload.layerId || uid('lyr_vec'),
            name: `Shared ${shape.kind}`,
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
            canvas: createOffscreenCanvas(docWidth, docHeight),
            maskEnabled: false,
            vectorShapes: [shape],
            effects: createDefaultLayerEffects(),
          };
          if (prev.some((l) => l.id === vecLayer.id)) return prev;
          vecLayer.thumbnail = generateLayerThumbnail(vecLayer, docWidth, docHeight);
          return [vecLayer, ...prev];
        });
        setCompositeTrigger((c) => c + 1);
      }
    },
    [docWidth, docHeight],
  );

  const collab = useCollaboration({
    roomId: workspaceCode || 'personal',
    userName: user?.name || collabName,
    userColor: user?.color || '#31A8FF',
    enabled: workspaceMode === 'shared' && Boolean(workspaceCode) && isOnline,
    onRemoteEvent: handleRemoteEvent,
  });

  // Shared Workspace Switcher API calls
  const handleCreateSharedWorkspace = useCallback(
    async (wsName: string, displayName: string): Promise<string | null> => {
      try {
        setCollabName(displayName);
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
        setWorkspaceMode('shared');
        setWorkspaceCode(code);
        setWorkspaceName(data.workspace.name || wsName);
        const url = new URL(window.location.href);
        url.searchParams.set('workspace', code);
        window.history.replaceState({}, '', url.toString());
        showToast(`Created Shared Workspace ${code} — send code to teammates!`);
        return null;
      } catch {
        return 'Network error while creating shared workspace.';
      }
    },
    [docId, docName, docWidth, docHeight, dpi, activeLayerId, authToken, showToast],
  );

  const handleJoinSharedWorkspace = useCallback(
    async (code: string, displayName: string): Promise<string | null> => {
      try {
        const clean = code.trim().toUpperCase();
        setCollabName(displayName);
        const res = await fetch(`/api/workspaces/${encodeURIComponent(clean)}`);
        const data = await res.json();
        if (!res.ok) return data.error || 'Shared workspace code not found.';
        const ws = data.workspace;
        if (ws.payload && Array.isArray(ws.payload.layers) && ws.payload.layers.length > 0) {
          const restored = await deserializeLayers(ws.payload.layers, ws.payload.width, ws.payload.height);
          setDocId(ws.payload.id || uid('prj'));
          setDocName(ws.payload.name || ws.name || 'Shared_Document');
          setDocWidth(ws.payload.width);
          setDocHeight(ws.payload.height);
          setDpi(ws.payload.dpi || 72);
          setLayers(restored);
          setActiveLayerId(ws.payload.activeLayerId || restored[0]?.id || '');
          setCompositeTrigger((c) => c + 1);
          fitCanvasToViewport(ws.payload.width, ws.payload.height);
        }
        setWorkspaceMode('shared');
        setWorkspaceCode(ws.code);
        setWorkspaceName(ws.name || 'Shared Workspace');
        const url = new URL(window.location.href);
        url.searchParams.set('workspace', ws.code);
        window.history.replaceState({}, '', url.toString());
        showToast(`Switched to Shared Workspace ${ws.code}`);
        return null;
      } catch {
        return 'Network error while joining shared workspace.';
      }
    },
    [fitCanvasToViewport, showToast],
  );

  const handleSwitchToPersonal = useCallback(() => {
    setWorkspaceMode('personal');
    setWorkspaceCode(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('workspace');
    url.searchParams.delete('room');
    window.history.replaceState({}, '', url.toString());
    showToast('Switched to Personal Local Workspace');
  }, [showToast]);

  const handleSyncWorkspaceSnapshot = useCallback(async () => {
    if (workspaceMode !== 'shared' || !workspaceCode) return;
    try {
      const serialized = buildSerializedProject(docId, docName, docWidth, docHeight, dpi, activeLayerId, layersRef.current);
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
  }, [workspaceMode, workspaceCode, docId, docName, docWidth, docHeight, dpi, activeLayerId, showToast]);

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
      setLayers((prev) =>
        prev.map((l) => {
          if (l.id !== id) return l;
          const updated = { ...l, ...patch };
          updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
          return updated;
        }),
      );
      setCompositeTrigger((c) => c + 1);
      setCloudSynced(false);
      if (broadcast && workspaceMode === 'shared') {
        const safePatch: Record<string, unknown> = {};
        if (patch.visible !== undefined) safePatch.visible = patch.visible;
        if (patch.opacity !== undefined) safePatch.opacity = patch.opacity;
        if (patch.fillOpacity !== undefined) safePatch.fillOpacity = patch.fillOpacity;
        if (patch.blendMode !== undefined) safePatch.blendMode = patch.blendMode;
        if (patch.x !== undefined) safePatch.x = patch.x;
        if (patch.y !== undefined) safePatch.y = patch.y;
        if (patch.textData !== undefined) safePatch.textData = patch.textData;
        if (Object.keys(safePatch).length > 0) {
          collab.broadcastEvent('layer:update', { id, patch: safePatch });
        }
      }
    },
    [docWidth, docHeight, workspaceMode, collab],
  );

  const addRasterLayer = useCallback(() => {
    const newLayer: Layer = {
      id: uid('lyr'),
      name: `Layer ${layersRef.current.length + 1}`,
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
    setLayers(next);
    setActiveLayerId(newLayer.id);
    setEditingMask(false);
    setCompositeTrigger((c) => c + 1);
    pushHistory(`New ${newLayer.name}`, next, docWidth, docHeight, newLayer.id);
    showToast(`Added ${newLayer.name}`);
  }, [docWidth, docHeight, pushHistory, showToast]);

  const addVectorLayer = useCallback(() => {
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
      canvas: createOffscreenCanvas(docWidth, docHeight),
      maskEnabled: false,
      vectorShapes: [],
      effects: createDefaultLayerEffects(),
    };
    const next = [newLayer, ...layersRef.current];
    setLayers(next);
    setActiveLayerId(newLayer.id);
    setEditingMask(false);
    setActiveTool('shape-rect');
    pushHistory(`New ${newLayer.name}`, next, docWidth, docHeight, newLayer.id);
    showToast('Added Vector Layer — drag on canvas to draw shapes');
  }, [docWidth, docHeight, pushHistory, showToast]);

  const addAdjustmentLayer = useCallback(
    (kind: AdjustmentKind) => {
      const label = ADJUSTMENT_LABELS[kind];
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
      };
      const activeIdx = layersRef.current.findIndex((l) => l.id === activeLayerId);
      const next = [...layersRef.current];
      next.splice(activeIdx >= 0 ? activeIdx : 0, 0, newLayer);
      setLayers(next);
      setActiveLayerId(newLayer.id);
      setEditingMask(false);
      setMidTab('properties');
      setShowRightPanel(true);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Add ${label} Adjustment`, next, docWidth, docHeight, newLayer.id);
      showToast(`Added live ${label} Adjustment Layer`);
    },
    [activeLayerId, docWidth, docHeight, pushHistory, showToast],
  );

  const addLayerGroup = useCallback(() => {
    const groupCount = layersRef.current.filter((l) => l.type === 'group').length + 1;
    const groupId = uid('grp');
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
    };
    const activeIdx = layersRef.current.findIndex((l) => l.id === activeLayerId);
    const active = activeIdx >= 0 ? layersRef.current[activeIdx] : null;
    let next: Layer[];
    if (active && active.type !== 'group' && !active.parentId) {
      next = layersRef.current.map((l) => (l.id === active.id ? { ...l, parentId: groupId } : l));
      next.splice(activeIdx, 0, groupLayer);
    } else {
      next = [groupLayer, ...layersRef.current];
    }
    setLayers(next);
    setActiveLayerId(groupId);
    setEditingMask(false);
    setCompositeTrigger((c) => c + 1);
    pushHistory(`New ${groupLayer.name}`, next, docWidth, docHeight, groupId);
    showToast(`Created ${groupLayer.name}`);
  }, [activeLayerId, docWidth, docHeight, pushHistory, showToast]);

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
        setLayers(next);
        setActiveLayerId(layerId);
        setEditingMask(true);
        setCompositeTrigger((c) => c + 1);
        pushHistory(`Add Layer Mask (${target.name})`, next, docWidth, docHeight, layerId);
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
    [docWidth, docHeight, pushHistory, showToast],
  );

  const removeLayerMask = useCallback(
    (layerId: string) => {
      const next = layersRef.current.map((l) =>
        l.id === layerId ? { ...l, maskEnabled: false, maskCanvas: undefined } : l,
      );
      setLayers(next);
      setEditingMask(false);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Remove Layer Mask', next, docWidth, docHeight, layerId);
      showToast('Removed Layer Mask');
    },
    [docWidth, docHeight, pushHistory, showToast],
  );

  const placeTextLayer = useCallback(
    (x: number, y: number, content: string) => {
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
        canvas: createOffscreenCanvas(docWidth, docHeight),
        maskEnabled: false,
        textData: {
          content,
          fontFamily: textOpts.fontFamily,
          fontSize: textOpts.fontSize,
          fontWeight: textOpts.fontWeight,
          fontStyle: textOpts.fontStyle,
          color: fgColor,
          align: textOpts.align,
          letterSpacing: 0,
          lineHeight: 1.25,
          x,
          y,
        },
        effects: createDefaultLayerEffects(),
      };
      newLayer.thumbnail = generateLayerThumbnail(newLayer, docWidth, docHeight);
      const next = [newLayer, ...layersRef.current];
      setLayers(next);
      setActiveLayerId(newLayer.id);
      setEditingMask(false);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Type "${content.slice(0, 14)}"`, next, docWidth, docHeight, newLayer.id);
      showToast('Created Type Layer');
    },
    [docWidth, docHeight, textOpts, fgColor, pushHistory, showToast],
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
          canvas: createOffscreenCanvas(docWidth, docHeight),
          maskEnabled: false,
          vectorShapes: [shape],
          effects: createDefaultLayerEffects(),
        };
        newLayer.thumbnail = generateLayerThumbnail(newLayer, docWidth, docHeight);
        next = [newLayer, ...layersRef.current];
      }

      setLayers(next);
      setActiveLayerId(targetId);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Add Vector ${shape.kind}`, next, docWidth, docHeight, targetId);
      if (workspaceMode === 'shared') {
        collab.broadcastEvent('vector:add', { layerId: targetId, shape });
      }
    },
    [activeLayerId, docWidth, docHeight, pushHistory, workspaceMode, collab],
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
        canvas: createOffscreenCanvas(docWidth, docHeight),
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

  // Free Transform (Ctrl+T)
  const startFreeTransform = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active || active.locked) {
      showToast('Select an unlocked layer to Free Transform');
      return;
    }
    setFreeTransform({
      layerId: active.id,
      x: active.x,
      y: active.y,
      width: active.width || docWidth,
      height: active.height || docHeight,
      scaleX: 1,
      scaleY: 1,
      rotationDeg: 0,
    });
    showToast('Free Transform active — drag handles, then press Enter to commit');
  }, [activeLayerId, docWidth, docHeight, showToast]);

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
    const next = layersRef.current.map((l) => {
      if (l.id !== target.id) return l;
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
    pushHistory('Free Transform', next, docWidth, docHeight, target.id);
    showToast('Committed Free Transform');
  }, [freeTransform, docWidth, docHeight, pushHistory, showToast]);

  // Clipboard Copy / Cut / Paste + Fill / Clear with Selection Support
  const clearSelectionOrLayer = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active || active.locked || active.type !== 'raster') return;
    const ctx = active.canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    if (selection) {
      applySelectionClip(ctx, selection, active.x, active.y);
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
    showToast(selection ? 'Cleared selected pixels' : `Cleared ${active.name}`);
  }, [activeLayerId, selection, docWidth, docHeight, pushHistory, showToast]);

  const fillSelectionOrLayer = useCallback(
    (colorHex: string, label: string) => {
      const active = layersRef.current.find((l) => l.id === activeLayerId);
      if (!active || active.locked || active.type !== 'raster') return;
      const targetCanvas = editingMask && active.maskEnabled && active.maskCanvas ? active.maskCanvas : active.canvas;
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      if (selection) applySelectionClip(ctx, selection, active.x, active.y);
      ctx.fillStyle = colorHex;
      ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      ctx.restore();
      const next = layersRef.current.map((l) =>
        l.id === active.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(label, next, docWidth, docHeight, active.id);
      showToast(label);
    },
    [activeLayerId, editingMask, selection, docWidth, docHeight, pushHistory, showToast],
  );

  const handleCopy = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active) return;
    const clip = createOffscreenCanvas(docWidth, docHeight);
    const ctx = clip.getContext('2d');
    if (!ctx) return;
    ctx.save();
    if (selection) applySelectionClip(ctx, selection, 0, 0);
    drawSingleLayer(ctx, active);
    ctx.restore();
    clipboardCanvasRef.current = clip;
    showToast(selection ? 'Copied selection' : `Copied "${active.name}"`);
  }, [activeLayerId, docWidth, docHeight, selection, showToast]);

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
    };
    pasted.thumbnail = generateLayerThumbnail(pasted, docWidth, docHeight);
    const next = [pasted, ...layersRef.current];
    setLayers(next);
    setActiveLayerId(pasted.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Paste Layer', next, docWidth, docHeight, pasted.id);
    showToast('Pasted into new layer');
  }, [docWidth, docHeight, pushHistory, showToast]);

  const duplicateActiveLayer = useCallback(() => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (!active) return;
    const copy: Layer = {
      ...active,
      id: uid('lyr'),
      name: `${active.name} copy`,
      canvas: cloneCanvas(active.canvas),
      maskCanvas: active.maskCanvas ? cloneCanvas(active.maskCanvas) : undefined,
      vectorShapes: active.vectorShapes ? JSON.parse(JSON.stringify(active.vectorShapes)) : undefined,
      textData: active.textData ? { ...active.textData } : undefined,
      effects: JSON.parse(JSON.stringify(active.effects)),
    };
    const idx = layersRef.current.findIndex((l) => l.id === active.id);
    const next = [...layersRef.current];
    next.splice(Math.max(0, idx), 0, copy);
    setLayers(next);
    setActiveLayerId(copy.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory(`Duplicate ${active.name}`, next, docWidth, docHeight, copy.id);
    showToast(`Duplicated ${active.name}`);
  }, [activeLayerId, docWidth, docHeight, pushHistory, showToast]);

  const deleteLayer = useCallback(
    (id: string) => {
      if (layersRef.current.length <= 1) return;
      const next = layersRef.current.filter((l) => l.id !== id);
      const nextActive = next[0].id;
      setLayers(next);
      setActiveLayerId(nextActive);
      setEditingMask(false);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Delete Layer', next, docWidth, docHeight, nextActive);
    },
    [docWidth, docHeight, pushHistory],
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
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Reorder Layer', next, docWidth, docHeight, id);
    },
    [docWidth, docHeight, pushHistory],
  );

  const rasterizeLayer = useCallback(
    (id: string) => {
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
        return raster;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory('Rasterize Layer', next, docWidth, docHeight, id);
      showToast('Rasterized layer to pixels');
    },
    [docWidth, docHeight, pushHistory, showToast],
  );

  const mergeDown = useCallback(() => {
    const idx = layersRef.current.findIndex((l) => l.id === activeLayerId);
    if (idx === -1 || idx >= layersRef.current.length - 1) return;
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
    setLayers(next);
    setActiveLayerId(merged.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Merge Down', next, docWidth, docHeight, merged.id);
    showToast('Merged layer down');
  }, [activeLayerId, docWidth, docHeight, pushHistory, showToast]);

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
    setLayers([flat]);
    setActiveLayerId(flat.id);
    setCompositeTrigger((c) => c + 1);
    pushHistory('Flatten Image', [flat], docWidth, docHeight, flat.id);
    showToast('Flattened all visible layers');
  }, [docWidth, docHeight, pushHistory, showToast]);

  // History Jump / Undo / Redo (instant in-memory canvas pool with serialized fallback)
  const jumpToHistory = useCallback(
    async (index: number) => {
      if (index < 0 || index >= history.length) return;
      const snap = history[index];
      const cached = historyLayersPoolRef.current.get(snap.id);
      const restored = cached
        ? cloneLayersForHistory(cached)
        : await deserializeLayers(snap.layers, snap.width, snap.height);
      setDocWidth(snap.width);
      setDocHeight(snap.height);
      setLayers(restored);
      setActiveLayerId(snap.activeLayerId);
      setHistoryIndex(index);
      setCompositeTrigger((c) => c + 1);
    },
    [history, cloneLayersForHistory],
  );

  const handleUndo = useCallback(() => {
    if (historyIndex > 0) jumpToHistory(historyIndex - 1);
  }, [historyIndex, jumpToHistory]);

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) jumpToHistory(historyIndex + 1);
  }, [historyIndex, history.length, jumpToHistory]);

  useEffect(() => {
    const onResize = () => fitCanvasToViewport(docWidth, docHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [fitCanvasToViewport, docWidth, docHeight]);

  const isCanvasNonEmpty = (canvas: HTMLCanvasElement): boolean => {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    const stepX = Math.max(1, Math.floor(canvas.width / 24));
    const stepY = Math.max(1, Math.floor(canvas.height / 24));
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let y = 0; y < canvas.height; y += stepY) {
      for (let x = 0; x < canvas.width; x += stepX) {
        if (data[(y * canvas.width + x) * 4 + 3] > 0) return true;
      }
    }
    return false;
  };

  const getTargetRasterLayer = useCallback((): Layer | null => {
    const active = layersRef.current.find((l) => l.id === activeLayerId);
    if (active && active.type === 'raster' && isCanvasNonEmpty(active.canvas)) return active;
    const nonEmptyRaster = layersRef.current.find((l) => l.type === 'raster' && isCanvasNonEmpty(l.canvas));
    if (nonEmptyRaster) return nonEmptyRaster;
    return layersRef.current.find((l) => l.type === 'raster') || null;
  }, [activeLayerId]);

  const applyFilterDialog = useCallback(
    (type: FilterDialogType, params: FilterParams, title: string) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      const processed = runFilterOnPixels(type, img.data, target.canvas.width, target.canvas.height, params);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), target.canvas.width, target.canvas.height), 0, 0);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setActiveFilterModal(null);
      pushHistory(title, next, docWidth, docHeight, target.id);
      showToast(`Applied ${title}`);
    },
    [getTargetRasterLayer, docWidth, docHeight, pushHistory, showToast],
  );

  const applyQuickFilter = useCallback(
    (kind: 'invert' | 'grayscale' | 'sepia' | 'find-edges' | 'auto-contrast') => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      let out: Uint8ClampedArray;
      if (kind === 'invert') out = applyInvert(img.data);
      else if (kind === 'grayscale') out = applyGrayscale(img.data);
      else if (kind === 'sepia') out = applySepia(img.data);
      else if (kind === 'find-edges') out = applyFindEdges(img.data, target.canvas.width, target.canvas.height);
      else out = applyBrightnessContrast(img.data, 4, 24);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(out), target.canvas.width, target.canvas.height), 0, 0);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      pushHistory(`Filter: ${kind}`, next, docWidth, docHeight, target.id);
      showToast(`Applied ${kind.replace('-', ' ')}`);
    },
    [getTargetRasterLayer, docWidth, docHeight, pushHistory, showToast],
  );

  const applyCameraRawFilter = useCallback(
    (params: CameraRawParams) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      const processed = applyCameraRaw(img.data, target.canvas.width, target.canvas.height, params);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), target.canvas.width, target.canvas.height), 0, 0);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setShowCameraRawModal(false);
      pushHistory('Camera Raw Filter', next, docWidth, docHeight, target.id);
      showToast('Applied Camera Raw Filter');
    },
    [getTargetRasterLayer, docWidth, docHeight, pushHistory, showToast],
  );

  const applyCurvesFilter = useCallback(
    (curveState: CurvesState) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const ctx = target.canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;
      const img = ctx.getImageData(0, 0, target.canvas.width, target.canvas.height);
      const processed = applyCurves(img.data, curveState);
      ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), target.canvas.width, target.canvas.height), 0, 0);
      const next = layersRef.current.map((l) =>
        l.id === target.id ? { ...l, thumbnail: generateLayerThumbnail(l, docWidth, docHeight) } : l,
      );
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setShowCurvesModal(false);
      pushHistory('Curves Adjustment', next, docWidth, docHeight, target.id);
      showToast('Applied Tone Curves');
    },
    [getTargetRasterLayer, docWidth, docHeight, pushHistory, showToast],
  );

  const applyLiquifyCanvas = useCallback(
    (warpedCanvas: HTMLCanvasElement) => {
      const target = getTargetRasterLayer();
      if (!target) return;
      const next = layersRef.current.map((l) => {
        if (l.id !== target.id) return l;
        const updated: Layer = { ...l, canvas: warpedCanvas };
        updated.thumbnail = generateLayerThumbnail(updated, docWidth, docHeight);
        return updated;
      });
      setLayers(next);
      setCompositeTrigger((c) => c + 1);
      setShowLiquifyModal(false);
      pushHistory('Liquify Warp', next, docWidth, docHeight, target.id);
      showToast('Applied Liquify');
    },
    [getTargetRasterLayer, docWidth, docHeight, pushHistory, showToast],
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

    // Rasterize selection path into a binary mask
    const maskCanvas = createOffscreenCanvas(w, h);
    const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
    if (!mctx) return;
    mctx.save();
    applySelectionClip(mctx, selection, target.x, target.y);
    mctx.fillStyle = '#ffffff';
    mctx.fillRect(0, 0, w, h);
    mctx.restore();
    const maskPixels = mctx.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) {
      mask[p] = maskPixels[p * 4 + 3] > 127 ? 1 : 0;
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
    showToast('Filled selection with Content-Aware Fill');
  }, [selection, getTargetRasterLayer, docWidth, docHeight, pushHistory, showToast]);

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

  const rotateCanvas90 = useCallback(() => {
    const newW = docHeight;
    const newH = docWidth;
    const next = layersRef.current.map((l) => {
      const c = createOffscreenCanvas(newW, newH);
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.translate(newW / 2, newH / 2);
        ctx.rotate(Math.PI / 2);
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
    pushHistory('Rotate 90° CW', next, newW, newH, activeLayerId);
    showToast('Rotated canvas 90° clockwise');
  }, [docWidth, docHeight, fitCanvasToViewport, pushHistory, activeLayerId, showToast]);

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

  // Universal 12-Format Export Studio Handler
  const handleExport = useCallback(
    async (format: ExportFormat, quality = 0.92) => {
      const comp = createOffscreenCanvas(docWidth, docHeight);
      compositeDocument(comp, layersRef.current, docWidth, docHeight);

      if (format === 'shoal') {
        const serialized = buildSerializedProject(docId, docName, docWidth, docHeight, dpi, activeLayerId, layersRef.current);
        const text = serializeShoalArchive(serialized);
        triggerDownload(new Blob([text], { type: 'application/json' }), `${docName}.shoal`);
        showToast(`Exported lossless native project ${docName}.shoal`);
        return;
      }

      if (format === 'psd') {
        try {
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
          shapes.length > 0
            ? vectorShapesToSvg(shapes, docWidth, docHeight)
            : `<svg xmlns="http://www.w3.org/2000/svg" width="${docWidth}" height="${docHeight}" viewBox="0 0 ${docWidth} ${docHeight}"><image href="${comp.toDataURL('image/png')}" width="${docWidth}" height="${docHeight}"/></svg>`;
        triggerDownload(new Blob([svg], { type: 'image/svg+xml' }), `${docName}.svg`);
        showToast(`Exported ${docName}.svg`);
        return;
      }

      if (format === 'bmp' || format === 'tga' || format === 'tiff') {
        const ctx = comp.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        const img = ctx.getImageData(0, 0, docWidth, docHeight);
        if (format === 'bmp') {
          const bytes = encodeBmp(img.data, docWidth, docHeight);
          triggerDownload(new Blob([bytes as BlobPart], { type: 'image/bmp' }), `${docName}.bmp`);
          showToast(`Exported 32-bit ${docName}.bmp`);
        } else if (format === 'tga') {
          const bytes = encodeTga(img.data, docWidth, docHeight);
          triggerDownload(new Blob([bytes as BlobPart], { type: 'image/x-tga' }), `${docName}.tga`);
          showToast(`Exported 32-bit Targa ${docName}.tga`);
        } else {
          const bytes = encodeTiff(img.data, docWidth, docHeight, dpi);
          triggerDownload(new Blob([bytes as BlobPart], { type: 'image/tiff' }), `${docName}.tiff`);
          showToast(`Exported uncompressed 32-bit ${docName}.tiff`);
        }
        return;
      }

      if (format === 'ico') {
        const iconSize = Math.min(256, Math.max(docWidth, docHeight));
        const iconCanvas = createOffscreenCanvas(iconSize, iconSize);
        const ictx = iconCanvas.getContext('2d');
        if (ictx) {
          const scale = Math.min(iconSize / docWidth, iconSize / docHeight);
          const dw = docWidth * scale;
          const dh = docHeight * scale;
          ictx.drawImage(comp, (iconSize - dw) / 2, (iconSize - dh) / 2, dw, dh);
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
        const flat = createOffscreenCanvas(docWidth, docHeight);
        const fctx = flat.getContext('2d');
        if (fctx) {
          fctx.fillStyle = '#ffffff';
          fctx.fillRect(0, 0, docWidth, docHeight);
          fctx.drawImage(comp, 0, 0);
        }
        const jpgBlob = await new Promise<Blob | null>((res) => flat.toBlob(res, 'image/jpeg', quality));
        if (jpgBlob) {
          const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
          const pdfBytes = encodePdfFromJpeg(jpgBytes, docWidth, docHeight, dpi);
          triggerDownload(new Blob([pdfBytes as BlobPart], { type: 'application/pdf' }), `${docName}.pdf`);
          showToast(`Exported print-ready ${docName}.pdf (${dpi} ppi)`);
        }
        return;
      }

      const meta = EXPORT_FORMAT_META.find((m) => m.id === format);
      const mime = meta?.mime || 'image/png';
      const ext = meta?.ext || format;
      comp.toBlob(
        (blob) => {
          if (blob) {
            // Browser AVIF encoder fallback check
            if (format === 'avif' && blob.type !== 'image/avif') {
              comp.toBlob((wb) => {
                if (wb) {
                  triggerDownload(wb, `${docName}.webp`);
                  showToast('Browser lacks native AVIF encoder — saved optimized WebP instead');
                }
              }, 'image/webp', quality);
              return;
            }
            triggerDownload(blob, `${docName}.${ext}`);
            showToast(`Exported ${docName}.${ext}`);
          }
        },
        mime,
        quality,
      );
    },
    [docId, docWidth, docHeight, dpi, docName, activeLayerId, showToast],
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
        setDocId(uid('prj'));
        setDocName(baseName);
        setDocWidth(w);
        setDocHeight(h);
        setLayers([layer]);
        setActiveLayerId(layer.id);
        setCompositeTrigger((c) => c + 1);
        fitCanvasToViewport(w, h);
        pushHistory(`Open ${file.name}`, [layer], w, h, layer.id);
        showToast(`Imported ${file.name} (${w}×${h}px)`);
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
        setDocId(parsed.id);
        setDocName(parsed.name);
        setDocWidth(parsed.width);
        setDocHeight(parsed.height);
        setDpi(parsed.dpi);
        setLayers(restored);
        setActiveLayerId(parsed.activeLayerId || restored[0]?.id || '');
        setCompositeTrigger((c) => c + 1);
        fitCanvasToViewport(parsed.width, parsed.height);
        pushHistory(`Open ${file.name}`, restored, parsed.width, parsed.height, restored[0]?.id || '');
        showToast(`Opened Shoal project "${parsed.name}" (${restored.length} layers)`);
        return;
      }

      // 2. Layered Adobe Photoshop .psd
      if (ext === 'psd') {
        try {
          const buf = await file.arrayBuffer();
          const imported = importPsdFromBuffer(buf, file.name);
          imported.layers.forEach((l) => {
            l.thumbnail = generateLayerThumbnail(l, imported.width, imported.height);
          });
          setDocId(uid('prj'));
          setDocName(imported.name);
          setDocWidth(imported.width);
          setDocHeight(imported.height);
          setLayers(imported.layers);
          setActiveLayerId(imported.layers[0]?.id || '');
          setCompositeTrigger((c) => c + 1);
          fitCanvasToViewport(imported.width, imported.height);
          pushHistory(`Import ${file.name}`, imported.layers, imported.width, imported.height, imported.layers[0]?.id || '');
          showToast(`Opened PSD "${file.name}" (${imported.layers.length} layers)`);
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

      // 4. SVG Vector Import (parses primitives into editable vector layer, or crisp raster fallback)
      if (ext === 'svg') {
        const svgText = await file.text();
        const shapes = parseSvgToVectorShapes(svgText, docWidth, docHeight);
        if (shapes.length > 0) {
          addVectorShapesBatch(shapes, `${baseName} (SVG Vector)`);
          setBottomTab('paths');
          return;
        }
      }

      // 5. Standard Browser Image Decoder (PNG, JPEG, WEBP, AVIF, GIF, ICO, complex SVG)
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const w = Math.min(4096, img.naturalWidth || 1280);
        const h = Math.min(4096, img.naturalHeight || 720);
        const canvas = createOffscreenCanvas(w, h);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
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
        setDocId(uid('prj'));
        setDocName(baseName);
        setDocWidth(w);
        setDocHeight(h);
        setLayers([layer]);
        setActiveLayerId(layer.id);
        setCompositeTrigger((c) => c + 1);
        fitCanvasToViewport(w, h);
        pushHistory(`Open ${file.name}`, [layer], w, h, layer.id);
        showToast(`Opened ${file.name}`);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast(`Could not decode ${file.name}`);
      };
      img.src = url;
    },
    [docWidth, docHeight, fitCanvasToViewport, pushHistory, addVectorShapesBatch, showToast],
  );

  const handleFileOpen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await importSingleFile(file);
  };

  const handleDropFiles = useCallback(
    (files: FileList) => {
      if (files.length > 0) {
        importSingleFile(files[0]);
      }
    },
    [importSingleFile],
  );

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

  // Zero-Loss Automatic Local Crash-Recovery Auto-Save (every 25s when edits exist)
  useEffect(() => {
    if (historyIndex < 1) return;
    const timer = window.setTimeout(async () => {
      try {
        const serialized = buildSerializedProject(
          `autosave_${docId}`,
          `${docName} (Auto-Save)`,
          docWidth,
          docHeight,
          dpi,
          activeLayerId,
          layersRef.current,
        );
        await saveOfflineProject(serialized, buildThumbnailDataUrl());
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        setAutoSaveStatus(`Auto-saved ${hh}:${mm}`);
      } catch {
        // ignore storage quota errors silently
      }
    }, 25000);
    return () => window.clearTimeout(timer);
  }, [historyIndex, compositeTrigger, docId, docName, docWidth, docHeight, dpi, activeLayerId, buildThumbnailDataUrl]);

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
      setDocId(serialized.id);
      setDocName(serialized.name);
      setDocWidth(serialized.width);
      setDocHeight(serialized.height);
      setDpi(serialized.dpi || 72);
      setLayers(restored);
      setActiveLayerId(serialized.activeLayerId || restored[0]?.id || '');
      setCompositeTrigger((c) => c + 1);
      fitCanvasToViewport(serialized.width, serialized.height);
      setShowCloudModal(false);
      setCloudSynced(proj.source === 'cloud');
      showToast(`Opened "${serialized.name}"`);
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

  const handleCreateNewDoc = (opts: {
    name: string;
    width: number;
    height: number;
    dpi: number;
    bg: 'transparent' | 'white' | 'dark';
    templateUrl?: string;
  }) => {
    const c = createOffscreenCanvas(opts.width, opts.height);
    const ctx = c.getContext('2d');
    if (ctx) {
      if (opts.bg === 'white') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, opts.width, opts.height);
      } else if (opts.bg === 'dark') {
        ctx.fillStyle = '#1e1e1e';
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
      setDocId(uid('prj'));
      setDocName(opts.name);
      setDocWidth(opts.width);
      setDocHeight(opts.height);
      setDpi(opts.dpi);
      setLayers(nextLayers);
      setActiveLayerId(nextLayers[0].id);
      setSelection(null);
      setPendingCrop(null);
      setFreeTransform(null);
      setCompositeTrigger((v) => v + 1);
      fitCanvasToViewport(opts.width, opts.height);
      setShowNewDocModal(false);
      pushHistory(`New ${opts.name}`, nextLayers, opts.width, opts.height, nextLayers[0].id);
      showToast(`Created "${opts.name}" (${opts.width}×${opts.height})`);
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
      const brushTools: ToolId[] = ['brush', 'pencil', 'eraser', 'healing', 'clone', 'blur-tool', 'smudge', 'dodge', 'burn'];
      const selectionTools: ToolId[] = ['marquee-rect', 'marquee-ellipse', 'lasso', 'lasso-poly', 'magic-wand'];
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
            onClick: () => setSelection((s) => (s ? null : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight })),
          },
          { divider: true },
          { label: 'Content-Aware Fill...', shortcut: 'Shift+F5', disabled: !selection, onClick: applyContentAwareFill },
          { label: 'Fill with Foreground', shortcut: 'Alt+Bksp', onClick: () => fillSelectionOrLayer(fgColor, 'Fill Foreground') },
          { label: 'Fill with Background', shortcut: 'Ctrl+Bksp', onClick: () => fillSelectionOrLayer(bgColor, 'Fill Background') },
          { label: 'Clear Selected Pixels', shortcut: 'Delete', onClick: clearSelectionOrLayer },
          { divider: true },
          { label: 'Copy', shortcut: 'Ctrl+C', onClick: handleCopy },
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
    ],
  );

  const handleLayerContextMenu = useCallback(
    (e: React.MouseEvent, layer: Layer) => {
      e.preventDefault();
      setActiveLayerId(layer.id);
      const items: ContextMenuItem[] = [
        { label: 'Duplicate Layer', shortcut: 'Ctrl+J', onClick: duplicateActiveLayer },
        { label: 'Free Transform', shortcut: 'Ctrl+T', onClick: startFreeTransform },
        { divider: true },
        { label: layer.maskEnabled ? 'Toggle Edit Layer Mask' : 'Add Layer Mask', onClick: () => addOrToggleLayerMask(layer.id) },
        ...(layer.maskEnabled ? [{ label: 'Remove Layer Mask', onClick: () => removeLayerMask(layer.id) }] : []),
        { label: layer.alphaLock ? 'Disable Alpha Lock' : 'Enable Alpha Lock', shortcut: '/', onClick: () => updateLayer(layer.id, { alphaLock: !layer.alphaLock }) },
        { label: layer.clippingMask ? 'Release Clipping Mask' : 'Create Clipping Mask', shortcut: 'Alt+Ctrl+G', onClick: () => updateLayer(layer.id, { clippingMask: !layer.clippingMask }) },
        ...(layer.type !== 'raster' ? [{ label: 'Rasterize Layer', onClick: () => rasterizeLayer(layer.id) }] : []),
        { label: layer.locked ? 'Unlock Layer' : 'Lock Layer', onClick: () => updateLayer(layer.id, { locked: !layer.locked }) },
        { divider: true },
        { label: 'Move Layer Up', onClick: () => moveLayerOrder(layer.id, 'up') },
        { label: 'Move Layer Down', onClick: () => moveLayerOrder(layer.id, 'down') },
        { label: 'Merge Down', shortcut: 'Ctrl+E', onClick: mergeDown },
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

      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement ||
        showCommandPalette ||
        showShortcutsModal ||
        showVectorTraceModal ||
        showCameraRawModal ||
        showCurvesModal ||
        showLiquifyModal
      ) {
        return;
      }

      // Enter / Escape for active Free Transform, Crop, Pen Path, or Context Menu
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

      // Ctrl+G creates a Layer Group (Photoshop shortcut; Alt+Ctrl+G stays Clipping Mask)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        addLayerGroup();
        return;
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
        setSelection((s) => (s ? null : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight }));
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
    showCurvesModal,
    showLiquifyModal,
    contextMenu,
    freeTransform,
    pendingCrop,
    penAnchors.length,
    activeLayerId,
    fgColor,
    bgColor,
    docWidth,
    docHeight,
    handleUndo,
    handleRedo,
    handleCopy,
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
    duplicateActiveLayer,
    mergeDown,
    toggleActiveAlphaLock,
    toggleActiveClippingMask,
    applyQuickFilter,
    fitCanvasToViewport,
    setFgColor,
    showToast,
  ]);

  const handleSelectWorkspacePreset = useCallback(
    (preset: WorkspacePresetId) => {
      setWorkspaceLayout(getPresetLayout(preset));
      if (preset === 'illustration') {
        setTopTab('color');
        setMidTab('brush');
      } else if (preset === 'photography') {
        setTopTab('navigator');
        setMidTab('histogram');
      } else if (preset === 'vector') {
        setBottomTab('paths');
      }
      const meta = WORKSPACE_PRESETS.find((p) => p.id === preset);
      showToast(`Workspace switched to ${meta?.name || preset}`);
    },
    [showToast],
  );

  const handleResetWorkspaceLayout = useCallback(() => {
    setWorkspaceLayout(resetWorkspaceLayout());
    setHideChrome(false);
    setViewRotationDeg(0);
    setViewFlipX(false);
    setGrayscaleProof(false);
    showToast('Reset Shoal UI layout to default');
  }, [showToast]);

  const commandPaletteItems = useMemo<CommandPaletteItem[]>(() => {
    const items: CommandPaletteItem[] = [
      // Core Studio & Filters
      { id: 'cmd-brush-studio', label: 'Brush Studio & Custom Brush Creator', category: 'Brush', shortcut: 'F5', keywords: 'oil watercolor bristle rake wet paint grain tip creator custom', run: () => setShowBrushStudio(true) },
      ...BRUSH_PRESETS.slice(0, 10).map((bp) => ({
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
      { id: 'cmd-camera-raw', label: 'Camera Raw Filter Studio', category: 'Filter', shortcut: 'Shift+Ctrl+A', keywords: 'raw photo exposure temperature color grading', run: () => setShowCameraRawModal(true) },
      { id: 'cmd-curves', label: 'Tone Curves Adjustment', category: 'Adjust', shortcut: 'Ctrl+M', keywords: 'rgb spline contrast shadows highlights', run: () => setShowCurvesModal(true) },
      { id: 'cmd-liquify', label: 'Liquify Warp Studio', category: 'Filter', shortcut: 'Shift+Ctrl+X', keywords: 'push bloat pucker twirl warp', run: () => setShowLiquifyModal(true) },
      { id: 'cmd-caf', label: 'Content-Aware Fill', category: 'Edit', shortcut: 'Shift+F5', keywords: 'inpaint remove object heal', run: applyContentAwareFill },
      { id: 'cmd-trace', label: 'Image Trace to Editable Vector', category: 'Vector', shortcut: 'Shift+Ctrl+K', keywords: 'logo trace bezier svg splat', run: () => setShowVectorTraceModal(true) },
      { id: 'cmd-ft', label: 'Free Transform', category: 'Edit', shortcut: 'Ctrl+T', keywords: 'scale rotate resize layer', run: startFreeTransform },
      { id: 'cmd-imgsize', label: 'Image Size (Resample)', category: 'Image', shortcut: 'Alt+Ctrl+I', keywords: 'dpi resolution resize width height', run: () => setResizeModalMode('image') },
      { id: 'cmd-canvassize', label: 'Canvas Size (Anchor Expand)', category: 'Image', shortcut: 'Alt+Ctrl+C', keywords: 'crop expand border', run: () => setResizeModalMode('canvas') },
      // Artist Painting QoL & Non-Destructive Layers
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
      // Workspace & UI Rearrangement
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
      { id: 'cmd-export-modal', label: 'Open Universal Export Studio (12 Formats)', category: 'Export', shortcut: 'Shift+Ctrl+E', keywords: 'save download share', run: () => setShowExportModal(true) },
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
    addLayerGroup,
    addAdjustmentLayer,
    toggleActiveAlphaLock,
    toggleActiveClippingMask,
    handleResetWorkspaceLayout,
    handleSelectWorkspacePreset,
    handleExport,
    showToast,
  ]);

  const menuHandlers: MenuActionHandlers = {
    onNewDocument: () => setShowNewDocModal(true),
    onOpenFile: () => fileInputRef.current?.click(),
    onSaveCloud: () => handleSaveCloud(),
    onSaveOffline: () => handleSaveOffline(),
    onExportPsd: () => handleExport('psd'),
    onExportShoal: () => handleExport('shoal'),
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
    onOpenShortcuts: () => setShowShortcutsModal(true),
    onOpenPreferences: () => setShowPrefsModal(true),
    onOpenCameraRaw: () => setShowCameraRawModal(true),
    onOpenCurves: () => setShowCurvesModal(true),
    onOpenLiquify: () => setShowLiquifyModal(true),
    onOpenImageSize: () => setResizeModalMode('image'),
    onOpenCanvasSize: () => setResizeModalMode('canvas'),
    onOpenFilter: (type) => setActiveFilterModal(type),
    onQuickFilter: applyQuickFilter,
    onFlipCanvas: flipCanvas,
    onRotateCanvas90: rotateCanvas90,
    onAddLayer: addRasterLayer,
    onAddVectorLayer: addVectorLayer,
    onAddTextLayer: () => placeTextLayer(Math.round(docWidth * 0.15), Math.round(docHeight * 0.2), 'New Type Layer'),
    onAddOrToggleMask: () => addOrToggleLayerMask(activeLayerId),
    onToggleAlphaLock: toggleActiveAlphaLock,
    onToggleClippingMask: toggleActiveClippingMask,
    onDuplicateLayer: duplicateActiveLayer,
    onDeleteLayer: () => deleteLayer(activeLayerId),
    onMergeDown: mergeDown,
    onFlattenImage: flattenImage,
    onOpenVectorTrace: () => setShowVectorTraceModal(true),
    onLoadTracingRef: () => refInputRef.current?.click(),
    onSelectAll: () => setSelection({ type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight }),
    onDeselect: () => setSelection(null),
    onInvertSelection: () => setSelection((s) => (s ? null : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight })),
    onZoomIn: () => setZoom((z) => Math.min(8, Number((z * 1.2).toFixed(2)))),
    onZoomOut: () => setZoom((z) => Math.max(0.1, Number((z / 1.2).toFixed(2)))),
    onZoomFit: () => fitCanvasToViewport(docWidth, docHeight),
    onZoom100: () => {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    },
    onToggleRulers: () => setShowRulers((v) => !v),
    onToggleGrid: () => setShowGrid((v) => !v),
    onToggleViewFlip: () => setViewFlipX((v) => !v),
    onToggleGrayscaleProof: () => setGrayscaleProof((v) => !v),
    onResetViewRotation: () => setViewRotationDeg(0),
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
    onSwitchRightTab: (tab) => {
      setShowRightPanel(true);
      setHideChrome(false);
      if (tab === 'color' || tab === 'swatches' || tab === 'gradients' || tab === 'navigator') {
        setTopTab(tab);
        setWorkspaceLayout((w) => ({
          ...w,
          hiddenSections: w.hiddenSections.filter((x) => x !== 'navigator-color'),
          collapsedSections: { ...w.collapsedSections, 'navigator-color': false },
        }));
      }
      if (tab === 'properties' || tab === 'brush' || tab === 'histogram') {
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
    onOpenDocsHelp: () => setShowPrefsModal(true),
  };

  const targetFilterLayer =
    activeFilterModal || showCameraRawModal || showCurvesModal || showLiquifyModal
      ? getTargetRasterLayer()
      : null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--ps-bg-app)] text-[var(--ps-text)]">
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
        ref={refInputRef}
        type="file"
        accept="image/*"
        aria-label="Load tracing reference image"
        onChange={handleLoadTracingRefFile}
        className="hidden"
      />

      {/* Top Application Menu Bar */}
      <MenuBar
        locale={locale}
        user={user}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length - 1}
        showRulers={showRulers}
        showGrid={showGrid}
        viewFlipX={viewFlipX}
        grayscaleProof={grayscaleProof}
        showRightPanel={showRightPanel}
        workspaceLayout={workspaceLayout}
        isOnline={isOnline}
        workspaceMode={workspaceMode}
        workspaceCode={workspaceCode}
        peerCount={collab.remotePeers.length}
        handlers={menuHandlers}
      />

      {/* Contextual Tool Options Bar */}
      {!hideChrome && workspaceLayout.showOptionsBar && (
        <OptionsBar
          locale={locale}
          activeTool={activeTool}
          brush={brush}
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
            const active = layersRef.current.find((l) => l.id === activeLayerId);
            if (!active || active.locked) return;
            if (dir === 'left') updateLayer(active.id, { x: 0 });
            if (dir === 'centerX') updateLayer(active.id, { x: Math.round((docWidth - active.width) / 2) });
            if (dir === 'right') updateLayer(active.id, { x: docWidth - active.width });
            if (dir === 'top') updateLayer(active.id, { y: 0 });
            if (dir === 'centerY') updateLayer(active.id, { y: Math.round((docHeight - active.height) / 2) });
            if (dir === 'bottom') updateLayer(active.id, { y: docHeight - active.height });
          }}
          onZoomFit={() => fitCanvasToViewport(docWidth, docHeight)}
          onZoom100={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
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
            onOpenCustomize={() => setShowShortcutsModal(true)}
          />
        )}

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
          showRulers={showRulers}
          showGrid={showGrid}
          viewRotationDeg={viewRotationDeg}
          viewFlipX={viewFlipX}
          grayscaleProof={grayscaleProof}
          showFloatingBar={!hideChrome && workspaceLayout.showFloatingBar}
          showStatusBar={workspaceLayout.showStatusBar}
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
          onInvertSelection={() =>
            setSelection((s) => (s ? null : { type: 'rect', x: 0, y: 0, width: docWidth, height: docHeight }))
          }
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
          onLayerMove={(id, x, y) => updateLayer(id, { x, y }, false)}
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
            pushHistory(label, next, docWidth, docHeight, activeLayerId);
            if (workspaceMode === 'shared' && broadcastData?.stroke) {
              collab.broadcastEvent('stroke:commit', broadcastData);
            }
          }}
          onStylusTelemetry={setLiveStylusInfo}
          onCanvasContextMenu={handleCanvasContextMenu}
          onNotify={showToast}
          onCursorMove={(x, y) => {
            if (workspaceMode === 'shared') collab.sendCursor(x, y, activeTool, activeLayerId);
          }}
          onDisplayCanvasReady={(c) => {
            displayCanvasRef.current = c;
          }}
        />

        {!hideChrome && (
          <RightPanels
            locale={locale}
            open={showRightPanel}
            onCloseMobile={() => setShowRightPanel(false)}
            fgColor={fgColor}
            recentColors={recentColors}
            onChangeFgColor={setFgColor}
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
              setEditingMask(false);
            }}
            onUpdateLayer={(id, patch) => updateLayer(id, patch, true)}
            onLayerContextMenu={handleLayerContextMenu}
            onAddLayer={addRasterLayer}
            onAddVectorLayer={addVectorLayer}
            onAddTextLayer={() => placeTextLayer(Math.round(docWidth * 0.15), Math.round(docHeight * 0.2), 'Headline')}
            onAddAdjustmentLayer={addAdjustmentLayer}
            onAddLayerGroup={addLayerGroup}
            onDuplicateLayer={duplicateActiveLayer}
            onDeleteLayer={deleteLayer}
            onMoveLayerOrder={moveLayerOrder}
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
            chatMessages={collab.chatMessages}
            onSendChat={collab.sendChat}
            onOpenCollabModal={() => setShowCollabModal(true)}
          />
        )}
      </div>

      {/* Universal Command Palette (Ctrl+K) */}
      <CommandPaletteModal
        open={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        commands={commandPaletteItems}
      />

      {/* Right-Click Context Menu & Floating Brush Popover */}
      <ContextMenu
        menu={contextMenu}
        brush={brush}
        tabletSettings={tabletSettings}
        onChangeBrush={(patch) => setBrush((b) => ({ ...b, ...patch }))}
        onChangeTabletSettings={(patch) => setTabletSettings((t) => ({ ...t, ...patch }))}
        onClose={() => setContextMenu(null)}
      />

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
          filterType={activeFilterModal}
          sourceCanvas={targetFilterLayer.canvas}
          onApply={applyFilterDialog}
          onClose={() => setActiveFilterModal(null)}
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
          onCreateSharedWorkspace={handleCreateSharedWorkspace}
          onJoinSharedWorkspace={handleJoinSharedWorkspace}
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

      {showShortcutsModal && (
        <ShortcutsModal
          shortcuts={shortcuts}
          visibleTools={visibleTools}
          onUpdateShortcuts={setShortcuts}
          onUpdateVisibleTools={setVisibleTools}
          onClose={() => setShowShortcutsModal(false)}
        />
      )}

      {showPrefsModal && (
        <PreferencesModal
          theme={theme}
          locale={locale}
          onChangeTheme={setTheme}
          onChangeLocale={setLocale}
          onClose={() => setShowPrefsModal(false)}
        />
      )}

      {/* Non-intrusive Studio Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-28 md:bottom-[104px] left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-lg shoal-glass text-[12px] text-[var(--ps-text)] shadow-2xl pointer-events-none"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
