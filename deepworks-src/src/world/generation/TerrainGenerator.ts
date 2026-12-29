import { getBiomeDef } from '../../data/registries/BiomeRegistry';
import { getTileDef } from '../../data/registries/TileRegistry';
import {
  BiomeId,
  TileId,
  WallId,
  type ChunkData,
  type ChunkKey,
  type WorldConfig,
} from '../../data/types/world';
import { BiomeGenerator } from './BiomeGenerator';
import { CaveGenerator } from './CaveGenerator';
import { FluidAndFormationGenerator } from './FluidAndFormationGenerator';
import { GeologyGenerator } from './GeologyGenerator';
import { OutpostGenerator, type OutpostAnchor } from './OutpostGenerator';
import { ResourceGenerator } from './ResourceGenerator';

export class TerrainGenerator {
  private readonly biomeGen = new BiomeGenerator();
  private readonly geologyGen = new GeologyGenerator();
  private readonly caveGen = new CaveGenerator();
  private readonly resourceGen = new ResourceGenerator();
  private readonly fluidGen = new FluidAndFormationGenerator();
  private readonly outpostGen = new OutpostGenerator();

  getSurfaceHeight(config: WorldConfig, wx: number): number {
    return this.geologyGen.getSurfaceHeight(config, wx);
  }

  getOutpostAnchor(config: WorldConfig): OutpostAnchor {
    const centerTx = Math.floor(config.widthTiles * 0.5);
    const surfaceAtCenter = this.geologyGen.getSurfaceHeight(config, centerTx);
    return this.outpostGen.getAnchor(config, surfaceAtCenter);
  }

  sampleBiomeAt(config: WorldConfig, wx: number, wy: number): BiomeId {
    const surfaceY = this.geologyGen.getSurfaceHeight(config, wx);
    return this.biomeGen.sampleEnvironment(config, wx, wy, surfaceY).biome;
  }

  generateChunk(config: WorldConfig, cx: number, cy: number, tick: number): ChunkData {
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const size = config.chunkSizeTiles;
    const total = size * size;
    const tiles = new Uint8Array(total);
    const walls = new Uint8Array(total);
    const biomes = new Uint8Array(total);
    const liquidLevel = new Uint8Array(total);
    const light = new Uint8Array(total);

    const startWx = cx * size;
    const startWy = cy * size;

    const outpostSurfaceY = this.geologyGen.getSurfaceHeight(
      config,
      Math.floor(config.widthTiles * 0.5)
    );

    // Precompute column surface heights once per column
    const surfaceHeights = new Int32Array(size);
    for (let lx = 0; lx < size; lx++) {
      surfaceHeights[lx] = this.geologyGen.getSurfaceHeight(config, startWx + lx);
    }

    for (let ly = 0; ly < size; ly++) {
      const wy = startWy + ly;
      const rowOffset = ly * size;

      for (let lx = 0; lx < size; lx++) {
        const wx = startWx + lx;
        const idx = rowOffset + lx;
        const surfaceY = surfaceHeights[lx];

        const env = this.biomeGen.sampleEnvironment(config, wx, wy, surfaceY);
        biomes[idx] = env.biome;

        const base = this.geologyGen.sampleBaseStrata(config, wx, wy, surfaceY, env.biome, env.depthRatio);
        let tile = base.tile;
        let wall = base.wall;

        const outpostOverride = this.outpostGen.sampleTile(config, outpostSurfaceY, wx, wy);
        if (outpostOverride) {
          tile = outpostOverride.tile;
          wall = outpostOverride.wall;
        } else if (wy >= surfaceY) {
          const cave = this.caveGen.sampleCaveAndRuins(config, wx, wy, surfaceY, env.biome, env.depthRatio);
          if (cave.ruinOverride) {
            tile = cave.ruinOverride.tile;
            wall = cave.ruinOverride.wall;
          } else if (cave.carvedAir) {
            tile = this.fluidGen.sampleFluidInAir(
              config,
              wx,
              wy,
              surfaceY,
              env.biome,
              env.depthRatio,
              cave.isLargeCavern,
              cave.cavernCellDist
            );
          } else {
            tile = this.resourceGen.sampleOreAt(config, wx, wy, tile, env.biome, env.depthRatio);
          }
        }

        tiles[idx] = tile;
        walls[idx] = wall;
        if (tile === TileId.Water || tile === TileId.Lava) {
          liquidLevel[idx] = 255;
        }
      }
    }

    this.fluidGen.applyChunkFormations(config, startWx, startWy, size, tiles, biomes);
    this.computeInitialChunkLight(size, startWy, surfaceHeights, tiles, walls, biomes, light);

    const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const key: ChunkKey = `${cx},${cy}`;

    return {
      key,
      coord: { cx, cy },
      state: 'active',
      lastTouchedTick: tick,
      modifiedSinceSave: false,
      dirtyRender: true,
      generationTimeMs: Math.max(0.01, endMs - startMs),
      tiles,
      walls,
      biomes,
      liquidLevel,
      light,
      deltas: new Map(),
    };
  }

