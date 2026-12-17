export type DockSectionId = 'navigator-color' | 'inspector-brush' | 'layers-history';

export type WorkspacePresetId =
  | 'shoal-modern'
  | 'illustration'
  | 'photography'
  | 'vector'
  | 'animation'
  | 'minimal';

export const MIN_TOOLBAR_WIDTH = 34;
export const MAX_TOOLBAR_WIDTH = 136;
export const DEFAULT_TOOLBAR_WIDTH = 56;

export const MIN_INSPECTOR_WIDTH = 220;
export const MAX_INSPECTOR_WIDTH = 540;
export const DEFAULT_INSPECTOR_WIDTH = 264;

export const MIN_SECTION_HEIGHT = 110;
export const MAX_SECTION_HEIGHT = 560;

export interface WorkspaceLayoutState {
  presetId: WorkspacePresetId;
  toolbarSide: 'left' | 'right';
  inspectorSide: 'right' | 'left';
  toolbarWidth: number;
  inspectorWidth: number;
  sectionHeights: Partial<Record<DockSectionId, number>>;
  dockOrder: DockSectionId[];
  collapsedSections: Partial<Record<DockSectionId, boolean>>;
  hiddenSections: DockSectionId[];
  showFloatingBar: boolean;
  showOptionsBar: boolean;
  showStatusBar: boolean;
}

export const ALL_DOCK_SECTIONS: DockSectionId[] = [
  'navigator-color',
  'inspector-brush',
  'layers-history',
];

export const DOCK_SECTION_LABELS: Record<DockSectionId, string> = {
  'navigator-color': 'Navigator & Color',
  'inspector-brush': 'Properties, Brushes & Vector',
  'layers-history': 'Layers & History',
};

export function clampToolbarWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_TOOLBAR_WIDTH;
  return Math.max(MIN_TOOLBAR_WIDTH, Math.min(MAX_TOOLBAR_WIDTH, Math.round(width)));
}

export function clampInspectorWidth(width: number): number {
  if (!Number.isFinite(width)) return DEFAULT_INSPECTOR_WIDTH;
  return Math.max(MIN_INSPECTOR_WIDTH, Math.min(MAX_INSPECTOR_WIDTH, Math.round(width)));
}

export function clampSectionHeight(height: number): number {
  if (!Number.isFinite(height)) return 240;
  return Math.max(MIN_SECTION_HEIGHT, Math.min(MAX_SECTION_HEIGHT, Math.round(height)));
}

export function computeToolbarColumns(width: number): 1 | 2 | 3 {
  if (width < 52) return 1;
  if (width >= 96) return 3;
  return 2;
}

export interface WorkspacePresetMeta {
  id: WorkspacePresetId;
  name: string;
  subtitle: string;
  layout: WorkspaceLayoutState;
}

export const WORKSPACE_PRESETS: WorkspacePresetMeta[] = [
  {
    id: 'shoal-modern',
    name: 'Shoal Essentials',
    subtitle: 'Focused PC layout — Navigator & Layers open, other panels neatly minimized',
    layout: {
      presetId: 'shoal-modern',
      toolbarSide: 'left',
      inspectorSide: 'right',
      toolbarWidth: DEFAULT_TOOLBAR_WIDTH,
      inspectorWidth: DEFAULT_INSPECTOR_WIDTH,
      sectionHeights: {},
      dockOrder: ['navigator-color', 'inspector-brush', 'layers-history'],
      collapsedSections: { 'inspector-brush': true },
      hiddenSections: [],
      showFloatingBar: true,
      showOptionsBar: true,
      showStatusBar: true,
    },
  },
  {
    id: 'illustration',
    name: 'Digital Painting',
    subtitle: 'Brushes & Color Harmony front-and-center for artists',
    layout: {
      presetId: 'illustration',
      toolbarSide: 'left',
      inspectorSide: 'right',
      toolbarWidth: DEFAULT_TOOLBAR_WIDTH,
      inspectorWidth: 328,
      sectionHeights: {},
      dockOrder: ['inspector-brush', 'navigator-color', 'layers-history'],
      collapsedSections: {},
      hiddenSections: [],
      showFloatingBar: true,
      showOptionsBar: true,
      showStatusBar: true,
    },
  },
  {
    id: 'photography',
    name: 'Photography & Retouch',
    subtitle: 'Navigator, Histogram & Layers prioritized for Camera Raw',
    layout: {
      presetId: 'photography',
      toolbarSide: 'left',
      inspectorSide: 'right',
      toolbarWidth: DEFAULT_TOOLBAR_WIDTH,
      inspectorWidth: 324,
      sectionHeights: {},
      dockOrder: ['navigator-color', 'layers-history', 'inspector-brush'],
      collapsedSections: {},
      hiddenSections: [],
      showFloatingBar: true,
      showOptionsBar: true,
      showStatusBar: true,
    },
  },
  {
    id: 'vector',
    name: 'Vector & Logo Craft',
    subtitle: 'Tracing, Splat & Pen properties top-docked',
    layout: {
      presetId: 'vector',
      toolbarSide: 'left',
      inspectorSide: 'right',
      toolbarWidth: 98,
      inspectorWidth: 320,
      sectionHeights: {},
      dockOrder: ['inspector-brush', 'layers-history', 'navigator-color'],
      collapsedSections: {},
      hiddenSections: [],
      showFloatingBar: true,
      showOptionsBar: true,
      showStatusBar: true,
    },
  },
  {
    id: 'animation',
    name: 'Animation & Rigging',
    subtitle: 'Streamlined 2D timeline, Auto-Rigger, IK & Weight Painter studio',
    layout: {
      presetId: 'animation',
      toolbarSide: 'left',
      inspectorSide: 'right',
      toolbarWidth: 44,
      inspectorWidth: 304,
      sectionHeights: { 'inspector-brush': 380 },
      dockOrder: ['inspector-brush', 'layers-history', 'navigator-color'],
      collapsedSections: { 'navigator-color': true },
      hiddenSections: ['navigator-color'],
      showFloatingBar: false,
      showOptionsBar: true,
      showStatusBar: true,
    },
  },
  {
    id: 'minimal',
    name: 'Zen Focus Canvas',
    subtitle: 'Maximum breathing room — only Layers & Floating Taskbar',
    layout: {
      presetId: 'minimal',
      toolbarSide: 'left',
      inspectorSide: 'right',
      toolbarWidth: 42,
      inspectorWidth: 264,
      sectionHeights: {},
      dockOrder: ['layers-history', 'navigator-color', 'inspector-brush'],
      collapsedSections: {},
      hiddenSections: ['navigator-color', 'inspector-brush'],
      showFloatingBar: true,
      showOptionsBar: false,
      showStatusBar: false,
    },
  },
];

