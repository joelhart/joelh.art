import type { SerializedChunkBlob, SerializedChunkDeltaEntry } from '../data/types/save';
import {
  TileId,
  WallId,
  type ChunkCoord,
  type ChunkData,
  type ChunkDeltaEntry,
  type ChunkKey,
  type WorldConfig,
} from '../data/types/world';
import { TerrainGenerator } from './generation/TerrainGenerator';

export interface ChunkPerformanceMetrics {
  loadedChunks: number;
  visibleChunks: number;
  queuedChunks: number;
  modifiedChunkCount: number;
  totalGenerated: number;
  totalEvicted: number;
  lastGenMs: number;
  avgGenMs: number;
}

export class ChunkManager {
  private readonly loadedChunks = new Map<ChunkKey, ChunkData>();
  private readonly savedDeltaCache = new Map<ChunkKey, SerializedChunkDeltaEntry[]>();
  private readonly generationQueue: ChunkCoord[] = [];
  private readonly queuedKeys = new Set<ChunkKey>();
  private readonly terrainGen = new TerrainGenerator();

  private totalGenerated = 0;
  private totalEvicted = 0;
  private totalGenMs = 0;
  private lastGenMs = 0;

  private readonly chunkSizeTiles: number;

  constructor(chunkSizeTiles = 32) {
    this.chunkSizeTiles = chunkSizeTiles;
  }

  static makeKey(cx: number, cy: number): ChunkKey {
    return `${cx},${cy}`;
  }

  getChunkSizeTiles(): number {
    return this.chunkSizeTiles;
  }

  getTerrainGenerator(): TerrainGenerator {
    return this.terrainGen;
  }

  worldTileToChunkCoord(tx: number, ty: number): ChunkCoord {
    return {
      cx: Math.floor(tx / this.chunkSizeTiles),
      cy: Math.floor(ty / this.chunkSizeTiles),
    };
  }

  getLoadedChunk(cx: number, cy: number): ChunkData | undefined {
    return this.loadedChunks.get(ChunkManager.makeKey(cx, cy));
  }

  getAllLoadedChunks(): ReadonlyArray<ChunkData> {
    return Array.from(this.loadedChunks.values());
  }

  getLoadedChunkCount(): number {
    return this.loadedChunks.size;
  }

  getModifiedChunkKeys(): ChunkKey[] {
    const keys = new Set<ChunkKey>();
    for (const [k, chunk] of this.loadedChunks.entries()) {
      if (chunk.deltas.size > 0) keys.add(k);
    }
    for (const [k, list] of this.savedDeltaCache.entries()) {
      if (list.length > 0) keys.add(k);
    }
    return Array.from(keys);
  }

  /**
   * Hydrates persisted delta lists into memory before streaming begins.
   */
  hydrateSavedDeltas(blobs: ReadonlyArray<SerializedChunkBlob>): void {
    this.savedDeltaCache.clear();
    for (const blob of blobs) {
      if (blob.deltas.length > 0) {
        this.savedDeltaCache.set(blob.chunkKey as ChunkKey, [...blob.deltas]);
      }
    }
  }

  /**
   * Synchronously returns a chunk (generating + applying any saved deltas immediately if not loaded).
   */
  getOrCreateChunkSync(config: WorldConfig, cx: number, cy: number, tick: number): ChunkData | null {
    const maxCx = Math.max(0, Math.ceil(config.widthTiles / config.chunkSizeTiles) - 1);
    const maxCy = Math.max(0, Math.ceil(config.heightTiles / config.chunkSizeTiles) - 1);
    if (cx < 0 || cy < 0 || cx > maxCx || cy > maxCy) {
      return null;
    }

    const key = ChunkManager.makeKey(cx, cy);
    const existing = this.loadedChunks.get(key);
    if (existing) {
      existing.lastTouchedTick = tick;
      return existing;
    }

    const chunk = this.terrainGen.generateChunk(config, cx, cy, tick);
    this.applySavedDeltasIfPresent(config, chunk);
    this.loadedChunks.set(key, chunk);

    this.totalGenerated += 1;
    this.lastGenMs = chunk.generationTimeMs;
    this.totalGenMs += chunk.generationTimeMs;

    return chunk;
  }

