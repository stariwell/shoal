import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  ChevronRight,
  Cloud,
  Download,
  HardDrive,
  LayoutGrid,
  Menu,
  PanelRight,
  RotateCcw,
  Search,
  Settings,
  Users,
  WifiOff,
} from 'lucide-react';
import type { AuthUser, CursorStyle, FilterDialogType, LocaleCode, PerspectiveGridMode, ProofMode, SafeFrameGuide, VectorBooleanOp } from '../types/editor';
import { CURSOR_STYLE_OPTIONS } from '../engine/cursorPreview';
import {
  WORKSPACE_PRESETS,
  type WorkspaceLayoutState,
  type WorkspacePresetId,
} from '../engine/workspaceLayout';
import { getTranslations } from '../i18n/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { ShoalLogo } from './ShoalLogo';
import { COMPOSITION_GUIDE_OPTIONS, type CompositionGuideType } from '../engine/studioProFeatures';
import { PROOF_MODE_LABELS } from '../engine/studioSuite20';
import { SAFE_FRAME_GUIDE_META } from '../engine/studioSuiteApex20';

export interface MenuActionHandlers {
  onNewDocument: () => void;
  onOpenFile: () => void;
  onPlaceFileAsLayer: () => void;
  onSaveCloud: () => void;
  onSaveOffline: () => void;
  onExportPsd: () => void;
  onExportShoal: () => void;
  onQuickExportPng?: () => void;
  onExportVisibleLayersPng?: () => void;
  onCloseActiveTab?: () => void;
  onOpenExportModal: () => void;
  onOpenCloudModal: () => void;
  onOpenCommandPalette: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onFreeTransform: () => void;
  onClearLayer: () => void;
  onFillForeground: () => void;
  onFillBackground: () => void;
  onContentAwareFill: () => void;
  onOpenShortcuts: () => void;
  onOpenCustomizeToolbar: () => void;
  onOpenPreferences: () => void;
  onOpenMcpSettings?: () => void;
  onOpenCameraRaw: () => void;
  onOpenCurves: () => void;
  onOpenLiquify: () => void;
  onOpenImageSize: () => void;
  onOpenCanvasSize: () => void;
  onCropToSelection: () => void;
  onOpenFilter: (type: FilterDialogType) => void;
  onQuickFilter: (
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
  ) => void;
  onOpenMatchColor?: () => void;
  onDuplicateDocument?: () => void;
  onFlipCanvas: (dir: 'horizontal' | 'vertical') => void;
  onRotateCanvas90: () => void;
  onRotateCanvasCCW?: () => void;
  onRotateCanvas180?: () => void;
  onAddLayer: () => void;
  onAddVectorLayer: () => void;
  onAddTextLayer: () => void;
  onAddOrToggleMask: () => void;
  onToggleAlphaLock: () => void;
  onTogglePositionLock?: () => void;
  onToggleClippingMask: () => void;
  onSoloActiveLayer?: () => void;
  onDeleteHiddenLayers?: () => void;
  onRasterizeLayer: () => void;
  onDuplicateLayer: () => void;
  onDeleteLayer: () => void;
  onMergeDown: () => void;
  onMergeVisible: () => void;
  onStampVisible: () => void;
  onFlattenImage: () => void;
  onOpenVectorTrace: () => void;
  onLoadTracingRef: () => void;
  onSelectAll: () => void;
  onDeselect: () => void;
  onInvertSelection: () => void;
  onOpenSelectModify?: (op?: 'expand' | 'contract' | 'feather' | 'border') => void;
  onSelectGrow?: () => void;
  onSelectSimilar?: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  onZoom100: () => void;
  onToggleRulers: () => void;
  onToggleGrid: () => void;
  onOpenNewGuideLayout?: () => void;
  onToggleLockGuides?: () => void;
  onToggleSnapToGuides?: () => void;
  onToggleViewFlip: () => void;
  onToggleGrayscaleProof: () => void;
  onResetViewRotation: () => void;
  onChangeCursorStyle: (style: CursorStyle) => void;
  onSelectWorkspacePreset: (preset: WorkspacePresetId) => void;
  onSwapWorkspaceSides: () => void;
  onToggleFloatingBar: () => void;
  onToggleOptionsBar: () => void;
  onResetWorkspaceLayout: () => void;
  onToggleRightPanel: () => void;
  onOpenCollabModal: () => void;
  onOpenActionsModal?: () => void;
  onFloatActiveDocument?: () => void;
  onConsolidateAllTabs?: () => void;
  onMinimizeActiveDocument?: () => void;
  onRestoreAllMinimized?: () => void;
  onSwitchRightTab: (tab: string) => void;
  onPurgeMemory?: () => void;
  onToggleMobileWorkspace?: () => void;
  onOpenDocsHelp: () => void;
  onCopyMerged?: () => void;
  onStrokeSelection?: () => void;
  onSelectSubject?: () => void;
  onRemoveBackground?: () => void;
  onSelectActiveLayerPixels?: () => void;
  onToggleGuides?: () => void;
  onClearGuides?: () => void;
  onTrimTransparent?: () => void;
  onOpenRefineEdge?: () => void;
  onOpenColorRange?: () => void;
  onCreateMaskFromSelection?: () => void;
  onChangeCompositionGuide?: (guide: CompositionGuideType) => void;
  onToggleReferenceWindow?: () => void;
  onOpenTimelapse?: () => void;
  onOpenContactSheet?: () => void;
  onOpenWatermark?: () => void;
  onOpenPatternFill?: () => void;
  onAddSolidFillLayer?: () => void;
  onAddGradientFillLayer?: () => void;
  onTransformActiveLayer?: (op: 'flip-h' | 'flip-v' | 'rot-cw' | 'rot-ccw' | 'rot-180') => void;
  onCopyLayerStyle?: () => void;
  onPasteLayerStyle?: () => void;
  onClearLayerStyle?: () => void;
  onToggleLinkSelectedLayers?: () => void;
  onGroupSelectedLayers?: () => void;
  onDistributeLayers?: (axis: 'horizontal' | 'vertical') => void;
  onToggleQuickMask?: () => void;
  onSaveSelection?: () => void;
  onMakeSelectionFromActivePath?: () => void;
  onStrokeActivePathWithBrush?: () => void;
  onToggleBeforeAfter?: () => void;
  onChangeProofMode?: (mode: ProofMode) => void;
  onOpenPaperSurface?: () => void;
  onChangePerspectiveGrid?: (mode: PerspectiveGridMode) => void;
  onRunFrequencySeparation?: () => void;
  onCopyFlattenedClipboard?: () => void;
  onAutoWhiteBalance?: () => void;
  onOpenDocStats?: () => void;
  onCenterActiveLayer?: (mode: 'center-both' | 'center-h' | 'center-v') => void;
  onCycleLayerColorTag?: () => void;
  onInvertActiveLayerMask?: () => void;
  onUnlockAllLayers?: () => void;
  onSelectLuminosity?: (range: 'highlights' | 'midtones' | 'shadows') => void;
  onTogglePixelLoupe?: () => void;
  // Apex 20 Studio Features
  onAutoCropWhiteMargins?: () => void;
  onExtractDominantPalette?: () => void;
  onDefringeActiveLayer?: () => void;
  onLayerLuminanceToMask?: () => void;
  onTrimLayerToContent?: () => void;
  onBatchRenameLayers?: () => void;
  onReverseLayerOrder?: () => void;
  onToggleTilePreview?: () => void;
  onChangeSafeFrameGuide?: (guide: SafeFrameGuide) => void;
  // Flagship Studio Pillars
  onOpenFilterGallery?: () => void;
  onOpenLayerStyles?: () => void;
  onConvertToSmartObject?: () => void;
  onRasterizeSmartObject?: () => void;
  onVectorBoolean?: (op: VectorBooleanOp) => void;
  onToggleAnimationTimeline?: () => void;
  onOpenPerspectiveWarp?: () => void;
  onOpenMeshWarp?: () => void;
}

