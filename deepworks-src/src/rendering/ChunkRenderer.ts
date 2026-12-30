import type Phaser from 'phaser';
import { getBiomeDef } from '../data/registries/BiomeRegistry';
import { getTileDef } from '../data/registries/TileRegistry';
import { BiomeId, TileId, WallId, type ChunkData, type ChunkKey } from '../data/types/world';
import type { WorldManager } from '../world/WorldManager';
import { RENDER_LAYERS } from './RenderingManager';
import { TileAtlas } from './TileAtlas';

export interface DevOverlayOptions {
  showChunkGrid: boolean;
  showBiomeOverlay: boolean;
  showResourceHighlights: boolean;
  fullBright: boolean;
}

export const DEFAULT_DEV_OVERLAY_OPTIONS: DevOverlayOptions = {
  showChunkGrid: false,
  showBiomeOverlay: false,
  showResourceHighlights: false,
  fullBright: false,
};

export interface ChunkRenderMetrics {
  activeTextures: number;
  dirtyQueueCount: number;
  lastRenderMs: number;
  avgRenderMs: number;
}

interface ChunkRenderSlot {
  key: ChunkKey;
  textureKey: string;
  image: Phaser.GameObjects.Image;
  canvasTex: Phaser.Textures.CanvasTexture;
  imageData: ImageData;
  overlaySig: string;
  chunkLabel?: Phaser.GameObjects.Text;
}

const TILE_PX = 16;

export class ChunkRenderer {
  private readonly scene: Phaser.Scene;
  private readonly atlas: TileAtlas;
  private readonly slots = new Map<ChunkKey, ChunkRenderSlot>();
  private readonly visibleKeysScratch = new Set<ChunkKey>();
  private readonly gridGraphics: Phaser.GameObjects.Graphics;
  private readonly scratchBuf = new Uint32Array(TILE_PX * TILE_PX);

  private renderCount = 0;
  private totalRenderMs = 0;
  private lastRenderMs = 0;
  private dirtyQueueCount = 0;

  constructor(scene: Phaser.Scene, atlas = new TileAtlas()) {
    this.scene = scene;
    this.atlas = atlas;
    this.gridGraphics = scene.add.graphics().setDepth(RENDER_LAYERS.WORLD_CURSOR - 2);
  }

  getMetrics(): ChunkRenderMetrics {
    return {
      activeTextures: this.slots.size,
      dirtyQueueCount: this.dirtyQueueCount,
      lastRenderMs: this.lastRenderMs,
      avgRenderMs: this.renderCount > 0 ? this.totalRenderMs / this.renderCount : 0,
    };
  }

  syncVisibleChunks(
    world: WorldManager,
    focusWorldX: number,
    focusWorldY: number,
    overlays: DevOverlayOptions,
    frameRenderBudgetMs = 5.5
  ): void {
    const config = world.getConfig();
    const chunkSizeTiles = config.chunkSizeTiles;
    const chunkPx = chunkSizeTiles * TILE_PX;
    const visibleChunks = world.getVisibleChunks();
    const visibleKeys = this.visibleKeysScratch;
    visibleKeys.clear();
    const overlaySig = `${overlays.showBiomeOverlay ? 1 : 0}:${overlays.showResourceHighlights ? 1 : 0}:${overlays.fullBright ? 1 : 0}`;

    for (const chunk of visibleChunks) {
      visibleKeys.add(chunk.key);
    }

    // Evict textures for chunks no longer in visible radius
    for (const [key, slot] of this.slots.entries()) {
      if (!visibleKeys.has(key)) {
        slot.image.destroy();
        slot.chunkLabel?.destroy();
        if (this.scene.textures.exists(slot.textureKey)) {
          this.scene.textures.remove(slot.textureKey);
        }
        this.slots.delete(key);
      }
    }

    const needsRender: ChunkData[] = [];
    for (const chunk of visibleChunks) {
      const slot = this.slots.get(chunk.key);
      if (!slot || chunk.dirtyRender || slot.overlaySig !== overlaySig) {
        needsRender.push(chunk);
      }
    }

    this.dirtyQueueCount = needsRender.length;
    if (needsRender.length === 0) {
      this.syncChunkGridOverlay(visibleChunks, chunkPx, overlays.showChunkGrid);
      return;
    }

    // Sort only dirty chunks closest to camera focus so nearby terrain updates first
    needsRender.sort((a, b) => {
      const ax = (a.coord.cx + 0.5) * chunkPx - focusWorldX;
      const ay = (a.coord.cy + 0.5) * chunkPx - focusWorldY;
      const bx = (b.coord.cx + 0.5) * chunkPx - focusWorldX;
      const by = (b.coord.cy + 0.5) * chunkPx - focusWorldY;
      return ax * ax + ay * ay - (bx * bx + by * by);
    });

    const frameStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let renderedThisFrame = 0;

    for (const chunk of needsRender) {
      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - frameStart;
      if (renderedThisFrame >= 1 && elapsed >= frameRenderBudgetMs) {
        break;
      }

      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      this.renderChunkSlot(world, chunk, overlays, overlaySig);
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();

      this.lastRenderMs = t1 - t0;
      this.totalRenderMs += this.lastRenderMs;
      this.renderCount += 1;
      renderedThisFrame += 1;
    }

    this.syncChunkGridOverlay(visibleChunks, chunkPx, overlays.showChunkGrid);
  }

