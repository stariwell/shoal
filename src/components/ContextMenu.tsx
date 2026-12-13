import React, { useEffect, useRef } from 'react';
import type { BrushSettings } from '../types/editor';
import { BRUSH_PRESETS } from '../engine/brush';
import type { TabletSettings } from '../engine/tablet';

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
  tabletSettings: TabletSettings;
  onChangeBrush: (patch: Partial<BrushSettings>) => void;
  onChangeTabletSettings: (patch: Partial<TabletSettings>) => void;
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  menu,
  brush,
  tabletSettings,
  onChangeBrush,
  onChangeTabletSettings,
  onClose,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  const estW = menu.kind === 'brush-popover' ? 286 : 230;
  const estH = menu.kind === 'brush-popover' ? 320 : Math.min(440, (menu.items?.length || 6) * 29 + 24);
  const left = Math.max(8, Math.min(window.innerWidth - estW - 8, menu.x));
  const top = Math.max(8, Math.min(window.innerHeight - estH - 8, menu.y));

  if (menu.kind === 'brush-popover') {
    return (
      <div
        ref={ref}
        role="dialog"
        aria-label="Quick Brush Settings Popover"
        style={{ left, top }}
        className="fixed z-50 w-[286px] bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded shadow-2xl p-3 text-[11px] space-y-2.5 select-none"
      >
        <div className="flex items-center justify-between pb-1.5 border-b border-[var(--ps-border)]">
          <span className="font-semibold text-[var(--ps-text)]">{menu.title || 'Brush Settings'}</span>
          <span className="font-mono-num text-[10px] text-[var(--ps-text-muted)]">
            {brush.size}px · {brush.hardness}%
          </span>
        </div>

        <div className="space-y-1.5">
          <label className="flex items-center gap-2">
            <span className="w-16 text-[var(--ps-text-muted)]">Size</span>
            <input
              type="range"
              aria-label="Quick brush size"
              min={1}
              max={200}
              value={brush.size}
              onChange={(e) => onChangeBrush({ size: Number(e.target.value) })}
              className="flex-1 ps-slider"
            />
            <span className="w-10 text-right font-mono-num">{brush.size}px</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-16 text-[var(--ps-text-muted)]">Hardness</span>
            <input
              type="range"
              aria-label="Quick brush hardness"
              min={0}
              max={100}
              value={brush.hardness}
              onChange={(e) => onChangeBrush({ hardness: Number(e.target.value) })}
              className="flex-1 ps-slider"
            />
            <span className="w-10 text-right font-mono-num">{brush.hardness}%</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-16 text-[var(--ps-text-muted)]">Opacity</span>
            <input
              type="range"
              aria-label="Quick brush opacity"
              min={1}
              max={100}
              value={brush.opacity}
              onChange={(e) => onChangeBrush({ opacity: Number(e.target.value) })}
              className="flex-1 ps-slider"
            />
            <span className="w-10 text-right font-mono-num">{brush.opacity}%</span>
          </label>
        </div>

        <div className="pt-1.5 border-t border-[var(--ps-border)] space-y-1.5">
          <div className="text-[10px] font-semibold text-[var(--ps-text-muted)]">Brush Tip Presets</div>
          <div className="grid grid-cols-3 gap-1">
            {BRUSH_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeBrush(p.settings)}
                className={`px-1.5 py-1 rounded text-[10px] truncate cursor-pointer ${
                  brush.tipShape === p.settings.tipShape
                    ? 'bg-[var(--ps-accent)] text-white'
                    : 'bg-[var(--ps-bg-control)] hover:bg-[var(--ps-bg-control-hover)]'
                }`}
              >
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-1.5 border-t border-[var(--ps-border)] space-y-1">
          <div className="text-[10px] font-semibold text-[var(--ps-text-muted)]">Drawing Tablet Dynamics</div>
          <div className="grid grid-cols-2 gap-1 text-[10px]">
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
              <span>Palm Reject</span>
            </label>
          </div>
        </div>

        {menu.items && menu.items.length > 0 && (
          <div className="pt-1.5 border-t border-[var(--ps-border)] space-y-0.5">
            {menu.items.map((item, idx) =>
              item.divider ? (
                <div key={`div_${idx}`} className="my-1 border-t border-[var(--ps-border-subtle)]" />
              ) : (
                <button
                  key={item.label}
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    item.onClick?.();
                    onClose();
                  }}
                  className="w-full px-2 py-1 text-left rounded hover:bg-[var(--ps-accent)] hover:text-white flex items-center justify-between disabled:opacity-40 cursor-pointer"
                >
                  <span>{item.label}</span>
                  {item.shortcut && <span className="font-mono-num text-[10px] opacity-70">{item.shortcut}</span>}
                </button>
              ),
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={menu.title || 'Context Menu'}
      style={{ left, top }}
      className="fixed z-50 min-w-[225px] max-w-[270px] py-1 bg-[var(--ps-bg-panel)] border border-[var(--ps-border-subtle)] rounded shadow-2xl text-[12px] select-none"
    >
      {menu.title && (
        <div className="px-3 py-1 text-[10px] font-semibold text-[var(--ps-text-muted)] border-b border-[var(--ps-border)] mb-1 truncate">
          {menu.title}
        </div>
      )}
      {(menu.items || []).map((item, idx) =>
        item.divider ? (
          <div key={`div_${idx}`} className="my-1 border-t border-[var(--ps-border-subtle)]" />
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
            className={`w-full px-3 py-1.5 text-left flex items-center justify-between gap-4 transition-colors ${
              item.disabled
                ? 'text-[var(--ps-text-dim)] cursor-not-allowed'
                : item.danger
                  ? 'text-red-400 hover:bg-red-600 hover:text-white cursor-pointer'
                  : 'text-[var(--ps-text)] hover:bg-[var(--ps-accent)] hover:text-white cursor-pointer'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              {item.checked !== undefined && (
                <span className="w-3 text-center text-[10px]">{item.checked ? '✓' : ''}</span>
              )}
              <span className="truncate">{item.label}</span>
            </span>
            {item.shortcut && (
              <span className="font-mono-num text-[10px] opacity-70 shrink-0">{item.shortcut}</span>
            )}
          </button>
        ),
      )}
    </div>
  );
};
