import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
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
import type { AuthUser, CursorStyle, FilterDialogType, LocaleCode } from '../types/editor';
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
}

interface MenuItemDef {
  label?: string;
  shortcut?: string;
  divider?: boolean;
  disabled?: boolean;
  checked?: boolean;
  onClick?: () => void;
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
  cursorStyle: CursorStyle;
  showRightPanel: boolean;
  workspaceLayout: WorkspaceLayoutState;
  isOnline: boolean;
  workspaceMode: 'personal' | 'shared';
  workspaceCode: string | null;
  peerCount: number;
  compositionGuide?: CompositionGuideType;
  referenceWindowOpen?: boolean;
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
  cursorStyle,
  showRightPanel,
  workspaceLayout,
  isOnline,
  workspaceMode,
  workspaceCode,
  peerCount,
  compositionGuide = 'none',
  referenceWindowOpen = false,
  handlers,
}) => {
  const t = getTranslations(locale);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [workspacePopoverOpen, setWorkspacePopoverOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showIOSInstall, setShowIOSInstall] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  useEffect(() => {
    const onDocDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setWorkspacePopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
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
        { label: 'Paste (or Clipboard Image)', shortcut: 'Ctrl+V', onClick: handlers.onPaste },
        { divider: true },
        { label: 'Free Transform', shortcut: 'Ctrl+T', onClick: handlers.onFreeTransform },
        { label: 'Content-Aware Fill...', shortcut: 'Shift+F5', onClick: handlers.onContentAwareFill },
        { label: 'Stroke Selection...', onClick: handlers.onStrokeSelection },
        { label: 'Fill with Foreground', shortcut: 'Alt+Backspace', onClick: handlers.onFillForeground },
        { label: 'Fill with Background', shortcut: 'Ctrl+Backspace', onClick: handlers.onFillBackground },
        { label: 'Clear Selection / Layer', shortcut: 'Delete', onClick: handlers.onClearLayer },
        { divider: true },
        { label: t.actions.shortcuts, onClick: handlers.onOpenShortcuts },
        { label: t.actions.customizeToolbar, onClick: handlers.onOpenCustomizeToolbar },
        { label: 'Purge RAM & Brush Caches...', onClick: handlers.onPurgeMemory },
        { label: 'Studio Settings & Preferences...', onClick: handlers.onOpenPreferences },
      ],
    },
    {
      id: 'image',
      label: t.menu.image,
      items: [
        { label: 'Duplicate Document (New Tab)', onClick: handlers.onDuplicateDocument },
        { label: 'Image Trace to Editable Vector...', shortcut: 'Shift+Ctrl+K', onClick: handlers.onOpenVectorTrace },
        { divider: true },
        { label: 'Adjustments: Curves...', shortcut: 'Ctrl+M', onClick: handlers.onOpenCurves },
        { label: 'Adjustments: Levels...', shortcut: 'Ctrl+L', onClick: () => handlers.onOpenFilter('levels') },
        { label: 'Adjustments: Brightness / Contrast...', onClick: () => handlers.onOpenFilter('brightness-contrast') },
        { label: 'Adjustments: Hue / Saturation...', shortcut: 'Ctrl+U', onClick: () => handlers.onOpenFilter('hue-saturation') },
        { label: 'Adjustments: Color Balance...', onClick: () => handlers.onOpenFilter('color-balance') },
        { label: 'Adjustments: Black & White (6-Channel)...', onClick: () => handlers.onOpenFilter('black-and-white') },
        { label: 'Adjustments: Channel Mixer...', onClick: () => handlers.onOpenFilter('channel-mixer') },
        { label: 'Adjustments: Selective Color...', onClick: () => handlers.onOpenFilter('selective-color') },
        { label: 'Adjustments: Shadows / Highlights...', onClick: () => handlers.onOpenFilter('shadows-highlights') },
        { label: 'Adjustments: Match Color...', onClick: handlers.onOpenMatchColor },
        { label: 'Adjustments: Threshold...', onClick: () => handlers.onOpenFilter('threshold') },
        { label: 'Adjustments: Posterize...', onClick: () => handlers.onOpenFilter('posterize') },
        { label: 'Adjustments: Equalize Histogram', onClick: () => handlers.onQuickFilter('equalize') },
        { divider: true },
        { label: 'Auto Tone', onClick: () => handlers.onQuickFilter('auto-tone') },
        { label: 'Auto Color (Neutral Balance)', onClick: () => handlers.onQuickFilter('auto-color') },
        { label: 'Auto Contrast', onClick: () => handlers.onQuickFilter('auto-contrast') },
        { label: 'Desaturate (Grayscale)', onClick: () => handlers.onQuickFilter('grayscale') },
        { label: 'Invert Colors', shortcut: 'Ctrl+I', onClick: () => handlers.onQuickFilter('invert') },
        { label: 'Warm Sepia Tone', onClick: () => handlers.onQuickFilter('sepia') },
        { divider: true },
        { label: 'Crop to Selection', onClick: handlers.onCropToSelection },
        { label: 'Trim Transparent Pixels', onClick: handlers.onTrimTransparent },
        { label: 'Image Size...', shortcut: 'Alt+Ctrl+I', onClick: handlers.onOpenImageSize },
        { label: 'Canvas Size...', shortcut: 'Alt+Ctrl+C', onClick: handlers.onOpenCanvasSize },
        { label: 'Flip Canvas Horizontal', onClick: () => handlers.onFlipCanvas('horizontal') },
        { label: 'Flip Canvas Vertical', onClick: () => handlers.onFlipCanvas('vertical') },
        { label: 'Rotate Canvas 90° CW', onClick: handlers.onRotateCanvas90 },
        { label: 'Rotate Canvas 90° CCW', onClick: handlers.onRotateCanvasCCW },
        { label: 'Rotate Canvas 180°', onClick: handlers.onRotateCanvas180 },
      ],
    },
    {
      id: 'layer',
      label: t.menu.layer,
      items: [
        { label: 'New Raster Layer', shortcut: 'Shift+Ctrl+N', onClick: handlers.onAddLayer },
        { label: 'Import Image / File as Layer...', shortcut: 'Shift+Ctrl+P', onClick: handlers.onPlaceFileAsLayer },
        { label: 'New Vector Layer', onClick: handlers.onAddVectorLayer },
        { label: 'New Type Layer', onClick: handlers.onAddTextLayer },
        { label: 'Add / Edit Layer Mask', onClick: handlers.onAddOrToggleMask },
        { label: 'Toggle Layer Alpha Lock', shortcut: '/', onClick: handlers.onToggleAlphaLock },
        { label: 'Toggle Layer Position Lock', onClick: handlers.onTogglePositionLock },
        { label: 'Create / Release Clipping Mask', shortcut: 'Alt+Ctrl+G', onClick: handlers.onToggleClippingMask },
        { label: 'Solo / Unsolo Active Layer', shortcut: 'Alt+Click Eye', onClick: handlers.onSoloActiveLayer },
        { divider: true },
        { label: 'Duplicate Layer', shortcut: 'Ctrl+J', onClick: handlers.onDuplicateLayer },
        { label: 'Rasterize Active Layer', onClick: handlers.onRasterizeLayer },
        { label: 'Delete Layer', onClick: handlers.onDeleteLayer },
        { label: 'Delete All Hidden Layers', onClick: handlers.onDeleteHiddenLayers },
        { divider: true },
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
        { label: 'Open Character Properties', onClick: () => handlers.onSwitchRightTab('properties') },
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
        { label: 'Modify: Expand / Contract / Feather / Border...', onClick: () => handlers.onOpenSelectModify?.('expand') },
        { label: 'Grow Selection (Contiguous)', onClick: handlers.onSelectGrow },
        { label: 'Select Similar Colors (Document-Wide)', onClick: handlers.onSelectSimilar },
        { divider: true },
        { label: 'Select Subject (Auto Cutout)', onClick: handlers.onSelectSubject },
        { label: 'Remove Background (1-Click Mask)', onClick: handlers.onRemoveBackground },
        { label: 'Select Active Layer Pixels', shortcut: 'Ctrl+Click Thumb', onClick: handlers.onSelectActiveLayerPixels },
        { divider: true },
        { label: 'Select & Mask / Refine Edge...', onClick: handlers.onOpenRefineEdge },
        { label: 'Color Range...', onClick: handlers.onOpenColorRange },
        { label: 'Create Layer Mask from Selection', onClick: handlers.onCreateMaskFromSelection },
      ],
    },
    {
      id: 'filter',
      label: t.menu.filter,
      items: [
        { label: 'Camera Raw Filter...', shortcut: 'Shift+Ctrl+A', onClick: handlers.onOpenCameraRaw },
        { label: 'Liquify...', shortcut: 'Shift+Ctrl+X', onClick: handlers.onOpenLiquify },
        { divider: true },
        { label: 'Blur: Gaussian Blur...', onClick: () => handlers.onOpenFilter('gaussian-blur') },
        { label: 'Blur: Motion Blur...', onClick: () => handlers.onOpenFilter('motion-blur') },
        { label: 'Blur: Radial Blur (Spin / Zoom)...', onClick: () => handlers.onOpenFilter('radial-blur') },
        { label: 'Blur: Surface Blur (Edge-Preserving)...', onClick: () => handlers.onOpenFilter('surface-blur') },
        { divider: true },
        { label: 'Distort: Spherize / Pinch...', onClick: () => handlers.onOpenFilter('spherize') },
        { label: 'Distort: Twirl...', onClick: () => handlers.onOpenFilter('twirl') },
        { label: 'Distort: Wave...', onClick: () => handlers.onOpenFilter('wave') },
        { divider: true },
        { label: 'Render: Clouds (FG / BG)', onClick: () => handlers.onQuickFilter('clouds') },
        { label: 'Render: Difference Clouds', onClick: () => handlers.onQuickFilter('difference-clouds') },
        { divider: true },
        { label: 'Sharpen: Unsharp Mask...', onClick: () => handlers.onOpenFilter('sharpen') },
        { label: 'Other: High Pass (Frequency Sep)...', onClick: () => handlers.onOpenFilter('high-pass') },
        { label: 'Other: Offset (Seamless Tile Wrap)...', onClick: () => handlers.onOpenFilter('offset') },
        { divider: true },
        { label: 'Noise: Add Noise...', onClick: () => handlers.onOpenFilter('noise') },
        { label: 'Pixelate: Mosaic...', onClick: () => handlers.onOpenFilter('pixelate') },
        { label: 'Pixelate: Halftone Screen...', onClick: () => handlers.onOpenFilter('halftone') },
        { divider: true },
        { label: 'Stylize: Oil Paint...', onClick: () => handlers.onOpenFilter('oil-paint') },
        { label: 'Stylize: Emboss...', onClick: () => handlers.onOpenFilter('emboss') },
        { label: 'Stylize: Find Edges', onClick: () => handlers.onQuickFilter('find-edges') },
        { label: 'Lens: Chromatic Aberration...', onClick: () => handlers.onOpenFilter('chromatic-aberration') },
        { label: 'Lens: Vignette...', onClick: () => handlers.onOpenFilter('vignette') },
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
        { label: 'Rulers (Drag to pull Guides)', shortcut: 'Ctrl+R', checked: showRulers, onClick: handlers.onToggleRulers },
        { label: 'New Guide Layout (Columns / Rows / Margins)...', onClick: handlers.onOpenNewGuideLayout },
        { label: `Show Guides${guidesCount > 0 ? ` (${guidesCount})` : ''}`, shortcut: 'Ctrl+;', checked: showGuides, onClick: handlers.onToggleGuides },
        { label: 'Lock Guides', shortcut: 'Alt+Ctrl+;', checked: lockGuides, onClick: handlers.onToggleLockGuides },
        { label: 'Snap to Guides', shortcut: 'Shift+Ctrl+;', checked: snapToGuides, onClick: handlers.onToggleSnapToGuides },
        { label: 'Clear All Guides', disabled: guidesCount === 0, onClick: handlers.onClearGuides },
        { label: 'Pixel Grid', shortcut: "Ctrl+'", checked: showGrid, onClick: handlers.onToggleGrid },
        { divider: true },
        { label: 'Flip View Horizontal (Non-Destructive)', shortcut: 'Shift+H', checked: viewFlipX, onClick: handlers.onToggleViewFlip },
        { label: 'Grayscale Value Check (Artist Proof)', shortcut: 'Shift+Y', checked: grayscaleProof, onClick: handlers.onToggleGrayscaleProof },
        { label: 'Reset Canvas View Rotation (0°)', onClick: handlers.onResetViewRotation },
        { divider: true },
        ...COMPOSITION_GUIDE_OPTIONS.map((g) => ({
          label: `Guide: ${g.label}`,
          checked: compositionGuide === g.id,
          onClick: () => handlers.onChangeCompositionGuide?.(g.id),
        })),
        { divider: true },
        ...CURSOR_STYLE_OPTIONS.map((opt) => ({
          label: `Cursor: ${opt.label}`,
          checked: cursorStyle === opt.id,
          onClick: () => handlers.onChangeCursorStyle(opt.id),
        })),
      ],
    },
    {
      id: 'window',
      label: t.menu.window,
      items: [
        { label: 'Command Palette (Quick Search)', shortcut: 'Ctrl+K', onClick: handlers.onOpenCommandPalette },
        { label: isRecordingAction ? '● Actions (Recording...)' : 'Actions (Macro Recorder & Player)...', onClick: handlers.onOpenActionsModal },
        { divider: true },
        { label: 'Arrange: Float Active Document Window', onClick: handlers.onFloatActiveDocument },
        { label: 'Arrange: Consolidate All Windows to Tabs', onClick: handlers.onConsolidateAllTabs },
        { label: 'Arrange: Minimize Active Document', onClick: handlers.onMinimizeActiveDocument },
        {
          label: `Arrange: Restore All Minimized${minimizedTabCount > 0 ? ` (${minimizedTabCount})` : ''}`,
          disabled: minimizedTabCount === 0,
          onClick: handlers.onRestoreAllMinimized,
        },
        { divider: true },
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
    setMobileMenuOpen(false);
    item.onClick();
  };

  return (
    <header
      ref={barRef}
      role="menubar"
      aria-label="Application menu bar"
      className="h-7 bg-[var(--ps-bg-app)] border-b border-[var(--ps-border)] flex items-center justify-between px-1.5 shrink-0 z-40 relative"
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
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={openMenu === m.id}
                onClick={() => setOpenMenu((cur) => (cur === m.id ? null : m.id))}
                onMouseEnter={() => {
                  if (openMenu && openMenu !== m.id) setOpenMenu(m.id);
                }}
                className={`px-1.5 py-0.5 text-[11px] leading-none rounded-[3px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  openMenu === m.id
                    ? 'bg-[var(--ps-accent)] text-white'
                    : 'text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
                }`}
              >
                {m.label}
              </button>

              {openMenu === m.id && (
                <div
                  role="menu"
                  aria-label={`${m.label} menu`}
                  className="absolute left-0 top-full mt-0.5 min-w-[245px] py-1 bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded shadow-2xl z-50"
                >
                  {m.items.map((item, idx) =>
                    item.divider ? (
                      <div key={`div_${idx}`} className="my-1 border-t border-[var(--ps-border-subtle)]" />
                    ) : (
                      <button
                        key={item.label}
                        type="button"
                        role="menuitem"
                        disabled={item.disabled}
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
                </div>
              )}
            </div>
          ))}
        </nav>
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
            type="button"
            onClick={() => {
              setOpenMenu(null);
              setWorkspacePopoverOpen((v) => !v);
            }}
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

          {workspacePopoverOpen && (
            <div className="shoal-glass absolute right-0 top-full mt-1 w-64 rounded-lg p-2.5 space-y-2 z-50 text-[11px]">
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
            </div>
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

      {/* Mobile slide-down menu drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden absolute left-0 right-0 top-7 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border-subtle)] shadow-2xl max-h-[70vh] overflow-y-auto z-50 p-2 space-y-2">
          {menus.map((m) => (
            <div key={m.id} className="border-b border-[var(--ps-border-subtle)] pb-2 last:border-b-0">
              <div className="text-[11px] font-semibold text-[var(--ps-text-muted)] px-2 py-1">{m.label}</div>
              <div className="grid grid-cols-2 gap-1">
                {m.items
                  .filter((it) => !it.divider && it.label)
                  .map((item) => (
                    <button
                      key={item.label}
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
        </div>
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
