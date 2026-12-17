import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Eraser,
  FlipHorizontal2,
  Grid,
  Sliders,
  Sparkles,
  X,
} from 'lucide-react';
import type { BrushSettings, SymmetryMode } from '../types/editor';
import {
  BRUSH_PRESETS,
  createDefaultBrushSettings,
  getBrushPresetStrokeThumb,
  type BrushCategory,
  type BrushPreset,
} from '../engine/brush';
import type { ColorWheelMode } from '../engine/colorWheel';
import type { TabletSettings } from '../engine/tablet';
import { ArtistColorWheel } from './ArtistColorWheel';

export interface ContextMenuItem {
  label?: string;
  shortcut?: string;
  divider?: boolean;
  disabled?: boolean;
  checked?: boolean;
  danger?: boolean;
  onClick?: () => void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  kind: 'menu' | 'brush-popover';
  title?: string;
  items?: ContextMenuItem[];
}

interface ContextMenuProps {
  menu: ContextMenuState | null;
  brush: BrushSettings;
  customBrushes?: BrushPreset[];
  fgColor: string;
  bgColor: string;
  recentColors?: string[];
  colorWheelMode: ColorWheelMode;
  onChangeColorWheelMode: (mode: ColorWheelMode) => void;
  onChangeFgColor: (hex: string) => void;
  onSwapColors: () => void;
  symmetry?: SymmetryMode;
  onChangeSymmetry?: (s: SymmetryMode) => void;
  viewFlipX?: boolean;
  onToggleViewFlip?: () => void;
  alphaLock?: boolean;
  onToggleAlphaLock?: () => void;
  onOpenBrushStudio?: () => void;
  tabletSettings: TabletSettings;
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  onChangeTabletSettings: (patch: Partial<TabletSettings>) => void;
  onClose: () => void;
}

const SYMMETRY_CYCLE: SymmetryMode[] = ['none', 'vertical', 'horizontal', 'quad', 'radial6', 'radial8', 'snowflake'];
const SYMMETRY_SHORT: Record<SymmetryMode, string> = {
  none: 'Off',
  vertical: 'Vert',
  horizontal: 'Horiz',
  quad: 'Quad',
  radial6: '6×',
  radial8: '8×',
  snowflake: '12×',
};

const BRUSH_CAT_FILTERS: Array<{ id: 'All' | 'Procreate' | BrushCategory; short: string }> = [
  { id: 'All', short: 'All' },
  { id: 'Procreate', short: 'Procreate' },
  { id: 'Sketch', short: 'Sketch' },
  { id: 'Inking', short: 'Ink' },
  { id: 'Calligraphy', short: 'Callig' },
  { id: 'Oil & Wet', short: 'Oil' },
  { id: 'Artistic', short: 'Art' },
  { id: 'Airbrushing', short: 'Air' },
  { id: 'Watercolor', short: 'WC' },
  { id: 'Charcoal', short: 'Charc' },
  { id: 'Luminance', short: 'Glow' },
  { id: 'Organic', short: 'Org' },
  { id: 'FX & Texture', short: 'FX' },
];

