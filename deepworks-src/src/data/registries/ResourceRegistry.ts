import { BiomeId, TileId } from '../types/world';

export type ResourceRarity = 'basic' | 'common' | 'advanced' | 'rare';

export interface ResourceDepositRule {
  id: string;
  tileId: TileId;
  rarity: ResourceRarity;
  minDepthRatio: number;
  maxDepthRatio: number;
  preferredBiomes: ReadonlyArray<BiomeId> | 'any';
  hostRocks: ReadonlyArray<TileId>;
  /**
   * World-space cell stride in tiles; deposits can spill into adjacent chunks seamlessly.
   */
  cellSizeTiles: number;
  spawnChance: number;
  veinRadiusTiles: number;
  elongation: number;
}

export const RESOURCE_DEPOSIT_RULES: ReadonlyArray<ResourceDepositRule> = [
  {
    id: 'coal',
    tileId: TileId.CoalOre,
    rarity: 'common',
    minDepthRatio: 0.06,
    maxDepthRatio: 0.65,
    preferredBiomes: 'any',
    hostRocks: [TileId.Stone, TileId.MossStone, TileId.Deepstone],
    cellSizeTiles: 18,
    spawnChance: 0.44,
    veinRadiusTiles: 3.6,
    elongation: 1.8,
  },
  {
    id: 'copper',
    tileId: TileId.CopperOre,
    rarity: 'common',
    minDepthRatio: 0.05,
    maxDepthRatio: 0.55,
    preferredBiomes: [BiomeId.UpperCaverns, BiomeId.FloodedDepths, BiomeId.FungalDepths],
    hostRocks: [TileId.Stone, TileId.MossStone, TileId.Dirt, TileId.FungalSoil],
    cellSizeTiles: 19,
    spawnChance: 0.42,
    veinRadiusTiles: 3.4,
    elongation: 1.6,
  },
  {
    id: 'tin',
    tileId: TileId.TinOre,
    rarity: 'common',
    minDepthRatio: 0.1,
    maxDepthRatio: 0.58,
    preferredBiomes: [BiomeId.UpperCaverns, BiomeId.FrozenHollows, BiomeId.FloodedDepths],
    hostRocks: [TileId.Stone, TileId.Permafrost, TileId.Deepstone],
    cellSizeTiles: 21,
    spawnChance: 0.36,
    veinRadiusTiles: 3.1,
    elongation: 1.5,
  },
  {
    id: 'iron',
    tileId: TileId.IronOre,
    rarity: 'common',
    minDepthRatio: 0.14,
    maxDepthRatio: 0.85,
    preferredBiomes: 'any',
    hostRocks: [TileId.Stone, TileId.Deepstone, TileId.Basalt, TileId.Permafrost, TileId.CrystalRock],
    cellSizeTiles: 20,
    spawnChance: 0.45,
    veinRadiusTiles: 3.8,
    elongation: 1.9,
  },
  {
    id: 'silver',
    tileId: TileId.SilverOre,
    rarity: 'advanced',
    minDepthRatio: 0.3,
    maxDepthRatio: 0.86,
    preferredBiomes: [BiomeId.FrozenHollows, BiomeId.CrystalCaverns, BiomeId.AncientRuins],
    hostRocks: [TileId.Deepstone, TileId.CrystalRock, TileId.Permafrost, TileId.AbyssSlate],
    cellSizeTiles: 24,
    spawnChance: 0.32,
    veinRadiusTiles: 3.0,
    elongation: 1.7,
  },
  {
    id: 'gold',
    tileId: TileId.GoldOre,
    rarity: 'advanced',
    minDepthRatio: 0.36,
    maxDepthRatio: 0.92,
    preferredBiomes: [BiomeId.MagmaChambers, BiomeId.AncientRuins, BiomeId.TheAbyss],
    hostRocks: [TileId.Deepstone, TileId.Basalt, TileId.AbyssSlate, TileId.CrystalRock],
    cellSizeTiles: 25,
    spawnChance: 0.28,
    veinRadiusTiles: 2.9,
    elongation: 1.8,
  },
  {
    id: 'titanium',
    tileId: TileId.TitaniumOre,
    rarity: 'advanced',
    minDepthRatio: 0.56,
    maxDepthRatio: 0.98,
    preferredBiomes: [BiomeId.TheAbyss, BiomeId.MagmaChambers, BiomeId.CrystalCaverns],
    hostRocks: [TileId.Deepstone, TileId.Basalt, TileId.AbyssSlate, TileId.Obsidian],
    cellSizeTiles: 26,
    spawnChance: 0.27,
    veinRadiusTiles: 3.1,
    elongation: 2.1,
  },
  {
    id: 'lumina_crystal',
    tileId: TileId.LuminaCrystal,
    rarity: 'rare',
    minDepthRatio: 0.28,
    maxDepthRatio: 0.84,
    preferredBiomes: [BiomeId.CrystalCaverns, BiomeId.FungalDepths],
    hostRocks: [TileId.CrystalRock, TileId.Deepstone, TileId.FungalSoil],
    cellSizeTiles: 24,
    spawnChance: 0.35,
    veinRadiusTiles: 2.7,
    elongation: 2.2,
  },
  {
    id: 'frost_crystal',
    tileId: TileId.FrostCrystal,
    rarity: 'rare',
    minDepthRatio: 0.16,
    maxDepthRatio: 0.68,
    preferredBiomes: [BiomeId.FrozenHollows],
    hostRocks: [TileId.Permafrost, TileId.Ice, TileId.Deepstone],
    cellSizeTiles: 24,
    spawnChance: 0.34,
    veinRadiusTiles: 2.6,
    elongation: 1.9,
  },
  {
    id: 'abyssal_crystal',
    tileId: TileId.AbyssalCrystal,
    rarity: 'rare',
    minDepthRatio: 0.68,
    maxDepthRatio: 0.99,
    preferredBiomes: [BiomeId.TheAbyss, BiomeId.MagmaChambers],
    hostRocks: [TileId.AbyssSlate, TileId.Obsidian, TileId.Basalt],
    cellSizeTiles: 28,
    spawnChance: 0.26,
    veinRadiusTiles: 2.5,
    elongation: 1.6,
  },
];
