import { BiomeId, TileId, WallId } from '../types/world';

export interface BiomeDefinition {
  id: BiomeId;
  key: string;
  name: string;
  description: string;
  primaryRock: TileId;
  secondaryRock: TileId;
  defaultWall: WallId;
  ambientLightFloor: number;
  overlayColorHex: number;
  badgeColorCss: string;
  minDepthRatio: number;
  maxDepthRatio: number;
}

export const BIOME_DEFINITIONS: Record<BiomeId, BiomeDefinition> = {
  [BiomeId.UpperCaverns]: {
    id: BiomeId.UpperCaverns,
    key: 'upper_caverns',
    name: 'Upper Caverns',
    description: 'Mossy limestone passages, subterranean roots, water pools, and starter ores.',
    primaryRock: TileId.Stone,
    secondaryRock: TileId.MossStone,
    defaultWall: WallId.MossWall,
    ambientLightFloor: 3,
    overlayColorHex: 0x4ade80,
    badgeColorCss: '#4ade80',
    minDepthRatio: 0,
    maxDepthRatio: 0.42,
  },
  [BiomeId.FungalDepths]: {
    id: BiomeId.FungalDepths,
    key: 'fungal_depths',
    name: 'Fungal Depths',
    description: 'Bioluminescent mushroom groves thriving in damp mycelial caverns.',
    primaryRock: TileId.FungalSoil,
    secondaryRock: TileId.Deepstone,
    defaultWall: WallId.FungalWall,
    ambientLightFloor: 4,
    overlayColorHex: 0x2dd4bf,
    badgeColorCss: '#2dd4bf',
    minDepthRatio: 0.16,
    maxDepthRatio: 0.62,
  },
  [BiomeId.CrystalCaverns]: {
    id: BiomeId.CrystalCaverns,
    key: 'crystal_caverns',
    name: 'Crystal Caverns',
    description: 'Quartzite vaults lined with luminous mineral spires and shimmering veins.',
    primaryRock: TileId.CrystalRock,
    secondaryRock: TileId.Deepstone,
    defaultWall: WallId.CrystalWall,
    ambientLightFloor: 5,
    overlayColorHex: 0x38bdf8,
    badgeColorCss: '#38bdf8',
    minDepthRatio: 0.28,
    maxDepthRatio: 0.78,
  },
  [BiomeId.FloodedDepths]: {
    id: BiomeId.FloodedDepths,
    key: 'flooded_depths',
    name: 'Flooded Depths',
    description: 'Submerged stone aquifers, saturated silt pockets, and deep underground lakes.',
    primaryRock: TileId.Stone,
    secondaryRock: TileId.Mud,
    defaultWall: WallId.StoneWall,
    ambientLightFloor: 2,
    overlayColorHex: 0x2563eb,
    badgeColorCss: '#3b82f6',
    minDepthRatio: 0.18,
    maxDepthRatio: 0.68,
  },
  [BiomeId.MagmaChambers]: {
    id: BiomeId.MagmaChambers,
    key: 'magma_chambers',
    name: 'Magma Chambers',
    description: 'Geothermal basalt vents, obsidian formations, and molten lava basins.',
    primaryRock: TileId.Basalt,
    secondaryRock: TileId.Obsidian,
    defaultWall: WallId.BasaltWall,
    ambientLightFloor: 4,
    overlayColorHex: 0xf97316,
    badgeColorCss: '#f97316',
    minDepthRatio: 0.45,
    maxDepthRatio: 0.96,
  },
  [BiomeId.FrozenHollows]: {
    id: BiomeId.FrozenHollows,
    key: 'frozen_hollows',
    name: 'Frozen Hollows',
    description: 'Permafrost galleries, glacial ice ceilings, and cryo-mineral pockets.',
    primaryRock: TileId.Permafrost,
    secondaryRock: TileId.Ice,
    defaultWall: WallId.IceWall,
    ambientLightFloor: 4,
    overlayColorHex: 0x93c5fd,
    badgeColorCss: '#93c5fd',
    minDepthRatio: 0.12,
    maxDepthRatio: 0.65,
  },
  [BiomeId.AncientRuins]: {
    id: BiomeId.AncientRuins,
    key: 'ancient_ruins',
    name: 'Ancient Ruins',
    description: 'Forgotten subterranean chambers, carved pillars, and masonry corridors.',
    primaryRock: TileId.RuinBrick,
    secondaryRock: TileId.AncientStone,
    defaultWall: WallId.RuinWall,
    ambientLightFloor: 3,
    overlayColorHex: 0xeab308,
    badgeColorCss: '#eab308',
    minDepthRatio: 0.22,
    maxDepthRatio: 0.85,
  },
  [BiomeId.TheAbyss]: {
    id: BiomeId.TheAbyss,
    key: 'the_abyss',
    name: 'The Abyss',
    description: 'Crushing abyssal slate chasms holding titanium and rare resonance crystals.',
    primaryRock: TileId.AbyssSlate,
    secondaryRock: TileId.Obsidian,
    defaultWall: WallId.AbyssWall,
    ambientLightFloor: 1,
    overlayColorHex: 0xa855f7,
    badgeColorCss: '#a855f7',
    minDepthRatio: 0.72,
    maxDepthRatio: 1,
  },
};

export function getBiomeDef(id: BiomeId): BiomeDefinition {
  return BIOME_DEFINITIONS[id] ?? BIOME_DEFINITIONS[BiomeId.UpperCaverns];
}
