import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  Crosshair,
  Eraser,
  Eye,
  EyeOff,
  Maximize2,
  Paintbrush,
  Pen,
  RotateCcw,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import type {
  BrushSettings,
  CursorOptions,
  CursorStyle,
  FreeTransformState,
  LocaleCode,
  SpongeMode,
  SymmetryMode,
  TextPathMode,
  TextWarpStyle,
  ToolId,
  TracingReferenceState,
  TransformMode,
  VectorBooleanOp,
  WarpPresetId,
} from '../types/editor';
import {
  applyWarpPresetToMesh,
  createDefaultCorners,
  createDefaultMeshPoints,
} from '../engine/warpMesh';
import { TEXT_WARP_LABELS } from '../engine/studioSuiteNext20';
import { BRUSH_PRESETS, createDefaultBrushSettings } from '../engine/brush';
import type { BrushPreset } from '../engine/brush';
import {
  CURSOR_ACCENT_PRESETS,
  CURSOR_STYLE_OPTIONS,
  DEFAULT_CURSOR_OPTIONS,
} from '../engine/cursorPreview';
import { GRADIENT_PRESETS } from '../engine/color';
import type { TabletSettings } from '../engine/tablet';
import { getTranslations } from '../i18n/translations';

export interface ShapeToolOptions {
  fillEnabled: boolean;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  cornerRadius: number;
  sides: number;
}

export interface TextToolOptions {
  fontFamily: string;
  fontSize: number;
  fontWeight: '400' | '600' | '700';
  fontStyle: 'normal' | 'italic';
  align: 'left' | 'center' | 'right';
  letterSpacing?: number;
  lineHeight?: number;
  warpStyle?: TextWarpStyle;
  warpBend?: number;
  pathMode?: TextPathMode;
  pathRadius?: number;
  pathOffset?: number;
  pathFlip?: boolean;
  strokeColor?: string;
  strokeWidth?: number;
}

interface OptionsBarProps {
  locale: LocaleCode;
  activeTool: ToolId;
  brush: BrushSettings;
  customBrushes?: BrushPreset[];
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  onOpenBrushStudio?: () => void;
  tabletSettings: TabletSettings;
  onChangeTabletSettings: (patch: Partial<TabletSettings>) => void;
  liveStylusInfo: { active: boolean; pressure: number; tiltX: number; tiltY: number; pointerType: string };
  symmetry: SymmetryMode;
  onChangeSymmetry: (m: SymmetryMode) => void;
  autoSelectLayer: boolean;
  onToggleAutoSelectLayer: () => void;
  sampleAllLayers: boolean;
  onToggleSampleAllLayers: () => void;
  editingMask: boolean;
  onToggleEditingMask: () => void;
  shapeOpts: ShapeToolOptions;
  onChangeShapeOpts: (patch: Partial<ShapeToolOptions>) => void;
  textOpts: TextToolOptions;
  onChangeTextOpts: (patch: Partial<TextToolOptions>) => void;
  tolerance: number;
  onChangeTolerance: (v: number) => void;
  gradientPresetId: string;
  onChangeGradientPreset: (id: string) => void;
  gradientRadial: boolean;
  onToggleGradientRadial: () => void;
  hasSelection: boolean;
  onDeselect: () => void;
  hasPendingCrop: boolean;
  onApplyCrop: () => void;
  onCancelCrop: () => void;
  hasPendingPenPath: boolean;
  onCommitPenPath: (closed: boolean) => void;
  onCancelPenPath: () => void;
  freeTransform: FreeTransformState | null;
  onChangeFreeTransform: (patch: Partial<FreeTransformState>) => void;
  onCommitFreeTransform: () => void;
  onCancelFreeTransform: () => void;
  tracingRef: TracingReferenceState;
  onChangeTracingRef: (patch: Partial<TracingReferenceState>) => void;
  onOpenVectorTrace: () => void;
  onAlignLayer: (dir: 'left' | 'centerX' | 'right' | 'top' | 'centerY' | 'bottom') => void;
  onZoomFit: () => void;
  onZoom100: () => void;
  cursorStyle: CursorStyle;
  onChangeCursorStyle: (c: CursorStyle) => void;
  cursorOptions?: CursorOptions;
  onChangeCursorOptions?: (patch: Partial<CursorOptions>) => void;
  spongeMode: SpongeMode;
  onChangeSpongeMode: (m: SpongeMode) => void;
  viewRotationDeg: number;
  onChangeViewRotation: (deg: number) => void;
  quickSelectMode?: 'add' | 'subtract';
  onChangeQuickSelectMode?: (m: 'add' | 'subtract') => void;
  onOpenRefineEdge?: () => void;
  clonePickMode?: boolean;
  onToggleClonePickMode?: () => void;
  fgColor?: string;
  onChangeFgColor?: (color: string) => void;
  isEditingText?: boolean;
  onCommitTextEdit?: () => void;
  onCancelTextEdit?: () => void;
  quickMaskActive?: boolean;
  onToggleQuickMask?: () => void;
  historyBrushSourceLabel?: string;
  selectedLayerCount?: number;
  onDistributeLayers?: (axis: 'horizontal' | 'vertical') => void;
  onToggleLinkSelectedLayers?: () => void;
  quickShapeEnabled?: boolean;
  onToggleQuickShape?: () => void;
  bgEraserProtectFg?: boolean;
  onToggleBgEraserProtectFg?: () => void;
  hasMeasureLine?: boolean;
  onStraightenHorizon?: () => void;
  onVectorBoolean?: (op: VectorBooleanOp) => void;
}

const FONT_FAMILIES = [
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
];

