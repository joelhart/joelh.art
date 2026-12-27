import { CHUNK_SIZE, ChunkData, TileId, WallId, WorldConfig } from '../types/world';
import { fbm1D, fbm2D, hash1D, hash2D, valueNoise2D } from './prng';

export class WorldGenerator {
  private readonly config: WorldConfig;
  private readonly surfaceHeights: Int16Array;
  private readonly dirtDepths: Uint8Array;
  private readonly treeAnchors: Map<number, number>; // tx -> height

  constructor(config: WorldConfig) {
    this.config = config;
    this.surfaceHeights = new Int16Array(config.widthTiles);
    this.dirtDepths = new Uint8Array(config.widthTiles);
    this.treeAnchors = new Map();
    this.precomputeSurfaceProfile();
  }

  private precomputeSurfaceProfile(): void {
    const { seed, widthTiles, heightTiles } = this.config;
    const baseSurface = Math.floor(heightTiles * 0.34);
    const spawnCenter = Math.floor(widthTiles / 2);

    for (let tx = 0; tx < widthTiles; tx++) {
      const nMacro = (fbm1D(seed + 17, tx * 0.015, 4) - 0.5) * 24;
      const nMicro = (fbm1D(seed + 91, tx * 0.06, 2) - 0.5) * 5;
      // Smoothly flatten a cozy plateau around spawn
      const distFromSpawn = Math.abs(tx - spawnCenter);
      const spawnFlatten = distFromSpawn < 14 ? Math.max(0, 1 - (14 - distFromSpawn) / 14) : 1;
      const rawOffset = (nMacro + nMicro) * (0.25 + 0.75 * spawnFlatten);
      const sy = Math.max(24, Math.min(heightTiles - 56, Math.round(baseSurface + rawOffset)));
      this.surfaceHeights[tx] = sy;

      const dirtDepth = Math.round(6 + fbm1D(seed + 313, tx * 0.07, 2) * 6);
      this.dirtDepths[tx] = dirtDepth;
    }

    // Place deterministic surface trees avoiding spawn center and cliffs
    let nextAllowedTx = 6;
    for (let tx = 6; tx < widthTiles - 6; tx++) {
      if (tx < nextAllowedTx) continue;
      if (Math.abs(tx - spawnCenter) < 6) continue;
      const sy = this.surfaceHeights[tx];
      const slopeLeft = Math.abs(sy - this.surfaceHeights[tx - 1]);
      const slopeRight = Math.abs(sy - this.surfaceHeights[tx + 1]);
      if (slopeLeft > 1 || slopeRight > 1) continue;

      const roll = hash1D(seed + 777, tx);
      if (roll < 0.24) {
        const treeHeight = 4 + Math.floor(hash1D(seed + 888, tx) * 4);
        this.treeAnchors.set(tx, treeHeight);
        nextAllowedTx = tx + 5;
      }
    }
  }

  public getSurfaceY(tx: number): number {
    const clamped = Math.max(0, Math.min(this.config.widthTiles - 1, tx));
    return this.surfaceHeights[clamped];
  }

  public getSpawnTile(): { tx: number; ty: number } {
    const tx = Math.floor(this.config.widthTiles / 2);
    const ty = this.getSurfaceY(tx) - 2;
    return { tx, ty };
  }

