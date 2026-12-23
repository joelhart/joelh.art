export type BiomeId =
  | 'pine_forest'
  | 'meadow'
  | 'rocky_foothills'
  | 'river_valley'
  | 'alpine'
  | 'caves';

export type WeatherId = 'clear' | 'overcast' | 'rain' | 'snow';

export type TerrainId =
  | 'grass'
  | 'meadow_flower'
  | 'pine_floor'
  | 'dirt'
  | 'rocky'
  | 'alpine_stone'
  | 'snow_stone'
  | 'sand'
  | 'clay_shore'
  | 'water_shallow'
  | 'water_deep'
  | 'cave_floor'
  | 'cave_wall'
  | 'cave_water';

export type ResourceId =
  | 'wood'
  | 'fiber'
  | 'resin'
  | 'stone'
  | 'clay'
  | 'sand'
  | 'copper'
  | 'iron'
  | 'silver'
  | 'quartz'
  | 'crystal'
  | 'gemstone'
  | 'herbs'
  | 'berries'
  | 'flowers'
  | 'water'
  // Phase 2 processed materials
  | 'planks'
  | 'rope'
  | 'brick'
  | 'charcoal'
  | 'copper_ingot'
  | 'iron_ingot'
  | 'silver_ingot'
  | 'glass'
  // Phase 3 automation components
  | 'copper_wire'
  | 'iron_gear'
  | 'circuit'
  // Phase 4 alpine tech & logistics
  | 'steel_ingot'
  | 'battery'
  | 'processor'
  | 'field_tonic'
  // Phase 5 summit metallurgy
  | 'alpine_alloy';

export type ResourceCategory =
  | 'organic'
  | 'geological'
  | 'metal'
  | 'rare'
  | 'natural'
  | 'water'
  | 'processed';

export type Direction4 = 'up' | 'right' | 'down' | 'left';

export type BuildingKind =
  | 'campfire'
  | 'workbench'
  | 'storage_crate'
  | 'furnace'
  | 'sawmill'
  | 'wood_path'
  | 'lantern_post'
  // Phase 3 automation & power
  | 'conveyor'
  | 'inserter'
  | 'auto_miner'
  | 'auto_harvester'
  | 'water_wheel'
  | 'solar_panel'
  | 'generator'
  // Phase 4 advanced automation, storage & ridge power
  | 'fast_conveyor'
  | 'electric_furnace'
  | 'assembler'
  | 'silo'
  | 'beacon'
  | 'wind_turbine'
  // Phase 5 deep quarry, energy storage & summit relay
  | 'quarry'
  | 'battery_bank'
  | 'summit_relay'
  // Phase 6 logistics drones, greenhouse & trading economy
  | 'drone_pad'
  | 'greenhouse'
  | 'trading_post'
  // Phase 7 water automation & belt sorting
  | 'water_pump'
  | 'sorter';

export type StationTag = 'hand' | 'workbench' | 'furnace' | 'sawmill';

export type NodeKind =
  | 'pine_tree'
  | 'dead_pine'
  | 'stone_boulder'
  | 'clay_bank'
  | 'sand_patch'
  | 'copper_vein'
  | 'iron_vein'
  | 'silver_outcrop'
  | 'quartz_cluster'
  | 'crystal_spire'
  | 'berry_bush'
  | 'herb_patch'
  | 'flower_clump'
  | 'fiber_reeds'
  | 'resin_stump'
  | 'water_edge';

export interface ResourceDef {
  id: ResourceId;
  name: string;
  category: ResourceCategory;
  stackLimit: number;
  gatherTimeSec: number;
  color: string;
  description: string;
}

export interface NodeDef {
  kind: NodeKind;
  name: string;
  resourceId: ResourceId;
  yieldMin: number;
  yieldMax: number;
  maxCharges: number;
  gatherTimeSec: number;
  solid: boolean;
  regenerates: boolean;
  regenSec: number;
  biomeNote: string;
  toolGroup?: 'axe' | 'pick';
  bonusResource?: { id: ResourceId; chance: number; amount: number };
}

export interface ResourceAmount {
  id: ResourceId;
  qty: number;
}

export interface RecipeDef {
  id: string;
  name: string;
  station: StationTag;
  category: 'material' | 'tool' | 'upgrade';
  inputs: ResourceAmount[];
  outputs: ResourceAmount[];
  craftSec?: number; // For timed stations (furnace / sawmill)
  description: string;
  iconResourceId: ResourceId;
  toolEffect?: {
    slot: 'axe' | 'pick' | 'pack' | 'vehicle';
    tier: number;
  };
}

export interface BuildingDef {
  kind: BuildingKind;
  name: string;
  description: string;
  group: 'camp' | 'automation' | 'power';
  width: number;
  height: number;
  solid: boolean;
  walkSpeedBonus?: number;
  lightRadius?: number;
  requiresWorkbench?: boolean;
  rotatable?: boolean;
  costs: ResourceAmount[];
  station?: 'workbench' | 'furnace' | 'electric_furnace' | 'sawmill' | 'assembler' | 'storage' | 'campfire' | 'miner' | 'harvester' | 'generator' | 'beacon' | 'quarry' | 'summit_relay' | 'drone_pad' | 'greenhouse' | 'trade' | 'water_pump' | 'sorter';
  storageSlots?: number;
  powerProduceKw?: number;
  powerConsumeKw?: number;
  powerStorageKwh?: number;
  requiresWaterAdjacent?: boolean;
}