export const OptionsBar: React.FC<OptionsBarProps> = ({
  locale,
  activeTool,
  brush,
  customBrushes = [],
  onChangeBrush,
  onOpenBrushStudio,
  tabletSettings,
  onChangeTabletSettings,
  liveStylusInfo,
  symmetry,
  onChangeSymmetry,
  autoSelectLayer,
  onToggleAutoSelectLayer,
  sampleAllLayers,
  onToggleSampleAllLayers,
  editingMask,
  onToggleEditingMask,
  shapeOpts,
  onChangeShapeOpts,
  textOpts,
  onChangeTextOpts,
  tolerance,
  onChangeTolerance,
  gradientPresetId,
  onChangeGradientPreset,
  gradientRadial,
  onToggleGradientRadial,
  hasSelection,
  onDeselect,
  hasPendingCrop,
  onApplyCrop,
  onCancelCrop,
  hasPendingPenPath,
  onCommitPenPath,
  onCancelPenPath,
  freeTransform,
  onChangeFreeTransform,
  onCommitFreeTransform,
  onCancelFreeTransform,
  tracingRef,
  onChangeTracingRef,
  onOpenVectorTrace,
  onAlignLayer,
  onZoomFit,
  onZoom100,
  cursorStyle,
  onChangeCursorStyle,
  cursorOptions = DEFAULT_CURSOR_OPTIONS,
  onChangeCursorOptions,
  spongeMode,
  onChangeSpongeMode,
  viewRotationDeg,
  onChangeViewRotation,
  quickSelectMode = 'add',
  onChangeQuickSelectMode,
  onOpenRefineEdge,
  clonePickMode = false,
  onToggleClonePickMode,
  fgColor = '#000000',
  onChangeFgColor,
  isEditingText = false,
  onCommitTextEdit,
  onCancelTextEdit,
  quickMaskActive = false,
  onToggleQuickMask,
  historyBrushSourceLabel,
  selectedLayerCount = 1,
  onDistributeLayers,
  onToggleLinkSelectedLayers,
  quickShapeEnabled = false,
  onToggleQuickShape,
  bgEraserProtectFg = true,
  onToggleBgEraserProtectFg,
  hasMeasureLine = false,
  onStraightenHorizon,
  onVectorBoolean,
}) => {
  const t = getTranslations(locale);
  const [cursorPopoverOpen, setCursorPopoverOpen] = useState(false);
  const cursorBtnRef = useRef<HTMLButtonElement>(null);
  const cursorPopoverRef = useRef<HTMLDivElement>(null);
  const [cursorPopoverPos, setCursorPopoverPos] = useState<{ left: number; top: number }>({ left: 300, top: 64 });

  useEffect(() => {
    if (!cursorPopoverOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        cursorPopoverRef.current &&
        !cursorPopoverRef.current.contains(target) &&
        cursorBtnRef.current &&
        !cursorBtnRef.current.contains(target)
      ) {
        setCursorPopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCursorPopoverOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [cursorPopoverOpen]);

  const activeCursorMeta = CURSOR_STYLE_OPTIONS.find((o) => o.id === cursorStyle) || CURSOR_STYLE_OPTIONS[0];
  const isBrushLike =
    activeTool === 'brush' ||
    activeTool === 'pencil' ||
    activeTool === 'color-replace' ||
    activeTool === 'history-brush' ||
    activeTool === 'red-eye' ||
    activeTool === 'eraser' ||
    activeTool === 'bg-eraser' ||
    activeTool === 'clone' ||
    activeTool === 'healing' ||
    activeTool === 'blur-tool' ||
    activeTool === 'sharpen-tool' ||
    activeTool === 'smudge' ||
    activeTool === 'dodge' ||
    activeTool === 'burn' ||
    activeTool === 'sponge';

  const isShapeLike =
    activeTool === 'shape-rect' ||
    activeTool === 'shape-ellipse' ||
    activeTool === 'shape-line' ||
    activeTool === 'shape-polygon' ||
    activeTool === 'shape-splat' ||
    activeTool === 'pen' ||
    activeTool === 'path-select';

  // Free Transform contextual options override the bar just like Adobe Photoshop
  if (freeTransform) {
    const mode: TransformMode = freeTransform.mode || 'affine';
    const switchTransformMode = (nextMode: TransformMode) => {
      const w = Math.max(1, freeTransform.width * freeTransform.scaleX);
      const h = Math.max(1, freeTransform.height * freeTransform.scaleY);
      if (nextMode === 'perspective') {
        onChangeFreeTransform({
          mode: 'perspective',
          corners: freeTransform.corners || createDefaultCorners(w, h),
        });
      } else if (nextMode === 'mesh') {
        onChangeFreeTransform({
          mode: 'mesh',
          meshPoints: freeTransform.meshPoints || createDefaultMeshPoints(w, h),
          warpPreset: freeTransform.warpPreset || 'custom',
        });
      } else {
        onChangeFreeTransform({ mode: 'affine' });
      }
    };

    const handleWarpPreset = (preset: WarpPresetId) => {
      const w = Math.max(1, freeTransform.width * freeTransform.scaleX);
      const h = Math.max(1, freeTransform.height * freeTransform.scaleY);
      onChangeFreeTransform({
        mode: 'mesh',
        warpPreset: preset,
        meshPoints: applyWarpPresetToMesh(w, h, preset, 0.24),
      });
    };

    const handleResetWarp = () => {
      const w = Math.max(1, freeTransform.width * freeTransform.scaleX);
      const h = Math.max(1, freeTransform.height * freeTransform.scaleY);
      if (mode === 'perspective') {
        onChangeFreeTransform({ corners: createDefaultCorners(w, h) });
      } else if (mode === 'mesh') {
        onChangeFreeTransform({
          warpPreset: 'custom',
          meshPoints: createDefaultMeshPoints(w, h),
        });
      } else {
        onChangeFreeTransform({ scaleX: 1, scaleY: 1, rotationDeg: 0 });
      }
    };

    return (
      <div
        role="toolbar"
        aria-label="Free Transform options bar"
        data-testid="free-transform-options-bar"
        className="h-8 min-h-8 max-h-8 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border)] flex items-center gap-2 px-2 text-[10.5px] overflow-x-auto no-scrollbar shrink-0 z-30 select-none"
      >
        <span className="font-semibold text-[var(--ps-accent-bright)] whitespace-nowrap shrink-0 pr-2 border-r border-[var(--ps-border-subtle)]">
          Free Transform
        </span>

        {/* Transform Mode Switcher */}
        <div className="flex items-center rounded bg-[var(--ps-bg-control)] p-0.5 border border-[var(--ps-border-subtle)] shrink-0">
          {(
            [
              ['affine', 'Scale & Rotate'],
              ['perspective', 'Perspective'],
              ['mesh', 'Mesh Warp'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              data-testid={`transform-mode-${m}`}
              aria-pressed={mode === m}
              onClick={() => switchTransformMode(m)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                mode === m
                  ? 'bg-[var(--ps-accent)] text-white'
                  : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'affine' && (
          <>
            <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
              <span className="text-[var(--ps-text-muted)]">W</span>
              <input
                type="number"
                aria-label="Transform scale X percent"
                min={5}
                max={500}
                value={Math.round(freeTransform.scaleX * 100)}
                onChange={(e) => onChangeFreeTransform({ scaleX: Math.max(0.05, Number(e.target.value) / 100) })}
                className="w-12 px-1 py-0 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
              />
              <span>%</span>
            </label>
            <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
              <span className="text-[var(--ps-text-muted)]">H</span>
              <input
                type="number"
                aria-label="Transform scale Y percent"
                min={5}
                max={500}
                value={Math.round(freeTransform.scaleY * 100)}
                onChange={(e) => onChangeFreeTransform({ scaleY: Math.max(0.05, Number(e.target.value) / 100) })}
                className="w-12 px-1 py-0 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
              />
              <span>%</span>
            </label>
            <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
              <span className="text-[var(--ps-text-muted)]">Angle</span>
              <input
                type="number"
                aria-label="Transform rotation degrees"
                min={-360}
                max={360}
                value={Math.round(freeTransform.rotationDeg)}
                onChange={(e) => onChangeFreeTransform({ rotationDeg: Number(e.target.value) })}
                className="w-12 px-1 py-0 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
              />
              <span>°</span>
            </label>
          </>
        )}

        {mode === 'perspective' && (
          <span className="text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
            Drag any of the 4 corner pins on canvas for 3D homography
          </span>
        )}

        {mode === 'mesh' && (
          <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">Preset</span>
            <select
              aria-label="Mesh warp preset"
              data-testid="warp-preset-select"
              value={freeTransform.warpPreset || 'custom'}
              onChange={(e) => handleWarpPreset(e.target.value as WarpPresetId)}
              className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-0.5 text-[10.5px]"
            >
              <option value="custom">Custom 3×3 Grid</option>
              <option value="arc">Arc</option>
              <option value="flag">Flag Wave</option>
              <option value="bulge">Bulge</option>
              <option value="tilt">Perspective Tilt</option>
              <option value="cylinder">Cylinder Wrap</option>
            </select>
          </label>
        )}

        <button
          type="button"
          onClick={handleResetWarp}
          className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3 h-3" /> Reset
        </button>

        <div className="flex items-center gap-1 ml-auto shrink-0">
          <button
            type="button"
            data-testid="commit-free-transform-btn"
            onClick={onCommitFreeTransform}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-medium cursor-pointer"
          >
            <Check className="w-3 h-3" /> Commit (Enter)
          </button>
          <button
            type="button"
            onClick={onCancelFreeTransform}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
          >
            <X className="w-3 h-3" /> Cancel (Esc)
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="toolbar"
      aria-label="Tool options bar"
      className="h-8 min-h-8 max-h-8 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border)] flex items-center gap-2 px-2 text-[10.5px] overflow-x-auto no-scrollbar shrink-0 z-30 select-none"
    >
      <span className="font-semibold text-[var(--ps-text)] capitalize whitespace-nowrap shrink-0 min-w-[78px] max-w-[116px] truncate pr-1.5 border-r border-[var(--ps-border-subtle)]">
        {activeTool.replace(/-/g, ' ')}
      </span>

      {isBrushLike && (
        <>
          <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">Brush</span>
            <select
              aria-label="Brush preset"
              value={brush.presetId || BRUSH_PRESETS.find((p) => p.settings.tipShape === brush.tipShape)?.id || 'soft-round'}
              onChange={(e) => {
                const all = [...customBrushes, ...BRUSH_PRESETS];
                const preset = all.find((p) => p.id === e.target.value);
                if (preset) onChangeBrush(createDefaultBrushSettings({ ...preset.settings, presetId: preset.id }));
              }}
              className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-0.5 text-[11px] text-[var(--ps-text)] w-[136px] shrink-0"
            >
              {customBrushes.length > 0 && (
                <optgroup label="Custom Brushes">
                  {customBrushes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Procreate Signature">
                {BRUSH_PRESETS.filter((p) => p.id.startsWith('procreate-')).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </optgroup>
              {(['Inking', 'Sketch', 'Oil & Wet', 'Watercolor', 'FX & Texture'] as const).map((cat) => (
                <optgroup key={cat} label={cat}>
                  {BRUSH_PRESETS.filter((p) => p.category === cat && !p.id.startsWith('procreate-')).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {onOpenBrushStudio && (
            <button
              type="button"
              onClick={onOpenBrushStudio}
              title="Open Brush Studio & Creator Engine (F5)"
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[10.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Paintbrush className="w-3 h-3" /> Studio
            </button>
          )}

          {activeTool === 'brush' && (
            <button
              type="button"
              aria-pressed={Boolean(brush.eraserMode)}
              onClick={() => onChangeBrush({ eraserMode: !brush.eraserMode })}
              title="Krita Erase Mode: erase using your active brush tip & paper grain"
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                brush.eraserMode
                  ? 'bg-[var(--ps-accent)] text-white'
                  : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              <Eraser className="w-3 h-3" /> Erase Tip
            </button>
          )}

          {(activeTool === 'brush' || activeTool === 'pencil') && onToggleQuickShape && (
            <button
              type="button"
              aria-pressed={quickShapeEnabled}
              onClick={onToggleQuickShape}
              title="Procreate QuickShape: draw a line, circle, triangle, or rectangle and hold for 0.4s to snap geometrically"
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                quickShapeEnabled
                  ? 'bg-[var(--ps-accent)] text-white'
                  : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
              }`}
            >
              QuickShape
            </button>
          )}

          {activeTool === 'bg-eraser' && (
            <div className="flex items-center gap-2 pl-2 border-l border-[var(--ps-border-subtle)] whitespace-nowrap shrink-0">
              <label className="flex items-center gap-1">
                <span className="text-[var(--ps-text-muted)]">Tol</span>
                <input
                  type="range"
                  aria-label="Background eraser tolerance"
                  min={4}
                  max={120}
                  value={tolerance}
                  onChange={(e) => onChangeTolerance(Number(e.target.value))}
                  className="w-14 ps-slider"
                />
                <span className="font-mono-num w-6 text-right">{tolerance}</span>
              </label>
              {onToggleBgEraserProtectFg && (
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bgEraserProtectFg}
                    onChange={onToggleBgEraserProtectFg}
                  />
                  <span>Protect FG</span>
                </label>
              )}
            </div>
          )}

          <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">{t.common.size}</span>
            <input
              type="range"
              aria-label="Brush size"
              min={1}
              max={200}
              value={brush.size}
              onChange={(e) => onChangeBrush({ size: Number(e.target.value) })}
              className="w-14 ps-slider"
            />
            <span className="font-mono-num w-7 text-right">{brush.size}px</span>
          </label>

          <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">{t.common.hardness}</span>
            <input
              type="range"
              aria-label="Brush hardness"
              min={0}
              max={100}
              value={brush.hardness}
              onChange={(e) => onChangeBrush({ hardness: Number(e.target.value) })}
              className="w-12 ps-slider"
            />
            <span className="font-mono-num w-6 text-right">{brush.hardness}%</span>
          </label>

          <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">{t.common.opacity}</span>
            <input
              type="range"
              aria-label="Brush opacity"
              min={1}
              max={100}
              value={brush.opacity}
              onChange={(e) => onChangeBrush({ opacity: Number(e.target.value) })}
              className="w-12 ps-slider"
            />
            <span className="font-mono-num w-6 text-right">{brush.opacity}%</span>
          </label>

          <label className="hidden xl:flex items-center gap-1 whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">{t.common.smoothing}</span>
            <input
              type="range"
              aria-label="Brush smoothing"
              min={0}
              max={95}
              value={brush.smoothing}
              onChange={(e) => onChangeBrush({ smoothing: Number(e.target.value) })}
              className="w-11 ps-slider"
            />
            <span className="font-mono-num w-6 text-right">{brush.smoothing}%</span>
          </label>

          {/* Drawing Tablet Pressure & Tilt Controls */}
          <div className="flex items-center gap-1 pl-2 border-l border-[var(--ps-border-subtle)] shrink-0">
            <button
              type="button"
              aria-pressed={tabletSettings.pressureSize}
              title="Toggle Tablet Pen Pressure for Brush Size"
              onClick={() => onChangeTabletSettings({ pressureSize: !tabletSettings.pressureSize })}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] cursor-pointer whitespace-nowrap ${
                tabletSettings.pressureSize ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
              }`}
            >
              <Pen className="w-3 h-3" /> Size
            </button>
            <button
              type="button"
              aria-pressed={tabletSettings.pressureOpacity}
              title="Toggle Tablet Pen Pressure for Opacity"
              onClick={() => onChangeTabletSettings({ pressureOpacity: !tabletSettings.pressureOpacity })}
              className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer whitespace-nowrap ${
                tabletSettings.pressureOpacity ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
              }`}
            >
              Opacity
            </button>
            <button
              type="button"
              aria-pressed={tabletSettings.tiltAngle}
              title="Toggle Stylus Tilt Angle & Calligraphic Roundness"
              onClick={() => onChangeTabletSettings({ tiltAngle: !tabletSettings.tiltAngle, tiltRoundness: !tabletSettings.tiltAngle })}
              className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer whitespace-nowrap ${
                tabletSettings.tiltAngle ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
              }`}
            >
              Tilt
            </button>
            {liveStylusInfo.pointerType === 'pen' && (
              <span className="font-mono-num text-[10px] text-[#31A8FF] whitespace-nowrap px-1" data-testid="stylus-hud">
                Pen {Math.round(liveStylusInfo.pressure * 100)}%
              </span>
            )}
          </div>

          {activeTool === 'sponge' && (
            <label className="flex items-center gap-1 pl-2 border-l border-[var(--ps-border-subtle)] whitespace-nowrap shrink-0">
              <span className="text-[var(--ps-text-muted)]">Mode</span>
              <select
                aria-label="Sponge tool mode"
                value={spongeMode}
                onChange={(e) => onChangeSpongeMode(e.target.value as SpongeMode)}
                className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-0.5 text-[10.5px]"
              >
                <option value="saturate">Saturate (+Color)</option>
                <option value="desaturate">Desaturate (-Color)</option>
              </select>
            </label>
          )}

          {/* Cursor Shapes & Options Studio Popover */}
          <div className="flex items-center gap-1 pl-2 border-l border-[var(--ps-border-subtle)] whitespace-nowrap shrink-0">
            <button
              ref={cursorBtnRef}
              type="button"
              data-testid="cursor-options-btn"
              aria-expanded={cursorPopoverOpen}
              title="Customize Brush Cursor Shape, Live Tip Imprint, Compass Ticks & Color"
              onClick={() => {
                if (!cursorPopoverOpen && cursorBtnRef.current) {
                  const r = cursorBtnRef.current.getBoundingClientRect();
                  setCursorPopoverPos({
                    left: Math.max(12, Math.min(window.innerWidth - 336, r.left)),
                    top: r.bottom + 6,
                  });
                }
                setCursorPopoverOpen((v) => !v);
              }}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium border transition-colors cursor-pointer ${
                cursorPopoverOpen
                  ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                  : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] border-[var(--ps-border-subtle)]'
              }`}
            >
              <Crosshair className={`w-3 h-3 ${cursorPopoverOpen ? 'text-white' : 'text-[var(--ps-accent-bright)]'}`} />
              <span>{activeCursorMeta.shortLabel}</span>
            </button>

            {cursorPopoverOpen && typeof document !== 'undefined' && createPortal(
              <div
                ref={cursorPopoverRef}
                data-testid="cursor-options-popover"
                role="dialog"
                aria-label="Cursor Shapes and Options"
                className="shoal-modal fixed z-[140] w-[324px] rounded-xl p-3 space-y-3 text-[11px] text-[var(--ps-text)]"
                style={{ left: cursorPopoverPos.left, top: cursorPopoverPos.top }}
              >
                <div className="flex items-center justify-between border-b border-[var(--ps-border-subtle)] pb-2">
                  <div>
                    <div className="font-semibold text-[11.5px] text-[var(--ps-text)]">Cursor Shape &amp; Preview</div>
                    <div className="text-[9.5px] text-[var(--ps-text-muted)]">WYSIWYG brush imprint &amp; precision reticles</div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close cursor options"
                    onClick={() => setCursorPopoverOpen(false)}
                    className="p-1 rounded hover:bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 9 Cursor Shape Visual Cards */}
                <div className="grid grid-cols-3 gap-1.5">
                  {CURSOR_STYLE_OPTIONS.map((opt) => {
                    const active = cursorStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`cursor-shape-${opt.id}`}
                        aria-pressed={active}
                        title={opt.description}
                        onClick={() => onChangeCursorStyle(opt.id)}
                        className={`flex flex-col items-center gap-1 p-1.5 rounded-lg border text-center transition-all cursor-pointer ${
                          active
                            ? 'bg-[var(--ps-accent-soft)] border-[var(--ps-accent-bright)] text-[var(--ps-text)]'
                            : 'bg-[var(--ps-bg-app)] border-[var(--ps-border-subtle)] hover:border-[var(--ps-text-muted)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                        }`}
                      >
                        <svg viewBox="0 0 36 26" className="w-9 h-6">
                          {opt.id === 'brush-tip-preview' && (
                            <g transform="translate(18 13) rotate(-20)">
                              <ellipse cx="0" cy="0" rx="11" ry="6.5" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.3" />
                              <circle cx="-3" cy="-1" r="2.2" fill="currentColor" fillOpacity="0.5" />
                              <circle cx="3.5" cy="1.2" r="1.8" fill="currentColor" fillOpacity="0.45" />
                            </g>
                          )}
                          {opt.id === 'brush-outline' && (
                            <g transform="translate(18 13) rotate(-20)">
                              <ellipse cx="0" cy="0" rx="11" ry="6" fill="none" stroke="currentColor" strokeWidth="1.35" />
                              <line x1="11" y1="0" x2="15" y2="0" stroke="currentColor" strokeWidth="1.2" />
                            </g>
                          )}
                          {opt.id === 'brush-outline-dot' && (
                            <g transform="translate(18 13) rotate(-20)">
                              <ellipse cx="0" cy="0" rx="11" ry="6" fill="none" stroke="currentColor" strokeWidth="1.35" />
                              <circle cx="0" cy="0" r="1.6" fill="currentColor" />
                            </g>
                          )}
                          {opt.id === 'brush-outline-cross' && (
                            <g transform="translate(18 13)">
                              <ellipse cx="0" cy="0" rx="10" ry="6.5" transform="rotate(-20)" fill="none" stroke="currentColor" strokeWidth="1.35" />
                              <line x1="-4" y1="0" x2="4" y2="0" stroke="currentColor" strokeWidth="1.1" />
                              <line x1="0" y1="-4" x2="0" y2="4" stroke="currentColor" strokeWidth="1.1" />
                            </g>
                          )}
                          {opt.id === 'brush-full-crosshair' && (
                            <g transform="translate(18 13)">
                              <line x1="-17" y1="0" x2="-7" y2="0" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
                              <line x1="7" y1="0" x2="17" y2="0" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
                              <line x1="0" y1="-12" x2="0" y2="-7" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
                              <line x1="0" y1="7" x2="0" y2="12" stroke="currentColor" strokeWidth="0.9" strokeDasharray="2 1.5" />
                              <circle cx="0" cy="0" r="7" fill="none" stroke="currentColor" strokeWidth="1.35" />
                            </g>
                          )}
                          {opt.id === 'triangle-nib' && (
                            <g transform="translate(18 13)">
                              <circle cx="0" cy="0" r="8" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2.5 2" opacity="0.7" />
                              <polygon points="0,0 10,-6 6,-11" fill="currentColor" />
                            </g>
                          )}
                          {opt.id === 'diamond-reticle' && (
                            <g transform="translate(18 13)">
                              <polygon points="0,-9 9,0 0,9 -9,0" fill="none" stroke="currentColor" strokeWidth="1.35" />
                              <circle cx="0" cy="0" r="1.4" fill="currentColor" />
                            </g>
                          )}
                          {opt.id === 'precise-crosshair' && (
                            <g transform="translate(18 13)">
                              <line x1="-10" y1="0" x2="-3" y2="0" stroke="currentColor" strokeWidth="1.3" />
                              <line x1="3" y1="0" x2="10" y2="0" stroke="currentColor" strokeWidth="1.3" />
                              <line x1="0" y1="-10" x2="0" y2="-3" stroke="currentColor" strokeWidth="1.3" />
                              <line x1="0" y1="3" x2="0" y2="10" stroke="currentColor" strokeWidth="1.3" />
                              <circle cx="0" cy="0" r="1.1" fill="currentColor" />
                            </g>
                          )}
                          {opt.id === 'minimal-dot' && (
                            <circle cx="18" cy="13" r="2.6" fill="currentColor" />
                          )}
                        </svg>
                        <span className="text-[9.5px] font-medium leading-tight truncate w-full">{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Live Cursor Customization Options */}
                {onChangeCursorOptions && (
                  <div className="space-y-2 pt-2 border-t border-[var(--ps-border-subtle)]">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>Show Exact Brush Dab Imprint</span>
                      <input
                        type="checkbox"
                        checked={cursorStyle === 'brush-tip-preview' || cursorOptions.showImprint}
                        onChange={(e) => onChangeCursorOptions({ showImprint: e.target.checked })}
                      />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between text-[10px] text-[var(--ps-text-muted)]">
                        <span>Imprint Opacity</span>
                        <span className="font-mono-num text-[var(--ps-text)]">{cursorOptions.imprintOpacity}%</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Brush imprint opacity"
                        min={10}
                        max={75}
                        value={cursorOptions.imprintOpacity}
                        onChange={(e) => onChangeCursorOptions({ imprintOpacity: Number(e.target.value) })}
                        className="w-full ps-slider"
                      />
                    </label>

                    <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cursorOptions.showCompassTicks}
                          onChange={(e) => onChangeCursorOptions({ showCompassTicks: e.target.checked })}
                        />
                        <span>Compass Ticks</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cursorOptions.showCenterDot}
                          onChange={(e) => onChangeCursorOptions({ showCenterDot: e.target.checked })}
                        />
                        <span>Center Dot</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer col-span-2">
                        <input
                          type="checkbox"
                          checked={cursorOptions.showLiveMetrics}
                          onChange={(e) => onChangeCursorOptions({ showLiveMetrics: e.target.checked })}
                        />
                        <span>Show Live Size &amp; Angle Readout</span>
                      </label>
                    </div>

                    <div className="space-y-1 pt-1">
                      <div className="text-[10px] text-[var(--ps-text-muted)]">Cursor Accent Ring Color</div>
                      <div className="flex items-center gap-1.5">
                        {CURSOR_ACCENT_PRESETS.map((preset) => {
                          const selected = cursorOptions.accentColor.toLowerCase() === preset.hex.toLowerCase();
                          return (
                            <button
                              key={preset.hex}
                              type="button"
                              title={preset.label}
                              aria-label={`Cursor color ${preset.label}`}
                              onClick={() => onChangeCursorOptions({ accentColor: preset.hex })}
                              className={`w-5 h-5 rounded-full border transition-transform cursor-pointer ${
                                selected ? 'scale-110 ring-2 ring-white border-black' : 'border-white/25 hover:scale-105'
                              }`}
                              style={{ backgroundColor: preset.hex }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>,
              document.body
            )}
          </div>

          {/* Symmetry Mirror Drawing Mode */}
          <label className="hidden xl:flex items-center gap-1 pl-2 border-l border-[var(--ps-border-subtle)] whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">Symmetry</span>
            <select
              aria-label="Symmetry mirror mode"
              value={symmetry}
              onChange={(e) => onChangeSymmetry(e.target.value as SymmetryMode)}
              className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-0.5 text-[11px]"
            >
              <option value="none">Off</option>
              <option value="vertical">Vertical</option>
              <option value="horizontal">Horizontal</option>
              <option value="quad">Quad Mirror</option>
              <option value="radial6">Radial 6-Fold</option>
              <option value="radial8">Radial 8-Fold</option>
              <option value="snowflake">Krita Snowflake (12×)</option>
            </select>
          </label>

          {editingMask && (
            <button
              type="button"
              onClick={onToggleEditingMask}
              className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-medium whitespace-nowrap cursor-pointer"
            >
              Editing Layer Mask (Exit)
            </button>
          )}

          {activeTool === 'clone' && (
            <div className="flex items-center gap-1.5 pl-2 border-l border-[var(--ps-border-subtle)] whitespace-nowrap shrink-0">
              {onToggleClonePickMode && (
                <button
                  type="button"
                  onClick={onToggleClonePickMode}
                  className={`w-[104px] text-center px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                    clonePickMode
                      ? 'bg-emerald-500 text-black'
                      : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)]'
                  }`}
                >
                  {clonePickMode ? 'Tap Canvas…' : 'Pick Source'}
                </button>
              )}
              <span className="text-[var(--ps-text-muted)] text-[10px]">
                or Alt+Click
              </span>
            </div>
          )}
        </>
      )}

      {activeTool === 'move' && (
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <label className="flex items-center gap-1 cursor-pointer pr-2 border-r border-[var(--ps-border-subtle)]">
            <input type="checkbox" checked={autoSelectLayer} onChange={onToggleAutoSelectLayer} />
            <span>Auto-Select</span>
          </label>
          <span className="text-[var(--ps-text-muted)]">Align:</span>
          {(['left', 'centerX', 'right', 'top', 'centerY', 'bottom'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => onAlignLayer(dir)}
              className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] capitalize cursor-pointer"
            >
              {dir === 'centerX' ? 'Center H' : dir === 'centerY' ? 'Center V' : dir}
            </button>
          ))}
        </div>
      )}

      {isShapeLike && (
        <>
          <label className="flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer">
            <input
              type="checkbox"
              checked={shapeOpts.fillEnabled}
              onChange={(e) => onChangeShapeOpts({ fillEnabled: e.target.checked })}
            />
            <span className="text-[var(--ps-text-muted)]">Fill</span>
            <input
              type="color"
              aria-label="Shape fill color"
              value={shapeOpts.fillColor}
              onChange={(e) => onChangeShapeOpts({ fillColor: e.target.value, fillEnabled: true })}
              className="w-5 h-5 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer"
            />
          </label>

          <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">Stroke</span>
            <input
              type="color"
              aria-label="Shape stroke color"
              value={shapeOpts.strokeColor}
              onChange={(e) => onChangeShapeOpts({ strokeColor: e.target.value })}
              className="w-5 h-5 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer"
            />
            <input
              type="number"
              aria-label="Stroke width"
              min={0}
              max={60}
              value={shapeOpts.strokeWidth}
              onChange={(e) => onChangeShapeOpts({ strokeWidth: Math.max(0, Number(e.target.value)) })}
              className="w-12 px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num text-[var(--ps-text)]"
            />
            <span>px</span>
          </label>

          {activeTool === 'shape-rect' && (
            <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
              <span className="text-[var(--ps-text-muted)]">Radius</span>
              <input
                type="number"
                aria-label="Corner radius"
                min={0}
                max={200}
                value={shapeOpts.cornerRadius}
                onChange={(e) => onChangeShapeOpts({ cornerRadius: Math.max(0, Number(e.target.value)) })}
                className="w-12 px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
              />
            </label>
          )}

          {activeTool === 'shape-polygon' && (
            <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
              <span className="text-[var(--ps-text-muted)]">Sides</span>
              <input
                type="number"
                aria-label="Polygon sides"
                min={3}
                max={24}
                value={shapeOpts.sides}
                onChange={(e) => onChangeShapeOpts({ sides: Math.max(3, Math.min(24, Number(e.target.value))) })}
                className="w-12 px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
              />
            </label>
          )}

          {activeTool === 'path-select' && (
            <span className="text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
              Drag any vector anchor or blue Bezier handle directly on canvas
            </span>
          )}

          {activeTool === 'shape-splat' && (
            <span className="text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
              Click &amp; drag to stamp high-detail Bezier Ink Splat vector
            </span>
          )}

          {activeTool === 'pen' && hasPendingPenPath && (
            <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <button
                type="button"
                onClick={() => onCommitPenPath(true)}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--ps-accent)] text-white font-medium cursor-pointer"
              >
                <Check className="w-3 h-3" /> Close Path
              </button>
              <button
                type="button"
                onClick={() => onCommitPenPath(false)}
                className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                Finish Open
              </button>
              <button
                type="button"
                onClick={onCancelPenPath}
                aria-label="Cancel Bezier path"
                className="p-1 rounded bg-[var(--ps-bg-control)] hover:bg-red-600/80 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          {onVectorBoolean && (
            <div className="flex items-center gap-0.5 pl-2 border-l border-[var(--ps-border-subtle)] shrink-0">
              <span className="text-[var(--ps-text-muted)] mr-1">Pathfinder</span>
              {(
                [
                  ['unite', 'Unite'],
                  ['subtract', 'Sub'],
                  ['intersect', 'Int'],
                  ['exclude', 'Excl'],
                ] as const
              ).map(([op, label]) => (
                <button
                  key={op}
                  type="button"
                  data-testid={`options-boolean-${op}`}
                  title={`Vector Boolean: ${op}`}
                  onClick={() => onVectorBoolean(op)}
                  className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[10px] font-medium cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={onOpenVectorTrace}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wand2 className="w-3 h-3" /> Image Trace Studio...
          </button>
        </>
      )}

      {activeTool === 'text' && (
        <>
          <select
            aria-label="Font family"
            value={textOpts.fontFamily}
            onChange={(e) => onChangeTextOpts({ fontFamily: e.target.value })}
            className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-0.5 text-[11px] max-w-[140px]"
            style={{ fontFamily: `"${textOpts.fontFamily}", sans-serif` }}
          >
            {FONT_FAMILIES.map((f) => (
              <option key={f} value={f} style={{ fontFamily: `"${f}", sans-serif` }}>
                {f}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">Size</span>
            <input
              type="number"
              aria-label="Font size"
              min={8}
              max={300}
              value={textOpts.fontSize}
              onChange={(e) => onChangeTextOpts({ fontSize: Math.max(8, Math.min(300, Number(e.target.value) || 8)) })}
              className="w-12 px-1 py-0.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
            />
            <span>pt</span>
          </label>

          <select
            aria-label="Font weight"
            value={textOpts.fontWeight}
            onChange={(e) => onChangeTextOpts({ fontWeight: e.target.value as TextToolOptions['fontWeight'] })}
            className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-0.5 text-[11px]"
          >
            <option value="400">Regular</option>
            <option value="600">SemiBold</option>
            <option value="700">Bold</option>
          </select>

          <button
            type="button"
            onClick={() => onChangeTextOpts({ fontStyle: textOpts.fontStyle === 'italic' ? 'normal' : 'italic' })}
            aria-label="Toggle italic"
            className={`px-1.5 py-0.5 rounded italic cursor-pointer ${
              textOpts.fontStyle === 'italic' ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'
            }`}
          >
            I
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            {(['left', 'center', 'right'] as const).map((al) => (
              <button
                key={al}
                type="button"
                aria-label={`Align text ${al}`}
                onClick={() => onChangeTextOpts({ align: al })}
                className={`p-1 rounded cursor-pointer ${
                  textOpts.align === al ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)]'
                }`}
              >
                {al === 'left' ? <AlignLeft className="w-3 h-3" /> : al === 'center' ? <AlignCenter className="w-3 h-3" /> : <AlignRight className="w-3 h-3" />}
              </button>
            ))}
          </div>

          <label className="hidden lg:flex items-center gap-1 whitespace-nowrap shrink-0" title="Letter spacing (Tracking)">
            <span className="text-[var(--ps-text-muted)]">Track</span>
            <input
              type="number"
              aria-label="Letter spacing"
              min={-10}
              max={60}
              value={textOpts.letterSpacing ?? 0}
              onChange={(e) => onChangeTextOpts({ letterSpacing: Math.max(-10, Math.min(60, Number(e.target.value) || 0)) })}
              className="w-11 px-1 py-0.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
            />
          </label>

          <label className="hidden xl:flex items-center gap-1 whitespace-nowrap shrink-0" title="Line height (Leading)">
            <span className="text-[var(--ps-text-muted)]">Lead</span>
            <input
              type="number"
              aria-label="Line height"
              min={0.8}
              max={3}
              step={0.05}
              value={textOpts.lineHeight ?? 1.25}
              onChange={(e) => onChangeTextOpts({ lineHeight: Math.max(0.8, Math.min(3, Number(e.target.value) || 1.25)) })}
              className="w-12 px-1 py-0.5 rounded bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] font-mono-num"
            />
          </label>

          <label className="hidden lg:flex items-center gap-1 whitespace-nowrap shrink-0" title="Warp Text Style">
            <span className="text-[var(--ps-text-muted)]">Warp</span>
            <select
              aria-label="Text warp style"
              value={textOpts.warpStyle ?? 'none'}
              onChange={(e) =>
                onChangeTextOpts({
                  warpStyle: e.target.value as TextWarpStyle,
                  warpBend: textOpts.warpBend ?? 40,
                })
              }
              className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1 py-0.5 text-[10.5px]"
            >
              {(Object.keys(TEXT_WARP_LABELS) as TextWarpStyle[]).map((style) => (
                <option key={style} value={style}>
                  {TEXT_WARP_LABELS[style]}
                </option>
              ))}
            </select>
          </label>

          {textOpts.warpStyle && textOpts.warpStyle !== 'none' && (
            <label className="hidden xl:flex items-center gap-1 whitespace-nowrap shrink-0" title="Warp Bend">
              <span className="text-[var(--ps-text-muted)]">Bend</span>
              <input
                type="range"
                aria-label="Text warp bend"
                min={-100}
                max={100}
                value={textOpts.warpBend ?? 40}
                onChange={(e) => onChangeTextOpts({ warpBend: Number(e.target.value) })}
                className="w-14 ps-slider"
              />
              <span className="font-mono-num w-7 text-right">{textOpts.warpBend ?? 40}%</span>
            </label>
          )}

          <label className="flex items-center gap-1 whitespace-nowrap shrink-0" title="Text on a Path">
            <span className="text-[var(--ps-text-muted)]">Path</span>
            <select
              aria-label="Text on a Path mode"
              data-testid="text-path-mode-select"
              value={textOpts.pathMode ?? 'none'}
              onChange={(e) =>
                onChangeTextOpts({
                  pathMode: e.target.value as TextPathMode,
                  pathRadius: textOpts.pathRadius ?? 160,
                  pathOffset: textOpts.pathOffset ?? 0,
                })
              }
              className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1 py-0.5 text-[10.5px]"
            >
              <option value="none">Straight</option>
              <option value="circle">Circle</option>
              <option value="arc-up">Upper Arc</option>
              <option value="arc-down">Lower Arc</option>
              <option value="wave">S-Wave</option>
              <option value="vector-layer">Vector Layer Path</option>
            </select>
          </label>

          {textOpts.pathMode && textOpts.pathMode !== 'none' && (
            <>
              <label className="hidden lg:flex items-center gap-1 whitespace-nowrap shrink-0" title="Path Radius / Curve">
                <span className="text-[var(--ps-text-muted)]">R</span>
                <input
                  type="range"
                  aria-label="Text path radius"
                  min={40}
                  max={480}
                  value={textOpts.pathRadius ?? 160}
                  onChange={(e) => onChangeTextOpts({ pathRadius: Number(e.target.value) })}
                  className="w-14 ps-slider"
                />
                <span className="font-mono-num w-8 text-right">{textOpts.pathRadius ?? 160}</span>
              </label>
              <button
                type="button"
                aria-pressed={Boolean(textOpts.pathFlip)}
                onClick={() => onChangeTextOpts({ pathFlip: !textOpts.pathFlip })}
                className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                  textOpts.pathFlip ? 'bg-[var(--ps-accent)] text-white' : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)]'
                }`}
              >
                Flip
              </button>
            </>
          )}

          {onChangeFgColor && (
            <label className="flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer" title="Text color">
              <input
                type="color"
                aria-label="Text color"
                value={fgColor}
                onChange={(e) => onChangeFgColor(e.target.value)}
                className="w-5 h-5 rounded border border-[var(--ps-border-subtle)] bg-transparent cursor-pointer"
              />
            </label>
          )}

          {isEditingText && onCommitTextEdit && onCancelTextEdit ? (
            <div className="flex items-center gap-1 ml-auto shrink-0">
              <button
                type="button"
                onClick={onCommitTextEdit}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#1473e6] hover:bg-[#2680eb] text-white font-medium cursor-pointer"
              >
                <Check className="w-3 h-3" /> Commit (Ctrl+Enter)
              </button>
              <button
                type="button"
                onClick={onCancelTextEdit}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                <X className="w-3 h-3" /> Cancel (Esc)
              </button>
            </div>
          ) : (
            <span className="text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
              Click page to type directly · Click existing text to edit
            </span>
          )}
        </>
      )}

      {(activeTool === 'bucket' || activeTool === 'magic-wand' || activeTool === 'quick-select') && (
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          {activeTool === 'quick-select' && onChangeQuickSelectMode && (
            <div className="flex items-center rounded bg-[var(--ps-bg-control)] p-0.5 border border-[var(--ps-border-subtle)]">
              <button
                type="button"
                onClick={() => onChangeQuickSelectMode('add')}
                className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                  quickSelectMode === 'add' ? 'bg-[var(--ps-accent)] text-white' : 'text-[var(--ps-text-muted)]'
                }`}
              >
                + Add
              </button>
              <button
                type="button"
                onClick={() => onChangeQuickSelectMode('subtract')}
                className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                  quickSelectMode === 'subtract' ? 'bg-rose-600 text-white' : 'text-[var(--ps-text-muted)]'
                }`}
              >
                − Subtract
              </button>
            </div>
          )}
          {activeTool === 'quick-select' && (
            <label className="flex items-center gap-1">
              <span className="text-[var(--ps-text-muted)]">Size</span>
              <input
                type="range"
                aria-label="Quick select brush size"
                min={8}
                max={160}
                value={brush.size}
                onChange={(e) => onChangeBrush({ size: Number(e.target.value) })}
                className="w-14 ps-slider"
              />
              <span className="font-mono-num w-7 text-right">{brush.size}px</span>
            </label>
          )}
          <label className="flex items-center gap-1.5">
            <span className="text-[var(--ps-text-muted)]">Tolerance</span>
            <input
              type="range"
              aria-label="Color tolerance"
              min={0}
              max={160}
              value={tolerance}
              onChange={(e) => onChangeTolerance(Number(e.target.value))}
              className="w-20 ps-slider"
            />
            <span className="font-mono-num w-7">{tolerance}</span>
          </label>
          <label className="flex items-center gap-1 cursor-pointer">
            <input type="checkbox" checked={sampleAllLayers} onChange={onToggleSampleAllLayers} />
            <span>Sample All Layers</span>
          </label>
          {(activeTool === 'magic-wand' || activeTool === 'quick-select') && onOpenRefineEdge && (
            <button
              type="button"
              onClick={onOpenRefineEdge}
              className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-accent)] hover:text-white text-[10.5px] font-medium cursor-pointer"
            >
              Refine Edge…
            </button>
          )}
        </div>
      )}

      {activeTool === 'lasso-poly' && (
        <span className="text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
          Click to place polygon vertices · Double-click or press Enter to close selection
        </span>
      )}

      {activeTool === 'lasso-magnetic' && (
        <span className="text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
          Trace near high-contrast edges — anchor points magnetically snap to object contours · Double-click or click start to close
        </span>
      )}

      {activeTool === 'gradient' && (
        <>
          <select
            aria-label="Gradient preset"
            value={gradientPresetId}
            onChange={(e) => onChangeGradientPreset(e.target.value)}
            className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-2 py-0.5 text-[11px]"
          >
            {GRADIENT_PRESETS.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onToggleGradientRadial}
            className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer whitespace-nowrap"
          >
            Style: {gradientRadial ? 'Radial' : 'Linear'}
          </button>
          <span className="text-[var(--ps-text-muted)] whitespace-nowrap">Drag across canvas to apply</span>
        </>
      )}

      {activeTool === 'crop' && (
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <span className="text-[var(--ps-text-muted)]">Drag on canvas to define crop bounds</span>
          {hasPendingCrop && (
            <>
              <button
                type="button"
                onClick={onApplyCrop}
                className="flex items-center gap-1 px-2.5 py-0.5 rounded bg-[var(--ps-accent)] text-white font-medium cursor-pointer"
              >
                <Check className="w-3 h-3" /> Commit Crop
              </button>
              <button
                type="button"
                onClick={onCancelCrop}
                className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Cancel
              </button>
            </>
          )}
        </div>
      )}

      {(activeTool === 'zoom' || activeTool === 'hand') && (
        <div className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
          <button
            type="button"
            onClick={onZoom100}
            className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
          >
            100%
          </button>
          <button
            type="button"
            onClick={onZoomFit}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" /> Fit Screen
          </button>
        </div>
      )}

      {activeTool === 'rotate-view' && (
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <span className="text-[var(--ps-text-muted)]">Drag canvas to rotate view</span>
          <span className="font-mono-num text-[var(--ps-text)]">{Math.round(viewRotationDeg)}°</span>
          <button
            type="button"
            onClick={() => onChangeViewRotation(0)}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" /> Reset 0°
          </button>
        </div>
      )}

      {activeTool === 'eyedropper' && (
        <span className="flex items-center gap-1.5 text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-[#31A8FF]" /> Click anywhere to sample Foreground Color
        </span>
      )}

      {activeTool === 'measure' && (
        <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
          <span className="text-[var(--ps-text-muted)]">
            Drag along horizon or edge to measure px &amp; angle
          </span>
          {hasMeasureLine && onStraightenHorizon && (
            <button
              type="button"
              onClick={onStraightenHorizon}
              className="px-2 py-0.5 rounded bg-[#1473e6] hover:bg-[#2680eb] text-white font-medium cursor-pointer"
            >
              Straighten Horizon
            </button>
          )}
        </div>
      )}

      {activeTool === 'patch' && (
        <span className="flex items-center gap-1.5 text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
          1. Lasso around blemish · 2. Drag selection to clean donor texture &amp; release to blend seamlessly
        </span>
      )}

      {activeTool === 'color-replace' && (
        <label className="flex items-center gap-1 whitespace-nowrap shrink-0">
          <span className="text-[var(--ps-text-muted)]">Tol</span>
          <input
            type="range"
            aria-label="Color replacement tolerance"
            min={5}
            max={100}
            value={tolerance}
            onChange={(e) => onChangeTolerance(Number(e.target.value))}
            className="w-14 ps-slider"
          />
          <span className="font-mono-num w-6 text-right">{tolerance}</span>
        </label>
      )}

      {activeTool === 'history-brush' && (
        <span className="text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
          Restoring from: <strong className="text-[var(--ps-text)]">{historyBrushSourceLabel || 'Initial Snapshot'}</strong> (set in History panel)
        </span>
      )}

      {activeTool === 'red-eye' && (
        <span className="text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
          Click over red eye pupil to neutralize &amp; preserve catchlight
        </span>
      )}

      {activeTool === 'move' && selectedLayerCount >= 2 && (
        <div className="flex items-center gap-1 pl-2 border-l border-[var(--ps-border-subtle)] whitespace-nowrap shrink-0">
          <span className="text-[10px] text-[#31A8FF] font-semibold">{selectedLayerCount} selected</span>
          {onToggleLinkSelectedLayers && (
            <button
              type="button"
              onClick={onToggleLinkSelectedLayers}
              className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
            >
              Link / Unlink
            </button>
          )}
          {onDistributeLayers && selectedLayerCount >= 3 && (
            <>
              <button
                type="button"
                onClick={() => onDistributeLayers('horizontal')}
                className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                Distribute H
              </button>
              <button
                type="button"
                onClick={() => onDistributeLayers('vertical')}
                className="px-1.5 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] cursor-pointer"
              >
                Distribute V
              </button>
            </>
          )}
        </div>
      )}

      {quickMaskActive && onToggleQuickMask && (
        <button
          type="button"
          onClick={onToggleQuickMask}
          className="ml-1 flex items-center gap-1 px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          Quick Mask Active · Paint Red · Exit (Q)
        </button>
      )}

      {/* Tracing Reference Overlay Quick Bar (visible whenever a reference image is loaded) */}
      {tracingRef.dataUrl && (
        <div className="flex items-center gap-1.5 pl-2 border-l border-[var(--ps-border-subtle)] whitespace-nowrap shrink-0">
          <button
            type="button"
            aria-label={tracingRef.visible ? 'Hide tracing reference' : 'Show tracing reference'}
            onClick={() => onChangeTracingRef({ visible: !tracingRef.visible })}
            className="p-0.5 text-[#31A8FF] hover:text-white cursor-pointer"
          >
            {tracingRef.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 opacity-50" />}
          </button>
          <span className="text-[10px] text-[var(--ps-text-muted)]">Ref</span>
          <input
            type="range"
            aria-label="Tracing reference opacity"
            min={5}
            max={100}
            value={tracingRef.opacity}
            onChange={(e) => onChangeTracingRef({ opacity: Number(e.target.value), visible: true })}
            className="w-12 ps-slider"
          />
          <button
            type="button"
            aria-label="Clear tracing reference"
            onClick={() => onChangeTracingRef({ dataUrl: null, visible: false, name: '' })}
            className="text-[var(--ps-text-muted)] hover:text-red-400 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {hasSelection && (
        <div className="ml-auto flex items-center gap-1 shrink-0">
          {onOpenRefineEdge && (
            <button
              type="button"
              onClick={onOpenRefineEdge}
              className="px-2 py-0.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white font-medium whitespace-nowrap cursor-pointer"
            >
              Refine / Mask
            </button>
          )}
          <button
            type="button"
            onClick={onDeselect}
            className="px-2 py-0.5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)] whitespace-nowrap cursor-pointer"
          >
            Deselect (Ctrl+D)
          </button>
        </div>
      )}
    </div>
  );
};