  /**
   * Fast multi-pass intra-chunk light solver combining sky illumination,
   * biome ambient floor, and emissive crystals/lava/spores.
   */
  recomputeChunkLight(
    config: WorldConfig,
    chunk: ChunkData
  ): void {
    const size = config.chunkSizeTiles;
    const startWx = chunk.coord.cx * size;
    const startWy = chunk.coord.cy * size;
    const surfaceHeights = new Int32Array(size);
    for (let lx = 0; lx < size; lx++) {
      surfaceHeights[lx] = this.geologyGen.getSurfaceHeight(config, startWx + lx);
    }
    this.computeInitialChunkLight(
      size,
      startWy,
      surfaceHeights,
      chunk.tiles,
      chunk.walls,
      chunk.biomes,
      chunk.light
    );
  }

  private computeInitialChunkLight(
    size: number,
    startWy: number,
    surfaceHeights: Int32Array,
    tiles: Uint8Array,
    walls: Uint8Array,
    biomes: Uint8Array,
    light: Uint8Array
  ): void {
    // Seed sky & emissive sources
    for (let ly = 0; ly < size; ly++) {
      const wy = startWy + ly;
      const row = ly * size;
      for (let lx = 0; lx < size; lx++) {
        const idx = row + lx;
        const tile = tiles[idx] as TileId;
        const wall = walls[idx] as WallId;
        const def = getTileDef(tile);
        const biomeDef = getBiomeDef(biomes[idx] as BiomeId);

        let value = def.emissiveLight;
        if (wy < surfaceHeights[lx] || (tile === TileId.Air && wall === WallId.None)) {
          value = 15;
        } else if (tile === TileId.Air) {
          value = Math.max(value, biomeDef.ambientLightFloor + 2);
        } else {
          value = Math.max(value, Math.max(1, biomeDef.ambientLightFloor - 1));
        }
        light[idx] = value;
      }
    }

    // Two orthogonal relaxation passes (top-left -> bottom-right, then reverse)
    for (let pass = 0; pass < 2; pass++) {
      for (let ly = 0; ly < size; ly++) {
        for (let lx = 0; lx < size; lx++) {
          const idx = ly * size + lx;
          const opacity = Math.max(1, getTileDef(tiles[idx] as TileId).opacity);
          let best = light[idx];
          if (lx > 0) best = Math.max(best, light[idx - 1] - opacity);
          if (ly > 0) best = Math.max(best, light[idx - size] - opacity);
          light[idx] = best;
        }
      }
      for (let ly = size - 1; ly >= 0; ly--) {
        for (let lx = size - 1; lx >= 0; lx--) {
          const idx = ly * size + lx;
          const opacity = Math.max(1, getTileDef(tiles[idx] as TileId).opacity);
          let best = light[idx];
          if (lx < size - 1) best = Math.max(best, light[idx + 1] - opacity);
          if (ly < size - 1) best = Math.max(best, light[idx + size] - opacity);
          light[idx] = best;
        }
      }
    }
  }
}