export interface BeltItem {
  id: string;
  resourceId: ResourceId;
  progress: number; // 0 (back edge) .. 1 (front edge)
}

export interface ProcessingState {
  recipeId: string;
  queued: number; // Remaining cycles including active cycle
  elapsed: number;
  duration: number;
  readyOutputs: ResourceAmount[];
}

export interface PlacedBuilding {
  id: string;
  kind: BuildingKind;
  tx: number;
  ty: number;
  width: number;
  height: number;
  builtAt: number; // gameSeconds
  dir?: Direction4;
  storage?: InventorySlot[];
  processing?: ProcessingState | null;
  // Phase 3 automation state
  beltItems?: BeltItem[];
  extractResourceId?: ResourceId;
  extractElapsed?: number;
  extractDuration?: number;
  buffer?: ResourceAmount[];
  fuelSec?: number;
  inserterCooldown?: number;
  inserterSwing?: number;
  // Phase 6 greenhouse & drone state
  cropId?: ResourceId;
  droneStatus?: string;
  // Phase 7 sorter filter
  filterResourceId?: ResourceId | null;
  sorterToggle?: boolean;
}

export interface TradeContract {
  id: string;
  title: string;
  resourceId: ResourceId;
  qty: number;
  rewardCredits: number;
}

export interface ToolState {
  axeTier: number;  // 0 = Hands, 1 = Stone, 2 = Copper, 3 = Iron, 4 = Steel, 5 = Crystal
  pickTier: number; // 0 = Hands, 1 = Stone, 2 = Copper, 3 = Iron, 4 = Steel, 5 = Crystal
  packTier: number; // 0 = 20, 1 = 28, 2 = 40, 3 = 56, 4 = 72 slots
  vehicleTier?: number; // 0 = None, 1 = Trail Rover (+75% speed, +12 trunk slots)
}

export interface TileData {
  terrain: TerrainId;
  biome: BiomeId;
  elevation: number; // 0..1
  moisture: number;  // 0..1
  variant: number;   // 0..3 deterministic texture variation
  walkable: boolean;
}

export interface ResourceNode {
  id: string;
  kind: NodeKind;
  tx: number;
  ty: number;
  charges: number;
  maxCharges: number;
  depletedAt: number | null; // gameSeconds when depleted (for organic regen)
  variant: number;
}

export interface Landmark {
  id: string;
  kind: 'abandoned_cabin' | 'old_mine' | 'scenic_overlook' | 'waterfall_pool' | 'cave_entrance' | 'cave_exit';
  name: string;
  tx: number;
  ty: number;
  width: number;
  height: number;
  discovered: boolean;
  description: string;
}

export interface ChunkData {
  cx: number;
  cy: number;
  tiles: TileData[]; // length = CHUNK_SIZE * CHUNK_SIZE
  nodes: ResourceNode[];
  landmarks: Landmark[];
  // Fog of war: 0 = unexplored, 1 = explored (dimmed), 2 = visible
  fog: Uint8Array;
}

export interface InventorySlot {
  resourceId: ResourceId;
  quantity: number;
}

export interface PlayerState {
  x: number; // world pixel coordinates
  y: number;
  facing: 'down' | 'up' | 'left' | 'right';
  state: 'idle' | 'walking' | 'gathering';
  path: Array<{ tx: number; ty: number }>;
  targetNodeId: string | null;
  targetLandmarkId: string | null;
  targetBuildingId: string | null;
  gatherProgress: number; // 0..1
  gatherElapsed: number;
  gatherDuration: number;
}

export interface SavedChunkPatch {
  key: string; // `${cx},${cy}`
  fog: number[]; // compressed/raw 0|1 (2 normalized to 1 on save)
  nodeStates: Record<string, { charges: number; depletedAt: number | null }>;
  discoveredLandmarks: string[];
}

export interface SaveDataV1 {
  version: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  savedAt: number;
  seed: string;
  gameSeconds: number;
  player: {
    x: number;
    y: number;
    facing: PlayerState['facing'];
  };
  inventory: InventorySlot[];
  backpackSlots: number;
  totalGathered: Record<string, number>;
  discoveredBiomes: BiomeId[];
  chunks: SavedChunkPatch[];
  // Phase 2/3/4/5/6/7 optional fields (migrated cleanly from earlier versions)
  tools?: ToolState;
  buildings?: PlacedBuilding[];
  totalCrafted?: number;
  beltDeliveredCount?: number;
  tonicRemainingSec?: number;
  weather?: WeatherId;
  weatherTimerSec?: number;
  storedEnergyKwh?: number;
  credits?: number;
  tradeContracts?: TradeContract[];
  contractsCompleted?: number;
  ridingVehicle?: boolean;
  caveReturnTile?: { tx: number; ty: number } | null;
}

export const CHUNK_SIZE = 16;
export const TILE_SIZE = 32;
