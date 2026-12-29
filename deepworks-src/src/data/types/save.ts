import type { SerializedPlacedObject } from '../../building/PlacedObjectManager';
import type { SerializedEquipmentState } from '../../inventory/EquipmentManager';
import type { SerializedInventoryState } from '../../inventory/InventoryContainer';
import type { WorldConfig, WorldId, WorldMetadata } from './world';

export const CURRENT_SAVE_SCHEMA_VERSION = 5;

export interface LegacySerializedStorageCrate {
  id: string;
  kind: 'storage_crate';
  tx: number;
  ty: number;
  label: string;
  inventory: SerializedInventoryState;
}

export interface LegacyPlacedTorch {
  tx: number;
  ty: number;
}

export interface SerializedChunkDeltaEntry {
  i: number;
  t: number;
  w: number;
  l: number;
}

export interface SerializedChunkBlob {
  chunkKey: string;
  worldId: WorldId;
  cx: number;
  cy: number;
  schemaVersion: number;
  generationVersion: number;
  updatedAt: number;
  /**
   * Sparse modified-tile list; unchanged terrain is deterministically regenerated from seed.
   */
  deltas: SerializedChunkDeltaEntry[];
}

export interface SerializedWorldDrop {
  id: number;
  itemId: string;
  quantity: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageSec: number;
}

export interface PlayerSaveSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  health: number;
  maxHealth: number;
  respawnX: number;
  respawnY: number;
  equipmentTier: number;
  selectedToolId: string;
  collectedResources: Record<string, number>;
  hotbarIndex?: number;
  inventory?: SerializedInventoryState;
  equipment?: SerializedEquipmentState;
}

export interface SaveEnvelope {
  schemaVersion: number;
  savedAt: number;
  metadata: WorldMetadata;
  config: WorldConfig;
  playerSnapshot: PlayerSaveSnapshot;
  discoveredChunks: string[];
  depletedDeposits: string[];
  placedObjects?: SerializedPlacedObject[];
  storageCrates?: LegacySerializedStorageCrate[];
  placedTorches?: LegacyPlacedTorch[];
  worldDrops?: SerializedWorldDrop[];
  simulationTick: number;
}

export type SaveMigrationFn = (raw: Record<string, unknown>) => Record<string, unknown>;

export interface StorageCapabilities {
  indexedDbAvailable: boolean;
  estimatedQuotaBytes: number | null;
  estimatedUsageBytes: number | null;
}
