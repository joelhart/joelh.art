import type { SerializedInventoryState } from '../../inventory/InventoryContainer';
import type { RotationDegrees } from './building';

export type PowerPriority = 'low' | 'normal' | 'high' | 'critical';

export const POWER_PRIORITY_WEIGHT: Record<PowerPriority, number> = {
  critical: 3,
  high: 2,
  normal: 1,
  low: 0,
};

export type PowerNodeKind =
  | 'generator_basic'
  | 'generator_steam'
  | 'generator_geothermal'
  | 'generator_ancient'
  | 'cable'
  | 'pole'
  | 'pole_hv'
  | 'transformer'
  | 'battery'
  | 'consumer'
  | 'future_power';

export interface ReservedPowerSystemSpec {
  id: 'advanced_fuel_generator' | 'high_efficiency_turbine' | 'ancient_energy_core' | 'renewable_geo_spire';
  name: string;
  phaseNote: string;
}

/** Architectural descriptors reserved for post-Phase 8 energy progression. */
export const RESERVED_POWER_SYSTEMS: ReadonlyArray<ReservedPowerSystemSpec> = [
  {
    id: 'advanced_fuel_generator',
    name: 'Refined Fuel Generator',
    phaseNote: 'Reserved for liquid-fuel high-output combustion generators.',
  },
  {
    id: 'high_efficiency_turbine',
    name: 'High-Efficiency Turbine',
    phaseNote: 'Reserved for multi-stage superheated steam turbine plants.',
  },
  {
    id: 'ancient_energy_core',
    name: 'Ancient Energy Relay',
    phaseNote: 'Reserved for late-game subterranean relic power systems.',
  },
  {
    id: 'renewable_geo_spire',
    name: 'Deep Thermal Spire',
    phaseNote: 'Reserved for high-tier renewable thermal tapping.',
  },
];

export interface PowerBuildingSpec {
  kind: PowerNodeKind;
  maxOutputWatts: number;
  maxChargeWatts: number;
  maxDischargeWatts: number;
  batteryCapacityWh: number;
  connectionRangeTiles: number;
  maxConnections: number;
  upgradeToBuildingId?: string;
  upgradeCost?: Array<{ itemId: string; quantity: number }>;
}

export const POWER_BUILDING_SPECS: Record<string, PowerBuildingSpec> = {
  basic_generator: {
    kind: 'generator_basic',
    maxOutputWatts: 120,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 4,
    maxConnections: 6,
  },
  steam_generator: {
    kind: 'generator_steam',
    maxOutputWatts: 260,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 4,
    maxConnections: 6,
  },
  geothermal_generator: {
    kind: 'generator_geothermal',
    maxOutputWatts: 220,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 4,
    maxConnections: 6,
  },
  electrical_cable: {
    kind: 'cable',
    maxOutputWatts: 0,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 1,
    maxConnections: 4,
  },
  power_pole: {
    kind: 'pole',
    maxOutputWatts: 0,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 6,
    maxConnections: 6,
    upgradeToBuildingId: 'hv_power_pole',
    upgradeCost: [
      { itemId: 'copper_wire', quantity: 4 },
      { itemId: 'iron_plate', quantity: 2 },
    ],
  },
  hv_power_pole: {
    kind: 'pole_hv',
    maxOutputWatts: 0,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 10,
    maxConnections: 12,
  },
  power_transformer: {
    kind: 'transformer',
    maxOutputWatts: 0,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 4,
    maxConnections: 8,
  },
  battery_unit: {
    kind: 'battery',
    maxOutputWatts: 0,
    maxChargeWatts: 150,
    maxDischargeWatts: 150,
    batteryCapacityWh: 400,
    connectionRangeTiles: 3,
    maxConnections: 4,
  },
  ancient_relay: {
    kind: 'generator_ancient',
    maxOutputWatts: 420,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 8,
    maxConnections: 10,
  },
  automated_lab: {
    kind: 'consumer',
    maxOutputWatts: 0,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 3,
    maxConnections: 4,
  },
  ancient_chamber: {
    kind: 'consumer',
    maxOutputWatts: 0,
    maxChargeWatts: 0,
    maxDischargeWatts: 0,
    batteryCapacityWh: 0,
    connectionRangeTiles: 4,
    maxConnections: 6,
  },
};

