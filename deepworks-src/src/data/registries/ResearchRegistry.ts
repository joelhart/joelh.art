import type { DiscoveryKind } from '../types/exploration';
import type {
  MachineUpgradeModuleSpec,
  ResearchMilestoneDefinition,
  ResearchModifiers,
  ResearchTechDefinition,
} from '../types/research';

export const BASE_BLUEPRINT_LIMIT = 8;

export const DISCOVERY_LABELS: Record<DiscoveryKind, string> = {
  outpost_base: 'Abandoned Mining Outpost',
  large_cavern: 'Echoing Limestone Vault',
  underground_lake: 'Still Aquifer Basin',
  crystal_formation: 'Lumina Prism Cluster',
  giant_fungal_grove: 'Amber Spore Terrace',
  lava_chamber: 'Thermal Magma Vent',
  frozen_pocket: 'Hoarfrost Permafrost Shelf',
  abandoned_facility: 'Collapsed Bore Station 4',
  ancient_ruin: 'Sub-Strata Monolith Chamber',
  unusual_formation: 'Basalt Organ Columns',
};

export const LAB_TIER_LABELS: Record<0 | 1 | 2 | 3, string> = {
  0: 'Outpost Field Console',
  1: 'Research Station',
  2: 'Automated Lab',
  3: 'Ancient Analysis Chamber',
};

export const MACHINE_UPGRADE_MODULES: Record<string, MachineUpgradeModuleSpec> = {
  speed_module_mk1: {
    itemId: 'speed_module_mk1',
    name: 'Speed Module Mk1',
    shortLabel: 'SPD1',
    description: '+25% processing speed (+15% power draw).',
    speedBonus: 0.25,
    efficiencyBonus: 0,
    powerDemandDelta: 0.15,
    thermalShield: 0,
    colorHex: '#38bdf8',
  },
  speed_module_mk2: {
    itemId: 'speed_module_mk2',
    name: 'Speed Module Mk2',
    shortLabel: 'SPD2',
    description: '+50% processing speed (+25% power draw).',
    speedBonus: 0.5,
    efficiencyBonus: 0,
    powerDemandDelta: 0.25,
    thermalShield: 0,
    colorHex: '#818cf8',
  },
  efficiency_module_mk1: {
    itemId: 'efficiency_module_mk1',
    name: 'Efficiency Module',
    shortLabel: 'EFF',
    description: '-20% power draw & +15% fuel efficiency.',
    speedBonus: 0,
    efficiencyBonus: 0.15,
    powerDemandDelta: -0.2,
    thermalShield: 0.1,
    colorHex: '#34d399',
  },
  capacity_module_mk1: {
    itemId: 'capacity_module_mk1',
    name: 'Capacity Module',
    shortLabel: 'CAP',
    description: '+25% cycle throughput & +10% efficiency.',
    speedBonus: 0.25,
    efficiencyBonus: 0.1,
    powerDemandDelta: 0.1,
    thermalShield: 0,
    colorHex: '#fbbf24',
  },
  durability_module_mk1: {
    itemId: 'durability_module_mk1',
    name: 'Thermal Shield Module',
    shortLabel: 'THM',
    description: 'Cuts overheating penalty by 50% & +10% efficiency.',
    speedBonus: 0,
    efficiencyBonus: 0.1,
    powerDemandDelta: 0,
    thermalShield: 0.5,
    colorHex: '#fb923c',
  },
  overclock_module_ancient: {
    itemId: 'overclock_module_ancient',
    name: 'Harmonic Overclock Core',
    shortLabel: 'ANC',
    description: '+75% speed, -20% power draw, full thermal immunity.',
    speedBonus: 0.75,
    efficiencyBonus: 0.25,
    powerDemandDelta: -0.2,
    thermalShield: 1.0,
    colorHex: '#c084fc',
  },
};

export function getUpgradeModuleSpec(itemId: string): MachineUpgradeModuleSpec | undefined {
  return MACHINE_UPGRADE_MODULES[itemId];
}