  private renderChunkSlot(
    world: WorldManager,
    chunk: ChunkData,
    overlays: DevOverlayOptions,
    overlaySig: string
  ): void {
    const config = world.getConfig();
    const sizeTiles = config.chunkSizeTiles;
    const chunkPx = sizeTiles * TILE_PX;

    let slot = this.slots.get(chunk.key);
    if (!slot) {
      const textureKey = `dw_chunk_${config.id}_${chunk.coord.cx}_${chunk.coord.cy}`;
      if (this.scene.textures.exists(textureKey)) {
        this.scene.textures.remove(textureKey);
      }
      const canvasTex = this.scene.textures.createCanvas(textureKey, chunkPx, chunkPx);
      if (!canvasTex) return;
      const ctx = canvasTex.getContext();
      ctx.imageSmoothingEnabled = false;
      const imageData = ctx.createImageData(chunkPx, chunkPx);

      const image = this.scene.add
        .image(chunk.coord.cx * chunkPx, chunk.coord.cy * chunkPx, textureKey)
        .setOrigin(0, 0)
        .setDepth(RENDER_LAYERS.TERRAIN);

      slot = {
        key: chunk.key,
        textureKey,
        image,
        canvasTex,
        imageData,
        overlaySig,
      };
      this.slots.set(chunk.key, slot);
    }

    const ctx = slot.canvasTex.getContext();
    const pixels32 = new Uint32Array(slot.imageData.data.buffer);
    pixels32.fill(0);

    const baseWx = chunk.coord.cx * sizeTiles;
    const baseWy = chunk.coord.cy * sizeTiles;

    const isSolidAtLocalOrWorld = (lx: number, ly: number): boolean => {
      if (lx >= 0 && ly >= 0 && lx < sizeTiles && ly < sizeTiles) {
        return getTileDef(chunk.tiles[ly * sizeTiles + lx] as TileId).solid;
      }
      return world.isSolid(baseWx + lx, baseWy + ly);
    };

    for (let ly = 0; ly < sizeTiles; ly++) {
      const wy = baseWy + ly;
      const rowOffset = ly * sizeTiles;
      const pyBase = ly * TILE_PX;

      for (let lx = 0; lx < sizeTiles; lx++) {
        const wx = baseWx + lx;
        const idx = rowOffset + lx;
        const tileId = chunk.tiles[idx] as TileId;
        const wallId = chunk.walls[idx] as WallId;
        const biomeId = chunk.biomes[idx] as BiomeId;
        const lightLevel = chunk.light[idx];
        const variant = ((wx * 73856093) ^ (wy * 19349663)) & 3;

        const tileDef = getTileDef(tileId);
        // Compute light brightness scalar [0.28..1.0] so subterranean features remain rich & legible
        let brightness = overlays.fullBright ? 1 : 0.28 + (Math.min(15, lightLevel) / 15) * 0.72;
        if (tileDef.emissiveLight > 0 || tileId === TileId.Lava || tileId === TileId.FungalCap) {
          brightness = Math.max(brightness, 0.94);
        }

        const hasOpaqueSolid = tileDef.solid && tileId !== TileId.Ice;
        const wallPixels = !hasOpaqueSolid && wallId !== WallId.None ? this.atlas.getWallPixels(wallId, variant) : null;
        const tilePixels = tileId !== TileId.Air ? this.atlas.getTilePixels(tileId, variant) : null;

        if (!wallPixels && !tilePixels && !overlays.showBiomeOverlay) {
          continue;
        }

        // Compose 16x16 pixel block into scratchBuf
        for (let p = 0; p < 256; p++) {
          let pixel = wallPixels ? wallPixels[p] : 0;
          if (tilePixels) {
            const tp = tilePixels[p];
            const ta = (tp >>> 24) & 255;
            if (ta === 255 || pixel === 0) {
              pixel = tp;
            } else if (ta > 0) {
              pixel = blendPackedRgba(pixel, tp, ta / 255);
            }
          }
          this.scratchBuf[p] = pixel;
        }

        // Directional surface highlights & shadows where solid blocks meet open caverns/sky
        if (tileDef.solid) {
          const topOpen = !isSolidAtLocalOrWorld(lx, ly - 1);
          const bottomOpen = !isSolidAtLocalOrWorld(lx, ly + 1);
          const leftOpen = !isSolidAtLocalOrWorld(lx - 1, ly);
          const rightOpen = !isSolidAtLocalOrWorld(lx + 1, ly);

          if (topOpen) {
            for (let x = 0; x < TILE_PX; x++) {
              this.scratchBuf[x] = adjustPackedBrightness(this.scratchBuf[x], 1.24);
            }
          }
          if (leftOpen) {
            for (let y = 0; y < TILE_PX; y++) {
              this.scratchBuf[y * TILE_PX] = adjustPackedBrightness(this.scratchBuf[y * TILE_PX], 1.14);
            }
          }
          if (bottomOpen) {
            for (let x = 0; x < TILE_PX; x++) {
              this.scratchBuf[15 * TILE_PX + x] = adjustPackedBrightness(this.scratchBuf[15 * TILE_PX + x], 0.68);
            }
          }
          if (rightOpen) {
            for (let y = 0; y < TILE_PX; y++) {
              this.scratchBuf[y * TILE_PX + 15] = adjustPackedBrightness(this.scratchBuf[y * TILE_PX + 15], 0.76);
            }
          }
        }

        // Apply lighting pass (slightly deeper dim for exposed background walls)
        const wallDim = tileId === TileId.Air && wallId !== WallId.None ? 0.72 : 1.0;
        const lightScalar = brightness * wallDim;
        if (lightScalar < 0.99) {
          for (let p = 0; p < 256; p++) {
            const c = this.scratchBuf[p];
            if (c !== 0) {
              this.scratchBuf[p] = adjustPackedBrightness(c, lightScalar);
            }
          }
        }

        // Optional Developer Biome Overlay
        if (overlays.showBiomeOverlay && (tileId !== TileId.Air || wallId !== WallId.None)) {
          const tint = getBiomeDef(biomeId).overlayColorHex;
          const tr = (tint >> 16) & 255;
          const tg = (tint >> 8) & 255;
          const tb = tint & 255;
          const packedTint = this.atlas.packRgba(tr, tg, tb, 110);
          for (let p = 0; p < 256; p++) {
            const base = this.scratchBuf[p];
            this.scratchBuf[p] = base === 0 ? packedTint : blendPackedRgba(base, packedTint, 0.36);
          }
        }

        // Optional Developer Resource Vein Highlight
        if (overlays.showResourceHighlights && (tileDef.category === 'ore' || tileDef.category === 'crystal')) {
          const ring = this.atlas.packRgba(251, 191, 36, 255);
          for (let x = 0; x < TILE_PX; x++) {
            this.scratchBuf[x] = ring;
            this.scratchBuf[15 * TILE_PX + x] = ring;
          }
          for (let y = 0; y < TILE_PX; y++) {
            this.scratchBuf[y * TILE_PX] = ring;
            this.scratchBuf[y * TILE_PX + 15] = ring;
          }
        }

        // Blit 16x16 scratch buffer into chunk RGBA buffer
        const pxBase = lx * TILE_PX;
        for (let py = 0; py < TILE_PX; py++) {
          const dstStart = (pyBase + py) * chunkPx + pxBase;
          const srcStart = py * TILE_PX;
          for (let px = 0; px < TILE_PX; px++) {
            pixels32[dstStart + px] = this.scratchBuf[srcStart + px];
          }
        }
      }
    }

    ctx.putImageData(slot.imageData, 0, 0);
    slot.canvasTex.refresh();
    slot.overlaySig = overlaySig;
    chunk.dirtyRender = false;
  }