export const ContextMenu: React.FC<ContextMenuProps> = ({
  menu,
  brush,
  customBrushes = [],
  fgColor,
  bgColor,
  recentColors = [],
  colorWheelMode,
  onChangeColorWheelMode,
  onChangeFgColor,
  onSwapColors,
  symmetry = 'none',
  onChangeSymmetry,
  viewFlipX = false,
  onToggleViewFlip,
  alphaLock = false,
  onToggleAlphaLock,
  onOpenBrushStudio,
  tabletSettings,
  onChangeBrush,
  onChangeTabletSettings,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [brushCat, setBrushCat] = useState<'All' | 'Procreate' | BrushCategory>('All');

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu, onClose]);

  const orderedPresets = useMemo(() => {
    const isFeatured = (id: string) =>
      id.startsWith('procreate-') || id.startsWith('corel-') || id.startsWith('rebelle-') || id.startsWith('krita-');
    const featured = BRUSH_PRESETS.filter((p) => isFeatured(p.id));
    const rest = BRUSH_PRESETS.filter((p) => !isFeatured(p.id));
    return [...customBrushes, ...featured, ...rest];
  }, [customBrushes]);

  const filteredPresets = useMemo(
    () =>
      brushCat === 'All'
        ? orderedPresets
        : brushCat === 'Procreate'
          ? orderedPresets.filter((p) => p.id.startsWith('procreate-'))
          : orderedPresets.filter((p) => p.category === brushCat),
    [orderedPresets, brushCat],
  );

  // Cache rendered mini brush stroke ribbon thumbnails once per preset for ultra-fast gallery display
  const brushThumbs = useMemo(() => {
    if (!menu || menu.kind !== 'brush-popover') return {} as Record<string, string>;
    const map: Record<string, string> = {};
    for (const p of orderedPresets) {
      map[p.id] = getBrushPresetStrokeThumb(p, '#e2e8f0');
    }
    return map;
  }, [menu, orderedPresets]);

  if (!menu) return null;

  const estW = menu.kind === 'brush-popover' ? 416 : 204;
  const estH = menu.kind === 'brush-popover' ? 364 : Math.min(400, (menu.items?.length || 6) * 25 + 20);
  const left = Math.max(8, Math.min(window.innerWidth - estW - 8, menu.x - (menu.kind === 'brush-popover' ? 20 : 0)));
  const top = Math.max(8, Math.min(window.innerHeight - estH - 8, menu.y - (menu.kind === 'brush-popover' ? 20 : 0)));

  if (menu.kind === 'brush-popover') {
    const cycleSym = () => {
      if (!onChangeSymmetry) return;
      const idx = SYMMETRY_CYCLE.indexOf(symmetry);
      onChangeSymmetry(SYMMETRY_CYCLE[(idx + 1) % SYMMETRY_CYCLE.length]);
    };

    const activePreset = orderedPresets.find((p) => p.id === brush.presetId);

    return (
      <div
        ref={ref}
        role="dialog"
        data-testid="tablet-brush-hud"
        aria-label="Drawing Tablet Brush and Color Wheel Popover"
        style={{ left, top }}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed z-50 w-[416px] max-w-[calc(100vw-16px)] max-h-[calc(100vh-16px)] overflow-hidden bg-[var(--ps-bg-panel)]/97 backdrop-blur-md border border-[var(--ps-border-subtle)] rounded-lg shadow-2xl p-2 text-[10px] space-y-1.5 select-none"
      >
        {/* Ultra-Slim Header */}
        <div className="flex items-center justify-between gap-1.5 pb-1 border-b border-[var(--ps-border)]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-semibold text-[11px] text-[var(--ps-text)] truncate">
              {activePreset?.name || menu.title?.replace(' Settings', '') || 'Brush HUD'}
            </span>
            <span className="font-mono-num text-[9.5px] text-[var(--ps-text-muted)] shrink-0">
              {brush.size}px · {brush.opacity}%
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {onOpenBrushStudio && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBrushStudio();
                }}
                className="h-5 px-1.5 rounded bg-[var(--ps-accent)] hover:bg-[var(--ps-accent-hover)] text-white text-[9.5px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Sliders className="w-2.5 h-2.5" />
                <span>Studio</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Close brush HUD"
              onClick={onClose}
              className="w-5 h-5 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-center text-[var(--ps-text-muted)] cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Side-by-Side Layout: Large Color Wheel + Sliders (Left) | Visual Brush Gallery (Right) */}
        <div className="grid grid-cols-[184px_1fr] gap-2 items-stretch">
          {/* Left Column: Rotating Color Wheel + Swatches + 3 Core Sliders */}
          <div className="flex flex-col justify-between gap-1.5">
            <div className="p-1.5 rounded-md bg-[var(--ps-bg-app)]/75 border border-[var(--ps-border)] space-y-1">
              <ArtistColorWheel
                color={fgColor}
                onChange={onChangeFgColor}
                mode={colorWheelMode}
                onChangeMode={onChangeColorWheelMode}
                size={164}
                compact
                showModePills={false}
                showHarmonySwatches={false}
              />

              <div className="flex items-center justify-between gap-1 pt-1 border-t border-[var(--ps-border)]">
                <div className="flex items-center gap-0.5">
                  <span
                    className="w-4 h-4 rounded border border-white/60 shrink-0"
                    style={{ backgroundColor: fgColor }}
                    title={`FG ${fgColor.toUpperCase()}`}
                  />
                  <span
                    className="w-3.5 h-3.5 rounded border border-white/30 shrink-0"
                    style={{ backgroundColor: bgColor }}
                    title={`BG ${bgColor.toUpperCase()}`}
                  />
                  <button
                    type="button"
                    title="Swap Colors (X)"
                    onClick={onSwapColors}
                    className="w-4 h-4 rounded bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)] flex items-center justify-center text-[var(--ps-text-muted)] cursor-pointer"
                  >
                    <ArrowLeftRight className="w-2.5 h-2.5" />
                  </button>
                </div>
                <div className="flex items-center gap-0.5">
                  {recentColors.slice(0, 4).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex.toUpperCase()}
                      onClick={() => onChangeFgColor(hex)}
                      className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                        fgColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-white ring-1 ring-[var(--ps-accent-bright)]'
                          : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Ultra-Slim Sliders */}
            <div className="space-y-0.5">
              {(
                [
                  ['Sz', 'size', 1, 200, 'px'],
                  ['Op', 'opacity', 1, 100, '%'],
                  ['Hd', 'hardness', 0, 100, '%'],
                ] as const
              ).map(([label, key, min, max, unit]) => (
                <label key={key} className="flex items-center gap-1 h-[17px]">
                  <span className="w-4 text-[9px] text-[var(--ps-text-muted)] shrink-0">{label}</span>
                  <input
                    type="range"
                    aria-label={`Quick brush ${label.toLowerCase()}`}
                    min={min}
                    max={max}
                    value={brush[key]}
                    onChange={(e) => onChangeBrush({ [key]: Number(e.target.value) })}
                    className="flex-1 min-w-0 h-3.5 ps-slider"
                  />
                  <span className="w-7 text-right font-mono-num text-[9px] shrink-0">
                    {brush[key]}
                    {unit}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Right Column: Visual Stroke-Preview Brush Gallery */}
          <div className="flex flex-col min-w-0 bg-[var(--ps-bg-app)]/55 border border-[var(--ps-border)] rounded-md p-1.5">
            {/* Compact Category Filter Strip */}
            <div className="grid grid-cols-6 gap-0.5 mb-1">
              {BRUSH_CAT_FILTERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBrushCat(c.id)}
                  className={`px-0.5 py-0.5 rounded text-[8.5px] font-medium text-center truncate cursor-pointer transition-colors ${
                    brushCat === c.id
                      ? 'bg-[var(--ps-accent)] text-white'
                      : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)]'
                  }`}
                >
                  {c.short === 'Sketch' ? 'Sket' : c.short}
                </button>
              ))}
            </div>

            {/* Scrollable Visual Brush Ribbon Cards */}
            <div className="flex-1 max-h-[188px] overflow-y-auto space-y-1 pr-0.5">
              {filteredPresets.map((p) => {
                const isActive = brush.presetId === p.id;
                const thumb = brushThumbs[p.id];
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onChangeBrush(createDefaultBrushSettings({ ...p.settings, presetId: p.id }))
                    }
                    title={`${p.name} — ${p.description}`}
                    className={`w-full px-1.5 py-1 rounded border text-left cursor-pointer transition-colors flex flex-col gap-0.5 ${
                      isActive
                        ? 'bg-[var(--ps-accent)]/22 border-[var(--ps-accent-bright)] text-[var(--ps-text)]'
                        : 'bg-[var(--ps-bg-control)]/70 border-transparent hover:bg-[var(--ps-bg-control-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[9.5px] font-medium leading-tight truncate">{p.name}</span>
                      <span className="text-[8.5px] font-mono-num text-[var(--ps-text-dim)] shrink-0">
                        {p.settings.size ?? 24}px
                      </span>
                    </div>
                    {thumb && (
                      <div className="h-[18px] w-full rounded-[3px] bg-black/30 flex items-center justify-center overflow-hidden px-1">
                        <img
                          src={thumb}
                          alt=""
                          className="h-[16px] w-full object-contain pointer-events-none"
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Single-Row Quick Stylus & Pen Toggle Strip */}
        <div className="grid grid-cols-6 gap-1 pt-1 border-t border-[var(--ps-border)]">
          <button
            type="button"
            data-testid="hud-erase-tip-btn"
            title="Toggle Krita Erase Tip"
            onClick={() => onChangeBrush({ eraserMode: !brush.eraserMode })}
            className={`h-5 px-1 rounded text-[9px] font-medium flex items-center justify-center gap-0.5 border cursor-pointer ${
              brush.eraserMode
                ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] hover:bg-[var(--ps-bg-control-hover)]'
            }`}
          >
            <Eraser className="w-2.5 h-2.5 shrink-0" />
            <span>Erase</span>
          </button>

          {onToggleViewFlip && (
            <button
              type="button"
              title="Flip View Horizontal (Shift+H)"
              onClick={onToggleViewFlip}
              className={`h-5 px-1 rounded text-[9px] font-medium flex items-center justify-center gap-0.5 border cursor-pointer ${
                viewFlipX
                  ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                  : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] hover:bg-[var(--ps-bg-control-hover)]'
              }`}
            >
              <FlipHorizontal2 className="w-2.5 h-2.5 shrink-0" />
              <span>Flip</span>
            </button>
          )}

          {onToggleAlphaLock && (
            <button
              type="button"
              title="Toggle Layer Alpha Lock (/)"
              onClick={onToggleAlphaLock}
              className={`h-5 px-1 rounded text-[9px] font-medium flex items-center justify-center gap-0.5 border cursor-pointer ${
                alphaLock
                  ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                  : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] hover:bg-[var(--ps-bg-control-hover)]'
              }`}
            >
              <Grid className="w-2.5 h-2.5 shrink-0" />
              <span>αLock</span>
            </button>
          )}

          {onChangeSymmetry && (
            <button
              type="button"
              title={`Cycle Symmetry (${SYMMETRY_SHORT[symmetry]})`}
              onClick={cycleSym}
              className={`h-5 px-1 rounded text-[9px] font-medium flex items-center justify-center gap-0.5 border cursor-pointer ${
                symmetry !== 'none'
                  ? 'bg-[var(--ps-accent)] text-white border-[var(--ps-accent-bright)]'
                  : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] hover:bg-[var(--ps-bg-control-hover)]'
              }`}
            >
              <Sparkles className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{symmetry === 'none' ? 'Sym' : SYMMETRY_SHORT[symmetry]}</span>
            </button>
          )}

          <button
            type="button"
            aria-pressed={tabletSettings.pressureSize}
            title="Pen Pressure → Size"
            onClick={() => onChangeTabletSettings({ pressureSize: !tabletSettings.pressureSize })}
            className={`h-5 px-1 rounded text-[9px] font-medium border cursor-pointer ${
              tabletSettings.pressureSize
                ? 'bg-[var(--ps-accent-soft)] text-[var(--ps-accent-bright)] border-[var(--ps-accent)]'
                : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] border-[var(--ps-border-subtle)]'
            }`}
          >
            P→Sz
          </button>

          <button
            type="button"
            aria-pressed={tabletSettings.tiltAngle}
            title="Stylus Tilt Rotation & Flattening"
            onClick={() =>
              onChangeTabletSettings({
                tiltAngle: !tabletSettings.tiltAngle,
                tiltRoundness: !tabletSettings.tiltAngle,
              })
            }
            className={`h-5 px-1 rounded text-[9px] font-medium border cursor-pointer ${
              tabletSettings.tiltAngle
                ? 'bg-[var(--ps-accent-soft)] text-[var(--ps-accent-bright)] border-[var(--ps-accent)]'
                : 'bg-[var(--ps-bg-control)] text-[var(--ps-text-muted)] border-[var(--ps-border-subtle)]'
            }`}
          >
            Tilt
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={menu.title || 'Context Menu'}
      style={{ left, top }}
      className="fixed z-50 min-w-[184px] max-w-[228px] py-0.5 bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded shadow-2xl text-[11px] select-none"
    >
      {menu.title && (
        <div className="px-2.5 py-0.5 text-[9.5px] font-semibold text-[var(--ps-text-muted)] border-b border-[var(--ps-border)] mb-0.5 truncate">
          {menu.title}
        </div>
      )}
      {(menu.items || []).map((item, idx) =>
        item.divider ? (
          <div key={`div_${idx}`} className="my-0.5 border-t border-[var(--ps-border-subtle)]" />
        ) : (
          <button
            key={`${item.label}_${idx}`}
            type="button"
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              if (item.disabled) return;
              item.onClick?.();
              onClose();
            }}
            className={`w-full px-2.5 py-1 text-left flex items-center justify-between gap-3 transition-colors ${
              item.disabled
                ? 'text-[var(--ps-text-dim)] cursor-not-allowed'
                : item.danger
                  ? 'text-red-400 hover:bg-red-600 hover:text-white cursor-pointer'
                  : 'text-[var(--ps-text)] hover:bg-[var(--ps-accent)] hover:text-white cursor-pointer'
            }`}
          >
            <span className="flex items-center gap-1.5 truncate">
              {item.checked !== undefined && (
                <span className="w-2.5 text-center text-[9.5px]">{item.checked ? '✓' : ''}</span>
              )}
              <span className="truncate">{item.label}</span>
            </span>
            {item.shortcut && (
              <span className="font-mono-num text-[9.5px] opacity-65 shrink-0">{item.shortcut}</span>
            )}
          </button>
        ),
      )}
    </div>
  );
};
