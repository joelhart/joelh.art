import type { RotationDegrees } from './building';

export type FluidId =
  | 'water'
  | 'steam'
  | 'crude_oil'
  | 'lava'
  | 'chemical_fluid'
  | 'fuel_liquid';

export interface FluidDefinition {
  id: FluidId;
  name: string;
  colorHex: string;
  accentHex: string;
  flowFactor: number; // relative viscosity speed
  boilable?: boolean;
  isFuel?: boolean;
}

export const FLUID_DEFINITIONS: Record<FluidId, FluidDefinition> = {
  water: {
    id: 'water',
    name: 'Water',
    colorHex: '#0284c7',
    accentHex: '#7dd3fc',
    flowFactor: 1.0,
    boilable: true,
  },
  steam: {
    id: 'steam',
    name: 'Steam',
    colorHex: '#cbd5e1',
    accentHex: '#f1f5f9',
    flowFactor: 1.35,
  },
  crude_oil: {
    id: 'crude_oil',
    name: 'Crude Oil',
    colorHex: '#3f3023',
    accentHex: '#78350f',
    flowFactor: 0.7,
    isFuel: true,
  },
  lava: {
    id: 'lava',
    name: 'Magma / Lava',
    colorHex: '#ea580c',
    accentHex: '#fde047',
    flowFactor: 0.45,
  },
  chemical_fluid: {
    id: 'chemical_fluid',
    name: 'Industrial Chemical',
    colorHex: '#9333ea',
    accentHex: '#c084fc',
    flowFactor: 0.9,
  },
  fuel_liquid: {
    id: 'fuel_liquid',
    name: 'Refined Fuel',
    colorHex: '#d97706',
    accentHex: '#fbbf24',
    flowFactor: 0.95,
    isFuel: true,
  },
};

export const ALL_FLUID_IDS: ReadonlyArray<FluidId> = [
  'water',
  'steam',
  'crude_oil',
  'lava',
  'chemical_fluid',
  'fuel_liquid',
];

export function getFluidDef(fluidId: FluidId): FluidDefinition {
  return FLUID_DEFINITIONS[fluidId];
}

export type FluidNodeKind =
  | 'pipe'
  | 'junction'
  | 'pump'
  | 'tank'
  | 'valve'
  | 'filter'
  | 'machine_port'
  | 'generator_port';

export interface FluidBuildingSpec {
  kind: FluidNodeKind;
  capacity: number;
  maxFlowRatePerSec: number;
  resistance: number;
  powerDemandWatts: number;
}

export const FLUID_BUILDING_SPECS: Record<string, FluidBuildingSpec> = {
  fluid_pipe: {
    kind: 'pipe',
    capacity: 20,
    maxFlowRatePerSec: 25,
    resistance: 0.08,
    powerDemandWatts: 0,
  },
  fluid_junction: {
    kind: 'junction',
    capacity: 25,
    maxFlowRatePerSec: 30,
    resistance: 0.06,
    powerDemandWatts: 0,
  },
  inline_pump: {
    kind: 'pump',
    capacity: 25,
    maxFlowRatePerSec: 45,
    resistance: 0.02,
    powerDemandWatts: 15,
  },
  fluid_tank: {
    kind: 'tank',
    capacity: 250,
    maxFlowRatePerSec: 40,
    resistance: 0.04,
    powerDemandWatts: 0,
  },
  fluid_valve: {
    kind: 'valve',
    capacity: 15,
    maxFlowRatePerSec: 25,
    resistance: 0.08,
    powerDemandWatts: 0,
  },
  fluid_filter: {
    kind: 'filter',
    capacity: 18,
    maxFlowRatePerSec: 22,
    resistance: 0.1,
    powerDemandWatts: 0,
  },
};

export interface FluidNodeConfig {
  valveOpen: boolean;
  oneWayOnly: boolean;
  filterFluidId: FluidId | null;
  maxFlowRatePerSec: number;
  pumpEnabled: boolean;
}

export interface FluidNodeState {
  objectId: string;
  buildingId: string;
  kind: FluidNodeKind;
  tx: number;
  ty: number;
  width: number;
  height: number;
  rotation: RotationDegrees;
  networkId: number;
  fluidId: FluidId | null;
  amount: number;
  capacity: number;
  flowRatePerSec: number;
  pressure: number; // 0..1 fill ratio boosted by pumps
  blocked: boolean;
  warning: string | null;
  config: FluidNodeConfig;
  connectedIds: string[];
}

export interface FluidDiagnostic {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  kind:
    | 'tank_full'
    | 'pipe_blocked'
    | 'wrong_fluid'
    | 'fluid_shortage'
    | 'pump_low_flow';
  message: string;
  objectId?: string;
  tx?: number;
  ty?: number;
}

export interface FluidNetworkSummary {
  networkId: number;
  fluidId: FluidId | null;
  totalAmount: number;
  totalCapacity: number;
  avgPressurePct: number;
  totalFlowRate: number;
  nodeCount: number;
  blockedCount: number;
  colorHex: string;
}

export interface FluidStatsSnapshot {
  totalPipeNodes: number;
  totalTanks: number;
  totalPumps: number;
  totalValves: number;
  totalFluidVolume: number;
  totalFluidCapacity: number;
  blockedCount: number;
  networks: FluidNetworkSummary[];
  diagnostics: FluidDiagnostic[];
}

export interface PipeDragSegment {
  tx: number;
  ty: number;
  rotation: RotationDegrees;
  buildingId: string;
  valid: boolean;
  reason?: string;
}

export interface PipeDragPreview {
  buildingId: string;
  segments: PipeDragSegment[];
  validCount: number;
  blockedCount: number;
  totalCost: Array<{ itemId: string; quantity: number }>;
  canAfford: boolean;
}

export interface SerializedFluidNode {
  objectId: string;
  fluidId: FluidId | null;
  amount: number;
  config: FluidNodeConfig;
}

export interface SerializedFluidState {
  nodes: SerializedFluidNode[];
}

export function getFluidBuildingSpec(buildingId: string): FluidBuildingSpec | null {
  return FLUID_BUILDING_SPECS[buildingId] ?? null;
}

export function isFluidBuildingId(buildingId: string): boolean {
  return buildingId in FLUID_BUILDING_SPECS;
}

export function isPipeBuildingId(buildingId: string): boolean {
  return buildingId === 'fluid_pipe';
}

export function createDefaultFluidConfig(spec: FluidBuildingSpec): FluidNodeConfig {
  return {
    valveOpen: true,
    oneWayOnly: spec.kind === 'pump' || spec.kind === 'valve',
    filterFluidId: null,
    maxFlowRatePerSec: spec.maxFlowRatePerSec,
    pumpEnabled: true,
  };
}
