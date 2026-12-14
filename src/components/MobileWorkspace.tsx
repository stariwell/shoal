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

type MobileSheet = 'none' | 'tools' | 'brush' | 'color' | 'adjust' | 'layers' | 'more';

const MOBILE_FAVORITE_TOOLS: ToolId[] = [
  'brush',
  'eraser',
  'marquee-rect',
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
    tools: ['bucket', 'gradient', 'eyedropper'],
  },
  {
    title: 'Select & Crop',
    tools: ['marquee-rect', 'marquee-ellipse', 'lasso', 'lasso-poly', 'magic-wand', 'crop'],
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
    'magic-wand': 'Wand',
    crop: 'Crop',
    eyedropper: 'Pick',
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
}) => {
  const [sheet, setSheet] = useState<MobileSheet>('none');
  const [edgeRailCollapsed, setEdgeRailCollapsed] = useState(false);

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
    activeTool === 'clone';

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

            {/* Photoshop Mobile Contextual Action Bar (Selection -> Move -> Quick Paint) */}
            {selection ? (
              <div
                data-testid="mobile-selection-bar"
                className="pointer-events-auto flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-[var(--ps-bg-panel)]/95 backdrop-blur-md border border-[var(--ps-accent)]/60 shadow-xl overflow-x-auto max-w-[calc(100%-116px)]"
              >
                <button
                  type="button"
                  onClick={onInvertSelection}
                  className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                >
                  Invert
                </button>
                <button
                  type="button"
                  onClick={() => activeLayer && onAddOrToggleLayerMask(activeLayer.id)}
                  className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                >
                  Mask
                </button>
                <button
                  type="button"
                  onClick={onContentAwareFill}
                  className="h-10 px-2.5 rounded-xl bg-[var(--ps-bg-control)] text-[11px] font-medium whitespace-nowrap cursor-pointer"
                >
                  Fill
                </button>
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
                      size={212}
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
                      Everyday Filters
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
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
                      <div className="flex items-center gap-2">
                        <select
                          aria-label="Mobile layer blend mode"
                          value={activeLayer.blendMode}
                          onChange={(e) => onUpdateLayer(activeLayer.id, { blendMode: e.target.value as BlendMode })}
                          className="flex-1 min-h-[42px] px-2.5 rounded-xl bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] text-[12px]"
                        >
                          {BLEND_OPTIONS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => onUpdateLayer(activeLayer.id, { alphaLock: !activeLayer.alphaLock })}
                          className={`min-h-[42px] px-2.5 rounded-xl text-[11px] font-medium flex items-center gap-1 border cursor-pointer ${
                            activeLayer.alphaLock
                              ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                              : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                          }`}
                        >
                          <Grid className="w-3.5 h-3.5" /> α
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateLayer(activeLayer.id, { clippingMask: !activeLayer.clippingMask })}
                          className={`min-h-[42px] px-2.5 rounded-xl text-[11px] font-medium flex items-center gap-1 border cursor-pointer ${
                            activeLayer.clippingMask
                              ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                              : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)]'
                          }`}
                        >
                          <CornerDownRight className="w-3.5 h-3.5" /> Clip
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
                      <Plus className="w-4 h-4 text-[var(--ps-accent-bright)]" /> New Canvas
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
                      <span>Studio Settings (Themes, Cursors, Stylus, RAM)</span>
                    </span>
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--ps-text-muted)]" />
                  </button>

                  <p className="text-[11px] text-[var(--ps-text-muted)] px-1">
                    Gestures: 2-finger pinch zoom/pan · 2-finger tap Undo · 3-finger tap Redo · Drag &amp; drop photos directly onto canvas.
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