export const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayoutState = {
  ...WORKSPACE_PRESETS[0].layout,
  sectionHeights: {},
  dockOrder: [...WORKSPACE_PRESETS[0].layout.dockOrder],
  collapsedSections: { ...WORKSPACE_PRESETS[0].layout.collapsedSections },
  hiddenSections: [],
};

export function getPresetLayout(presetId: WorkspacePresetId): WorkspaceLayoutState {
  const found = WORKSPACE_PRESETS.find((p) => p.id === presetId) ?? WORKSPACE_PRESETS[0];
  return {
    ...found.layout,
    sectionHeights: { ...found.layout.sectionHeights },
    dockOrder: [...found.layout.dockOrder],
    collapsedSections: { ...found.layout.collapsedSections },
    hiddenSections: [...found.layout.hiddenSections],
  };
}

export function resetWorkspaceLayout(): WorkspaceLayoutState {
  return getPresetLayout('shoal-modern');
}

export function reorderDockSection(
  order: DockSectionId[],
  fromId: DockSectionId,
  toId: DockSectionId,
): DockSectionId[] {
  if (fromId === toId) return [...order];
  const next = order.filter((id) => id !== fromId);
  const targetIdx = next.indexOf(toId);
  if (targetIdx === -1) {
    next.push(fromId);
  } else {
    next.splice(targetIdx, 0, fromId);
  }
  return next;
}

export function moveDockSection(
  order: DockSectionId[],
  id: DockSectionId,
  direction: 'up' | 'down',
): DockSectionId[] {
  const idx = order.indexOf(id);
  if (idx === -1) return [...order];
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= order.length) return [...order];
  const next = [...order];
  [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
  return next;
}

export function toggleSectionCollapsed(
  state: WorkspaceLayoutState,
  id: DockSectionId,
): WorkspaceLayoutState {
  return {
    ...state,
    collapsedSections: {
      ...state.collapsedSections,
      [id]: !state.collapsedSections[id],
    },
  };
}

export function toggleSectionHidden(
  state: WorkspaceLayoutState,
  id: DockSectionId,
): WorkspaceLayoutState {
  const isHidden = state.hiddenSections.includes(id);
  return {
    ...state,
    hiddenSections: isHidden
      ? state.hiddenSections.filter((x) => x !== id)
      : [...state.hiddenSections, id],
  };
}

export function expandSection(
  state: WorkspaceLayoutState,
  id: DockSectionId,
): WorkspaceLayoutState {
  if (!state.collapsedSections[id] && !state.hiddenSections.includes(id)) return state;
  return {
    ...state,
    collapsedSections: {
      ...state.collapsedSections,
      [id]: false,
    },
    hiddenSections: state.hiddenSections.filter((x) => x !== id),
  };
}

/**
 * Compacts all non-Layers dock panels into slim 28px header strips and clears any
 * fixed height cap on Layers so Layers immediately dominates ~90% of the right-hand sidebar.
 */
