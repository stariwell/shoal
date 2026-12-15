import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Contrast,
  Copy,
  CornerDownRight,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  FolderPlus,
  Grid,
  GripVertical,
  Image as ImageIcon,
  ImagePlus,
  Layers as LayersIcon,
  Lock,
  Maximize2,
  Merge,
  Minimize2,
  Minus,
  Paintbrush,
  Pen,
  PenTool,
  Plus,
  RotateCcw,
  Send,
  SquareDot,
  Trash2,
  Type as TypeIcon,
  Unlock,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AdjustmentKind,
  BlendMode,
  BrushSettings,
  CollabChatMessage,
  CollaboratorPresence,
  HistorySnapshot,
  Layer,
  LayerColorTag,
  LayerType,
  LocaleCode,
} from '../types/editor';
import { ADJUSTMENT_LABELS, ALL_ADJUSTMENT_KINDS } from '../engine/adjustments';
import type { ChannelVisibility } from '../engine/compositor';
import {
  GRADIENT_PRESETS,
  PHOTOSHOP_SWATCHES,
  computeColorHarmonies,
  hexToRgb,
  hsbToRgb,
  rgbToCmyk,
  rgbToHex,
  rgbToHsb,
} from '../engine/color';
import { BRUSH_PRESETS, createDefaultBrushSettings, renderBrushStrokePreview } from '../engine/brush';
import type { BrushPreset } from '../engine/brush';
import { computeHistogram } from '../engine/filters';
import type { PressureCurve, TabletSettings } from '../engine/tablet';
import {
  DEFAULT_INSPECTOR_WIDTH,
  DOCK_SECTION_LABELS,
  clampInspectorWidth,
  clampSectionHeight,
  isLayersFocused,
  type DockSectionId,
  type WorkspaceLayoutState,
} from '../engine/workspaceLayout';
import { getTranslations } from '../i18n/translations';
import type { ColorWheelMode } from '../engine/colorWheel';
import { ArtistColorWheel } from './ArtistColorWheel';
import { NavigatorPanel } from './NavigatorPanel';
import { GRADIENT_MAP_PRESETS } from '../engine/studioProFeatures';

const BLEND_MODES: Array<{ value: BlendMode; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'color-burn', label: 'Color Burn' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'difference', label: 'Difference' },
  { value: 'exclusion', label: 'Exclusion' },
  { value: 'hue', label: 'Hue' },
  { value: 'saturation', label: 'Saturation' },
  { value: 'color', label: 'Color' },
  { value: 'luminosity', label: 'Luminosity' },
];

const LAYER_TAG_HEX: Record<LayerColorTag, string> = {
  none: 'transparent',
  red: '#ef4444',
  orange: '#f97316',
  yellow: '#eab308',
  green: '#22c55e',
  blue: '#38bdf8',
  violet: '#a855f7',
  gray: '#94a3b8',
};

interface RightPanelsProps {
  locale: LocaleCode;
  open: boolean;
  onCloseMobile: () => void;
  fgColor: string;
  recentColors: string[];
  onChangeFgColor: (hex: string) => void;
  colorWheelMode?: ColorWheelMode;
  onChangeColorWheelMode?: (mode: ColorWheelMode) => void;
  workspaceLayout: WorkspaceLayoutState;
  onReorderDock: (fromId: DockSectionId, toId: DockSectionId) => void;
  onMoveDock: (id: DockSectionId, dir: 'up' | 'down') => void;
  onToggleDockCollapsed: (id: DockSectionId) => void;
  onExpandDock?: (id: DockSectionId) => void;
  onToggleFocusLayers?: () => void;
  onToggleDockHidden: (id: DockSectionId) => void;
  onResizeInspectorWidth?: (width: number) => void;
  onResizeSectionHeight?: (id: DockSectionId, height: number | undefined) => void;
  onResetWorkspaceLayout: () => void;
  gradientPresetId: string;
  onSelectGradientPreset: (id: string) => void;
  brush: BrushSettings;
  customBrushes?: BrushPreset[];
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  onOpenBrushStudio?: () => void;
  tabletSettings: TabletSettings;
  onChangeTabletSettings: (patch: Partial<TabletSettings>) => void;
  layers: Layer[];
  activeLayerId: string;
  editingMask: boolean;
  onToggleEditingMask: () => void;
  onAddOrToggleLayerMask: (layerId: string) => void;
  onSelectLayer: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>) => void;
  onLayerContextMenu: (e: React.MouseEvent, layer: Layer) => void;
  onAddLayer: () => void;
  onPlaceFileAsLayer?: () => void;
  onAddVectorLayer: () => void;
  onAddTextLayer: () => void;
  onEditTextLayerOnCanvas?: (layerId: string) => void;
  onSelectLayerPixels?: (layerId: string) => void;
  onAddAdjustmentLayer?: (kind: AdjustmentKind) => void;
  onAddLayerGroup?: () => void;
  onDuplicateLayer: () => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayerOrder: (id: string, dir: 'up' | 'down') => void;
  onReorderLayer?: (fromId: string, toId: string) => void;
  onMergeDown: () => void;
  onRasterizeLayer: (id: string) => void;
  onExportVectorsSvg: () => void;
  onOpenVectorTrace: () => void;
  channels: ChannelVisibility;
  onChangeChannels: (ch: ChannelVisibility) => void;
  history: HistorySnapshot[];
  historyIndex: number;
  onJumpHistory: (index: number) => void;
  displayCanvas: HTMLCanvasElement | null;
  docWidth: number;
  docHeight: number;
  zoom: number;
  pan: { x: number; y: number };
  viewportSize: { width: number; height: number };
  onChangeZoom: (z: number) => void;
  onChangePan: (p: { x: number; y: number }) => void;
  onZoomFit: () => void;
  onZoom100: () => void;
  compositeTrigger: number;
  activeTopTab: 'color' | 'swatches' | 'gradients' | 'navigator';
  onChangeTopTab: (tab: 'color' | 'swatches' | 'gradients' | 'navigator') => void;
  activeMidTab: 'properties' | 'brush' | 'histogram';
  onChangeMidTab: (tab: 'properties' | 'brush' | 'histogram') => void;
  activeBottomTab: 'layers' | 'channels' | 'paths' | 'history' | 'collab';
  onChangeBottomTab: (tab: 'layers' | 'channels' | 'paths' | 'history' | 'collab') => void;
  workspaceMode: 'personal' | 'shared';
  workspaceCode: string | null;
  collabEnabled: boolean;
  collabConnected: boolean;
  peers: CollaboratorPresence[];
  chatMessages: CollabChatMessage[];
  onSendChat: (text: string) => void;
  onOpenCollabModal: () => void;
  onSoloLayer?: (layerId: string) => void;
  onOpenActionsModal?: () => void;
}

