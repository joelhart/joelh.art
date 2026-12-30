import type { DiscoveryKind, ExplorationUpgradeId } from './exploration';

export type ResearchTier = 1 | 2 | 3 | 4 | 5 | 6;

export const RESEARCH_TIER_NAMES: Record<ResearchTier, string> = {
  1: 'Primitive',
  2: 'Mechanical',
  3: 'Electrical',
  4: 'Industrial',
  5: 'Advanced',
  6: 'Ancient',
};

export type ResearchCategory =
  | 'industrial'
  | 'logistics'
  | 'energy'
  | 'exploration'
  | 'environmental'
  | 'ancient';

export const RESEARCH_CATEGORIES: Array<{ id: ResearchCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'industrial', label: 'Industrial' },
  { id: 'logistics', label: 'Logistics' },
  { id: 'energy', label: 'Energy' },
  { id: 'exploration', label: 'Exploration' },
  { id: 'environmental', label: 'Environmental' },
  { id: 'ancient', label: 'Ancient' },
];

export interface ResearchCostItem {
  itemId: string;
  quantity: number;
}

export interface ResearchUnlockEffect {
  buildings?: string[];
  recipes?: string[];
  upgradeModules?: string[];
  explorationUpgradeIds?: ExplorationUpgradeId[];
  machineSpeedBonus?: number;
  drillSpeedBonus?: number;
  machineEfficiencyBonus?: number;
  powerGenBonus?: number;
  powerDemandReduction?: number;
  blueprintSlotBonus?: number;
  blueprintMirroring?: boolean;
  circuitAutomationTier?: number;
  scanRadiusBonus?: number;
  scanDepthBonus?: number;
  excavationSpeedBonus?: number;
  excavationTierMin?: number;
  extraParallelOrders?: number;
  hazardMitigationBonus?: number;
}

export interface ResearchVisibilityRule {
  /** Reveal once at least one prerequisite is unlocked. */
  anyPrereqUnlocked?: boolean;
  /** Reveal once any listed discovery landmark is found. */
  anyDiscovery?: DiscoveryKind[];
}

export interface ResearchTechDefinition {
  id: string;
  name: string;
  tier: ResearchTier;
  category: ResearchCategory;
  description: string;
  unlockSummary: string;
  researchTimeSec: number;
  powerDemandWatts: number;
  /** 0 = Outpost Field Console, 1 = Research Station, 2 = Automated Lab, 3 = Ancient Analysis Chamber */
  requiresLabTier: 0 | 1 | 2 | 3;
  cost: ResearchCostItem[];
  prerequisites: string[];
  requiredDiscoveries?: DiscoveryKind[];
  visibility?: ResearchVisibilityRule;
  starterUnlocked?: boolean;
  effects: ResearchUnlockEffect;
}

export interface ResearchQueueEntry {
  techId: string;
  progressSec: number;
  totalSec: number;
  materialsPaid: boolean;
}

export interface ResearchHistoryEntry {
  techId: string;
  completedAtTick: number;
  completedAtMs: number;
}

export interface ResearchNotification {
  id: string;
  techId: string;
  title: string;
  summary: string;
  read: boolean;
}

export type CircuitGateMode = 'AND' | 'OR' | 'NOT' | 'XOR';
export type CircuitOperator = '>' | '<' | '=';
export type CircuitAction =
  | 'enable_machine'
  | 'disable_machine'
  | 'seal_door'
  | 'open_door'
  | 'trip_relay'
  | 'arm_relay';

export interface CircuitRule {
  id: string;
  name: string;
  enabled: boolean;
  sourceObjectId: string;
  targetObjectId: string;
  metric: 'gas_ppm' | 'temp_c' | 'water_pct' | 'creature_near' | 'machine_output_count' | 'machine_working';
  operator: CircuitOperator;
  threshold: number;
  gateMode: CircuitGateMode;
  secondarySourceId?: string;
  action: CircuitAction;
  lastResult?: boolean;
}

export interface ResearchMilestoneDefinition {
  id: string;
  title: string;
  description: string;
  category: 'outpost' | 'industry' | 'exploration' | 'science' | 'endgame';
}

export interface ResearchMilestoneStatus {
  def: ResearchMilestoneDefinition;
  achieved: boolean;
  progress: number; // 0..1
  progressLabel: string;
}

export interface ResearchModifiers {
  machineSpeedMult: number;
  drillSpeedMult: number;
  machineEfficiencyMult: number;
  powerGenMult: number;
  powerDemandMult: number;
  maxBlueprints: number;
  blueprintMirroring: boolean;
  circuitAutomationTier: number;
  scanRadiusBonus: number;
  scanDepthBonus: number;
  excavationSpeedBonus: number;
  excavationTierMin: number;
  extraParallelOrders: number;
  hazardMitigationBonus: number;
  unlockedModules: string[];
  unlockedBuildings: string[];
}

export interface MachineUpgradeModuleSpec {
  itemId: string;
  name: string;
  shortLabel: string;
  description: string;
  speedBonus: number; // e.g. 0.25 = +25%
  efficiencyBonus: number; // fuel efficiency / yield speed factor
  powerDemandDelta: number; // e.g. 0.15 = +15%, -0.20 = -20%
  thermalShield: number; // 0..1 reduction in overheating penalty
  colorHex: string;
}

export interface SerializedResearchState {
  unlockedTechIds: string[];
  queue: ResearchQueueEntry[];
  history: ResearchHistoryEntry[];
  achievedMilestoneIds: string[];
  circuitRules: CircuitRule[];
  notifications: ResearchNotification[];
}
