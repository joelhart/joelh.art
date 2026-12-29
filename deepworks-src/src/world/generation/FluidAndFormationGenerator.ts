import { BiomeId, TileId, type WorldConfig } from '../../data/types/world';
import { fbm2D, hashFloat } from './Noise';

export class FluidAndFormationGenerator {
  /**
   * Determines whether an air tile inside a cavern basin should start filled with Water or Lava,
   * using regional basin thresholds so fluids pool in lower cavern bowls cleanly across chunk edges.
   */
  sampleFluidInAir(
    config: WorldConfig,
    wx: number,
    wy: number,
    surfaceY: number,
    biome: BiomeId,
    depthRatio: number,
    isLargeCavern: boolean,
    cavernCellDist: number
  ): TileId {
    if (wy <= surfaceY + 8 || wy >= config.heightTiles - 5) {
      return TileId.Air;
    }

    const fluidFreq = Math.max(0.25, Math.min(2, config.generation.fluidFrequency));
    const seed = config.seed;

    // 1. Magma Chambers & Deep Abyss lava basins
    if (biome === BiomeId.MagmaChambers || (biome === BiomeId.TheAbyss && depthRatio > 0.84)) {
      const magmaPoolMask = fbm2D(seed, wx * 0.016, wy * 0.018, 2, 2, 0.5, 1901);
      // Pool inside the lower curve of caverns or magma pockets
      const lowerBowl = isLargeCavern && cavernCellDist < 0.34 && fbm2D(seed, wx * 0.02, wy * 0.05, 1, 2, 0.5, 1907) > 0.12;
      if (lowerBowl || (magmaPoolMask > 0.42 / fluidFreq && wy % 36 > 24)) {
        return TileId.Lava;
      }
    }

    // 2. Flooded Depths, Upper Caverns aquifers, and Frozen Hollows lakes
    if (biome === BiomeId.FloodedDepths) {
      const aquiferNoise = fbm2D(seed, wx * 0.015, wy * 0.018, 2, 2, 0.5, 1931);
      if (aquiferNoise > -0.08 / fluidFreq && (isLargeCavern || wy % 28 > 17)) {
        return TileId.Water;
      }
    } else if (biome === BiomeId.UpperCaverns || biome === BiomeId.FungalDepths) {
      const poolNoise = fbm2D(seed, wx * 0.019, wy * 0.024, 2, 2, 0.5, 1949);
      if (isLargeCavern && poolNoise > 0.34 / fluidFreq && (wy % 32 > 22)) {
        return TileId.Water;
      }
    } else if (biome === BiomeId.FrozenHollows) {
      const cryoPool = fbm2D(seed, wx * 0.02, wy * 0.024, 2, 2, 0.5, 1973);
      if (isLargeCavern && cryoPool > 0.32 / fluidFreq && (wy % 30 > 22)) {
        return TileId.Water;
      }
    }

    return TileId.Air;
  }

  /**
   * Post-processes a generated chunk column-by-column (with vertical context inside the chunk)
   * to add underground mushrooms, roots, crystal spires, ice crusts, and cavern floor/ceiling details.
   */
  applyChunkFormations(
    config: WorldConfig,
    chunkStartX: number,
    chunkStartY: number,
    size: number,
    tiles: Uint8Array,
    biomes: Uint8Array
  ): void {
    const seed = config.seed;

    for (let lx = 0; lx < size; lx++) {
      const wx = chunkStartX + lx;

      for (let ly = 1; ly < size - 1; ly++) {
        const wy = chunkStartY + ly;
        const idx = ly * size + lx;
        const current = tiles[idx] as TileId;
        const above = tiles[(ly - 1) * size + lx] as TileId;
        const below = tiles[(ly + 1) * size + lx] as TileId;
        const biome = biomes[idx] as BiomeId;

        // Freeze top layer of water in Frozen Hollows into Glacial Ice
        if (current === TileId.Water && above === TileId.Air && biome === BiomeId.FrozenHollows) {
          tiles[idx] = TileId.Ice;
          continue;
        }

        // Giant underground mushrooms in Fungal Depths
        if (
          biome === BiomeId.FungalDepths &&
          current === TileId.Air &&
          (below === TileId.FungalSoil || below === TileId.Deepstone) &&
          ly >= 3
        ) {
          const shroomRoll = hashFloat(seed, wx, wy, 2111);
          if (shroomRoll < 0.08) {
            const stemH = 2 + Math.floor(hashFloat(seed, wx, wy, 2113) * 2);
            let clear = true;
            for (let s = 0; s <= stemH; s++) {
              if (ly - s < 0 || tiles[(ly - s) * size + lx] !== TileId.Air) {
                clear = false;
                break;
              }
            }
            if (clear) {
              for (let s = 0; s < stemH; s++) {
                tiles[(ly - s) * size + lx] = TileId.FungalStem;
              }
              const capY = ly - stemH;
              tiles[capY * size + lx] = TileId.FungalCap;
              if (lx > 0 && tiles[capY * size + lx - 1] === TileId.Air) {
                tiles[capY * size + lx - 1] = TileId.FungalCap;
              }
              if (lx < size - 1 && tiles[capY * size + lx + 1] === TileId.Air) {
                tiles[capY * size + lx + 1] = TileId.FungalCap;
              }
            }
          }
        }

        // Crystal spires in Crystal Caverns & Frozen Hollows
        if (
          (biome === BiomeId.CrystalCaverns || biome === BiomeId.FrozenHollows) &&
          current === TileId.Air &&
          (below === TileId.CrystalRock || below === TileId.Permafrost || below === TileId.Deepstone)
        ) {
          if (hashFloat(seed, wx, wy, 2203) < 0.055) {
            tiles[idx] = biome === BiomeId.CrystalCaverns ? TileId.LuminaCrystal : TileId.FrostCrystal;
          }
        }

        // Hanging wood roots in Upper Caverns ceilings
        if (
          biome === BiomeId.UpperCaverns &&
          current === TileId.Air &&
          (above === TileId.Dirt || above === TileId.MossStone || above === TileId.OrganicTurf)
        ) {
          if (hashFloat(seed, wx, wy, 2309) < 0.09) {
            tiles[idx] = TileId.WoodRoot;
            if (ly + 1 < size - 1 && tiles[(ly + 1) * size + lx] === TileId.Air && hashFloat(seed, wx, wy, 2311) < 0.5) {
              tiles[(ly + 1) * size + lx] = TileId.WoodRoot;
            }
          }
        }
      }
    }
  }
}
