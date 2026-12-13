import type { CloudProjectSummary, SerializedProject } from '../types/editor';

const DB_NAME = 'chromastudio_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'projects';

interface OfflineRecord {
  id: string;
  name: string;
  width: number;
  height: number;
  layerCount: number;
  thumbnail: string;
  updatedAt: string;
  createdAt: string;
  payload: SerializedProject;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineProject(project: SerializedProject, thumbnail: string): Promise<void> {
  const db = await openDb();
  const now = new Date().toISOString();
  const record: OfflineRecord = {
    id: project.id,
    name: project.name,
    width: project.width,
    height: project.height,
    layerCount: project.layers.length,
    thumbnail,
    updatedAt: now,
    createdAt: project.updatedAt || now,
    payload: project,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listOfflineProjects(): Promise<CloudProjectSummary[]> {
  try {
    const db = await openDb();
    const records = await new Promise<OfflineRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result || []) as OfflineRecord[]);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records
      .map((r) => ({
        id: r.id,
        name: r.name,
        ownerId: 'local',
        ownerName: 'Offline Device',
        width: r.width,
        height: r.height,
        layerCount: r.layerCount,
        thumbnail: r.thumbnail,
        updatedAt: r.updatedAt,
        createdAt: r.createdAt,
        version: 1,
        source: 'offline' as const,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function loadOfflineProject(id: string): Promise<SerializedProject | null> {
  try {
    const db = await openDb();
    const record = await new Promise<OfflineRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as OfflineRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return record?.payload || null;
  } catch {
    return null;
  }
}

export async function deleteOfflineProject(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
