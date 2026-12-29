export type WorldId = string;

export type WorldSizePreset = 'compact' | 'standard' | 'expansive' | 'colossal';

export const WORLD_SIZE_PRESETS: Record<
  WorldSizePreset,
  { label: string; widthTiles: number; heightTiles: number; description: string }
> = {
  compact: {
    label: 'Compact',
    widthTiles: 512,
    heightTiles: 256,
    description: '512 × 256 tiles · Fast traversal & quick testing',
  },
  standard: {
    label: 'Standard',
    widthTiles: 1024,
    heightTiles: 384,
    description: '1024 × 384 tiles · Balanced underground expedition',
  },
  expansive: {
    label: 'Expansive',
    widthTiles: 2048,
    heightTiles: 512,
    description: '2048 × 512 tiles · Sprawling biome networks & deep shafts',
  },
  colossal: {
    label: 'Colossal',
    widthTiles: 4096,
    heightTiles: 640,
    description: '4096 × 640 tiles · Massive multi-biome subterranean world',
  },
};

export const CURRENT_GENERATION_VERSION = 1;

export interface GenerationSettings {
  generationVersion: number;
  caveDensity: number;
  resourceRichness: number;
  fluidFrequency: number;
}

export const DEFAULT_GENERATION_SETTINGS: GenerationSettings = {
  generationVersion: CURRENT_GENERATION_VERSION,
  caveDensity: 1,
  resourceRichness: 1,
  fluidFrequency: 1,
};

export interface WorldConfig {
  id: WorldId;
  name: string;
  seed: number;
  sizePreset: WorldSizePreset;
  widthTiles: number;
  heightTiles: number;
  tileSizePx: number;
  chunkSizeTiles: number;
  generation: GenerationSettings;
}

export interface WorldMetadata {
  id: WorldId;
  name: string;
  seed: number;
  sizePreset: WorldSizePreset;
  createdAt: number;
  updatedAt: number;
  playTimeSeconds: number;
  schemaVersion: number;
  generationVersion: number;
  discoveredChunkCount: number;
  modifiedChunkCount: number;
  depletedDepositCount: number;
}

export interface ChunkCoord {
  cx: number;
  cy: number;
}

export type ChunkKey = `${number},${number}`;

export type ChunkLoadState = 'unloaded' | 'queued' | 'active' | 'dirty';

export const enum TileId {
  Air = 0,
  Dirt = 1,
  Mud = 2,
  Stone = 3,
  Deepstone = 4,
  Basalt = 5,
  Obsidian = 6,
  MossStone = 7,
  FungalSoil = 8,
  FungalStem = 9,
  FungalCap = 10,
  CrystalRock = 11,
  Permafrost = 12,
  Ice = 13,
  RuinBrick = 14,
  AncientStone = 15,
  AbyssSlate = 16,
  WoodRoot = 17,
  OrganicTurf = 18,
  CoalOre = 19,
  CopperOre = 20,
  IronOre = 21,
  TinOre = 22,
  SilverOre = 23,
  GoldOre = 24,
  TitaniumOre = 25,
  LuminaCrystal = 26,
  FrostCrystal = 27,
  AbyssalCrystal = 28,
  Water = 29,
  Lava = 30,
  Bedrock = 31,
}

export const enum WallId {
  None = 0,
  DirtWall = 1,
  StoneWall = 2,
  DeepstoneWall = 3,
  MossWall = 4,
  FungalWall = 5,
  CrystalWall = 6,
  BasaltWall = 7,
  IceWall = 8,
  RuinWall = 9,
  AbyssWall = 10,
}

export const enum BiomeId {
  UpperCaverns = 0,
  FungalDepths = 1,
  CrystalCaverns = 2,
  FloodedDepths = 3,
  MagmaChambers = 4,
  FrozenHollows = 5,
  AncientRuins = 6,
  TheAbyss = 7,
}

export interface ChunkDeltaEntry {
  localIndex: number;
  tile: TileId;
  wall: WallId;
  liquidLevel: number;
}

export interface ChunkData {
  key: ChunkKey;
  coord: ChunkCoord;
  state: ChunkLoadState;
  lastTouchedTick: number;
  modifiedSinceSave: boolean;
  dirtyRender: boolean;
  generationTimeMs: number;
  /**
   * 32x32 flat buffers indexed by `ly * 32 + lx`.
   */
  tiles: Uint8Array;
  walls: Uint8Array;
  biomes: Uint8Array;
  liquidLevel: Uint8Array;
  light: Uint8Array;
  /**
   * Sparse modification delta keyed by local tile index so clean terrain isn't persisted.
   */
  deltas: Map<number, ChunkDeltaEntry>;
}
