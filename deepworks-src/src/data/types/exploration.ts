export type InteractionMode =
  | 'select'
  | 'excavate'
  | 'scan'
  | 'place'
  | 'dismantle'
  | 'blueprint_capture'
  | 'blueprint_place';

export type ZoomTierId = 'close' | 'exploration' | 'overview';

export type FogVisibility = 0 | 1 | 2; // 0 = unexplored, 1 = discovered, 2 = surveyed (active visibility)

export type ExplorationUpgradeId =
  | 'advanced_mining_tools'
  | 'geological_scanner'
  | 'deep_survey_equipment'
  | 'structural_analysis'
  | 'advanced_drilling'
  | 'environmental_sensors'
  | 'ancient_signal_detector';

export type DiscoveryKind =
  | 'large_cavern'
  | 'underground_lake'
  | 'crystal_formation'
  | 'giant_fungal_grove'
  | 'lava_chamber'
  | 'frozen_pocket'
  | 'abandoned_facility'
  | 'ancient_ruin'
  | 'unusual_formation'
  | 'outpost_base';

export type CreatureSpecies = 'glow_mite' | 'cave_beetle' | 'spore_wisp' | 'magma_drifter';

export interface ExcavationOrder {
  id: string;
  tx: number;
  ty: number;
  tileId: number;
  tileName: string;
  hardnessSec: number;
  requiredTier: number;
  progress: number; // 0..1
  blockedReason: string | null;
  source: 'manual' | 'planned';
  createdAtTick: number;
}

export interface ExcavationPreviewSummary {
  minTx: number;
  minTy: number;
  maxTx: number;
  maxTy: number;
  totalTiles: number;
  queueableCount: number;
  alreadyQueuedCount: number;
  blockedTierCount: number;
  unexploredCount: number;
  indestructibleCount: number;
  estimatedSeconds: number;
  resourceBreakdown: Array<{ key: string; label: string; count: number }>;
}

export interface DiscoveryLandmark {
  id: string;
  kind: DiscoveryKind;
  name: string;
  tx: number;
  ty: number;
  radiusTiles: number;
  discovered: boolean;
  inspected: boolean;
  atmosphericOnly: boolean;
  requiresSignalDetector?: boolean;
  summary: string;
  detailNote: string;
  accentHex: string;
}

export interface AmbientCreature {
  id: number;
  species: CreatureSpecies;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  colorHex: string;
  glowHex: string;
  wanderTimer: number;
  bobPhase: number;
  homeTx: number;
  homeTy: number;
}

export interface SerializedFogState {
  cellSizeTiles: number;
  /** Chunk-keyed base64/numeric-array string of sector states (0/1/2) per 8x8 sector grid in each 32x32 chunk. */
  chunks: Record<string, string>;
}

export interface SerializedExcavationOrder {
  id: string;
  tx: number;
  ty: number;
  tileId: number;
  progress: number;
}

export interface SerializedDiscoveryState {
  id: string;
  discovered: boolean;
  inspected: boolean;
}

export interface SerializedCameraState {
  focusX: number;
  focusY: number;
  zoom: number;
}

export interface TechUpgradeState {
  unlocked: ExplorationUpgradeId[];
}

export interface ExplorationEffectModifiers {
  excavationTier: number;
  excavationSpeedMult: number;
  maxParallelOrders: number;
  scanRadiusTiles: number;
  scanDepthLimitTiles: number;
  detectsOres: boolean;
  detectsHazards: boolean;
  detectsAncientSignals: boolean;
  drillSpeedMult: number;
  showsStructuralRatings: boolean;
}
