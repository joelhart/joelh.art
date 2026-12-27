import { getTileDef } from '../data/tiles';
import {
  CHUNK_SIZE,
  ChunkData,
  SerializedChunkDelta,
  TileId,
  WallId,
  WorldConfig,
} from '../types/world';
import { WorldGenerator } from './WorldGenerator';

function chunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

export class WorldManager {
  public readonly config: WorldConfig;
  public readonly widthTiles: number;
  public readonly heightTiles: number;
  public readonly chunksX: number;
  public readonly chunksY: number;

  private readonly generator: WorldGenerator;
  private readonly chunks: Map<string, ChunkData> = new Map();
  private readonly modifiedDeltas: Map<string, SerializedChunkDelta> = new Map();

  constructor(config: WorldConfig, savedDeltas?: SerializedChunkDelta[]) {
    this.config = config;
    this.widthTiles = config.widthTiles;
    this.heightTiles = config.heightTiles;
    this.chunksX = Math.ceil(this.widthTiles / CHUNK_SIZE);
    this.chunksY = Math.ceil(this.heightTiles / CHUNK_SIZE);
    this.generator = new WorldGenerator(config);

    if (savedDeltas) {
      for (const delta of savedDeltas) {
        this.modifiedDeltas.set(chunkKey(delta.cx, delta.cy), delta);
      }
    }
  }

  public getSpawnTile(): { tx: number; ty: number } {
    return this.generator.getSpawnTile();
  }

  public getSurfaceY(tx: number): number {
    return this.generator.getSurfaceY(tx);
  }

  public inBounds(tx: number, ty: number): boolean {
    return tx >= 0 && tx < this.widthTiles && ty >= 0 && ty < this.heightTiles;
  }

  public getChunkIfLoaded(cx: number, cy: number): ChunkData | undefined {
    return this.chunks.get(chunkKey(cx, cy));
  }

  public getOrLoadChunk(cx: number, cy: number): ChunkData | undefined {
    if (cx < 0 || cx >= this.chunksX || cy < 0 || cy >= this.chunksY) {
      return undefined;
    }
    const key = chunkKey(cx, cy);
    let chunk = this.chunks.get(key);
    if (chunk) return chunk;

    chunk = this.generator.generateChunk(cx, cy);
    const saved = this.modifiedDeltas.get(key);
    if (saved) {
      chunk.tiles.set(saved.tiles);
      chunk.walls.set(saved.walls);
      chunk.modified = true;
    }
    this.chunks.set(key, chunk);
    return chunk;
  }

  public ensureChunksAround(centerTileX: number, centerTileY: number, radiusChunks = 2): ChunkData[] {
    const centerCx = Math.floor(centerTileX / CHUNK_SIZE);
    const centerCy = Math.floor(centerTileY / CHUNK_SIZE);
    const loaded: ChunkData[] = [];

    const minCx = Math.max(0, centerCx - radiusChunks);
    const maxCx = Math.min(this.chunksX - 1, centerCx + radiusChunks);
    const minCy = Math.max(0, centerCy - radiusChunks);
    const maxCy = Math.min(this.chunksY - 1, centerCy + radiusChunks);

    for (let cy = minCy; cy <= maxCy; cy++) {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const chunk = this.getOrLoadChunk(cx, cy);
        if (chunk) loaded.push(chunk);
      }
    }

    // Unload distant unmodified chunks to bound memory on large worlds
    for (const [key, chunk] of this.chunks.entries()) {
      if (
        Math.abs(chunk.cx - centerCx) > radiusChunks + 2 ||
        Math.abs(chunk.cy - centerCy) > radiusChunks + 2
      ) {
        if (chunk.modified) {
          this.snapshotDelta(chunk);
        }
        this.chunks.delete(key);
      }
    }