export interface PowerNodeConfig {
  enabled: boolean;
  configuredOutputWatts: number;
  efficiencySetting: number; // 0.5 | 1 | 1.5
  maxConnectionsOverride: number;
  connectionRangeOverride: number;
  transformerLimitWatts: number;
  batteryMaxChargeWatts: number;
  batteryMaxDischargeWatts: number;
}

export interface PowerNodeState {
  objectId: string;
  buildingId: string;
  kind: PowerNodeKind;
  tx: number;
  ty: number;
  width: number;
  height: number;
  networkId: number;
  config: PowerNodeConfig;
  // Runtime accounting
  currentOutputWatts: number;
  currentDemandWatts: number;
  satisfaction: number; // 0..1
  fuelRemainingSec: number;
  fuelMaxSec: number;
  activeFuelItemId: string | null;
  batteryChargeWh: number;
  batteryCapacityWh: number;
  batteryRateWatts: number; // + charging, - discharging
  hasHeatSource: boolean;
  steamAvailable: number;
  connectedIds: string[];
  warning: string | null;
}

export interface PowerEdge {
  fromId: string;
  toId: string;
  networkId: number;
  kind: 'cable' | 'pole_wire';
}

export interface PowerDiagnostic {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  kind:
    | 'power_deficit'
    | 'disconnected_machine'
    | 'generator_no_fuel'
    | 'generator_no_steam'
    | 'generator_no_heat'
    | 'battery_low'
    | 'pole_limit';
  message: string;
  objectId?: string;
  tx?: number;
  ty?: number;
}

export interface PowerNetworkSummary {
  networkId: number;
  generationWatts: number;
  capacityWatts: number;
  consumptionWatts: number;
  batteryChargeWh: number;
  batteryCapacityWh: number;
  batteryNetWatts: number;
  efficiencyPct: number;
  nodeCount: number;
  generatorCount: number;
  consumerCount: number;
  shortageCount: number;
  colorHex: string;
}

export interface PowerStatsSnapshot {
  totalGenerationWatts: number;
  totalCapacityWatts: number;
  totalConsumptionWatts: number;
  totalBatteryChargeWh: number;
  totalBatteryCapacityWh: number;
  totalBatteryNetWatts: number;
  avgEfficiencyPct: number;
  connectedMachineCount: number;
  shortageCount: number;
  networks: PowerNetworkSummary[];
  diagnostics: PowerDiagnostic[];
}

export interface CableDragSegment {
  tx: number;
  ty: number;
  rotation: RotationDegrees;
  buildingId: string;
  valid: boolean;
  reason?: string;
}

export interface CableDragPreview {
  buildingId: string;
  segments: CableDragSegment[];
  validCount: number;
  blockedCount: number;
  totalCost: Array<{ itemId: string; quantity: number }>;
  canAfford: boolean;
}

export interface SerializedPowerNode {
  objectId: string;
  config: PowerNodeConfig;
  fuelRemainingSec: number;
  fuelMaxSec: number;
  activeFuelItemId: string | null;
  fuelInventory?: SerializedInventoryState;
  batteryChargeWh: number;
}

export interface SerializedPowerState {
  nodes: SerializedPowerNode[];
}

export function getPowerBuildingSpec(buildingId: string): PowerBuildingSpec | null {
  return POWER_BUILDING_SPECS[buildingId] ?? null;
}

export function isPowerBuildingId(buildingId: string): boolean {
  return buildingId in POWER_BUILDING_SPECS;
}

export function isCableBuildingId(buildingId: string): boolean {
  return buildingId === 'electrical_cable';
}

export function createDefaultPowerConfig(spec: PowerBuildingSpec): PowerNodeConfig {
  return {
    enabled: true,
    configuredOutputWatts: spec.maxOutputWatts,
    efficiencySetting: 1,
    maxConnectionsOverride: spec.maxConnections,
    connectionRangeOverride: spec.connectionRangeTiles,
    transformerLimitWatts: 600,
    batteryMaxChargeWatts: spec.maxChargeWatts,
    batteryMaxDischargeWatts: spec.maxDischargeWatts,
  };
}