  /**
   * Streams chunks around (centerCx, centerCy) with separate load, render, and unload distances.
   * Uses a per-frame time budget so chunk generation never stalls frame rates.
   */
  streamAround(
    config: WorldConfig,
    centerCx: number,
    centerCy: number,
    loadRadius: number,
    renderRadius: number,
    evictRadius: number,
    tick: number,
    frameBudgetMs = 6,
    onUnloadModified?: (blob: SerializedChunkBlob) => void
  ): { visibleChunks: ChunkData[]; newlyLoadedCount: number } {
    const maxCx = Math.max(0, Math.ceil(config.widthTiles / config.chunkSizeTiles) - 1);
    const maxCy = Math.max(0, Math.ceil(config.heightTiles / config.chunkSizeTiles) - 1);

    const minLoadX = Math.max(0, centerCx - loadRadius);
    const maxLoadX = Math.min(maxCx, centerCx + loadRadius);
    const minLoadY = Math.max(0, centerCy - loadRadius);
    const maxLoadY = Math.min(maxCy, centerCy + loadRadius);

    for (let cy = minLoadY; cy <= maxLoadY; cy++) {
      for (let cx = minLoadX; cx <= maxLoadX; cx++) {
        const key = ChunkManager.makeKey(cx, cy);
        const loaded = this.loadedChunks.get(key);
        if (loaded) {
          loaded.lastTouchedTick = tick;
        } else if (!this.queuedKeys.has(key)) {
          this.queuedKeys.add(key);
          this.generationQueue.push({ cx, cy });
        }
      }
    }

    // Prioritize closest chunks to camera/player center
    this.generationQueue.sort((a, b) => {
      const da = Math.abs(a.cx - centerCx) + Math.abs(a.cy - centerCy);
      const db = Math.abs(b.cx - centerCx) + Math.abs(b.cy - centerCy);
      return da - db;
    });

    // Generate within time budget (always ensure immediate center tile is ready on frame 1)
    let newlyLoadedCount = 0;
    const budgetStart = typeof performance !== 'undefined' ? performance.now() : Date.now();

    while (this.generationQueue.length > 0) {
      const next = this.generationQueue[0];
      const dist = Math.max(Math.abs(next.cx - centerCx), Math.abs(next.cy - centerCy));
      if (dist > loadRadius) {
        this.generationQueue.shift();
        this.queuedKeys.delete(ChunkManager.makeKey(next.cx, next.cy));
        continue;
      }

      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - budgetStart;
      if (newlyLoadedCount > 0 && elapsed >= frameBudgetMs && dist > 1) {
        break;
      }

      this.generationQueue.shift();
      const key = ChunkManager.makeKey(next.cx, next.cy);
      this.queuedKeys.delete(key);

      if (!this.loadedChunks.has(key)) {
        const chunk = this.getOrCreateChunkSync(config, next.cx, next.cy, tick);
        if (chunk) {
          newlyLoadedCount += 1;
          this.markAdjacentLoadedChunksDirty(next.cx, next.cy);
        }
      }
    }

    // Unload distant chunks beyond evictRadius, persisting sparse deltas before eviction
    for (const [key, chunk] of this.loadedChunks.entries()) {
      const dist = Math.max(Math.abs(chunk.coord.cx - centerCx), Math.abs(chunk.coord.cy - centerCy));
      if (dist > evictRadius) {
        if (chunk.deltas.size > 0) {
          const serialized = this.exportChunkBlob(config, chunk);
          this.savedDeltaCache.set(key, serialized.deltas);
          if (chunk.modifiedSinceSave && onUnloadModified) {
            onUnloadModified(serialized);
          }
        }
        this.loadedChunks.delete(key);
        this.totalEvicted += 1;
      }
    }

    // Collect renderable chunks within renderRadius
    const visibleChunks: ChunkData[] = [];
    const minRenderX = Math.max(0, centerCx - renderRadius);
    const maxRenderX = Math.min(maxCx, centerCx + renderRadius);
    const minRenderY = Math.max(0, centerCy - renderRadius);
    const maxRenderY = Math.min(maxCy, centerCy + renderRadius);

    for (let cy = minRenderY; cy <= maxRenderY; cy++) {
      for (let cx = minRenderX; cx <= maxRenderX; cx++) {
        const chunk = this.loadedChunks.get(ChunkManager.makeKey(cx, cy));
        if (chunk) {
          visibleChunks.push(chunk);
        }
      }
    }

    return { visibleChunks, newlyLoadedCount };
  }