export function focusLayersSection(state: WorkspaceLayoutState): WorkspaceLayoutState {
  const nextHeights = { ...state.sectionHeights };
  delete nextHeights['layers-history'];
  return {
    ...state,
    sectionHeights: nextHeights,
    collapsedSections: {
      ...state.collapsedSections,
      'navigator-color': true,
      'inspector-brush': true,
      'layers-history': false,
    },
    hiddenSections: state.hiddenSections.filter((x) => x !== 'layers-history'),
  };
}

/**
 * Restores all dock sections to their expanded state.
 */
export function restoreAllDockSections(state: WorkspaceLayoutState): WorkspaceLayoutState {
  return {
    ...state,
    collapsedSections: {
      'navigator-color': false,
      'inspector-brush': false,
      'layers-history': false,
    },
    hiddenSections: [],
  };
}

/**
 * Returns true when Layers is expanded while every other visible dock panel is minimized.
 */
export function isLayersFocused(state: WorkspaceLayoutState): boolean {
  if (state.collapsedSections['layers-history']) return false;
  const others = state.dockOrder.filter(
    (id) => id !== 'layers-history' && !state.hiddenSections.includes(id),
  );
  return others.length > 0 && others.every((id) => Boolean(state.collapsedSections[id]));
}

export function swapWorkspaceSides(state: WorkspaceLayoutState): WorkspaceLayoutState {
  return {
    ...state,
    toolbarSide: state.toolbarSide === 'left' ? 'right' : 'left',
    inspectorSide: state.inspectorSide === 'right' ? 'left' : 'right',
  };
}

export function setToolbarWidthState(
  state: WorkspaceLayoutState,
  width: number,
): WorkspaceLayoutState {
  return {
    ...state,
    toolbarWidth: clampToolbarWidth(width),
  };
}

export function setInspectorWidthState(
  state: WorkspaceLayoutState,
  width: number,
): WorkspaceLayoutState {
  return {
    ...state,
    inspectorWidth: clampInspectorWidth(width),
  };
}

export function setSectionHeightState(
  state: WorkspaceLayoutState,
  id: DockSectionId,
  height: number | undefined,
): WorkspaceLayoutState {
  const next = { ...state.sectionHeights };
  if (height === undefined) {
    delete next[id];
  } else {
    next[id] = clampSectionHeight(height);
  }
  return {
    ...state,
    sectionHeights: next,
  };
}

export function sanitizeWorkspaceLayout(raw: unknown): WorkspaceLayoutState {
  if (!raw || typeof raw !== 'object') return resetWorkspaceLayout();
  const obj = raw as Partial<WorkspaceLayoutState>;
  const validIds = new Set<DockSectionId>(ALL_DOCK_SECTIONS);
  const rawOrder = Array.isArray(obj.dockOrder)
    ? obj.dockOrder.filter((id): id is DockSectionId => validIds.has(id as DockSectionId))
    : [];
  const dedupedOrder: DockSectionId[] = [];
  for (const id of rawOrder) {
    if (!dedupedOrder.includes(id)) dedupedOrder.push(id);
  }
  for (const id of ALL_DOCK_SECTIONS) {
    if (!dedupedOrder.includes(id)) dedupedOrder.push(id);
  }
  const hiddenSections = Array.isArray(obj.hiddenSections)
    ? obj.hiddenSections.filter((id): id is DockSectionId => validIds.has(id as DockSectionId))
    : [];

  const sanitizedHeights: Partial<Record<DockSectionId, number>> = {};
  if (obj.sectionHeights && typeof obj.sectionHeights === 'object') {
    for (const id of ALL_DOCK_SECTIONS) {
      const val = (obj.sectionHeights as Record<string, unknown>)[id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        sanitizedHeights[id] = clampSectionHeight(val);
      }
    }
  }

  return {
    presetId: WORKSPACE_PRESETS.some((p) => p.id === obj.presetId)
      ? (obj.presetId as WorkspacePresetId)
      : 'shoal-modern',
    toolbarSide: obj.toolbarSide === 'right' ? 'right' : 'left',
    inspectorSide: obj.inspectorSide === 'left' ? 'left' : 'right',
    toolbarWidth:
      typeof obj.toolbarWidth === 'number'
        ? clampToolbarWidth(obj.toolbarWidth)
        : DEFAULT_TOOLBAR_WIDTH,
    inspectorWidth:
      typeof obj.inspectorWidth === 'number'
        ? clampInspectorWidth(obj.inspectorWidth)
        : DEFAULT_INSPECTOR_WIDTH,
    sectionHeights: sanitizedHeights,
    dockOrder: dedupedOrder,
    collapsedSections:
      obj.collapsedSections && typeof obj.collapsedSections === 'object' ? obj.collapsedSections : {},
    hiddenSections,
    showFloatingBar: obj.showFloatingBar !== false,
    showOptionsBar: obj.showOptionsBar !== false,
    showStatusBar: obj.showStatusBar !== false,
  };
}