  public generateChunk(cx: number, cy: number): ChunkData {
    const tiles = new Uint16Array(CHUNK_SIZE * CHUNK_SIZE);
    const walls = new Uint16Array(CHUNK_SIZE * CHUNK_SIZE);
    const light = new Uint8Array(CHUNK_SIZE * CHUNK_SIZE);

    const { seed, widthTiles, heightTiles } = this.config;
    const startX = cx * CHUNK_SIZE;
    const startY = cy * CHUNK_SIZE;
    const deepSlateStartRatio = 0.64;

    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const tx = startX + lx;
      if (tx < 0 || tx >= widthTiles) continue;
      const surfaceY = this.surfaceHeights[tx];
      const dirtDepth = this.dirtDepths[tx];
      const stoneStartY = surfaceY + dirtDepth;

      for (let ly = 0; ly < CHUNK_SIZE; ly++) {
        const ty = startY + ly;
        if (ty < 0 || ty >= heightTiles) continue;
        const idx = ly * CHUNK_SIZE + lx;

        // Bedrock border at bottom 2 rows
        if (ty >= heightTiles - 2) {
          tiles[idx] = TileId.Bedrock;
          walls[idx] = WallId.DeepSlateWall;
          continue;
        }

        if (ty < surfaceY) {
          tiles[idx] = TileId.Air;
          walls[idx] = WallId.None;
          continue;
        }

        const depthBelowSurface = ty - surfaceY;
        const worldDepthRatio = ty / heightTiles;

        // Background wall placement underground
        if (depthBelowSurface >= 1) {
          if (ty < stoneStartY) {
            walls[idx] = WallId.DirtWall;
          } else if (worldDepthRatio < deepSlateStartRatio) {
            walls[idx] = WallId.StoneWall;
          } else {
            walls[idx] = WallId.DeepSlateWall;
          }
        }

        // Cave carving (keep immediate 3 tiles under spawn solid so player doesn't drop into abyss)
        const nearSpawn = Math.abs(tx - Math.floor(widthTiles / 2)) < 5 && depthBelowSurface < 5;
        if (!nearSpawn && depthBelowSurface >= 2) {
          const cavePrimary = fbm2D(seed + 409, tx * 0.055, ty * 0.065, 3);
          const caveRibbon = Math.abs(valueNoise2D(seed + 911, tx * 0.045, ty * 0.07) - 0.5);
          const depthBoost = Math.min(0.055, depthBelowSurface * 0.0005);
          if (cavePrimary > 0.65 - depthBoost || caveRibbon < 0.055) {
            tiles[idx] = TileId.Air;
            continue;
          }
        }

        // Surface & strata tile assignment
        if (ty === surfaceY) {
          tiles[idx] = TileId.Grass;
        } else if (ty < stoneStartY) {
          const clayNoise = valueNoise2D(seed + 1301, tx * 0.14, ty * 0.14);
          tiles[idx] = clayNoise > 0.77 ? TileId.Clay : TileId.Dirt;
        } else {
          const isDeep = worldDepthRatio >= deepSlateStartRatio + (hash1D(seed + 55, tx) - 0.5) * 0.04;
          const baseRock = isDeep ? TileId.DeepSlate : TileId.Stone;

          // Mineral veins
          const coalNoise = valueNoise2D(seed + 2011, tx * 0.17, ty * 0.17);
          const copperNoise = valueNoise2D(seed + 3019, tx * 0.19, ty * 0.19);
          const ironNoise = valueNoise2D(seed + 4027, tx * 0.18, ty * 0.18);
          const luminaNoise = valueNoise2D(seed + 5051, tx * 0.21, ty * 0.21);

          if (isDeep && luminaNoise > 0.855 && hash2D(seed + 5059, tx, ty) > 0.25) {
            tiles[idx] = TileId.LuminaCrystal;
          } else if (depthBelowSurface > 22 && ironNoise > 0.825) {
            tiles[idx] = TileId.IronOre;
          } else if (depthBelowSurface > 10 && copperNoise > 0.815) {
            tiles[idx] = TileId.CopperOre;
          } else if (coalNoise > 0.81) {
            tiles[idx] = TileId.CoalOre;
          } else {
            tiles[idx] = baseRock;
          }
        }
      }
    }

    // Stamp deterministic surface trees that overlap this chunk
    for (let tx = startX - 2; tx <= startX + CHUNK_SIZE + 2; tx++) {
      const treeHeight = this.treeAnchors.get(tx);
      if (treeHeight === undefined) continue;
      const baseSurfaceY = this.getSurfaceY(tx);

      // Trunk tiles
      for (let h = 1; h <= treeHeight; h++) {
        const ty = baseSurfaceY - h;
        this.writeTileIfInChunk(tiles, startX, startY, tx, ty, TileId.TreeTrunk);
      }

      // Canopy cluster
      const crownTop = baseSurfaceY - treeHeight;
      for (let dx = -2; dx <= 2; dx++) {
        for (let dy = -2; dy <= 0; dy++) {
          if (Math.abs(dx) === 2 && dy === -2) continue;
          if (Math.abs(dx) === 2 && dy === 0 && hash2D(seed + 991, tx + dx, crownTop + dy) > 0.5) continue;
          if (dx === 0 && dy === 0) continue; // Keep trunk top clear
          this.writeTileIfInChunk(tiles, startX, startY, tx + dx, crownTop + dy, TileId.TreeLeaves);
        }
      }
      this.writeTileIfInChunk(tiles, startX, startY, tx, crownTop - 2, TileId.TreeLeaves);
    }

    return {
      cx,
      cy,
      tiles,
      walls,
      light,
      dirtyRender: true,
      dirtyLight: true,
      modified: false,
    };
  }

  private writeTileIfInChunk(
    tiles: Uint16Array,
    startX: number,
    startY: number,
    tx: number,
    ty: number,
    tileId: TileId,
  ): void {
    const lx = tx - startX;
    const ly = ty - startY;
    if (lx >= 0 && lx < CHUNK_SIZE && ly >= 0 && ly < CHUNK_SIZE) {
      const idx = ly * CHUNK_SIZE + lx;
      if (tiles[idx] === TileId.Air) {
        tiles[idx] = tileId;
      }
    }
  }
}
