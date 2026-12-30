import type { ExplorationEffectModifiers, ExplorationUpgradeId } from '../types/exploration';

export interface TechUpgradeCost {
  itemId: string;
  quantity: number;
}

export interface TechUpgradeDefinition {
  id: ExplorationUpgradeId;
  name: string;
  category: 'excavation' | 'scanning' | 'industrial' | 'survey';
  tier: number;
  starterUnlocked?: boolean;
  description: string;
  effectSummary: string;
  cost: TechUpgradeCost[];
  requires?: ExplorationUpgradeId[];
  effects: Partial<{
    excavationTier: number;
    excavationSpeedBonus: number;
    extraParallelOrders: number;
    scanRadiusTiles: number;
    scanDepthLimitTiles: number;
    detectsOres: boolean;
    detectsHazards: boolean;
    detectsAncientSignals: boolean;
    drillSpeedBonus: number;
    showsStructuralRatings: boolean;
  }>;
}

export const TECH_UPGRADE_DEFINITIONS: Record<ExplorationUpgradeId, TechUpgradeDefinition> = {
  geological_scanner: {
    id: 'geological_scanner',
    name: 'Geological Scanner',
    category: 'scanning',
    tier: 1,
    starterUnlocked: true,
    description: 'Surface-grade acoustic probe that maps rock strata, cavern voids, and shallow mineral signatures.',
    effectSummary: '14-tile scan radius · Reveals terrain & biomes',
    cost: [],
    effects: {
      scanRadiusTiles: 14,
      scanDepthLimitTiles: 140,
      detectsOres: true,
    },
  },
  advanced_mining_tools: {
    id: 'advanced_mining_tools',
    name: 'Advanced Mining Tools',
    category: 'excavation',
    tier: 1,
    description: 'Hardened carbide excavation heads enabling deeper hard-rock orders and faster clearing.',
    effectSummary: 'Tier 2 excavation · +45% order speed · +1 active task',
    cost: [
      { itemId: 'iron_ingot', quantity: 6 },
      { itemId: 'copper_ingot', quantity: 4 },
    ],
    effects: {
      excavationTier: 1,
      excavationSpeedBonus: 0.45,
      extraParallelOrders: 1,
    },
  },
  structural_analysis: {
    id: 'structural_analysis',
    name: 'Structural Analysis',
    category: 'survey',
    tier: 1,
    description: 'Stress-rating overlays showing rock hardness, cavern ceiling depth, and excavation time estimates.',
    effectSummary: 'Unlocks rock ratings & +15% excavation efficiency',
    cost: [
      { itemId: 'stone_brick', quantity: 8 },
      { itemId: 'iron_gear', quantity: 2 },
    ],
    effects: {
      showsStructuralRatings: true,
      excavationSpeedBonus: 0.15,
    },
  },
  deep_survey_equipment: {
    id: 'deep_survey_equipment',
    name: 'Deep Survey Equipment',
    category: 'scanning',
    tier: 2,
    description: 'Long-baseline seismic arrays capable of scanning deep magma chambers and crystal pockets.',
    effectSummary: '26-tile scan radius · Deep strata penetration',
    cost: [
      { itemId: 'copper_wire', quantity: 8 },
      { itemId: 'iron_plate', quantity: 6 },
      { itemId: 'coal', quantity: 6 },
    ],
    requires: ['geological_scanner'],
    effects: {
      scanRadiusTiles: 26,
      scanDepthLimitTiles: 600,
    },
  },
  advanced_drilling: {
    id: 'advanced_drilling',
    name: 'Advanced Drilling',
    category: 'industrial',
    tier: 2,
    description: 'Rotary torque tuning improving both autonomous Mining Drills and coordinated excavation orders.',
    effectSummary: '+30% drill output · +25% excavation · +1 active task',
    cost: [
      { itemId: 'iron_gear', quantity: 6 },
      { itemId: 'reinforced_frame', quantity: 2 },
    ],
    requires: ['advanced_mining_tools'],
    effects: {
      drillSpeedBonus: 0.3,
      excavationSpeedBonus: 0.25,
      extraParallelOrders: 1,
    },
  },
  environmental_sensors: {
    id: 'environmental_sensors',
    name: 'Environmental Sensors',
    category: 'survey',
    tier: 2,
    description: 'Thermal, fluid, and pressure telemetry detecting lava pockets, lakes, and frozen seams through fog.',
    effectSummary: 'Detects fluids, heat hazards & biome boundaries',
    cost: [
      { itemId: 'copper_plate', quantity: 6 },
      { itemId: 'copper_wire', quantity: 6 },
    ],
    requires: ['geological_scanner'],
    effects: {
      detectsHazards: true,
      scanRadiusTiles: 20,
    },
  },
  ancient_signal_detector: {
    id: 'ancient_signal_detector',
    name: 'Ancient Signal Detector',
    category: 'scanning',
    tier: 3,
    description: 'Resonance receiver tuned to buried pre-outpost relics and dormant subterranean ruins.',
    effectSummary: 'Reveals hidden ancient ruins & relic signals',
    cost: [
      { itemId: 'lumina_crystal', quantity: 4 },
      { itemId: 'electrical_component', quantity: 2 },
      { itemId: 'copper_wire', quantity: 8 },
    ],
    requires: ['deep_survey_equipment'],
    effects: {
      detectsAncientSignals: true,
      scanRadiusTiles: 32,
      scanDepthLimitTiles: 900,
    },
  },
};

