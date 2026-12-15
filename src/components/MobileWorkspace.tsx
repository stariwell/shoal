import React, { useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Contrast,
  Copy,
  CornerDownRight,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FolderOpen,
  FolderPlus,
  Grid,
  Hand,
  Image as ImageIcon,
  ImagePlus,
  Layers as LayersIcon,
  Lock,
  Maximize2,
  Merge,
  Monitor,
  MoreHorizontal,
  Paintbrush,
  Palette,
  Pipette,
  Plus,
  Redo2,
  Settings,
  Sliders,
  Sparkles,
  SquareDot,
  Stamp,
  Trash2,
  Type as TypeIcon,
  Undo2,
  Unlock,
  Upload,
  Users,
  Wand2,
  Waves,
  X,
} from 'lucide-react';
import type {
  AdjustmentKind,
  BlendMode,
  BrushSettings,
  FilterDialogType,
  FreeTransformState,
  Layer,
  SelectionRegion,
  SymmetryMode,
  ToolId,
} from '../types/editor';
import { ADJUSTMENT_LABELS, ALL_ADJUSTMENT_KINDS } from '../engine/adjustments';
import { BRUSH_PRESETS, createDefaultBrushSettings } from '../engine/brush';
import type { BrushPreset } from '../engine/brush';
import type { StudioUserSettings } from '../engine/layerImport';
import {
  PHOTOSHOP_SWATCHES,
  computeColorHarmonies,
  hexToRgb,
  hsbToRgb,
  rgbToHex,
  rgbToHsb,
} from '../engine/color';
import { ShoalLogo } from './ShoalLogo';
import { TOOL_REGISTRY } from './Toolbar';
import { ArtistColorWheel } from './ArtistColorWheel';
import type { ColorWheelMode } from '../engine/colorWheel';
import type { ShapeToolOptions, TextToolOptions } from './OptionsBar';
import {
  COMPOSITION_GUIDE_OPTIONS,
  GRADIENT_MAP_PRESETS,
  type CompositionGuideType,
} from '../engine/studioProFeatures';

type MobileSheet = 'none' | 'tools' | 'brush' | 'color' | 'adjust' | 'layers' | 'more';

const MOBILE_FAVORITE_TOOLS: ToolId[] = [
  'brush',
  'eraser',
  'quick-select',
  'lasso',
  'healing',
  'move',
  'text',
  'bucket',
];

const MOBILE_TOOL_GROUPS: Array<{ title: string; tools: ToolId[] }> = [
  {
    title: 'Paint & Retouch',
    tools: [
      'brush',
      'pencil',
      'eraser',
      'smudge',
      'blur-tool',
      'sharpen-tool',
      'healing',
      'clone',
      'dodge',
      'burn',
      'sponge',
    ],
  },
  {
    title: 'Fill & Color',
    tools: ['bucket', 'gradient', 'eyedropper', 'measure'],
  },
  {
    title: 'Select & Crop',
    tools: ['quick-select', 'magic-wand', 'marquee-rect', 'marquee-ellipse', 'lasso', 'lasso-poly', 'crop'],
  },
  {
    title: 'Vector, Type & View',
    tools: [
      'move',
      'pen',
      'path-select',
      'text',
      'shape-rect',
      'shape-ellipse',
      'shape-line',
      'shape-polygon',
      'shape-splat',
      'hand',
      'rotate-view',
      'zoom',
    ],
  },
];

function shortToolLabel(id: ToolId): string {
  const map: Partial<Record<ToolId, string>> = {
    move: 'Move',
    'marquee-rect': 'Rect Sel',
    'marquee-ellipse': 'Oval Sel',
    lasso: 'Lasso',
    'lasso-poly': 'Poly Lasso',
    'quick-select': 'Quick Sel',
    'magic-wand': 'Wand',
    crop: 'Crop',
    eyedropper: 'Pick',
    measure: 'Ruler',
    healing: 'Spot Heal',
    brush: 'Brush',
    pencil: 'Pencil',
    clone: 'Clone',
    eraser: 'Eraser',
    bucket: 'Bucket',
    gradient: 'Gradient',
    'blur-tool': 'Blur',
    'sharpen-tool': 'Sharpen',
    smudge: 'Smudge',
    dodge: 'Dodge',
    burn: 'Burn',
    sponge: 'Sponge',
    pen: 'Pen',
    'path-select': 'Path Sel',
    text: 'Type',
    'shape-rect': 'Rect',
    'shape-ellipse': 'Ellipse',
    'shape-line': 'Line',
    'shape-polygon': 'Polygon',
    'shape-splat': 'Ink Splat',
    hand: 'Pan',
    'rotate-view': 'Rotate',
    zoom: 'Zoom',
  };
  return map[id] || TOOL_REGISTRY[id].label;
}

const BLEND_OPTIONS: Array<{ value: BlendMode; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'difference', label: 'Difference' },
  { value: 'color', label: 'Color' },
  { value: 'luminosity', label: 'Luminosity' },
];

/**
 * Ergonomic Procreate / Photoshop Mobile vertical edge scrubber.
 * Pointer-captured vertical drag lets the user's non-dominant thumb glide Size & Opacity
 * smoothly without covering the center artwork.
 */
interface EdgeThumbSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (next: number) => void;
}

const EdgeThumbSlider: React.FC<EdgeThumbSliderProps> = ({ label, value, min, max, unit, onChange }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const updateFromClientY = (clientY: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.height <= 0) return;
    const t = Math.max(0, Math.min(1, 1 - (clientY - rect.top) / rect.height));
    const next = Math.round(min + t * (max - min));
    onChange(next);
  };

  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(1, max - min)) * 100));

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={`Edge ${label} scrubber`}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          e.stopPropagation();
          updateFromClientY(e.clientY);
        }}
        onPointerUp={(e) => {
          if (dragging) {
            e.stopPropagation();
            setDragging(false);
          }
        }}
        onPointerCancel={() => setDragging(false)}
        className="relative w-9 h-24 rounded-full bg-[var(--ps-bg-panel)]/85 backdrop-blur-md border border-[var(--ps-border)] shadow-lg flex items-center justify-center touch-none cursor-ns-resize"
      >
        <div className="w-1.5 h-[72px] rounded-full bg-[var(--ps-bg-control)] relative overflow-hidden">
          <div
            className="absolute left-0 right-0 bottom-0 rounded-full bg-[var(--ps-accent-bright)]"
            style={{ height: `${pct}%` }}
          />
        </div>
        <div
          className="absolute left-1/2 -translate-x-1/2 w-5 h-3 rounded-full bg-white shadow border border-black/30 pointer-events-none"
          style={{ bottom: `calc(${pct * 0.72}% + 8px)` }}
        />
      </div>
      <span className="text-[9px] font-mono-num font-semibold text-[var(--ps-text)] bg-[var(--ps-bg-panel)]/90 px-1.5 py-0.5 rounded border border-[var(--ps-border)] leading-none">
        {value}
        {unit}
      </span>
    </div>
  );
};

