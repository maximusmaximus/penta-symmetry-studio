import type { ImageTransform, TileSettings, ViewMode } from '@/lib/engine/types';
import type { PolygonModelId, SectionId } from '@/lib/geometry/constants';

export interface StoredLocalDesign {
  id: string;
  title: string;
  authorId: string;
  authorName: string;
  isPublic: boolean;
  createdAt: number;
  backgroundColor: string;
  modelId?: PolygonModelId;
  viewMode?: ViewMode;
  tile?: TileSettings;
  previewDataUrl: string;
  singlePreviewDataUrl?: string;
  sectionConfigs: Partial<
    Record<
      SectionId,
      {
        transform: ImageTransform;
        fileName: string;
        imageDataUrl?: string;
      }
    >
  >;
}

const DB_NAME = 'penta-symmetry-studio';
const DB_VERSION = 1;
const STORE_NAME = 'designs';
const LS_FALLBACK_KEY = 'penta-symmetry-studio-designs-v1';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

function readLocalStorageFallback(): StoredLocalDesign[] {
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredLocalDesign[]) : [];
  } catch {
    return [];
  }
}

function writeLocalStorageFallback(items: StoredLocalDesign[]): void {
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items.slice(0, 12)));
  } catch {
    // Surface the failure so callers don't report a save that never happened.
    throw new Error(LOCAL_STORAGE_FULL_MESSAGE);
  }
}

export const LOCAL_STORAGE_FULL_MESSAGE =
  "Couldn't save in this browser because its storage is full or unavailable. Download your design to keep it.";

export async function saveLocalDesign(design: StoredLocalDesign): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(design);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB write failed'));
    });
    db.close();
  } catch {
    const existing = readLocalStorageFallback().filter((d) => d.id !== design.id);
    writeLocalStorageFallback([design, ...existing]);
  }
}

export async function listLocalDesigns(): Promise<StoredLocalDesign[]> {
  if (typeof window === 'undefined') return [];
  try {
    const db = await openDatabase();
    const items = await new Promise<StoredLocalDesign[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as StoredLocalDesign[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read failed'));
    });
    db.close();
    return items.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return readLocalStorageFallback().sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function deleteLocalDesign(id: string): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB delete failed'));
    });
    db.close();
  } catch {
    writeLocalStorageFallback(readLocalStorageFallback().filter((d) => d.id !== id));
  }
}