  private syncChunkGridOverlay(visibleChunks: ReadonlyArray<ChunkData>, chunkPx: number, enabled: boolean): void {
    this.gridGraphics.clear();
    if (!enabled) {
      for (const slot of this.slots.values()) {
        if (slot.chunkLabel) {
          slot.chunkLabel.setVisible(false);
        }
      }
      return;
    }

    this.gridGraphics.lineStyle(1, 0xf59e0b, 0.55);
    for (const chunk of visibleChunks) {
      const wx = chunk.coord.cx * chunkPx;
      const wy = chunk.coord.cy * chunkPx;
      this.gridGraphics.strokeRect(wx, wy, chunkPx, chunkPx);

      const slot = this.slots.get(chunk.key);
      if (slot) {
        if (!slot.chunkLabel) {
          slot.chunkLabel = this.scene.add
            .text(wx + 6, wy + 6, `(${chunk.coord.cx},${chunk.coord.cy})`, {
              fontFamily: 'monospace',
              fontSize: '10px',
              color: '#fbbf24',
              backgroundColor: 'rgba(12, 15, 20, 0.72)',
              padding: { x: 3, y: 1 },
            })
            .setDepth(RENDER_LAYERS.WORLD_CURSOR - 1);
        } else {
          slot.chunkLabel.setPosition(wx + 6, wy + 6);
          slot.chunkLabel.setVisible(true);
        }
      }
    }
  }