export interface MobileWorkspaceProps {
  children: React.ReactNode;
  docName: string;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onZoomFit: () => void;
  activeTool: ToolId;
  onSelectTool: (t: ToolId) => void;
  fgColor: string;
  bgColor: string;
  colorWheelMode: ColorWheelMode;
  onChangeColorWheelMode: (mode: ColorWheelMode) => void;
  onChangeFgColor: (hex: string) => void;
  onSwapColors: () => void;
  brush: BrushSettings;
  customBrushes: BrushPreset[];
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  symmetry: SymmetryMode;
  onChangeSymmetry: (s: SymmetryMode) => void;
  selection: SelectionRegion | null;
  onInvertSelection: () => void;
  onDeselect: () => void;
  onContentAwareFill: () => void;
  onClearLayer: () => void;
  onFreeTransform: () => void;
  onCenterActiveLayer: () => void;
  viewFlipX: boolean;
  grayscaleProof: boolean;
  onToggleViewFlip: () => void;
  onToggleGrayscaleProof: () => void;
  studioSettings: StudioUserSettings;
  onChangeStudioSettings: (patch: Partial<StudioUserSettings>) => void;
  layers: Layer[];
  activeLayerId: string;
  onSelectLayer: (id: string) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>) => void;
  onAddLayer: () => void;
  onPlaceFileAsLayer: () => void;
  onAddTextLayer: () => void;
  onAddLayerGroup: () => void;
  onAddAdjustmentLayer: (kind: AdjustmentKind) => void;
  onAddOrToggleLayerMask: (id: string) => void;
  onDuplicateLayer: () => void;
  onMergeDown: () => void;
  onStampVisible: () => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayerOrder: (id: string, dir: 'up' | 'down') => void;
  onDropFiles: (files: FileList, dropZone?: 'auto' | 'place-layer' | 'open-document') => void;
  onOpenNewDoc: () => void;
  onOpenFile: () => void;
  onOpenExport: () => void;
  onOpenBrushStudio: () => void;
  onOpenCameraRaw: () => void;
  onOpenCurves: () => void;
  onOpenLiquify: () => void;
  onOpenFilter: (type: FilterDialogType) => void;
  onOpenVectorTrace: () => void;
  onOpenCollab: () => void;
  onOpenPreferences: () => void;
  onSwitchToDesktopLayout?: () => void;
  // Photoshop Mobile 1:1 Parity Props
  freeTransform?: FreeTransformState | null;
  onChangeFreeTransform?: (patch: Partial<FreeTransformState>) => void;
  onCommitFreeTransform?: () => void;
  onCancelFreeTransform?: () => void;
  onFlipActiveLayer?: (dir: 'horizontal' | 'vertical') => void;
  hasPendingCrop?: boolean;
  onApplyCrop?: () => void;
  onCancelCrop?: () => void;
  editingMask?: boolean;
  onToggleEditingMask?: () => void;
  quickSelectMode?: 'add' | 'subtract';
  onChangeQuickSelectMode?: (m: 'add' | 'subtract') => void;
  onOpenRefineEdge?: () => void;
  onOpenColorRange?: () => void;
  onCreateMaskFromSelection?: () => void;
  clonePickMode?: boolean;
  onToggleClonePickMode?: () => void;
  shapeOpts?: ShapeToolOptions;
  onChangeShapeOpts?: (patch: Partial<ShapeToolOptions>) => void;
  textOpts?: TextToolOptions;
  onChangeTextOpts?: (patch: Partial<TextToolOptions>) => void;
  isEditingText?: boolean;
  onCommitTextEdit?: () => void;
  onCancelTextEdit?: () => void;
  compositionGuide?: CompositionGuideType;
  onChangeCompositionGuide?: (g: CompositionGuideType) => void;
  onToggleReferenceWindow?: () => void;
  onOpenTimelapse?: () => void;
  onTrimTransparent?: () => void;
  onFlattenImage?: () => void;
  onRemoveBackground?: () => void;
  onSelectSubject?: () => void;
  onStrokeSelection?: () => void;
  // Multi-Document Tabs & Pro Quick Actions
  docTabs?: Array<{ id: string; name: string; width: number; height: number }>;
  activeTabId?: string | null;
  onSelectDocTab?: (id: string) => void;
  onCloseDocTab?: (id: string) => void;
  onQuickProFilter?: (kind: 'auto-tone' | 'auto-color' | 'equalize' | 'clouds' | 'difference-clouds') => void;
  onOpenActionsModal?: () => void;
  onQuickExportPng?: () => void;
}