export const RESEARCH_TECH_DEFINITIONS: ResearchTechDefinition[] = [
  // ======================== TIER 1 — PRIMITIVE ========================
  {
    id: 'primitive_basics',
    name: 'Primitive Fieldcraft',
    tier: 1,
    category: 'industrial',
    description: 'Foundational wood, stone, and copper fabrication workflows salvaged from the outpost shelter.',
    unlockSummary: 'Starter tools, Field Bench, Outpost Field Console (Tier 0 Lab)',
    researchTimeSec: 0,
    powerDemandWatts: 0,
    requiresLabTier: 0,
    cost: [],
    prerequisites: [],
    starterUnlocked: true,
    effects: {
      buildings: ['timber_wall', 'stone_wall_block', 'explorer_bench', 'storage_crate', 'research_station'],
    },
  },
  {
    id: 'basic_metallurgy',
    name: 'Basic Metallurgy',
    tier: 1,
    category: 'industrial',
    description: 'Controlled blast smelting and mechanical ore crushing to double raw metal yield from veins.',
    unlockSummary: 'Basic Furnace, Ore Crusher · +10% machine efficiency',
    researchTimeSec: 12,
    powerDemandWatts: 0,
    requiresLabTier: 0,
    cost: [
      { itemId: 'basic_research_pack', quantity: 2 },
      { itemId: 'copper_ingot', quantity: 4 },
    ],
    prerequisites: ['primitive_basics'],
    effects: {
      buildings: ['smelter_furnace', 'ore_crusher'],
      machineEfficiencyBonus: 0.1,
    },
  },
  {
    id: 'field_logistics',
    name: 'Field Logistics',
    tier: 1,
    category: 'logistics',
    description: 'Standardized conveyor belt tracks and industrial storage bins for continuous haulage.',
    unlockSummary: 'Conveyor Belt (Mk1) · +4 Blueprint slots',
    researchTimeSec: 12,
    powerDemandWatts: 0,
    requiresLabTier: 0,
    cost: [
      { itemId: 'basic_research_pack', quantity: 2 },
      { itemId: 'iron_ingot', quantity: 4 },
    ],
    prerequisites: ['primitive_basics'],
    effects: {
      buildings: ['conveyor_belt'],
      blueprintSlotBonus: 4,
    },
  },
  {
    id: 'primitive_surveying',
    name: 'Geological Surveying',
    tier: 1,
    category: 'exploration',
    description: 'Acoustic echo-sounding calibrated for shallow rock strata, ore seams, and cavern voids.',
    unlockSummary: 'Geological Scanner · +15% excavation speed · +2t scan radius',
    researchTimeSec: 10,
    powerDemandWatts: 0,
    requiresLabTier: 0,
    cost: [
      { itemId: 'basic_research_pack', quantity: 2 },
      { itemId: 'stone_brick', quantity: 6 },
    ],
    prerequisites: ['primitive_basics'],
    effects: {
      explorationUpgradeIds: ['geological_scanner'],
      excavationSpeedBonus: 0.15,
      scanRadiusBonus: 2,
    },
  },
  {
    id: 'ventilation_basics',
    name: 'Airflow & Bracing',
    tier: 1,
    category: 'environmental',
    description: 'Simple steel-braced bulkheads and rotary fans that disperse shallow dust and gas.',
    unlockSummary: 'Reinforced Bulkhead Wall, Ventilation Fan · +10% hazard mitigation',
    researchTimeSec: 14,
    powerDemandWatts: 0,
    requiresLabTier: 0,
    cost: [
      { itemId: 'basic_research_pack', quantity: 2 },
      { itemId: 'iron_plate', quantity: 4 },
    ],
    prerequisites: ['primitive_basics'],
    effects: {
      buildings: ['reinforced_wall', 'ventilation_fan'],
      hazardMitigationBonus: 0.1,
    },
  },

  // ======================== TIER 2 — MECHANICAL ========================
  {
    id: 'automated_drilling',
    name: 'Automated Drilling',
    tier: 2,
    category: 'industrial',
    description: 'Carbide rotary rigs and heavy stamping presses replacing manual shaft extraction.',
    unlockSummary: 'Mining Drill, Mechanical Press · +20% drill speed · Tier 2 Excavation',
    researchTimeSec: 20,
    powerDemandWatts: 0,
    requiresLabTier: 1,
    cost: [
      { itemId: 'basic_research_pack', quantity: 4 },
      { itemId: 'mechanical_research_pack', quantity: 2 },
    ],
    prerequisites: ['basic_metallurgy'],
    effects: {
      buildings: ['drill_rig', 'mechanical_press'],
      explorationUpgradeIds: ['advanced_mining_tools'],
      drillSpeedBonus: 0.2,
      excavationTierMin: 1,
    },
  },
  {
    id: 'mechanical_logistics',
    name: 'Mechanical Routing',
    tier: 2,
    category: 'logistics',
    description: 'Express belts, splitters, mergers, and automated loaders to orchestrate multi-line factories.',
    unlockSummary: 'Express Belt (Mk2), Splitter, Merger, Loader, Unloader · +6 Blueprint slots',
    researchTimeSec: 22,
    powerDemandWatts: 0,
    requiresLabTier: 1,
    cost: [
      { itemId: 'basic_research_pack', quantity: 3 },
      { itemId: 'mechanical_research_pack', quantity: 3 },
    ],
    prerequisites: ['field_logistics', 'basic_metallurgy'],
    effects: {
      buildings: ['fast_conveyor_belt', 'belt_splitter', 'belt_merger', 'belt_loader', 'belt_unloader'],
      blueprintSlotBonus: 6,
    },
  },
  {
    id: 'steam_power_systems',
    name: 'Steam Power Systems',
    tier: 2,
    category: 'energy',
    description: 'Pressurized boilers, water extractors, and turbine generators converting aquifer water into steady power.',
    unlockSummary: 'Steam Boiler, Steam Generator, Fluid Pipe, Water Extractor · +10% power gen',
    researchTimeSec: 22,
    powerDemandWatts: 0,
    requiresLabTier: 1,
    cost: [
      { itemId: 'basic_research_pack', quantity: 4 },
      { itemId: 'mechanical_research_pack', quantity: 2 },
    ],
    prerequisites: ['basic_metallurgy'],
    effects: {
      buildings: ['steam_boiler', 'steam_generator', 'fluid_pipe', 'water_extractor'],
      powerGenBonus: 0.1,
    },
  },
  {
    id: 'structural_surveying',
    name: 'Structural Telemetry',
    tier: 2,
    category: 'exploration',
    description: 'Overburden stress sensors revealing rock ratings, ceiling limits, and deep cavern geometry.',
    unlockSummary: 'Structural Analysis · +4t scan radius · +1 parallel order',
    researchTimeSec: 18,
    powerDemandWatts: 0,
    requiresLabTier: 1,
    cost: [
      { itemId: 'basic_research_pack', quantity: 3 },
      { itemId: 'mechanical_research_pack', quantity: 2 },
    ],
    prerequisites: ['primitive_surveying'],
    effects: {
      explorationUpgradeIds: ['structural_analysis'],
      scanRadiusBonus: 4,
      extraParallelOrders: 1,
    },
  },
  {
    id: 'flood_control',
    name: 'Flood Control & Airlocks',
    tier: 2,
    category: 'environmental',
    description: 'Motorized bulkhead doors and high-flow drainage pumps to isolate breached subterranean aquifers.',
    unlockSummary: 'Drainage Pump, Sealed Airlock Door · +15% hazard mitigation',
    researchTimeSec: 20,
    powerDemandWatts: 0,
    requiresLabTier: 1,
    cost: [
      { itemId: 'basic_research_pack', quantity: 3 },
      { itemId: 'mechanical_research_pack', quantity: 2 },
    ],
    prerequisites: ['ventilation_basics'],
    visibility: { anyPrereqUnlocked: true },
    effects: {
      buildings: ['drainage_pump', 'sealed_door'],
      hazardMitigationBonus: 0.15,
    },
  },

  // ======================== TIER 3 — ELECTRICAL ========================
  {
    id: 'electrical_engineering',
    name: 'Electrical Engineering',
    tier: 3,
    category: 'energy',
    description: 'Insulated copper cables, distribution poles, combustion generators, and rechargeable battery banks.',
    unlockSummary: 'Combustion Generator, Cable, Power Pole, Battery Bank · +15% power gen',
    researchTimeSec: 28,
    powerDemandWatts: 20,
    requiresLabTier: 1,
    cost: [
      { itemId: 'mechanical_research_pack', quantity: 4 },
      { itemId: 'electrical_research_pack', quantity: 3 },
    ],
    prerequisites: ['steam_power_systems'],
    effects: {
      buildings: ['basic_generator', 'electrical_cable', 'power_pole', 'battery_unit'],
      powerGenBonus: 0.15,
    },
  },
  {
    id: 'circuit_manufacturing',
    name: 'Circuit Manufacturing',
    tier: 3,
    category: 'industrial',
    description: 'Precision assemblers, electric arc smelting, and plug-in Mk1 upgrade modules for live machinery.',
    unlockSummary: 'Assembler, Industrial Smelter, Speed Mk1 & Efficiency Modules · +15% speed',
    researchTimeSec: 30,
    powerDemandWatts: 25,
    requiresLabTier: 1,
    cost: [
      { itemId: 'mechanical_research_pack', quantity: 4 },
      { itemId: 'electrical_research_pack', quantity: 4 },
    ],
    prerequisites: ['automated_drilling', 'electrical_engineering'],
    effects: {
      buildings: ['assembler_unit', 'industrial_smelter'],
      upgradeModules: ['speed_module_mk1', 'efficiency_module_mk1'],
      machineSpeedBonus: 0.15,
    },
  },
  {
    id: 'automated_sorting',
    name: 'Automated Sorting & Mirroring',
    tier: 3,
    category: 'logistics',
    description: 'Programmable item filter sorters, subterranean belts, and mirrored factory blueprint drafting.',
    unlockSummary: 'Filter Sorter, Underground Belts · Blueprint Mirroring · +8 slots',
    researchTimeSec: 26,
    powerDemandWatts: 15,
    requiresLabTier: 1,
    cost: [
      { itemId: 'mechanical_research_pack', quantity: 3 },
      { itemId: 'electrical_research_pack', quantity: 3 },
    ],
    prerequisites: ['mechanical_logistics', 'electrical_engineering'],
    effects: {
      buildings: ['filter_sorter', 'underground_belt_entry', 'underground_belt_exit'],
      blueprintMirroring: true,
      blueprintSlotBonus: 8,
    },
  },
  {
    id: 'environmental_telemetry',
    name: 'Deep Survey Telemetry',
    tier: 3,
    category: 'exploration',
    description: 'Long-baseline seismic arrays and thermal probes revealing magma, aquifers, and biome seams through fog.',
    unlockSummary: 'Environmental Sensors, Deep Survey Equipment · +6t scan radius',
    researchTimeSec: 24,
    powerDemandWatts: 15,
    requiresLabTier: 1,
    cost: [
      { itemId: 'mechanical_research_pack', quantity: 3 },
      { itemId: 'electrical_research_pack', quantity: 3 },
    ],
    prerequisites: ['structural_surveying', 'electrical_engineering'],
    effects: {
      explorationUpgradeIds: ['environmental_sensors', 'deep_survey_equipment'],
      scanRadiusBonus: 6,
      scanDepthBonus: 120,
    },
  },
  {
    id: 'air_purification',
    name: 'Active Air Purification',
    tier: 3,
    category: 'environmental',
    description: 'Scrubbers, hazard probes, and emergency power breakers protecting deep factory bays automatically.',
    unlockSummary: 'Air Scrubber, Hazard Sensor, Emergency Relay · +20% hazard mitigation',
    researchTimeSec: 26,
    powerDemandWatts: 20,
    requiresLabTier: 1,
    cost: [
      { itemId: 'mechanical_research_pack', quantity: 3 },
      { itemId: 'electrical_research_pack', quantity: 3 },
    ],
    prerequisites: ['flood_control', 'electrical_engineering'],
    effects: {
      buildings: ['air_scrubber', 'hazard_sensor', 'emergency_relay'],
      hazardMitigationBonus: 0.2,
    },
  },
  {
    id: 'circuit_networks',
    name: 'Circuit Logic Networks',
    tier: 3,
    category: 'industrial',
    description: 'No-code logic gates (AND/OR/NOT/XOR) linking hazard sensors, machines, airlocks, and breaker relays.',
    unlockSummary: 'Circuit Logic Relay · Unlocks Automation Circuit Builder (Tier 1)',
    researchTimeSec: 28,
    powerDemandWatts: 20,
    requiresLabTier: 1,
    cost: [
      { itemId: 'electrical_research_pack', quantity: 4 },
      { itemId: 'electrical_component', quantity: 4 },
    ],
    prerequisites: ['circuit_manufacturing', 'air_purification'],
    effects: {
      buildings: ['circuit_relay'],
      circuitAutomationTier: 1,
    },
  },

  // ======================== TIER 4 — INDUSTRIAL ========================
  {
    id: 'chemical_processing',
    name: 'Chemical & Oil Processing',
    tier: 4,
    category: 'industrial',
    description: 'Deep pumpjacks, refineries, chemical reactors, and arc furnaces producing polymers and steel alloys.',
    unlockSummary: 'Oil Pumpjack, Refinery, Chemical Processor, Arc Furnace · +15% efficiency',
    researchTimeSec: 36,
    powerDemandWatts: 40,
    requiresLabTier: 1,
    cost: [
      { itemId: 'electrical_research_pack', quantity: 5 },
      { itemId: 'industrial_research_pack', quantity: 3 },
    ],
    prerequisites: ['circuit_manufacturing'],
    effects: {
      buildings: ['oil_pump', 'refinery', 'chemical_processor', 'advanced_furnace'],
      machineEfficiencyBonus: 0.15,
    },
  },
  {
    id: 'high_voltage_grids',
    name: 'High-Voltage Transmission',
    tier: 4,
    category: 'energy',
    description: 'Long-span substation poles and voltage transformers minimizing transmission loss across caverns.',
    unlockSummary: 'HV Substation Pole, Power Transformer · +20% power gen · -10% demand',
    researchTimeSec: 32,
    powerDemandWatts: 30,
    requiresLabTier: 1,
    cost: [
      { itemId: 'electrical_research_pack', quantity: 4 },
      { itemId: 'industrial_research_pack', quantity: 3 },
    ],
    prerequisites: ['electrical_engineering', 'chemical_processing'],
    effects: {
      buildings: ['hv_power_pole', 'power_transformer'],
      powerGenBonus: 0.2,
      powerDemandReduction: 0.1,
    },
  },
  {
    id: 'geothermal_tapping',
    name: 'Geothermal Energy',
    tier: 4,
    category: 'energy',
    description: 'Harnesses deep subterranean magma vents for continuous fuel-free high-output electricity.',
    unlockSummary: 'Geothermal Generator · +25% power gen (Requires Magma Vent discovery)',
    researchTimeSec: 36,
    powerDemandWatts: 35,
    requiresLabTier: 1,
    cost: [
      { itemId: 'electrical_research_pack', quantity: 4 },
      { itemId: 'industrial_research_pack', quantity: 4 },
      { itemId: 'thermo_core', quantity: 1 },
    ],
    prerequisites: ['high_voltage_grids'],
    requiredDiscoveries: ['lava_chamber'],
    visibility: { anyPrereqUnlocked: true, anyDiscovery: ['lava_chamber'] },
    effects: {
      buildings: ['geothermal_generator'],
      powerGenBonus: 0.25,
    },
  },
  {
    id: 'turbo_logistics',
    name: 'High-Velocity Logistics',
    tier: 4,
    category: 'logistics',
    description: 'Alloy-reinforced turbo conveyor lines, bulk ore bins, and capacity upgrade modules.',
    unlockSummary: 'Turbo Belt (Mk3), Capacity Module · +10 Blueprint slots',
    researchTimeSec: 34,
    powerDemandWatts: 25,
    requiresLabTier: 1,
    cost: [
      { itemId: 'electrical_research_pack', quantity: 4 },
      { itemId: 'industrial_research_pack', quantity: 3 },
    ],
    prerequisites: ['automated_sorting', 'chemical_processing'],
    effects: {
      buildings: ['turbo_conveyor_belt'],
      upgradeModules: ['capacity_module_mk1'],
      blueprintSlotBonus: 10,
    },
  },
  {
    id: 'acoustic_defense',
    name: 'Acoustic Defense & Shielding',
    tier: 4,
    category: 'environmental',
    description: 'Directional sonic deterrents and thermal shielding protecting machinery in hostile deep biomes.',
    unlockSummary: 'Acoustic Deterrent, Thermal Shield Module · +25% hazard mitigation',
    researchTimeSec: 32,
    powerDemandWatts: 25,
    requiresLabTier: 1,
    cost: [
      { itemId: 'electrical_research_pack', quantity: 4 },
      { itemId: 'industrial_research_pack', quantity: 3 },
    ],
    prerequisites: ['air_purification', 'chemical_processing'],
    effects: {
      buildings: ['acoustic_deterrent'],
      upgradeModules: ['durability_module_mk1'],
      hazardMitigationBonus: 0.25,
    },
  },
  {
    id: 'fungal_biochemistry',
    name: 'Fungal Biochemistry',
    tier: 4,
    category: 'exploration',
    description: 'Analyzes subterranean spore colonies to synthesize natural bio-filters and efficient lubricants.',
    unlockSummary: '+15% machine efficiency · +15% hazard mitigation (Requires Spore Terrace)',
    researchTimeSec: 28,
    powerDemandWatts: 20,
    requiresLabTier: 1,
    cost: [
      { itemId: 'electrical_research_pack', quantity: 3 },
      { itemId: 'biolum_spore', quantity: 2 },
    ],
    prerequisites: ['environmental_telemetry'],
    requiredDiscoveries: ['giant_fungal_grove'],
    visibility: { anyPrereqUnlocked: true, anyDiscovery: ['giant_fungal_grove'] },
    effects: {
      machineEfficiencyBonus: 0.15,
      hazardMitigationBonus: 0.15,
    },
  },

  // ======================== TIER 5 — ADVANCED ========================
  {
    id: 'automated_research_labs',
    name: 'Automated Laboratories',
    tier: 5,
    category: 'industrial',
    description: 'Salvaged expedition lab blueprints enable high-speed electric Automated Labs for deep tech research.',
    unlockSummary: 'Automated Lab (Tier 2 Lab, 1.8× speed) · +15% machine speed (Requires Bore Station 4)',
    researchTimeSec: 40,
    powerDemandWatts: 45,
    requiresLabTier: 1,
    cost: [
      { itemId: 'industrial_research_pack', quantity: 5 },
      { itemId: 'advanced_research_pack', quantity: 2 },
    ],
    prerequisites: ['chemical_processing', 'circuit_networks'],
    requiredDiscoveries: ['abandoned_facility'],
    visibility: { anyPrereqUnlocked: true, anyDiscovery: ['abandoned_facility'] },
    effects: {
      buildings: ['automated_lab'],
      machineSpeedBonus: 0.15,
    },
  },
  {
    id: 'industrial_robotics',
    name: 'Industrial Robotics',
    tier: 5,
    category: 'industrial',
    description: 'Multi-arm robotic gantries, CNC fabricators, and Mk2 overclocking modules for massive output.',
    unlockSummary: 'Industrial Assembler, Advanced Fabricator, Speed Mk2 · +25% speed',
    researchTimeSec: 46,
    powerDemandWatts: 60,
    requiresLabTier: 2,
    cost: [
      { itemId: 'industrial_research_pack', quantity: 6 },
      { itemId: 'advanced_research_pack', quantity: 4 },
    ],
    prerequisites: ['automated_research_labs'],
    effects: {
      buildings: ['industrial_assembler', 'fabricator_unit'],
      upgradeModules: ['speed_module_mk2'],
      machineSpeedBonus: 0.25,
    },
  },
  {
    id: 'smart_grid_automation',
    name: 'Smart Grid Coordination',
    tier: 5,
    category: 'energy',
    description: 'Network-wide multi-source logic rules balancing load, throttling idle demand, and shielding surges.',
    unlockSummary: 'Circuit Automation Tier 2 (Dual-Source Gates) · +20% gen · -15% demand',
    researchTimeSec: 44,
    powerDemandWatts: 50,
    requiresLabTier: 2,
    cost: [
      { itemId: 'industrial_research_pack', quantity: 5 },
      { itemId: 'advanced_research_pack', quantity: 4 },
    ],
    prerequisites: ['high_voltage_grids', 'circuit_networks', 'automated_research_labs'],
    effects: {
      circuitAutomationTier: 2,
      powerGenBonus: 0.2,
      powerDemandReduction: 0.15,
    },
  },
  {
    id: 'crystal_resonance',
    name: 'Crystal Resonance Receiver',
    tier: 5,
    category: 'energy',
    description: 'Tunes bioluminescent crystals into long-range ancient signal receivers and resonant power boosters.',
    unlockSummary: 'Ancient Signal Detector · +30% power gen (Requires Lumina Prism Cluster)',
    researchTimeSec: 42,
    powerDemandWatts: 45,
    requiresLabTier: 2,
    cost: [
      { itemId: 'industrial_research_pack', quantity: 4 },
      { itemId: 'advanced_research_pack', quantity: 3 },
      { itemId: 'lumina_crystal', quantity: 6 },
    ],
    prerequisites: ['environmental_telemetry', 'automated_research_labs'],
    requiredDiscoveries: ['crystal_formation'],
    visibility: { anyPrereqUnlocked: true, anyDiscovery: ['crystal_formation'] },
    effects: {
      explorationUpgradeIds: ['ancient_signal_detector'],
      powerGenBonus: 0.3,
      scanRadiusBonus: 8,
    },
  },
  {
    id: 'deep_seismic_array',
    name: 'Deep Seismic Array',
    tier: 5,
    category: 'exploration',
    description: 'Sub-crustal echo tomography mapping the deepest cavern horizons and expanding concurrent excavation.',
    unlockSummary: '+12t scan radius · +250t scan depth · +2 parallel excavation orders',
    researchTimeSec: 40,
    powerDemandWatts: 45,
    requiresLabTier: 2,
    cost: [
      { itemId: 'industrial_research_pack', quantity: 5 },
      { itemId: 'advanced_research_pack', quantity: 3 },
    ],
    prerequisites: ['environmental_telemetry', 'automated_research_labs'],
    effects: {
      scanRadiusBonus: 12,
      scanDepthBonus: 250,
      extraParallelOrders: 2,
      excavationSpeedBonus: 0.25,
    },
  },
  {
    id: 'advanced_blueprints',
    name: 'Automated Blueprint Systems',
    tier: 5,
    category: 'logistics',
    description: 'High-capacity blueprint archives, full mirroring, and synchronized drill fleet calibration.',
    unlockSummary: '+24 Blueprint slots · Blueprint Mirroring · +20% drill speed',
    researchTimeSec: 38,
    powerDemandWatts: 35,
    requiresLabTier: 2,
    cost: [
      { itemId: 'industrial_research_pack', quantity: 5 },
      { itemId: 'advanced_research_pack', quantity: 3 },
    ],
    prerequisites: ['turbo_logistics', 'automated_research_labs'],
    effects: {
      blueprintSlotBonus: 24,
      blueprintMirroring: true,
      drillSpeedBonus: 0.2,
    },
  },

  // ======================== TIER 6 — ANCIENT ========================
  {
    id: 'ancient_metallurgy',
    name: 'Ancient Harmonic Alloys',
    tier: 6,
    category: 'ancient',
    description: 'Decodes pre-outpost monolith metallurgy to build an Ancient Analysis Chamber and Harmonic Overclock Cores.',
    unlockSummary: 'Ancient Analysis Chamber (Tier 3 Lab), Harmonic Overclock Core · +30% speed',
    researchTimeSec: 55,
    powerDemandWatts: 85,
    requiresLabTier: 2,
    cost: [
      { itemId: 'advanced_research_pack', quantity: 5 },
      { itemId: 'ancient_research_artifact', quantity: 2 },
    ],
    prerequisites: ['industrial_robotics', 'crystal_resonance'],
    requiredDiscoveries: ['ancient_ruin'],
    visibility: { anyDiscovery: ['ancient_ruin'] },
    effects: {
      buildings: ['ancient_chamber'],
      upgradeModules: ['overclock_module_ancient'],
      machineSpeedBonus: 0.3,
      machineEfficiencyBonus: 0.25,
    },
  },
  {
    id: 'exotic_energy_cores',
    name: 'Exotic Energy Cores',
    tier: 6,
    category: 'ancient',
    description: 'Stabilizes precursor harmonic resonance into self-sustaining subterranean power relays.',
    unlockSummary: 'Ancient Power Core (420W) · +50% power gen · -25% demand',
    researchTimeSec: 60,
    powerDemandWatts: 95,
    requiresLabTier: 3,
    cost: [
      { itemId: 'advanced_research_pack', quantity: 6 },
      { itemId: 'ancient_research_artifact', quantity: 3 },
    ],
    prerequisites: ['ancient_metallurgy', 'smart_grid_automation'],
    requiredDiscoveries: ['ancient_ruin'],
    visibility: { anyDiscovery: ['ancient_ruin'] },
    effects: {
      buildings: ['ancient_relay'],
      powerGenBonus: 0.5,
      powerDemandReduction: 0.25,
    },
  },
  {
    id: 'precursor_singularity',
    name: 'Subterranean Core Mastery',
    tier: 6,
    category: 'ancient',
    description: 'Complete synthesis of ancient machinery and industrial automation. Endless expansion continues freely.',
    unlockSummary: '+50% drill speed · +40% excavation · +20t scan · +30% hazard shield',
    researchTimeSec: 75,
    powerDemandWatts: 120,
    requiresLabTier: 3,
    cost: [
      { itemId: 'advanced_research_pack', quantity: 8 },
      { itemId: 'ancient_research_artifact', quantity: 4 },
    ],
    prerequisites: ['ancient_metallurgy', 'exotic_energy_cores', 'deep_seismic_array'],
    requiredDiscoveries: ['ancient_ruin'],
    visibility: { anyDiscovery: ['ancient_ruin'] },
    effects: {
      drillSpeedBonus: 0.5,
      excavationSpeedBonus: 0.4,
      scanRadiusBonus: 20,
      hazardMitigationBonus: 0.3,
    },
  },
];

