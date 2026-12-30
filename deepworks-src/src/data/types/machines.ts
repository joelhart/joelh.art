import type { SerializedInventoryState } from '../../inventory/InventoryContainer';
import type { RotationDegrees } from './building';
import type { FluidId } from './fluids';
import type { PowerPriority } from './power';

export type MachineType =
  | 'drill_rig'
  | 'fluid_pump'
  | 'ore_crusher'
  | 'smelter_furnace'
  | 'mechanical_press'
  | 'assembler_unit'
  | 'industrial_smelter'
  | 'fabricator_unit'
  | 'steam_boiler'
  | 'water_extractor'
  | 'oil_pump'
  | 'refinery'
  | 'chemical_processor'
  | 'advanced_furnace'
  | 'industrial_assembler';

export type MachineCategory = 'extraction' | 'processing' | 'manufacturing';

export type MachineState =
  | 'idle'
  | 'working'
  | 'waiting_for_input'
  | 'output_full'
  | 'missing_power'
  | 'disabled'
  | 'blocked'
  | 'damaged';

export interface MachineItemQuantity {
  itemId: string;
  quantity: number;
}

export interface MachineFluidQuantity {
  fluidId: FluidId;
  amount: number;
}

export interface MachineRecipeDefinition {
  id: string;
  name: string;
  machineType: MachineType;
  inputs: MachineItemQuantity[];
  outputs: MachineItemQuantity[];
  fluidInputs?: MachineFluidQuantity[];
  fluidOutputs?: MachineFluidQuantity[];
  processTimeSec: number;
  requiresFuel?: boolean;
  powerDemandWatts?: number;
  requiredTech?: string | null;
}

export interface FuelDefinition {
  itemId: string;
  name: string;
  burnTimeSec: number;
  heatMultiplier: number;
}

export interface MachineSettings {
  speedSetting: number; // 0.5 | 1 | 1.5
  extractionTargetMode: 'nearest' | 'rich_first';
  powerPriority?: PowerPriority;
  disableOnLowPower?: boolean;
  runOnlyWhenInputAbove?: number;
  stopWhenOutputFull?: boolean;
  targetStockLimit?: number;
}

export interface MachineStats {
  itemsProduced: number;
  itemsConsumed: number;
  activeTimeSec: number;
  idleTimeSec: number;
}

export interface MachineUpgradeSlotState {
  itemId: string;
}

export interface MachineDefinition {
  type: MachineType;
  buildingId: string;
  name: string;
  category: MachineCategory;
  description: string;
  footprint: { width: number; height: number };
  inputSlots: number;
  outputSlots: number;
  hasFuelSlot: boolean;
  upgradeSlots: number;
  baseSpeedMultiplier: number;
  baseEfficiency: number;
  powerRequirementWatts: number;
  supportedRecipeIds: string[];
  extractionMode?: 'ore_drill' | 'water_pump' | 'water_pipe' | 'oil_pipe';
  placeholderLocked?: boolean;
  placeholderLockReason?: string;
  defaultSettings: MachineSettings;
}

export interface SerializedMachineState {
  id: string;
  machineType: MachineType;
  buildingId: string;
  tx: number;
  ty: number;
  rotation: RotationDegrees;
  enabled: boolean;
  selectedRecipeId: string | null;
  progressSec: number;
  fuelRemainingSec: number;
  fuelMaxSec: number;
  activeFuelItemId: string | null;
  inputInventory: SerializedInventoryState;
  outputInventory: SerializedInventoryState;
  fuelInventory: SerializedInventoryState;
  upgradeSlots: Array<MachineUpgradeSlotState | null>;
  settings: MachineSettings;
  stats: MachineStats;
}

export interface SerializedDepositState {
  key: string; // `${tx},${ty}`
  tx: number;
  ty: number;
  tileId: number;
  remainingUnits: number;
  maxUnits: number;
}
