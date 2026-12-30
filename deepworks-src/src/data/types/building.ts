import type { MachineType } from './machines';

export type BuildingCategory =
  | 'terrain'
  | 'lighting'
  | 'storage'
  | 'utility'
  | 'machinery'
  | 'logistics'
  | 'power'
  | 'fluids'
  | 'defense'
  | 'research'
  | 'decoration';

export type BuildingSupportRule =
  | 'ground'
  | 'wall_or_ground'
  | 'ceiling_or_wall'
  | 'bridge_gap'
  | 'doorway'
  | 'any_open';

export type RotationDegrees = 0 | 90 | 180 | 270;

export interface BuildingFootprint {
  width: number;
  height: number;
}

export interface BuildingLightSpec {
  radiusPx: number;
  tintHex: number;
  intensity: number;
  flicker?: boolean;
}

export interface BuildingMaterialRequirement {
  itemId: string;
  quantity: number;
}

export interface BuildingPlacementRules {
  footprint: BuildingFootprint;
  rotatable: boolean;
  allowedRotations?: RotationDegrees[];
  support: BuildingSupportRule;
  blocksPlayerCollision: boolean;
  isOneWayPlatform?: boolean;
  isClimbable?: boolean;
  isToggleableDoor?: boolean;
  isSwitch?: boolean;
  storageSlots?: number;
  requiresEmptyContainerToDismantle?: boolean;
  emitsLight?: BuildingLightSpec;
  machineType?: MachineType;
}

export interface BuildingDefinition {
  id: string;
  name: string;
  description: string;
  category: BuildingCategory;
  placementInstructions: string;
  cost: BuildingMaterialRequirement[];
  dismantleRecovery: BuildingMaterialRequirement[];
  colorHex: string;
  accentHex: string;
  rules: BuildingPlacementRules;
  /**
   * Blueprint identifier prepared for Phase 6+ blueprint ghost placement systems.
   */
  blueprintTag: string;
}

export interface PlacedObjectState {
  open?: boolean;
  active?: boolean;
  damaged?: boolean;
  maintenanceNeeded?: boolean;
  note?: string;
}
