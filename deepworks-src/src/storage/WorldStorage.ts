import type { OpResult } from '../data/types/common';
import type { SaveEnvelope, SerializedChunkBlob, StorageCapabilities } from '../data/types/save';
import type { UserSettings } from '../data/types/settings';
import type { WorldId, WorldMetadata } from '../data/types/world';
import { Logger } from '../utils/Logger';

const DB_NAME = 'deepworks_local_db';
const DB_VERSION = 1;
const STORE_WORLDS = 'worlds';
const STORE_CHUNKS = 'chunks';
const STORE_SETTINGS = 'settings';
const SETTINGS_KEY = 'user_settings';

/**
 * Low-level IndexedDB storage abstraction designed around separate world headers
 * and individually addressable sparse chunk delta blobs.
 */
export class WorldStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private readonly memorySettingsFallback = new Map<string, UserSettings>();

  isIndexedDbAvailable(): boolean {
    return typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB !== null;
  }

  async getCapabilities(): Promise<StorageCapabilities> {
    const available = this.isIndexedDbAvailable();
    let estimatedQuotaBytes: number | null = null;
    let estimatedUsageBytes: number | null = null;

    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const estimate = await navigator.storage.estimate();
        estimatedQuotaBytes = estimate.quota ?? null;
        estimatedUsageBytes = estimate.usage ?? null;
      } catch {
        // Ignore quota estimation errors on restricted browsers.
      }
    }

    return {
      indexedDbAvailable: available,
      estimatedQuotaBytes,
      estimatedUsageBytes,
    };
  }

  async open(): Promise<OpResult<IDBDatabase>> {
    if (!this.isIndexedDbAvailable()) {
      return { ok: false, error: 'IndexedDB is unavailable in this browser context.' };
    }

    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_WORLDS)) {
            const worldStore = db.createObjectStore(STORE_WORLDS, { keyPath: 'metadata.id' });
            worldStore.createIndex('by_updatedAt', 'metadata.updatedAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_CHUNKS)) {
            const chunkStore = db.createObjectStore(STORE_CHUNKS, {
              keyPath: ['worldId', 'chunkKey'],
            });
            chunkStore.createIndex('by_world', 'worldId', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
            db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
      });
    }

    try {
      const db = await this.dbPromise;
      return { ok: true, data: db };
    } catch (err) {
      this.dbPromise = null;
      const msg = err instanceof Error ? err.message : 'Unable to open local save database.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async listWorldHeaders(): Promise<OpResult<WorldMetadata[]>> {
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      const envelopes = await this.runRead<SaveEnvelope[]>(conn.data, STORE_WORLDS, (store) => store.getAll());
      const headers = envelopes
        .map((env) => env.metadata)
        .filter((meta): meta is WorldMetadata => Boolean(meta && meta.id))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      return { ok: true, data: headers };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to read world headers.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async putWorldEnvelope(envelope: SaveEnvelope): Promise<OpResult> {
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      await this.runWrite(conn.data, STORE_WORLDS, (store) => store.put(envelope));
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to write world save.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async getWorldEnvelope(worldId: WorldId): Promise<OpResult<SaveEnvelope | null>> {
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      const row = await this.runRead<SaveEnvelope | undefined>(conn.data, STORE_WORLDS, (store) =>
        store.get(worldId)
      );
      return { ok: true, data: row ?? null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to read world save.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async deleteWorldAndChunks(worldId: WorldId): Promise<OpResult> {
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      const db = conn.data;
      await this.runWrite(db, STORE_WORLDS, (store) => store.delete(worldId));
      const existingChunks = await this.getWorldChunkBlobs(worldId);
      if (existingChunks.ok && existingChunks.data && existingChunks.data.length > 0) {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_CHUNKS, 'readwrite');
          const store = tx.objectStore(STORE_CHUNKS);
          for (const blob of existingChunks.data!) {
            store.delete([worldId, blob.chunkKey]);
          }
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error ?? new Error('Failed deleting world chunks.'));
        });
      }
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete world save.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async putChunkBlob(blob: SerializedChunkBlob): Promise<OpResult> {
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      await this.runWrite(conn.data, STORE_CHUNKS, (store) => store.put(blob));
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to persist chunk deltas.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async putChunkBlobsBatch(blobs: ReadonlyArray<SerializedChunkBlob>): Promise<OpResult> {
    if (blobs.length === 0) return { ok: true };
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      const db = conn.data;
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_CHUNKS, 'readwrite');
        const store = tx.objectStore(STORE_CHUNKS);
        for (const blob of blobs) {
          store.put(blob);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed batch chunk write.'));
      });
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to write chunk delta batch.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async getChunkBlob(worldId: WorldId, chunkKey: string): Promise<OpResult<SerializedChunkBlob | null>> {
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      const row = await this.runRead<SerializedChunkBlob | undefined>(conn.data, STORE_CHUNKS, (store) =>
        store.get([worldId, chunkKey])
      );
      return { ok: true, data: row ?? null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load chunk deltas.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async getWorldChunkBlobs(worldId: WorldId): Promise<OpResult<SerializedChunkBlob[]>> {
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      const db = conn.data;
      const rows = await new Promise<SerializedChunkBlob[]>((resolve, reject) => {
        const tx = db.transaction(STORE_CHUNKS, 'readonly');
        const index = tx.objectStore(STORE_CHUNKS).index('by_world');
        const req = index.getAll(IDBKeyRange.only(worldId));
        req.onsuccess = () => resolve((req.result as SerializedChunkBlob[]) ?? []);
        req.onerror = () => reject(req.error ?? new Error('Failed reading world chunk index.'));
      });
      return { ok: true, data: rows };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to query world chunk deltas.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  async loadSettings(): Promise<OpResult<UserSettings | null>> {
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: true, data: this.memorySettingsFallback.get(SETTINGS_KEY) ?? null };
    }

    try {
      const row = await this.runRead<{ key: string; value: UserSettings } | undefined>(
        conn.data,
        STORE_SETTINGS,
        (store) => store.get(SETTINGS_KEY)
      );
      return { ok: true, data: row?.value ?? null };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load settings.';
      Logger.warn('WorldStorage', msg);
      return { ok: false, error: msg };
    }
  }

  async saveSettings(settings: UserSettings): Promise<OpResult> {
    this.memorySettingsFallback.set(SETTINGS_KEY, { ...settings });
    const conn = await this.open();
    if (!conn.ok || !conn.data) {
      return { ok: false, error: conn.error };
    }

    try {
      await this.runWrite(conn.data, STORE_SETTINGS, (store) =>
        store.put({ key: SETTINGS_KEY, value: settings })
      );
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save settings.';
      Logger.error('WorldStorage', msg, err);
      return { ok: false, error: msg };
    }
  }

  private runRead<T>(
    db: IDBDatabase,
    storeName: string,
    op: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = op(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB read transaction failed.'));
    });
  }

  private runWrite<T>(
    db: IDBDatabase,
    storeName: string,
    op: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = op(store);
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? req.error ?? new Error('IndexedDB write transaction failed.'));
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB write transaction aborted.'));
    });
  }
}