export const RightPanels: React.FC<RightPanelsProps> = ({
  locale,
  open,
  onCloseMobile,
  fgColor,
  recentColors,
  onChangeFgColor,
  colorWheelMode = 'hsv-triangle',
  onChangeColorWheelMode,
  workspaceLayout,
  onReorderDock,
  onMoveDock,
  onToggleDockCollapsed,
  onExpandDock,
  onToggleFocusLayers,
  onToggleDockHidden,
  onResizeInspectorWidth,
  onResizeSectionHeight,
  onResetWorkspaceLayout,
  gradientPresetId,
  onSelectGradientPreset,
  brush,
  customBrushes = [],
  onChangeBrush,
  onOpenBrushStudio,
  tabletSettings,
  onChangeTabletSettings,
  layers,
  activeLayerId,
  editingMask,
  onToggleEditingMask,
  onAddOrToggleLayerMask,
  onSelectLayer,
  onUpdateLayer,
  onLayerContextMenu,
  onAddLayer,
  onPlaceFileAsLayer,
  onAddVectorLayer,
  onAddTextLayer,
  onEditTextLayerOnCanvas,
  onSelectLayerPixels,
  onAddAdjustmentLayer,
  onAddLayerGroup,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayerOrder,
  onReorderLayer,
  onMergeDown,
  onRasterizeLayer,
  onExportVectorsSvg,
  onOpenVectorTrace,
  channels,
  onChangeChannels,
  history,
  historyIndex,
  onJumpHistory,
  displayCanvas,
  docWidth,
  docHeight,
  zoom,
  pan,
  viewportSize,
  onChangeZoom,
  onChangePan,
  onZoomFit,
  onZoom100,
  compositeTrigger,
  activeTopTab,
  onChangeTopTab,
  activeMidTab,
  onChangeMidTab,
  activeBottomTab,
  onChangeBottomTab,
  workspaceMode,
  workspaceCode,
  collabEnabled,
  collabConnected,
  peers,
  chatMessages,
  onSendChat,
  onOpenCollabModal,
  onSoloLayer,
  onOpenActionsModal,
}) => {
  const t = getTranslations(locale);
  const [layerFilter, setLayerFilter] = useState('');
  const [layerTypeFilter, setLayerTypeFilter] = useState<'all' | LayerType>('all');
  const [chatInput, setChatInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [harmonyMode, setHarmonyMode] = useState<'analogous' | 'complementary' | 'triadic' | 'valueRamp'>('analogous');
  const [dragSectionId, setDragSectionId] = useState<DockSectionId | null>(null);
  const [dragOverId, setDragOverId] = useState<DockSectionId | null>(null);
  const [showAdjMenu, setShowAdjMenu] = useState(false);
  const [resizingSidebar, setResizingSidebar] = useState(false);
  const [resizingSectionId, setResizingSectionId] = useState<DockSectionId | null>(null);
  const [dragLayerId, setDragLayerId] = useState<string | null>(null);
  const [dragOverLayerId, setDragOverLayerId] = useState<string | null>(null);
  const [renamingLayerId, setRenamingLayerId] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState('');

  const brushPreviewRef = useRef<HTMLCanvasElement>(null);
  const histogramRef = useRef<HTMLCanvasElement>(null);
  const sectionRefs = useRef<Partial<Record<DockSectionId, HTMLElement | null>>>({});

  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[0];
  const rgb = hexToRgb(fgColor);
  const hsb = rgbToHsb(rgb.r, rgb.g, rgb.b);
  const cmyk = rgbToCmyk(rgb.r, rgb.g, rgb.b);
  const harmonies = useMemo(() => computeColorHarmonies(fgColor), [fgColor]);

  // Live Brush Stroke Preview Canvas (shows real engine texture, wet mix, bristle & taper)
  useEffect(() => {
    if (activeMidTab !== 'brush' || !brushPreviewRef.current) return;
    renderBrushStrokePreview(brushPreviewRef.current, brush, fgColor, '#111827', {
      darkBg: true,
      pressureCurve: tabletSettings.pressureSize,
    });
  }, [activeMidTab, brush, fgColor, tabletSettings.pressureSize]);

  // Live Histogram Canvas
  useEffect(() => {
    if (activeMidTab !== 'histogram' || !histogramRef.current || !displayCanvas) return;
    const c = histogramRef.current;
    const ctx = c.getContext('2d');
    const srcCtx = displayCanvas.getContext('2d');
    if (!ctx || !srcCtx) return;

    const img = srcCtx.getImageData(0, 0, displayCanvas.width, displayCanvas.height);
    const hist = computeHistogram(img.data, Math.max(2, Math.floor((displayCanvas.width * displayCanvas.height) / 18000)));

    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#1b1b1b';
    ctx.fillRect(0, 0, c.width, c.height);

    const drawChannel = (bins: number[], fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(0, c.height);
      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * c.width;
        const h = (bins[i] / Math.max(1, hist.maxCount)) * (c.height - 6);
        ctx.lineTo(x, c.height - h);
      }
      ctx.lineTo(c.width, c.height);
      ctx.closePath();
      ctx.fill();
    };

    drawChannel(hist.r, 'rgba(239, 68, 68, 0.35)');
    drawChannel(hist.g, 'rgba(34, 197, 94, 0.35)');
    drawChannel(hist.b, 'rgba(59, 130, 246, 0.35)');
    drawChannel(hist.luma, 'rgba(229, 229, 229, 0.55)');
  }, [activeMidTab, displayCanvas, compositeTrigger]);

  const collapsedGroups = useMemo(() => {
    const set = new Set<string>();
    for (const l of layers) {
      if (l.type === 'group' && l.expanded === false) set.add(l.id);
    }
    return set;
  }, [layers]);

  const filteredLayers = layers.filter((l) => {
    if (l.parentId && collapsedGroups.has(l.parentId)) return false;
    if (layerTypeFilter !== 'all' && l.type !== layerTypeFilter) return false;
    return layerFilter.trim() ? l.name.toLowerCase().includes(layerFilter.trim().toLowerCase()) : true;
  });

  const allVectorShapes = layers.flatMap((l) =>
    (l.vectorShapes || []).map((s) => ({ layerId: l.id, layerName: l.name, shape: s })),
  );

  const visibleSections = workspaceLayout.dockOrder.filter(
    (id) => !workspaceLayout.hiddenSections.includes(id),
  );

  const sidebarWidth = clampInspectorWidth(workspaceLayout.inspectorWidth ?? DEFAULT_INSPECTOR_WIDTH);
  const dockOnLeft = workspaceLayout.inspectorSide === 'left';

  const handleSidebarResizeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onResizeInspectorWidth) return;
    e.preventDefault();
    e.stopPropagation();
    setResizingSidebar(true);
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const next = dockOnLeft ? startW + dx : startW - dx;
      onResizeInspectorWidth(clampInspectorWidth(next));
    };
    const onUp = () => {
      setResizingSidebar(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleSectionResizeDown = (e: React.PointerEvent<HTMLDivElement>, sectionId: DockSectionId) => {
    if (!onResizeSectionHeight) return;
    e.preventDefault();
    e.stopPropagation();
    const el = sectionRefs.current[sectionId];
    const startH = el ? el.getBoundingClientRect().height : workspaceLayout.sectionHeights?.[sectionId] ?? 240;
    const startY = e.clientY;
    setResizingSectionId(sectionId);
    const onMove = (ev: PointerEvent) => {
      const dy = ev.clientY - startY;
      onResizeSectionHeight(sectionId, clampSectionHeight(startH + dy));
    };
    const onUp = () => {
      setResizingSectionId(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const layersFocused = isLayersFocused(workspaceLayout);

  const renderDockControls = (sectionId: DockSectionId) => {
    const idx = visibleSections.indexOf(sectionId);
    const collapsed = Boolean(workspaceLayout.collapsedSections[sectionId]);
    return (
      <div className="flex items-center gap-0.5 ml-auto pl-1 shrink-0">
        {sectionId === 'layers-history' && onToggleFocusLayers && (
          <button
            type="button"
            data-testid="focus-layers-btn"
            aria-pressed={layersFocused}
            title={layersFocused ? 'Restore all right-hand panels' : 'Maximize Layers (compact other panels)'}
            aria-label={layersFocused ? 'Restore all panels' : 'Focus Layers panel'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFocusLayers();
            }}
            className={`w-4 h-4 rounded flex items-center justify-center cursor-pointer transition-colors ${
              layersFocused
                ? 'bg-[var(--ps-accent)] text-white'
                : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:bg-[var(--ps-accent)] hover:text-white'
            }`}
          >
            {layersFocused ? <Minimize2 className="w-2.5 h-2.5" /> : <Maximize2 className="w-2.5 h-2.5" />}
          </button>
        )}
        <button
          type="button"
          data-testid={`minimize-panel-${sectionId}`}
          title={collapsed ? `Expand ${DOCK_SECTION_LABELS[sectionId]}` : `Minimize ${DOCK_SECTION_LABELS[sectionId]}`}
          aria-label={`${collapsed ? 'Expand' : 'Minimize'} ${DOCK_SECTION_LABELS[sectionId]}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleDockCollapsed(sectionId);
          }}
          className={`w-4 h-4 rounded flex items-center justify-center cursor-pointer transition-colors ${
            collapsed
              ? 'bg-[var(--ps-accent)]/20 text-[var(--ps-accent-bright)] hover:bg-[var(--ps-accent)] hover:text-white'
              : 'bg-[var(--ps-bg-control)] text-[var(--ps-text)] hover:bg-[var(--ps-bg-control-hover)]'
          }`}
        >
          {collapsed ? <Plus className="w-2.5 h-2.5" /> : <Minus className="w-2.5 h-2.5" />}
        </button>
        <button
          type="button"
          title="Move panel up"
          aria-label={`Move ${DOCK_SECTION_LABELS[sectionId]} up`}
          disabled={idx <= 0}
          onClick={(e) => {
            e.stopPropagation();
            onMoveDock(sectionId, 'up');
          }}
          className="p-0.5 rounded text-[var(--ps-text-dim)] hover:text-[var(--ps-text)] disabled:opacity-25 cursor-pointer"
        >
          <ArrowUp className="w-2.5 h-2.5" />
        </button>
        <button
          type="button"
          title="Move panel down"
          aria-label={`Move ${DOCK_SECTION_LABELS[sectionId]} down`}
          disabled={idx === -1 || idx >= visibleSections.length - 1}
          onClick={(e) => {
            e.stopPropagation();
            onMoveDock(sectionId, 'down');
          }}
          className="p-0.5 rounded text-[var(--ps-text-dim)] hover:text-[var(--ps-text)] disabled:opacity-25 cursor-pointer"
        >
          <ArrowDown className="w-2.5 h-2.5" />
        </button>
        <button
          type="button"
          title="Hide panel"
          aria-label={`Hide ${DOCK_SECTION_LABELS[sectionId]}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleDockHidden(sectionId);
          }}
          className="p-0.5 rounded text-[var(--ps-text-dim)] hover:text-red-400 cursor-pointer"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      </div>
    );
  };

  const dockDragHandlers = (sectionId: DockSectionId) => ({
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragSectionId && dragSectionId !== sectionId) {
        setDragOverId(sectionId);
      }
    },
    onDragLeave: () => {
      if (dragOverId === sectionId) setDragOverId(null);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      if (dragSectionId && dragSectionId !== sectionId) {
        onReorderDock(dragSectionId, sectionId);
      }
      setDragSectionId(null);
      setDragOverId(null);
    },
  });

  const renderColorSection = () => {
    const collapsed = Boolean(workspaceLayout.collapsedSections['navigator-color']);
    const customHeight = workspaceLayout.sectionHeights?.['navigator-color'];
    return (
      <section
        key="navigator-color"
        ref={(el) => {
          sectionRefs.current['navigator-color'] = el;
        }}
        data-section-id="navigator-color"
        data-drag-over={dragOverId === 'navigator-color'}
        style={!collapsed && customHeight ? { height: `${customHeight}px` } : undefined}
        {...dockDragHandlers('navigator-color')}
        className="shoal-dock-card border-b border-[var(--ps-border)] flex flex-col shrink-0 overflow-hidden"
      >
        <div
          role="tablist"
          aria-label="Color and Navigator panel tabs"
          title="Double-click header to minimize or expand"
          draggable
          onDoubleClick={() => onToggleDockCollapsed('navigator-color')}
          onDragStart={() => setDragSectionId('navigator-color')}
          onDragEnd={() => {
            setDragSectionId(null);
            setDragOverId(null);
          }}
          className="h-6 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center px-1 gap-0.5 cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="w-2.5 h-2.5 text-[var(--ps-text-dim)] shrink-0 mr-0.5" aria-hidden="true" />
          {(
            [
              ['color', t.panels.color],
              ['swatches', 'Swatch'],
              ['gradients', 'Grad'],
              ['navigator', t.panels.navigator],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeTopTab === id}
              onClick={() => {
                onChangeTopTab(id);
                if (collapsed) onExpandDock?.('navigator-color');
              }}
              className={`px-1 h-full text-[9.5px] whitespace-nowrap cursor-pointer border-t-2 shrink-0 ${
                activeTopTab === id && !collapsed
                  ? 'bg-[var(--ps-bg-panel)] text-[var(--ps-text)] border-t-[var(--ps-accent-bright)] font-medium'
                  : 'text-[var(--ps-text-muted)] border-t-transparent hover:text-[var(--ps-text)]'
              }`}
            >
              {label}
            </button>
          ))}
          {renderDockControls('navigator-color')}
        </div>

        {!collapsed && <div className="p-2 flex-1 overflow-y-auto">
          {activeTopTab === 'color' && (
            <div className="space-y-2">
              {/* Interactive 4-Mode Artist Color Wheel (HSV Tri / HSV Box / RYB Painter / Disc) */}
              <ArtistColorWheel
                color={fgColor}
                onChange={onChangeFgColor}
                mode={colorWheelMode}
                onChangeMode={(m) => onChangeColorWheelMode?.(m)}
                size={Math.max(208, Math.min(268, (workspaceLayout.inspectorWidth || 244) - 24))}
                showModePills
                showHarmonySwatches
              />

              <div className="flex items-center gap-2 pt-1.5 border-t border-[var(--ps-border)]">
                <input
                  type="color"
                  aria-label="Active foreground color picker"
                  value={fgColor}
                  onChange={(e) => onChangeFgColor(e.target.value)}
                  className="w-8 h-8 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer shrink-0"
                />
                <div className="flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--ps-text-muted)]">Hex</span>
                    <input
                      type="text"
                      aria-label="Hex color code"
                      value={fgColor.toUpperCase()}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (/^#[0-9a-fA-F]{6}$/.test(v)) onChangeFgColor(v);
                      }}
                      className="w-20 px-1.5 py-0.5 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded font-mono-num text-[11px] text-right"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[9.5px] font-mono-num text-[var(--ps-text-muted)]">
                    <span>RGB {rgb.r},{rgb.g},{rgb.b}</span>
                    <span>CMYK {cmyk.c}/{cmyk.m}/{cmyk.y}/{cmyk.k}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="flex items-center gap-2">
                  <span className="w-4 text-[var(--ps-text-muted)]">H</span>
                  <input
                    type="range"
                    aria-label="Color hue"
                    min={0}
                    max={359}
                    value={hsb.h}
                    onChange={(e) => {
                      const next = hsbToRgb(Number(e.target.value), Math.max(10, hsb.s), Math.max(10, hsb.b));
                      onChangeFgColor(rgbToHex(next.r, next.g, next.b));
                    }}
                    className="flex-1 ps-slider"
                  />
                  <span className="w-8 text-right font-mono-num">{hsb.h}°</span>
                </label>
                <label className="flex items-center gap-2">
                  <span className="w-4 text-[var(--ps-text-muted)]">S</span>
                  <input
                    type="range"
                    aria-label="Color saturation"
                    min={0}
                    max={100}
                    value={hsb.s}
                    onChange={(e) => {
                      const next = hsbToRgb(hsb.h, Number(e.target.value), hsb.b);
                      onChangeFgColor(rgbToHex(next.r, next.g, next.b));
                    }}
                    className="flex-1 ps-slider"
                  />
                  <span className="w-8 text-right font-mono-num">{hsb.s}%</span>
                </label>
                <label className="flex items-center gap-2">
                  <span className="w-4 text-[var(--ps-text-muted)]">B</span>
                  <input
                    type="range"
                    aria-label="Color brightness"
                    min={0}
                    max={100}
                    value={hsb.b}
                    onChange={(e) => {
                      const next = hsbToRgb(hsb.h, hsb.s, Number(e.target.value));
                      onChangeFgColor(rgbToHex(next.r, next.g, next.b));
                    }}
                    className="flex-1 ps-slider"
                  />
                  <span className="w-8 text-right font-mono-num">{hsb.b}%</span>
                </label>
              </div>

              {/* Extended Harmonies & Recent Colors */}
              <div className="pt-1 border-t border-[var(--ps-border)] space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold text-[var(--ps-text-muted)]">Swatches</span>
                  <select
                    aria-label="Color harmony scheme"
                    value={harmonyMode}
                    onChange={(e) => setHarmonyMode(e.target.value as 'analogous' | 'complementary' | 'triadic' | 'valueRamp')}
                    className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1 py-0.5 text-[10px]"
                  >
                    <option value="analogous">Analogous</option>
                    <option value="complementary">Complementary</option>
                    <option value="triadic">Triadic</option>
                    <option value="valueRamp">Value Ramp</option>
                  </select>
                </div>
                <div className="flex items-center gap-1">
                  {harmonies[harmonyMode].map((hex, i) => (
                    <button
                      key={`${harmonyMode}-${i}-${hex}`}
                      type="button"
                      title={`Harmony swatch ${hex.toUpperCase()}`}
                      onClick={() => onChangeFgColor(hex)}
                      className="flex-1 h-4 rounded-[2px] border border-black/35 cursor-pointer hover:scale-y-110 transition-transform"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
                {recentColors.length > 0 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[9px] text-[var(--ps-text-dim)] mr-0.5">Recent</span>
                    {recentColors.slice(0, 8).map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        title={`Recent color ${hex.toUpperCase()}`}
                        onClick={() => onChangeFgColor(hex)}
                        className="w-4 h-4 rounded-full border border-white/25 cursor-pointer shrink-0"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTopTab === 'swatches' && (
            <div className="grid grid-cols-7 gap-1">
              {PHOTOSHOP_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select swatch ${hex}`}
                  onClick={() => onChangeFgColor(hex)}
                  className={`h-5 rounded-[2px] border cursor-pointer ${
                    fgColor.toLowerCase() === hex.toLowerCase() ? 'border-white ring-1 ring-[#31A8FF]' : 'border-black/40'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          )}

          {activeTopTab === 'gradients' && (
            <div className="grid grid-cols-2 gap-1.5">
              {GRADIENT_PRESETS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSelectGradientPreset(g.id)}
                  className={`p-1 rounded border text-left cursor-pointer ${
                    gradientPresetId === g.id ? 'border-[#31A8FF] bg-[var(--ps-bg-control)]' : 'border-[var(--ps-border-subtle)]'
                  }`}
                >
                  <div
                    className="h-4 rounded-[2px] mb-1"
                    style={{
                      background: `linear-gradient(90deg, ${g.stops.map((s) => `${s.color} ${s.offset * 100}%`).join(', ')})`,
                    }}
                  />
                  <div className="text-[10px] truncate text-[var(--ps-text-muted)]">{g.name}</div>
                </button>
              ))}
            </div>
          )}

          {activeTopTab === 'navigator' && (
            <NavigatorPanel
              displayCanvas={displayCanvas}
              docWidth={docWidth}
              docHeight={docHeight}
              zoom={zoom}
              pan={pan}
              viewportSize={viewportSize}
              compositeTrigger={compositeTrigger}
              onChangeZoom={onChangeZoom}
              onChangePan={onChangePan}
              onZoomFit={onZoomFit}
              onZoom100={onZoom100}
            />
          )}
        </div>}
      </section>
    );
  };

  const renderInspectorSection = () => {
    const collapsed = Boolean(workspaceLayout.collapsedSections['inspector-brush']);
    const customHeight = workspaceLayout.sectionHeights?.['inspector-brush'];
    return (
      <section
        key="inspector-brush"
        ref={(el) => {
          sectionRefs.current['inspector-brush'] = el;
        }}
        data-section-id="inspector-brush"
        data-drag-over={dragOverId === 'inspector-brush'}
        style={!collapsed && customHeight ? { height: `${customHeight}px` } : undefined}
        {...dockDragHandlers('inspector-brush')}
        className={`shoal-dock-card border-b border-[var(--ps-border)] flex flex-col shrink-0 overflow-hidden ${
          !collapsed && !customHeight ? 'max-h-[230px]' : ''
        }`}
      >
        <div
          role="tablist"
          aria-label="Inspector panel tabs"
          title="Double-click header to minimize or expand"
          draggable
          onDoubleClick={() => onToggleDockCollapsed('inspector-brush')}
          onDragStart={() => setDragSectionId('inspector-brush')}
          onDragEnd={() => {
            setDragSectionId(null);
            setDragOverId(null);
          }}
          className="h-6 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center px-1 gap-0.5 shrink-0 cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="w-2.5 h-2.5 text-[var(--ps-text-dim)] shrink-0 mr-0.5" aria-hidden="true" />
          {(
            [
              ['properties', t.panels.properties],
              ['brush', t.panels.brushSettings],
              ['histogram', t.panels.histogram],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeMidTab === id}
              onClick={() => {
                onChangeMidTab(id);
                if (collapsed) onExpandDock?.('inspector-brush');
              }}
              className={`px-1 h-full text-[9.5px] whitespace-nowrap cursor-pointer border-t-2 ${
                activeMidTab === id && !collapsed
                  ? 'bg-[var(--ps-bg-panel)] text-[var(--ps-text)] border-t-[var(--ps-accent-bright)] font-medium'
                  : 'text-[var(--ps-text-muted)] border-t-transparent hover:text-[var(--ps-text)]'
              }`}
            >
              {label}
            </button>
          ))}
          {renderDockControls('inspector-brush')}
        </div>

        {!collapsed && <div className="p-2 overflow-y-auto space-y-2">
          {activeMidTab === 'properties' && activeLayer && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center justify-between gap-1 bg-[var(--ps-bg-control)] px-2 py-1 rounded">
                  <span className="text-[var(--ps-text-muted)]">X</span>
                  <input
                    type="number"
                    aria-label="Layer X position"
                    value={activeLayer.x}
                    onChange={(e) => onUpdateLayer(activeLayer.id, { x: Number(e.target.value) })}
                    className="w-14 bg-transparent text-right font-mono-num outline-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 bg-[var(--ps-bg-control)] px-2 py-1 rounded">
                  <span className="text-[var(--ps-text-muted)]">Y</span>
                  <input
                    type="number"
                    aria-label="Layer Y position"
                    value={activeLayer.y}
                    onChange={(e) => onUpdateLayer(activeLayer.id, { y: Number(e.target.value) })}
                    className="w-14 bg-transparent text-right font-mono-num outline-none"
                  />
                </label>
              </div>

              {activeLayer.type === 'adjustment' && activeLayer.adjustment && (
                <div className="p-2 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-[var(--ps-accent-bright)] flex items-center gap-1">
                      <Contrast className="w-3 h-3" /> {ADJUSTMENT_LABELS[activeLayer.adjustment.kind]}
                    </span>
                    <span className="text-[9px] uppercase tracking-wider text-[var(--ps-text-dim)]">Live</span>
                  </div>
                  {activeLayer.adjustment.kind === 'brightness-contrast' && (
                    <>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Brightness</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={activeLayer.adjustment.brightness ?? 0}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, brightness: Number(e.target.value) },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.brightness ?? 0}</span>
                      </label>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Contrast</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={activeLayer.adjustment.contrast ?? 0}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, contrast: Number(e.target.value) },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.contrast ?? 0}</span>
                      </label>
                    </>
                  )}
                  {activeLayer.adjustment.kind === 'hue-saturation' && (
                    <>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Hue</span>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          value={activeLayer.adjustment.hue ?? 0}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, hue: Number(e.target.value) },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.hue ?? 0}°</span>
                      </label>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Saturation</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={activeLayer.adjustment.saturation ?? 0}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, saturation: Number(e.target.value) },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.saturation ?? 0}</span>
                      </label>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Lightness</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={activeLayer.adjustment.lightness ?? 0}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, lightness: Number(e.target.value) },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.lightness ?? 0}</span>
                      </label>
                    </>
                  )}
                  {activeLayer.adjustment.kind === 'exposure' && (
                    <>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Exposure</span>
                        <input
                          type="range"
                          min={-300}
                          max={300}
                          value={Math.round((activeLayer.adjustment.exposure ?? 0) * 100)}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, exposure: Number(e.target.value) / 100 },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-9 text-right font-mono-num">{(activeLayer.adjustment.exposure ?? 0).toFixed(2)}</span>
                      </label>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Gamma</span>
                        <input
                          type="range"
                          min={20}
                          max={300}
                          value={Math.round((activeLayer.adjustment.gamma ?? 1) * 100)}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, gamma: Number(e.target.value) / 100 },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-9 text-right font-mono-num">{(activeLayer.adjustment.gamma ?? 1).toFixed(2)}</span>
                      </label>
                    </>
                  )}
                  {activeLayer.adjustment.kind === 'color-balance' && (
                    <>
                      {(
                        [
                          ['Cyan/Red', 'redShift'],
                          ['Mag/Green', 'greenShift'],
                          ['Yel/Blue', 'blueShift'],
                        ] as const
                      ).map(([lbl, key]) => (
                        <label key={key} className="flex items-center gap-2 text-[10px]">
                          <span className="w-16 text-[var(--ps-text-muted)]">{lbl}</span>
                          <input
                            type="range"
                            min={-100}
                            max={100}
                            value={activeLayer.adjustment![key] ?? 0}
                            onChange={(e) =>
                              onUpdateLayer(activeLayer.id, {
                                adjustment: { ...activeLayer.adjustment!, [key]: Number(e.target.value) },
                              })
                            }
                            className="flex-1 ps-slider"
                          />
                          <span className="w-8 text-right font-mono-num">{activeLayer.adjustment![key] ?? 0}</span>
                        </label>
                      ))}
                    </>
                  )}
                  {activeLayer.adjustment.kind === 'vibrance' && (
                    <>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Vibrance</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={activeLayer.adjustment.vibrance ?? 0}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, vibrance: Number(e.target.value) },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.vibrance ?? 0}</span>
                      </label>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Saturation</span>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          value={activeLayer.adjustment.saturation ?? 0}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, saturation: Number(e.target.value) },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.saturation ?? 0}</span>
                      </label>
                    </>
                  )}
                  {activeLayer.adjustment.kind === 'photo-filter' && (
                    <>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-[var(--ps-text-muted)]">Optical Tint Color</span>
                        <input
                          type="color"
                          value={activeLayer.adjustment.filterColor || '#f59e0b'}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, filterColor: e.target.value },
                            })
                          }
                          className="w-7 h-5 rounded bg-transparent cursor-pointer"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-[10px]">
                        <span className="w-16 text-[var(--ps-text-muted)]">Density</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={activeLayer.adjustment.filterDensity ?? 30}
                          onChange={(e) =>
                            onUpdateLayer(activeLayer.id, {
                              adjustment: { ...activeLayer.adjustment!, filterDensity: Number(e.target.value) },
                            })
                          }
                          className="flex-1 ps-slider"
                        />
                        <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.filterDensity ?? 30}%</span>
                      </label>
                    </>
                  )}
                  {activeLayer.adjustment.kind === 'black-and-white' && (
                    <label className="flex items-center gap-2 text-[10px]">
                      <span className="w-16 text-[var(--ps-text-muted)]">Contrast</span>
                      <input
                        type="range"
                        min={-100}
                        max={100}
                        value={activeLayer.adjustment.contrast ?? 15}
                        onChange={(e) =>
                          onUpdateLayer(activeLayer.id, {
                            adjustment: { ...activeLayer.adjustment!, contrast: Number(e.target.value) },
                          })
                        }
                        className="flex-1 ps-slider"
                      />
                      <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.contrast ?? 15}</span>
                    </label>
                  )}
                  {activeLayer.adjustment.kind === 'posterize' && (
                    <label className="flex items-center gap-2 text-[10px]">
                      <span className="w-16 text-[var(--ps-text-muted)]">Levels</span>
                      <input
                        type="range"
                        min={2}
                        max={24}
                        value={activeLayer.adjustment.levels ?? 6}
                        onChange={(e) =>
                          onUpdateLayer(activeLayer.id, {
                            adjustment: { ...activeLayer.adjustment!, levels: Number(e.target.value) },
                          })
                        }
                        className="flex-1 ps-slider"
                      />
                      <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.levels ?? 6}</span>
                    </label>
                  )}
                  {activeLayer.adjustment.kind === 'threshold' && (
                    <label className="flex items-center gap-2 text-[10px]">
                      <span className="w-16 text-[var(--ps-text-muted)]">Cutoff</span>
                      <input
                        type="range"
                        min={1}
                        max={254}
                        value={activeLayer.adjustment.threshold ?? 128}
                        onChange={(e) =>
                          onUpdateLayer(activeLayer.id, {
                            adjustment: { ...activeLayer.adjustment!, threshold: Number(e.target.value) },
                          })
                        }
                        className="flex-1 ps-slider"
                      />
                      <span className="w-8 text-right font-mono-num">{activeLayer.adjustment.threshold ?? 128}</span>
                    </label>
                  )}
                  {activeLayer.adjustment.kind === 'gradient-map' && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                        {(
                          [
                            ['Shadow', 'gradientShadow', '#0b1e2d'],
                            ['Midtone', 'gradientMidtone', '#2c7a7b'],
                            ['Highlight', 'gradientHighlight', '#ffcf7d'],
                          ] as const
                        ).map(([lbl, key, fallback]) => (
                          <label key={key} className="flex flex-col items-center gap-1 p-1 rounded bg-[var(--ps-bg-control)]">
                            <span className="text-[9px] text-[var(--ps-text-muted)]">{lbl}</span>
                            <input
                              type="color"
                              value={activeLayer.adjustment![key] || fallback}
                              onChange={(e) =>
                                onUpdateLayer(activeLayer.id, {
                                  adjustment: { ...activeLayer.adjustment!, [key]: e.target.value },
                                })
                              }
                              className="w-7 h-5 rounded bg-transparent cursor-pointer"
                            />
                          </label>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {GRADIENT_MAP_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              onUpdateLayer(activeLayer.id, {
                                adjustment: {
                                  ...activeLayer.adjustment!,
                                  gradientShadow: preset.shadow,
                                  gradientMidtone: preset.midtone,
                                  gradientHighlight: preset.highlight,
                                },
                              })
                            }
                            className="p-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-left cursor-pointer"
                          >
                            <div
                              className="h-2.5 rounded-sm mb-0.5"
                              style={{
                                background: `linear-gradient(90deg, ${preset.shadow}, ${preset.midtone}, ${preset.highlight})`,
                              }}
                            />
                            <div className="text-[9.5px] truncate">{preset.name}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {activeLayer.adjustment.kind === 'invert' && (
                    <p className="text-[10px] text-[var(--ps-text-muted)]">
                      Non-destructively inverts all layers below. Adjust layer Opacity or Clip Mask to refine.
                    </p>
                  )}
                </div>
              )}

              {activeLayer.type === 'text' && activeLayer.textData && (
                <div className="space-y-1.5 pt-1 border-t border-[var(--ps-border-subtle)]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-semibold text-[var(--ps-text-muted)]">Typography</span>
                    {onEditTextLayerOnCanvas && (
                      <button
                        type="button"
                        onClick={() => onEditTextLayerOnCanvas(activeLayer.id)}
                        className="px-2 py-0.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[10px] font-medium cursor-pointer"
                      >
                        Edit on Page
                      </button>
                    )}
                  </div>
                  <select
                    aria-label="Text layer font family"
                    value={activeLayer.textData.fontFamily}
                    onChange={(e) =>
                      onUpdateLayer(activeLayer.id, {
                        textData: { ...activeLayer.textData!, fontFamily: e.target.value },
                      })
                    }
                    className="w-full px-1.5 py-1 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                    style={{ fontFamily: `"${activeLayer.textData.fontFamily}", sans-serif` }}
                  >
                    {[
                      'Plus Jakarta Sans',
                      'Inter',
                      'Playfair Display',
                      'Georgia',
                      'JetBrains Mono',
                      'Impact',
                      'Trebuchet MS',
                      'Arial',
                      'Times New Roman',
                      'Courier New',
                    ].map((f) => (
                      <option key={f} value={f} style={{ fontFamily: `"${f}", sans-serif` }}>
                        {f}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="flex items-center justify-between gap-1">
                      <span className="text-[10px] text-[var(--ps-text-muted)]">Size</span>
                      <input
                        type="number"
                        min={8}
                        max={300}
                        value={activeLayer.textData.fontSize}
                        onChange={(e) =>
                          onUpdateLayer(activeLayer.id, {
                            textData: { ...activeLayer.textData!, fontSize: Math.max(8, Number(e.target.value) || 8) },
                          })
                        }
                        className="w-14 px-1 py-0.5 bg-[var(--ps-bg-control)] rounded font-mono-num text-[11px]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-1">
                      <span className="text-[10px] text-[var(--ps-text-muted)]">Track</span>
                      <input
                        type="number"
                        min={-10}
                        max={60}
                        value={activeLayer.textData.letterSpacing ?? 0}
                        onChange={(e) =>
                          onUpdateLayer(activeLayer.id, {
                            textData: { ...activeLayer.textData!, letterSpacing: Number(e.target.value) || 0 },
                          })
                        }
                        className="w-14 px-1 py-0.5 bg-[var(--ps-bg-control)] rounded font-mono-num text-[11px]"
                      />
                    </label>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <select
                      aria-label="Text layer weight"
                      value={activeLayer.textData.fontWeight}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          textData: {
                            ...activeLayer.textData!,
                            fontWeight: e.target.value as '400' | '600' | '700',
                          },
                        })
                      }
                      className="flex-1 px-1 py-0.5 bg-[var(--ps-bg-control)] rounded text-[10.5px]"
                    >
                      <option value="400">Regular</option>
                      <option value="600">SemiBold</option>
                      <option value="700">Bold</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateLayer(activeLayer.id, {
                          textData: {
                            ...activeLayer.textData!,
                            fontStyle: activeLayer.textData!.fontStyle === 'italic' ? 'normal' : 'italic',
                          },
                        })
                      }
                      className={`px-2 py-0.5 rounded italic text-[11px] cursor-pointer ${
                        activeLayer.textData.fontStyle === 'italic'
                          ? 'bg-[var(--ps-accent)] text-white'
                          : 'bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      I
                    </button>
                    <input
                      type="color"
                      aria-label="Text layer color"
                      value={activeLayer.textData.color}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          textData: { ...activeLayer.textData!, color: e.target.value },
                        })
                      }
                      className="w-6 h-6 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {/* Layer Effects (fx) */}
              <div className="pt-1.5 border-t border-[var(--ps-border-subtle)] space-y-1.5">
                <div className="text-[10px] font-semibold text-[var(--ps-text-muted)]">Layer Effects (fx)</div>
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={activeLayer.effects.dropShadow.enabled}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          effects: {
                            ...activeLayer.effects,
                            dropShadow: { ...activeLayer.effects.dropShadow, enabled: e.target.checked },
                          },
                        })
                      }
                    />
                    <span>Drop Shadow</span>
                  </span>
                  <input
                    type="range"
                    aria-label="Drop shadow blur"
                    min={0}
                    max={48}
                    value={activeLayer.effects.dropShadow.blur}
                    onChange={(e) =>
                      onUpdateLayer(activeLayer.id, {
                        effects: {
                          ...activeLayer.effects,
                          dropShadow: { ...activeLayer.effects.dropShadow, blur: Number(e.target.value), enabled: true },
                        },
                      })
                    }
                    className="w-20 ps-slider"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={activeLayer.effects.outerGlow.enabled}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          effects: {
                            ...activeLayer.effects,
                            outerGlow: { ...activeLayer.effects.outerGlow, enabled: e.target.checked },
                          },
                        })
                      }
                    />
                    <span>Outer Glow</span>
                  </span>
                  <input
                    type="color"
                    aria-label="Outer glow color"
                    value={activeLayer.effects.outerGlow.color}
                    onChange={(e) =>
                      onUpdateLayer(activeLayer.id, {
                        effects: {
                          ...activeLayer.effects,
                          outerGlow: { ...activeLayer.effects.outerGlow, color: e.target.value, enabled: true },
                        },
                      })
                    }
                    className="w-5 h-5 rounded bg-transparent cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={activeLayer.effects.stroke.enabled}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          effects: {
                            ...activeLayer.effects,
                            stroke: { ...activeLayer.effects.stroke, enabled: e.target.checked },
                          },
                        })
                      }
                    />
                    <span>Layer Stroke</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      aria-label="Effect stroke color"
                      value={activeLayer.effects.stroke.color}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          effects: {
                            ...activeLayer.effects,
                            stroke: { ...activeLayer.effects.stroke, color: e.target.value, enabled: true },
                          },
                        })
                      }
                      className="w-5 h-5 rounded bg-transparent cursor-pointer"
                    />
                    <input
                      type="number"
                      aria-label="Effect stroke width"
                      min={1}
                      max={24}
                      value={activeLayer.effects.stroke.width}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          effects: {
                            ...activeLayer.effects,
                            stroke: { ...activeLayer.effects.stroke, width: Math.max(1, Number(e.target.value)), enabled: true },
                          },
                        })
                      }
                      className="w-11 px-1 py-0.5 bg-[var(--ps-bg-control)] rounded font-mono-num text-right"
                    />
                  </div>
                </label>

                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={Boolean(activeLayer.effects.colorOverlay?.enabled)}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          effects: {
                            ...activeLayer.effects,
                            colorOverlay: {
                              color: activeLayer.effects.colorOverlay?.color || '#38bdf8',
                              opacity: activeLayer.effects.colorOverlay?.opacity ?? 60,
                              enabled: e.target.checked,
                            },
                          },
                        })
                      }
                    />
                    <span>Color Overlay</span>
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      type="color"
                      aria-label="Color overlay hue"
                      value={activeLayer.effects.colorOverlay?.color || '#38bdf8'}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          effects: {
                            ...activeLayer.effects,
                            colorOverlay: {
                              color: e.target.value,
                              opacity: activeLayer.effects.colorOverlay?.opacity ?? 60,
                              enabled: true,
                            },
                          },
                        })
                      }
                      className="w-5 h-5 rounded bg-transparent cursor-pointer"
                    />
                    <input
                      type="range"
                      aria-label="Color overlay opacity"
                      min={5}
                      max={100}
                      value={activeLayer.effects.colorOverlay?.opacity ?? 60}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          effects: {
                            ...activeLayer.effects,
                            colorOverlay: {
                              color: activeLayer.effects.colorOverlay?.color || '#38bdf8',
                              opacity: Number(e.target.value),
                              enabled: true,
                            },
                          },
                        })
                      }
                      className="w-14 ps-slider"
                    />
                  </div>
                </label>
              </div>

              {/* Layer Blend If (Luminance Knockout) */}
              <div className="pt-1.5 border-t border-[var(--ps-border-subtle)] space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--ps-text-muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(activeLayer.blendIf?.enabled)}
                      onChange={(e) =>
                        onUpdateLayer(activeLayer.id, {
                          blendIf: {
                            enabled: e.target.checked,
                            blackMin: activeLayer.blendIf?.blackMin ?? 0,
                            blackMax: activeLayer.blendIf?.blackMax ?? 24,
                            whiteMin: activeLayer.blendIf?.whiteMin ?? 230,
                            whiteMax: activeLayer.blendIf?.whiteMax ?? 255,
                          },
                        })
                      }
                    />
                    <span>Blend If (Luma Knockout)</span>
                  </label>
                  {onOpenActionsModal && (
                    <button
                      type="button"
                      onClick={onOpenActionsModal}
                      className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[9.5px] cursor-pointer"
                    >
                      Actions…
                    </button>
                  )}
                </div>
                {activeLayer.blendIf?.enabled && (
                  <div className="space-y-1 pl-1">
                    <label className="flex items-center gap-2 text-[10px]">
                      <span className="w-16 text-[var(--ps-text-muted)]">Knock Dark</span>
                      <input
                        type="range"
                        min={0}
                        max={220}
                        value={activeLayer.blendIf.blackMin}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          onUpdateLayer(activeLayer.id, {
                            blendIf: {
                              ...activeLayer.blendIf!,
                              blackMin: v,
                              blackMax: Math.max(v, Math.min(255, v + 28)),
                            },
                          });
                        }}
                        className="flex-1 ps-slider"
                      />
                      <span className="w-7 text-right font-mono-num">{activeLayer.blendIf.blackMin}</span>
                    </label>
                    <label className="flex items-center gap-2 text-[10px]">
                      <span className="w-16 text-[var(--ps-text-muted)]">Knock Light</span>
                      <input
                        type="range"
                        min={35}
                        max={255}
                        value={activeLayer.blendIf.whiteMax}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          onUpdateLayer(activeLayer.id, {
                            blendIf: {
                              ...activeLayer.blendIf!,
                              whiteMax: v,
                              whiteMin: Math.min(v, Math.max(0, v - 28)),
                            },
                          });
                        }}
                        className="flex-1 ps-slider"
                      />
                      <span className="w-7 text-right font-mono-num">{activeLayer.blendIf.whiteMax}</span>
                    </label>
                  </div>
                )}
              </div>
            </>
          )}

          {activeMidTab === 'brush' && (
            <div className="space-y-2">
              <canvas
                ref={brushPreviewRef}
                width={276}
                height={52}
                className="w-full h-[52px] rounded border border-[var(--ps-border-subtle)]"
              />
              {onOpenBrushStudio && (
                <button
                  type="button"
                  onClick={onOpenBrushStudio}
                  className="w-full py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[10.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Paintbrush className="w-3.5 h-3.5" /> Open Brush Studio &amp; Creator (F5)
                </button>
              )}
              <div className="grid grid-cols-2 gap-1 max-h-[118px] overflow-y-auto pr-0.5">
                {[
                  ...customBrushes,
                  ...BRUSH_PRESETS.filter(
                    (p) => p.id.startsWith('corel-') || p.id.startsWith('rebelle-') || p.id.startsWith('krita-'),
                  ),
                  ...BRUSH_PRESETS.filter(
                    (p) => !p.id.startsWith('corel-') && !p.id.startsWith('rebelle-') && !p.id.startsWith('krita-'),
                  ),
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangeBrush(createDefaultBrushSettings({ ...p.settings, presetId: p.id }))}
                    className={`px-1.5 py-1 rounded text-[10px] truncate text-left cursor-pointer ${
                      brush.presetId === p.id
                        ? 'bg-[var(--ps-accent)] text-white font-medium'
                        : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)]'
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>

              {/* Drawing Tablet & Stylus Dynamics */}
              <div className="p-2 rounded bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-[#31A8FF] flex items-center gap-1">
                    <Pen className="w-3 h-3" /> Tablet &amp; Stylus Dynamics
                  </span>
                  <select
                    aria-label="Tablet pressure curve"
                    value={tabletSettings.pressureCurve}
                    onChange={(e) => onChangeTabletSettings({ pressureCurve: e.target.value as PressureCurve })}
                    className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1 py-0.5 text-[10px]"
                  >
                    <option value="soft">Soft Curve</option>
                    <option value="linear">Linear Curve</option>
                    <option value="firm">Firm Curve</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px]">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tabletSettings.pressureSize}
                      onChange={(e) => onChangeTabletSettings({ pressureSize: e.target.checked })}
                    />
                    <span>Pressure → Size</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tabletSettings.pressureOpacity}
                      onChange={(e) => onChangeTabletSettings({ pressureOpacity: e.target.checked })}
                    />
                    <span>Pressure → Opacity</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tabletSettings.tiltAngle}
                      onChange={(e) => onChangeTabletSettings({ tiltAngle: e.target.checked })}
                    />
                    <span>Tilt → Angle</span>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tabletSettings.palmRejection}
                      onChange={(e) => onChangeTabletSettings({ palmRejection: e.target.checked })}
                    />
                    <span>Palm Rejection</span>
                  </label>
                </div>
                <label className="flex items-center gap-2 text-[10px]">
                  <span className="w-16 text-[var(--ps-text-muted)]">Min Size</span>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={tabletSettings.minSizePercent}
                    onChange={(e) => onChangeTabletSettings({ minSizePercent: Number(e.target.value) })}
                    className="flex-1 ps-slider"
                  />
                  <span className="w-8 text-right font-mono-num">{tabletSettings.minSizePercent}%</span>
                </label>
              </div>

              <div className="space-y-1">
                {(
                  [
                    ['Hard→Mixer', 'autoMixOnHold', 0, 100, '%'],
                    ['Depletion', 'depletionRate', 0, 100, '%'],
                    ['Wetness', 'wetness', 0, 100, '%'],
                    ['Bristle Mix', 'bristleStreaks', 0, 100, '%'],
                    ['3D Impasto', 'impastoDepth', 0, 100, '%'],
                    ['Spacing', 'spacing', 5, 150, '%'],
                    ['Angle', 'angle', 0, 360, '°'],
                    ['Roundness', 'roundness', 10, 100, '%'],
                    ['Scatter', 'scatter', 0, 100, '%'],
                    ['Size Jitter', 'sizeJitter', 0, 100, '%'],
                    ['Opacity Jitter', 'opacityJitter', 0, 100, '%'],
                  ] as const
                ).map(([label, key, min, max, unit]) => (
                  <label key={key} className="flex items-center gap-2">
                    <span className="w-20 text-[var(--ps-text-muted)]">{label}</span>
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={brush[key] ?? 0}
                      onChange={(e) => onChangeBrush({ [key]: Number(e.target.value) })}
                      className="flex-1 ps-slider"
                    />
                    <span className="w-9 text-right font-mono-num">
                      {brush[key] ?? 0}
                      {unit}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {activeMidTab === 'histogram' && (
            <div className="space-y-1.5">
              <canvas
                ref={histogramRef}
                width={260}
                height={105}
                className="w-full h-[105px] rounded border border-[var(--ps-border-subtle)]"
              />
              <div className="flex items-center justify-between text-[10px] text-[var(--ps-text-muted)] font-mono-num">
                <span>Shadows (0)</span>
                <span>Midtones (128)</span>
                <span>Highlights (255)</span>
              </div>
            </div>
          )}
        </div>}
      </section>
    );
  };

  const renderLayersSection = () => {
    const collapsed = Boolean(workspaceLayout.collapsedSections['layers-history']);
    const customHeight = workspaceLayout.sectionHeights?.['layers-history'];
    return (
      <section
        key="layers-history"
        ref={(el) => {
          sectionRefs.current['layers-history'] = el;
        }}
        data-section-id="layers-history"
        data-drag-over={dragOverId === 'layers-history'}
        style={!collapsed && customHeight ? { height: `${customHeight}px` } : undefined}
        {...dockDragHandlers('layers-history')}
        className={`shoal-dock-card flex flex-col border-b border-[var(--ps-border)] overflow-hidden ${
          collapsed ? 'shrink-0' : customHeight ? 'shrink-0' : 'flex-1 min-h-[200px]'
        }`}
      >
        <div
          role="tablist"
          aria-label="Document structure tabs"
          title="Double-click header to minimize or expand"
          draggable
          onDoubleClick={() => onToggleDockCollapsed('layers-history')}
          onDragStart={() => setDragSectionId('layers-history')}
          onDragEnd={() => {
            setDragSectionId(null);
            setDragOverId(null);
          }}
          className="h-6 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center px-1 gap-0.5 shrink-0 cursor-grab active:cursor-grabbing"
        >
          <GripVertical className="w-2.5 h-2.5 text-[var(--ps-text-dim)] shrink-0" aria-hidden="true" />
          {(
            [
              ['layers', t.panels.layers],
              ['channels', 'Ch'],
              ['paths', t.panels.paths],
              ['history', t.panels.history],
              ['collab', 'Live'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeBottomTab === id}
              onClick={() => {
                onChangeBottomTab(id);
                if (collapsed) onExpandDock?.('layers-history');
              }}
              className={`px-1 h-full text-[9.5px] whitespace-nowrap cursor-pointer border-t-2 shrink-0 ${
                activeBottomTab === id && !collapsed
                  ? 'bg-[var(--ps-bg-panel)] text-[var(--ps-text)] border-t-[var(--ps-accent-bright)] font-medium'
                  : 'text-[var(--ps-text-muted)] border-t-transparent hover:text-[var(--ps-text)]'
              }`}
            >
              {label}
            </button>
          ))}
          {renderDockControls('layers-history')}
        </div>

        {!collapsed && <>
        {/* LAYERS PANEL */}
        {activeBottomTab === 'layers' && (
          <div className="flex-1 flex flex-col min-h-0">
            {activeLayer && (
              <div className="p-2 border-b border-[var(--ps-border)] space-y-2 shrink-0">
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Layer blend mode"
                    value={activeLayer.blendMode}
                    onChange={(e) => onUpdateLayer(activeLayer.id, { blendMode: e.target.value as BlendMode })}
                    className="flex-1 min-w-0 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-1 text-[11px]"
                  >
                    {BLEND_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    aria-label="Filter layers by name"
                    placeholder="Filter..."
                    value={layerFilter}
                    onChange={(e) => setLayerFilter(e.target.value)}
                    className="w-20 px-1.5 py-1 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px] shrink-0"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2">
                    <span className="w-12 text-[var(--ps-text-muted)] shrink-0">{t.common.opacity}</span>
                    <input
                      type="range"
                      aria-label="Layer opacity"
                      min={0}
                      max={100}
                      value={activeLayer.opacity}
                      onChange={(e) => onUpdateLayer(activeLayer.id, { opacity: Number(e.target.value) })}
                      className="flex-1 min-w-0 ps-slider"
                    />
                    <span className="font-mono-num w-8 text-right shrink-0">{activeLayer.opacity}%</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <span className="w-12 text-[var(--ps-text-muted)] shrink-0">{t.common.fill}</span>
                    <input
                      type="range"
                      aria-label="Layer fill opacity"
                      min={0}
                      max={100}
                      value={activeLayer.fillOpacity}
                      onChange={(e) => onUpdateLayer(activeLayer.id, { fillOpacity: Number(e.target.value) })}
                      className="flex-1 min-w-0 ps-slider"
                    />
                    <span className="font-mono-num w-8 text-right shrink-0">{activeLayer.fillOpacity}%</span>
                  </label>
                </div>

                {/* Artist Layer Quick Locks: Alpha Lock, Clip Mask, Position Lock */}
                <div className="flex items-center gap-1 pt-0.5">
                  <button
                    type="button"
                    title="Alpha Lock (/) — Paint strictly inside existing pixels"
                    onClick={() => onUpdateLayer(activeLayer.id, { alphaLock: !activeLayer.alphaLock })}
                    className={`flex-1 py-1 px-1 rounded text-[9.5px] font-medium flex items-center justify-center gap-1 border cursor-pointer transition-colors ${
                      activeLayer.alphaLock
                        ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                        : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] border-[var(--ps-border-subtle)] hover:text-[var(--ps-text)]'
                    }`}
                  >
                    <Grid className="w-2.5 h-2.5" /> α Lock
                  </button>
                  <button
                    type="button"
                    title="Clipping Mask (Alt+Ctrl+G) — Clip this layer to the layer directly below"
                    onClick={() => onUpdateLayer(activeLayer.id, { clippingMask: !activeLayer.clippingMask })}
                    className={`flex-1 py-1 px-1 rounded text-[9.5px] font-medium flex items-center justify-center gap-1 border cursor-pointer transition-colors ${
                      activeLayer.clippingMask
                        ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                        : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] border-[var(--ps-border-subtle)] hover:text-[var(--ps-text)]'
                    }`}
                  >
                    <CornerDownRight className="w-2.5 h-2.5" /> Clip
                  </button>
                  <button
                    type="button"
                    title="Lock Layer Position (prevents accidental Move tool nudges while allowing painting)"
                    onClick={() => onUpdateLayer(activeLayer.id, { positionLocked: !activeLayer.positionLocked })}
                    className={`flex-1 py-1 px-1 rounded text-[9.5px] font-medium flex items-center justify-center gap-1 border cursor-pointer transition-colors ${
                      activeLayer.positionLocked
                        ? 'bg-amber-500 text-black border-amber-400 font-semibold'
                        : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] border-[var(--ps-border-subtle)] hover:text-[var(--ps-text)]'
                    }`}
                  >
                    <Lock className="w-2.5 h-2.5" /> Pos
                  </button>
                </div>

                {/* Layer Type Quick Filter Chips */}
                <div className="flex items-center gap-0.5 pt-0.5">
                  {(
                    [
                      ['all', 'All'],
                      ['raster', 'Pix'],
                      ['text', 'Txt'],
                      ['vector', 'Vec'],
                      ['adjustment', 'Adj'],
                      ['group', 'Grp'],
                    ] as const
                  ).map(([kind, label]) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setLayerTypeFilter(kind)}
                      className={`flex-1 py-0.5 rounded text-[9px] font-medium cursor-pointer transition-colors ${
                        layerTypeFilter === kind
                          ? 'bg-[var(--ps-accent)] text-white'
                          : 'bg-[var(--ps-bg-app)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Layer Stack List with Drag-and-Drop Reordering, Inline Rename & Context Menu */}
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--ps-border)]">
              {filteredLayers.map((layer) => {
                const isActive = layer.id === activeLayerId;
                const isRenaming = renamingLayerId === layer.id;
                const isDropTarget = dragOverLayerId === layer.id && dragLayerId !== layer.id;
                return (
                  <div
                    key={layer.id}
                    draggable={!isRenaming && Boolean(onReorderLayer)}
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDragLayerId(layer.id);
                    }}
                    onDragOver={(e) => {
                      if (!dragLayerId || dragLayerId === layer.id) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOverLayerId(layer.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverLayerId === layer.id) setDragOverLayerId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (dragLayerId && dragLayerId !== layer.id) {
                        onReorderLayer?.(dragLayerId, layer.id);
                      }
                      setDragLayerId(null);
                      setDragOverLayerId(null);
                    }}
                    onDragEnd={() => {
                      setDragLayerId(null);
                      setDragOverLayerId(null);
                    }}
                    onContextMenu={(e) => onLayerContextMenu(e, layer)}
                    style={{
                      borderLeftWidth: layer.colorTag && layer.colorTag !== 'none' ? 3 : 0,
                      borderLeftColor: layer.colorTag && layer.colorTag !== 'none' ? LAYER_TAG_HEX[layer.colorTag] : 'transparent',
                    }}
                    className={`flex items-center gap-1.5 px-2 py-1.5 transition-colors ${
                      isActive ? 'bg-[var(--ps-accent-soft)]' : 'hover:bg-[var(--ps-bg-control)]/50'
                    } ${isDropTarget ? 'border-t-2 border-t-[var(--ps-accent-bright)]' : ''}`}
                  >
                    <button
                      type="button"
                      title="Click to toggle visibility · Alt+Click to Solo this layer"
                      aria-label={`${layer.visible ? 'Hide' : 'Show'} layer ${layer.name}`}
                      onClick={(e) => {
                        if (e.altKey && onSoloLayer) {
                          onSoloLayer(layer.id);
                        } else {
                          onUpdateLayer(layer.id, { visible: !layer.visible });
                        }
                      }}
                      className="p-1 text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer shrink-0"
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-40" />}
                    </button>

                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        onSelectLayer(layer.id);
                        if (layer.type === 'adjustment') onChangeMidTab('properties');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectLayer(layer.id);
                        }
                      }}
                      className={`flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer ${
                        layer.parentId ? 'pl-4' : ''
                      } ${layer.clippingMask ? 'pl-2.5' : ''}`}
                    >
                      {layer.type === 'group' && (
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={layer.expanded === false ? `Expand group ${layer.name}` : `Collapse group ${layer.name}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateLayer(layer.id, { expanded: layer.expanded === false });
                          }}
                          className="p-0.5 text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] shrink-0 -ml-1"
                        >
                          {layer.expanded === false ? (
                            <ChevronRight className="w-3 h-3" />
                          ) : (
                            <ChevronDown className="w-3 h-3" />
                          )}
                        </span>
                      )}
                      {layer.clippingMask && (
                        <CornerDownRight
                          className="w-3 h-3 text-[var(--ps-accent-bright)] shrink-0 -ml-1"
                          aria-label="Clipped to layer below"
                        />
                      )}
                      <div
                        title={
                          layer.type === 'text'
                            ? 'Double-click to edit text · Ctrl+Click to select layer pixels'
                            : 'Ctrl+Click to select layer pixels'
                        }
                        onClick={(e) => {
                          if ((e.ctrlKey || e.metaKey) && onSelectLayerPixels) {
                            e.stopPropagation();
                            onSelectLayerPixels(layer.id);
                          }
                        }}
                        onDoubleClick={(e) => {
                          if (layer.type === 'text' && onEditTextLayerOnCanvas) {
                            e.stopPropagation();
                            onEditTextLayerOnCanvas(layer.id);
                          }
                        }}
                        className={`w-9 h-7 rounded-[2px] border border-[var(--ps-border-subtle)] overflow-hidden flex items-center justify-center shrink-0 ${
                          layer.type === 'adjustment'
                            ? 'bg-gradient-to-br from-[#38bdf8]/25 to-[#0ea5e9]/10'
                            : layer.type === 'group'
                              ? 'bg-[var(--ps-bg-control)]'
                              : 'ps-checkerboard'
                        }`}
                      >
                        {layer.type === 'adjustment' ? (
                          <Contrast className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" />
                        ) : layer.type === 'group' ? (
                          layer.expanded === false ? (
                            <Folder className="w-3.5 h-3.5 text-amber-400" />
                          ) : (
                            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                          )
                        ) : layer.thumbnail ? (
                          <img src={layer.thumbnail} alt="" className="w-full h-full object-contain" />
                        ) : layer.type === 'text' ? (
                          <TypeIcon className="w-3.5 h-3.5 text-[#111]" />
                        ) : layer.type === 'vector' ? (
                          <PenTool className="w-3.5 h-3.5 text-[#111]" />
                        ) : (
                          <ImageIcon className="w-3.5 h-3.5 text-[#111]" />
                        )}
                      </div>

                      {layer.maskEnabled && layer.maskCanvas && (
                        <span
                          title="Click to edit Layer Mask"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectLayer(layer.id);
                            onToggleEditingMask();
                          }}
                          className={`w-6 h-6 rounded-[2px] bg-white border flex items-center justify-center text-[8px] font-bold text-black shrink-0 ${
                            isActive && editingMask ? 'border-[#31A8FF] ring-2 ring-[#31A8FF]' : 'border-[var(--ps-border-subtle)]'
                          }`}
                        >
                          M
                        </span>
                      )}

                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <input
                            type="text"
                            autoFocus
                            aria-label="Rename layer"
                            value={renamingValue}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setRenamingValue(e.target.value)}
                            onBlur={() => {
                              const trimmed = renamingValue.trim();
                              if (trimmed && trimmed !== layer.name) {
                                onUpdateLayer(layer.id, { name: trimmed });
                              }
                              setRenamingLayerId(null);
                            }}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') {
                                const trimmed = renamingValue.trim();
                                if (trimmed && trimmed !== layer.name) {
                                  onUpdateLayer(layer.id, { name: trimmed });
                                }
                                setRenamingLayerId(null);
                              } else if (e.key === 'Escape') {
                                setRenamingLayerId(null);
                              }
                            }}
                            className="w-full px-1 py-0.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-accent)] text-[11px] text-[var(--ps-text)] outline-none"
                          />
                        ) : (
                          <div
                            title="Double-click to rename · Drag to reorder"
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setRenamingLayerId(layer.id);
                              setRenamingValue(layer.name);
                            }}
                            className="truncate text-[11px] text-[var(--ps-text)] font-medium flex items-center gap-1"
                          >
                            <span className="truncate">{layer.name}</span>
                            {layer.alphaLock && (
                              <span
                                title="Alpha Locked"
                                className="text-[8px] px-1 rounded bg-[var(--ps-accent)]/25 text-[var(--ps-accent-bright)] font-mono-num shrink-0"
                              >
                                α
                              </span>
                            )}
                          </div>
                        )}
                        <div className="text-[10px] text-[var(--ps-text-muted)] flex items-center gap-1">
                          <span className="capitalize">
                            {layer.type === 'adjustment' && layer.adjustment
                              ? ADJUSTMENT_LABELS[layer.adjustment.kind]
                              : layer.type}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{layer.opacity}%</span>
                          {layer.blendMode !== 'normal' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{layer.blendMode}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={`${layer.locked ? 'Unlock' : 'Lock'} layer ${layer.name}`}
                      onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked })}
                      className="p-1 text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer shrink-0"
                    >
                      {layer.locked ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 opacity-35" />}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Bottom Layers Action Bar (with New Adjustment Layer & New Group Folder) */}
            <div className="relative h-7 bg-[var(--ps-bg-panel-header)] border-t border-[var(--ps-border)] flex items-center justify-between px-1 shrink-0">
              {showAdjMenu && onAddAdjustmentLayer && (
                <div
                  role="menu"
                  aria-label="New Adjustment Layer"
                  className="absolute bottom-9 left-2 z-50 w-48 py-1 rounded-lg bg-[var(--ps-bg-panel)] border border-[var(--ps-border)] shadow-2xl"
                >
                  <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--ps-text-dim)] border-b border-[var(--ps-border)]">
                    New Adjustment Layer
                  </div>
                  {ALL_ADJUSTMENT_KINDS.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onAddAdjustmentLayer(kind);
                        onChangeMidTab('properties');
                        setShowAdjMenu(false);
                      }}
                      className="w-full px-2.5 py-1.5 text-left text-[11px] text-[var(--ps-text)] hover:bg-[var(--ps-accent)] hover:text-white cursor-pointer flex items-center gap-2"
                    >
                      <Contrast className="w-3 h-3 opacity-75 shrink-0" />
                      <span>{ADJUSTMENT_LABELS[kind]}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="New Raster Layer"
                  title="New Raster Layer"
                  onClick={onAddLayer}
                  className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                {onPlaceFileAsLayer && (
                  <button
                    type="button"
                    aria-label="Import Image or File as New Layer"
                    title="Place Image / File as New Layer (Shift+Ctrl+P)"
                    onClick={onPlaceFileAsLayer}
                    className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-accent-bright)] cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                  </button>
                )}
                {onAddAdjustmentLayer && (
                  <button
                    type="button"
                    aria-label="New Adjustment Layer"
                    title="New Non-Destructive Adjustment Layer"
                    onClick={() => setShowAdjMenu((v) => !v)}
                    className={`p-1 rounded cursor-pointer ${
                      showAdjMenu
                        ? 'bg-[var(--ps-accent)] text-white'
                        : 'hover:bg-[var(--ps-bg-control)] text-[var(--ps-accent-bright)]'
                    }`}
                  >
                    <Contrast className="w-3.5 h-3.5" />
                  </button>
                )}
                {onAddLayerGroup && (
                  <button
                    type="button"
                    aria-label="New Layer Group"
                    title="New Layer Group / Folder (Ctrl+G)"
                    onClick={onAddLayerGroup}
                    className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-amber-400 cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="New Vector Layer"
                  title="New Vector Layer"
                  onClick={onAddVectorLayer}
                  className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="New Type Layer"
                  title="New Type Layer"
                  onClick={onAddTextLayer}
                  className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                >
                  <TypeIcon className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Add or Toggle Layer Mask"
                  title="Add / Edit Layer Mask"
                  onClick={() => activeLayer && onAddOrToggleLayerMask(activeLayer.id)}
                  className={`p-1 rounded cursor-pointer ${
                    activeLayer?.maskEnabled
                      ? 'bg-[var(--ps-accent-soft)] text-[#31A8FF]'
                      : 'hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                  }`}
                >
                  <SquareDot className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Duplicate Active Layer"
                  title="Duplicate Layer (Ctrl+J)"
                  onClick={onDuplicateLayer}
                  className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Merge Active Layer Down"
                  title="Merge Down (Ctrl+E)"
                  onClick={onMergeDown}
                  className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                >
                  <Merge className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Move Layer Up"
                  title="Move Layer Up"
                  onClick={() => activeLayer && onMoveLayerOrder(activeLayer.id, 'up')}
                  className="p-1.5 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Move Layer Down"
                  title="Move Layer Down"
                  onClick={() => activeLayer && onMoveLayerOrder(activeLayer.id, 'down')}
                  className="p-1.5 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Delete Active Layer"
                  title="Delete Layer"
                  disabled={layers.length <= 1}
                  onClick={() => activeLayer && onDeleteLayer(activeLayer.id)}
                  className="p-1.5 rounded hover:bg-red-600/30 text-[var(--ps-text-muted)] hover:text-red-400 disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CHANNELS PANEL */}
        {activeBottomTab === 'channels' && (
          <div className="p-2.5 space-y-1.5 overflow-y-auto">
            {(
              [
                ['RGB Composite', channels.r && channels.g && channels.b, () => onChangeChannels({ r: true, g: true, b: true })],
                ['Red Channel', channels.r, () => onChangeChannels({ ...channels, r: !channels.r })],
                ['Green Channel', channels.g, () => onChangeChannels({ ...channels, g: !channels.g })],
                ['Blue Channel', channels.b, () => onChangeChannels({ ...channels, b: !channels.b })],
              ] as const
            ).map(([label, checked, toggle]) => (
              <label key={label} className="flex items-center justify-between px-2 py-2 rounded bg-[var(--ps-bg-control)] cursor-pointer">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={checked} onChange={toggle} />
                  <span>{label}</span>
                </span>
                <span className="text-[10px] text-[var(--ps-text-muted)] font-mono-num">8-bit</span>
              </label>
            ))}
          </div>
        )}

        {/* PATHS / VECTOR PANEL */}
        {activeBottomTab === 'paths' && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {allVectorShapes.length === 0 ? (
                <div className="text-center py-6 text-[var(--ps-text-muted)] space-y-2">
                  <p>No vector paths yet.</p>
                  <p className="text-[10px]">Use Pen (P), Direct Select (A), Vector Splat, or Image Trace Studio.</p>
                </div>
              ) : (
                allVectorShapes.map(({ layerId, layerName, shape }) => (
                  <div key={shape.id} className="flex items-center justify-between px-2 py-1.5 rounded bg-[var(--ps-bg-control)]">
                    <div className="min-w-0">
                      <div className="font-medium capitalize truncate">
                        {shape.kind === 'path' ? 'Bezier Path' : `${shape.kind} Shape`} {shape.anchors ? `(${shape.anchors.length} pts)` : ''}
                      </div>
                      <div className="text-[10px] text-[var(--ps-text-muted)] truncate">{layerName}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRasterizeLayer(layerId)}
                      className="px-2 py-0.5 text-[10px] rounded bg-[var(--ps-bg-panel)] hover:bg-[var(--ps-accent)] hover:text-white cursor-pointer"
                    >
                      Rasterize
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="p-2 border-t border-[var(--ps-border)] space-y-1.5">
              <button
                type="button"
                onClick={onOpenVectorTrace}
                className="w-full py-1.5 text-[11px] font-semibold rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" /> Image Trace Studio...
              </button>
              <button
                type="button"
                onClick={onExportVectorsSvg}
                className="w-full py-1.5 text-[11px] font-medium rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                Export Vector Paths (.svg)
              </button>
            </div>
          </div>
        )}

        {/* HISTORY PANEL */}
        {activeBottomTab === 'history' && (
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--ps-border)]">
            {history.map((snap, idx) => (
              <button
                key={snap.id}
                type="button"
                onClick={() => onJumpHistory(idx)}
                className={`w-full px-3 py-1.5 text-left flex items-center justify-between cursor-pointer ${
                  idx === historyIndex
                    ? 'bg-[var(--ps-accent-soft)] text-[var(--ps-text)] font-medium'
                    : idx > historyIndex
                      ? 'text-[var(--ps-text-dim)]'
                      : 'text-[var(--ps-text-muted)] hover:bg-[var(--ps-bg-control)]/60'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <LayersIcon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{snap.label}</span>
                </span>
                <span className="font-mono-num text-[10px] opacity-70">#{idx + 1}</span>
              </button>
            ))}
          </div>
        )}

        {/* SHARED WORKSPACE & LIVE COLLABORATION PANEL */}
        {activeBottomTab === 'collab' && (
          <div className="flex-1 flex flex-col min-h-0">
            {workspaceMode === 'personal' ? (
              <div className="flex-1 p-4 flex flex-col items-center justify-center text-center space-y-3">
                <Users className="w-7 h-7 text-[var(--ps-text-muted)]" />
                <div className="space-y-1">
                  <div className="font-semibold text-xs">Personal Local Workspace</div>
                  <p className="text-[10px] text-[var(--ps-text-muted)] leading-relaxed">
                    You are editing locally with no sign-in required. Switch to a Shared Workspace anytime and send the invite code to collaborate live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenCollabModal}
                  className="px-3 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Create or Join Shared Workspace
                </button>
              </div>
            ) : (
              <>
                <div className="p-2 border-b border-[var(--ps-border)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold font-mono-num text-[var(--ps-accent-bright)] truncate">
                      Code: {workspaceCode}
                    </div>
                    <div className="text-[10px] text-[var(--ps-text-muted)]">
                      {collabEnabled && collabConnected ? `${peers.length} connected` : 'Connecting...'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (workspaceCode) {
                          navigator.clipboard?.writeText(workspaceCode);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 1600);
                        }
                      }}
                      className="px-2 py-1 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[10px] cursor-pointer"
                    >
                      {copiedCode ? 'Copied' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenCollabModal}
                      className="px-2 py-1 rounded bg-[var(--ps-accent)] text-white text-[10px] font-medium cursor-pointer"
                    >
                      Switch
                    </button>
                  </div>
                </div>

                <div className="p-2 border-b border-[var(--ps-border)] space-y-1 max-h-24 overflow-y-auto">
                  {peers.map((p) => (
                    <div key={p.clientId} className="flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                        <span className="truncate">{p.name}</span>
                      </span>
                      <span className="text-[10px] text-[var(--ps-text-muted)] capitalize">{p.tool}</span>
                    </div>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                  {chatMessages.length === 0 ? (
                    <p className="text-[10px] text-[var(--ps-text-muted)] text-center py-4">
                      Send notes or art direction to teammates in this workspace.
                    </p>
                  ) : (
                    chatMessages.map((m) => (
                      <div key={m.id} className="bg-[var(--ps-bg-control)] rounded p-1.5 space-y-0.5">
                        <div className="text-[10px] font-semibold" style={{ color: m.senderColor }}>
                          {m.senderName}
                        </div>
                        <div className="text-[11px] break-words">{m.text}</div>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (chatInput.trim()) {
                      onSendChat(chatInput);
                      setChatInput('');
                    }
                  }}
                  className="p-1.5 border-t border-[var(--ps-border)] flex items-center gap-1"
                >
                  <input
                    type="text"
                    aria-label="Collaboration chat message"
                    placeholder="Message teammates..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1 bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded text-[11px]"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="p-1.5 rounded bg-[var(--ps-accent)] text-white cursor-pointer"
                  >
                    <Send className="w-3 h-3" />
                  </button>
                </form>
              </>
            )}
          </div>
        )}
        </>}
      </section>
    );
  };

  const sectionRenderers: Record<DockSectionId, () => React.ReactNode> = {
    'navigator-color': renderColorSection,
    'inspector-brush': renderInspectorSection,
    'layers-history': renderLayersSection,
  };

  return (
    <aside
      aria-label="Studio docked panels"
      data-testid="studio-panels-sidebar"
      style={{ width: `${sidebarWidth}px` }}
      className={`${
        open
          ? `fixed inset-y-7 ${dockOnLeft ? 'left-0' : 'right-0'} flex z-40 shadow-2xl lg:relative lg:inset-y-0 lg:shadow-none`
          : 'hidden'
      } bg-[var(--ps-bg-panel)] ${
        dockOnLeft ? 'border-r' : 'border-l'
      } border-[var(--ps-border)] flex-col shrink-0 overflow-hidden text-[11px]`}
    >
      {/* Horizontal Edge-Drag Sidebar Resizer */}
      {onResizeInspectorWidth && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize studio panels sidebar"
          data-testid="inspector-resizer"
          title="Drag edge to resize studio panels · Double-click to reset"
          onPointerDown={handleSidebarResizeDown}
          onDoubleClick={() => onResizeInspectorWidth(DEFAULT_INSPECTOR_WIDTH)}
          className={`hidden lg:block absolute top-0 bottom-0 w-[6px] cursor-col-resize z-30 transition-colors ${
            dockOnLeft ? '-right-[3px]' : '-left-[3px]'
          } ${
            resizingSidebar
              ? 'bg-[var(--ps-accent-bright)]/80'
              : 'bg-transparent hover:bg-[var(--ps-accent-bright)]/50'
          }`}
        />
      )}

      {/* Mobile Drawer Close Header */}
      <div className="lg:hidden flex items-center justify-between px-3 py-1.5 bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)]">
        <span className="font-semibold text-[11px]">Panels</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close panels drawer"
          className="p-1 text-[var(--ps-text-muted)] hover:text-white"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Hidden Panels Restoration / Reset Bar */}
      {workspaceLayout.hiddenSections.length > 0 && (
        <div className="px-2 py-1.5 bg-[var(--ps-bg-app)] border-b border-[var(--ps-border)] flex items-center justify-between gap-1.5 shrink-0">
          <div className="flex items-center gap-1 flex-wrap min-w-0">
            {workspaceLayout.hiddenSections.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => onToggleDockHidden(id)}
                className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[9px] cursor-pointer"
              >
                + {DOCK_SECTION_LABELS[id].split(' ')[0]}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onResetWorkspaceLayout}
            title="Reset Workspace Layout"
            className="p-1 rounded text-[var(--ps-accent-bright)] hover:bg-[var(--ps-bg-control)] shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      )}

      {visibleSections.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3 text-[var(--ps-text-muted)]">
          <p className="text-xs">All dock panels are hidden for focus mode.</p>
          <button
            type="button"
            onClick={onResetWorkspaceLayout}
            className="px-3 py-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Workspace Layout
          </button>
        </div>
      ) : (
        visibleSections.map((sectionId, idx) => (
          <React.Fragment key={sectionId}>
            {sectionRenderers[sectionId]()}
            {onResizeSectionHeight &&
              idx < visibleSections.length - 1 &&
              !workspaceLayout.collapsedSections[sectionId] && (
                <div
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label={`Resize ${DOCK_SECTION_LABELS[sectionId]} height`}
                  data-testid={`section-resizer-${sectionId}`}
                  title="Drag to resize panel height · Double-click to reset"
                  onPointerDown={(e) => handleSectionResizeDown(e, sectionId)}
                  onDoubleClick={() => onResizeSectionHeight(sectionId, undefined)}
                  className={`h-[5px] -my-[2px] cursor-row-resize z-20 shrink-0 transition-colors ${
                    resizingSectionId === sectionId
                      ? 'bg-[var(--ps-accent-bright)]/80'
                      : 'bg-transparent hover:bg-[var(--ps-accent-bright)]/50'
                  }`}
                />
              )}
          </React.Fragment>
        ))
      )}
    </aside>
  );
};