  destroy(): void {
    this.gridGraphics.destroy();
    for (const slot of this.slots.values()) {
      slot.image.destroy();
      slot.chunkLabel?.destroy();
      if (this.scene.textures.exists(slot.textureKey)) {
        this.scene.textures.remove(slot.textureKey);
      }
    }
    this.slots.clear();
  }
}

function adjustPackedBrightness(packed: number, factor: number): number {
  const a = (packed >>> 24) & 255;
  if (a === 0) return 0;
  // Fixed-point 8-bit integer scaling for fast chunk pixel compositing
  const f = (factor * 256) | 0;
  const c0 = ((packed & 255) * f) >> 8;
  const c1 = (((packed >>> 8) & 255) * f) >> 8;
  const c2 = (((packed >>> 16) & 255) * f) >> 8;
  return (
    (a << 24) |
    ((c2 > 255 ? 255 : c2) << 16) |
    ((c1 > 255 ? 255 : c1) << 8) |
    (c0 > 255 ? 255 : c0)
  );
}

function blendPackedRgba(dst: number, src: number, alpha: number): number {
  const a256 = (alpha * 256) | 0;
  const inv = 256 - a256;
  const c0 = ((dst & 255) * inv + (src & 255) * a256) >> 8;
  const c1 = (((dst >>> 8) & 255) * inv + ((src >>> 8) & 255) * a256) >> 8;
  const c2 = (((dst >>> 16) & 255) * inv + ((src >>> 16) & 255) * a256) >> 8;
  const da = (dst >>> 24) & 255;
  const sa = (src >>> 24) & 255;
  const a = da > sa ? da : sa;
  return (
    (a << 24) |
    ((c2 > 255 ? 255 : c2) << 16) |
    ((c1 > 255 ? 255 : c1) << 8) |
    (c0 > 255 ? 255 : c0)
  );
}
