import * as Phaser from 'phaser';
import { getTileDef } from '../data/tiles';
import { CHUNK_SIZE, ChunkData, TILE_SIZE, TileId, WallId } from '../types/world';
import { WorldManager } from '../world/WorldManager';
import { hash2D } from '../world/prng';
import { ArtAtlas } from './PixelArtFactory';

interface ChunkSpriteEntry {
  key: string;
  textureKey: string;
  canvasTex: Phaser.Textures.CanvasTexture;
  image: Phaser.GameObjects.Image;
}

export class ChunkRenderer {
  private readonly scene: Phaser.Scene;
  private readonly atlas: ArtAtlas;
  private readonly entries: Map<string, ChunkSpriteEntry> = new Map();

  constructor(scene: Phaser.Scene, atlas: ArtAtlas) {
    this.scene = scene;
    this.atlas = atlas;
  }

  public syncChunks(chunks: ChunkData[], world: WorldManager): void {
    const activeKeys = new Set<string>();

    for (const chunk of chunks) {
      const key = `${chunk.cx},${chunk.cy}`;
      activeKeys.add(key);

      let entry = this.entries.get(key);
      if (!entry) {
        const pxSize = CHUNK_SIZE * TILE_SIZE;
        const textureKey = `chunk_tex_${key}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
        const canvasTex = this.scene.textures.createCanvas(textureKey, pxSize, pxSize)!;
        const image = this.scene.add
          .image(chunk.cx * pxSize, chunk.cy * pxSize, textureKey)
          .setOrigin(0, 0)
          .setDepth(0);

        entry = { key, textureKey, canvasTex, image };
        this.entries.set(key, entry);
        chunk.dirtyRender = true;
      }

      if (chunk.dirtyRender) {
        this.redrawChunk(entry, chunk, world);
        chunk.dirtyRender = false;
      }
    }

    // Remove off-screen chunk textures to keep GPU/memory lean
    for (const [key, entry] of this.entries.entries()) {
      if (!activeKeys.has(key)) {
        entry.image.destroy();
        this.scene.textures.remove(entry.textureKey);
        this.entries.delete(key);
      }
    }
  }

  private redrawChunk(entry: ChunkSpriteEntry, chunk: ChunkData, world: WorldManager): void {
    const ctx = entry.canvasTex.getContext();
    const pxSize = CHUNK_SIZE * TILE_SIZE;
    ctx.clearRect(0, 0, pxSize, pxSize);
    ctx.imageSmoothingEnabled = false;

    const startX = chunk.cx * CHUNK_SIZE;
    const startY = chunk.cy * CHUNK_SIZE;

    // 1. Draw walls & foreground tiles
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      const ty = startY + ly;
      const py = ly * TILE_SIZE;

      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = startX + lx;
        const px = lx * TILE_SIZE;
        const idx = ly * CHUNK_SIZE + lx;

        const wallId = chunk.walls[idx] as WallId;
        const tileId = chunk.tiles[idx] as TileId;
        const lightVal = chunk.light[idx];

        if (lightVal === 0 && tileId === TileId.Air && wallId === WallId.None) {
          continue;
        }

        // Background wall (drawn when tile is non-solid or transparent)
        if (wallId !== WallId.None) {
          const def = getTileDef(tileId);
          if (!def.solid) {
            ctx.drawImage(
              this.atlas.wallSheet,
              wallId * TILE_SIZE,
              0,
              TILE_SIZE,
              TILE_SIZE,
              px,
              py,
              TILE_SIZE,
              TILE_SIZE,
            );
            ctx.fillStyle = 'rgba(6, 9, 16, 0.36)';
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          }
        }

        // Foreground tile
        if (tileId !== TileId.Air) {
          const variant = Math.floor(hash2D(world.config.seed + 37, tx, ty) * 4);
          ctx.drawImage(
            this.atlas.tileSheet,
            tileId * TILE_SIZE,
            variant * TILE_SIZE,
            TILE_SIZE,
            TILE_SIZE,
            px,
            py,
            TILE_SIZE,
            TILE_SIZE,
          );

          // Crisp Starbound-style edge outline / highlight on exposed solid faces
          const def = getTileDef(tileId);
          if (def.solid) {
            if (!world.isSolid(tx, ty - 1)) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
              ctx.fillRect(px, py, TILE_SIZE, 1);
            }
            if (!world.isSolid(tx, ty + 1)) {
              ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
              ctx.fillRect(px, py + TILE_SIZE - 1, TILE_SIZE, 1);
            }
            if (!world.isSolid(tx - 1, ty)) {
              ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
              ctx.fillRect(px, py, 1, TILE_SIZE);
            }
            if (!world.isSolid(tx + 1, ty)) {
              ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
              ctx.fillRect(px + TILE_SIZE - 1, py, 1, TILE_SIZE);
            }
          }
        }
      }
    }

    // 2. Smooth 4-quadrant lighting mask per tile (eliminates harsh grid stepping)
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      const ty = startY + ly;
      const py = ly * TILE_SIZE;

      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = startX + lx;
        const px = lx * TILE_SIZE;
        const idx = ly * CHUNK_SIZE + lx;
        const wallId = chunk.walls[idx] as WallId;
        const tileId = chunk.tiles[idx] as TileId;

        if (tileId === TileId.Air && wallId === WallId.None) {
          // Open sky tiles stay transparent unless shadowed dimly at night
          const l = chunk.light[idx];
          if (l >= 14) continue;
        }

        const c = chunk.light[idx];
        const lLeft = lx > 0 ? chunk.light[idx - 1] : world.getLight(tx - 1, ty);
        const lRight = lx < CHUNK_SIZE - 1 ? chunk.light[idx + 1] : world.getLight(tx + 1, ty);
        const lUp = ly > 0 ? chunk.light[idx - CHUNK_SIZE] : world.getLight(tx, ty - 1);
        const lDown = ly < CHUNK_SIZE - 1 ? chunk.light[idx + CHUNK_SIZE] : world.getLight(tx, ty + 1);

        const qTL = (c * 2 + lLeft + lUp) / 4;
        const qTR = (c * 2 + lRight + lUp) / 4;
        const qBL = (c * 2 + lLeft + lDown) / 4;
        const qBR = (c * 2 + lRight + lDown) / 4;

        this.shadeQuadrant(ctx, px, py, qTL, tileId === TileId.Air && wallId === WallId.None);
        this.shadeQuadrant(ctx, px + 8, py, qTR, tileId === TileId.Air && wallId === WallId.None);
        this.shadeQuadrant(ctx, px, py + 8, qBL, tileId === TileId.Air && wallId === WallId.None);
        this.shadeQuadrant(ctx, px + 8, py + 8, qBR, tileId === TileId.Air && wallId === WallId.None);
      }
    }

    entry.canvasTex.refresh();
  }

  private shadeQuadrant(
    ctx: CanvasRenderingContext2D,
    qx: number,
    qy: number,
    lightLevel: number,
    isOpenSky: boolean,
  ): void {
    const norm = Math.max(0, Math.min(1, lightLevel / 15));
    const maxDarkness = isOpenSky ? 0.52 : 0.96;
    const alpha = Math.pow(1 - norm, 1.35) * maxDarkness;
    if (alpha <= 0.015) return;
    ctx.fillStyle = `rgba(6, 9, 17, ${alpha.toFixed(3)})`;
    ctx.fillRect(qx, qy, 8, 8);
  }

  public destroy(): void {
    for (const entry of this.entries.values()) {
      entry.image.destroy();
      this.scene.textures.remove(entry.textureKey);
    }
    this.entries.clear();
  }
}
