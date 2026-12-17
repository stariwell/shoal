import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Contrast,
  Copy,
  CornerDownRight,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  FolderPlus,
  Grid,
  Hand,
  HelpCircle,
  Image as ImageIcon,
  ImagePlus,
  Layers as LayersIcon,
  Lock,
  Maximize2,
  Merge,
  MessageSquare,
  Minimize2,
  Monitor,
  MoreHorizontal,
  Paintbrush,
  Pin,
  PinOff,
  Pipette,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  Scissors,
  Send,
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
  Wrench,
  X,
} from 'lucide-react';
import type {
  AdjustmentKind,
  BlendMode,
  BrushSettings,
  CanvasPaperSettings,
  CollabChatMessage,
  CollaboratorPresence,
  FilterDialogType,
  FreeTransformState,
  Layer,
  PerspectiveGridMode,
  PerspectiveGridState,
  SelectionRegion,
  SharedLayerOwnerSummary,
  SymmetryMode,
  ToolId,
} from '../types/editor';
import { getCanvasPaperPreset } from '../engine/paperTextures';
import { ALL_ADJUSTMENT_KINDS } from '../engine/adjustments';
import {
  BRUSH_PRESETS,
  createDefaultBrushSettings,
  renderBrushStrokePreview,
  type BrushCategory,
  type BrushPreset,
} from '../engine/brush';
import type { StudioUserSettings } from '../engine/layerImport';
import { resolveDropZoneFromGeometry } from '../engine/layerImport';
import {
  PHOTOSHOP_SWATCHES,
  computeColorHarmonies,
  hexToRgb,
  hsbToRgb,
  rgbToHex,
  rgbToHsb,
} from '../engine/color';
import { TOOL_REGISTRY } from './Toolbar';
import { ArtistColorWheel } from './ArtistColorWheel';
import type { ColorWheelMode } from '../engine/colorWheel';
import type { ShapeToolOptions, TextToolOptions } from './OptionsBar';
import {
  COMPOSITION_GUIDE_OPTIONS,
  type CompositionGuideType,
} from '../engine/studioProFeatures';
import {
  DEFAULT_TABLET_SETTINGS,
  type ApplePencilDoubleTapAction,
  type PressureCurve,
  type TabletSettings,
} from '../engine/tablet';

type ProcreatePopover =
  | 'none'
  | 'gallery'
  | 'actions'
  | 'adjustments'
  | 'brushes'
  | 'layers'
  | 'color'
  | 'quickmenu'
  | 'collab';

type ActionsTab = 'add' | 'canvas' | 'share' | 'video' | 'prefs' | 'help';
type ColorTab = 'disc' | 'classic' | 'harmony' | 'value' | 'palettes';

const BLEND_MODE_OPTIONS: Array<{ value: BlendMode; label: string; code: string }> = [
  { value: 'normal', label: 'Normal', code: 'N' },
  { value: 'multiply', label: 'Multiply', code: 'M' },
  { value: 'darken', label: 'Darken', code: 'Dk' },
  { value: 'color-burn', label: 'Color Burn', code: 'CB' },
  { value: 'screen', label: 'Screen', code: 'S' },
  { value: 'lighten', label: 'Lighten', code: 'Lt' },
  { value: 'color-dodge', label: 'Color Dodge', code: 'CD' },
  { value: 'overlay', label: 'Overlay', code: 'O' },
  { value: 'soft-light', label: 'Soft Light', code: 'SL' },
  { value: 'hard-light', label: 'Hard Light', code: 'HL' },
  { value: 'difference', label: 'Difference', code: 'Df' },
  { value: 'exclusion', label: 'Exclusion', code: 'Ex' },
  { value: 'hue', label: 'Hue', code: 'H' },
  { value: 'saturation', label: 'Saturation', code: 'Sa' },
  { value: 'color', label: 'Color', code: 'C' },
  { value: 'luminosity', label: 'Luminosity', code: 'Lu' },
];

const BRUSH_SETS: Array<{ id: BrushCategory | 'all' | 'custom'; label: string }> = [
  { id: 'all', label: 'All Brushes' },
  { id: 'Sketch', label: 'Sketching' },
  { id: 'Inking', label: 'Inking' },
  { id: 'Calligraphy', label: 'Calligraphy' },
  { id: 'Oil & Wet', label: 'Painting & Oil' },
  { id: 'Artistic', label: 'Artistic' },
  { id: 'Airbrushing', label: 'Airbrushing' },
  { id: 'Watercolor', label: 'Watercolor' },
  { id: 'Charcoal', label: 'Charcoal' },
  { id: 'Luminance', label: 'Luminance' },
  { id: 'Organic', label: 'Organic' },
  { id: 'FX & Texture', label: 'Textures & FX' },
  { id: 'custom', label: 'Imported' },
];

const EXTRA_TOOL_GROUPS: Array<{ title: string; tools: ToolId[] }> = [
  {
    title: 'Paint & Retouch',
    tools: ['brush', 'pencil', 'smudge', 'eraser', 'bg-eraser', 'healing', 'patch', 'clone', 'dodge', 'burn', 'sponge', 'blur-tool', 'sharpen-tool', 'color-replace', 'history-brush'],
  },
  {
    title: 'Fill, Vector & Type',
    tools: ['bucket', 'gradient', 'eyedropper', 'text', 'pen', 'path-select', 'shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat', 'move'],
  },
  {
    title: 'Select, Crop & View',
    tools: ['lasso', 'lasso-poly', 'lasso-magnetic', 'quick-select', 'magic-wand', 'marquee-rect', 'marquee-ellipse', 'crop', 'hand', 'rotate-view', 'zoom', 'measure'],
  },
];

function blendModeCode(mode: BlendMode): string {
  return BLEND_MODE_OPTIONS.find((m) => m.value === mode)?.code || 'N';
}

function isSelectionToolId(tool: ToolId): boolean {
  return (
    tool === 'lasso' ||
    tool === 'lasso-poly' ||
    tool === 'lasso-magnetic' ||
    tool === 'quick-select' ||
    tool === 'magic-wand' ||
    tool === 'marquee-rect' ||
    tool === 'marquee-ellipse'
  );
}

/** Authentic Procreate S-ribbon Selection SVG Icon */
const ProcreateSelectionIcon: React.FC<{ className?: string }> = ({ className = 'w-[19px] h-[19px]' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M16.5 4.5C12.8 3.2 7.5 5 7.5 8.5C7.5 11.7 16.5 11.8 16.5 15.5C16.5 19.2 10.8 20.5 7.2 18.8" />
    <path d="M9.8 6.8C12 6.2 14.3 7 14.3 8.5" strokeDasharray="1.8 2.4" strokeWidth="1.4" opacity="0.7" />
    <path d="M9.8 16.4C11.8 17.4 14.2 16.9 14.2 15.4" strokeDasharray="1.8 2.4" strokeWidth="1.4" opacity="0.7" />
  </svg>
);

/** Authentic Procreate Transform Pointer Arrow Icon */
const ProcreateTransformIcon: React.FC<{ className?: string }> = ({ className = 'w-[18px] h-[18px]' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M5.5 3.5L19.5 11.2L12.6 13.1L9.6 19.8L5.5 3.5Z" />
  </svg>
);

/** Live rendered Procreate Brush Stroke Thumbnail */
const BrushStrokeThumb: React.FC<{ preset: BrushPreset; active: boolean }> = ({ preset, active }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  React.useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const settings = createDefaultBrushSettings(preset.settings);
    renderBrushStrokePreview(c, settings, active ? '#ffffff' : '#d4d4d8');
  }, [preset, active]);

  return <canvas ref={canvasRef} width={180} height={36} className="w-full h-7 object-contain pointer-events-none" />;
};

/** Authentic Procreate Tapered Vertical Sidebar Slider (Brush Size / Opacity) */
interface ProcreateSidebarSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (next: number) => void;
  side: 'left' | 'right';
  compact?: boolean;
}

