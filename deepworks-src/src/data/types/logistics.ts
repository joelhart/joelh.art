import type { RotationDegrees } from './building';

export type CardinalDir = 'right' | 'down' | 'left' | 'up';

export type RelativeDirOffset = 'straight' | 'left' | 'right';

export type TransportMedium = 'conveyor' | 'underground' | 'rail' | 'elevator' | 'drone';

export type LogisticsNodeKind =
  | 'belt'
  | 'splitter'
  | 'merger'
  | 'underground_entry'
  | 'underground_exit'
  | 'loader'
  | 'unloader'
  | 'filter_sorter'
  | 'machine_port'
  | 'storage_port'
  | 'future_station';

export type BeltCurveShape = 'straight' | 'curve_left' | 'curve_right';

export type FilterMode = 'allow' | 'block';

export type SplitterPriority = 'balanced' | 'left' | 'straight' | 'right';

export type MergerPriority = 'fair' | 'left' | 'straight' | 'right';

export interface BeltItem {
  id: number;
  itemId: string;
  /** 0.0 (entry edge) -> 1.0 (exit edge) along this logistics segment. */
  progress: number;
}

export interface LogisticsNodeConfig {
  splitterPriority: SplitterPriority;
  mergerPriority: MergerPriority;
  filterMode: FilterMode;
  filterItemIds: string[];
  filteredDirOffset: RelativeDirOffset;
  overflowEnabled: boolean;
  maxUndergroundDistance: number;
  // Storage automation options
  autoInsertEnabled: boolean;
  autoExtractEnabled: boolean;
  storagePriority: number; // higher receives first
  storageLimitTotal: number; // 0 = unlimited
  // Machine automation options
  machineAutoInput: boolean;
  machineAutoOutput: boolean;
  // Internal round-robin state persisted cleanly
  roundRobinIndex: number;
}

export interface LogisticsNodeState {
  objectId: string;
  buildingId: string;
  kind: LogisticsNodeKind;
  medium: TransportMedium;
  tx: number;
  ty: number;
  width: number;
  height: number;
  dir: CardinalDir;
  speedTilesPerSec: number;
  tier: number;
  items: BeltItem[];
  maxItems: number;
  config: LogisticsNodeConfig;
  // Derived topology cache (rebuilt only when dirty)
  curveShape: BeltCurveShape;
  pairedObjectId: string | null;
  networkId: number;
  blocked: boolean;
  blockedReason: string | null;
  disconnected: boolean;
  // Cooldown accumulator for loaders/unloaders/machine/storage IO
  transferCooldownSec: number;
}

export interface BeltDragSegment {
  tx: number;
  ty: number;
  rotation: RotationDegrees;
  buildingId: string;
  valid: boolean;
  reason?: string;
}

export interface BeltDragPreview {
  buildingId: string;
  segments: BeltDragSegment[];
  validCount: number;
  blockedCount: number;
  totalCost: Array<{ itemId: string; quantity: number }>;
  canAfford: boolean;
}

export interface ItemFlowMetric {
  itemId: string;
  itemName: string;
  producedTotal: number;
  consumedTotal: number;
  transportedTotal: number;
  producedPerMin: number;
  consumedPerMin: number;
  transportedPerMin: number;
  storedTotal: number;
}

export type FactoryDiagnosticSeverity = 'info' | 'warning' | 'critical';

export interface FactoryDiagnostic {
  id: string;
  severity: FactoryDiagnosticSeverity;
  category: 'production' | 'logistics' | 'storage' | 'machine';
  title: string;
  explanation: string;
  tx?: number;
  ty?: number;
  objectId?: string;
}

export interface NetworkSummary {
  networkId: number;
  nodeCount: number;
  beltCount: number;
  machineCount: number;
  storageCount: number;
  itemsInTransit: number;
  blockedCount: number;
  disconnectedCount: number;
  colorHex: string;
}

