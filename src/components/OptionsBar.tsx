import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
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
  CursorStyle,
  FreeTransformState,
  LocaleCode,
  SpongeMode,
  SymmetryMode,
  ToolId,
  TracingReferenceState,
} from '../types/editor';
import { BRUSH_PRESETS, createDefaultBrushSettings } from '../engine/brush';
import type { BrushPreset } from '../engine/brush';
import { CURSOR_STYLE_OPTIONS } from '../engine/cursorPreview';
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
}) => {
  const t = getTranslations(locale);
  const isBrushLike =
    activeTool === 'brush' ||
    activeTool === 'pencil' ||
    activeTool === 'eraser' ||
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
    return (
      <div
        role="toolbar"
        aria-label="Free Transform options bar"
        className="h-7 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border)] flex items-center gap-2 px-2 text-[10.5px] overflow-x-auto shrink-0 z-30"
      >
        <span className="font-semibold text-[#31A8FF] whitespace-nowrap shrink-0 pr-2 border-r border-[var(--ps-border-subtle)]">
          Free Transform (Ctrl+T)
        </span>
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
        <div className="flex items-center gap-1 ml-auto shrink-0">
          <button
            type="button"
            onClick={onCommitFreeTransform}
            className="flex items-center gap-1 px-2 py-0.5 rounded bg-[#1473e6] hover:bg-[#2680eb] text-white font-medium cursor-pointer"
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
      className="h-7 bg-[var(--ps-bg-panel)] border-b border-[var(--ps-border)] flex items-center gap-2 px-2 text-[10.5px] overflow-x-auto shrink-0 z-30"
    >
      <span className="font-semibold text-[var(--ps-text)] capitalize whitespace-nowrap shrink-0 pr-1.5 border-r border-[var(--ps-border-subtle)]">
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
              className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-0.5 text-[11px] text-[var(--ps-text)] max-w-[148px]"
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
              {(['Inking', 'Sketch', 'Oil & Wet', 'Watercolor', 'FX & Texture'] as const).map((cat) => (
                <optgroup key={cat} label={cat}>
                  {BRUSH_PRESETS.filter((p) => p.category === cat).map((p) => (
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

          {/* Cursor / Crosshair Style Quick Selector */}
          <label className="hidden lg:flex items-center gap-1 pl-2 border-l border-[var(--ps-border-subtle)] whitespace-nowrap shrink-0">
            <span className="text-[var(--ps-text-muted)]">Cursor</span>
            <select
              aria-label="Brush cursor style"
              data-testid="options-cursor-style"
              value={cursorStyle}
              onChange={(e) => onChangeCursorStyle(e.target.value as CursorStyle)}
              className="bg-[var(--ps-bg-control)] border border-[var(--ps-border-subtle)] rounded px-1.5 py-0.5 text-[10.5px]"
            >
              {CURSOR_STYLE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.shortLabel}
                </option>
              ))}
            </select>
          </label>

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
                  className={`px-2 py-0.5 rounded text-[10px] font-medium cursor-pointer ${
                    clonePickMode
                      ? 'bg-emerald-500 text-black font-semibold'
                      : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] text-[var(--ps-text)]'
                  }`}
                >
                  {clonePickMode ? 'Tap Canvas to Set Source…' : 'Pick Source'}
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
        <span className="flex items-center gap-1.5 text-[var(--ps-text-muted)] whitespace-nowrap shrink-0">
          Drag between two points to measure px distance &amp; angle · Click Straighten Layer on canvas HUD to level horizon
        </span>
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