  recordTileDelta(chunk: ChunkData, lx: number, ly: number, tile: TileId, wall: WallId, liquidLevel: number): void {
    const idx = ly * this.chunkSizeTiles + lx;
    chunk.tiles[idx] = tile;
    chunk.walls[idx] = wall;
    chunk.liquidLevel[idx] = liquidLevel;

    const entry: ChunkDeltaEntry = {
      localIndex: idx,
      tile,
      wall,
      liquidLevel,
    };
    chunk.deltas.set(idx, entry);
    chunk.modifiedSinceSave = true;
    chunk.state = 'dirty';
    chunk.dirtyRender = true;

    this.savedDeltaCache.set(chunk.key, this.serializeDeltaMap(chunk.deltas));
  }

  exportModifiedChunkBlobs(config: WorldConfig): SerializedChunkBlob[] {
    const blobs: SerializedChunkBlob[] = [];
    const seen = new Set<ChunkKey>();

    for (const [key, chunk] of this.loadedChunks.entries()) {
      if (chunk.deltas.size > 0) {
        blobs.push(this.exportChunkBlob(config, chunk));
        chunk.modifiedSinceSave = false;
        chunk.state = 'active';
        seen.add(key);
      }
    }

    for (const [key, deltas] of this.savedDeltaCache.entries()) {
      if (!seen.has(key) && deltas.length > 0) {
        const [cxStr, cyStr] = key.split(',');
        blobs.push({
          chunkKey: key,
          worldId: config.id,
          cx: Number(cxStr),
          cy: Number(cyStr),
          schemaVersion: 2,
          generationVersion: config.generation.generationVersion,
          updatedAt: Date.now(),
          deltas: [...deltas],
        });
      }
    }

    return blobs;
  }

  exportChunkBlob(config: WorldConfig, chunk: ChunkData): SerializedChunkBlob {
    return {
      chunkKey: chunk.key,
      worldId: config.id,
      cx: chunk.coord.cx,
      cy: chunk.coord.cy,
      schemaVersion: 2,
      generationVersion: config.generation.generationVersion,
      updatedAt: Date.now(),
      deltas: this.serializeDeltaMap(chunk.deltas),
    };
  }

  getMetrics(visibleCount: number): ChunkPerformanceMetrics {
    return {
      loadedChunks: this.loadedChunks.size,
      visibleChunks: visibleCount,
      queuedChunks: this.generationQueue.length,
      modifiedChunkCount: this.getModifiedChunkKeys().length,
      totalGenerated: this.totalGenerated,
      totalEvicted: this.totalEvicted,
      lastGenMs: this.lastGenMs,
      avgGenMs: this.totalGenerated > 0 ? this.totalGenMs / this.totalGenerated : 0,
    };
  }

  clear(): void {
    this.loadedChunks.clear();
    this.savedDeltaCache.clear();
    this.generationQueue.length = 0;
    this.queuedKeys.clear();
    this.totalGenerated = 0;
    this.totalEvicted = 0;
    this.totalGenMs = 0;
    this.lastGenMs = 0;
  }

  private applySavedDeltasIfPresent(config: WorldConfig, chunk: ChunkData): void {
    const saved = this.savedDeltaCache.get(chunk.key);
    if (!saved || saved.length === 0) return;

    for (const d of saved) {
      if (d.i < 0 || d.i >= chunk.tiles.length) continue;
      chunk.tiles[d.i] = d.t;
      chunk.walls[d.i] = d.w;
      chunk.liquidLevel[d.i] = d.l;
      chunk.deltas.set(d.i, {
        localIndex: d.i,
        tile: d.t as TileId,
        wall: d.w as WallId,
        liquidLevel: d.l,
      });
    }
    this.terrainGen.recomputeChunkLight(config, chunk);
    chunk.dirtyRender = true;
  }

  private markAdjacentLoadedChunksDirty(cx: number, cy: number): void {
    const neighbors = [
      [cx - 1, cy],
      [cx + 1, cy],
      [cx, cy - 1],
      [cx, cy + 1],
    ];
    for (const [nx, ny] of neighbors) {
      const nChunk = this.loadedChunks.get(ChunkManager.makeKey(nx, ny));
      if (nChunk) {
        nChunk.dirtyRender = true;
      }
    }
  }

  private serializeDeltaMap(deltas: Map<number, ChunkDeltaEntry>): SerializedChunkDeltaEntry[] {
    const out: SerializedChunkDeltaEntry[] = [];
    for (const entry of deltas.values()) {
      out.push({
        i: entry.localIndex,
        t: entry.tile,
        w: entry.wall,
        l: entry.liquidLevel,
      });
    }
    return out;
  }
}
