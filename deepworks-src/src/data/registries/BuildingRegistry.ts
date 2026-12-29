import type {
  BuildingCategory,
  BuildingDefinition,
  BuildingFootprint,
  RotationDegrees,
} from '../types/building';

export const BUILDING_CATEGORIES: Array<{ id: BuildingCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'storage', label: 'Storage' },
  { id: 'utility', label: 'Utility' },
  { id: 'machinery', label: 'Machinery' },
  { id: 'decoration', label: 'Decor' },
];

export const BUILDING_DEFINITIONS: Record<string, BuildingDefinition> = {
  // === TERRAIN STRUCTURES ===
  timber_wall: {
    id: 'timber_wall',
    name: 'Timber Wall',
    description: 'Sturdy framed timber barrier for shelters, shafts, and enclosures.',
    category: 'terrain',
    placementInstructions: 'Places in any open tile near the explorer.',
    cost: [{ itemId: 'wood', quantity: 2 }],
    dismantleRecovery: [{ itemId: 'wood', quantity: 2 }],
    colorHex: '#7b502f',
    accentHex: '#a87046',
    blueprintTag: 'struct_wall_timber',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: false,
      support: 'any_open',
      blocksPlayerCollision: true,
    },
  },
  stone_wall_block: {
    id: 'stone_wall_block',
    name: 'Masonry Block',
    description: 'Dressed limestone wall & floor block for permanent underground rooms.',
    category: 'terrain',
    placementInstructions: 'Places in any open tile; forms solid walls or floors.',
    cost: [{ itemId: 'stone_brick', quantity: 2 }],
    dismantleRecovery: [{ itemId: 'stone_brick', quantity: 2 }],
    colorHex: '#64748b',
    accentHex: '#cbd5e1',
    blueprintTag: 'struct_wall_masonry',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: false,
      support: 'any_open',
      blocksPlayerCollision: true,
    },
  },
  timber_platform: {
    id: 'timber_platform',
    name: 'Timber Platform',
    description: 'One-way walkway platform. Stand on top, jump up through, or hold Down to drop.',
    category: 'terrain',
    placementInstructions: 'Requires solid rock or another platform adjacent horizontally.',
    cost: [{ itemId: 'wood', quantity: 2 }],
    dismantleRecovery: [{ itemId: 'wood', quantity: 2 }],
    colorHex: '#8c5a32',
    accentHex: '#d97706',
    blueprintTag: 'struct_platform_timber',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: false,
      support: 'bridge_gap',
      blocksPlayerCollision: false,
      isOneWayPlatform: true,
    },
  },
  iron_bridge: {
    id: 'iron_bridge',
    name: 'Steel Catwalk Bridge',
    description: 'Wide riveted industrial catwalk spanning chasms; rotates to vertical scaffolding.',
    category: 'terrain',
    placementInstructions: 'Span across gaps from solid walls or adjacent platforms. Press R to rotate.',
    cost: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'stone_brick', quantity: 1 },
    ],
    dismantleRecovery: [{ itemId: 'iron_ingot', quantity: 2 }],
    colorHex: '#475569',
    accentHex: '#94a3b8',
    blueprintTag: 'struct_bridge_steel',
    rules: {
      footprint: { width: 2, height: 1 },
      rotatable: true,
      allowedRotations: [0, 90, 180, 270],
      support: 'bridge_gap',
      blocksPlayerCollision: false,
      isOneWayPlatform: true,
    },
  },
  iron_ladder: {
    id: 'iron_ladder',
    name: 'Access Ladder',
    description: 'Climbable steel rung ladder for vertical shafts. Hold Up/Down or Jump to climb.',
    category: 'terrain',
    placementInstructions: 'Mounts onto backwalls, solid blocks, or stacks vertically on ladders.',
    cost: [{ itemId: 'iron_ingot', quantity: 1 }],
    dismantleRecovery: [{ itemId: 'iron_ingot', quantity: 1 }],
    colorHex: '#64748b',
    accentHex: '#f59e0b',
    blueprintTag: 'struct_ladder_iron',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: false,
      support: 'wall_or_ground',
      blocksPlayerCollision: false,
      isClimbable: true,
    },
  },
  support_pillar: {
    id: 'support_pillar',
    name: 'Support Strut',
    description: '2-tile tall structural steel column framing shafts and factory bays without blocking.',
    category: 'terrain',
    placementInstructions: 'Requires solid ground beneath.',
    cost: [
      { itemId: 'iron_ingot', quantity: 1 },
      { itemId: 'wood', quantity: 2 },
    ],
    dismantleRecovery: [{ itemId: 'wood', quantity: 2 }],
    colorHex: '#334155',
    accentHex: '#f59e0b',
    blueprintTag: 'struct_pillar_steel',
    rules: {
      footprint: { width: 1, height: 2 },
      rotatable: false,
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },

  // === LIGHTING ===
  torch: {
    id: 'torch',
    name: 'Mining Torch',
    description: 'Classic coal-soaked timber torch emitting warm flickering light in dark caverns.',
    category: 'lighting',
    placementInstructions: 'Attach to floors, cavern walls, or natural backwalls.',
    cost: [
      { itemId: 'wood', quantity: 1 },
      { itemId: 'coal', quantity: 1 },
    ],
    dismantleRecovery: [{ itemId: 'torch', quantity: 1 }],
    colorHex: '#7c4d2b',
    accentHex: '#fbbf24',
    blueprintTag: 'light_torch',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: true,
      allowedRotations: [0, 90, 180, 270],
      support: 'wall_or_ground',
      blocksPlayerCollision: false,
      emitsLight: { radiusPx: 145, tintHex: 0xfbbf24, intensity: 0.78, flicker: true },
    },
  },
  wall_lamp: {
    id: 'wall_lamp',
    name: 'Copper Wall Lamp',
    description: 'Focused brass-and-copper caged cavern lamp providing steady illumination.',
    category: 'lighting',
    placementInstructions: 'Mount on floors, ceilings, or walls. Rotate with R.',
    cost: [
      { itemId: 'copper_ingot', quantity: 2 },
      { itemId: 'copper_wire', quantity: 2 },
    ],
    dismantleRecovery: [{ itemId: 'copper_ingot', quantity: 2 }],
    colorHex: '#b45328',
    accentHex: '#fef08a',
    blueprintTag: 'light_wall_lamp',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: true,
      allowedRotations: [0, 90, 180, 270],
      support: 'wall_or_ground',
      blocksPlayerCollision: false,
      emitsLight: { radiusPx: 195, tintHex: 0xfde68a, intensity: 0.9, flicker: false },
    },
  },
  industrial_floodlight: {
    id: 'industrial_floodlight',
    name: 'Industrial Floodlight',
    description: 'High-output subterranean halogen lamp built for excavation sites and factory halls.',
    category: 'lighting',
    placementInstructions: 'Attach to ceilings or walls; rotate housing toward work zone.',
    cost: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'copper_wire', quantity: 3 },
      { itemId: 'lumina_crystal', quantity: 1 },
    ],
    dismantleRecovery: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'lumina_crystal', quantity: 1 },
    ],
    colorHex: '#475569',
    accentHex: '#e0f2fe',
    blueprintTag: 'light_floodlight',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: true,
      allowedRotations: [0, 90, 180, 270],
      support: 'ceiling_or_wall',
      blocksPlayerCollision: false,
      emitsLight: { radiusPx: 260, tintHex: 0xe0f2fe, intensity: 0.95, flicker: false },
    },
  },
  lumina_lantern: {
    id: 'lumina_lantern',
    name: 'Lumina Crystal Lantern',
    description: 'Refined cyan resonance lantern shedding cool light across underground bases.',
    category: 'lighting',
    placementInstructions: 'Mount on ceilings, floors, or backwalls.',
    cost: [
      { itemId: 'copper_plate', quantity: 1 },
      { itemId: 'lumina_crystal', quantity: 1 },
    ],
    dismantleRecovery: [{ itemId: 'lumina_crystal', quantity: 1 }],
    colorHex: '#0891b2',
    accentHex: '#67e8f9',
    blueprintTag: 'light_lumina_lantern',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: false,
      support: 'wall_or_ground',
      blocksPlayerCollision: false,
      emitsLight: { radiusPx: 185, tintHex: 0x67e8f9, intensity: 0.85, flicker: false },
    },
  },

  // === STORAGE ===
  storage_crate: {
    id: 'storage_crate',
    name: 'Storage Crate',
    description: '20-slot wooden & iron chest retaining contents permanently across chunks & saves.',
    category: 'storage',
    placementInstructions: 'Requires 1×1 solid ground beneath. Must be empty to dismantle.',
    cost: [
      { itemId: 'wood', quantity: 8 },
      { itemId: 'iron_ore', quantity: 2 },
    ],
    dismantleRecovery: [
      { itemId: 'wood', quantity: 6 },
      { itemId: 'iron_ore', quantity: 2 },
    ],
    colorHex: '#855836',
    accentHex: '#f59e0b',
    blueprintTag: 'storage_crate_basic',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: false,
      support: 'ground',
      blocksPlayerCollision: false,
      storageSlots: 20,
      requiresEmptyContainerToDismantle: true,
    },
  },
  industrial_locker: {
    id: 'industrial_locker',
    name: 'Heavy Iron Locker',
    description: 'Tall 32-slot steel supply locker for tools, components, and outpost spares.',
    category: 'storage',
    placementInstructions: 'Requires 1×2 vertical clearance on solid ground. Empty before dismantling.',
    cost: [
      { itemId: 'iron_ingot', quantity: 5 },
      { itemId: 'iron_gear', quantity: 2 },
    ],
    dismantleRecovery: [{ itemId: 'iron_ingot', quantity: 4 }],
    colorHex: '#475569',
    accentHex: '#cbd5e1',
    blueprintTag: 'storage_locker_tall',
    rules: {
      footprint: { width: 1, height: 2 },
      rotatable: true,
      allowedRotations: [0, 180],
      support: 'ground',
      blocksPlayerCollision: false,
      storageSlots: 32,
      requiresEmptyContainerToDismantle: true,
    },
  },
  bulk_silo: {
    id: 'bulk_silo',
    name: 'Ore Supply Bin',
    description: 'Wide 40-slot industrial hopper bin prepared for Phase 6+ conveyor feeding.',
    category: 'storage',
    placementInstructions: 'Requires 2×1 solid ground support. Empty before dismantling.',
    cost: [
      { itemId: 'iron_ingot', quantity: 6 },
      { itemId: 'copper_plate', quantity: 4 },
      { itemId: 'reinforced_frame', quantity: 1 },
    ],
    dismantleRecovery: [
      { itemId: 'iron_ingot', quantity: 5 },
      { itemId: 'reinforced_frame', quantity: 1 },
    ],
    colorHex: '#334155',
    accentHex: '#f59e0b',
    blueprintTag: 'storage_bulk_bin',
    rules: {
      footprint: { width: 2, height: 1 },
      rotatable: false,
      support: 'ground',
      blocksPlayerCollision: false,
      storageSlots: 40,
      requiresEmptyContainerToDismantle: true,
    },
  },

  // === UTILITY ===
  industrial_door: {
    id: 'industrial_door',
    name: 'Blast Door',
    description: '2-tile tall reinforced airlock door. Press E or tap Use to toggle Open / Closed.',
    category: 'utility',
    placementInstructions: 'Requires 1×2 doorway clearance on solid floor.',
    cost: [
      { itemId: 'iron_ingot', quantity: 4 },
      { itemId: 'iron_gear', quantity: 1 },
    ],
    dismantleRecovery: [{ itemId: 'iron_ingot', quantity: 3 }],
    colorHex: '#475569',
    accentHex: '#38bdf8',
    blueprintTag: 'util_blast_door',
    rules: {
      footprint: { width: 1, height: 2 },
      rotatable: false,
      support: 'doorway',
      blocksPlayerCollision: true,
      isToggleableDoor: true,
    },
  },
  control_switch: {
    id: 'control_switch',
    name: 'Toggle Switch',
    description: 'Industrial wall lever ready for mechanism & future power circuit control.',
    category: 'utility',
    placementInstructions: 'Mount on floors or walls. Interact with E to flip state.',
    cost: [
      { itemId: 'copper_ingot', quantity: 1 },
      { itemId: 'copper_wire', quantity: 2 },
    ],
    dismantleRecovery: [{ itemId: 'copper_ingot', quantity: 1 }],
    colorHex: '#334155',
    accentHex: '#10b981',
    blueprintTag: 'util_switch_lever',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: true,
      allowedRotations: [0, 90, 180, 270],
      support: 'wall_or_ground',
      blocksPlayerCollision: false,
      isSwitch: true,
    },
  },
  waystone_sign: {
    id: 'waystone_sign',
    name: 'Survey Marker Sign',
    description: 'Stamped steel placard marking shafts, tunnels, and cavern sectors.',
    category: 'decoration',
    placementInstructions: 'Requires solid ground beneath.',
    cost: [{ itemId: 'wood', quantity: 3 }],
    dismantleRecovery: [{ itemId: 'wood', quantity: 2 }],
    colorHex: '#7b502f',
    accentHex: '#e2e8f0',
    blueprintTag: 'decor_sign_marker',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: true,
      allowedRotations: [0, 180],
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },

  // === MACHINERY PLACEHOLDERS (PHASE 6 READY) ===
  drill_rig: {
    id: 'drill_rig',
    name: 'Mining Drill Chassis',
    description: '2×2 automated borehole chassis (Phase 6 automation ready). Rotates drill direction.',
    category: 'machinery',
    placementInstructions: 'Requires 2×2 clear space & solid ground beneath. Rotate with R.',
    cost: [
      { itemId: 'reinforced_frame', quantity: 1 },
      { itemId: 'iron_gear', quantity: 4 },
      { itemId: 'copper_plate', quantity: 2 },
    ],
    dismantleRecovery: [
      { itemId: 'reinforced_frame', quantity: 1 },
      { itemId: 'iron_gear', quantity: 3 },
    ],
    colorHex: '#b45309',
    accentHex: '#fbbf24',
    blueprintTag: 'mach_drill_rig',
    rules: {
      footprint: { width: 2, height: 2 },
      rotatable: true,
      allowedRotations: [0, 90, 180, 270],
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },
  smelter_furnace: {
    id: 'smelter_furnace',
    name: 'Smelter Furnace',
    description: '2×2 insulated brick-and-iron blast furnace ready for Phase 6 smelting lines.',
    category: 'machinery',
    placementInstructions: 'Requires 2×2 clear footprint on solid ground.',
    cost: [
      { itemId: 'stone_brick', quantity: 8 },
      { itemId: 'iron_ingot', quantity: 4 },
    ],
    dismantleRecovery: [
      { itemId: 'stone_brick', quantity: 6 },
      { itemId: 'iron_ingot', quantity: 3 },
    ],
    colorHex: '#434b5c',
    accentHex: '#f97316',
    blueprintTag: 'mach_smelter_furnace',
    rules: {
      footprint: { width: 2, height: 2 },
      rotatable: true,
      allowedRotations: [0, 180],
      support: 'ground',
      blocksPlayerCollision: false,
      emitsLight: { radiusPx: 110, tintHex: 0xf97316, intensity: 0.55, flicker: true },
    },
  },
  ore_crusher: {
    id: 'ore_crusher',
    name: 'Jaw Crusher',
    description: '2×1 geared pulverizer frame for coarse ore reduction.',
    category: 'machinery',
    placementInstructions: 'Requires 2×1 clear space on solid floor.',
    cost: [
      { itemId: 'iron_ingot', quantity: 4 },
      { itemId: 'iron_gear', quantity: 3 },
    ],
    dismantleRecovery: [
      { itemId: 'iron_ingot', quantity: 3 },
      { itemId: 'iron_gear', quantity: 2 },
    ],
    colorHex: '#475569',
    accentHex: '#cbd5e1',
    blueprintTag: 'mach_ore_crusher',
    rules: {
      footprint: { width: 2, height: 1 },
      rotatable: true,
      allowedRotations: [0, 90, 180, 270],
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },
  fluid_pump: {
    id: 'fluid_pump',
    name: 'Subterranean Pump',
    description: '1×2 vertical fluid intake pump prepared for future piping.',
    category: 'machinery',
    placementInstructions: 'Requires 1×2 clear vertical footprint on solid ground.',
    cost: [
      { itemId: 'copper_plate', quantity: 4 },
      { itemId: 'iron_gear', quantity: 2 },
    ],
    dismantleRecovery: [{ itemId: 'copper_plate', quantity: 3 }],
    colorHex: '#0369a1',
    accentHex: '#7dd3fc',
    blueprintTag: 'mach_fluid_pump',
    rules: {
      footprint: { width: 1, height: 2 },
      rotatable: true,
      allowedRotations: [0, 180],
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },
  steam_generator: {
    id: 'steam_generator',
    name: 'Coal Generator',
    description: '2×2 boiler-turbine housing prepared for Phase 6 electrical grids.',
    category: 'machinery',
    placementInstructions: 'Requires 2×2 solid ground clearance.',
    cost: [
      { itemId: 'reinforced_frame', quantity: 1 },
      { itemId: 'copper_wire', quantity: 6 },
      { itemId: 'iron_ingot', quantity: 4 },
    ],
    dismantleRecovery: [
      { itemId: 'reinforced_frame', quantity: 1 },
      { itemId: 'iron_ingot', quantity: 3 },
    ],
    colorHex: '#334155',
    accentHex: '#fbbf24',
    blueprintTag: 'mach_steam_generator',
    rules: {
      footprint: { width: 2, height: 2 },
      rotatable: true,
      allowedRotations: [0, 180],
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },
  assembler_unit: {
    id: 'assembler_unit',
    name: 'Assembler Chassis',
    description: '3×2 automated fabrication gantry frame for multi-tile factory assembly.',
    category: 'machinery',
    placementInstructions: 'Requires 3×2 clear bay & solid ground beneath all base tiles.',
    cost: [
      { itemId: 'reinforced_frame', quantity: 2 },
      { itemId: 'iron_gear', quantity: 4 },
      { itemId: 'copper_wire', quantity: 6 },
    ],
    dismantleRecovery: [
      { itemId: 'reinforced_frame', quantity: 1 },
      { itemId: 'iron_gear', quantity: 3 },
    ],
    colorHex: '#1e293b',
    accentHex: '#38bdf8',
    blueprintTag: 'mach_assembler_3x2',
    rules: {
      footprint: { width: 3, height: 2 },
      rotatable: true,
      allowedRotations: [0, 180],
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },
  conveyor_belt: {
    id: 'conveyor_belt',
    name: 'Conveyor Track',
    description: '1×1 directional roller track prepared for Phase 6 item logistics. Rotate with R.',
    category: 'machinery',
    placementInstructions: 'Requires solid ground or platform below. Press R to reverse direction.',
    cost: [
      { itemId: 'iron_ingot', quantity: 1 },
      { itemId: 'iron_gear', quantity: 1 },
    ],
    dismantleRecovery: [{ itemId: 'iron_ingot', quantity: 1 }],
    colorHex: '#475569',
    accentHex: '#f59e0b',
    blueprintTag: 'mach_conveyor_track',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: true,
      allowedRotations: [0, 90, 180, 270],
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },

  // === DECORATIONS ===
  explorer_bench: {
    id: 'explorer_bench',
    name: 'Expedition Bench',
    description: '2×1 sturdy oak-and-iron workbench furnishing outpost camps.',
    category: 'decoration',
    placementInstructions: 'Requires 2×1 solid floor beneath.',
    cost: [
      { itemId: 'wood', quantity: 6 },
      { itemId: 'iron_ore', quantity: 1 },
    ],
    dismantleRecovery: [{ itemId: 'wood', quantity: 5 }],
    colorHex: '#7b502f',
    accentHex: '#cbd5e1',
    blueprintTag: 'decor_bench_oak',
    rules: {
      footprint: { width: 2, height: 1 },
      rotatable: true,
      allowedRotations: [0, 180],
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },
  supply_barrel: {
    id: 'supply_barrel',
    name: 'Steel Drum',
    description: 'Ribbed steel storage drum decorating industrial bays and outposts.',
    category: 'decoration',
    placementInstructions: 'Requires 1×1 solid ground beneath.',
    cost: [{ itemId: 'iron_ingot', quantity: 2 }],
    dismantleRecovery: [{ itemId: 'iron_ingot', quantity: 2 }],
    colorHex: '#334155',
    accentHex: '#ea580c',
    blueprintTag: 'decor_steel_drum',
    rules: {
      footprint: { width: 1, height: 1 },
      rotatable: false,
      support: 'ground',
      blocksPlayerCollision: false,
    },
  },
};

export function getBuildingDef(id: string): BuildingDefinition | undefined {
  return BUILDING_DEFINITIONS[id];
}

export function getAllBuildingDefinitions(): BuildingDefinition[] {
  return Object.values(BUILDING_DEFINITIONS);
}

/**
 * Computes effective tile footprint width/height after applying quarter-turn rotation.
 */
export function getRotatedFootprint(
  def: BuildingDefinition,
  rotation: RotationDegrees
): BuildingFootprint {
  const swap = rotation === 90 || rotation === 270;
  return swap
    ? { width: def.rules.footprint.height, height: def.rules.footprint.width }
    : { width: def.rules.footprint.width, height: def.rules.footprint.height };
}

export function getNextRotation(
  def: BuildingDefinition,
  current: RotationDegrees
): RotationDegrees {
  if (!def.rules.rotatable) return 0;
  const allowed = def.rules.allowedRotations ?? [0, 90, 180, 270];
  const idx = allowed.indexOf(current);
  return allowed[(idx + 1) % allowed.length];
}
