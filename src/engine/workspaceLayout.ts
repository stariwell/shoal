export type DockSectionId = 'navigator-color' | 'inspector-brush' | 'layers-history';

export type WorkspacePresetId =
  | 'shoal-modern'
  | 'illustration'
  | 'photography'
  | 'vector'
  | 'minimal';

export interface WorkspaceLayoutState {
  presetId: WorkspacePresetId;
  toolbarSide: 'left' | 'right';
  inspectorSide: 'right' | 'left';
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
    subtitle: 'Balanced cutting-edge layout with Floating Taskbar',
    layout: {
      presetId: 'shoal-modern',
      toolbarSide: 'left',
      inspectorSide: 'right',
      dockOrder: ['navigator-color', 'inspector-brush', 'layers-history'],
      collapsedSections: {},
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
      dockOrder: ['inspector-brush', 'layers-history', 'navigator-color'],
      collapsedSections: {},
      hiddenSections: [],
      showFloatingBar: true,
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
  dockOrder: [...WORKSPACE_PRESETS[0].layout.dockOrder],
  collapsedSections: {},
  hiddenSections: [],
};

export function getPresetLayout(presetId: WorkspacePresetId): WorkspaceLayoutState {
  const found = WORKSPACE_PRESETS.find((p) => p.id === presetId) ?? WORKSPACE_PRESETS[0];
  return {
    ...found.layout,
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

export function swapWorkspaceSides(state: WorkspaceLayoutState): WorkspaceLayoutState {
  return {
    ...state,
    toolbarSide: state.toolbarSide === 'left' ? 'right' : 'left',
    inspectorSide: state.inspectorSide === 'right' ? 'left' : 'right',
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

  return {
    presetId: WORKSPACE_PRESETS.some((p) => p.id === obj.presetId)
      ? (obj.presetId as WorkspacePresetId)
      : 'shoal-modern',
    toolbarSide: obj.toolbarSide === 'right' ? 'right' : 'left',
    inspectorSide: obj.inspectorSide === 'left' ? 'left' : 'right',
    dockOrder: dedupedOrder,
    collapsedSections:
      obj.collapsedSections && typeof obj.collapsedSections === 'object' ? obj.collapsedSections : {},
    hiddenSections,
    showFloatingBar: obj.showFloatingBar !== false,
    showOptionsBar: obj.showOptionsBar !== false,
    showStatusBar: obj.showStatusBar !== false,
  };
}
