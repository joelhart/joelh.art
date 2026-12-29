import { BiomeId, TileId, WallId, type WorldConfig } from '../../data/types/world';
import { getBiomeDef } from '../../data/registries/BiomeRegistry';
import { fbm1D, fbm2D, hashFloat } from './Noise';

export class GeologyGenerator {
  getSurfaceHeight(config: WorldConfig, wx: number): number {
    const baseSurface = Math.floor(config.heightTiles * 0.14);
    const broadHills = fbm1D(config.seed, wx * 0.012, 3, 2, 0.5, 17) * 14;
    const fineDetail = fbm1D(config.seed, wx * 0.045, 2, 2, 0.5, 43) * 4;
    return Math.max(16, Math.min(Math.floor(config.heightTiles * 0.28), Math.round(baseSurface + broadHills + fineDetail)));
  }

  sampleBaseStrata(
    config: WorldConfig,
    wx: number,
    wy: number,
    surfaceY: number,
    biome: BiomeId,
    depthRatio: number
  ): { tile: TileId; wall: WallId } {
    if (wy < surfaceY) {
      return { tile: TileId.Air, wall: WallId.None };
    }

    // Bottom mantle bedrock boundary
    if (wy >= config.heightTiles - 4) {
      const bedrockJitter = hashFloat(config.seed, wx, wy, 991);
      if (wy >= config.heightTiles - 2 || bedrockJitter > 0.45) {
        return { tile: TileId.Bedrock, wall: WallId.AbyssWall };
      }
    }

    const depthBelowSurface = wy - surfaceY;
    const soilThickness = 5 + Math.floor((fbm1D(config.seed, wx * 0.05, 2, 2, 0.5, 71) + 1) * 3.5);
    const strataWarp = fbm2D(config.seed, wx * 0.028, wy * 0.028, 2, 2, 0.5, 83) * 0.08;
    const effectiveDepth = depthRatio + strataWarp;
    const biomeDef = getBiomeDef(biome);

    // Surface cap & shallow soil
    if (depthBelowSurface === 0) {
      if (biome === BiomeId.FrozenHollows) {
        return { tile: TileId.Permafrost, wall: WallId.IceWall };
      }
      return { tile: TileId.OrganicTurf, wall: WallId.DirtWall };
    }

    if (depthBelowSurface <= soilThickness) {
      const pocketNoise = fbm2D(config.seed, wx * 0.09, wy * 0.09, 2, 2, 0.5, 113);
      if (biome === BiomeId.FrozenHollows) {
        return { tile: TileId.Permafrost, wall: WallId.IceWall };
      }
      if (pocketNoise > 0.38) {
        return { tile: TileId.Stone, wall: WallId.StoneWall };
      }
      return { tile: TileId.Dirt, wall: WallId.DirtWall };
    }

    // Biome & geological rock stratification
    const variation = fbm2D(config.seed, wx * 0.06, wy * 0.06, 3, 2, 0.5, 149);

    if (biome === BiomeId.UpperCaverns) {
      const tile = variation > 0.25 ? TileId.MossStone : effectiveDepth > 0.36 ? TileId.Deepstone : TileId.Stone;
      return { tile, wall: variation > 0.15 ? WallId.MossWall : WallId.StoneWall };
    }

    if (biome === BiomeId.FungalDepths) {
      const tile = variation > 0.12 ? TileId.FungalSoil : TileId.Deepstone;
      return { tile, wall: WallId.FungalWall };
    }

    if (biome === BiomeId.CrystalCaverns) {
      const tile = variation > -0.1 ? TileId.CrystalRock : TileId.Deepstone;
      return { tile, wall: WallId.CrystalWall };
    }

    if (biome === BiomeId.FloodedDepths) {
      const tile = variation > 0.28 ? TileId.Mud : effectiveDepth > 0.48 ? TileId.Deepstone : TileId.Stone;
      return { tile, wall: WallId.StoneWall };
    }

    if (biome === BiomeId.MagmaChambers) {
      const tile = variation > 0.48 ? TileId.Obsidian : TileId.Basalt;
      return { tile, wall: WallId.BasaltWall };
    }

    if (biome === BiomeId.FrozenHollows) {
      const tile = variation > 0.42 ? TileId.Ice : TileId.Permafrost;
      return { tile, wall: WallId.IceWall };
    }

    if (biome === BiomeId.AncientRuins) {
      const tile = effectiveDepth > 0.62 ? TileId.Deepstone : TileId.Stone;
      return { tile, wall: WallId.DeepstoneWall };
    }

    if (biome === BiomeId.TheAbyss) {
      const tile = variation > 0.52 ? TileId.Obsidian : TileId.AbyssSlate;
      return { tile, wall: WallId.AbyssWall };
    }

    return { tile: biomeDef.primaryRock, wall: biomeDef.defaultWall };
  }
}
