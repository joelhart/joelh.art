import type { SaveDataV1 } from './types';

const DB_NAME = 'high_country_db';
const DB_VERSION = 1;
const STORE_NAME = 'saves';
const SAVE_KEY = 'active_world';
const PREFS_KEY = 'high_country_prefs_v1';

export interface GamePrefs {
  muted: boolean;
  volume: number;
  lastSeed: string;
  devMode: boolean;
}

export function loadPrefs(): GamePrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { muted: false, volume: 0.7, lastSeed: '', devMode: false };
    const parsed = JSON.parse(raw);
    return {
      muted: Boolean(parsed?.muted),
      volume: typeof parsed?.volume === 'number' ? Math.max(0, Math.min(1, parsed.volume)) : 0.7,
      lastSeed: typeof parsed?.lastSeed === 'string' ? parsed.lastSeed : '',
      devMode: Boolean(parsed?.devMode),
    };
  } catch {
    return { muted: false, volume: 0.7, lastSeed: '', devMode: false };
  }
}

export function savePrefs(prefs: GamePrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveGame(data: SaveDataV1): Promise<boolean> {
  try {
    const db = await openDB();
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(data, SAVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    // Fallback to localStorage for restricted private browsing contexts
    try {
      localStorage.setItem('high_country_save_fallback_v1', JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }
}

export function isValidSave(val: unknown): val is SaveDataV1 {
  if (!val || typeof val !== 'object') return false;
  const s = val as Partial<SaveDataV1>;
  return (
    (s.version === 1 || s.version === 2 || s.version === 3 || s.version === 4 || s.version === 5 || s.version === 6 || s.version === 7) &&
    typeof s.seed === 'string' &&
    s.player !== undefined &&
    typeof s.player.x === 'number' &&
    typeof s.player.y === 'number' &&
    Array.isArray(s.inventory) &&
    Array.isArray(s.chunks)
  );
}

export async function loadGame(): Promise<SaveDataV1 | null> {
  try {
    const db = await openDB();
    const res = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SAVE_KEY);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (isValidSave(res)) return res;
  } catch {
    // Fall through to fallback
  }

  try {
    const raw = localStorage.getItem('high_country_save_fallback_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isValidSave(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function deleteSave(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SAVE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem('high_country_save_fallback_v1');
  } catch {
    // Ignore
  }
}