export const TECH_UPGRADE_ORDER: ExplorationUpgradeId[] = [
  'geological_scanner',
  'advanced_mining_tools',
  'structural_analysis',
  'environmental_sensors',
  'deep_survey_equipment',
  'advanced_drilling',
  'ancient_signal_detector',
];

export function getDefaultUnlockedUpgrades(): ExplorationUpgradeId[] {
  return TECH_UPGRADE_ORDER.filter((id) => Boolean(TECH_UPGRADE_DEFINITIONS[id].starterUnlocked));
}

export function getTechUpgradeDef(id: ExplorationUpgradeId): TechUpgradeDefinition {
  return TECH_UPGRADE_DEFINITIONS[id];
}

export function computeExplorationModifiers(
  unlockedIds: ReadonlySet<ExplorationUpgradeId> | ReadonlyArray<ExplorationUpgradeId>
): ExplorationEffectModifiers {
  const set = unlockedIds instanceof Set ? unlockedIds : new Set(unlockedIds);
  let excavationTier = 0;
  let excavationSpeedBonus = 0;
  let maxParallelOrders = 2;
  let scanRadiusTiles = 10;
  let scanDepthLimitTiles = 120;
  let detectsOres = false;
  let detectsHazards = false;
  let detectsAncientSignals = false;
  let drillSpeedBonus = 0;
  let showsStructuralRatings = false;

  for (const id of TECH_UPGRADE_ORDER) {
    if (!set.has(id)) continue;
    const fx = TECH_UPGRADE_DEFINITIONS[id].effects;
    if (typeof fx.excavationTier === 'number') {
      excavationTier = Math.max(excavationTier, fx.excavationTier);
    }
    excavationSpeedBonus += fx.excavationSpeedBonus ?? 0;
    maxParallelOrders += fx.extraParallelOrders ?? 0;
    if (typeof fx.scanRadiusTiles === 'number') {
      scanRadiusTiles = Math.max(scanRadiusTiles, fx.scanRadiusTiles);
    }
    if (typeof fx.scanDepthLimitTiles === 'number') {
      scanDepthLimitTiles = Math.max(scanDepthLimitTiles, fx.scanDepthLimitTiles);
    }
    if (fx.detectsOres) detectsOres = true;
    if (fx.detectsHazards) detectsHazards = true;
    if (fx.detectsAncientSignals) detectsAncientSignals = true;
    drillSpeedBonus += fx.drillSpeedBonus ?? 0;
    if (fx.showsStructuralRatings) showsStructuralRatings = true;
  }

  return {
    excavationTier,
    excavationSpeedMult: 1 + excavationSpeedBonus,
    maxParallelOrders,
    scanRadiusTiles,
    scanDepthLimitTiles,
    detectsOres,
    detectsHazards,
    detectsAncientSignals,
    drillSpeedMult: 1 + drillSpeedBonus,
    showsStructuralRatings,
  };
}