export const MobileWorkspace: React.FC<MobileWorkspaceProps> = ({
  children,
  docName,
  zoom,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onZoomFit,
  activeTool,
  onSelectTool,
  fgColor,
  bgColor,
  colorWheelMode,
  onChangeColorWheelMode,
  onChangeFgColor,
  onSwapColors,
  brush,
  customBrushes,
  onChangeBrush,
  symmetry,
  onChangeSymmetry,
  selection,
  onInvertSelection,
  onDeselect,
  onContentAwareFill,
  onClearLayer,
  onFreeTransform,
  onCenterActiveLayer,
  viewFlipX,
  grayscaleProof,
  onToggleViewFlip,
  onToggleGrayscaleProof,
  studioSettings,
  onChangeStudioSettings,
  layers,
  activeLayerId,
  onSelectLayer,
  onUpdateLayer,
  onAddLayer,
  onPlaceFileAsLayer,
  onAddTextLayer,
  onAddLayerGroup,
  onAddAdjustmentLayer,
  onAddOrToggleLayerMask,
  onDuplicateLayer,
  onMergeDown,
  onStampVisible,
  onDeleteLayer,
  onMoveLayerOrder,
  onDropFiles,
  onOpenNewDoc,
  onOpenFile,
  onOpenExport,
  onOpenBrushStudio,
  onOpenCameraRaw,
  onOpenCurves,
  onOpenLiquify,
  onOpenFilter,
  onOpenVectorTrace,
  onOpenCollab,
  onOpenPreferences,
  onSwitchToDesktopLayout,
  freeTransform = null,
  onChangeFreeTransform,
  onCommitFreeTransform,
  onCancelFreeTransform,
  onFlipActiveLayer,
  hasPendingCrop = false,
  onApplyCrop,
  onCancelCrop,
  editingMask = false,
  onToggleEditingMask,
  quickSelectMode = 'add',
  onChangeQuickSelectMode,
  onOpenRefineEdge,
  onOpenColorRange,
  onCreateMaskFromSelection,
  clonePickMode = false,
  onToggleClonePickMode,
  shapeOpts,
  onChangeShapeOpts,
  textOpts,
  onChangeTextOpts,
  isEditingText = false,
  onCommitTextEdit,
  onCancelTextEdit,
  compositionGuide = 'none',
  onChangeCompositionGuide,
  onToggleReferenceWindow,
  onOpenTimelapse,
  onTrimTransparent,
  onFlattenImage,
  onRemoveBackground,
  onSelectSubject,
  onStrokeSelection,
  docTabs = [],
  activeTabId = null,
  onSelectDocTab,
  onCloseDocTab,
  onQuickProFilter,
  onOpenActionsModal,
  onQuickExportPng,
}) => {
  const [sheet, setSheet] = useState<MobileSheet>('none');
  const [edgeRailCollapsed, setEdgeRailCollapsed] = useState(false);
  const [showLayerFx, setShowLayerFx] = useState(false);

  const activeLayer = layers.find((l) => l.id === activeLayerId) || layers[0];
  const rgb = hexToRgb(fgColor);
  const hsb = rgbToHsb(rgb.r, rgb.g, rgb.b);
  const harmonies = useMemo(() => computeColorHarmonies(fgColor), [fgColor]);
  const isLeftHanded = studioSettings.mobileHandedness === 'left';

  const isBrushTool =
    activeTool === 'brush' ||
    activeTool === 'eraser' ||
    activeTool === 'pencil' ||
    activeTool === 'smudge' ||
    activeTool === 'blur-tool' ||
    activeTool === 'sharpen-tool' ||
    activeTool === 'dodge' ||
    activeTool === 'burn' ||
    activeTool === 'sponge' ||
    activeTool === 'healing' ||
    activeTool === 'clone' ||
    activeTool === 'quick-select';

  const isShapeTool =
    activeTool === 'shape-rect' ||
    activeTool === 'shape-ellipse' ||
    activeTool === 'shape-line' ||
    activeTool === 'shape-polygon' ||
    activeTool === 'shape-splat';

  const toggleSheet = (next: MobileSheet) => {
    setSheet((cur) => (cur === next ? 'none' : next));
  };

  return (
    <div
      data-testid="mobile-studio-workspace"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          onDropFiles(e.dataTransfer.files, 'place-layer');
        }
      }}
      className="h-dvh w-screen overflow-hidden flex flex-col bg-[var(--ps-bg-app)] text-[var(--ps-text)] select-none"
    >
      {/* Ultra-Clean 44px Photoshop-Mobile Top Bar (Zero hard-reach undo buttons up top!) */}
      <header className="h-11 px-2 bg-[var(--ps-bg-panel-header)]/95 backdrop-blur-md border-b border-[var(--ps-border)] flex items-center justify-between gap-1.5 shrink-0 z-30">
        <div className="flex items-center gap-1.5 min-w-0">
          <ShoalLogo size={22} />
          <button
            type="button"
            onClick={onZoomFit}
            title={`${docName} — Tap to Fit Canvas`}
            className="h-8 px-2 rounded-lg bg-[var(--ps-bg-control)] text-[11px] font-mono-num text-[var(--ps-text)] flex items-center gap-1.5 truncate max-w-[140px] cursor-pointer"
          >
            <span className="truncate font-sans font-medium">{docName}</span>
            <span className="text-[var(--ps-text-muted)] shrink-0">{Math.round(zoom * 100)}%</span>
          </button>
        </div>

        {/* Right: Quick Place Photo as Layer + Export + More */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Place image as new layer"
            title="Place Image as New Layer"
            data-testid="mobile-top-place-photo"
            onClick={onPlaceFileAsLayer}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--ps-accent-bright)] hover:bg-[var(--ps-bg-control)] cursor-pointer"
          >
            <ImagePlus className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Export artwork"
            onClick={onOpenExport}
            className="h-8 px-2.5 rounded-xl bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>
          <button
            type="button"
            aria-label="More studio actions"
            data-testid="mobile-top-more"
            onClick={() => toggleSheet('more')}
            className={`w-10 h-10 rounded-xl flex items-center justify-center cursor-pointer ${
              sheet === 'more'
                ? 'bg-[var(--ps-accent)] text-white'
                : 'text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Full-Bleed Edge-to-Edge Touch Canvas Stage (~88% viewport height!) */}
      <main className="flex-1 relative min-h-0 flex overflow-hidden">
        {children}

        {/* Ergonomic Side Edge Thumb Sliders (Size & Opacity on non-dominant thumb edge) */}
        {sheet === 'none' && studioSettings.mobileEdgeSliders && isBrushTool && (
          <div
            data-testid="mobile-edge-sliders"
            className={`absolute top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2 pointer-events-auto ${
              isLeftHanded ? 'right-2' : 'left-2'
            }`}
          >
            {!edgeRailCollapsed ? (
              <>
                <EdgeThumbSlider
                  label="Brush Size"
                  value={brush.size}
                  min={1}
                  max={160}
                  unit="px"
                  onChange={(size) => onChangeBrush({ size })}
                />
                <EdgeThumbSlider
                  label="Brush Opacity"
                  value={brush.opacity}
                  min={1}
                  max={100}
                  unit="%"
                  onChange={(opacity) => onChangeBrush({ opacity })}
                />
                <button
                  type="button"
                  aria-label="Hide side brush sliders"
                  onClick={() => setEdgeRailCollapsed(true)}
                  className="w-8 h-8 rounded-full bg-[var(--ps-bg-panel)]/85 backdrop-blur-md border border-[var(--ps-border)] text-[var(--ps-text-muted)] flex items-center justify-center shadow cursor-pointer"
                >
                  {isLeftHanded ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                </button>
              </>
            ) : (
              <button
                type="button"
                aria-label="Show side brush sliders"
                onClick={() => setEdgeRailCollapsed(false)}
                className="w-8 h-12 rounded-full bg-[var(--ps-bg-panel)]/85 backdrop-blur-md border border-[var(--ps-border)] text-[var(--ps-text-muted)] flex items-center justify-center shadow cursor-pointer"
              >
                {isLeftHanded ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            )}
          </div>
        )}

        {/* PHOTOSHOP MOBILE ERGONOMIC BOTTOM THUMB-ZONE ACTION DOCK (Undo/Redo + Context Strip + Quick Color) */}
        {sheet === 'none' && (
          <div
            data-testid="mobile-thumb-dock"
            aria-label="Thumb-zone studio controls"
            className={`absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-end justify-between gap-2 pointer-events-none ${
              isLeftHanded ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            {/* Natural Thumb-Reach Undo & Redo Cluster (44x44px minimum hitboxes) */}
            <div
              data-testid="mobile-undo-redo-dock"
              className="pointer-events-auto flex items-center gap-0.5 p-1 rounded-2xl bg-[var(--ps-bg-panel)]/92 backdrop-blur-md border border-[var(--ps-border)] shadow-xl shrink-0"
            >
              <button
                type="button"
                aria-label="Undo"
                data-testid="mobile-thumb-undo"
                disabled={!canUndo}
                onClick={onUndo}
                className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] active:scale-95 disabled:opacity-30 transition cursor-pointer"
              >
                <Undo2 className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Redo"
                data-testid="mobile-thumb-redo"
                disabled={!canRedo}
                onClick={onRedo}
                className="w-11 h-11 rounded-xl flex items-center justify-center text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] active:scale-95 disabled:opacity-30 transition cursor-pointer"
              >
                <Redo2 className="w-5 h-5" />
              </button>
            </div>

            {/* Photoshop Mobile Contextual Action Bar (Transform -> Crop -> Mask -> Quick Select / Selection -> Clone -> Text -> Shape -> Move -> Paint) */}
            {freeTransform ? (
              <div
                data-testid="mobile-transform-bar"
                className="pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-[var(--ps-bg-panel)]/95 backdrop-blur-md border border-[var(--ps-accent)] shadow-xl overflow-x-auto max-w-[calc(100%-116px)]"
              >
                <button
                  type="button"
                  onClick={() => onChangeFreeTransform?.({ rotationDeg: (freeTransform.rotationDeg + 90) % 360 })}
                  className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                >
                  +90°
                </button>
                {onFlipActiveLayer && (
                  <button
                    type="button"
                    onClick={() => onFlipActiveLayer('horizontal')}
                    className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                  >
                    Flip H
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCancelFreeTransform}
                  className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onCommitFreeTransform}
                  className="h-10 px-3 rounded-xl bg-[var(--ps-accent)] text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : hasPendingCrop ? (
              <div
                data-testid="mobile-crop-bar"
                className="pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-[var(--ps-bg-panel)]/95 backdrop-blur-md border border-[var(--ps-accent)] shadow-xl"
              >
                <button
                  type="button"
                  onClick={onCancelCrop}
                  className="h-10 px-3 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onApplyCrop}
                  className="h-10 px-3 rounded-xl bg-[var(--ps-accent)] text-white text-[11px] font-semibold cursor-pointer"
                >
                  Apply Crop
                </button>
              </div>
            ) : editingMask ? (
              <div
                data-testid="mobile-mask-bar"
                className="pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-[var(--ps-bg-panel)]/95 backdrop-blur-md border border-amber-400/70 shadow-xl overflow-x-auto max-w-[calc(100%-116px)]"
              >
                <button
                  type="button"
                  onClick={() => onChangeFgColor('#ffffff')}
                  className={`h-10 px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                    fgColor.toLowerCase() === '#ffffff' ? 'bg-white text-black' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text)]'
                  }`}
                >
                  Reveal
                </button>
                <button
                  type="button"
                  onClick={() => onChangeFgColor('#000000')}
                  className={`h-10 px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                    fgColor.toLowerCase() === '#000000' ? 'bg-black text-white ring-1 ring-white/50' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text)]'
                  }`}
                >
                  Hide
                </button>
                <button
                  type="button"
                  onClick={onToggleEditingMask}
                  className="h-10 px-3 rounded-xl bg-amber-500 text-black text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                >
                  Exit Mask
                </button>
              </div>
            ) : selection || activeTool === 'quick-select' ? (
              <div
                data-testid="mobile-selection-bar"
                className="pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-[var(--ps-bg-panel)]/95 backdrop-blur-md border border-[var(--ps-accent)]/60 shadow-xl overflow-x-auto max-w-[calc(100%-116px)]"
              >
                {activeTool === 'quick-select' && onChangeQuickSelectMode && (
                  <>
                    <button
                      type="button"
                      onClick={() => onChangeQuickSelectMode('add')}
                      className={`h-10 px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                        quickSelectMode === 'add' ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      + Add
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeQuickSelectMode('subtract')}
                      className={`h-10 px-2.5 rounded-xl text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                        quickSelectMode === 'subtract' ? 'bg-rose-600 text-white' : 'bg-[var(--ps-bg-control)]'
                      }`}
                    >
                      − Sub
                    </button>
                  </>
                )}
                {selection && (
                  <>
                    {onOpenRefineEdge && (
                      <button
                        type="button"
                        onClick={onOpenRefineEdge}
                        className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                      >
                        Refine
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => (onCreateMaskFromSelection ? onCreateMaskFromSelection() : activeLayer && onAddOrToggleLayerMask(activeLayer.id))}
                      className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                    >
                      Mask
                    </button>
                    <button
                      type="button"
                      onClick={onInvertSelection}
                      className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                    >
                      Invert
                    </button>
                    <button
                      type="button"
                      onClick={onContentAwareFill}
                      className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                    >
                      Fill
                    </button>
                    {onStrokeSelection && (
                      <button
                        type="button"
                        onClick={onStrokeSelection}
                        className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                      >
                        Stroke
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClearLayer}
                      className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                    >
                      Clear
                    </button>
                    <button
                      type="button"
                      onClick={onDeselect}
                      className="h-10 px-2.5 rounded-xl bg-[var(--ps-accent)] text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Done
                    </button>
                  </>
                )}
              </div>
            ) : activeTool === 'clone' && onToggleClonePickMode ? (
              <div
                data-testid="mobile-clone-bar"
                className="pointer-events-auto flex items-center gap-1 p-1 rounded-2xl bg-[var(--ps-bg-panel)]/92 backdrop-blur-md border border-[var(--ps-border)] shadow-xl shrink-0"
              >
                <button
                  type="button"
                  onClick={onToggleClonePickMode}
                  className={`h-11 px-3 rounded-xl text-[11px] font-semibold cursor-pointer ${
                    clonePickMode ? 'bg-emerald-500 text-black' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text)]'
                  }`}
                >
                  {clonePickMode ? 'Tap Canvas Source…' : 'Pick Clone Source'}
                </button>
              </div>
            ) : activeTool === 'text' && textOpts && onChangeTextOpts ? (
              <div
                data-testid="mobile-text-bar"
                onMouseDown={(e) => e.preventDefault()}
                className="pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-[var(--ps-bg-panel)]/95 backdrop-blur-md border border-[var(--ps-border)] shadow-xl overflow-x-auto max-w-[calc(100%-116px)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    const fonts = ['Plus Jakarta Sans', 'Playfair Display', 'Georgia', 'JetBrains Mono', 'Impact'];
                    const idx = fonts.indexOf(textOpts.fontFamily);
                    onChangeTextOpts({ fontFamily: fonts[(idx + 1) % fonts.length] });
                  }}
                  className="h-10 px-2 rounded-xl bg-[var(--ps-bg-control)] text-[10.5px] font-medium whitespace-nowrap cursor-pointer"
                  style={{ fontFamily: `"${textOpts.fontFamily}", sans-serif` }}
                >
                  {textOpts.fontFamily.split(' ')[0]}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTextOpts({ fontSize: Math.max(12, textOpts.fontSize - 6) })}
                  className="h-10 px-2 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-bold cursor-pointer"
                >
                  A−
                </button>
                <span className="font-mono-num text-[10.5px] px-0.5">{textOpts.fontSize}</span>
                <button
                  type="button"
                  onClick={() => onChangeTextOpts({ fontSize: Math.min(200, textOpts.fontSize + 6) })}
                  className="h-10 px-2 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-bold cursor-pointer"
                >
                  A+
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTextOpts({ fontWeight: textOpts.fontWeight === '700' ? '400' : '700' })}
                  className={`h-10 px-2.5 rounded-xl text-[11px] font-bold cursor-pointer ${
                    textOpts.fontWeight === '700' ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'
                  }`}
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTextOpts({ fontStyle: textOpts.fontStyle === 'italic' ? 'normal' : 'italic' })}
                  className={`h-10 px-2.5 rounded-xl text-[11px] italic cursor-pointer ${
                    textOpts.fontStyle === 'italic' ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'
                  }`}
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => toggleSheet('color')}
                  className="w-9 h-9 rounded-full border-2 border-white shrink-0 cursor-pointer"
                  style={{ backgroundColor: fgColor }}
                  aria-label="Text color"
                />
                {isEditingText && onCommitTextEdit && (
                  <button
                    type="button"
                    onClick={onCommitTextEdit}
                    className="h-10 px-3 rounded-xl bg-[var(--ps-accent)] text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Done
                  </button>
                )}
                {isEditingText && onCancelTextEdit && (
                  <button
                    type="button"
                    aria-label="Cancel text edit"
                    onClick={onCancelTextEdit}
                    className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] text-[11px] font-semibold cursor-pointer"
                  >
                    ×
                  </button>
                )}
              </div>
            ) : isShapeTool && shapeOpts && onChangeShapeOpts ? (
              <div
                data-testid="mobile-shape-bar"
                className="pointer-events-auto flex items-center gap-1.5 px-2 py-1 rounded-2xl bg-[var(--ps-bg-panel)]/95 backdrop-blur-md border border-[var(--ps-border)] shadow-xl overflow-x-auto max-w-[calc(100%-116px)]"
              >
                <label className="flex items-center gap-1 text-[10.5px] whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={shapeOpts.fillEnabled}
                    onChange={(e) => onChangeShapeOpts({ fillEnabled: e.target.checked })}
                  />
                  <span>Fill</span>
                  <input
                    type="color"
                    value={shapeOpts.fillColor}
                    onChange={(e) => onChangeShapeOpts({ fillColor: e.target.value, fillEnabled: true })}
                    className="w-6 h-6 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-1 text-[10.5px] whitespace-nowrap">
                  <span>Stroke</span>
                  <input
                    type="color"
                    value={shapeOpts.strokeColor}
                    onChange={(e) => onChangeShapeOpts({ strokeColor: e.target.value })}
                    className="w-6 h-6 rounded bg-transparent cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => onChangeShapeOpts({ strokeWidth: (shapeOpts.strokeWidth + 2) % 16 })}
                  className="h-9 px-2 rounded-xl bg-[var(--ps-bg-control)] font-mono-num text-[10.5px] whitespace-nowrap cursor-pointer"
                >
                  {shapeOpts.strokeWidth}px
                </button>
                {activeTool === 'shape-polygon' && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeShapeOpts({
                        sides: (shapeOpts.sides || 6) >= 12 ? 3 : (shapeOpts.sides || 6) + 1,
                      })
                    }
                    className="h-9 px-2 rounded-xl bg-[var(--ps-bg-control)] font-mono-num text-[10.5px] whitespace-nowrap cursor-pointer"
                  >
                    {shapeOpts.sides || 6} sides
                  </button>
                )}
              </div>
            ) : activeTool === 'move' ? (
              <div
                data-testid="mobile-move-bar"
                className="pointer-events-auto flex items-center gap-1 p-1 rounded-2xl bg-[var(--ps-bg-panel)]/92 backdrop-blur-md border border-[var(--ps-border)] shadow-xl shrink-0"
              >
                <button
                  type="button"
                  onClick={onFreeTransform}
                  className="h-11 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[var(--ps-accent-bright)]" /> Transform
                </button>
                <button
                  type="button"
                  onClick={onCenterActiveLayer}
                  className="h-11 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                >
                  <AlignCenterHorizontal className="w-3.5 h-3.5" /> Center
                </button>
              </div>
            ) : (
              <div className="pointer-events-auto flex items-center gap-1 p-1 rounded-2xl bg-[var(--ps-bg-panel)]/92 backdrop-blur-md border border-[var(--ps-border)] shadow-xl shrink-0">
                {/* Eyedropper Quick Toggle */}
                <button
                  type="button"
                  aria-label="Eyedropper color sampler"
                  aria-pressed={activeTool === 'eyedropper'}
                  onClick={() => onSelectTool(activeTool === 'eyedropper' ? 'brush' : 'eyedropper')}
                  className={`w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer ${
                    activeTool === 'eyedropper'
                      ? 'bg-[var(--ps-accent)] text-white'
                      : 'text-[var(--ps-text-muted)] hover:bg-[var(--ps-bg-control)]'
                  }`}
                >
                  <Pipette className="w-4 h-4" />
                </button>

                {/* Krita Instant Preserve-Tip Eraser Mode Toggle */}
                {isBrushTool && (
                  <button
                    type="button"
                    aria-label="Toggle brush tip eraser mode"
                    aria-pressed={Boolean(brush.eraserMode)}
                    onClick={() => onChangeBrush({ eraserMode: !brush.eraserMode })}
                    className={`w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer ${
                      brush.eraserMode
                        ? 'bg-[var(--ps-accent)] text-white'
                        : 'text-[var(--ps-text-muted)] hover:bg-[var(--ps-bg-control)]'
                    }`}
                  >
                    <Eraser className="w-4 h-4" />
                  </button>
                )}

                {/* Active Color Swatch + Quick Swap */}
                <div className="relative flex items-center">
                  <button
                    type="button"
                    aria-label="Open color picker"
                    onClick={() => toggleSheet('color')}
                    className="w-11 h-11 rounded-xl flex items-center justify-center cursor-pointer"
                  >
                    <span
                      className="w-8 h-8 rounded-full border-2 border-white/85 shadow"
                      style={{ backgroundColor: fgColor }}
                    />
                  </button>
                  <button
                    type="button"
                    aria-label="Swap foreground and background colors"
                    onClick={onSwapColors}
                    className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full border border-white/85 shadow cursor-pointer"
                    style={{ backgroundColor: bgColor }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Slide-Up Photoshop Mobile Bottom Sheet Backdrop */}
        {sheet !== 'none' && (
          <div
            aria-hidden="true"
            onClick={() => setSheet('none')}
            className="absolute inset-0 bg-black/40 z-30"
          />
        )}

        {/* Slide-Up Photoshop Mobile Bottom Sheet Drawer */}
        {sheet !== 'none' && (
          <section
            role="dialog"
            aria-label={`${sheet} mobile panel`}
            data-testid={`mobile-sheet-${sheet}`}
            className="absolute left-0 right-0 bottom-0 z-40 max-h-[70dvh] rounded-t-3xl bg-[var(--ps-bg-panel)] border-t border-[var(--ps-border)] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drag Handle + Sheet Title */}
            <div className="pt-2 pb-2 px-4 border-b border-[var(--ps-border)] flex flex-col items-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-[var(--ps-border-subtle)] mb-2" />
              <div className="w-full flex items-center justify-between">
                <h2 className="text-[13px] font-semibold capitalize">
                  {sheet === 'adjust'
                    ? 'Adjustments & Filters'
                    : sheet === 'more'
                      ? 'File & Workspace'
                      : sheet}
                </h2>
                <button
                  type="button"
                  aria-label="Close panel"
                  onClick={() => setSheet('none')}
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--ps-text-muted)] hover:bg-[var(--ps-bg-control)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* ALL 32 STUDIO TOOLS SHEET (Favorites + Categorized Grid) */}
              {sheet === 'tools' && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-accent-bright)]">
                      Quick Essentials
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {MOBILE_FAVORITE_TOOLS.map((id) => {
                        const meta = TOOL_REGISTRY[id];
                        const Icon = meta.icon;
                        const active = activeTool === id;
                        return (
                          <button
                            key={`fav-${id}`}
                            type="button"
                            onClick={() => {
                              onSelectTool(id);
                              setSheet('none');
                            }}
                            className={`min-h-[56px] px-1 rounded-2xl flex flex-col items-center justify-center gap-1 border cursor-pointer transition-colors ${
                              active
                                ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)] font-semibold'
                                : 'bg-[var(--ps-bg-app)] text-[var(--ps-text)] border-[var(--ps-border)]'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span className="text-[10.5px] leading-tight text-center truncate w-full">
                              {shortToolLabel(id)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {MOBILE_TOOL_GROUPS.map((group) => (
                    <div key={group.title} className="space-y-2">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-text-muted)]">
                        {group.title}
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {group.tools.map((id) => {
                          const meta = TOOL_REGISTRY[id];
                          const Icon = meta.icon;
                          const active = activeTool === id;
                          return (
                            <button
                              key={id}
                              type="button"
                              data-testid={`mobile-tool-${id}`}
                              onClick={() => {
                                onSelectTool(id);
                                setSheet('none');
                              }}
                              className={`min-h-[56px] px-1 rounded-2xl flex flex-col items-center justify-center gap-1 border cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)] font-semibold'
                                  : 'bg-[var(--ps-bg-control)] text-[var(--ps-text)] border-[var(--ps-border-subtle)]'
                              }`}
                            >
                              <Icon className="w-4 h-4" />
                              <span className="text-[10.5px] leading-tight text-center truncate w-full">
                                {shortToolLabel(id)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* BRUSH SHEET (Corel Painter + Rebelle 5 + Krita Controls) */}
              {sheet === 'brush' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--ps-text-muted)]">Master Presets</span>
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onOpenBrushStudio();
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-[var(--ps-accent)] text-white text-[11.5px] font-semibold cursor-pointer"
                    >
                      Open Brush Studio
                    </button>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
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
                        onClick={() => {
                          onSelectTool('brush');
                          onChangeBrush(createDefaultBrushSettings({ ...p.settings, presetId: p.id }));
                        }}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-left shrink-0 cursor-pointer ${
                          brush.presetId === p.id
                            ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                            : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                        }`}
                      >
                        <div className="text-[11.5px] font-medium whitespace-nowrap">{p.name}</div>
                        <div className="text-[9.5px] opacity-75">{p.category}</div>
                      </button>
                    ))}
                  </div>

                  <div className="space-y-3">
                    {(
                      [
                        ['Size', 'size', 1, 200, 'px'],
                        ['Opacity', 'opacity', 1, 100, '%'],
                        ['Hardness', 'hardness', 0, 100, '%'],
                        ['Corel Hard→Mixer Hold', 'autoMixOnHold', 0, 100, '%'],
                        ['Paint Load Depletion', 'depletionRate', 0, 100, '%'],
                        ['Multi-Bristle Streaks', 'bristleStreaks', 0, 100, '%'],
                        ['Rebelle 5 3D Impasto', 'impastoDepth', 0, 100, '%'],
                        ['Rebelle 5 Water Diffusion', 'waterDiffusion', 0, 100, '%'],
                        ['Watercolor Granulation', 'granulation', 0, 100, '%'],
                        ['Smoothing', 'smoothing', 0, 95, '%'],
                        ['Krita Velocity Size', 'velocitySize', -100, 100, '%'],
                      ] as const
                    ).map(([label, key, min, max, unit]) => (
                      <label key={key} className="block space-y-1">
                        <div className="flex justify-between text-[12px]">
                          <span className="text-[var(--ps-text-muted)]">{label}</span>
                          <span className="font-mono-num">
                            {brush[key] ?? 0}
                            {unit}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          value={brush[key] ?? 0}
                          onChange={(e) => onChangeBrush({ [key]: Number(e.target.value) })}
                          className="w-full h-7 ps-slider"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeBrush({ pigmentMix: !brush.pigmentMix })}
                      className={`min-h-[44px] px-3 rounded-xl border text-[11.5px] font-medium cursor-pointer ${
                        brush.pigmentMix
                          ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                          : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                      }`}
                    >
                      Pigment Mixing: {brush.pigmentMix ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeBrush({ eraserMode: !brush.eraserMode })}
                      className={`min-h-[44px] px-3 rounded-xl border text-[11.5px] font-medium cursor-pointer ${
                        brush.eraserMode
                          ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                          : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                      }`}
                    >
                      Erase Tip: {brush.eraserMode ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[12px] text-[var(--ps-text-muted)]">Symmetry / Kaleidoscope</span>
                    <select
                      aria-label="Mobile symmetry mode"
                      value={symmetry}
                      onChange={(e) => onChangeSymmetry(e.target.value as SymmetryMode)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px]"
                    >
                      <option value="none">Off</option>
                      <option value="vertical">Vertical Mirror</option>
                      <option value="horizontal">Horizontal Mirror</option>
                      <option value="quad">Quad Mirror</option>
                      <option value="radial6">Radial 6-Fold</option>
                      <option value="radial8">Radial 8-Fold</option>
                      <option value="snowflake">Krita Snowflake (12×)</option>
                    </select>
                  </label>
                </div>
              )}

              {/* COLOR SHEET (4-Mode Artist Color Wheel + Sliders + Swatches) */}
              {sheet === 'color' && (
                <div className="space-y-4">
                  <div className="p-3 rounded-2xl bg-[var(--ps-bg-app)]/75 border border-[var(--ps-border)]">
                    <ArtistColorWheel
                      color={fgColor}
                      onChange={onChangeFgColor}
                      mode={colorWheelMode}
                      onChangeMode={onChangeColorWheelMode}
                      size={260}
                      showModePills
                      showHarmonySwatches
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      aria-label="Mobile foreground color"
                      value={fgColor}
                      onChange={(e) => onChangeFgColor(e.target.value)}
                      className="w-12 h-12 rounded-2xl border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer shrink-0"
                    />
                    <div className="flex-1 space-y-0.5">
                      <div className="text-[13px] font-mono-num font-semibold">{fgColor.toUpperCase()}</div>
                      <div className="text-[11px] font-mono-num text-[var(--ps-text-muted)]">
                        RGB {rgb.r}, {rgb.g}, {rgb.b}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onSwapColors}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11.5px] font-medium cursor-pointer"
                    >
                      Swap FG/BG
                    </button>
                  </div>

                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[12px]">
                        <span className="text-[var(--ps-text-muted)]">Hue</span>
                        <span className="font-mono-num">{hsb.h}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={359}
                        value={hsb.h}
                        onChange={(e) => {
                          const next = hsbToRgb(Number(e.target.value), Math.max(15, hsb.s), Math.max(15, hsb.b));
                          onChangeFgColor(rgbToHex(next.r, next.g, next.b));
                        }}
                        className="w-full h-7 ps-slider"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[12px]">
                        <span className="text-[var(--ps-text-muted)]">Saturation</span>
                        <span className="font-mono-num">{hsb.s}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={hsb.s}
                        onChange={(e) => {
                          const next = hsbToRgb(hsb.h, Number(e.target.value), hsb.b);
                          onChangeFgColor(rgbToHex(next.r, next.g, next.b));
                        }}
                        className="w-full h-7 ps-slider"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex justify-between text-[12px]">
                        <span className="text-[var(--ps-text-muted)]">Brightness</span>
                        <span className="font-mono-num">{hsb.b}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={hsb.b}
                        onChange={(e) => {
                          const next = hsbToRgb(hsb.h, hsb.s, Number(e.target.value));
                          onChangeFgColor(rgbToHex(next.r, next.g, next.b));
                        }}
                        className="w-full h-7 ps-slider"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--ps-text-muted)]">Analogous Harmony</div>
                    <div className="grid grid-cols-5 gap-2">
                      {harmonies.analogous.map((hex, i) => (
                        <button
                          key={`${hex}-${i}`}
                          type="button"
                          onClick={() => onChangeFgColor(hex)}
                          className="h-10 rounded-xl border border-white/20 cursor-pointer"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--ps-text-muted)]">Swatches</div>
                    <div className="grid grid-cols-7 gap-2">
                      {PHOTOSHOP_SWATCHES.slice(0, 21).map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onChangeFgColor(hex)}
                          className={`h-9 rounded-lg border cursor-pointer ${
                            fgColor.toLowerCase() === hex.toLowerCase()
                              ? 'border-white ring-2 ring-[var(--ps-accent)]'
                              : 'border-black/40'
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ADJUSTMENTS & PRO FILTERS SHEET */}
              {sheet === 'adjust' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onOpenCameraRaw();
                      }}
                      className="min-h-[52px] px-3 rounded-2xl bg-[var(--ps-accent)] text-white text-[12px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Sliders className="w-4 h-4" /> Camera Raw
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onOpenCurves();
                      }}
                      className="min-h-[52px] px-3 rounded-2xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" /> Curves
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onOpenLiquify();
                      }}
                      className="min-h-[52px] px-3 rounded-2xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Waves className="w-4 h-4" /> Liquify
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onOpenVectorTrace();
                      }}
                      className="min-h-[52px] px-3 rounded-2xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px] font-semibold flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Wand2 className="w-4 h-4" /> Vector Trace
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-text-muted)]">
                      Auto &amp; Pro Adjustments
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {onQuickProFilter && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setSheet('none');
                              onQuickProFilter('auto-tone');
                            }}
                            className="min-h-[44px] px-2 rounded-xl bg-[var(--ps-accent)]/20 border border-[var(--ps-accent)]/50 text-[11px] font-semibold text-center cursor-pointer"
                          >
                            Auto Tone
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSheet('none');
                              onQuickProFilter('auto-color');
                            }}
                            className="min-h-[44px] px-2 rounded-xl bg-[var(--ps-accent)]/20 border border-[var(--ps-accent)]/50 text-[11px] font-semibold text-center cursor-pointer"
                          >
                            Auto Color
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSheet('none');
                              onQuickProFilter('clouds');
                            }}
                            className="min-h-[44px] px-2 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-center cursor-pointer"
                          >
                            Clouds
                          </button>
                        </>
                      )}
                      {(
                        [
                          ['black-and-white', 'B&W Mixer'],
                          ['shadows-highlights', 'Shadows/Hi'],
                          ['channel-mixer', 'Ch. Mixer'],
                          ['selective-color', 'Selective'],
                          ['spherize', 'Spherize'],
                          ['twirl', 'Twirl'],
                          ['wave', 'Wave'],
                          ['high-pass', 'High Pass'],
                          ['sharpen', 'Unsharp Mask'],
                          ['gaussian-blur', 'Gaussian Blur'],
                          ['radial-blur', 'Radial Blur'],
                          ['surface-blur', 'Surface Blur'],
                          ['halftone', 'Halftone'],
                          ['chromatic-aberration', 'Chromatic'],
                          ['oil-paint', 'Oil Paint'],
                          ['offset', 'Tile Offset'],
                        ] as Array<[FilterDialogType, string]>
                      ).map(([fid, label]) => (
                        <button
                          key={fid}
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onOpenFilter(fid);
                          }}
                          className="min-h-[44px] px-2 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-center cursor-pointer truncate"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-text-muted)]">
                      Add Live Adjustment Layer
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {ALL_ADJUSTMENT_KINDS.map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => {
                            onAddAdjustmentLayer(kind);
                            setSheet('layers');
                          }}
                          className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11.5px] text-left flex items-center gap-2 cursor-pointer"
                        >
                          <Contrast className="w-3.5 h-3.5 text-[var(--ps-accent-bright)] shrink-0" />
                          <span className="truncate">{ADJUSTMENT_LABELS[kind]}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* LAYERS SHEET (Photoshop Mobile Card Stack with + Photo, Merge, Stamp Visible) */}
              {sheet === 'layers' && (
                <div className="space-y-3">
                  {activeLayer && (
                    <div className="p-3 rounded-2xl bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2.5">
                      {/* Live Blend Mode Horizontal Preview Strip (Photoshop Mobile Parity!) */}
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 -mx-0.5 px-0.5">
                        {BLEND_OPTIONS.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => onUpdateLayer(activeLayer.id, { blendMode: m.value })}
                            className={`h-9 px-3 rounded-xl text-[11px] font-medium whitespace-nowrap shrink-0 border cursor-pointer transition-colors ${
                              activeLayer.blendMode === m.value
                                ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)] font-semibold'
                                : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)]'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateLayer(activeLayer.id, { alphaLock: !activeLayer.alphaLock })}
                          className={`flex-1 min-h-[40px] px-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1 border cursor-pointer ${
                            activeLayer.alphaLock
                              ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                              : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                          }`}
                        >
                          <Grid className="w-3.5 h-3.5" /> α Lock
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateLayer(activeLayer.id, { clippingMask: !activeLayer.clippingMask })}
                          className={`flex-1 min-h-[40px] px-2 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1 border cursor-pointer ${
                            activeLayer.clippingMask
                              ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                              : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                          }`}
                        >
                          <CornerDownRight className="w-3.5 h-3.5" /> Clip
                        </button>
                        <button
                          type="button"
                          data-testid="mobile-layer-fx-toggle"
                          onClick={() => setShowLayerFx((v) => !v)}
                          className={`flex-1 min-h-[40px] px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 border cursor-pointer ${
                            showLayerFx ||
                            activeLayer.effects.dropShadow.enabled ||
                            activeLayer.effects.outerGlow.enabled ||
                            activeLayer.effects.stroke.enabled ||
                            activeLayer.effects.colorOverlay?.enabled
                              ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                              : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5" /> Layer FX
                        </button>
                      </div>

                      <label className="flex items-center gap-2.5 text-[12px]">
                        <span className="text-[var(--ps-text-muted)] shrink-0">Opacity</span>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={activeLayer.opacity}
                          onChange={(e) => onUpdateLayer(activeLayer.id, { opacity: Number(e.target.value) })}
                          className="flex-1 ps-slider"
                        />
                        <span className="font-mono-num w-9 text-right">{activeLayer.opacity}%</span>
                      </label>

                      {/* Mobile Layer FX Sheet Controls (Drop Shadow, Outer Glow, Stroke, Color Overlay) */}
                      {showLayerFx && (
                        <div data-testid="mobile-layer-fx-panel" className="pt-2 border-t border-[var(--ps-border)] space-y-2 text-[11.5px]">
                          <label className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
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
                              min={0}
                              max={44}
                              value={activeLayer.effects.dropShadow.blur}
                              onChange={(e) =>
                                onUpdateLayer(activeLayer.id, {
                                  effects: {
                                    ...activeLayer.effects,
                                    dropShadow: { ...activeLayer.effects.dropShadow, blur: Number(e.target.value), enabled: true },
                                  },
                                })
                              }
                              className="w-28 ps-slider"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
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
                              value={activeLayer.effects.outerGlow.color}
                              onChange={(e) =>
                                onUpdateLayer(activeLayer.id, {
                                  effects: {
                                    ...activeLayer.effects,
                                    outerGlow: { ...activeLayer.effects.outerGlow, color: e.target.value, enabled: true },
                                  },
                                })
                              }
                              className="w-7 h-7 rounded bg-transparent"
                            />
                          </label>
                          <label className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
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
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
                                value={activeLayer.effects.stroke.color}
                                onChange={(e) =>
                                  onUpdateLayer(activeLayer.id, {
                                    effects: {
                                      ...activeLayer.effects,
                                      stroke: { ...activeLayer.effects.stroke, color: e.target.value, enabled: true },
                                    },
                                  })
                                }
                                className="w-7 h-7 rounded bg-transparent"
                              />
                              <input
                                type="range"
                                min={1}
                                max={20}
                                value={activeLayer.effects.stroke.width}
                                onChange={(e) =>
                                  onUpdateLayer(activeLayer.id, {
                                    effects: {
                                      ...activeLayer.effects,
                                      stroke: { ...activeLayer.effects.stroke, width: Number(e.target.value), enabled: true },
                                    },
                                  })
                                }
                                className="w-20 ps-slider"
                              />
                            </div>
                          </label>
                          <label className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2">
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
                            <div className="flex items-center gap-1.5">
                              <input
                                type="color"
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
                                className="w-7 h-7 rounded bg-transparent"
                              />
                              <input
                                type="range"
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
                                className="w-20 ps-slider"
                              />
                            </div>
                          </label>
                        </div>
                      )}

                      {/* Live Gradient Map presets when a Gradient Map adjustment layer is selected */}
                      {activeLayer.type === 'adjustment' && activeLayer.adjustment?.kind === 'gradient-map' && (
                        <div className="pt-2 border-t border-[var(--ps-border)] grid grid-cols-3 gap-1.5">
                          {GRADIENT_MAP_PRESETS.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                onUpdateLayer(activeLayer.id, {
                                  adjustment: {
                                    ...activeLayer.adjustment!,
                                    gradientShadow: p.shadow,
                                    gradientMidtone: p.midtone,
                                    gradientHighlight: p.highlight,
                                  },
                                })
                              }
                              className="p-1.5 rounded-xl bg-[var(--ps-bg-control)] text-left cursor-pointer"
                            >
                              <div
                                className="h-3 rounded mb-1"
                                style={{ background: `linear-gradient(90deg, ${p.shadow}, ${p.midtone}, ${p.highlight})` }}
                              />
                              <div className="text-[10px] truncate">{p.name}</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Layer Action Row (+ Layer, + Photo, Text, Group, Mask, Dup, Merge, Stamp) */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    <button
                      type="button"
                      onClick={onAddLayer}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-accent)] text-white text-[11.5px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Layer
                    </button>
                    <button
                      type="button"
                      data-testid="mobile-layers-place-photo"
                      onClick={() => {
                        setSheet('none');
                        onPlaceFileAsLayer();
                      }}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-accent)]/50 text-[var(--ps-accent-bright)] text-[11.5px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" /> + Photo
                    </button>
                    <button
                      type="button"
                      onClick={onAddTextLayer}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] text-[11.5px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <TypeIcon className="w-4 h-4" /> Text
                    </button>
                    <button
                      type="button"
                      onClick={onAddLayerGroup}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] text-[11.5px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <FolderPlus className="w-4 h-4" /> Group
                    </button>
                    <button
                      type="button"
                      onClick={() => activeLayer && onAddOrToggleLayerMask(activeLayer.id)}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] text-[11.5px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <SquareDot className="w-4 h-4" /> Mask
                    </button>
                    <button
                      type="button"
                      onClick={onDuplicateLayer}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] text-[11.5px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Copy className="w-4 h-4" /> Dup
                    </button>
                    <button
                      type="button"
                      onClick={onMergeDown}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] text-[11.5px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Merge className="w-4 h-4" /> Merge
                    </button>
                    <button
                      type="button"
                      onClick={onStampVisible}
                      className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] text-[11.5px] flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Stamp className="w-4 h-4" /> Stamp
                    </button>
                  </div>

                  {/* Touch Layer Cards */}
                  <div className="space-y-1.5">
                    {layers.map((layer) => {
                      const isSelected = layer.id === activeLayerId;
                      return (
                        <div
                          key={layer.id}
                          onClick={() => onSelectLayer(layer.id)}
                          className={`min-h-[56px] px-2 py-2 rounded-2xl border flex items-center gap-2 cursor-pointer ${
                            isSelected
                              ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent)]'
                              : 'bg-[var(--ps-bg-control)]/70 border-[var(--ps-border-subtle)]'
                          }`}
                        >
                          <button
                            type="button"
                            aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateLayer(layer.id, { visible: !layer.visible });
                            }}
                            className="w-9 h-10 rounded-xl flex items-center justify-center text-[var(--ps-text-muted)] shrink-0 cursor-pointer"
                          >
                            {layer.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 opacity-40" />}
                          </button>

                          <div className="w-10 h-8 rounded-lg border border-[var(--ps-border-subtle)] overflow-hidden flex items-center justify-center shrink-0 ps-checkerboard">
                            {layer.type === 'adjustment' ? (
                              <Contrast className="w-4 h-4 text-[var(--ps-accent-bright)]" />
                            ) : layer.type === 'group' ? (
                              <FolderOpen className="w-4 h-4 text-amber-400" />
                            ) : layer.thumbnail ? (
                              <img src={layer.thumbnail} alt="" className="w-full h-full object-contain" />
                            ) : (
                              <ImageIcon className="w-4 h-4 text-zinc-700" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="text-[12.5px] font-medium truncate">{layer.name}</div>
                            <div className="text-[10.5px] text-[var(--ps-text-muted)] font-mono-num">
                              {layer.opacity}% · {layer.blendMode}
                            </div>
                          </div>

                          <div className="flex items-center shrink-0">
                            <button
                              type="button"
                              aria-label={`Move ${layer.name} up`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveLayerOrder(layer.id, 'up');
                              }}
                              className="w-7 h-10 rounded-lg flex items-center justify-center text-[var(--ps-text-muted)] cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${layer.name} down`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onMoveLayerOrder(layer.id, 'down');
                              }}
                              className="w-7 h-10 rounded-lg flex items-center justify-center text-[var(--ps-text-muted)] cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={layer.locked ? 'Unlock layer' : 'Lock layer'}
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateLayer(layer.id, { locked: !layer.locked });
                              }}
                              className="w-7 h-10 rounded-lg flex items-center justify-center text-[var(--ps-text-muted)] cursor-pointer"
                            >
                              {layer.locked ? (
                                <Lock className="w-3.5 h-3.5 text-amber-400" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5 opacity-40" />
                              )}
                            </button>
                            {layers.length > 1 && (
                              <button
                                type="button"
                                aria-label={`Delete ${layer.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteLayer(layer.id);
                                }}
                                className="w-7 h-10 rounded-lg flex items-center justify-center text-red-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* MORE / FILE & WORKSPACE SHEET (Cleanly organized; all Settings live in Studio Settings) */}
              {sheet === 'more' && (
                <div className="space-y-3">
                  {/* Open Document Tabs Switcher */}
                  {docTabs.length > 0 && onSelectDocTab && (
                    <div className="p-3 rounded-2xl bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-text-muted)]">
                          Open Documents ({docTabs.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onOpenNewDoc();
                          }}
                          className="px-2 py-0.5 rounded-lg bg-[var(--ps-accent)] text-white text-[10.5px] font-semibold cursor-pointer"
                        >
                          + New Tab
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {docTabs.map((tab) => {
                          const isCur = tab.id === activeTabId;
                          return (
                            <div
                              key={tab.id}
                              className={`flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-xl border text-[11px] ${
                                isCur
                                  ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent)] text-white font-semibold'
                                  : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)]'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectDocTab(tab.id);
                                  setSheet('none');
                                }}
                                className="max-w-[120px] truncate cursor-pointer"
                              >
                                {tab.name}
                              </button>
                              {onCloseDocTab && (
                                <button
                                  type="button"
                                  aria-label={`Close ${tab.name}`}
                                  onClick={() => onCloseDocTab(tab.id)}
                                  className="w-5 h-5 rounded-lg hover:bg-rose-600/80 flex items-center justify-center cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onPlaceFileAsLayer();
                      }}
                      className="min-h-[48px] px-3 rounded-xl bg-[var(--ps-accent)] text-white text-[12px] font-semibold flex items-center gap-2 cursor-pointer"
                    >
                      <ImagePlus className="w-4 h-4" /> Place as Layer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onOpenNewDoc();
                      }}
                      className="min-h-[48px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px] font-medium flex items-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-[var(--ps-accent-bright)]" /> New Tab
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onOpenFile();
                      }}
                      className="min-h-[48px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px] font-medium flex items-center gap-2 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Open / PSD
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onOpenCollab();
                      }}
                      className="min-h-[48px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px] font-medium flex items-center gap-2 cursor-pointer"
                    >
                      <Users className="w-4 h-4 text-[var(--ps-accent-bright)]" /> Shared Room
                    </button>
                    {onQuickExportPng && (
                      <button
                        type="button"
                        onClick={() => {
                          setSheet('none');
                          onQuickExportPng();
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11.5px] font-medium flex items-center gap-2 cursor-pointer"
                      >
                        <Download className="w-4 h-4 text-emerald-400" /> Quick PNG
                      </button>
                    )}
                    {onOpenActionsModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setSheet('none');
                          onOpenActionsModal();
                        }}
                        className="min-h-[44px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11.5px] font-medium flex items-center gap-2 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4 text-amber-400" /> Actions
                      </button>
                    )}
                  </div>

                  {/* Quick View & Ergonomic Handedness Toggles */}
                  <div className="p-3 rounded-2xl bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-text-muted)]">
                      Canvas View &amp; Ergonomics
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={onToggleViewFlip}
                        className={`min-h-[44px] px-2 rounded-xl border text-[11px] font-medium flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          viewFlipX
                            ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                            : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                        }`}
                      >
                        <FlipHorizontal2 className="w-4 h-4" />
                        <span>Flip View</span>
                      </button>
                      <button
                        type="button"
                        onClick={onToggleGrayscaleProof}
                        className={`min-h-[44px] px-2 rounded-xl border text-[11px] font-medium flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                          grayscaleProof
                            ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                            : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                        }`}
                      >
                        <Contrast className="w-4 h-4" />
                        <span>Value Check</span>
                      </button>
                      <button
                        type="button"
                        data-testid="mobile-flip-handedness"
                        onClick={() =>
                          onChangeStudioSettings({
                            mobileHandedness: isLeftHanded ? 'right' : 'left',
                          })
                        }
                        className="min-h-[44px] px-2 rounded-xl border bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[11px] font-medium flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                      >
                        <Hand className="w-4 h-4 text-[var(--ps-accent-bright)]" />
                        <span>{isLeftHanded ? 'Left-Hand' : 'Right-Hand'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Photoshop Mobile Quick Actions Sheet */}
                  <div className="p-3 rounded-2xl bg-[var(--ps-bg-app)] border border-[var(--ps-border)] space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ps-text-muted)]">
                      Photoshop Quick Actions
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {onRemoveBackground && (
                        <button
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onRemoveBackground();
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[var(--ps-accent)] text-white text-[11px] font-semibold text-left cursor-pointer"
                        >
                          Remove Background
                        </button>
                      )}
                      {onSelectSubject && (
                        <button
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onSelectSubject();
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-left cursor-pointer"
                        >
                          Select Subject
                        </button>
                      )}
                      {onOpenColorRange && (
                        <button
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onOpenColorRange();
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-left cursor-pointer"
                        >
                          Color Range / Mask BG
                        </button>
                      )}
                      {onTrimTransparent && (
                        <button
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onTrimTransparent();
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-left cursor-pointer"
                        >
                          Trim Transparent
                        </button>
                      )}
                      {onToggleReferenceWindow && (
                        <button
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onToggleReferenceWindow();
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-left cursor-pointer"
                        >
                          Reference Photo Window
                        </button>
                      )}
                      {onOpenTimelapse && (
                        <button
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onOpenTimelapse();
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-left cursor-pointer"
                        >
                          Time-Lapse Replay
                        </button>
                      )}
                      {onChangeCompositionGuide && (
                        <button
                          type="button"
                          onClick={() => {
                            const idx = COMPOSITION_GUIDE_OPTIONS.findIndex((g) => g.id === compositionGuide);
                            const next = COMPOSITION_GUIDE_OPTIONS[(idx + 1) % COMPOSITION_GUIDE_OPTIONS.length];
                            onChangeCompositionGuide(next.id);
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-left cursor-pointer truncate"
                        >
                          Guide: {COMPOSITION_GUIDE_OPTIONS.find((g) => g.id === compositionGuide)?.label || 'Off'}
                        </button>
                      )}
                      {onFlattenImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setSheet('none');
                            onFlattenImage();
                          }}
                          className="min-h-[44px] px-2.5 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[11px] font-medium text-left cursor-pointer"
                        >
                          Flatten Image
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Unified Studio Settings Entry Point */}
                  <button
                    type="button"
                    data-testid="mobile-open-settings"
                    onClick={() => {
                      setSheet('none');
                      onOpenPreferences();
                    }}
                    className="w-full min-h-[48px] px-3 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px] font-semibold flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Settings className="w-4 h-4 text-[var(--ps-accent-bright)]" />
                      <span>Studio Settings (GPU, Themes, Stylus, RAM)</span>
                    </span>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--ps-text-muted)]" />
                  </button>

                  <p className="text-[11px] text-[var(--ps-text-muted)] px-1">
                    Gestures: 2-finger pinch zoom/pan (or scale+rotate in Transform) · 2-finger tap Undo · 3-finger tap Redo · Drop photos onto canvas.
                  </p>

                  {onSwitchToDesktopLayout && (
                    <button
                      type="button"
                      onClick={() => {
                        setSheet('none');
                        onSwitchToDesktopLayout();
                      }}
                      className="w-full min-h-[46px] rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px] font-medium flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Monitor className="w-4 h-4" /> Switch to Full Desktop Studio
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Fixed 56px Photoshop-Mobile Bottom Thumb-Zone 5-Tab Bar */}
      <nav
        aria-label="Mobile studio navigation"
        className="h-[56px] bg-[var(--ps-bg-panel-header)]/95 backdrop-blur-md border-t border-[var(--ps-border)] grid grid-cols-5 items-center shrink-0 z-30 pb-[env(safe-area-inset-bottom)]"
      >
        {(
          [
            ['tools', 'Tools', Paintbrush],
            ['brush', 'Brush', Sliders],
            ['color', 'Color', Palette],
            ['adjust', 'Adjust', Sparkles],
            ['layers', `Layers (${layers.length})`, LayersIcon],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = sheet === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`mobile-tab-${id}`}
              aria-expanded={active}
              onClick={() => toggleSheet(id)}
              className={`h-full min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                active
                  ? 'text-[var(--ps-accent-bright)] bg-[var(--ps-accent-soft)]/50 font-semibold'
                  : 'text-[var(--ps-text-muted)]'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {id === 'color' && (
                  <span
                    className="absolute -top-0.5 -right-1.5 w-2.5 h-2.5 rounded-full border border-white"
                    style={{ backgroundColor: fgColor }}
                  />
                )}
              </div>
              <span className="text-[10px] leading-none">{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
