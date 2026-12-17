/**
 * Saved Shared Workspaces Registry — persists previously created/joined shared
 * collaboration rooms so users can see old shared workspaces and rejoin in 1 click.
 */

export interface SavedSharedWorkspace {
  code: string;
  name: string;
  displayName: string;
  lastVisitedAt: string;
  pinned?: boolean;
  role?: 'host' | 'member';
}

export const SAVED_SHARED_WORKSPACES_KEY = 'shoal_saved_shared_workspaces_v1';
const MAX_SAVED_WORKSPACES = 24;

export function normalizeWorkspaceCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function sortSavedSharedWorkspaces(list: SavedSharedWorkspace[]): SavedSharedWorkspace[] {
  return [...list].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return Date.parse(b.lastVisitedAt || '') - Date.parse(a.lastVisitedAt || '');
  });
}

export function upsertSavedSharedWorkspace(
  list: SavedSharedWorkspace[],
  entry: {
    code: string;
    name?: string;
    displayName?: string;
    role?: 'host' | 'member';
    visitedAt?: string;
  },
): SavedSharedWorkspace[] {
  const code = normalizeWorkspaceCode(entry.code);
  if (!code) return list;
  const now = entry.visitedAt || new Date().toISOString();
  const existing = list.find((w) => normalizeWorkspaceCode(w.code) === code);
  const nextItem: SavedSharedWorkspace = {
    code,
    name: (entry.name || existing?.name || 'Shared Workspace').trim() || 'Shared Workspace',
    displayName: (entry.displayName || existing?.displayName || 'Guest Designer').trim() || 'Guest Designer',
    lastVisitedAt: now,
    pinned: existing?.pinned ?? false,
    role: entry.role ?? existing?.role ?? 'member',
  };
  const filtered = list.filter((w) => normalizeWorkspaceCode(w.code) !== code);
  return sortSavedSharedWorkspaces([nextItem, ...filtered]).slice(0, MAX_SAVED_WORKSPACES);
}

export function togglePinSavedSharedWorkspace(
  list: SavedSharedWorkspace[],
  code: string,
): SavedSharedWorkspace[] {
  const target = normalizeWorkspaceCode(code);
  const updated = list.map((item) =>
    normalizeWorkspaceCode(item.code) === target
      ? { ...item, pinned: !item.pinned }
      : item,
  );
  return sortSavedSharedWorkspaces(updated);
}

export function renameSavedSharedWorkspace(
  list: SavedSharedWorkspace[],
  code: string,
  newName: string,
): SavedSharedWorkspace[] {
  const target = normalizeWorkspaceCode(code);
  const clean = newName.trim();
  if (!clean) return list;
  return list.map((item) =>
    normalizeWorkspaceCode(item.code) === target ? { ...item, name: clean } : item,
  );
}

export function removeSavedSharedWorkspace(
  list: SavedSharedWorkspace[],
  code: string,
): SavedSharedWorkspace[] {
  const target = normalizeWorkspaceCode(code);
  return list.filter((item) => normalizeWorkspaceCode(item.code) !== target);
}

export function parseSavedSharedWorkspaces(raw: string | null): SavedSharedWorkspace[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: SavedSharedWorkspace[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const code = typeof item.code === 'string' ? normalizeWorkspaceCode(item.code) : '';
      if (!code) continue;
      out.push({
        code,
        name: typeof item.name === 'string' && item.name.trim() ? item.name.trim() : 'Shared Workspace',
        displayName:
          typeof item.displayName === 'string' && item.displayName.trim()
            ? item.displayName.trim()
            : 'Guest Designer',
        lastVisitedAt:
          typeof item.lastVisitedAt === 'string' && !Number.isNaN(Date.parse(item.lastVisitedAt))
            ? item.lastVisitedAt
            : new Date().toISOString(),
        pinned: Boolean(item.pinned),
        role: item.role === 'host' ? 'host' : 'member',
      });
    }
    return sortSavedSharedWorkspaces(out).slice(0, MAX_SAVED_WORKSPACES);
  } catch {
    return [];
  }
}

export function loadSavedSharedWorkspaces(): SavedSharedWorkspace[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  return parseSavedSharedWorkspaces(window.localStorage.getItem(SAVED_SHARED_WORKSPACES_KEY));
}

export function persistSavedSharedWorkspaces(list: SavedSharedWorkspace[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SAVED_SHARED_WORKSPACES_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

export function formatWorkspaceLastVisited(iso: string, nowMs = Date.now()): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}
