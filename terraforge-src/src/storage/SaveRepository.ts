import { SavedWorldBundle, WorldSaveSummary } from '../types/bridge';

const DB_NAME = 'terraforge-db';
const DB_VERSION = 1;
const STORE_WORLDS = 'worlds';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_WORLDS)) {
        db.createObjectStore(STORE_WORLDS, { keyPath: 'config.id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
}

export class SaveRepository {
  public static async listWorlds(): Promise<WorldSaveSummary[]> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_WORLDS, 'readonly');
      const store = tx.objectStore(STORE_WORLDS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedWorldBundle[]) ?? [];
        const summaries: WorldSaveSummary[] = rows.map((row) => ({
          id: row.config.id,
          name: row.config.name,
          seed: row.config.seed,
          size: row.config.size,
          difficulty: row.config.difficulty,
          updatedAt: row.config.updatedAt,
          playTimeSeconds: row.playTimeSeconds ?? 0,
        }));
        summaries.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(summaries);
      };
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  public static async loadWorld(worldId: string): Promise<SavedWorldBundle | null> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_WORLDS, 'readonly');
      const store = tx.objectStore(STORE_WORLDS);
      const req = store.get(worldId);
      req.onsuccess = () => resolve((req.result as SavedWorldBundle | undefined) ?? null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  public static async saveWorld(bundle: SavedWorldBundle): Promise<void> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_WORLDS, 'readwrite');
      const store = tx.objectStore(STORE_WORLDS);
      const req = store.put(bundle);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  public static async deleteWorld(worldId: string): Promise<void> {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_WORLDS, 'readwrite');
      const store = tx.objectStore(STORE_WORLDS);
      const req = store.delete(worldId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  }

  public static parseImportedJson(jsonText: string): SavedWorldBundle {
    const parsed = JSON.parse(jsonText) as Partial<SavedWorldBundle>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.config ||
      typeof parsed.config.name !== 'string' ||
      typeof parsed.config.seed !== 'number' ||
      typeof parsed.config.widthTiles !== 'number' ||
      typeof parsed.config.heightTiles !== 'number' ||
      !parsed.player ||
      !Array.isArray(parsed.modifiedChunks)
    ) {
      throw new Error('Invalid Terraforge world save format.');
    }

    const now = Date.now();
    return {
      version: 1,
      config: {
        ...parsed.config,
        id: `world_${now}_${Math.floor(Math.random() * 10000)}`,
        name: `${parsed.config.name} (Imported)`.slice(0, 48),
        updatedAt: now,
      },
      timeOfDay: parsed.timeOfDay ?? 0.36,
      playTimeSeconds: parsed.playTimeSeconds ?? 0,
      player: parsed.player,
      modifiedChunks: parsed.modifiedChunks,
    };
  }
}