interface MenuItemDef {
  label?: string;
  shortcut?: string;
  divider?: boolean;
  disabled?: boolean;
  checked?: boolean;
  onClick?: () => void;
  children?: MenuItemDef[];
}

interface MenuBarProps {
  locale: LocaleCode;
  user: AuthUser | null;
  canUndo: boolean;
  canRedo: boolean;
  showRulers: boolean;
  showGrid: boolean;
  showGuides?: boolean;
  lockGuides?: boolean;
  snapToGuides?: boolean;
  guidesCount?: number;
  minimizedTabCount?: number;
  isRecordingAction?: boolean;
  viewFlipX: boolean;
  grayscaleProof: boolean;
  proofMode?: ProofMode;
  beforeAfterSplit?: boolean;
  quickMaskActive?: boolean;
  hasCopiedLayerStyle?: boolean;
  cursorStyle: CursorStyle;
  showRightPanel: boolean;
  workspaceLayout: WorkspaceLayoutState;
  isOnline: boolean;
  workspaceMode: 'personal' | 'shared';
  workspaceCode: string | null;
  peerCount: number;
  compositionGuide?: CompositionGuideType;
  perspectiveGridMode?: PerspectiveGridMode;
  paperPresetLabel?: string;
  referenceWindowOpen?: boolean;
  pixelLoupeEnabled?: boolean;
  tilePreviewMode?: boolean;
  safeFrameGuide?: SafeFrameGuide;
  animationTimelineOpen?: boolean;
  mcpEnabled?: boolean;
  handlers: MenuActionHandlers;
}