export const RESEARCH_TECH_MAP: ReadonlyMap<string, ResearchTechDefinition> = new Map(
  RESEARCH_TECH_DEFINITIONS.map((t) => [t.id, t])
);

export const BUILDING_REQUIRED_TECH_MAP: ReadonlyMap<string, string> = (() => {
  const m = new Map<string, string>();
  for (const tech of RESEARCH_TECH_DEFINITIONS) {
    if (tech.starterUnlocked) continue;
    for (const bId of tech.effects.buildings ?? []) {
      if (!m.has(bId)) m.set(bId, tech.id);
    }
  }
  return m;
})();

export const RESEARCH_MILESTONES: ResearchMilestoneDefinition[] = [
  {
    id: 'restore_outpost',
    title: 'Restore Mining Operation',
    description: 'Bring at least 3 machines online and operate 1 power generator.',
    category: 'outpost',
  },
  {
    id: 'first_research',
    title: 'Scientific Awakening',
    description: 'Complete your first researched technology beyond starter fieldcraft.',
    category: 'science',
  },
  {
    id: 'self_sustaining_grid',
    title: 'Self-Sustaining Industrial Network',
    description: 'Generate 250W+ total capacity and link 10+ logistics belts or pipes.',
    category: 'industry',
  },
  {
    id: 'reach_deep_strata',
    title: 'Reach the Deep Strata',
    description: 'Discover at least 4 subterranean landmarks including a deep cavern formation.',
    category: 'exploration',
  },
  {
    id: 'biological_survey',
    title: 'Subterranean Biosphere Survey',
    description: 'Scan at least 4 distinct underground creature species into the Field Guide.',
    category: 'exploration',
  },
  {
    id: 'ancient_origins',
    title: 'Origin of Ancient Machinery',
    description: 'Locate the Sub-Strata Monolith Chamber and unlock an Ancient Tier 6 technology.',
    category: 'endgame',
  },
  {
    id: 'core_mastery',
    title: 'Subterranean Core Mastery',
    description: 'Unlock 20+ technologies and complete Subterranean Core Mastery (play continues indefinitely).',
    category: 'endgame',
  },
];

