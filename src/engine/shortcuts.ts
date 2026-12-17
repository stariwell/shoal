import type { ShortcutBinding, ToolId } from '../types/editor';

export const DEFAULT_SHORTCUTS: ShortcutBinding[] = [
  // Standard Adobe Photoshop CC Tool Shortcuts
  { action: 'tool:move', label: 'Move Tool', category: 'tools', key: 'v' },
  { action: 'tool:marquee-rect', label: 'Rectangular Marquee', category: 'tools', key: 'm' },
  { action: 'tool:marquee-ellipse', label: 'Elliptical Marquee', category: 'tools', key: 'm', shift: true },
  { action: 'tool:lasso', label: 'Lasso Tool', category: 'tools', key: 'l' },
  { action: 'tool:lasso-poly', label: 'Polygonal Lasso', category: 'tools', key: 'l', shift: true },
  { action: 'tool:lasso-magnetic', label: 'Magnetic Lasso (Edge Snap)', category: 'tools', key: 'l', alt: true },
  { action: 'tool:magic-wand', label: 'Magic Wand', category: 'tools', key: 'w' },
  { action: 'tool:quick-select', label: 'Quick Selection Brush', category: 'tools', key: 'w', shift: true },
  { action: 'tool:crop', label: 'Crop Tool', category: 'tools', key: 'c' },
  { action: 'tool:eyedropper', label: 'Eyedropper', category: 'tools', key: 'i' },
  { action: 'tool:healing', label: 'Spot Healing Brush', category: 'tools', key: 'j' },
  { action: 'tool:patch', label: 'Patch Tool', category: 'tools', key: 'j', shift: true },
  { action: 'tool:red-eye', label: 'Red Eye Removal Tool', category: 'tools', key: 'j', alt: true },
  { action: 'tool:brush', label: 'Brush Tool', category: 'tools', key: 'b' },
  { action: 'tool:pencil', label: 'Pencil Tool', category: 'tools', key: 'b', shift: true },
  { action: 'tool:color-replace', label: 'Color Replacement Brush', category: 'tools', key: 'b', alt: true },
  { action: 'tool:history-brush', label: 'History Brush Tool', category: 'tools', key: 'y' },
  { action: 'tool:clone', label: 'Clone Stamp', category: 'tools', key: 's' },
  { action: 'tool:eraser', label: 'Eraser Tool', category: 'tools', key: 'e' },
  { action: 'tool:bg-eraser', label: 'Background Eraser Tool', category: 'tools', key: 'e', shift: true },
  { action: 'tool:gradient', label: 'Gradient Tool', category: 'tools', key: 'g' },
  { action: 'tool:bucket', label: 'Paint Bucket Tool', category: 'tools', key: 'g', shift: true },
  { action: 'tool:blur-tool', label: 'Blur Tool', category: 'tools', key: 'r' },
  { action: 'tool:sharpen-tool', label: 'Sharpen Brush Tool', category: 'tools', key: 'r', alt: true },
  { action: 'tool:smudge', label: 'Smudge Tool', category: 'tools', key: 'r', shift: true },
  { action: 'tool:dodge', label: 'Dodge Tool', category: 'tools', key: 'o' },
  { action: 'tool:burn', label: 'Burn Tool', category: 'tools', key: 'o', shift: true },
  { action: 'tool:sponge', label: 'Sponge Tool (Sat/Desat)', category: 'tools', key: 'o', alt: true },
  { action: 'tool:pen', label: 'Pen Tool (Bezier)', category: 'tools', key: 'p' },
  { action: 'tool:path-select', label: 'Direct Path Selection', category: 'tools', key: 'a' },
  { action: 'tool:text', label: 'Horizontal Type Tool', category: 'tools', key: 't' },
  { action: 'tool:shape-rect', label: 'Rectangle / Shape Tool', category: 'tools', key: 'u' },
  { action: 'tool:shape-splat', label: 'Vector Ink Splat Stamp', category: 'tools', key: 'u', shift: true },
  { action: 'tool:hand', label: 'Hand Tool (Pan)', category: 'tools', key: 'h' },
  { action: 'tool:rotate-view', label: 'Rotate View Tool', category: 'tools', key: 'h', alt: true },
  { action: 'tool:zoom', label: 'Zoom Tool', category: 'tools', key: 'z' },

  // Edit, Transform, Clipboard & Brush Controls
  { action: 'edit:undo', label: 'Undo', category: 'edit', key: 'z', ctrl: true },
  { action: 'edit:redo', label: 'Redo', category: 'edit', key: 'z', ctrl: true, shift: true },
  { action: 'edit:free-transform', label: 'Free Transform', category: 'edit', key: 't', ctrl: true },
  { action: 'edit:copy', label: 'Copy', category: 'edit', key: 'c', ctrl: true },
  { action: 'edit:cut', label: 'Cut', category: 'edit', key: 'x', ctrl: true },
  { action: 'edit:paste', label: 'Paste', category: 'edit', key: 'v', ctrl: true },
  { action: 'edit:select-all', label: 'Select All', category: 'edit', key: 'a', ctrl: true },
  { action: 'edit:deselect', label: 'Deselect', category: 'edit', key: 'd', ctrl: true },
  { action: 'edit:inverse-selection', label: 'Inverse Selection', category: 'edit', key: 'i', ctrl: true, shift: true },
  { action: 'edit:invert-colors', label: 'Invert Colors', category: 'edit', key: 'i', ctrl: true },
  { action: 'edit:levels', label: 'Adjustments: Levels', category: 'edit', key: 'l', ctrl: true },
  { action: 'edit:curves', label: 'Adjustments: Curves', category: 'edit', key: 'm', ctrl: true },
  { action: 'edit:hue-sat', label: 'Adjustments: Hue/Saturation', category: 'edit', key: 'u', ctrl: true },
  { action: 'edit:content-aware-fill', label: 'Content-Aware Fill', category: 'edit', key: 'f5', shift: true },
  { action: 'filter:camera-raw', label: 'Camera Raw Filter', category: 'edit', key: 'a', ctrl: true, shift: true },
  { action: 'filter:liquify', label: 'Liquify Studio', category: 'edit', key: 'x', ctrl: true, shift: true },
  { action: 'image:image-size', label: 'Image Size', category: 'edit', key: 'i', ctrl: true, alt: true },
  { action: 'image:canvas-size', label: 'Canvas Size', category: 'edit', key: 'c', ctrl: true, alt: true },
  { action: 'edit:swap-colors', label: 'Swap FG/BG Colors', category: 'edit', key: 'x' },
  { action: 'edit:reset-colors', label: 'Default Black/White Colors', category: 'edit', key: 'd' },
  { action: 'brush:decrease', label: 'Decrease Brush Size', category: 'edit', key: '[' },
  { action: 'brush:increase', label: 'Increase Brush Size', category: 'edit', key: ']' },
  { action: 'brush:softer', label: 'Decrease Brush Hardness', category: 'edit', key: '{', shift: true },
  { action: 'brush:harder', label: 'Increase Brush Hardness', category: 'edit', key: '}', shift: true },
  { action: 'edit:fill-fg', label: 'Fill Foreground Color', category: 'edit', key: 'backspace', alt: true },
  { action: 'edit:fill-bg', label: 'Fill Background Color', category: 'edit', key: 'backspace', ctrl: true },

  // File, Layers, Artist QoL & View
  { action: 'ui:command-palette', label: 'Command Palette (Quick Search)', category: 'view', key: 'k', ctrl: true },
  { action: 'ui:brush-studio', label: 'Brush Studio & Creator Engine', category: 'view', key: 'f5' },
  { action: 'file:new', label: 'New Document', category: 'file', key: 'n', ctrl: true },
  { action: 'file:open', label: 'Open Image / PSD / Shoal', category: 'file', key: 'o', ctrl: true },
  { action: 'file:place', label: 'Place Embedded (Import as Layer)', category: 'file', key: 'p', ctrl: true, shift: true },
  { action: 'file:save', label: 'Save Project', category: 'file', key: 's', ctrl: true },
  { action: 'file:export', label: 'Universal Export Studio', category: 'file', key: 'e', ctrl: true, shift: true },
  { action: 'layer:new', label: 'New Raster Layer', category: 'layer', key: 'n', ctrl: true, shift: true },
  { action: 'layer:duplicate', label: 'Duplicate / Layer via Copy', category: 'layer', key: 'j', ctrl: true },
  { action: 'layer:merge-down', label: 'Merge Down', category: 'layer', key: 'e', ctrl: true },
  { action: 'layer:stamp-visible', label: 'Stamp Visible to New Layer', category: 'layer', key: 'e', ctrl: true, shift: true, alt: true },
  { action: 'layer:merge-visible', label: 'Merge Visible Layers', category: 'layer', key: 'm', ctrl: true, shift: true, alt: true },
  { action: 'layer:alpha-lock', label: 'Toggle Layer Alpha Lock', category: 'layer', key: '/' },
  { action: 'layer:clipping-mask', label: 'Create/Release Clipping Mask', category: 'layer', key: 'g', ctrl: true, alt: true },
  { action: 'layer:vector-trace', label: 'Image Trace to Vector', category: 'layer', key: 'k', ctrl: true, shift: true },
  { action: 'view:flip-horizontal', label: 'Flip Canvas View (Non-Destructive)', category: 'view', key: 'h', shift: true },
  { action: 'view:grayscale-proof', label: 'Grayscale Value Check', category: 'view', key: 'y', shift: true },
  { action: 'view:zoom-in', label: 'Zoom In', category: 'view', key: '=', ctrl: true },
  { action: 'view:zoom-out', label: 'Zoom Out', category: 'view', key: '-', ctrl: true },
  { action: 'view:fit-screen', label: 'Fit on Screen', category: 'view', key: '0', ctrl: true },
  { action: 'view:actual-pixels', label: '100% Actual Pixels', category: 'view', key: '1', ctrl: true },
  { action: 'view:toggle-rulers', label: 'Toggle Rulers', category: 'view', key: 'r', ctrl: true },
  { action: 'view:toggle-grid', label: 'Toggle Pixel Grid', category: 'view', key: "'", ctrl: true },
];