export const MenuBar: React.FC<MenuBarProps> = ({
  locale,
  user,
  canUndo,
  canRedo,
  showRulers,
  showGrid,
  showGuides = true,
  lockGuides = false,
  snapToGuides = true,
  guidesCount = 0,
  minimizedTabCount = 0,
  isRecordingAction = false,
  viewFlipX,
  grayscaleProof,
  proofMode = 'none',
  beforeAfterSplit = false,
  quickMaskActive = false,
  hasCopiedLayerStyle = false,
  cursorStyle,
  showRightPanel,
  workspaceLayout,
  isOnline,
  workspaceMode,
  workspaceCode,
  peerCount,
  compositionGuide = 'none',
  perspectiveGridMode = 'none',
  paperPresetLabel,
  referenceWindowOpen = false,
  pixelLoupeEnabled = false,
  tilePreviewMode = false,
  safeFrameGuide = 'none',
  animationTimelineOpen = false,
  mcpEnabled = false,
  handlers,
}) => {
  const t = getTranslations(locale);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [activeSubmenu, setActiveSubmenu] = useState<{
    label: string;
    items: MenuItemDef[];
    left: number;
    top: number;
  } | null>(null);
  const [openMenuPos, setOpenMenuPos] = useState<{ id: string; left: number; top: number } | null>(null);
  const [workspacePopoverOpen, setWorkspacePopoverOpen] = useState(false);
  const [workspacePopoverPos, setWorkspacePopoverPos] = useState<{ top: number; right: number }>({ top: 32, right: 8 });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showIOSInstall, setShowIOSInstall] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const menuDropdownRef = useRef<HTMLDivElement>(null);
  const submenuRef = useRef<HTMLDivElement>(null);
  const workspacePopoverRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const layoutBtnRef = useRef<HTMLButtonElement>(null);
  const menuBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        barRef.current &&
        !barRef.current.contains(target) &&
        (!menuDropdownRef.current || !menuDropdownRef.current.contains(target)) &&
        (!submenuRef.current || !submenuRef.current.contains(target)) &&
        (!workspacePopoverRef.current || !workspacePopoverRef.current.contains(target)) &&
        (!mobileMenuRef.current || !mobileMenuRef.current.contains(target))
      ) {
        setOpenMenu(null);
        setOpenMenuPos(null);
        setActiveSubmenu(null);
        setWorkspacePopoverOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setOpenMenuPos(null);
        setActiveSubmenu(null);
        setWorkspacePopoverOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const menus: Array<{ id: string; label: string; items: MenuItemDef[] }> = [
    {
      id: 'file',
      label: t.menu.file,
      items: [
        { label: `${t.actions.newDoc} (New Tab)`, shortcut: 'Ctrl+N', onClick: handlers.onNewDocument },
        { label: `${t.actions.openFile} (New Tab)`, shortcut: 'Ctrl+O', onClick: handlers.onOpenFile },
        { label: 'Place Embedded (Import as Layer)...', shortcut: 'Shift+Ctrl+P', onClick: handlers.onPlaceFileAsLayer },
        { label: 'Load Tracing Reference Image...', onClick: handlers.onLoadTracingRef },
        { label: 'Local Vault & Cloud Documents...', onClick: handlers.onOpenCloudModal },
        { label: 'Close Active Document Tab', shortcut: 'Ctrl+W', onClick: handlers.onCloseActiveTab },
        { divider: true },
        { label: t.actions.saveOffline, shortcut: 'Ctrl+S', onClick: handlers.onSaveOffline },
        { label: t.actions.saveCloud, onClick: handlers.onSaveCloud },
        { divider: true },
        { label: 'Quick Export as PNG', onClick: handlers.onQuickExportPng },
        { label: 'Export Visible Layers as Separate PNGs', onClick: handlers.onExportVisibleLayersPng },
        { label: 'Export Native .shoal Archive...', onClick: handlers.onExportShoal },
        { label: t.actions.exportPsd, onClick: handlers.onExportPsd },
        { label: 'Universal Export Studio (12 Formats)...', shortcut: 'Shift+Ctrl+E', onClick: handlers.onOpenExportModal },
        { label: 'Time-Lapse Replay & WebM Export...', onClick: handlers.onOpenTimelapse },
        { label: 'Automate: Contact Sheet (All Open Tabs)...', onClick: handlers.onOpenContactSheet },
        { label: 'Automate: Watermark Stamp Studio...', onClick: handlers.onOpenWatermark },
        { label: t.actions.shareSocial, onClick: handlers.onOpenExportModal },
      ],
    },
    {
      id: 'edit',
      label: t.menu.edit,
      items: [
        { label: t.actions.undo, shortcut: 'Ctrl+Z', disabled: !canUndo, onClick: handlers.onUndo },
        { label: t.actions.redo, shortcut: 'Shift+Ctrl+Z', disabled: !canRedo, onClick: handlers.onRedo },
        { divider: true },
        { label: 'Cut', shortcut: 'Ctrl+X', onClick: handlers.onCut },
        { label: 'Copy', shortcut: 'Ctrl+C', onClick: handlers.onCopy },
        { label: 'Copy Merged', shortcut: 'Shift+Ctrl+C', onClick: handlers.onCopyMerged },
        { label: 'Copy Flattened Image to System Clipboard', onClick: handlers.onCopyFlattenedClipboard },
        { label: 'Paste (or Clipboard Image)', shortcut: 'Ctrl+V', onClick: handlers.onPaste },
        { divider: true },
        { label: 'Free Transform', shortcut: 'Ctrl+T', onClick: handlers.onFreeTransform },
        { label: 'Transform: Flip Layer Horizontal', onClick: () => handlers.onTransformActiveLayer?.('flip-h') },
        { label: 'Transform: Flip Layer Vertical', onClick: () => handlers.onTransformActiveLayer?.('flip-v') },
        { label: 'Transform: Rotate Layer 90° CW', onClick: () => handlers.onTransformActiveLayer?.('rot-cw') },
        { label: 'Transform: Rotate Layer 90° CCW', onClick: () => handlers.onTransformActiveLayer?.('rot-ccw') },
        { label: 'Transform: Rotate Layer 180°', onClick: () => handlers.onTransformActiveLayer?.('rot-180') },
        { divider: true },
        { label: 'Content-Aware Fill...', shortcut: 'Shift+F5', onClick: handlers.onContentAwareFill },
        { label: 'Fill with Procedural Pattern...', onClick: handlers.onOpenPatternFill },
        { label: 'Stroke Selection...', onClick: handlers.onStrokeSelection },
        { label: 'Fill with Foreground', shortcut: 'Alt+Backspace', onClick: handlers.onFillForeground },
        { label: 'Fill with Background', shortcut: 'Ctrl+Backspace', onClick: handlers.onFillBackground },
        { label: 'Clear Selection / Layer', shortcut: 'Delete', onClick: handlers.onClearLayer },
        { divider: true },
        { label: t.actions.shortcuts, onClick: handlers.onOpenShortcuts },
        { label: t.actions.customizeToolbar, onClick: handlers.onOpenCustomizeToolbar },
        { label: 'Purge RAM & Brush Caches...', onClick: handlers.onPurgeMemory },
        { label: 'Studio Settings & Preferences...', onClick: handlers.onOpenPreferences },
        { label: 'MCP Server Settings...', checked: mcpEnabled, onClick: handlers.onOpenMcpSettings },
      ],
    },
    {
      id: 'image',
      label: t.menu.image,
      items: [
        {
          label: 'Adjustments',
          children: [
            { label: 'Curves...', shortcut: 'Ctrl+M', onClick: handlers.onOpenCurves },
            { label: 'Levels...', shortcut: 'Ctrl+L', onClick: () => handlers.onOpenFilter('levels') },
            { label: 'Brightness / Contrast...', onClick: () => handlers.onOpenFilter('brightness-contrast') },
            { label: 'Exposure / Offset / Gamma...', onClick: () => handlers.onOpenFilter('exposure-offset') },
            { label: 'Shadows / Highlights...', onClick: () => handlers.onOpenFilter('shadows-highlights') },
            { divider: true },
            { label: 'Hue / Saturation...', shortcut: 'Ctrl+U', onClick: () => handlers.onOpenFilter('hue-saturation') },
            { label: 'Vibrance (Skin-Safe)...', onClick: () => handlers.onOpenFilter('vibrance') },
            { label: 'Temperature & Tint (Kelvin)...', onClick: () => handlers.onOpenFilter('temp-tint') },
            { label: 'Color Balance...', onClick: () => handlers.onOpenFilter('color-balance') },
            { label: 'Color Grading (3-Way Split)...', onClick: () => handlers.onOpenFilter('color-grading') },
            { label: 'Selective Color...', onClick: () => handlers.onOpenFilter('selective-color') },
            { label: 'Channel Mixer...', onClick: () => handlers.onOpenFilter('channel-mixer') },
            { label: 'Swap RGB Channels...', onClick: () => handlers.onOpenFilter('channel-swap') },
            { label: 'Match Color...', onClick: handlers.onOpenMatchColor },
            { divider: true },
            { label: 'Black & White (6-Channel)...', onClick: () => handlers.onOpenFilter('black-and-white') },
            { label: 'Photo Filter (Warm / Cool Gel)...', onClick: () => handlers.onOpenFilter('photo-filter') },
            { label: 'Gradient Map...', onClick: () => handlers.onOpenFilter('gradient-map') },
            { label: 'Duotone / Print Ink...', onClick: () => handlers.onOpenFilter('duotone') },
            { label: 'Threshold...', onClick: () => handlers.onOpenFilter('threshold') },
            { label: 'Posterize...', onClick: () => handlers.onOpenFilter('posterize') },
            { label: 'Equalize Histogram', onClick: () => handlers.onQuickFilter('equalize') },
          ],
        },
        {
          label: 'Auto & Quick Tone',
          children: [
            { label: 'Auto Tone', onClick: () => handlers.onQuickFilter('auto-tone') },
            { label: 'Auto Color (Neutral Balance)', onClick: () => handlers.onQuickFilter('auto-color') },
            { label: 'Auto White Balance (Gray-World)', onClick: handlers.onAutoWhiteBalance },
            { label: 'Auto Contrast', onClick: () => handlers.onQuickFilter('auto-contrast') },
            { divider: true },
            { label: 'Desaturate (Grayscale)', onClick: () => handlers.onQuickFilter('grayscale') },
            { label: 'Invert Colors', shortcut: 'Ctrl+I', onClick: () => handlers.onQuickFilter('invert') },
            { label: 'Warm Sepia Tone', onClick: () => handlers.onQuickFilter('sepia') },
          ],
        },
        { divider: true },
        { label: 'Image Size...', shortcut: 'Alt+Ctrl+I', onClick: handlers.onOpenImageSize },
        { label: 'Canvas Size...', shortcut: 'Alt+Ctrl+C', onClick: handlers.onOpenCanvasSize },
        { label: `Canvas Paper & Surface${paperPresetLabel ? ` (${paperPresetLabel})` : ''}...`, onClick: handlers.onOpenPaperSurface },
        {
          label: 'Image Rotation & Flip',
          children: [
            { label: 'Rotate Canvas 90° CW', onClick: handlers.onRotateCanvas90 },
            { label: 'Rotate Canvas 90° CCW', onClick: handlers.onRotateCanvasCCW },
            { label: 'Rotate Canvas 180°', onClick: handlers.onRotateCanvas180 },
            { divider: true },
            { label: 'Flip Canvas Horizontal', onClick: () => handlers.onFlipCanvas('horizontal') },
            { label: 'Flip Canvas Vertical', onClick: () => handlers.onFlipCanvas('vertical') },
          ],
        },
        { divider: true },
        { label: 'Crop to Selection', onClick: handlers.onCropToSelection },
        { label: 'Trim Transparent Pixels', onClick: handlers.onTrimTransparent },
        { label: 'Auto-Crop White / Paper Margins', onClick: handlers.onAutoCropWhiteMargins },
        { divider: true },
        { label: 'Image Trace to Editable Vector...', shortcut: 'Shift+Ctrl+K', onClick: handlers.onOpenVectorTrace },
        { label: 'Extract Dominant Color Palette (8 Swatches)...', onClick: handlers.onExtractDominantPalette },
        { label: 'Document Color & Pixel Statistics...', onClick: handlers.onOpenDocStats },
        { label: 'Duplicate Document (New Tab)', onClick: handlers.onDuplicateDocument },
      ],
    },
    {
      id: 'layer',
      label: t.menu.layer,
      items: [
        {
          label: 'New',
          children: [
            { label: 'New Raster Layer', shortcut: 'Shift+Ctrl+N', onClick: handlers.onAddLayer },
            { label: 'Import Image / File as Layer...', shortcut: 'Shift+Ctrl+P', onClick: handlers.onPlaceFileAsLayer },
            { divider: true },
            { label: 'New Vector Layer', onClick: handlers.onAddVectorLayer },
            { label: 'New Type Layer', onClick: handlers.onAddTextLayer },
            { divider: true },
            { label: 'Solid Color Fill Layer', onClick: handlers.onAddSolidFillLayer },
            { label: 'Gradient Fill Layer', onClick: handlers.onAddGradientFillLayer },
            { label: 'Procedural Pattern Fill Layer...', onClick: handlers.onOpenPatternFill },
          ],
        },
        { label: 'Duplicate Layer', shortcut: 'Ctrl+J', onClick: handlers.onDuplicateLayer },
        { label: 'Delete Layer', onClick: handlers.onDeleteLayer },
        { label: 'Delete All Hidden Layers', onClick: handlers.onDeleteHiddenLayers },
        { divider: true },
        {
          label: 'Layer Style (fx)',
          children: [
            { label: 'Open Layer Styles Studio (fx)...', onClick: handlers.onOpenLayerStyles },
            { divider: true },
            { label: 'Copy Layer Style', onClick: handlers.onCopyLayerStyle },
            { label: 'Paste Layer Style', disabled: !hasCopiedLayerStyle, onClick: handlers.onPasteLayerStyle },
            { label: 'Clear Layer Style', onClick: handlers.onClearLayerStyle },
          ],
        },
        {
          label: 'Smart Objects',
          children: [
            { label: 'Convert to Smart Object (Non-Destructive)', onClick: handlers.onConvertToSmartObject },
            { label: 'Rasterize Smart Object', onClick: handlers.onRasterizeSmartObject },
          ],
        },
        {
          label: 'Transform & Warp',
          children: [
            { label: 'Free Transform (Scale / Rotate)', shortcut: 'Ctrl+T', onClick: handlers.onFreeTransform },
            { label: 'Perspective / Distort (4-Corner Pins)', onClick: handlers.onOpenPerspectiveWarp },
            { label: 'Mesh Warp (3×3 Bezier Lattice)', onClick: handlers.onOpenMeshWarp },
            { divider: true },
            { label: 'Center Active Layer on Canvas', onClick: () => handlers.onCenterActiveLayer?.('center-both') },
            { label: 'Trim Active Layer Bounds to Content', onClick: handlers.onTrimLayerToContent },
          ],
        },
        {
          label: 'Vector & Path Operations',
          children: [
            { label: 'Boolean: Unite Shapes (Union)', onClick: () => handlers.onVectorBoolean?.('unite') },
            { label: 'Boolean: Subtract Front Shape', onClick: () => handlers.onVectorBoolean?.('subtract') },
            { label: 'Boolean: Intersect Shapes', onClick: () => handlers.onVectorBoolean?.('intersect') },
            { label: 'Boolean: Exclude Overlap (XOR)', onClick: () => handlers.onVectorBoolean?.('exclude') },
            { divider: true },
            { label: 'Stroke Vector Path with Active Brush', onClick: handlers.onStrokeActivePathWithBrush },
          ],
        },
        {
          label: 'Mask & Matting',
          children: [
            { label: 'Add / Edit Layer Mask', onClick: handlers.onAddOrToggleMask },
            { label: 'Convert Layer Luminance to Mask', onClick: handlers.onLayerLuminanceToMask },
            { label: 'Invert Active Layer Mask', onClick: handlers.onInvertActiveLayerMask },
            { label: 'Create / Release Clipping Mask', shortcut: 'Alt+Ctrl+G', onClick: handlers.onToggleClippingMask },
            { divider: true },
            { label: 'Defringe Layer Edges (Remove Halo)', onClick: handlers.onDefringeActiveLayer },
            { label: 'Frequency Separation (2-Layer Retouch)', onClick: handlers.onRunFrequencySeparation },
          ],
        },
        {
          label: 'Arrange & Organize',
          children: [
            { label: 'Group Selected Layers', shortcut: 'Ctrl+G', onClick: handlers.onGroupSelectedLayers },
            { label: 'Link / Unlink Selected Layers', onClick: handlers.onToggleLinkSelectedLayers },
            { label: 'Distribute Selected Horizontally', onClick: () => handlers.onDistributeLayers?.('horizontal') },
            { label: 'Distribute Selected Vertically', onClick: () => handlers.onDistributeLayers?.('vertical') },
            { divider: true },
            { label: 'Toggle Alpha Lock', shortcut: '/', onClick: handlers.onToggleAlphaLock },
            { label: 'Toggle Position Lock', onClick: handlers.onTogglePositionLock },
            { label: 'Unlock All Layers', onClick: handlers.onUnlockAllLayers },
            { label: 'Solo / Unsolo Active Layer', shortcut: 'Alt+Click Eye', onClick: handlers.onSoloActiveLayer },
            { divider: true },
            { label: 'Cycle Layer Color Tag', onClick: handlers.onCycleLayerColorTag },
            { label: 'Batch Auto-Rename Layers (01, 02...)', onClick: handlers.onBatchRenameLayers },
            { label: 'Reverse Layer Stack Order', onClick: handlers.onReverseLayerOrder },
          ],
        },
        { divider: true },
        { label: 'Rasterize Active Layer', onClick: handlers.onRasterizeLayer },
        { label: 'Merge Down', shortcut: 'Ctrl+E', onClick: handlers.onMergeDown },
        { label: 'Merge Visible Layers', shortcut: 'Shift+Alt+Ctrl+M', onClick: handlers.onMergeVisible },
        { label: 'Stamp Visible to New Layer', shortcut: 'Shift+Alt+Ctrl+E', onClick: handlers.onStampVisible },
        { label: 'Flatten Image', onClick: handlers.onFlattenImage },
      ],
    },
    {
      id: 'type',
      label: t.menu.type,
      items: [
        { label: 'Create Type Layer', shortcut: 'T', onClick: handlers.onAddTextLayer },
        { label: 'Open Character & Path Properties', onClick: () => handlers.onSwitchRightTab('properties') },
      ],
    },
    {
      id: 'select',
      label: t.menu.select,
      items: [
        { label: 'All', shortcut: 'Ctrl+A', onClick: handlers.onSelectAll },
        { label: 'Deselect', shortcut: 'Ctrl+D', onClick: handlers.onDeselect },
        { label: 'Inverse Selection', shortcut: 'Shift+Ctrl+I', onClick: handlers.onInvertSelection },
        { divider: true },
        { label: 'Select Subject (Auto Cutout)', onClick: handlers.onSelectSubject },
        { label: 'Remove Background (1-Click Mask)', onClick: handlers.onRemoveBackground },
        { label: 'Select Active Layer Pixels', shortcut: 'Ctrl+Click Thumb', onClick: handlers.onSelectActiveLayerPixels },
        { label: 'Make Selection from Vector Path', onClick: handlers.onMakeSelectionFromActivePath },
        { divider: true },
        { label: 'Select & Mask / Refine Edge...', onClick: handlers.onOpenRefineEdge },
        { label: 'Color Range...', onClick: handlers.onOpenColorRange },
        {
          label: 'Modify & Luminosity',
          children: [
            { label: 'Expand / Contract / Feather / Border...', onClick: () => handlers.onOpenSelectModify?.('expand') },
            { label: 'Grow Selection (Contiguous)', onClick: handlers.onSelectGrow },
            { label: 'Select Similar Colors (Document-Wide)', onClick: handlers.onSelectSimilar },
            { divider: true },
            { label: 'Luminosity: Select Highlights', onClick: () => handlers.onSelectLuminosity?.('highlights') },
            { label: 'Luminosity: Select Midtones', onClick: () => handlers.onSelectLuminosity?.('midtones') },
            { label: 'Luminosity: Select Shadows', onClick: () => handlers.onSelectLuminosity?.('shadows') },
          ],
        },
        { divider: true },
        { label: 'Edit in Quick Mask Mode', shortcut: 'Q', checked: quickMaskActive, onClick: handlers.onToggleQuickMask },
        { label: 'Save Selection (Alpha Channel)...', onClick: handlers.onSaveSelection },
        { label: 'Create Layer Mask from Selection', onClick: handlers.onCreateMaskFromSelection },
      ],
    },
    {
      id: 'filter',
      label: t.menu.filter,
      items: [
        { label: 'Filter Gallery (Visual Browser)...', shortcut: 'Shift+Ctrl+F', onClick: handlers.onOpenFilterGallery },
        { label: 'Camera Raw Filter...', shortcut: 'Shift+Ctrl+A', onClick: handlers.onOpenCameraRaw },
        { label: 'Liquify...', shortcut: 'Shift+Ctrl+X', onClick: handlers.onOpenLiquify },
        { divider: true },
        {
          label: 'Blur',
          children: [
            { label: 'Gaussian Blur...', onClick: () => handlers.onOpenFilter('gaussian-blur') },
            { label: 'Tilt-Shift / Iris Depth of Field...', onClick: () => handlers.onOpenFilter('tilt-shift') },
            { label: 'Motion Blur...', onClick: () => handlers.onOpenFilter('motion-blur') },
            { label: 'Motion Echo Velocity Trail...', onClick: () => handlers.onOpenFilter('motion-echo') },
            { label: 'Radial Blur (Spin / Zoom)...', onClick: () => handlers.onOpenFilter('radial-blur') },
            { label: 'Surface Blur (Edge-Preserving)...', onClick: () => handlers.onOpenFilter('surface-blur') },
          ],
        },
        {
          label: 'Stylize & Print',
          children: [
            { label: 'Risograph 2-Plate Print...', onClick: () => handlers.onOpenFilter('risograph') },
            { label: 'Bayer Retro Dithering...', onClick: () => handlers.onOpenFilter('bayer-dither') },
            { label: 'Graphite Pencil Sketch...', onClick: () => handlers.onOpenFilter('pencil-sketch') },
            { label: 'Thermal FLIR / Infrared...', onClick: () => handlers.onOpenFilter('thermal-vision') },
            { label: 'Glitch & RGB Channel Shift...', onClick: () => handlers.onOpenFilter('glitch') },
            { label: 'Woodcut / Linocut Engraving...', onClick: () => handlers.onOpenFilter('woodcut') },
            { label: 'Watercolor / Kuwahara Painterly...', onClick: () => handlers.onOpenFilter('kuwahara') },
            { label: 'Oil Paint...', onClick: () => handlers.onOpenFilter('oil-paint') },
            { label: 'Poster Edges...', onClick: () => handlers.onOpenFilter('poster-edges') },
            { label: 'Solarize...', onClick: () => handlers.onOpenFilter('solarize') },
            { label: 'Emboss...', onClick: () => handlers.onOpenFilter('emboss') },
            { label: 'Find Edges', onClick: () => handlers.onQuickFilter('find-edges') },
          ],
        },
        {
          label: 'Distort & Lens',
          children: [
            { label: 'Barrel / Pincushion Lens Distortion...', onClick: () => handlers.onOpenFilter('lens-distortion') },
            { label: 'Optical Starburst Diffraction...', onClick: () => handlers.onOpenFilter('starburst') },
            { label: 'Bloom & Dreamy Highlight Glow...', onClick: () => handlers.onOpenFilter('bloom') },
            { label: 'Analog Film Halation & Grain...', onClick: () => handlers.onOpenFilter('film-halation') },
            { label: 'Atmospheric Dehaze & Clarity...', onClick: () => handlers.onOpenFilter('dehaze') },
            { label: 'Chromatic Aberration...', onClick: () => handlers.onOpenFilter('chromatic-aberration') },
            { label: 'Vignette...', onClick: () => handlers.onOpenFilter('vignette') },
            { divider: true },
            { label: 'Spherize / Pinch...', onClick: () => handlers.onOpenFilter('spherize') },
            { label: 'Twirl...', onClick: () => handlers.onOpenFilter('twirl') },
            { label: 'Wave...', onClick: () => handlers.onOpenFilter('wave') },
            { label: 'Polar Coordinates (Tiny Planet)...', onClick: () => handlers.onOpenFilter('polar-coords') },
            { label: 'Kaleidoscope Radial Mirror...', onClick: () => handlers.onOpenFilter('kaleidoscope') },
          ],
        },
        {
          label: 'Pixelate & Halftone',
          children: [
            { label: 'Crystallize (Voronoi)...', onClick: () => handlers.onOpenFilter('crystallize') },
            { label: 'Mosaic Pixelate...', onClick: () => handlers.onOpenFilter('pixelate') },
            { label: 'Halftone Screen...', onClick: () => handlers.onOpenFilter('halftone') },
            { label: 'Comic / Manga Screentone...', onClick: () => handlers.onOpenFilter('comic-screentone') },
          ],
        },
        {
          label: 'Noise & Sharpen',
          children: [
            { label: 'Unsharp Mask (Sharpen)...', onClick: () => handlers.onOpenFilter('sharpen') },
            { label: 'High Pass (Frequency Sep)...', onClick: () => handlers.onOpenFilter('high-pass') },
            { divider: true },
            { label: 'Add Noise...', onClick: () => handlers.onOpenFilter('noise') },
            { label: 'Median Despeckle (Denoise)...', onClick: () => handlers.onOpenFilter('median-despeckle') },
            { label: 'Bilateral Edge-Preserving Denoise...', onClick: () => handlers.onOpenFilter('bilateral-denoise') },
          ],
        },
        {
          label: 'Render & Other',
          children: [
            { label: 'Lens Flare & Studio Spotlight...', onClick: () => handlers.onOpenFilter('lens-flare') },
            { label: 'Clouds (FG / BG)', onClick: () => handlers.onQuickFilter('clouds') },
            { label: 'Difference Clouds', onClick: () => handlers.onQuickFilter('difference-clouds') },
            { divider: true },
            { label: 'Offset (Seamless Tile Wrap)...', onClick: () => handlers.onOpenFilter('offset') },
          ],
        },
      ],
    },
    {
      id: 'view',
      label: t.menu.view,
      items: [
        { label: 'Zoom In', shortcut: 'Ctrl++', onClick: handlers.onZoomIn },
        { label: 'Zoom Out', shortcut: 'Ctrl+-', onClick: handlers.onZoomOut },
        { label: 'Fit on Screen', shortcut: 'Ctrl+0', onClick: handlers.onZoomFit },
        { label: '100% Actual Pixels', shortcut: 'Ctrl+1', onClick: handlers.onZoom100 },
        { divider: true },
        { label: 'Before / After Split Comparison', shortcut: '\\', checked: beforeAfterSplit, onClick: handlers.onToggleBeforeAfter },
        { label: 'Pixel Loupe Magnifier (4×)', shortcut: 'Alt+Z', checked: pixelLoupeEnabled, onClick: handlers.onTogglePixelLoupe },
        { label: 'Seamless 3×3 Tile Preview (Wrap)', shortcut: 'Shift+W', checked: tilePreviewMode, onClick: handlers.onToggleTilePreview },
        { label: 'Flip View Horizontal', shortcut: 'Shift+H', checked: viewFlipX, onClick: handlers.onToggleViewFlip },
        { label: 'Grayscale Value Check', shortcut: 'Shift+Y', checked: grayscaleProof, onClick: handlers.onToggleGrayscaleProof },
        { label: 'Reset Canvas View Rotation (0°)', onClick: handlers.onResetViewRotation },
        { divider: true },
        {
          label: 'Guides, Rulers & Grids',
          children: [
            { label: 'Rulers (Drag to pull Guides)', shortcut: 'Ctrl+R', checked: showRulers, onClick: handlers.onToggleRulers },
            { label: 'New Guide Layout (Columns / Rows)...', onClick: handlers.onOpenNewGuideLayout },
            { label: `Show Guides${guidesCount > 0 ? ` (${guidesCount})` : ''}`, shortcut: 'Ctrl+;', checked: showGuides, onClick: handlers.onToggleGuides },
            { label: 'Lock Guides', shortcut: 'Alt+Ctrl+;', checked: lockGuides, onClick: handlers.onToggleLockGuides },
            { label: 'Snap to Guides', shortcut: 'Shift+Ctrl+;', checked: snapToGuides, onClick: handlers.onToggleSnapToGuides },
            { label: 'Clear All Guides', disabled: guidesCount === 0, onClick: handlers.onClearGuides },
            { divider: true },
            { label: 'Pixel Grid', shortcut: "Ctrl+'", checked: showGrid, onClick: handlers.onToggleGrid },
            { divider: true },
            ...COMPOSITION_GUIDE_OPTIONS.map((g) => ({
              label: `Composition: ${g.label}`,
              checked: compositionGuide === g.id,
              onClick: () => handlers.onChangeCompositionGuide?.(g.id),
            })),
          ],
        },
        {
          label: 'Perspective Grid',
          children: (
            [
              ['none', 'Off'],
              ['1-point', '1-Point Perspective'],
              ['2-point', '2-Point Perspective'],
              ['3-point', '3-Point Perspective'],
              ['isometric', 'Isometric (30°)'],
            ] as const
          ).map(([m, lbl]) => ({
            label: lbl,
            checked: perspectiveGridMode === m,
            onClick: () => handlers.onChangePerspectiveGrid?.(m),
          })),
        },
        {
          label: 'Safe Frame Guides',
          children: (Object.keys(SAFE_FRAME_GUIDE_META) as SafeFrameGuide[]).map((sg) => ({
            label: SAFE_FRAME_GUIDE_META[sg].label,
            checked: safeFrameGuide === sg,
            onClick: () => handlers.onChangeSafeFrameGuide?.(sg),
          })),
        },
        {
          label: 'Proof Setup (Color Blindness / CMYK)',
          children: (Object.keys(PROOF_MODE_LABELS) as ProofMode[]).map((mode) => ({
            label: PROOF_MODE_LABELS[mode],
            checked: proofMode === mode,
            onClick: () => handlers.onChangeProofMode?.(mode),
          })),
        },
        {
          label: 'Brush Cursor Shape',
          children: CURSOR_STYLE_OPTIONS.map((opt) => ({
            label: opt.label,
            checked: cursorStyle === opt.id,
            onClick: () => handlers.onChangeCursorStyle(opt.id),
          })),
        },
        { divider: true },
        { label: `Canvas Paper & Surface${paperPresetLabel ? ` (${paperPresetLabel})` : ''}...`, onClick: handlers.onOpenPaperSurface },
      ],
    },
    {
      id: 'window',
      label: t.menu.window,
      items: [
        { label: 'Command Palette (Quick Search)', shortcut: 'Ctrl+K', onClick: handlers.onOpenCommandPalette },
        { label: 'Animation Timeline (Onion Skin & GIF)', checked: animationTimelineOpen, onClick: handlers.onToggleAnimationTimeline },
        { label: isRecordingAction ? '● Actions (Recording...)' : 'Actions (Macro Recorder & Player)...', onClick: handlers.onOpenActionsModal },
        { divider: true },
        {
          label: 'Arrange Document Windows',
          children: [
            { label: 'Float Active Document Window', onClick: handlers.onFloatActiveDocument },
            { label: 'Consolidate All Windows to Tabs', onClick: handlers.onConsolidateAllTabs },
            { label: 'Minimize Active Document', onClick: handlers.onMinimizeActiveDocument },
            {
              label: `Restore All Minimized${minimizedTabCount > 0 ? ` (${minimizedTabCount})` : ''}`,
              disabled: minimizedTabCount === 0,
              onClick: handlers.onRestoreAllMinimized,
            },
          ],
        },
        {
          label: 'Studio Panels',
          children: [
            { label: t.panels.navigator, onClick: () => handlers.onSwitchRightTab('navigator') },
            { label: t.panels.color, onClick: () => handlers.onSwitchRightTab('color') },
            { label: t.panels.layers, onClick: () => handlers.onSwitchRightTab('layers') },
            { label: t.panels.channels, onClick: () => handlers.onSwitchRightTab('channels') },
            { label: t.panels.properties, onClick: () => handlers.onSwitchRightTab('properties') },
            { label: t.panels.brushSettings, onClick: () => handlers.onSwitchRightTab('brush') },
            { label: t.panels.histogram, onClick: () => handlers.onSwitchRightTab('histogram') },
            { label: t.panels.paths, onClick: () => handlers.onSwitchRightTab('paths') },
            { label: t.panels.history, onClick: () => handlers.onSwitchRightTab('history') },
            { label: t.panels.collaborators, onClick: () => handlers.onSwitchRightTab('collab') },
          ],
        },
        { divider: true },
        { label: 'Floating Reference Window', checked: referenceWindowOpen, onClick: handlers.onToggleReferenceWindow },
        { label: 'Time-Lapse Process Replay...', onClick: handlers.onOpenTimelapse },
        { label: 'Floating Contextual Taskbar', checked: workspaceLayout.showFloatingBar, onClick: handlers.onToggleFloatingBar },
        { label: 'Tool Options Bar', checked: workspaceLayout.showOptionsBar, onClick: handlers.onToggleOptionsBar },
        { label: 'Swap Toolbar & Panels Left↔Right', onClick: handlers.onSwapWorkspaceSides },
        { label: 'Mobile Touch Workspace Mode', onClick: handlers.onToggleMobileWorkspace },
        { label: 'Reset Workspace Layout (1-Click)', onClick: handlers.onResetWorkspaceLayout },
        { divider: true },
        { label: showRightPanel ? 'Hide Right Panels' : 'Show Right Panels', onClick: handlers.onToggleRightPanel },
      ],
    },
    {
      id: 'help',
      label: t.menu.help,
      items: [
        { label: 'Keyboard Shortcuts Reference', onClick: handlers.onOpenShortcuts },
        { label: 'Studio Documentation & Diagnostics', onClick: handlers.onOpenDocsHelp },
      ],
    },
  ];

  const triggerItem = (item: MenuItemDef) => {
    if (item.disabled || !item.onClick) return;
    setOpenMenu(null);
    setOpenMenuPos(null);
    setActiveSubmenu(null);
    setMobileMenuOpen(false);
    item.onClick();
  };

  const openTopMenuFor = (id: string, el: HTMLButtonElement | null) => {
    const rect = el?.getBoundingClientRect();
    const left = rect ? Math.max(6, Math.min(window.innerWidth - 280, rect.left)) : 8;
    const top = rect ? rect.bottom + 4 : 32;
    setActiveSubmenu(null);
    setWorkspacePopoverOpen(false);
    setOpenMenu(id);
    setOpenMenuPos({ id, left, top });
  };

  const toggleWorkspacePopover = () => {
    setOpenMenu(null);
    setOpenMenuPos(null);
    setActiveSubmenu(null);
    setWorkspacePopoverOpen((prev) => {
      const next = !prev;
      if (next && layoutBtnRef.current) {
        const r = layoutBtnRef.current.getBoundingClientRect();
        const popoverW = 264;
        const right = Math.max(8, Math.min(window.innerWidth - popoverW - 8, window.innerWidth - r.right));
        const top = Math.min(window.innerHeight - 360, r.bottom + 4);
        setWorkspacePopoverPos({ top, right });
      }
      return next;
    });
  };

  const openSubmenuAt = (item: MenuItemDef, el: HTMLElement) => {
    if (!item.children || !item.label) {
      setActiveSubmenu(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const menuWidth = 264;
    const estHeight = Math.min(window.innerHeight - 32, item.children.length * 30 + 16);
    const fitsRight = r.right + menuWidth + 8 <= window.innerWidth;
    const left = fitsRight ? r.right + 2 : Math.max(8, r.left - menuWidth - 2);
    const top = Math.max(32, Math.min(window.innerHeight - estHeight - 8, r.top - 4));
    setActiveSubmenu({ label: item.label, items: item.children, left, top });
  };

  return (
    <header
      ref={barRef}
      role="menubar"
      aria-label="Application menu bar"
      className="h-8 min-h-8 max-h-8 bg-[var(--ps-bg-app)] border-b border-[var(--ps-border)] flex items-center justify-between px-1.5 shrink-0 overflow-hidden z-40 relative select-none"
    >
      {/* Left: Brand Shoal icon + wordmark + Desktop Menus */}
      <div className="flex items-center gap-0.5 min-w-0">
        <button
          type="button"
          onClick={handlers.onOpenCloudModal}
          aria-label="Shoal Home and Local Vault"
          className="flex items-center gap-1 mr-1.5 px-1 py-0.5 rounded-[4px] hover:bg-[var(--ps-bg-control)] transition shrink-0 cursor-pointer"
        >
          <ShoalLogo size={18} />
          <span className="text-[11px] font-bold tracking-tight text-[var(--ps-text)] hidden sm:inline">Shoal</span>
        </button>

        {/* Mobile menu button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label="Open application menu"
          aria-expanded={mobileMenuOpen}
          className="md:hidden p-1 rounded text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]"
        >
          <Menu className="w-3.5 h-3.5" />
        </button>

        {/* Desktop menu triggers */}
        <nav aria-label="Main menus" className="hidden md:flex items-center">
          {menus.map((m) => (
            <div key={m.id} className="relative">
              <button
                ref={(el) => {
                  menuBtnRefs.current[m.id] = el;
                }}
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu === m.id}
                onClick={() => {
                  if (openMenu === m.id) {
                    setOpenMenu(null);
                    setOpenMenuPos(null);
                    setActiveSubmenu(null);
                  } else {
                    openTopMenuFor(m.id, menuBtnRefs.current[m.id]);
                  }
                }}
                onMouseEnter={() => {
                  if (openMenu && openMenu !== m.id) {
                    openTopMenuFor(m.id, menuBtnRefs.current[m.id]);
                  }
                }}
                className={`px-1.5 py-0.5 text-[11px] leading-none rounded-[3px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  openMenu === m.id
                    ? 'bg-[var(--ps-accent)] text-white'
                    : 'text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
                }`}
              >
                {m.label}
              </button>
            </div>
          ))}
        </nav>

        {/* Portaled Desktop Top-Level Dropdown Menu (Never clipped behind toolbars or right panels) */}
        {openMenu &&
          openMenuPos &&
          typeof document !== 'undefined' &&
          (() => {
            const activeMenuDef = menus.find((m) => m.id === openMenu);
            if (!activeMenuDef) return null;
            return createPortal(
              <div
                ref={menuDropdownRef}
                role="menu"
                aria-label={`${activeMenuDef.label} menu`}
                style={{ left: openMenuPos.left, top: openMenuPos.top }}
                className="shoal-modal fixed min-w-[268px] max-h-[calc(100vh-44px)] overflow-y-auto py-1.5 rounded-lg z-[145]"
              >
                {activeMenuDef.items.map((item, idx) =>
                  item.divider ? (
                    <div key={`div_${idx}`} className="my-1 border-t border-[var(--ps-border-subtle)]" />
                  ) : item.children ? (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      aria-haspopup="menu"
                      aria-expanded={activeSubmenu?.label === item.label}
                      onMouseEnter={(e) => openSubmenuAt(item, e.currentTarget)}
                      onClick={(e) => openSubmenuAt(item, e.currentTarget)}
                      className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                        activeSubmenu?.label === item.label
                          ? 'bg-[var(--ps-accent)] text-white'
                          : 'text-[var(--ps-text)] hover:bg-[var(--ps-accent)] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <span className="w-3 text-center text-[11px]" />
                        <span>{item.label}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 opacity-80 shrink-0" />
                    </button>
                  ) : (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onMouseEnter={() => setActiveSubmenu(null)}
                      onClick={() => triggerItem(item)}
                      className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between gap-4 transition-colors ${
                        item.disabled
                          ? 'text-[var(--ps-text-dim)] cursor-not-allowed'
                          : 'text-[var(--ps-text)] hover:bg-[var(--ps-accent)] hover:text-white cursor-pointer'
                      }`}
                    >
                      <span className="flex items-center gap-2 whitespace-nowrap">
                        <span className="w-3 text-center text-[11px]">{item.checked ? '✓' : ''}</span>
                        <span>{item.label}</span>
                      </span>
                      {item.shortcut && (
                        <span className="text-[10px] font-mono-num opacity-70 whitespace-nowrap">{item.shortcut}</span>
                      )}
                    </button>
                  ),
                )}
              </div>,
              document.body,
            );
          })()}

        {/* Portaled Cascading Submenu Flyout */}
        {openMenu &&
          activeSubmenu &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              ref={submenuRef}
              role="menu"
              data-testid="cascading-submenu"
              aria-label={`${activeSubmenu.label} submenu`}
              className="shoal-modal fixed min-w-[264px] max-h-[calc(100vh-44px)] overflow-y-auto py-1.5 rounded-lg z-[150]"
              style={{ left: activeSubmenu.left, top: activeSubmenu.top }}
            >
              {activeSubmenu.items.map((sub, sIdx) =>
                sub.divider ? (
                  <div key={`subdiv_${sIdx}`} className="my-1 border-t border-[var(--ps-border-subtle)]" />
                ) : (
                  <button
                    key={sub.label}
                    type="button"
                    role="menuitem"
                    disabled={sub.disabled}
                    onClick={() => triggerItem(sub)}
                    className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between gap-4 transition-colors ${
                      sub.disabled
                        ? 'text-[var(--ps-text-dim)] cursor-not-allowed'
                        : 'text-[var(--ps-text)] hover:bg-[var(--ps-accent)] hover:text-white cursor-pointer'
                    }`}
                  >
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <span className="w-3 text-center text-[11px]">{sub.checked ? '✓' : ''}</span>
                      <span>{sub.label}</span>
                    </span>
                    {sub.shortcut && (
                      <span className="text-[10px] font-mono-num opacity-70 whitespace-nowrap">{sub.shortcut}</span>
                    )}
                  </button>
                ),
              )}
            </div>,
            document.body,
          )}
      </div>

      {/* Right: Offline indicator, PWA Install, Local Vault, Shared Workspace Switcher */}
      <div className="flex items-center gap-1 shrink-0">
        {!isOnline && (
          <span className="flex items-center gap-1 text-[10.5px] text-amber-400 px-1 whitespace-nowrap">
            <WifiOff className="w-3 h-3" />
            <span className="hidden sm:inline">{t.common.offline}</span>
          </span>
        )}

        {!isInstalled && (isInstallable || isIOS) && (
          <button
            type="button"
            onClick={() => (isInstallable ? install() : setShowIOSInstall(true))}
            className="flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span className="hidden sm:inline">{t.actions.installApp}</span>
          </button>
        )}

        {/* Quick Command Search (Ctrl+K) */}
        <button
          type="button"
          onClick={handlers.onOpenCommandPalette}
          aria-label="Open Command Palette (Ctrl+K)"
          title="Command Palette (Ctrl+K)"
          className="hidden sm:flex items-center gap-1 px-2 py-0.5 text-[10.5px] rounded-full bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] border border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Search className="w-2.5 h-2.5 text-[var(--ps-accent-bright)]" />
          <span className="hidden lg:inline">Search</span>
          <kbd className="text-[9px] font-mono-num opacity-75">Ctrl+K</kbd>
        </button>

        {/* Modular Workspace Layout Switcher + 1-Click Reset */}
        <div className="relative">
          <button
            ref={layoutBtnRef}
            type="button"
            onClick={toggleWorkspacePopover}
            data-testid="workspace-layout-btn"
            aria-label="Workspace Layout Presets and Reset"
            aria-expanded={workspacePopoverOpen}
            title="Rearrange Workspace / Presets / Reset UI"
            className={`flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              workspacePopoverOpen
                ? 'bg-[var(--ps-accent)] text-white'
                : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
            }`}
          >
            <LayoutGrid className="w-3 h-3" />
            <span className="hidden xl:inline">Layout</span>
          </button>

          {workspacePopoverOpen &&
            typeof document !== 'undefined' &&
            createPortal(
              <div
                ref={workspacePopoverRef}
                data-testid="workspace-layout-popover"
                role="dialog"
                aria-label="Modular Workspace Layout"
                style={{ top: workspacePopoverPos.top, right: workspacePopoverPos.right }}
                className="shoal-modal fixed w-64 max-h-[calc(100vh-44px)] overflow-y-auto rounded-lg p-2.5 space-y-2 z-[150] text-[11px]"
              >
                <div className="flex items-center justify-between pb-1 border-b border-[var(--ps-border-subtle)]">
                  <span className="font-semibold text-[var(--ps-text)]">Modular Workspace</span>
                  <button
                    type="button"
                    onClick={() => {
                      handlers.onResetWorkspaceLayout();
                      setWorkspacePopoverOpen(false);
                    }}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[10px] font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" /> Reset UI
                  </button>
                </div>
                <div className="space-y-1">
                  {WORKSPACE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`workspace-preset-${preset.id}`}
                      onClick={() => {
                        handlers.onSelectWorkspacePreset(preset.id);
                        setWorkspacePopoverOpen(false);
                      }}
                      className={`w-full px-2 py-1.5 rounded text-left cursor-pointer transition-colors ${
                        workspaceLayout.presetId === preset.id
                          ? 'bg-[var(--ps-accent-soft)] border border-[var(--ps-accent)] text-[var(--ps-text)]'
                          : 'hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
                      }`}
                    >
                      <div className="font-semibold text-[var(--ps-text)]">{preset.name}</div>
                      <div className="text-[9px] text-[var(--ps-text-dim)]">{preset.subtitle}</div>
                    </button>
                  ))}
                </div>
                <div className="pt-1.5 border-t border-[var(--ps-border-subtle)] space-y-1">
                  <button
                    type="button"
                    data-testid="workspace-swap-sides-btn"
                    onClick={handlers.onSwapWorkspaceSides}
                    className="w-full px-2 py-1.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-between cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <ArrowLeftRight className="w-3 h-3 text-[var(--ps-accent-bright)]" />
                      Swap Toolbar &amp; Panels
                    </span>
                    <span className="text-[9px] font-mono-num uppercase text-[var(--ps-text-muted)]">
                      {workspaceLayout.toolbarSide === 'left' ? 'L→R' : 'R→L'}
                    </span>
                  </button>
                  <label className="flex items-center justify-between px-2 py-1 rounded hover:bg-[var(--ps-bg-control)] cursor-pointer">
                    <span>Floating Contextual Bar</span>
                    <input
                      type="checkbox"
                      checked={workspaceLayout.showFloatingBar}
                      onChange={handlers.onToggleFloatingBar}
                    />
                  </label>
                  <p className="text-[9px] text-[var(--ps-text-dim)] px-1 pt-0.5">
                    Tip: Drag any dock panel grip handle or click ↑↓ to rearrange your studio.
                  </p>
                </div>
              </div>,
              document.body,
            )}
        </div>

        <button
          type="button"
          onClick={handlers.onOpenPreferences}
          aria-label="Studio Settings and Preferences"
          title="Studio Settings (Appearance, Cursors, Tablet, Performance)"
          className="flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="w-3 h-3 text-[var(--ps-accent-bright)]" />
          <span className="hidden xl:inline">Settings</span>
        </button>

        <button
          type="button"
          onClick={handlers.onOpenCloudModal}
          aria-label={user ? `Vault and account ${user.name}` : 'Local Vault and optional cloud backup'}
          className="flex items-center gap-1 px-1.5 py-0.5 text-[10.5px] font-medium rounded text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {user ? <Cloud className="w-3 h-3 text-[var(--ps-accent-bright)]" /> : <HardDrive className="w-3 h-3" />}
          <span className="hidden sm:inline max-w-[92px] truncate">{user ? user.name : 'Vault'}</span>
        </button>

        {/* Workspace Switcher: Personal vs Shared Workspace (XXXX-XXXX) */}
        <button
          type="button"
          data-testid="shared-workspace-btn"
          onClick={handlers.onOpenCollabModal}
          aria-label="Switch between Personal and Shared Workspace"
          className={`flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold rounded-[4px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            workspaceMode === 'shared'
              ? 'bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white'
              : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] border border-[var(--ps-border-subtle)]'
          }`}
        >
          <Users className="w-3 h-3" />
          <span>{workspaceMode === 'shared' && workspaceCode ? `Shared: ${workspaceCode}` : 'Personal'}</span>
          {workspaceMode === 'shared' && peerCount > 0 && (
            <span className="font-mono-num text-[9.5px] opacity-90">({peerCount + 1})</span>
          )}
        </button>

        <button
          type="button"
          onClick={handlers.onToggleRightPanel}
          aria-label={showRightPanel ? 'Collapse panels drawer' : 'Expand panels drawer'}
          className="lg:hidden p-1 rounded text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]"
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mobile slide-down menu drawer (Portaled above toolbars) */}
      {mobileMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={mobileMenuRef}
            className="md:hidden fixed left-0 right-0 top-8 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border-subtle)] shadow-2xl max-h-[70vh] overflow-y-auto studio-scroll-stable z-[150] p-2 space-y-2"
          >
            {menus.map((m) => (
              <div key={m.id} className="border-b border-[var(--ps-border-subtle)] pb-2 last:border-b-0">
                <div className="text-[11px] font-semibold text-[var(--ps-text-muted)] px-2 py-1">{m.label}</div>
                <div className="grid grid-cols-2 gap-1">
                  {m.items
                    .flatMap((it) => (it.children ? it.children : [it]))
                    .filter((it) => !it.divider && it.label)
                    .map((item, mIdx) => (
                      <button
                        key={`${item.label}_${mIdx}`}
                        type="button"
                        disabled={item.disabled}
                        onClick={() => triggerItem(item)}
                        className="px-2 py-1.5 text-left text-[12px] rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white truncate disabled:opacity-40"
                      >
                        {item.label}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>,
          document.body,
        )}

      {/* iOS Safari Install Guide */}
      {showIOSInstall && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-lg bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] p-5 space-y-3">
            <h2 className="text-sm font-semibold">Install Shoal on iOS</h2>
            <p className="text-xs text-[var(--ps-text-muted)] leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.<br />
              2. Scroll down and select <strong>Add to Home Screen</strong> for full offline studio mode.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSInstall(false)}
              className="w-full py-2 text-xs font-medium bg-[var(--ps-accent)] text-white rounded"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