export function getResearchTechDef(id: string): ResearchTechDefinition | undefined {
  return RESEARCH_TECH_MAP.get(id);
}

export function getStarterResearchIds(): string[] {
  return RESEARCH_TECH_DEFINITIONS.filter((t) => Boolean(t.starterUnlocked)).map((t) => t.id);
}

export function computeResearchModifiers(unlockedIds: ReadonlySet<string>): ResearchModifiers {
  let machineSpeedBonus = 0;
  let drillSpeedBonus = 0;
  let machineEfficiencyBonus = 0;
  let powerGenBonus = 0;
  let powerDemandReduction = 0;
  let blueprintSlotBonus = 0;
  let blueprintMirroring = false;
  let circuitAutomationTier = 0;
  let scanRadiusBonus = 0;
  let scanDepthBonus = 0;
  let excavationSpeedBonus = 0;
  let excavationTierMin = 0;
  let extraParallelOrders = 0;
  let hazardMitigationBonus = 0;
  const unlockedModules = new Set<string>();
  const unlockedBuildings = new Set<string>();

  for (const tech of RESEARCH_TECH_DEFINITIONS) {
    if (!unlockedIds.has(tech.id)) continue;
    const fx = tech.effects;
    machineSpeedBonus += fx.machineSpeedBonus ?? 0;
    drillSpeedBonus += fx.drillSpeedBonus ?? 0;
    machineEfficiencyBonus += fx.machineEfficiencyBonus ?? 0;
    powerGenBonus += fx.powerGenBonus ?? 0;
    powerDemandReduction += fx.powerDemandReduction ?? 0;
    blueprintSlotBonus += fx.blueprintSlotBonus ?? 0;
    if (fx.blueprintMirroring) blueprintMirroring = true;
    circuitAutomationTier = Math.max(circuitAutomationTier, fx.circuitAutomationTier ?? 0);
    scanRadiusBonus += fx.scanRadiusBonus ?? 0;
    scanDepthBonus += fx.scanDepthBonus ?? 0;
    excavationSpeedBonus += fx.excavationSpeedBonus ?? 0;
    excavationTierMin = Math.max(excavationTierMin, fx.excavationTierMin ?? 0);
    extraParallelOrders += fx.extraParallelOrders ?? 0;
    hazardMitigationBonus += fx.hazardMitigationBonus ?? 0;
    for (const m of fx.upgradeModules ?? []) unlockedModules.add(m);
    for (const b of fx.buildings ?? []) unlockedBuildings.add(b);
  }

  return {
    machineSpeedMult: 1 + machineSpeedBonus,
    drillSpeedMult: 1 + drillSpeedBonus,
    machineEfficiencyMult: 1 + machineEfficiencyBonus,
    powerGenMult: 1 + powerGenBonus,
    powerDemandMult: Math.max(0.4, 1 - powerDemandReduction),
    maxBlueprints: BASE_BLUEPRINT_LIMIT + blueprintSlotBonus,
    blueprintMirroring,
    circuitAutomationTier,
    scanRadiusBonus,
    scanDepthBonus,
    excavationSpeedBonus,
    excavationTierMin,
    extraParallelOrders,
    hazardMitigationBonus: Math.min(0.85, hazardMitigationBonus),
    unlockedModules: Array.from(unlockedModules),
    unlockedBuildings: Array.from(unlockedBuildings),
  };
}