    return loaded;
  }

  public getTile(tx: number, ty: number): TileId {
    if (!this.inBounds(tx, ty)) return TileId.Bedrock;
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.getOrLoadChunk(cx, cy);
    if (!chunk) return TileId.Bedrock;
    const lx = tx - cx * CHUNK_SIZE;
    const ly = ty - cy * CHUNK_SIZE;
    return chunk.tiles[ly * CHUNK_SIZE + lx] as TileId;
  }

  public getWall(tx: number, ty: number): WallId {
    if (!this.inBounds(tx, ty)) return WallId.None;
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.getOrLoadChunk(cx, cy);
    if (!chunk) return WallId.None;
    const lx = tx - cx * CHUNK_SIZE;
    const ly = ty - cy * CHUNK_SIZE;
    return chunk.walls[ly * CHUNK_SIZE + lx] as WallId;
  }

  public getLight(tx: number, ty: number): number {
    if (!this.inBounds(tx, ty)) return 0;
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.chunks.get(chunkKey(cx, cy));
    if (!chunk) return 15;
    const lx = tx - cx * CHUNK_SIZE;
    const ly = ty - cy * CHUNK_SIZE;
    return chunk.light[ly * CHUNK_SIZE + lx];
  }

  public setTile(tx: number, ty: number, tileId: TileId): boolean {
    if (!this.inBounds(tx, ty)) return false;
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.getOrLoadChunk(cx, cy);
    if (!chunk) return false;
    const lx = tx - cx * CHUNK_SIZE;
    const ly = ty - cy * CHUNK_SIZE;
    const idx = ly * CHUNK_SIZE + lx;
    if (chunk.tiles[idx] === tileId) return false;

    chunk.tiles[idx] = tileId;
    chunk.modified = true;
    chunk.dirtyRender = true;
    chunk.dirtyLight = true;
    this.markNeighborEdgesDirty(tx, ty, cx, cy, lx, ly);
    return true;
  }

  public setWall(tx: number, ty: number, wallId: WallId): boolean {
    if (!this.inBounds(tx, ty)) return false;
    const cx = Math.floor(tx / CHUNK_SIZE);
    const cy = Math.floor(ty / CHUNK_SIZE);
    const chunk = this.getOrLoadChunk(cx, cy);
    if (!chunk) return false;
    const lx = tx - cx * CHUNK_SIZE;
    const ly = ty - cy * CHUNK_SIZE;
    const idx = ly * CHUNK_SIZE + lx;
    if (chunk.walls[idx] === wallId) return false;

    chunk.walls[idx] = wallId;
    chunk.modified = true;
    chunk.dirtyRender = true;
    chunk.dirtyLight = true;
    return true;
  }

  public isSolid(tx: number, ty: number): boolean {
    return getTileDef(this.getTile(tx, ty)).solid;
  }

  public isPlatform(tx: number, ty: number): boolean {
    return getTileDef(this.getTile(tx, ty)).platform;
  }

  public hasPlacementSupport(tx: number, ty: number, isWall: boolean): boolean {
    if (!this.inBounds(tx, ty)) return false;
    if (!isWall && this.getWall(tx, ty) !== WallId.None) return true;
    const neighbors = [
      [tx + 1, ty],
      [tx - 1, ty],
      [tx, ty + 1],
      [tx, ty - 1],
    ];
    for (const [nx, ny] of neighbors) {
      if (!this.inBounds(nx, ny)) continue;
      if (isWall) {
        if (this.getWall(nx, ny) !== WallId.None || this.getTile(nx, ny) !== TileId.Air) {
          return true;
        }
      } else {
        const tile = this.getTile(nx, ny);
        if (tile !== TileId.Air && tile !== TileId.Torch) {
          return true;
        }
      }
    }
    return false;
  }

  private markNeighborEdgesDirty(
    _tx: number,
    _ty: number,
    cx: number,
    cy: number,
    lx: number,
    ly: number,
  ): void {
    if (lx === 0) {
      const n = this.getChunkIfLoaded(cx - 1, cy);
      if (n) n.dirtyRender = true;
    } else if (lx === CHUNK_SIZE - 1) {
      const n = this.getChunkIfLoaded(cx + 1, cy);
      if (n) n.dirtyRender = true;
    }
    if (ly === 0) {
      const n = this.getChunkIfLoaded(cx, cy - 1);
      if (n) n.dirtyRender = true;
    } else if (ly === CHUNK_SIZE - 1) {
      const n = this.getChunkIfLoaded(cx, cy + 1);
      if (n) n.dirtyRender = true;
    }
  }

  private snapshotDelta(chunk: ChunkData): void {
    this.modifiedDeltas.set(chunkKey(chunk.cx, chunk.cy), {
      cx: chunk.cx,
      cy: chunk.cy,
      tiles: Array.from(chunk.tiles),
      walls: Array.from(chunk.walls),
    });
  }

  public exportModifiedChunks(): SerializedChunkDelta[] {
    for (const chunk of this.chunks.values()) {
      if (chunk.modified) {
        this.snapshotDelta(chunk);
      }
    }
    return Array.from(this.modifiedDeltas.values());
  }
}
