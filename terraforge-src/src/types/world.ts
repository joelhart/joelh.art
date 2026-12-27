export const TILE_SIZE = 16;
export const CHUNK_SIZE = 32;

export enum TileId {
  Air = 0,
  Grass = 1,
  Dirt = 2,
  Stone = 3,
  DeepSlate = 4,
  Clay = 5,
  CoalOre = 6,
  CopperOre = 7,
  IronOre = 8,
  LuminaCrystal = 9,
  TreeTrunk = 10,
  TreeLeaves = 11,
  WoodPlank = 12,
  StoneBrick = 13,
  WoodPlatform = 14,
  Torch = 15,
  Campfire = 16,
  Bedrock = 17,
}

export enum WallId {
  None = 0,
  DirtWall = 1,
  StoneWall = 2,
  DeepSlateWall = 3,
  WoodWall = 4,
  BrickWall = 5,
}

export type WorldSizeKey = 'small' | 'medium' | 'large';
export type DifficultyKey = 'casual' | 'standard' | 'challenging' | 'hardcore';

export interface WorldSizePreset {
  key: WorldSizeKey;
  label: string;
  widthTiles: number;
  heightTiles: number;
  description: string;
}

export interface DifficultyPreset {
  key: DifficultyKey;
  label: string;
  miningSpeedMultiplier: number;
  fallDamageMultiplier: number;
  description: string;
}

export interface WorldConfig {
  id: string;
  name: string;
  seed: number;
  size: WorldSizeKey;
  difficulty: DifficultyKey;
  widthTiles: number;
  heightTiles: number;
  createdAt: number;
  updatedAt: number;
}

export interface ChunkData {
  cx: number;
  cy: number;
  tiles: Uint16Array;
  walls: Uint16Array;
  light: Uint8Array;
  dirtyRender: boolean;
  dirtyLight: boolean;
  modified: boolean;
}

export interface SerializedChunkDelta {
  cx: number;
  cy: number;
  tiles: number[];
  walls: number[];
}

export interface TileDef {
  id: TileId;
  name: string;
  solid: boolean;
  platform: boolean;
  blocksLight: boolean;
  replaceable: boolean;
  hardness: number;
  requiredTier: number;
  lightEmission: number;
  dropItemId: string | null;
  dropCount: number;
  needsSupport: boolean;
  atlasIndex: number;
  mapColor: string;
}

export interface WallDef {
  id: WallId;
  name: string;
  hardness: number;
  dropItemId: string | null;
  atlasIndex: number;
  tint: string;
}