export const DEFAULT_TOOLBAR_ORDER: ToolId[] = [
  'move',
  'marquee-rect',
  'marquee-ellipse',
  'lasso',
  'lasso-poly',
  'lasso-magnetic',
  'magic-wand',
  'quick-select',
  'crop',
  'eyedropper',
  'healing',
  'patch',
  'red-eye',
  'brush',
  'pencil',
  'color-replace',
  'clone',
  'history-brush',
  'eraser',
  'bg-eraser',
  'bucket',
  'gradient',
  'blur-tool',
  'sharpen-tool',
  'smudge',
  'dodge',
  'burn',
  'sponge',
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
];

export interface KeyEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

export function matchShortcut(event: KeyEventLike, bindings: ShortcutBinding[]): ShortcutBinding | null {
  let normalizedKey = event.key.toLowerCase();
  // Normalize Ctrl++ (Shift+=) to Ctrl+= for Zoom In convenience
  if (normalizedKey === '+' && (event.ctrlKey || event.metaKey)) {
    normalizedKey = '=';
  }
  const isCtrl = Boolean(event.ctrlKey || event.metaKey);
  const isShift = Boolean(event.shiftKey);
  const isAlt = Boolean(event.altKey);

  for (const b of bindings) {
    const bKey = b.key.toLowerCase();
    // On US keyboards '{' and '}' inherently set shiftKey=true; match even if binding shift flag aligns
    const shiftMatches =
      bKey === '{' || bKey === '}' || bKey === '='
        ? bKey === '=' && isCtrl
          ? true
          : Boolean(b.shift) === isShift
        : Boolean(b.shift) === isShift;

    if (
      bKey === normalizedKey &&
      Boolean(b.ctrl) === isCtrl &&
      shiftMatches &&
      Boolean(b.alt) === isAlt
    ) {
      return b;
    }
  }
  return null;
}

export function formatShortcut(b: Pick<ShortcutBinding, 'key' | 'ctrl' | 'shift' | 'alt'>): string {
  const parts: string[] = [];
  if (b.ctrl) parts.push('Ctrl');
  if (b.alt) parts.push('Alt');
  if (b.shift) parts.push('Shift');
  const displayKey =
    b.key === 'backspace'
      ? 'Backspace'
      : b.key === '='
        ? '+'
        : b.key.length === 1
          ? b.key.toUpperCase()
          : b.key;
  parts.push(displayKey);
  return parts.join('+');
}

export function findShortcutConflict(
  bindings: ShortcutBinding[],
  action: string,
  candidate: Pick<ShortcutBinding, 'key' | 'ctrl' | 'shift' | 'alt'>,
): ShortcutBinding | null {
  const keyLower = candidate.key.toLowerCase();
  return (
    bindings.find(
      (b) =>
        b.action !== action &&
        b.key.toLowerCase() === keyLower &&
        Boolean(b.ctrl) === Boolean(candidate.ctrl) &&
        Boolean(b.shift) === Boolean(candidate.shift) &&
        Boolean(b.alt) === Boolean(candidate.alt),
    ) || null
  );
}