export interface FactoryStatsSnapshot {
  capturedAtSec: number;
  totalBelts: number;
  totalSplitters: number;
  totalMergers: number;
  totalUndergroundLinks: number;
  totalLoaders: number;
  totalSorters: number;
  itemsInTransit: number;
  blockedBeltCount: number;
  disconnectedBeltCount: number;
  fullStorageCount: number;
  inputShortageCount: number;
  outputCongestionCount: number;
  machineCount: number;
  workingMachineCount: number;
  avgMachineUtilizationPct: number;
  totalThroughputPerMin: number;
  itemFlows: ItemFlowMetric[];
  networks: NetworkSummary[];
  diagnostics: FactoryDiagnostic[];
}

export interface BlueprintItemEntry {
  relTx: number;
  relTy: number;
  buildingId: string;
  rotation: RotationDegrees;
  config?: Partial<LogisticsNodeConfig>;
}

export interface SerializedBlueprint {
  id: string;
  name: string;
  width: number;
  height: number;
  createdAt: number;
  entries: BlueprintItemEntry[];
}

export interface BlueprintPlacementPreview {
  blueprintId: string;
  anchorTx: number;
  anchorTy: number;
  rotation: RotationDegrees;
  resolvedEntries: Array<{
    tx: number;
    ty: number;
    buildingId: string;
    rotation: RotationDegrees;
    valid: boolean;
    reason?: string;
    config?: Partial<LogisticsNodeConfig>;
  }>;
  requiredMaterials: Array<{ itemId: string; required: number; available: number; missing: number }>;
  canConstructAny: boolean;
  canConstructAll: boolean;
  conflictCount: number;
}

export interface SerializedLogisticsNode {
  objectId: string;
  items: BeltItem[];
  config: LogisticsNodeConfig;
}

export interface SerializedLogisticsState {
  nextItemSeq: number;
  nodes: SerializedLogisticsNode[];
}

export const DEFAULT_LOGISTICS_CONFIG: LogisticsNodeConfig = {
  splitterPriority: 'balanced',
  mergerPriority: 'fair',
  filterMode: 'allow',
  filterItemIds: [],
  filteredDirOffset: 'straight',
  overflowEnabled: true,
  maxUndergroundDistance: 6,
  autoInsertEnabled: true,
  autoExtractEnabled: true,
  storagePriority: 0,
  storageLimitTotal: 0,
  machineAutoInput: true,
  machineAutoOutput: true,
  roundRobinIndex: 0,
};

export function rotationToDir(rotation: RotationDegrees): CardinalDir {
  switch (rotation) {
    case 90:
      return 'down';
    case 180:
      return 'left';
    case 270:
      return 'up';
    default:
      return 'right';
  }
}

export function dirToRotation(dir: CardinalDir): RotationDegrees {
  switch (dir) {
    case 'down':
      return 90;
    case 'left':
      return 180;
    case 'up':
      return 270;
    default:
      return 0;
  }
}

export function dirToVec(dir: CardinalDir): { dx: number; dy: number } {
  switch (dir) {
    case 'right':
      return { dx: 1, dy: 0 };
    case 'down':
      return { dx: 0, dy: 1 };
    case 'left':
      return { dx: -1, dy: 0 };
    case 'up':
      return { dx: 0, dy: -1 };
  }
}

export function vecToDir(dx: number, dy: number): CardinalDir {
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? 'right' : 'left';
  }
  return dy >= 0 ? 'down' : 'up';
}

export function oppositeDir(dir: CardinalDir): CardinalDir {
  switch (dir) {
    case 'right':
      return 'left';
    case 'left':
      return 'right';
    case 'down':
      return 'up';
    case 'up':
      return 'down';
  }
}

export function relativeDir(base: CardinalDir, offset: RelativeDirOffset): CardinalDir {
  const order: CardinalDir[] = ['right', 'down', 'left', 'up'];
  const idx = order.indexOf(base);
  if (offset === 'left') return order[(idx + 3) % 4];
  if (offset === 'right') return order[(idx + 1) % 4];
  return base;
}

export function createDefaultLogisticsConfig(
  patch?: Partial<LogisticsNodeConfig>
): LogisticsNodeConfig {
  return {
    ...DEFAULT_LOGISTICS_CONFIG,
    filterItemIds: patch?.filterItemIds ? [...patch.filterItemIds] : [],
    ...(patch ?? {}),
  };
}
