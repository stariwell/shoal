/**
 * Crash-Safe IndexedDB Autosave & Instant Session Recovery Engine
 * Stores full layered SerializedProject snapshots, animation settings, and active tool metadata
 * asynchronously inside IndexedDB so browser refreshes or crashes never lose multi-megabyte work.
 */
import type { AnimationState, CanvasPaperSettings, SerializedProject } from '../types/editor';

export const AUTOSAVE_DB_NAME = 'shoal_studio_autosave_db';
export const AUTOSAVE_STORE_NAME = 'sessions';
export const AUTOSAVE_RECORD_KEY = 'active_session_v1';
export const AUTOSAVE_SCHEMA_VERSION = 1;

export interface AutosaveDocumentPayload {
  schemaVersion: number;
  savedAt: string;
  project: SerializedProject;
  animation?: AnimationState;
  paper?: CanvasPaperSettings;
  fgColor?: string;
  bgColor?: string;
}

/**
 * Pure validation & sanitization of a recovered autosave payload (unit-testable without IndexedDB).
 */
export function validateAutosavePayload(raw: unknown): AutosaveDocumentPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const rec = raw as Partial<AutosaveDocumentPayload>;
  if (rec.schemaVersion !== AUTOSAVE_SCHEMA_VERSION) return null;
  if (!rec.project || typeof rec.project !== 'object') return null;
  const p = rec.project;
  if (
    typeof p.width !== 'number' ||
    typeof p.height !== 'number' ||
    p.width < 1 ||
    p.height < 1 ||
    !Array.isArray(p.layers) ||
    p.layers.length === 0
  ) {
    return null;
  }
  return {
    schemaVersion: AUTOSAVE_SCHEMA_VERSION,
    savedAt: typeof rec.savedAt === 'string' ? rec.savedAt : new Date().toISOString(),
    project: p,
    animation: rec.animation,
    paper: rec.paper,
    fgColor: typeof rec.fgColor === 'string' ? rec.fgColor : undefined,
    bgColor: typeof rec.bgColor === 'string' ? rec.bgColor : undefined,
  };
}

export function formatRelativeAutosaveAge(isoTimestamp: string, nowMs = Date.now()): string {
  const ts = Date.parse(isoTimestamp);
  if (!Number.isFinite(ts)) return 'just now';
  const diffSec = Math.max(0, Math.round((nowMs - ts) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

function openAutosaveDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(AUTOSAVE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AUTOSAVE_STORE_NAME)) {
          db.createObjectStore(AUTOSAVE_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeAutosaveSession(payload: AutosaveDocumentPayload): Promise<boolean> {
  const db = await openAutosaveDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTOSAVE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(AUTOSAVE_STORE_NAME);
      store.put(payload, AUTOSAVE_RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function readAutosaveSession(): Promise<AutosaveDocumentPayload | null> {
  const db = await openAutosaveDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTOSAVE_STORE_NAME, 'readonly');
      const store = tx.objectStore(AUTOSAVE_STORE_NAME);
      const req = store.get(AUTOSAVE_RECORD_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(validateAutosavePayload(req.result));
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function clearAutosaveSession(): Promise<boolean> {
  const db = await openAutosaveDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUTOSAVE_STORE_NAME, 'readwrite');
      tx.objectStore(AUTOSAVE_STORE_NAME).delete(AUTOSAVE_RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}
