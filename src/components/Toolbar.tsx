import React, { useEffect, useRef, useState } from 'react';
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
  Magnet,
  Minus,
  MousePointer2,
  Move,
  PaintBucket,
  PenTool,
  Pencil,
  Pipette,
  RotateCw,
  Ruler,
  Scissors,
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
  Zap,
  CircleDot,
  Eye,
  History,
  Palette,
  Contrast,
} from 'lucide-react';
import type { CollaboratorPresence, ToolId } from '../types/editor';
import {
  DEFAULT_TOOLBAR_WIDTH,
  clampToolbarWidth,
  computeToolbarColumns,
} from '../engine/workspaceLayout';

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
  lasso: { id: 'lasso', label: 'Freehand Lasso', shortcut: 'L', icon: Lasso, group: ['lasso', 'lasso-poly', 'lasso-magnetic'] },
  'lasso-poly': { id: 'lasso-poly', label: 'Polygonal Lasso', shortcut: 'Shift+L', icon: Triangle, group: ['lasso', 'lasso-poly', 'lasso-magnetic'] },
  'lasso-magnetic': { id: 'lasso-magnetic', label: 'Magnetic Lasso (Edge Snap)', shortcut: 'Alt+L', icon: Magnet, group: ['lasso', 'lasso-poly', 'lasso-magnetic'] },
  'magic-wand': { id: 'magic-wand', label: 'Magic Wand', shortcut: 'W', icon: Wand2, group: ['magic-wand', 'quick-select'] },
  'quick-select': { id: 'quick-select', label: 'Quick Selection Brush', shortcut: 'Shift+W', icon: Sparkles, group: ['magic-wand', 'quick-select'] },
  crop: { id: 'crop', label: 'Crop Tool', shortcut: 'C', icon: Crop },
  eyedropper: { id: 'eyedropper', label: 'Eyedropper', shortcut: 'I', icon: Pipette, group: ['eyedropper', 'measure'] },
  measure: { id: 'measure', label: 'Ruler Measure & Straighten', shortcut: 'Shift+I', icon: Ruler, group: ['eyedropper', 'measure'] },
  healing: { id: 'healing', label: 'Spot Healing Brush', shortcut: 'J', icon: Bandage, group: ['healing', 'patch', 'red-eye'] },
  patch: { id: 'patch', label: 'Patch Tool (Seamless)', shortcut: 'Shift+J', icon: CircleDot, group: ['healing', 'patch', 'red-eye'] },
  'red-eye': { id: 'red-eye', label: 'Red Eye Removal', shortcut: 'Alt+J', icon: Eye, group: ['healing', 'patch', 'red-eye'] },
  brush: { id: 'brush', label: 'Brush Tool', shortcut: 'B', icon: Brush, group: ['brush', 'pencil', 'color-replace'] },
  pencil: { id: 'pencil', label: 'Pencil Tool', shortcut: 'Shift+B', icon: Pencil, group: ['brush', 'pencil', 'color-replace'] },
  'color-replace': { id: 'color-replace', label: 'Color Replacement Brush', shortcut: 'Alt+B', icon: Palette, group: ['brush', 'pencil', 'color-replace'] },
  'history-brush': { id: 'history-brush', label: 'History Brush', shortcut: 'Y', icon: History },
  clone: { id: 'clone', label: 'Clone Stamp', shortcut: 'S', icon: Stamp },
  eraser: { id: 'eraser', label: 'Eraser Tool', shortcut: 'E', icon: Eraser, group: ['eraser', 'bg-eraser'] },
  'bg-eraser': { id: 'bg-eraser', label: 'Background Eraser', shortcut: 'Shift+E', icon: Scissors, group: ['eraser', 'bg-eraser'] },
  bucket: { id: 'bucket', label: 'Paint Bucket', shortcut: 'Shift+G', icon: PaintBucket, group: ['gradient', 'bucket'] },
  gradient: { id: 'gradient', label: 'Gradient Tool', shortcut: 'G', icon: Blend, group: ['gradient', 'bucket'] },
  'blur-tool': { id: 'blur-tool', label: 'Blur Brush', shortcut: 'R', icon: Droplet, group: ['blur-tool', 'sharpen-tool', 'smudge'] },
  'sharpen-tool': { id: 'sharpen-tool', label: 'Sharpen Brush', shortcut: 'Alt+R', icon: Zap, group: ['blur-tool', 'sharpen-tool', 'smudge'] },
  smudge: { id: 'smudge', label: 'Smudge Tool', shortcut: 'Shift+R', icon: Wind, group: ['blur-tool', 'sharpen-tool', 'smudge'] },
  dodge: { id: 'dodge', label: 'Dodge Tool', shortcut: 'O', icon: Sun, group: ['dodge', 'burn', 'sponge'] },
  burn: { id: 'burn', label: 'Burn Tool', shortcut: 'Shift+O', icon: Flame, group: ['dodge', 'burn', 'sponge'] },
  sponge: { id: 'sponge', label: 'Sponge Tool (Sat/Desat)', shortcut: 'Alt+O', icon: Contrast, group: ['dodge', 'burn', 'sponge'] },
  pen: { id: 'pen', label: 'Pen Tool (Bezier)', shortcut: 'P', icon: PenTool, group: ['pen', 'path-select'] },
  'path-select': { id: 'path-select', label: 'Direct Path Selection', shortcut: 'A', icon: MousePointer2, group: ['pen', 'path-select'] },
  text: { id: 'text', label: 'Horizontal Type', shortcut: 'T', icon: Type },
  'shape-rect': { id: 'shape-rect', label: 'Rectangle Tool', shortcut: 'U', icon: Square, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  'shape-ellipse': { id: 'shape-ellipse', label: 'Ellipse Tool', shortcut: 'U', icon: Circle, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  'shape-line': { id: 'shape-line', label: 'Line Tool', shortcut: 'U', icon: Minus, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  'shape-polygon': { id: 'shape-polygon', label: 'Polygon Tool', shortcut: 'U', icon: Hexagon, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  'shape-splat': { id: 'shape-splat', label: 'Vector Ink Splat', shortcut: 'Shift+U', icon: Sparkles, group: ['shape-rect', 'shape-ellipse', 'shape-line', 'shape-polygon', 'shape-splat'] },
  hand: { id: 'hand', label: 'Hand Tool (Pan)', shortcut: 'H', icon: Hand, group: ['hand', 'rotate-view'] },
  'rotate-view': { id: 'rotate-view', label: 'Rotate View Tool', shortcut: 'Alt+H', icon: RotateCw, group: ['hand', 'rotate-view'] },
  zoom: { id: 'zoom', label: 'Zoom Tool', shortcut: 'Z', icon: Search },
};

interface ToolbarProps {
  activeTool: ToolId;
  visibleTools: ToolId[];
  fgColor: string;
  bgColor: string;
  width?: number;
  onResizeWidth?: (width: number) => void;
  onSelectTool: (tool: ToolId) => void;
  onToolContextMenu?: (e: React.MouseEvent, toolId: ToolId) => void;
  onChangeFgColor: (c: string) => void;
  onChangeBgColor: (c: string) => void;
  onSwapColors: () => void;
  onResetColors: () => void;
  onOpenCustomize: () => void;
  dockSide?: 'left' | 'right';
  quickMaskActive?: boolean;
  onToggleQuickMask?: () => void;
  remotePeers?: CollaboratorPresence[];
}

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTool,
  visibleTools,
  fgColor,
  bgColor,
  width = DEFAULT_TOOLBAR_WIDTH,
  onResizeWidth,
  onSelectTool,
  onToolContextMenu,
  onChangeFgColor,
  onChangeBgColor,
  onSwapColors,
  onResetColors,
  onOpenCustomize,
  dockSide = 'left',
  quickMaskActive = false,
  onToggleQuickMask,
  remotePeers = [],
}) => {
  const [resizing, setResizing] = useState(false);
  const [flyout, setFlyout] = useState<{ toolId: ToolId; group: ToolId[]; top: number; edgeX: number } | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());
  const toolbarRef = useRef<HTMLElement>(null);
  const dragStartRef = useRef<{ startX: number; startW: number } | null>(null);

  useEffect(() => {
    const hasRecentClick = remotePeers.some((p) => p.lastClick && Date.now() - p.lastClick.ts < 1200);
    if (!hasRecentClick) return;
    const id = window.setInterval(() => setNowTs(Date.now()), 180);
    return () => window.clearInterval(id);
  }, [remotePeers]);

  useEffect(() => {
    if (!flyout) return;
    const onDown = (ev: PointerEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target?.closest('[data-testid="toolbar-group-flyout"]')) return;
      setFlyout(null);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setFlyout(null);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [flyout]);

  const clampedWidth = clampToolbarWidth(width);
  const cols = computeToolbarColumns(clampedWidth);

  const cycleColumns = () => {
    if (!onResizeWidth) return;
    if (cols === 1) onResizeWidth(DEFAULT_TOOLBAR_WIDTH);
    else if (cols === 2) onResizeWidth(98);
    else onResizeWidth(36);
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onResizeWidth) return;
    // Prevent mobile touch taps near toolbar edges from accidentally resizing the toolbar
    if (e.pointerType === 'touch') return;
    e.preventDefault();
    e.stopPropagation();
    let startedDrag = false;
    dragStartRef.current = { startX: e.clientX, startW: clampedWidth };
    const target = e.currentTarget;
    target.setPointerCapture?.(e.pointerId);

    const onMove = (ev: PointerEvent) => {
      if (!dragStartRef.current) return;
      const dx = ev.clientX - dragStartRef.current.startX;
      if (!startedDrag && Math.abs(dx) < 4) return;
      if (!startedDrag) {
        startedDrag = true;
        setResizing(true);
      }
      const next = dockSide === 'right' ? dragStartRef.current.startW - dx : dragStartRef.current.startW + dx;
      onResizeWidth(clampToolbarWidth(next));
    };

    const onUp = () => {
      setResizing(false);
      dragStartRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const gridClass =
    cols === 1
      ? 'flex flex-col items-center'
      : cols === 3
        ? 'grid grid-cols-3 auto-rows-min content-start justify-items-center'
        : 'grid grid-cols-2 auto-rows-min content-start justify-items-center';

  return (
    <>
      {/* Desktop / Tablet Vertical Shoal Tool Dock with Drag-Resizable Edge */}
      <aside
        ref={toolbarRef}
        aria-label="Tools toolbar"
        data-testid="tools-toolbar"
        style={{ width: `${clampedWidth}px` }}
        className={`hidden md:flex flex-col relative bg-[var(--ps-bg-panel)] ${
          dockSide === 'right' ? 'border-l' : 'border-r'
        } border-[var(--ps-border)] shrink-0 z-20 select-none`}
      >
        {/* Photoshop 1/2/3-col cycle chevron bar (scoped button prevents stray top-bar taps resizing toolbar) */}
        <div className="h-5 w-full bg-[var(--ps-bg-panel-header)] border-b border-[var(--ps-border)] flex items-center justify-between px-1 shrink-0">
          <button
            type="button"
            onClick={cycleColumns}
            aria-label={`Cycle toolbar columns (currently ${cols} column${cols > 1 ? 's' : ''})`}
            title="Click to cycle 1/2/3 columns"
            className="w-4 h-3.5 rounded text-[9px] text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] flex items-center justify-center cursor-pointer shrink-0"
          >
            {cols === 1 ? '»' : '«'}
          </button>
          {cols === 3 && <span className="text-[8px] font-mono-num text-[var(--ps-text-dim)]">{clampedWidth}px</span>}
        </div>

        {/* Tool buttons */}
        <div className={`flex-1 overflow-y-auto overflow-x-hidden p-0.5 gap-0.5 ${gridClass}`}>
          {visibleTools.map((toolId) => {
            const meta = TOOL_REGISTRY[toolId];
            if (!meta) return null;
            const Icon = meta.icon;
            const active = activeTool === toolId;
            const targetKey = `tool:${toolId}`;
            const hoveringPeers = remotePeers.filter((p) => p.uiCursor?.target === targetKey);
            const clickingPeer = remotePeers.find((p) => p.lastClick?.target === targetKey && nowTs - p.lastClick.ts < 1050);
            const isFlyoutHost = flyout?.toolId === toolId;
            return (
              <button
                key={toolId}
                type="button"
                data-collab-target={targetKey}
                aria-label={`${meta.label}${meta.shortcut ? ` (${meta.shortcut})` : ''}`}
                aria-pressed={active}
                title={`${meta.label}${meta.shortcut ? ` (${meta.shortcut})` : ''}${meta.group ? ' · Right-click for group' : ''}`}
                onClick={() => {
                  setFlyout(null);
                  onSelectTool(toolId);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (meta.group && meta.group.length > 1 && toolbarRef.current) {
                    const tbRect = toolbarRef.current.getBoundingClientRect();
                    const btnRect = e.currentTarget.getBoundingClientRect();
                    const estH = meta.group.length * 32 + 24;
                    const clampedTop = Math.max(36, Math.min(window.innerHeight - estH - 12, btnRect.top));
                    const edgeX = dockSide === 'right' ? window.innerWidth - tbRect.left : tbRect.right;
                    setFlyout({ toolId, group: meta.group, top: clampedTop, edgeX });
                  } else if (onToolContextMenu) {
                    onToolContextMenu(e, toolId);
                  }
                }}
                className={`w-6 h-6 rounded-[3px] flex items-center justify-center relative transition-colors cursor-pointer shrink-0 ring-1 ${
                  active || isFlyoutHost
                    ? 'bg-[var(--ps-accent)] text-white shadow-sm ring-[var(--ps-accent-bright)]/60'
                    : 'ring-transparent text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
                }`}
              >
                <Icon className="w-[13.5px] h-[13.5px]" />
                {meta.group && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[1.5px] right-[1.5px] w-0 h-0 border-l-[2.5px] border-l-transparent border-b-[2.5px] border-b-current opacity-60"
                  />
                )}
                {hoveringPeers.length > 0 && (
                  <span
                    aria-hidden="true"
                    title={hoveringPeers.map((p) => p.name).join(', ')}
                    className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full border border-[#0f172a] shadow"
                    style={{ backgroundColor: hoveringPeers[0].color }}
                  />
                )}
                {clickingPeer && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 rounded-[3px] animate-ping pointer-events-none"
                    style={{ border: `2px solid ${clickingPeer.color}` }}
                  />
                )}
              </button>
            );
          })}

          {/* Edit Toolbar button (...) */}
          <button
            type="button"
            data-collab-target="tool:customize"
            aria-label="Customize Toolbar"
            title="Customize Toolbar"
            onClick={onOpenCustomize}
            className="w-6 h-6 rounded-[3px] flex items-center justify-center text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)] cursor-pointer shrink-0"
          >
            <SlidersHorizontal className="w-3 h-3" />
          </button>
        </div>

        {/* Edge-Docked Tool Group Flyout (flush against inner toolbar edge, zero sibling overlap) */}
        {flyout && (
          <div
            role="menu"
            data-testid="toolbar-group-flyout"
            style={
              dockSide === 'right'
                ? { top: `${flyout.top}px`, right: `${flyout.edgeX}px` }
                : { top: `${flyout.top}px`, left: `${flyout.edgeX}px` }
            }
            className={`fixed z-50 min-w-[200px] py-1 shoal-glass bg-[var(--ps-bg-panel)]/95 border border-[var(--ps-border)] shadow-2xl ${
              dockSide === 'right' ? 'rounded-l-md border-r-0' : 'rounded-r-md border-l-0'
            }`}
          >
            <div className="px-2.5 py-1 border-b border-[var(--ps-border-subtle)] text-[9.5px] uppercase tracking-wider font-semibold text-[var(--ps-text-muted)] flex items-center justify-between">
              <span>Tool Group</span>
              <span className="text-[9px] font-normal opacity-75">Docked</span>
            </div>
            {flyout.group.map((tid) => {
              const m = TOOL_REGISTRY[tid];
              if (!m) return null;
              const SubIcon = m.icon;
              const isSelected = activeTool === tid;
              return (
                <button
                  key={tid}
                  type="button"
                  role="menuitem"
                  data-collab-target={`tool:${tid}`}
                  onClick={() => {
                    onSelectTool(tid);
                    setFlyout(null);
                  }}
                  className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-3 text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[var(--ps-accent)] text-white font-medium'
                      : 'text-[var(--ps-text)] hover:bg-[var(--ps-bg-control)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <SubIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{m.label}</span>
                  </span>
                  {m.shortcut && (
                    <span className={`text-[10px] font-mono-num shrink-0 ${isSelected ? 'text-white/80' : 'text-[var(--ps-text-muted)]'}`}>
                      {m.shortcut}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Photoshop Foreground / Background Color Swatch Widget */}
        <div className="p-1 border-t border-[var(--ps-border)] flex flex-col items-center gap-1">
          <div className="relative w-6 h-6">
            <label
              title="Set Background Color"
              aria-label="Background Color"
              className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-[2px] border border-[#111] shadow cursor-pointer block"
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
              className="absolute top-0 left-0 w-3.5 h-3.5 rounded-[2px] border border-white/80 shadow cursor-pointer block z-10"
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
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onSwapColors}
              aria-label="Swap Foreground and Background Colors (X)"
              title="Swap Colors (X)"
              className="p-0.5 text-[var(--ps-text-muted)] hover:text-[var(--ps-text)] cursor-pointer"
            >
              <ArrowLeftRight className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={onResetColors}
              aria-label="Reset Default Colors (D)"
              title="Default Black/White (D)"
              className="w-2.5 h-2.5 rounded-[1px] bg-gradient-to-br from-black via-black to-white border border-[var(--ps-border-subtle)] cursor-pointer"
            />
          </div>
          {onToggleQuickMask && (
            <button
              type="button"
              data-collab-target="tool:quickmask"
              aria-pressed={quickMaskActive}
              aria-label="Edit in Quick Mask Mode (Q)"
              title={quickMaskActive ? 'Exit Quick Mask Mode → Convert to Selection (Q)' : 'Edit in Quick Mask Mode (Q)'}
              onClick={onToggleQuickMask}
              className={`mt-1 w-6 h-5 rounded-[3px] flex items-center justify-center border transition cursor-pointer ${
                quickMaskActive
                  ? 'bg-rose-600/90 border-rose-300 text-white shadow'
                  : 'bg-[var(--ps-bg-control)] border-[var(--ps-border-subtle)] text-[var(--ps-text-muted)] hover:text-white'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full border ${quickMaskActive ? 'bg-white/90 border-white' : 'border-current'}`} />
            </button>
          )}
        </div>

        {/* Edge-Drag Horizontal Resizer (flush outer edge, mouse/pen only, 4px drag threshold) */}
        {onResizeWidth && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize tools toolbar"
            data-testid="toolbar-resizer"
            title="Drag edge to resize toolbar · Double-click to reset"
            onPointerDown={handleResizePointerDown}
            onDoubleClick={() => onResizeWidth(DEFAULT_TOOLBAR_WIDTH)}
            className={`absolute top-0 bottom-0 w-[4px] cursor-col-resize z-30 transition-colors touch-none ${
              dockSide === 'right' ? 'left-0' : 'right-0'
            } ${
              resizing
                ? 'bg-[var(--ps-accent-bright)]/80'
                : 'bg-transparent hover:bg-[var(--ps-accent-bright)]/50'
            }`}
          />
        )}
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
