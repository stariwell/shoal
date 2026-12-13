import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Bandage,
  Blend,
  Brush,
  Circle,
  CircleDashed,
  Crop,
  Droplet,
  Eraser,
  Flame,
  Hand,
  Hexagon,
  Lasso,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  PenTool,
  Pencil,
  Pipette,
  Search,
  SlidersHorizontal,
  Sparkles,
  Square,
  SquareDashed,
  Stamp,
  Sun,
  Triangle,
  Type,
  Wand2,
  Wind,
} from 'lucide-react';
import type { ToolId } from '../types/editor';

export interface ToolMeta {
  id: ToolId;
  label: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
  group?: ToolId[];
}

export const TOOL_REGISTRY: Record<ToolId, ToolMeta> = {
  move: { id: 'move', label: 'Move Tool', shortcut: 'V', icon: Move },
  'marquee-rect': { id: 'marquee-rect', label: 'Rectangular Marquee', shortcut: 'M', icon: SquareDashed, group: ['marquee-rect', 'marquee-ellipse'] },
  'marquee-ellipse': { id: 'marquee-ellipse', label: 'Elliptical Marquee', shortcut: 'Shift+M', icon: CircleDashed, group: ['marquee-rect', 'marquee-ellipse'] },
  lasso: { id: 'lasso', label: 'Freehand Lasso', shortcut: 'L', icon: Lasso, group: ['lasso', 'lasso-poly'] },
  'lasso-poly': { id: 'lasso-poly', label: 'Polygonal Lasso', shortcut: 'Shift+L', icon: Triangle, group: ['lasso', 'lasso-poly'] },
  'magic-wand': { id: 'magic-wand', label: 'Magic Wand', shortcut: 'W', icon: Wand2 },
  crop: { id: 'crop', label: 'Crop Tool', shortcut: 'C', icon: Crop },
  eyedropper: { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I', icon: Pipette },
  healing: { id: 'healing', label: 'Spot Healing Brush', shortcut: 'J', icon: Bandage },
  brush: { id: 'brush', label: 'Brush Tool', shortcut: 'B', icon: Brush, group: ['brush', 'pencil'] },
  pencil: { id: 'pencil', label: 'Pencil Tool', shortcut: 'Shift+B', icon: Pencil, group: ['brush', 'pencil'] },
  clone: { id: 'clone', label: 'Clone Stamp', shortcut: 'S', icon: Stamp },
  eraser: { id: 'eraser', label: 'Eraser Tool', shortcut: 'E', icon: Eraser },
  bucket: { id: 'bucket', label: 'Paint Bucket', shortcut: 'Shift+G', icon: PaintBucket, group: ['gradient', 'bucket'] },
  gradient: { id: 'gradient', label: 'Gradient Tool', shortcut: 'G', icon: Blend, group: ['gradient', 'bucket'] },
  'blur-tool': { id: 'blur-tool', label: 'Blur Brush', shortcut: 'R', icon: Droplet, group: ['blur-tool', 'smudge'] },
  smudge: { id: 'smudge', label: 'Smudge Tool', shortcut: 'Shift+R', icon: Wind, group: ['blur-tool', 'smudge'] },
  dodge: { id: 'dodge', label: 'Dodge Tool', shortcut: 'O', icon: Sun, group: ['dodge', 'burn'] },
  burn: { id: 'burn', label: 'Burn Tool', shortcut: 'Shift+O', icon: Flame, group: ['dodge', 'burn'] },
  pen: { id: 'pen', label: 'Pen Tool (Bezier)', shortcut: 'P', icon: PenTool, group: ['pen', 'path-select'] },
  'path-select': { id: 'path-select', label: 'Direct Path Selection', shortcut: 'A', icon: MousePointer2, group: ['pen', 'path-select'] },
  text: { id: 'text', label: 'Horizontal Type', shortcut: 'T', icon: Type },
  'shape-rect': { id: 'shape-rect', label: 'Rectangle Tool', shortcut: 'U', icon: Square, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  'shape-ellipse': { id: 'shape-ellipse', label: 'Ellipse Tool', shortcut: 'U', icon: Circle, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  'shape-line': { id: 'shape-line', label: 'Line Tool', shortcut: 'U', icon: Minus, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  'shape-polygon': { id: 'shape-polygon', label: 'Polygon Tool', shortcut: 'U', icon: Hexagon, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  'shape-splat': { id: 'shape-splat', label: 'Vector Ink Splat', shortcut: 'Shift+U', icon: Sparkles, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  hand: { id: 'hand', label: 'Hand Tool (Pan)', shortcut: 'H', icon: Hand },
  zoom: { id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: Search },
};

interface ToolbarProps {
  activeTool: ToolId;
  visibleTools: ToolId[];
  fgColor: string;
  bgColor: string;
  onSelectTool: (tool: ToolId) => void;
  onToolContextMenu?: (e: React.MouseEvent, toolId: ToolId) => void;
  onChangeFgColor: (c: string) => void;
  onChangeBgColor: (c: string) => void;
  onSwapColors: () => void;
  onResetColors: () => void;
  onOpenCustomize: () => void;
  dockSide?: 'left' | 'right';
}

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTool,
  visibleTools,
  fgColor,
  bgColor,
  onSelectTool,
  onToolContextMenu,
  onChangeFgColor,
  onChangeBgColor,
  onSwapColors,
  onResetColors,
  onOpenCustomize,
  dockSide = 'left',
}) => {
  const [twoColumn, setTwoColumn] = useState(true);

  return (
    <>
      {/* Desktop / Tablet Vertical Shoal Tool Dock */}
      <aside
        aria-label="Tools toolbar"
        className={`hidden md:flex flex-col bg-[var(--ps-bg-panel)] ${
          dockSide === 'right' ? 'border-l' : 'border-r'
        } border-[var(--ps-border)] shrink-0 z-20 select-none ${
          twoColumn ? 'w-[66px]' : 'w-[38px]'
        }`}
      >
        {/* Photoshop 1-col / 2-col collapse chevron bar */}
        <button
          type="button"
          onClick={() => setTwoColumn((v) => !v)}
          aria-label={twoColumn ? 'Switch to single column toolbar' : 'Switch to two column toolbar'}
          className="h-4 w-full bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] text-[9px] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] flex items-center justify-start px-1.5 cursor-pointer"
        >
          {twoColumn ? '«' : '»'}
        </button>

        {/* Tool buttons */}
        <div
          className={`flex-1 overflow-y-auto overflow-x-hidden p-1 gap-0.5 ${
            twoColumn ? 'grid grid-cols-2 auto-rows-min content-start' : 'flex flex-col items-center'
          }`}
        >
          {visibleTools.map((toolId) => {
            const meta = TOOL_REGISTRY[toolId];
            if (!meta) return null;
            const Icon = meta.icon;
            const active = activeTool === toolId;
            return (
              <button
                key={toolId}
                type="button"
                aria-label={`${meta.label}${meta.shortcut ? ` (${meta.shortcut})` : ''}`}
                aria-pressed={active}
                title={`${meta.label}${meta.shortcut ? ` (${meta.shortcut})` : ''}${meta.group ? ' · Right-click for group' : ''}`}
                onClick={() => onSelectTool(toolId)}
                onContextMenu={(e) => {
                  if (onToolContextMenu) {
                    e.preventDefault();
                    onToolContextMenu(e, toolId);
                  }
                }}
                className={`w-7 h-7 rounded-[4px] flex items-center justify-center relative transition-all cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[var(--ps-accent)] text-white shadow-sm ring-1 ring-[var(--ps-accent-bright)]/60'
                    : 'text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
                }`}
              >
                <Icon className="w-[15px] h-[15px]" />
                {meta.group && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[2px] right-[2px] w-0 h-0 border-l-[3px] border-l-transparent border-b-[3px] border-b-current opacity-60"
                  />
                )}
              </button>
            );
          })}

          {/* Edit Toolbar button (...) */}
          <button
            type="button"
            aria-label="Customize Toolbar"
            title="Customize Toolbar"
            onClick={onOpenCustomize}
            className="w-7 h-7 rounded-[3px] flex items-center justify-center text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Photoshop Foreground / Background Color Swatch Widget */}
        <div className="p-1.5 border-t border-[var(--ps-border)] flex flex-col items-center gap-1.5">
          <div className="relative w-7 h-7">
            <label
              title="Set Background Color"
              aria-label="Background Color"
              className="absolute bottom-0 right-0 w-4 h-4 rounded-[2px] border border-[#111] shadow cursor-pointer block"
              style={{ backgroundColor: bgColor }}
            >
              <input
                type="color"
                aria-label="Pick background color"
                value={bgColor}
                onChange={(e) => onChangeBgColor(e.target.value)}
                className="sr-only"
              />
            </label>
            <label
              title="Set Foreground Color"
              aria-label="Foreground Color"
              className="absolute top-0 left-0 w-4 h-4 rounded-[2px] border border-white/80 shadow cursor-pointer block z-10"
              style={{ backgroundColor: fgColor }}
            >
              <input
                type="color"
                aria-label="Pick foreground color"
                value={fgColor}
                onChange={(e) => onChangeFgColor(e.target.value)}
                className="sr-only"
              />
            </label>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onSwapColors}
              aria-label="Swap Foreground and Background Colors (X)"
              title="Swap Colors (X)"
              className="p-0.5 text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
            >
              <ArrowLeftRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onResetColors}
              aria-label="Reset Default Colors (D)"
              title="Default Black/White (D)"
              className="w-3 h-3 rounded-[1px] bg-gradient-to-br from-black via-black to-white border border-[var(--ps-border-subtle)] cursor-pointer"
            />
          </div>
        </div>
      </aside>

      {/* Mobile Compact Bottom Tool Strip (< md) */}
      <nav
        aria-label="Mobile tools bar"
        className="md:hidden fixed bottom-0 left-0 right-0 h-12 bg-[var(--ps-bg-panel)] border-t border-[var(--ps-border)] flex items-center gap-1 px-2 overflow-x-auto z-30"
      >
        <label
          aria-label="Foreground color"
          className="w-7 h-7 rounded border-2 border-white/80 shrink-0 mr-1 cursor-pointer"
          style={{ backgroundColor: fgColor }}
        >
          <input
            type="color"
            value={fgColor}
            onChange={(e) => onChangeFgColor(e.target.value)}
            className="sr-only"
          />
        </label>
        {visibleTools.map((toolId) => {
          const meta = TOOL_REGISTRY[toolId];
          if (!meta) return null;
          const Icon = meta.icon;
          const active = activeTool === toolId;
          return (
            <button
              key={toolId}
              type="button"
              aria-label={meta.label}
              aria-pressed={active}
              onClick={() => onSelectTool(toolId)}
              className={`w-10 h-10 rounded flex items-center justify-center shrink-0 ${
                active ? 'bg-[var(--ps-accent)] text-white' : 'text-[var(--ps-text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          );
        })}
      </nav>
    </>
  );
};