const ProcreateSidebarSlider: React.FC<ProcreateSidebarSliderProps> = ({
  label,
  value,
  min,
  max,
  unit,
  onChange,
  side,
  compact = false,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const pct = Math.max(0, Math.min(1, (value - min) / Math.max(1, max - min)));

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    onChange(Math.round(min + ratio * (max - min)));
  };

  return (
    <div className="relative flex flex-col items-center select-none touch-none">
      {/* Live Procreate HUD Value Bubble while scrubbing */}
      {dragging && (
        <div
          className={`absolute top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-xl bg-[#1c1c1e]/95 border border-white/15 shadow-2xl pointer-events-none whitespace-nowrap ${
            side === 'left' ? 'left-[50px]' : 'right-[50px]'
          }`}
        >
          <div className="text-[9px] uppercase tracking-wider text-zinc-400 font-medium">{label}</div>
          <div className="text-[13px] font-semibold font-mono-num text-white">
            {value}
            {unit}
          </div>
        </div>
      )}

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label={label}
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
          if (!dragging) return;
          e.stopPropagation();
          setDragging(false);
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerCancel={() => setDragging(false)}
        className={`relative ${compact ? 'w-[34px] h-[116px]' : 'w-[38px] h-[142px]'} rounded-full flex items-center justify-center cursor-ns-resize`}
      >
        {/* Tapered Procreate track wedge */}
        <svg
          viewBox="0 0 24 120"
          className="w-[18px] h-[90%] pointer-events-none overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <clipPath id={`procreate-wedge-${label.replace(/\s+/g, '')}`}>
              <path d="M5 4 Q12 0 19 4 L15 116 Q12 120 9 116 Z" />
            </clipPath>
          </defs>
          <path
            d="M5 4 Q12 0 19 4 L15 116 Q12 120 9 116 Z"
            fill="rgba(255,255,255,0.14)"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="0.8"
          />
          <rect
            x="0"
            y={120 * (1 - pct)}
            width="24"
            height={120 * pct}
            fill={dragging ? '#2e95ff' : 'rgba(255,255,255,0.78)'}
            clipPath={`url(#procreate-wedge-${label.replace(/\s+/g, '')})`}
          />
        </svg>

        {/* Tactile Procreate thumb handle */}
        <div
          className={`absolute left-1/2 -translate-x-1/2 w-[26px] h-[12px] rounded-full border shadow-md pointer-events-none transition-transform ${
            dragging
              ? 'bg-[#2e95ff] border-white scale-110 shadow-[#2e95ff]/40'
              : 'bg-[#e5e5ea] border-black/30'
          }`}
          style={{
            top: `calc(${(1 - pct) * 84 + 8}% - 6px)`,
          }}
        />
      </div>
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
  onOpenFilterGallery?: () => void;
  onOpenVectorTrace: () => void;
  onOpenCollab: () => void;
  onOpenPreferences: () => void;
  onSwitchToDesktopLayout?: () => void;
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
  docTabs?: Array<{ id: string; name: string; width: number; height: number }>;
  activeTabId?: string | null;
  onSelectDocTab?: (id: string) => void;
  onCloseDocTab?: (id: string) => void;
  onQuickProFilter?: (kind: 'auto-tone' | 'auto-color' | 'equalize' | 'clouds' | 'difference-clouds') => void;
  onOpenActionsModal?: () => void;
  onQuickExportPng?: () => void;
  quickMaskActive?: boolean;
  onToggleQuickMask?: () => void;
  beforeAfterSplit?: boolean;
  onToggleBeforeAfter?: () => void;
  onOpenPatternFill?: () => void;
  onOpenWatermark?: () => void;
  canvasPaper?: CanvasPaperSettings;
  onOpenPaperModal?: () => void;
  perspectiveGrid?: PerspectiveGridState;
  onChangePerspectiveGrid?: (patch: Partial<PerspectiveGridState>) => void;
  quickShapeEnabled?: boolean;
  onToggleQuickShape?: () => void;
  onRunFrequencySeparation?: () => void;
  workspaceMode?: 'personal' | 'shared';
  workspaceCode?: string | null;
  deviceFormFactor?: 'phone' | 'tablet';
  viewRotationDeg?: number;
  onResetViewRotation?: () => void;
  peers?: CollaboratorPresence[];
  sharedLayerOwners?: SharedLayerOwnerSummary[];
  onToggleHideOwnerLayers?: (ownerId: string) => void;
  onCycleOwnerLayers?: (ownerId: string | 'next' | 'prev') => void;
  onAddSharedLayer?: () => void;
  onOpenLayerStyles?: (layerId?: string) => void;
  currentUserId?: string;
  chatMessages?: CollabChatMessage[];
  onSendChat?: (text: string) => void;
  mcpEnabled?: boolean;
  onOpenMcpSettings?: () => void;
  colorDropThreshold?: number;
  onChangeColorDropThreshold?: (v: number) => void;
  canvasBgColor?: string;
  canvasBgVisible?: boolean;
  onChangeCanvasBgColor?: (hex: string) => void;
  onToggleCanvasBgVisible?: () => void;
  onSelectLayerContents?: (id: string) => void;
  onFillLayer?: (id: string) => void;
  onInvertLayer?: (id: string) => void;
  docWidth?: number;
  docHeight?: number;
  docDpi?: number;
  twoFingerUndo?: boolean;
  threeFingerRedo?: boolean;
  onToggleTwoFingerUndo?: () => void;
  onToggleThreeFingerRedo?: () => void;
  tabletSettings?: TabletSettings;
  onChangeTabletSettings?: (patch: Partial<TabletSettings>) => void;
  liveStylusInfo?: {
    active: boolean;
    pressure: number;
    tiltX: number;
    tiltY: number;
    pointerType: string;
  };
  onCopyLayerOrSelection?: () => void;
  onCutLayerOrSelection?: () => void;
  onCopyAllCanvas?: () => void;
  onCutAndPaste?: () => void;
  onPasteClipboard?: () => void;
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
  onOpenFilterGallery,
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
  onCreateMaskFromSelection,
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
  onStrokeSelection: _onStrokeSelection,
  docTabs = [],
  activeTabId = null,
  onSelectDocTab,
  onCloseDocTab,
  onQuickProFilter,
  onOpenActionsModal,
  onQuickExportPng,
  beforeAfterSplit = false,
  onToggleBeforeAfter,
  onOpenPatternFill,
  onOpenWatermark,
  canvasPaper,
  onOpenPaperModal,
  perspectiveGrid,
  onChangePerspectiveGrid,
  quickShapeEnabled = false,
  onToggleQuickShape,
  onRunFrequencySeparation,
  workspaceMode = 'personal',
  workspaceCode = null,
  deviceFormFactor = 'tablet',
  viewRotationDeg = 0,
  onResetViewRotation,
  peers = [],
  sharedLayerOwners = [],
  onToggleHideOwnerLayers,
  onCycleOwnerLayers,
  onAddSharedLayer,
  onOpenLayerStyles,
  currentUserId = '',
  chatMessages = [],
  onSendChat,
  mcpEnabled = false,
  onOpenMcpSettings,
  colorDropThreshold = 28,
  onChangeColorDropThreshold,
  canvasBgColor = '#ffffff',
  canvasBgVisible = true,
  onChangeCanvasBgColor,
  onToggleCanvasBgVisible,
  onSelectLayerContents,
  onFillLayer,
  onInvertLayer,
  docWidth = 1920,
  docHeight = 1080,
  docDpi = 300,
  twoFingerUndo = true,
  threeFingerRedo = true,
  onToggleTwoFingerUndo,
  onToggleThreeFingerRedo,
  tabletSettings = DEFAULT_TABLET_SETTINGS,
  onChangeTabletSettings,
  liveStylusInfo,
  onCopyLayerOrSelection,
  onCutLayerOrSelection,
  onCopyAllCanvas,
  onCutAndPaste,
  onPasteClipboard,
}) => {
  const isPhone = deviceFormFactor === 'phone';
  const [popover, setPopover] = useState<ProcreatePopover>('none');
  const [actionsTab, setActionsTab] = useState<ActionsTab>('add');
  const [colorTab, setColorTab] = useState<ColorTab>('disc');
  const [brushSet, setBrushSet] = useState<BrushCategory | 'all' | 'custom'>('all');
  const lastColorTapRef = useRef<number>(0);
  const [expandedBlendLayerId, setExpandedBlendLayerId] = useState<string | null>(null);
  const [layerOptionsId, setLayerOptionsId] = useState<string | null>(null);
  const [showAddLayerMenu, setShowAddLayerMenu] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingVal, setRenamingVal] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<'all' | string>('all');
  const [showAllToolsDrawer, setShowAllToolsDrawer] = useState(false);
  const [rightHanded, setRightHanded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('shoal:procreate-right-handed') === '1';
    } catch {
      return false;
    }
  });
  const [fullScreenCanvas, setFullScreenCanvas] = useState(false);
  const [copyPasteMenuOpen, setCopyPasteMenuOpen] = useState(false);
  const [colorDetached, setColorDetached] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [recentColors, setRecentColors] = useState<string[]>(() => [fgColor, bgColor, '#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#ffffff', '#111111']);
  const [colorDropDrag, setColorDropDrag] = useState<{
    active: boolean;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem('shoal:procreate-right-handed', rightHanded ? '1' : '0');
    } catch {
      // ignore storage quota
    }
  }, [rightHanded]);

  const actionsRef = useRef({ onClearLayer });
  actionsRef.current = { onClearLayer };

  useEffect(() => {
    const onFullScreen = () => {
      setPopover('none');
      setCopyPasteMenuOpen(false);
      setFullScreenCanvas((v) => !v);
    };
    const onCopyPaste = () => {
      setPopover('none');
      setCopyPasteMenuOpen(true);
    };
    const onQuickMenu = () => {
      setCopyPasteMenuOpen(false);
      setPopover((cur) => (cur === 'quickmenu' ? 'none' : 'quickmenu'));
    };
    const onScrubClear = () => {
      actionsRef.current.onClearLayer();
    };
    window.addEventListener('shoal:procreate-fullscreen', onFullScreen);
    window.addEventListener('shoal:procreate-copypaste', onCopyPaste);
    window.addEventListener('shoal:procreate-quickmenu', onQuickMenu);
    window.addEventListener('shoal:procreate-clear-layer', onScrubClear);
    return () => {
      window.removeEventListener('shoal:procreate-fullscreen', onFullScreen);
      window.removeEventListener('shoal:procreate-copypaste', onCopyPaste);
      window.removeEventListener('shoal:procreate-quickmenu', onQuickMenu);
      window.removeEventListener('shoal:procreate-clear-layer', onScrubClear);
    };
  }, []);

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [dropActive, setDropActive] = useState(false);

  const activeLayer = useMemo(
    () => layers.find((l) => l.id === activeLayerId) || layers[0] || null,
    [layers, activeLayerId],
  );

  const allBrushes = useMemo(() => [...BRUSH_PRESETS, ...customBrushes], [customBrushes]);
  const visibleBrushes = useMemo(() => {
    if (brushSet === 'all') return allBrushes;
    if (brushSet === 'custom') return customBrushes;
    return allBrushes.filter((b) => b.category === brushSet);
  }, [allBrushes, customBrushes, brushSet]);

  const hiddenOwnerSet = useMemo(() => {
    const s = new Set<string>();
    for (const o of sharedLayerOwners) {
      if (o.hidden) s.add(o.id);
    }
    return s;
  }, [sharedLayerOwners]);

  const visibleLayers = useMemo(() => {
    if (workspaceMode !== 'shared' || ownerFilter === 'all') return layers;
    return layers.filter((l) => (l.ownerId || '__shared__') === ownerFilter);
  }, [layers, workspaceMode, ownerFilter]);

  const rgb = useMemo(() => hexToRgb(fgColor), [fgColor]);
  const hsb = useMemo(() => rgbToHsb(rgb.r, rgb.g, rgb.b), [rgb]);
  const harmonies = useMemo(() => computeColorHarmonies(fgColor), [fgColor]);

  const selectColor = (hex: string) => {
    onChangeFgColor(hex);
    setRecentColors((prev) => [hex, ...prev.filter((c) => c.toLowerCase() !== hex.toLowerCase())].slice(0, 12));
  };

  const togglePopover = (next: ProcreatePopover) => {
    setShowAddLayerMenu(false);
    setLayerOptionsId(null);
    setPopover((cur) => (cur === next ? 'none' : next));
  };

  const isSelectionActive = isSelectionToolId(activeTool) || Boolean(selection);
  const isTransformActive = Boolean(freeTransform);

  const sidebarSide: 'left' | 'right' = rightHanded ? 'right' : 'left';

  // Popover positioning helpers: anchored cleanly below Procreate top bar with zero canvas dimming!
  const leftPopoverClass = isPhone
    ? 'fixed top-[52px] left-2 right-2 max-h-[58dvh] z-40'
    : 'fixed top-[50px] left-3 w-[340px] max-h-[76dvh] z-40';
  const rightPopoverClass = isPhone
    ? 'fixed top-[52px] left-2 right-2 max-h-[58dvh] z-40'
    : 'fixed top-[50px] right-3 w-[340px] max-h-[78dvh] z-40';
  const brushPopoverClass = isPhone
    ? 'fixed top-[52px] left-2 right-2 max-h-[58dvh] z-40'
    : 'fixed top-[50px] right-3 w-[430px] max-h-[78dvh] z-40';

  return (
    <div
      data-testid="procreate-touch-workspace"
      data-form-factor={deviceFormFactor}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDropActive(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropActive(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDropActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          const rect = canvasHostRef.current?.getBoundingClientRect();
          const zone = rect
            ? resolveDropZoneFromGeometry({
                clientX: e.clientX,
                clientY: e.clientY,
                artboardRect: rect,
                hasActiveDocument: true,
                onTabStrip: false,
                altKey: e.altKey,
              })
            : 'place-layer';
          onDropFiles(e.dataTransfer.files, zone);
        }
      }}
      className="h-[100dvh] w-screen flex flex-col overflow-hidden bg-[#0e0e10] text-zinc-100 select-none"
    >
      {/* ===================== PROCREATE TOP NAVIGATION BAR ===================== */}
      {!fullScreenCanvas && (
      <header
        data-testid="procreate-top-bar"
        className={`${
          isPhone ? 'h-[48px] min-h-[48px] max-h-[48px] px-2' : 'h-[44px] min-h-[44px] max-h-[44px] px-3'
        } bg-[#161618]/95 backdrop-blur-2xl border-b border-white/[0.08] flex items-center justify-between gap-1 shrink-0 overflow-x-auto no-scrollbar z-40`}
      >
        {/* LEFT CLUSTER: Gallery · Actions · Adjustments · Selection · Transform */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            type="button"
            data-testid="procreate-gallery-btn"
            onClick={() => togglePopover('gallery')}
            className={`px-2 sm:px-2.5 h-8 rounded-lg text-[13px] font-semibold tracking-[-0.01em] transition-colors cursor-pointer shrink-0 ${
              popover === 'gallery'
                ? 'bg-[#2e95ff] text-white'
                : 'text-zinc-100 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            Gallery
          </button>

          <button
            type="button"
            data-testid="procreate-actions-btn"
            aria-label="Actions"
            title="Actions (Add, Canvas, Share, Video, Prefs)"
            onClick={() => togglePopover('actions')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              popover === 'actions'
                ? 'text-[#2e95ff] bg-[#2e95ff]/15'
                : 'text-zinc-200 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            <Wrench className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            data-testid="procreate-adjustments-btn"
            aria-label="Adjustments"
            title="Adjustments & Filters"
            onClick={() => togglePopover('adjustments')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              popover === 'adjustments'
                ? 'text-[#2e95ff] bg-[#2e95ff]/15'
                : 'text-zinc-200 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            <Wand2 className="w-[18px] h-[18px]" />
          </button>

          <button
            type="button"
            data-testid="procreate-selection-btn"
            aria-label="Selection"
            title="Selection Tool"
            onClick={() => {
              setPopover('none');
              if (isSelectionToolId(activeTool)) {
                onSelectTool('brush');
              } else {
                onSelectTool('lasso');
              }
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              isSelectionActive
                ? 'text-[#2e95ff] bg-[#2e95ff]/15'
                : 'text-zinc-200 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            <ProcreateSelectionIcon />
          </button>

          <button
            type="button"
            data-testid="procreate-transform-btn"
            aria-label="Transform"
            title="Transform & Warp"
            onClick={() => {
              setPopover('none');
              if (freeTransform) {
                onCommitFreeTransform?.();
              } else {
                onFreeTransform();
              }
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              isTransformActive
                ? 'text-[#2e95ff] bg-[#2e95ff]/15'
                : 'text-zinc-200 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            <ProcreateTransformIcon />
          </button>
        </div>

        {/* CENTER: Rotation / Shared Indicators (no AI toggle clutter) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isPhone && viewRotationDeg !== 0 && onResetViewRotation && (
            <button
              type="button"
              onClick={onResetViewRotation}
              className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/15 text-[11px] font-mono-num text-zinc-200 flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3 text-[#2e95ff]" />
              {viewRotationDeg}°
            </button>
          )}
          {!isPhone && workspaceMode === 'shared' && workspaceCode && (
            <button
              type="button"
              onClick={() => togglePopover('collab')}
              className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[11px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-mono-num">{workspaceCode}</span>
              <span className="text-emerald-200/80">· {Math.max(1, peers.length)}</span>
            </button>
          )}
        </div>

        {/* RIGHT CLUSTER: [Shared Badge on Phone] · Paint · Smudge · Erase · Layers · ColorDrop Circle */}
        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {workspaceMode === 'shared' && isPhone && (
            <button
              type="button"
              aria-label="Shared Workspace"
              onClick={() => togglePopover('collab')}
              className={`w-8 h-8 rounded-lg flex items-center justify-center relative cursor-pointer ${
                popover === 'collab' ? 'text-[#2e95ff] bg-[#2e95ff]/15' : 'text-emerald-400 hover:bg-white/10'
              }`}
            >
              <Users className="w-[17px] h-[17px]" />
              <span className="absolute -top-0.5 -right-0.5 text-[8.5px] font-bold bg-emerald-500 text-black rounded-full w-3.5 h-3.5 flex items-center justify-center">
                {Math.max(1, peers.length)}
              </span>
            </button>
          )}

          {/* Paint / Brush */}
          <button
            type="button"
            data-testid="procreate-brush-btn"
            aria-label="Paint Brush"
            title="Brush (tap again to open Brush Library)"
            onClick={() => {
              if (activeTool === 'brush' || activeTool === 'pencil') {
                togglePopover('brushes');
              } else {
                onSelectTool('brush');
                setPopover('none');
              }
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              activeTool === 'brush' || activeTool === 'pencil' || popover === 'brushes'
                ? 'text-[#2e95ff] bg-[#2e95ff]/15'
                : 'text-zinc-200 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            <Paintbrush className="w-[18px] h-[18px]" />
          </button>

          {/* Smudge */}
          <button
            type="button"
            data-testid="procreate-smudge-btn"
            aria-label="Smudge"
            title="Smudge (tap again for Smudge Brushes)"
            onClick={() => {
              if (activeTool === 'smudge') {
                togglePopover('brushes');
              } else {
                onSelectTool('smudge');
                setPopover('none');
              }
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              activeTool === 'smudge'
                ? 'text-[#2e95ff] bg-[#2e95ff]/15'
                : 'text-zinc-200 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            <Hand className="w-[18px] h-[18px]" />
          </button>

          {/* Eraser */}
          <button
            type="button"
            data-testid="procreate-eraser-btn"
            aria-label="Eraser"
            title="Eraser (tap again for Eraser Brushes)"
            onClick={() => {
              if (activeTool === 'eraser') {
                togglePopover('brushes');
              } else {
                onSelectTool('eraser');
                setPopover('none');
              }
            }}
            className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              activeTool === 'eraser'
                ? 'text-[#2e95ff] bg-[#2e95ff]/15'
                : 'text-zinc-200 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            <Eraser className="w-[18px] h-[18px]" />
          </button>

          {/* Layers */}
          <button
            type="button"
            data-testid="procreate-layers-btn"
            aria-label="Layers"
            title="Layers"
            onClick={() => togglePopover('layers')}
            className={`w-9 h-9 rounded-lg flex items-center justify-center relative transition-colors cursor-pointer ${
              popover === 'layers'
                ? 'text-[#2e95ff] bg-[#2e95ff]/15'
                : 'text-zinc-200 hover:bg-white/10 active:bg-white/15'
            }`}
          >
            <LayersIcon className="w-[18px] h-[18px]" />
          </button>

          {/* Authentic Procreate ColorDrop Circle (Tap = Color Popover | Drag to Canvas = ColorDrop Flood Fill!) */}
          <button
            type="button"
            data-testid="procreate-color-circle"
            aria-label="Color Picker — tap to open Colors, or drag onto canvas for ColorDrop fill"
            title="Tap for Color · Drag onto canvas for ColorDrop"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setColorDropDrag({
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                x: e.clientX,
                y: e.clientY,
                moved: false,
              });
            }}
            onPointerMove={(e) => {
              if (!colorDropDrag?.active) return;
              const dist = Math.hypot(e.clientX - colorDropDrag.startX, e.clientY - colorDropDrag.startY);
              setColorDropDrag((prev) =>
                prev
                  ? { ...prev, x: e.clientX, y: e.clientY, moved: prev.moved || dist > 12 }
                  : null,
              );
            }}
            onPointerUp={(e) => {
              if (!colorDropDrag) return;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              if (colorDropDrag.moved) {
                window.dispatchEvent(
                  new CustomEvent('shoal:colordrop', {
                    detail: {
                      clientX: e.clientX,
                      clientY: e.clientY,
                      hex: fgColor,
                      tolerance: Math.round(colorDropThreshold * 1.4),
                    },
                  }),
                );
              } else {
                // Authentic Procreate double-tap Color Circle swaps to Previous Color!
                const now = Date.now();
                if (now - lastColorTapRef.current < 320) {
                  lastColorTapRef.current = 0;
                  onSwapColors();
                  setPopover('none');
                } else {
                  lastColorTapRef.current = now;
                  togglePopover('color');
                }
              }
              setColorDropDrag(null);
            }}
            onPointerCancel={() => setColorDropDrag(null)}
            className={`ml-1 w-[30px] h-[30px] rounded-full border-2 shadow-inner transition-transform active:scale-95 cursor-grab touch-none shrink-0 ${
              popover === 'color' ? 'border-[#2e95ff] ring-2 ring-[#2e95ff]/50' : 'border-white/75'
            }`}
            style={{ backgroundColor: fgColor }}
          />
        </div>
      </header>
      )}

      {/* ===================== FULL-BLEED LIVE CANVAS STAGE ===================== */}
      <div
        ref={canvasHostRef}
        onPointerDown={() => {
          if (popover !== 'none' && !(popover === 'color' && colorDetached)) {
            setPopover('none');
          }
          if (copyPasteMenuOpen) {
            setCopyPasteMenuOpen(false);
          }
        }}
        className="flex-1 relative min-h-0 overflow-hidden bg-[#0e0e10]"
      >
        {children}

        {/* Minimal Exit Pill during 4-Finger Full-Screen Canvas Mode */}
        {fullScreenCanvas && (
          <button
            type="button"
            data-testid="procreate-exit-fullscreen-btn"
            onClick={() => setFullScreenCanvas(false)}
            className="absolute top-3 right-3 z-40 px-3 py-1.5 rounded-full bg-[#1c1c1e]/82 backdrop-blur-xl border border-white/15 text-[11px] font-medium text-zinc-200 flex items-center gap-1.5 shadow-xl cursor-pointer hover:bg-[#2c2c2e]"
          >
            <Minimize2 className="w-3.5 h-3.5 text-[#2e95ff]" />
            <span>Exit Full Screen</span>
          </button>
        )}

        {/* PROCREATE VERTICAL SIDEBAR (Size · Modify □ · Opacity · Undo · Redo) */}
        {!fullScreenCanvas && (
        <aside
          data-testid="procreate-sidebar"
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute top-1/2 -translate-y-1/2 z-30 flex flex-col items-center gap-1.5 py-2 px-0.5 rounded-[22px] bg-[#1c1c1e]/82 backdrop-blur-xl border border-white/[0.08] shadow-2xl ${
            sidebarSide === 'left' ? 'left-2' : 'right-2'
          }`}
        >
          {/* Brush Size Slider */}
          <ProcreateSidebarSlider
            label="Brush Size"
            value={brush.size}
            min={1}
            max={240}
            unit="px"
            onChange={(size) => onChangeBrush({ size })}
            side={sidebarSide}
            compact={isPhone}
          />

          {/* Iconic Procreate Square Modify Button (Eyedropper / QuickMenu) */}
          <button
            type="button"
            data-testid="procreate-modify-btn"
            aria-label="Modify / QuickMenu"
            title="Tap for QuickMenu & Tools"
            onClick={() => togglePopover('quickmenu')}
            className={`w-[32px] h-[32px] rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
              popover === 'quickmenu' || activeTool === 'eyedropper'
                ? 'bg-[#2e95ff] border-[#60b0ff] text-white'
                : 'bg-white/[0.08] border-white/25 text-zinc-200 hover:bg-white/15'
            }`}
          >
            <span className="w-3.5 h-3.5 rounded-[3px] border-[1.8px] border-current block" />
          </button>

          {/* Brush Opacity Slider */}
          <ProcreateSidebarSlider
            label="Opacity"
            value={brush.opacity}
            min={1}
            max={100}
            unit="%"
            onChange={(opacity) => onChangeBrush({ opacity })}
            side={sidebarSide}
            compact={isPhone}
          />

          {/* Divider */}
          <div className="w-5 h-px bg-white/10 my-0.5" />

          {/* Undo */}
          <button
            type="button"
            data-testid="procreate-undo-btn"
            aria-label="Undo"
            disabled={!canUndo}
            onClick={onUndo}
            className="w-[36px] h-[36px] rounded-xl flex items-center justify-center text-zinc-100 hover:bg-white/12 active:bg-white/20 disabled:opacity-30 cursor-pointer transition-colors"
          >
            <Undo2 className="w-[18px] h-[18px]" />
          </button>

          {/* Redo */}
          <button
            type="button"
            data-testid="procreate-redo-btn"
            aria-label="Redo"
            disabled={!canRedo}
            onClick={onRedo}
            className="w-[36px] h-[36px] rounded-xl flex items-center justify-center text-zinc-100 hover:bg-white/12 active:bg-white/20 disabled:opacity-30 cursor-pointer transition-colors"
          >
            <Redo2 className="w-[18px] h-[18px]" />
          </button>
        </aside>
        )}

        {/* 1:1 Procreate 3-Finger Swipe Copy & Paste Floating Action Menu */}
        {copyPasteMenuOpen && (
          <div
            data-testid="procreate-copypaste-menu"
            onPointerDown={(e) => e.stopPropagation()}
            className="fixed left-1/2 top-16 -translate-x-1/2 z-50 w-[320px] max-w-[92vw] rounded-2xl bg-[#1c1c1e]/95 backdrop-blur-2xl border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between">
              <span className="text-[13px] font-bold">Copy &amp; Paste</span>
              <button
                type="button"
                aria-label="Close Copy & Paste menu"
                onClick={() => setCopyPasteMenuOpen(false)}
                className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 grid grid-cols-3 gap-1.5 text-[11.5px] font-medium">
              <button
                type="button"
                onClick={() => {
                  onCutLayerOrSelection?.();
                  setCopyPasteMenuOpen(false);
                }}
                className="py-2.5 px-2 rounded-xl bg-white/[0.07] hover:bg-[#2e95ff] flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <Scissors className="w-4 h-4" />
                <span>Cut</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCopyLayerOrSelection?.();
                  setCopyPasteMenuOpen(false);
                }}
                className="py-2.5 px-2 rounded-xl bg-white/[0.07] hover:bg-[#2e95ff] flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <Copy className="w-4 h-4" />
                <span>Copy</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCopyAllCanvas?.();
                  setCopyPasteMenuOpen(false);
                }}
                className="py-2.5 px-2 rounded-xl bg-white/[0.07] hover:bg-[#2e95ff] flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <LayersIcon className="w-4 h-4" />
                <span>Copy All</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDuplicateLayer();
                  setCopyPasteMenuOpen(false);
                }}
                className="py-2.5 px-2 rounded-xl bg-white/[0.07] hover:bg-[#2e95ff] flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCutAndPaste?.();
                  setCopyPasteMenuOpen(false);
                }}
                className="py-2.5 px-2 rounded-xl bg-white/[0.07] hover:bg-[#2e95ff] flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <Scissors className="w-4 h-4 text-[#60b0ff]" />
                <span>Cut &amp; Paste</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onPasteClipboard?.();
                  setCopyPasteMenuOpen(false);
                }}
                className="py-2.5 px-2 rounded-xl bg-white/[0.07] hover:bg-[#2e95ff] flex flex-col items-center gap-1 cursor-pointer transition-colors"
              >
                <ClipboardPaste className="w-4 h-4" />
                <span>Paste</span>
              </button>
            </div>
          </div>
        )}

        {/* Live Floating ColorDrop Orb while dragging top-right Color Circle */}
        {colorDropDrag?.moved && (
          <div
            aria-hidden="true"
            className="fixed z-[100] pointer-events-none -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border-[3px] border-white shadow-[0_6px_24px_rgba(0,0,0,0.65)] ring-4 ring-[#2e95ff]/40"
            style={{ left: colorDropDrag.x, top: colorDropDrag.y, backgroundColor: fgColor }}
          />
        )}

        {/* File Drag-Drop Highlight */}
        {dropActive && (
          <div className="absolute inset-3 z-50 rounded-2xl border-2 border-dashed border-[#2e95ff] bg-[#2e95ff]/10 pointer-events-none flex items-center justify-center">
            <div className="px-4 py-2 rounded-full bg-[#1c1c1e]/95 border border-white/15 text-xs font-semibold flex items-center gap-2 shadow-2xl">
              <Upload className="w-4 h-4 text-[#2e95ff]" />
              Drop image or file onto canvas
            </div>
          </div>
        )}

        {/* ===================== PROCREATE CONTEXTUAL BOTTOM PILL BARS ===================== */}

        {/* 1. Transform & Warp Pill Bar (1:1 Procreate bottom floating bar) */}
        {freeTransform && onChangeFreeTransform && (
          <div
            data-testid="procreate-transform-bar"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[94vw] px-2.5 py-2 rounded-2xl bg-[#1c1c1e]/95 backdrop-blur-2xl border border-white/12 shadow-2xl flex flex-wrap items-center justify-center gap-1.5"
          >
            {(
              [
                ['affine', 'Uniform'],
                ['perspective', 'Distort'],
                ['mesh', 'Warp'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeFreeTransform({ mode })}
                className={`px-3 py-1.5 rounded-xl text-[12px] font-medium cursor-pointer transition-colors ${
                  (freeTransform.mode || 'affine') === mode
                    ? 'bg-[#2e95ff] text-white'
                    : 'bg-white/[0.07] text-zinc-200 hover:bg-white/12'
                }`}
              >
                {label}
              </button>
            ))}
            <div className="w-px h-5 bg-white/15 mx-0.5" />
            {onFlipActiveLayer && (
              <>
                <button
                  type="button"
                  title="Flip Horizontal"
                  onClick={() => onFlipActiveLayer('horizontal')}
                  className="p-2 rounded-xl bg-white/[0.07] hover:bg-white/12 text-zinc-200 cursor-pointer"
                >
                  <FlipHorizontal2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  title="Flip Vertical"
                  onClick={() => onFlipActiveLayer('vertical')}
                  className="p-2 rounded-xl bg-white/[0.07] hover:bg-white/12 text-zinc-200 cursor-pointer"
                >
                  <FlipVertical2 className="w-4 h-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onCenterActiveLayer}
              className="px-2.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/12 text-[11px] text-zinc-200 cursor-pointer"
            >
              Fit
            </button>
            <button
              type="button"
              onClick={onCancelFreeTransform}
              className="px-2.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-red-500/25 text-[12px] text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onCommitFreeTransform}
              className="px-3.5 py-1.5 rounded-xl bg-[#2e95ff] text-white text-[12px] font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        )}

        {/* 2. Selection Pill Bar (1:1 Procreate bottom floating bar) */}
        {!freeTransform && isSelectionActive && (
          <div
            data-testid="procreate-selection-bar"
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[94vw] px-2.5 py-2 rounded-2xl bg-[#1c1c1e]/95 backdrop-blur-2xl border border-white/12 shadow-2xl flex flex-wrap items-center justify-center gap-1"
          >
            {(
              [
                ['quick-select', 'Automatic'],
                ['lasso', 'Freehand'],
                ['marquee-rect', 'Rectangle'],
                ['marquee-ellipse', 'Ellipse'],
              ] as Array<[ToolId, string]>
            ).map(([tId, label]) => (
              <button
                key={tId}
                type="button"
                onClick={() => onSelectTool(tId)}
                className={`px-2.5 py-1.5 rounded-xl text-[11.5px] font-medium cursor-pointer transition-colors ${
                  activeTool === tId
                    ? 'bg-[#2e95ff] text-white'
                    : 'bg-white/[0.07] text-zinc-200 hover:bg-white/12'
                }`}
              >
                {label}
              </button>
            ))}
            {onChangeQuickSelectMode && (
              <button
                type="button"
                onClick={() => onChangeQuickSelectMode(quickSelectMode === 'add' ? 'subtract' : 'add')}
                className="px-2.5 py-1.5 rounded-xl bg-white/[0.07] text-[11.5px] text-zinc-200 cursor-pointer"
              >
                {quickSelectMode === 'add' ? '+ Add' : '− Remove'}
              </button>
            )}
            {selection && (
              <>
                <div className="w-px h-5 bg-white/15 mx-0.5" />
                <button
                  type="button"
                  onClick={onInvertSelection}
                  className="px-2.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/12 text-[11.5px] cursor-pointer"
                >
                  Invert
                </button>
                {onOpenRefineEdge && (
                  <button
                    type="button"
                    onClick={onOpenRefineEdge}
                    className="px-2.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/12 text-[11.5px] cursor-pointer"
                  >
                    Feather
                  </button>
                )}
                {onCreateMaskFromSelection && (
                  <button
                    type="button"
                    onClick={onCreateMaskFromSelection}
                    className="px-2.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/12 text-[11.5px] cursor-pointer"
                  >
                    Mask
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClearLayer}
                  className="px-2.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-red-500/25 text-[11.5px] text-red-300 cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeselect();
                    onSelectTool('brush');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#2e95ff] text-white text-[11.5px] font-semibold cursor-pointer"
                >
                  Done
                </button>
              </>
            )}
          </div>
        )}

        {/* 3. Crop Bar */}
        {hasPendingCrop && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-3 py-2 rounded-2xl bg-[#1c1c1e]/95 border border-white/12 shadow-2xl flex items-center gap-2"
          >
            <button
              type="button"
              onClick={onCancelCrop}
              className="px-3 py-1.5 rounded-xl bg-white/10 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onApplyCrop}
              className="px-4 py-1.5 rounded-xl bg-[#2e95ff] text-white text-xs font-semibold cursor-pointer"
            >
              Apply Crop
            </button>
          </div>
        )}

        {/* 4. Text Edit Bar */}
        {isEditingText && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 px-3 py-2 rounded-2xl bg-[#1c1c1e]/95 border border-white/12 shadow-2xl flex items-center gap-2"
          >
            {textOpts && onChangeTextOpts && (
              <>
                <button
                  type="button"
                  onClick={() => onChangeTextOpts({ fontSize: Math.max(10, textOpts.fontSize - 4) })}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-mono-num cursor-pointer"
                >
                  A−
                </button>
                <span className="text-xs font-mono-num text-zinc-300">{textOpts.fontSize}pt</span>
                <button
                  type="button"
                  onClick={() => onChangeTextOpts({ fontSize: Math.min(260, textOpts.fontSize + 4) })}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-xs font-mono-num cursor-pointer"
                >
                  A+
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onCancelTextEdit}
              className="px-3 py-1.5 rounded-xl bg-white/10 text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onCommitTextEdit}
              className="px-4 py-1.5 rounded-xl bg-[#2e95ff] text-white text-xs font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        )}

        {/* 5. Active Mask indicator pill */}
        {editingMask && activeLayer?.maskEnabled && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-full bg-[#1c1c1e]/90 border border-[#2e95ff]/50 text-[11px] flex items-center gap-2 shadow-xl"
          >
            <span className="text-[#2e95ff] font-semibold">Layer Mask</span>
            <span className="text-zinc-400">Black hides · White reveals</span>
            <button
              type="button"
              onClick={onToggleEditingMask}
              className="px-2 py-0.5 rounded-full bg-[#2e95ff] text-white text-[10px] font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </div>

      {/* ===================== PROCREATE FLOATING POPOVERS (ZERO CANVAS DIMMING!) ===================== */}

      {/* 1. GALLERY / DOCUMENTS POPOVER */}
      {popover === 'gallery' && (
        <div
          data-testid="procreate-gallery-popover"
          onPointerDown={(e) => e.stopPropagation()}
          className={`${leftPopoverClass} rounded-2xl bg-[#1c1c1e]/96 backdrop-blur-2xl border border-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div>
              <div className="text-[15px] font-bold tracking-tight">Gallery</div>
              <div className="text-[11px] text-zinc-400 truncate max-w-[190px]">
                {docName} · {Math.round(zoom * 100)}%
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenNewDoc();
                }}
                className="px-2.5 py-1.5 rounded-xl bg-[#2e95ff] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> New
              </button>
              <button
                type="button"
                aria-label="Close Gallery"
                onClick={() => setPopover('none')}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2.5 overflow-y-auto">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFile();
                }}
                className="p-2.5 rounded-xl bg-white/[0.07] hover:bg-white/12 flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <FolderOpen className="w-4 h-4 text-[#2e95ff]" /> Import File
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onPlaceFileAsLayer();
                }}
                className="p-2.5 rounded-xl bg-white/[0.07] hover:bg-white/12 flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#2e95ff]" /> Photo Layer
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenCollab();
                }}
                className="p-2.5 rounded-xl bg-white/[0.07] hover:bg-white/12 flex items-center gap-2 text-xs font-medium cursor-pointer"
              >
                <Users className="w-4 h-4 text-emerald-400" />
                {workspaceMode === 'shared' ? `Room ${workspaceCode}` : 'Shared Room'}
              </button>
              {onSwitchToDesktopLayout && (
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onSwitchToDesktopLayout();
                  }}
                  className="p-2.5 rounded-xl bg-white/[0.07] hover:bg-white/12 flex items-center gap-2 text-xs font-medium cursor-pointer"
                >
                  <Monitor className="w-4 h-4 text-zinc-300" /> Desktop UI
                </button>
              )}
            </div>

            {docTabs.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="text-[10.5px] uppercase tracking-wider text-zinc-400 font-semibold px-1">
                  Open Canvases ({docTabs.length})
                </div>
                {docTabs.map((tab) => {
                  const active = tab.id === activeTabId;
                  return (
                    <div
                      key={tab.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${
                        active
                          ? 'bg-[#2e95ff]/20 border-[#2e95ff]/60 text-white'
                          : 'bg-white/[0.05] border-white/[0.06] text-zinc-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectDocTab?.(tab.id);
                          setPopover('none');
                        }}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-semibold truncate">{tab.name}</div>
                        <div className="text-[10px] text-zinc-400 font-mono-num">
                          {tab.width} × {tab.height}px
                        </div>
                      </button>
                      {docTabs.length > 1 && onCloseDocTab && (
                        <button
                          type="button"
                          aria-label={`Close ${tab.name}`}
                          onClick={() => onCloseDocTab(tab.id)}
                          className="p-1 rounded-lg text-zinc-400 hover:text-red-300 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2. ACTIONS POPOVER (1:1 Procreate 6-Tab Wrench Menu: Add · Canvas · Share · Video · Prefs · Help) */}
      {popover === 'actions' && (
        <div
          data-testid="procreate-actions-popover"
          onPointerDown={(e) => e.stopPropagation()}
          className={`${leftPopoverClass} rounded-2xl bg-[#1c1c1e]/96 backdrop-blur-2xl border border-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <span className="text-[15px] font-bold">Actions</span>
            <button
              type="button"
              aria-label="Close Actions"
              onClick={() => setPopover('none')}
              className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 6 Procreate Action Tabs */}
          <div className="grid grid-cols-6 border-b border-white/10 bg-black/20">
            {(
              [
                ['add', 'Add', Plus],
                ['canvas', 'Canvas', Sliders],
                ['share', 'Share', Download],
                ['video', 'Video', Play],
                ['prefs', 'Prefs', Settings],
                ['help', 'Help', HelpCircle],
              ] as Array<[ActionsTab, string, React.ComponentType<{ className?: string }>]>
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActionsTab(id)}
                className={`py-2 flex flex-col items-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                  actionsTab === id ? 'text-[#2e95ff] border-b-2 border-[#2e95ff]' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="p-2.5 space-y-1 overflow-y-auto text-[13px]">
            {actionsTab === 'add' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onPlaceFileAsLayer();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-3 text-left cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-[#2e95ff]" /> Insert a photo / file
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onAddTextLayer();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-3 text-left cursor-pointer"
                >
                  <TypeIcon className="w-4 h-4 text-[#2e95ff]" /> Add text
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onAddLayerGroup();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-3 text-left cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4 text-[#2e95ff]" /> Add layer group
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onOpenPatternFill?.();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-3 text-left cursor-pointer"
                >
                  <Grid className="w-4 h-4 text-[#2e95ff]" /> Pattern Fill
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onStampVisible();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-3 text-left cursor-pointer"
                >
                  <Stamp className="w-4 h-4 text-[#2e95ff]" /> Copy Canvas (Stamp Visible)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onOpenVectorTrace();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center gap-3 text-left cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#2e95ff]" /> Vectorize / Trace Image
                </button>
              </>
            )}

            {actionsTab === 'canvas' && (
              <div className="space-y-2 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onSelectTool('crop');
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>Crop & Resize</span>
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </button>
                <button
                  type="button"
                  onClick={onToggleViewFlip}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>Flip Canvas Horizontally</span>
                  <span className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${viewFlipX ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                    <span className="w-4 h-4 rounded-full bg-white" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onToggleGrayscaleProof}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>Value Proof (Grayscale)</span>
                  <span className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${grayscaleProof ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                    <span className="w-4 h-4 rounded-full bg-white" />
                  </span>
                </button>
                {onToggleReferenceWindow && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onToggleReferenceWindow();
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>Reference Companion</span>
                    <ChevronRight className="w-4 h-4 text-zinc-400" />
                  </button>
                )}
                {onOpenPaperModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onOpenPaperModal();
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>Paper Texture</span>
                    <span className="text-xs text-zinc-400">
                      {canvasPaper ? getCanvasPaperPreset(canvasPaper.presetId).name : 'Smooth'}
                    </span>
                  </button>
                )}
                {/* Drawing Guide: Symmetry & Perspective */}
                <div className="p-2.5 rounded-xl bg-white/[0.05] space-y-2">
                  <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">Drawing Guide · Symmetry</div>
                  <div className="grid grid-cols-3 gap-1">
                    {(['none', 'vertical', 'horizontal', 'quad', 'radial6', 'radial8'] as SymmetryMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => onChangeSymmetry(mode)}
                        className={`py-1.5 rounded-lg text-[11px] capitalize cursor-pointer ${
                          symmetry === mode ? 'bg-[#2e95ff] text-white font-semibold' : 'bg-white/[0.07] text-zinc-300'
                        }`}
                      >
                        {mode === 'none' ? 'Off' : mode === 'radial6' ? 'Radial 6' : mode === 'radial8' ? 'Radial 8' : mode}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Procreate Canvas Information Card */}
                <div className="p-2.5 rounded-xl bg-white/[0.05] space-y-1 text-[11px]">
                  <div className="text-[10.5px] font-semibold text-zinc-400 uppercase tracking-wider">Canvas Information</div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Dimensions</span>
                    <span className="font-mono-num text-white">{docWidth} × {docHeight} px</span>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>DPI / Color Profile</span>
                    <span className="font-mono-num text-white">{docDpi} DPI · sRGB</span>
                  </div>
                  <div className="flex justify-between text-zinc-300">
                    <span>Layers</span>
                    <span className="font-mono-num text-white">{layers.length} active</span>
                  </div>
                </div>
                {perspectiveGrid && onChangePerspectiveGrid && (
                  <div className="p-2.5 rounded-xl bg-white/[0.05] space-y-2">
                    <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">Perspective Guide</div>
                    <div className="grid grid-cols-4 gap-1">
                      {(['none', '1-point', '2-point', '3-point'] as PerspectiveGridMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onChangePerspectiveGrid({ mode: m })}
                          className={`py-1.5 rounded-lg text-[11px] cursor-pointer ${
                            perspectiveGrid.mode === m ? 'bg-[#2e95ff] text-white font-semibold' : 'bg-white/[0.07] text-zinc-300'
                          }`}
                        >
                          {m === 'none' ? 'Off' : m.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {onChangeCompositionGuide && (
                  <div className="p-2.5 rounded-xl bg-white/[0.05] space-y-2">
                    <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider">Composition Overlay</div>
                    <div className="grid grid-cols-2 gap-1">
                      {COMPOSITION_GUIDE_OPTIONS.slice(0, 4).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeCompositionGuide(opt.id)}
                          className={`py-1.5 px-2 rounded-lg text-[11px] truncate cursor-pointer ${
                            compositionGuide === opt.id ? 'bg-[#2e95ff] text-white font-semibold' : 'bg-white/[0.07] text-zinc-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onZoomFit();
                      onResetViewRotation?.();
                    }}
                    className="flex-1 py-2 rounded-xl bg-white/[0.07] hover:bg-white/12 text-xs font-medium cursor-pointer"
                  >
                    Fit Canvas
                  </button>
                  {onTrimTransparent && (
                    <button
                      type="button"
                      onClick={() => {
                        setPopover('none');
                        onTrimTransparent();
                      }}
                      className="flex-1 py-2 rounded-xl bg-white/[0.07] hover:bg-white/12 text-xs font-medium cursor-pointer"
                    >
                      Trim Edges
                    </button>
                  )}
                </div>
              </div>
            )}

            {actionsTab === 'share' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onQuickExportPng?.();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>PNG (Quick Save)</span>
                  <span className="text-xs text-zinc-400">Lossless</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onOpenExport();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>Export PSD / JPEG / WebP / SVG / PDF</span>
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </button>
                {onOpenWatermark && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onOpenWatermark();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>Watermark Export</span>
                    <ChevronRight className="w-4 h-4 text-zinc-400" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onOpenCollab();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>Share Live Collaborative Room</span>
                  <Users className="w-4 h-4 text-emerald-400" />
                </button>
              </>
            )}

            {actionsTab === 'video' && (
              <div className="p-1 space-y-2">
                {onOpenTimelapse && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onOpenTimelapse();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-[#2e95ff]/20 border border-[#2e95ff]/40 text-[#60b0ff] font-medium flex items-center justify-between cursor-pointer"
                  >
                    <span>Time-lapse Replay & Export</span>
                    <Play className="w-4 h-4" />
                  </button>
                )}
                {onToggleBeforeAfter && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onToggleBeforeAfter();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>Before / After Split Compare</span>
                    <span className="text-xs text-zinc-400">{beforeAfterSplit ? 'ON' : 'OFF'}</span>
                  </button>
                )}
                {onOpenActionsModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onOpenActionsModal();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>Action Macros & Batch</span>
                    <ChevronRight className="w-4 h-4 text-zinc-400" />
                  </button>
                )}
              </div>
            )}

            {actionsTab === 'prefs' && (
              <div className="p-1 space-y-2">
                <button
                  type="button"
                  onClick={() => setRightHanded((v) => !v)}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>Right-hand interface</span>
                  <span className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${rightHanded ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                    <span className="w-4 h-4 rounded-full bg-white" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    setFullScreenCanvas(true);
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Maximize2 className="w-3.5 h-3.5 text-[#2e95ff]" /> Full-Screen Canvas
                  </span>
                  <span className="text-[10.5px] text-zinc-400">4-Finger Tap</span>
                </button>

                {/* Apple Pencil Pro & Touch Mode Controls */}
                {onChangeTabletSettings && (
                  <div className="p-2.5 rounded-xl bg-white/[0.05] space-y-2 border border-white/[0.06]">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                        Apple Pencil
                      </span>
                      {liveStylusInfo?.pointerType === 'pen' && (
                        <span className="text-[10px] font-mono-num text-[#60b0ff]">
                          Tilt {Math.round(Math.hypot(liveStylusInfo.tiltX, liveStylusInfo.tiltY))}°
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid="procreate-apple-pencil-only-toggle"
                      onClick={() => onChangeTabletSettings({ applePencilOnly: !tabletSettings.applePencilOnly })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 flex items-center justify-between text-[12px] cursor-pointer"
                    >
                      <span>Apple Pencil Only (Touch Pans)</span>
                      <span className={`w-8 h-4 rounded-full transition-colors flex items-center px-0.5 ${tabletSettings.applePencilOnly ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                        <span className="w-3 h-3 rounded-full bg-white" />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTabletSettings({ tiltShading: tabletSettings.tiltShading === false })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 flex items-center justify-between text-[12px] cursor-pointer"
                    >
                      <span>Broad-Side Tilt Shading</span>
                      <span className={`w-8 h-4 rounded-full transition-colors flex items-center px-0.5 ${tabletSettings.tiltShading !== false ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                        <span className="w-3 h-3 rounded-full bg-white" />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeTabletSettings({ applePencilHover: tabletSettings.applePencilHover === false })}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 flex items-center justify-between text-[12px] cursor-pointer"
                    >
                      <span>Apple Pencil Hover Preview</span>
                      <span className={`w-8 h-4 rounded-full transition-colors flex items-center px-0.5 ${tabletSettings.applePencilHover !== false ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                        <span className="w-3 h-3 rounded-full bg-white" />
                      </span>
                    </button>
                    <div className="space-y-1">
                      <div className="text-[11px] text-zinc-400">Pressure Curve</div>
                      <div className="grid grid-cols-3 gap-1">
                        {(['soft', 'linear', 'firm'] as PressureCurve[]).map((curve) => (
                          <button
                            key={curve}
                            type="button"
                            onClick={() => onChangeTabletSettings({ pressureCurve: curve })}
                            className={`py-1 rounded-lg text-[11px] capitalize cursor-pointer ${
                              tabletSettings.pressureCurve === curve
                                ? 'bg-[#2e95ff] text-white font-semibold'
                                : 'bg-white/[0.07] text-zinc-300'
                            }`}
                          >
                            {curve}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] text-zinc-400">Double-Tap / Pro Squeeze</div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['eraser', 'Eraser'],
                            ['quickmenu', 'QuickMenu'],
                            ['eyedropper', 'Eyedrop'],
                            ['undo', 'Undo'],
                            ['last-tool', 'Last Tool'],
                            ['none', 'Off'],
                          ] as Array<[ApplePencilDoubleTapAction, string]>
                        ).map(([act, lbl]) => (
                          <button
                            key={act}
                            type="button"
                            onClick={() => onChangeTabletSettings({ applePencilDoubleTap: act })}
                            className={`py-1 rounded-lg text-[10.5px] cursor-pointer ${
                              (tabletSettings.applePencilDoubleTap ?? 'eraser') === act
                                ? 'bg-[#2e95ff] text-white font-semibold'
                                : 'bg-white/[0.07] text-zinc-300'
                            }`}
                          >
                            {lbl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {onToggleQuickShape && (
                  <button
                    type="button"
                    onClick={onToggleQuickShape}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>QuickShape (Hold to snap)</span>
                    <span className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${quickShapeEnabled ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                      <span className="w-4 h-4 rounded-full bg-white" />
                    </span>
                  </button>
                )}
                {onToggleTwoFingerUndo && (
                  <button
                    type="button"
                    onClick={onToggleTwoFingerUndo}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>2-Finger Tap Undo</span>
                    <span className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${twoFingerUndo ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                      <span className="w-4 h-4 rounded-full bg-white" />
                    </span>
                  </button>
                )}
                {onToggleThreeFingerRedo && (
                  <button
                    type="button"
                    onClick={onToggleThreeFingerRedo}
                    className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>3-Finger Tap Redo</span>
                    <span className={`w-9 h-5 rounded-full transition-colors flex items-center px-0.5 ${threeFingerRedo ? 'bg-[#2e95ff] justify-end' : 'bg-white/20 justify-start'}`}>
                      <span className="w-4 h-4 rounded-full bg-white" />
                    </span>
                  </button>
                )}
                {onChangeColorDropThreshold && (
                  <label className="block px-3 py-2 rounded-xl bg-white/[0.06] space-y-1">
                    <div className="flex justify-between text-[11.5px]">
                      <span>ColorDrop Threshold</span>
                      <span className="font-mono-num text-[#2e95ff]">{colorDropThreshold}%</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={colorDropThreshold}
                      onChange={(e) => onChangeColorDropThreshold(Number(e.target.value))}
                      className="w-full ps-slider"
                    />
                  </label>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onChangeStudioSettings({
                      mobilePerformanceMode:
                        studioSettings.mobilePerformanceMode === 'adaptive'
                          ? 'high'
                          : studioSettings.mobilePerformanceMode === 'high'
                            ? 'battery'
                            : 'adaptive',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>Touch Engine</span>
                  <span className="text-xs text-[#2e95ff] font-medium capitalize">
                    {studioSettings.mobilePerformanceMode}
                  </span>
                </button>
                {onOpenMcpSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onOpenMcpSettings();
                    }}
                    className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                  >
                    <span>MCP Server Settings</span>
                    <span className={`text-xs font-medium ${mcpEnabled ? 'text-emerald-400' : 'text-zinc-400'}`}>
                      {mcpEnabled ? 'Enabled' : 'Off'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onOpenPreferences();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>All Studio Preferences</span>
                  <ChevronRight className="w-4 h-4 text-zinc-400" />
                </button>
              </div>
            )}

            {actionsTab === 'help' && (
              <div className="p-2 space-y-2 text-xs text-zinc-300 leading-relaxed">
                <div className="font-semibold text-white">Procreate Touch &amp; Apple Pencil Gestures</div>
                <ul className="space-y-1.5 text-zinc-400">
                  <li>• <strong className="text-zinc-200">2-finger pinch &amp; twist</strong> — Zoom, pan, and rotate canvas</li>
                  <li>• <strong className="text-zinc-200">2-finger tap / 3-finger tap</strong> — Instant Undo / Redo</li>
                  <li>• <strong className="text-zinc-200">3-finger swipe down</strong> — Copy &amp; Paste floating menu</li>
                  <li>• <strong className="text-zinc-200">3-finger scrub</strong> — Clear active layer quickly</li>
                  <li>• <strong className="text-zinc-200">4-finger tap</strong> — Toggle Full-Screen canvas</li>
                  <li>• <strong className="text-zinc-200">Touch &amp; hold canvas</strong> — Live Two-Tone Eyedropper loupe</li>
                  <li>• <strong className="text-zinc-200">Drag Color Circle</strong> — ColorDrop flood fill directly on canvas</li>
                  <li>• <strong className="text-zinc-200">Apple Pencil Pro</strong> — Pressure, tilt shading, hover outline &amp; double-tap</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. ADJUSTMENTS & FILTERS POPOVER (1:1 Procreate Wand Menu) */}
      {popover === 'adjustments' && (
        <div
          data-testid="procreate-adjustments-popover"
          onPointerDown={(e) => e.stopPropagation()}
          className={`${leftPopoverClass} rounded-2xl bg-[#1c1c1e]/96 backdrop-blur-2xl border border-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <span className="text-[15px] font-bold">Adjustments</span>
            <button
              type="button"
              aria-label="Close Adjustments"
              onClick={() => setPopover('none')}
              className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-1.5 overflow-y-auto divide-y divide-white/[0.06] text-[13px]">
            <div className="py-1 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('hue-saturation');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Hue, Saturation, Brightness</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('color-balance');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Color Balance</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenCurves();
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Curves</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenCameraRaw();
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Camera Raw Studio</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onAddAdjustmentLayer('gradient-map');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Gradient Map (Live Layer)</span>
                <Plus className="w-4 h-4 text-[#2e95ff]" />
              </button>
            </div>

            <div className="py-1 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('gaussian-blur');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Gaussian Blur</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('motion-blur');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Motion Blur</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('radial-blur');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Perspective Blur</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('sharpen');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Sharpen</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('noise');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Noise</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('bloom');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Bloom</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('glitch');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Glitch</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('halftone');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Halftone</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenFilter('chromatic-aberration');
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span>Chromatic Aberration</span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
            </div>

            <div className="py-1 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenLiquify();
                }}
                className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Waves className="w-4 h-4 text-[#2e95ff]" /> Liquify
                </span>
                <ChevronRight className="w-4 h-4 text-zinc-500" />
              </button>
              {onOpenFilterGallery && (
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onOpenFilterGallery();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#2e95ff]" /> Visual Filter Gallery
                  </span>
                  <ChevronRight className="w-4 h-4 text-zinc-500" />
                </button>
              )}
              {onRunFrequencySeparation && (
                <button
                  type="button"
                  onClick={() => {
                    setPopover('none');
                    onRunFrequencySeparation();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
                >
                  <span>Frequency Separation</span>
                  <ChevronRight className="w-4 h-4 text-zinc-500" />
                </button>
              )}
              {onQuickProFilter && (
                <div className="grid grid-cols-2 gap-1.5 px-2 pt-2 pb-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onQuickProFilter('auto-tone');
                    }}
                    className="py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 text-xs cursor-pointer"
                  >
                    Auto Tone
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPopover('none');
                      onQuickProFilter('auto-color');
                    }}
                    className="py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 text-xs cursor-pointer"
                  >
                    Auto Color
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. BRUSH LIBRARY POPOVER (1:1 Procreate 2-Column Sets + Live Stroke Previews) */}
      {popover === 'brushes' && (
        <div
          data-testid="procreate-brush-library"
          onPointerDown={(e) => e.stopPropagation()}
          className={`${brushPopoverClass} rounded-2xl bg-[#1c1c1e]/96 backdrop-blur-2xl border border-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <span className="text-[15px] font-bold">
              {activeTool === 'smudge'
                ? 'Smudge Library'
                : activeTool === 'eraser'
                  ? 'Eraser Library'
                  : 'Brush Library'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenBrushStudio();
                }}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#2e95ff] text-xs font-medium cursor-pointer transition-colors"
              >
                Brush Studio
              </button>
              <button
                type="button"
                aria-label="Close Brush Library"
                onClick={() => setPopover('none')}
                className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className={`flex ${isPhone ? 'flex-col' : 'flex-row'} min-h-0 flex-1 overflow-hidden`}>
            {/* Brush Sets column / pill rail */}
            <div
              className={
                isPhone
                  ? 'flex items-center gap-1 px-2 py-2 border-b border-white/10 overflow-x-auto shrink-0'
                  : 'w-[138px] border-r border-white/10 py-1.5 px-1.5 overflow-y-auto space-y-0.5 bg-black/20 shrink-0'
              }
            >
              {BRUSH_SETS.map((set) => (
                <button
                  key={set.id}
                  type="button"
                  onClick={() => setBrushSet(set.id)}
                  className={`${
                    isPhone ? 'px-2.5 py-1 rounded-lg whitespace-nowrap text-[11px]' : 'w-full px-2.5 py-2 rounded-xl text-left text-[12px]'
                  } font-medium cursor-pointer transition-colors ${
                    brushSet === set.id
                      ? 'bg-[#2e95ff] text-white'
                      : 'text-zinc-300 hover:bg-white/[0.08]'
                  }`}
                >
                  {set.label}
                </button>
              ))}
            </div>

            {/* Brush Stroke Previews List */}
            <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
              {visibleBrushes.length === 0 ? (
                <div className="text-center py-8 text-xs text-zinc-400">
                  No custom brushes imported yet.
                </div>
              ) : (
                visibleBrushes.map((preset) => {
                  const isActive = brush.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        const next = createDefaultBrushSettings(preset.settings);
                        onChangeBrush({
                          ...next,
                          presetId: preset.id,
                        });
                        if (activeTool !== 'brush' && activeTool !== 'smudge' && activeTool !== 'eraser') {
                          onSelectTool('brush');
                        }
                      }}
                      className={`w-full px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#2e95ff] border-[#60b0ff] text-white'
                          : 'bg-white/[0.05] border-white/[0.06] hover:bg-white/10 text-zinc-100'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[12px] font-semibold truncate">{preset.name}</span>
                        <span className={`text-[10px] font-mono-num ${isActive ? 'text-white/85' : 'text-zinc-400'}`}>
                          {preset.settings.size ?? 24}px
                        </span>
                      </div>
                      <BrushStrokeThumb preset={preset} active={isActive} />
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Procreate Stabilization: StreamLine + Motion Filtering */}
          <div className="px-3.5 py-2 border-t border-white/10 bg-black/25 space-y-1.5 text-[11px]">
            <label className="flex items-center gap-2">
              <span className="text-zinc-400 w-24 shrink-0">StreamLine</span>
              <input
                type="range"
                min={0}
                max={100}
                value={brush.streamline ?? brush.smoothing}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  onChangeBrush({ streamline: v, smoothing: Math.min(95, v) });
                }}
                className="flex-1 ps-slider"
              />
              <span className="font-mono-num w-8 text-right">{brush.streamline ?? brush.smoothing}%</span>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-zinc-400 w-24 shrink-0">Motion Filter</span>
              <input
                type="range"
                min={0}
                max={100}
                value={brush.motionFiltering ?? 0}
                onChange={(e) => onChangeBrush({ motionFiltering: Number(e.target.value) })}
                className="flex-1 ps-slider"
              />
              <span className="font-mono-num w-8 text-right">{brush.motionFiltering ?? 0}%</span>
            </label>
          </div>
        </div>
      )}

      {/* 5. PROCREATE LAYERS POPOVER (with Inline Blend/Opacity Drawer + Shared User Cycling & Hide All per User!) */}
      {popover === 'layers' && (
        <div
          data-testid="procreate-layers-popover"
          onPointerDown={(e) => e.stopPropagation()}
          className={`${rightPopoverClass} rounded-2xl bg-[#1c1c1e]/96 backdrop-blur-2xl border border-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden`}
        >
          {/* Procreate Layers Header */}
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <span className="text-[15px] font-bold">Layers</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="More layer types"
                title="Add Text, Photo, Group, or Adjustment Layer"
                onClick={() => setShowAddLayerMenu((v) => !v)}
                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                  showAddLayerMenu ? 'bg-[#2e95ff] text-white' : 'text-zinc-300 hover:bg-white/10'
                }`}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="procreate-add-layer-btn"
                aria-label="Add new layer"
                title="New Layer"
                onClick={onAddLayer}
                className="p-1.5 rounded-lg text-zinc-100 hover:bg-white/10 active:bg-[#2e95ff] cursor-pointer"
              >
                <Plus className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Expandable Quick Add Menu (Photo / Text / Group / Shared / Adjustment) */}
          {showAddLayerMenu && (
            <div className="px-3 py-2 border-b border-white/10 bg-black/30 grid grid-cols-2 gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setShowAddLayerMenu(false);
                  setPopover('none');
                  onPlaceFileAsLayer();
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 flex items-center gap-1.5 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#2e95ff]" /> Photo Layer
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddLayerMenu(false);
                  setPopover('none');
                  onAddTextLayer();
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 flex items-center gap-1.5 cursor-pointer"
              >
                <TypeIcon className="w-3.5 h-3.5 text-[#2e95ff]" /> Text Layer
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddLayerMenu(false);
                  onAddLayerGroup();
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 flex items-center gap-1.5 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5 text-amber-400" /> Group
              </button>
              {workspaceMode === 'shared' && onAddSharedLayer ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowAddLayerMenu(false);
                    onAddSharedLayer();
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 flex items-center gap-1.5 cursor-pointer"
                >
                  <Users className="w-3.5 h-3.5 text-emerald-400" /> Shared Layer
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setShowAddLayerMenu(false);
                    onAddAdjustmentLayer(ALL_ADJUSTMENT_KINDS[0]);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 flex items-center gap-1.5 cursor-pointer"
                >
                  <Contrast className="w-3.5 h-3.5 text-[#2e95ff]" /> Adjustment
                </button>
              )}
            </div>
          )}

          {/* SHARED WORKSPACE: Per-User Layer Cycling + One-Tap Hide All Layers per Individual User */}
          {workspaceMode === 'shared' && sharedLayerOwners.length > 0 && (
            <div
              data-testid="mobile-shared-user-layers-bar"
              className="px-3 py-2 border-b border-white/10 bg-black/25 space-y-1.5 shrink-0"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-emerald-400" /> User Layers
                </span>
                <div className="flex items-center gap-1">
                  {onCycleOwnerLayers && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous user's layer"
                        onClick={() => onCycleOwnerLayers('prev')}
                        className="w-6 h-6 rounded-lg bg-white/10 hover:bg-[#2e95ff] flex items-center justify-center cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next user's layer"
                        onClick={() => onCycleOwnerLayers('next')}
                        className="w-6 h-6 rounded-lg bg-white/10 hover:bg-[#2e95ff] flex items-center justify-center cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  {ownerFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setOwnerFilter('all')}
                      className="px-2 py-0.5 rounded-lg bg-[#2e95ff] text-white text-[10px] font-semibold cursor-pointer"
                    >
                      All
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1 max-h-28 overflow-y-auto">
                {sharedLayerOwners.map((owner) => {
                  const isFiltered = ownerFilter === owner.id;
                  return (
                    <div
                      key={owner.id}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border ${
                        isFiltered
                          ? 'bg-[#2e95ff]/20 border-[#2e95ff]/60'
                          : 'bg-white/[0.05] border-white/[0.06]'
                      } ${owner.hidden ? 'opacity-55' : ''}`}
                    >
                      <button
                        type="button"
                        onClick={() => onCycleOwnerLayers?.(owner.id)}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: owner.color }}
                        />
                        <span className="text-xs font-medium truncate">
                          {owner.name}
                          {owner.isSelf ? ' (You)' : ''}
                        </span>
                        <span className="text-[10px] font-mono-num text-zinc-400">({owner.layerCount})</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOwnerFilter(isFiltered ? 'all' : owner.id)}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] cursor-pointer ${
                          isFiltered ? 'bg-[#2e95ff] text-white' : 'bg-white/10 text-zinc-300'
                        }`}
                      >
                        {isFiltered ? 'Solo' : 'Filter'}
                      </button>
                      {onToggleHideOwnerLayers && (
                        <button
                          type="button"
                          data-testid={`mobile-toggle-owner-visibility-${owner.id}`}
                          aria-label={`${owner.hidden ? 'Show' : 'Hide'} all layers from ${owner.name}`}
                          onClick={() => onToggleHideOwnerLayers(owner.id)}
                          className={`px-2 py-1 rounded-lg flex items-center gap-1 text-[10px] font-semibold cursor-pointer ${
                            owner.hidden
                              ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                              : 'bg-white/10 text-zinc-200 hover:bg-white/15'
                          }`}
                        >
                          {owner.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{owner.hidden ? 'Hidden' : 'Hide'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PROCREATE LAYER CARDS LIST */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {visibleLayers.map((layer, idx) => {
              const isActive = layer.id === activeLayerId;
              const isBlendExpanded = expandedBlendLayerId === layer.id;
              const isOptionsOpen = layerOptionsId === layer.id;
              const isRenaming = renamingId === layer.id;
              const ownerKey = layer.ownerId || '__shared__';
              const isHiddenByOwner = workspaceMode === 'shared' && hiddenOwnerSet.has(ownerKey);

              return (
                <div key={layer.id} className="space-y-1">
                  <div
                    className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-[#2e95ff] border-[#60b0ff] text-white'
                        : 'bg-[#2c2c2e]/90 border-white/[0.06] text-zinc-100 hover:bg-[#363638]'
                    } ${isHiddenByOwner ? 'opacity-45' : ''}`}
                    style={{
                      borderLeftWidth: workspaceMode === 'shared' && layer.ownerColor ? 4 : undefined,
                      borderLeftColor: workspaceMode === 'shared' && layer.ownerColor ? layer.ownerColor : undefined,
                    }}
                  >
                    {/* Layer Thumbnail */}
                    <button
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          setLayerOptionsId((cur) => (cur === layer.id ? null : layer.id));
                        } else {
                          onSelectLayer(layer.id);
                          setLayerOptionsId(null);
                        }
                      }}
                      className="w-[44px] h-[34px] rounded-lg overflow-hidden border border-black/30 ps-checkerboard flex items-center justify-center shrink-0 cursor-pointer relative"
                    >
                      {layer.thumbnail ? (
                        <img src={layer.thumbnail} alt="" className="w-full h-full object-contain" />
                      ) : layer.type === 'text' ? (
                        <TypeIcon className="w-4 h-4 text-zinc-800" />
                      ) : layer.type === 'adjustment' ? (
                        <Contrast className="w-4 h-4 text-[#2e95ff]" />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-zinc-500" />
                      )}
                      {layer.clippingMask && (
                        <CornerDownRight className="w-3 h-3 text-[#2e95ff] absolute top-0.5 left-0.5" />
                      )}
                    </button>

                    {/* Layer Title & Badges */}
                    <button
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          setLayerOptionsId((cur) => (cur === layer.id ? null : layer.id));
                        } else {
                          onSelectLayer(layer.id);
                          setLayerOptionsId(null);
                        }
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renamingVal}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenamingVal(e.target.value)}
                          onBlur={() => {
                            if (renamingVal.trim()) onUpdateLayer(layer.id, { name: renamingVal.trim() });
                            setRenamingId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (renamingVal.trim()) onUpdateLayer(layer.id, { name: renamingVal.trim() });
                              setRenamingId(null);
                            } else if (e.key === 'Escape') {
                              setRenamingId(null);
                            }
                          }}
                          className="w-full px-1.5 py-0.5 rounded bg-black/40 text-white text-xs outline-none"
                        />
                      ) : (
                        <div className="text-[13px] font-semibold truncate">{layer.name}</div>
                      )}
                      <div className={`text-[10.5px] flex items-center gap-1.5 flex-wrap ${isActive ? 'text-white/80' : 'text-zinc-400'}`}>
                        {workspaceMode === 'shared' && (
                          <span className="font-medium">
                            {layer.ownerId
                              ? layer.ownerId === currentUserId
                                ? 'You'
                                : layer.ownerName || 'User'
                              : 'Shared'}
                          </span>
                        )}
                        {layer.isReference && <span className="font-semibold text-amber-300">Reference</span>}
                        {layer.drawingAssisted && <span className="font-semibold text-sky-300">Assisted</span>}
                        {layer.alphaLock && <span>Alpha Lock</span>}
                        {layer.maskEnabled && <span>Mask</span>}
                        {layer.locked && <Lock className="w-3 h-3" />}
                        {layer.opacity < 100 && <span className="font-mono-num">{layer.opacity}%</span>}
                      </div>
                    </button>

                    {/* Procreate Blend Mode Letter Button (N, M, S, O...) — opens inline opacity & blend mode drawer! */}
                    <button
                      type="button"
                      aria-label={`Blend mode and opacity for ${layer.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectLayer(layer.id);
                        setExpandedBlendLayerId((cur) => (cur === layer.id ? null : layer.id));
                      }}
                      className={`px-2 py-1 rounded-lg text-[12px] font-bold flex items-center gap-0.5 cursor-pointer shrink-0 ${
                        isBlendExpanded
                          ? 'bg-white text-[#1c1c1e]'
                          : isActive
                            ? 'bg-white/20 text-white'
                            : 'text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      <span>{blendModeCode(layer.blendMode)}</span>
                      <ChevronDown className={`w-3 h-3 transition-transform ${isBlendExpanded ? 'rotate-180' : ''}`} />
                    </button>

                    {/* Iconic Procreate Right-Side Visibility Checkbox */}
                    <button
                      type="button"
                      aria-label={`${layer.visible ? 'Hide' : 'Show'} ${layer.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateLayer(layer.id, { visible: !layer.visible });
                      }}
                      className={`w-[22px] h-[22px] rounded-[6px] border-2 flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                        layer.visible
                          ? isActive
                            ? 'bg-white border-white text-[#2e95ff]'
                            : 'bg-zinc-200 border-zinc-200 text-[#1c1c1e]'
                          : isActive
                            ? 'border-white/55 bg-transparent'
                            : 'border-zinc-500 bg-transparent'
                      }`}
                    >
                      {layer.visible && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                    </button>
                  </div>

                  {/* Procreate Inline Blend Mode & Opacity Drawer */}
                  {isBlendExpanded && (
                    <div className="px-3 py-2.5 rounded-xl bg-[#242426] border border-white/10 space-y-2.5">
                      <label className="block space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-400 font-medium">Opacity</span>
                          <span className="font-mono-num text-white font-semibold">{layer.opacity}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={layer.opacity}
                          onChange={(e) => onUpdateLayer(layer.id, { opacity: Number(e.target.value) })}
                          className="w-full ps-slider"
                        />
                      </label>
                      <div className="grid grid-cols-3 gap-1 max-h-32 overflow-y-auto">
                        {BLEND_MODE_OPTIONS.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => onUpdateLayer(layer.id, { blendMode: m.value })}
                            className={`px-2 py-1.5 rounded-lg text-[11px] truncate cursor-pointer ${
                              layer.blendMode === m.value
                                ? 'bg-[#2e95ff] text-white font-semibold'
                                : 'bg-white/[0.06] text-zinc-300 hover:bg-white/12'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Procreate Tap-Layer Options Sheet */}
                  {isOptionsOpen && (
                    <div className="p-2 rounded-xl bg-[#242426] border border-white/10 grid grid-cols-3 gap-1 text-[11px]">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(layer.id);
                          setRenamingVal(layer.name);
                          setLayerOptionsId(null);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 cursor-pointer"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateLayer(layer.id, { alphaLock: !layer.alphaLock })}
                        className={`px-2 py-1.5 rounded-lg cursor-pointer ${
                          layer.alphaLock ? 'bg-[#2e95ff] text-white font-semibold' : 'bg-white/[0.07] hover:bg-white/12'
                        }`}
                      >
                        Alpha Lock
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddOrToggleLayerMask(layer.id)}
                        className={`px-2 py-1.5 rounded-lg cursor-pointer ${
                          layer.maskEnabled ? 'bg-[#2e95ff] text-white font-semibold' : 'bg-white/[0.07] hover:bg-white/12'
                        }`}
                      >
                        Mask
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateLayer(layer.id, { clippingMask: !layer.clippingMask })}
                        className={`px-2 py-1.5 rounded-lg cursor-pointer ${
                          layer.clippingMask ? 'bg-[#2e95ff] text-white font-semibold' : 'bg-white/[0.07] hover:bg-white/12'
                        }`}
                      >
                        Clipping
                      </button>
                      <button
                        type="button"
                        title="Use this layer's outlines as ColorDrop boundary reference"
                        onClick={() => onUpdateLayer(layer.id, { isReference: !layer.isReference })}
                        className={`px-2 py-1.5 rounded-lg cursor-pointer ${
                          layer.isReference ? 'bg-amber-500 text-black font-semibold' : 'bg-white/[0.07] hover:bg-white/12'
                        }`}
                      >
                        Reference
                      </button>
                      <button
                        type="button"
                        title="Snap brush strokes to active Symmetry / Drawing Guides"
                        onClick={() => onUpdateLayer(layer.id, { drawingAssisted: !layer.drawingAssisted })}
                        className={`px-2 py-1.5 rounded-lg cursor-pointer ${
                          layer.drawingAssisted ? 'bg-[#2e95ff] text-white font-semibold' : 'bg-white/[0.07] hover:bg-white/12'
                        }`}
                      >
                        Assist
                      </button>
                      {onSelectLayerContents && (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLayerContents(layer.id);
                            setLayerOptionsId(null);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 cursor-pointer"
                        >
                          Select
                        </button>
                      )}
                      {onFillLayer && (
                        <button
                          type="button"
                          onClick={() => {
                            onFillLayer(layer.id);
                            setLayerOptionsId(null);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 cursor-pointer"
                        >
                          Fill Layer
                        </button>
                      )}
                      {onInvertLayer && (
                        <button
                          type="button"
                          onClick={() => {
                            onInvertLayer(layer.id);
                            setLayerOptionsId(null);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 cursor-pointer"
                        >
                          Invert
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked })}
                        className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        {layer.locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                        {layer.locked ? 'Unlock' : 'Lock'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onDuplicateLayer();
                          setLayerOptionsId(null);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> Dup
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onMergeDown();
                          setLayerOptionsId(null);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Merge className="w-3 h-3" /> Merge
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClearLayer();
                          setLayerOptionsId(null);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 cursor-pointer"
                      >
                        Clear
                      </button>
                      {onOpenLayerStyles && (
                        <button
                          type="button"
                          onClick={() => {
                            setPopover('none');
                            onOpenLayerStyles(layer.id);
                          }}
                          className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 text-[#60b0ff] font-medium cursor-pointer"
                        >
                          Layer FX
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveLayerOrder(layer.id, 'up')}
                        className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 disabled:opacity-30 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" /> Up
                      </button>
                      <button
                        type="button"
                        disabled={idx === visibleLayers.length - 1}
                        onClick={() => onMoveLayerOrder(layer.id, 'down')}
                        className="px-2 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 disabled:opacity-30 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" /> Down
                      </button>
                      <button
                        type="button"
                        disabled={layers.length <= 1}
                        onClick={() => {
                          onDeleteLayer(layer.id);
                          setLayerOptionsId(null);
                        }}
                        className="px-2 py-1.5 rounded-lg bg-red-500/20 text-red-300 hover:bg-red-500/30 disabled:opacity-30 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Authentic Procreate Pinned Background Color Row */}
            {onToggleCanvasBgVisible && (
              <div className="mt-2 flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-[#242426] border border-white/[0.08]">
                <label className="relative w-[44px] h-[30px] rounded-lg overflow-hidden border border-white/25 cursor-pointer shrink-0 ps-checkerboard">
                  {canvasBgVisible && (
                    <span className="block w-full h-full" style={{ backgroundColor: canvasBgColor }} />
                  )}
                  <input
                    type="color"
                    aria-label="Canvas Background Color"
                    value={canvasBgColor}
                    onChange={(e) => onChangeCanvasBgColor?.(e.target.value)}
                    className="sr-only"
                  />
                </label>
                <div className="flex-1 min-w-0">
                  <div className="text-[12.5px] font-semibold text-zinc-100">Background color</div>
                  <div className="text-[10px] text-zinc-400">
                    {canvasBgVisible ? canvasBgColor.toUpperCase() : 'Transparent PNG'}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={canvasBgVisible ? 'Hide Background Color (Transparent)' : 'Show Background Color'}
                  onClick={onToggleCanvasBgVisible}
                  className={`w-[22px] h-[22px] rounded-[6px] border-2 flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                    canvasBgVisible
                      ? 'bg-zinc-200 border-zinc-200 text-[#1c1c1e]'
                      : 'border-zinc-500 bg-transparent'
                  }`}
                >
                  {canvasBgVisible && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </button>
              </div>
            )}
          </div>

          {/* Procreate Bottom Quick Actions (Flatten / Cutout) */}
          <div className="px-3 py-2 border-t border-white/10 bg-black/25 flex items-center justify-between gap-1.5 text-[11px]">
            {onSelectSubject && (
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onSelectSubject();
                }}
                className="flex-1 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 cursor-pointer"
              >
                Select Subject
              </button>
            )}
            {onRemoveBackground && (
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onRemoveBackground();
                }}
                className="flex-1 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 cursor-pointer"
              >
                Remove BG
              </button>
            )}
            {onFlattenImage && (
              <button
                type="button"
                onClick={() => {
                  onFlattenImage();
                  setPopover('none');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/12 cursor-pointer"
              >
                Flatten
              </button>
            )}
          </div>
        </div>
      )}

      {/* 6. PROCREATE COLOR POPOVER (1:1 Disc · Classic · Harmony · Value · Palettes) */}
      {popover === 'color' && (
        <div
          data-testid="procreate-color-popover"
          onPointerDown={(e) => e.stopPropagation()}
          className={`${rightPopoverClass} rounded-2xl bg-[#1c1c1e]/96 backdrop-blur-2xl border border-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden`}
        >
          {/* Procreate Color Header with Split Previous | Current Pill + Detach Pin */}
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <span className="text-[15px] font-bold">Colors</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title={colorDetached ? 'Auto-hide when painting' : 'Pin Color Companion open while painting'}
                onClick={() => setColorDetached((v) => !v)}
                className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                  colorDetached ? 'bg-[#2e95ff] text-white' : 'text-zinc-400 hover:text-white hover:bg-white/10'
                }`}
              >
                {colorDetached ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                title="Tap to swap Current and Previous color"
                onClick={onSwapColors}
                className="flex items-center h-7 w-20 rounded-full overflow-hidden border border-white/20 shadow-inner cursor-pointer"
              >
                <span className="flex-1 h-full" style={{ backgroundColor: bgColor }} />
                <span className="flex-1 h-full" style={{ backgroundColor: fgColor }} />
              </button>
              <button
                type="button"
                aria-label="Close Colors"
                onClick={() => {
                  setColorDetached(false);
                  setPopover('none');
                }}
                className="p-1 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-3 overflow-y-auto space-y-3">
            {colorTab === 'disc' && (
              <div className="flex flex-col items-center gap-2">
                <ArtistColorWheel
                  color={fgColor}
                  mode={colorWheelMode}
                  onChange={selectColor}
                  onChangeMode={onChangeColorWheelMode}
                  size={isPhone ? 210 : 232}
                />
                <div className="w-full space-y-1">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">History</div>
                  <div className="grid grid-cols-10 gap-1">
                    {recentColors.slice(0, 10).map((c, idx) => (
                      <button
                        key={`${c}-${idx}`}
                        type="button"
                        onClick={() => selectColor(c)}
                        className="aspect-square rounded-md border border-white/15 cursor-pointer"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {colorTab === 'classic' && (
              <div className="space-y-3">
                <div className="h-24 rounded-xl border border-white/15 shadow-inner" style={{ backgroundColor: fgColor }} />
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Hue</span>
                    <span className="font-mono-num text-white">{hsb.h}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={hsb.h}
                    onChange={(e) => {
                      const nextRgb = hsbToRgb(Number(e.target.value), hsb.s, hsb.b);
                      selectColor(rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b));
                    }}
                    className="w-full h-3 rounded-full appearance-none cursor-pointer"
                    style={{
                      background:
                        'linear-gradient(to right, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
                    }}
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Saturation</span>
                    <span className="font-mono-num text-white">{hsb.s}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={hsb.s}
                    onChange={(e) => {
                      const nextRgb = hsbToRgb(hsb.h, Number(e.target.value), hsb.b);
                      selectColor(rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b));
                    }}
                    className="w-full ps-slider"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-zinc-400">
                    <span>Brightness</span>
                    <span className="font-mono-num text-white">{hsb.b}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={hsb.b}
                    onChange={(e) => {
                      const nextRgb = hsbToRgb(hsb.h, hsb.s, Number(e.target.value));
                      selectColor(rgbToHex(nextRgb.r, nextRgb.g, nextRgb.b));
                    }}
                    className="w-full ps-slider"
                  />
                </label>
              </div>
            )}

            {colorTab === 'harmony' && (
              <div className="space-y-3">
                {(
                  [
                    ['Complementary', [fgColor, harmonies.complementary]],
                    ['Analogous', harmonies.analogous],
                    ['Triadic', harmonies.triadic],
                  ] as Array<[string, string[]]>
                ).map(([title, list]) => (
                  <div key={title} className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-zinc-400">{title}</div>
                    <div className="grid grid-cols-3 gap-2">
                      {list.map((hex, i) => (
                        <button
                          key={`${title}-${hex}-${i}`}
                          type="button"
                          onClick={() => selectColor(hex)}
                          className="h-12 rounded-xl border border-white/15 flex items-end p-1.5 cursor-pointer"
                          style={{ backgroundColor: hex }}
                        >
                          <span className="text-[9.5px] font-mono-num px-1 rounded bg-black/55 text-white uppercase">
                            {hex}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {colorTab === 'value' && (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 bg-white/[0.06] rounded-xl px-3 py-2">
                  <span className="text-zinc-400">Hexadecimal</span>
                  <input
                    type="text"
                    value={fgColor.toUpperCase()}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      if (/^#[0-9A-F]{6}$/i.test(val)) selectColor(val);
                    }}
                    className="w-24 text-right font-mono-num bg-black/30 rounded-lg px-2 py-1 text-white outline-none"
                  />
                </div>
                {(
                  [
                    ['R', rgb.r, (v: number) => selectColor(rgbToHex(v, rgb.g, rgb.b))],
                    ['G', rgb.g, (v: number) => selectColor(rgbToHex(rgb.r, v, rgb.b))],
                    ['B', rgb.b, (v: number) => selectColor(rgbToHex(rgb.r, rgb.g, v))],
                  ] as Array<[string, number, (v: number) => void]>
                ).map(([ch, val, onCh]) => (
                  <label key={ch} className="flex items-center gap-2.5">
                    <span className="w-4 font-mono-num text-zinc-400">{ch}</span>
                    <input
                      type="range"
                      min={0}
                      max={255}
                      value={val}
                      onChange={(e) => onCh(Number(e.target.value))}
                      className="flex-1 ps-slider"
                    />
                    <span className="w-8 text-right font-mono-num">{val}</span>
                  </label>
                ))}
              </div>
            )}

            {colorTab === 'palettes' && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-zinc-400">Studio Default Palette</div>
                <div className="grid grid-cols-8 gap-1.5">
                  {PHOTOSHOP_SWATCHES.slice(0, 48).map((hex, i) => (
                    <button
                      key={`${hex}-${i}`}
                      type="button"
                      onClick={() => selectColor(hex)}
                      className={`aspect-square rounded-lg border cursor-pointer ${
                        fgColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-white ring-2 ring-[#2e95ff]'
                          : 'border-white/15'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 1:1 Procreate 5-Tab Bottom Color Bar */}
          <div className="grid grid-cols-5 border-t border-white/10 bg-black/25 text-[10.5px] font-medium">
            {(
              [
                ['disc', 'Disc'],
                ['classic', 'Classic'],
                ['harmony', 'Harmony'],
                ['value', 'Value'],
                ['palettes', 'Palettes'],
              ] as Array<[ColorTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setColorTab(id)}
                className={`py-2.5 cursor-pointer transition-colors ${
                  colorTab === id ? 'text-[#2e95ff] font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 7. PROCREATE QUICKMENU & ALL TOOLS POPOVER (Opened from Sidebar □ Modify Button) */}
      {popover === 'quickmenu' && (
        <div
          data-testid="procreate-quickmenu"
          onPointerDown={(e) => e.stopPropagation()}
          className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-40 w-[310px] max-w-[92vw] max-h-[75dvh] rounded-2xl bg-[#1c1c1e]/95 backdrop-blur-2xl border border-white/14 shadow-[0_24px_70px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden"
        >
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <span className="text-sm font-bold">{showAllToolsDrawer ? 'All Studio Tools' : 'QuickMenu'}</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAllToolsDrawer((v) => !v)}
                className="px-2 py-1 rounded-lg bg-white/10 text-[11px] font-medium text-[#60b0ff] cursor-pointer"
              >
                {showAllToolsDrawer ? 'QuickMenu' : 'All Tools'}
              </button>
              <button
                type="button"
                aria-label="Close QuickMenu"
                onClick={() => setPopover('none')}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {!showAllToolsDrawer ? (
            <div className="p-4 flex flex-col items-center gap-3">
              {/* Authentic 6-Slot Procreate Radial QuickMenu Wheel */}
              <div className="relative w-[248px] h-[248px] flex items-center justify-center">
                <div className="w-16 h-16 rounded-full bg-[#2c2c2e] border border-white/20 flex flex-col items-center justify-center text-[10px] font-semibold text-zinc-200 shadow-inner z-10">
                  <span>Quick</span>
                  <span className="text-[#2e95ff]">Menu</span>
                </div>
                {(
                  [
                    {
                      label: 'New Layer',
                      angle: -90,
                      icon: <Plus className="w-3.5 h-3.5" />,
                      onClick: () => {
                        onAddLayer();
                        setPopover('none');
                      },
                    },
                    {
                      label: 'Eyedropper',
                      angle: -30,
                      icon: <Pipette className="w-3.5 h-3.5" />,
                      onClick: () => {
                        onSelectTool('eyedropper');
                        setPopover('none');
                      },
                    },
                    {
                      label: 'Alpha Lock',
                      angle: 30,
                      icon: <Grid className="w-3.5 h-3.5" />,
                      onClick: () => {
                        if (activeLayer) onUpdateLayer(activeLayer.id, { alphaLock: !activeLayer.alphaLock });
                        setPopover('none');
                      },
                    },
                    {
                      label: 'Clear Layer',
                      angle: 90,
                      icon: <Trash2 className="w-3.5 h-3.5" />,
                      onClick: () => {
                        onClearLayer();
                        setPopover('none');
                      },
                    },
                    {
                      label: 'Reference',
                      angle: 150,
                      icon: <SquareDot className="w-3.5 h-3.5" />,
                      onClick: () => {
                        if (activeLayer) onUpdateLayer(activeLayer.id, { isReference: !activeLayer.isReference });
                        setPopover('none');
                      },
                    },
                    {
                      label: 'Flip View',
                      angle: 210,
                      icon: <FlipHorizontal2 className="w-3.5 h-3.5" />,
                      onClick: () => {
                        onToggleViewFlip();
                        setPopover('none');
                      },
                    },
                  ] as const
                ).map((slot) => {
                  const rad = (slot.angle * Math.PI) / 180;
                  const rx = Math.cos(rad) * 86;
                  const ry = Math.sin(rad) * 86;
                  return (
                    <button
                      key={slot.label}
                      type="button"
                      onClick={slot.onClick}
                      style={{
                        left: `calc(50% + ${rx.toFixed(1)}px)`,
                        top: `calc(50% + ${ry.toFixed(1)}px)`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-[82px] py-2 px-1.5 rounded-xl bg-[#2c2c2e]/95 hover:bg-[#2e95ff] border border-white/15 text-[10.5px] font-medium text-zinc-100 flex flex-col items-center gap-1 shadow-lg transition-colors cursor-pointer"
                    >
                      {slot.icon}
                      <span className="truncate max-w-full">{slot.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="w-full grid grid-cols-3 gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    onSelectTool('bucket');
                    setPopover('none');
                  }}
                  className="py-1.5 rounded-xl bg-white/[0.08] hover:bg-[#2e95ff] cursor-pointer"
                >
                  Fill Bucket
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onZoomFit();
                    onResetViewRotation?.();
                    setPopover('none');
                  }}
                  className="py-1.5 rounded-xl bg-white/[0.08] hover:bg-[#2e95ff] cursor-pointer"
                >
                  Fit Canvas
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onContentAwareFill();
                    setPopover('none');
                  }}
                  className="py-1.5 rounded-xl bg-white/[0.08] hover:bg-[#2e95ff] cursor-pointer"
                >
                  Smart Fill
                </button>
              </div>
            </div>
          ) : (
            <div className="p-3 space-y-3 overflow-y-auto">
              {EXTRA_TOOL_GROUPS.map((grp) => (
                <div key={grp.title} className="space-y-1.5">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">{grp.title}</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {grp.tools.map((tId) => (
                      <button
                        key={tId}
                        type="button"
                        onClick={() => {
                          onSelectTool(tId);
                          setPopover('none');
                        }}
                        className={`px-2 py-2 rounded-xl text-[11px] font-medium truncate cursor-pointer ${
                          activeTool === tId ? 'bg-[#2e95ff] text-white' : 'bg-white/[0.07] text-zinc-200 hover:bg-white/12'
                        }`}
                      >
                        {TOOL_REGISTRY[tId]?.label || tId}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8. SHARED WORKSPACE LIVE CHAT & COLLABORATORS POPOVER */}
      {popover === 'collab' && workspaceMode === 'shared' && (
        <div
          data-testid="procreate-collab-popover"
          onPointerDown={(e) => e.stopPropagation()}
          className={`${rightPopoverClass} rounded-2xl bg-[#1c1c1e]/96 backdrop-blur-2xl border border-white/12 shadow-[0_20px_60px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden`}
        >
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <div>
              <div className="text-sm font-bold flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-emerald-400" />
                Room {workspaceCode}
              </div>
              <div className="text-[10.5px] text-zinc-400">{Math.max(1, peers.length)} connected live</div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setPopover('none');
                  onOpenCollab();
                }}
                className="px-2 py-1 rounded-lg bg-[#2e95ff] text-white text-[11px] font-semibold cursor-pointer"
              >
                Manage
              </button>
              <button
                type="button"
                aria-label="Close Room"
                onClick={() => setPopover('none')}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-2.5 border-b border-white/10 space-y-1 max-h-36 overflow-y-auto">
            {sharedLayerOwners.map((owner) => (
              <div key={owner.id} className="flex items-center justify-between gap-2 text-xs px-1">
                <button
                  type="button"
                  onClick={() => onCycleOwnerLayers?.(owner.id)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: owner.color }} />
                  <span className="truncate font-medium">
                    {owner.name}
                    {owner.isSelf ? ' (You)' : ''}
                  </span>
                </button>
                {onToggleHideOwnerLayers && (
                  <button
                    type="button"
                    onClick={() => onToggleHideOwnerLayers(owner.id)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                      owner.hidden ? 'bg-amber-500/25 text-amber-300' : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    {owner.hidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {owner.hidden ? 'Hidden' : 'Hide'}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[120px] max-h-[200px]">
            {chatMessages.length === 0 ? (
              <div className="text-center text-xs text-zinc-500 py-4">No messages yet.</div>
            ) : (
              chatMessages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl px-2.5 py-1.5 text-xs ${
                    m.senderId === currentUserId ? 'bg-[#2e95ff]/25 ml-6' : 'bg-white/[0.07] mr-6'
                  }`}
                >
                  <div className="text-[10px] font-semibold" style={{ color: m.senderColor }}>
                    {m.senderName}
                  </div>
                  <div className="text-zinc-100 break-words">{m.text}</div>
                </div>
              ))
            )}
          </div>

          {onSendChat && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (chatDraft.trim()) {
                  onSendChat(chatDraft);
                  setChatDraft('');
                }
              }}
              className="p-2 border-t border-white/10 flex items-center gap-1.5"
            >
              <input
                type="text"
                placeholder="Message room..."
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                className="flex-1 bg-white/10 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
              />
              <button
                type="submit"
                aria-label="Send message"
                className="p-2 rounded-xl bg-[#2e95ff] text-white cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
