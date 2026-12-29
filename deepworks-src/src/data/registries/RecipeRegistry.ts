export type CraftingCategory =
  | 'tools'
  | 'equipment'
  | 'materials'
  | 'components'
  | 'storage'
  | 'structures'
  | 'exploration';

export interface RecipeIngredient {
  itemId: string;
  quantity: number;
}

export interface RecipeDefinition {
  id: string;
  name: string;
  category: CraftingCategory;
  ingredients: RecipeIngredient[];
  output: {
    itemId: string;
    quantity: number;
  };
  craftTimeSec: number;
  requiredStation: string | null;
  requiredTech: string | null;
}

export const CRAFTING_CATEGORIES: Array<{ id: CraftingCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'tools', label: 'Tools' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'materials', label: 'Materials' },
  { id: 'components', label: 'Components' },
  { id: 'storage', label: 'Storage' },
  { id: 'structures', label: 'Structures' },
  { id: 'exploration', label: 'Exploration' },
];

export const RECIPE_DEFINITIONS: RecipeDefinition[] = [
  // Exploration & Lighting
  {
    id: 'craft_torch',
    name: 'Mining Torch (×4)',
    category: 'exploration',
    ingredients: [
      { itemId: 'wood', quantity: 1 },
      { itemId: 'coal', quantity: 1 },
    ],
    output: { itemId: 'torch', quantity: 4 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_field_ration',
    name: 'Subterranean Ration',
    category: 'exploration',
    ingredients: [
      { itemId: 'spore_cap', quantity: 2 },
      { itemId: 'fungal_fiber', quantity: 2 },
    ],
    output: { itemId: 'field_ration', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_med_poultice',
    name: 'Lumina Tonic',
    category: 'exploration',
    ingredients: [
      { itemId: 'spore_cap', quantity: 2 },
      { itemId: 'lumina_crystal', quantity: 1 },
    ],
    output: { itemId: 'med_poultice', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },

  // Materials
  {
    id: 'craft_stone_brick',
    name: 'Cut Stone Brick (×4)',
    category: 'materials',
    ingredients: [{ itemId: 'stone', quantity: 4 }],
    output: { itemId: 'stone_brick', quantity: 4 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_copper_ingot',
    name: 'Smelt Copper Ingot (×2)',
    category: 'materials',
    ingredients: [
      { itemId: 'copper_ore', quantity: 3 },
      { itemId: 'coal', quantity: 1 },
    ],
    output: { itemId: 'copper_ingot', quantity: 2 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_iron_ingot',
    name: 'Smelt Iron Ingot (×2)',
    category: 'materials',
    ingredients: [
      { itemId: 'iron_ore', quantity: 3 },
      { itemId: 'coal', quantity: 1 },
    ],
    output: { itemId: 'iron_ingot', quantity: 2 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_charcoal',
    name: 'Timber Charcoal (×2)',
    category: 'materials',
    ingredients: [{ itemId: 'wood', quantity: 2 }],
    output: { itemId: 'coal', quantity: 2 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },

  // Components
  {
    id: 'craft_copper_plate',
    name: 'Copper Plate (×2)',
    category: 'components',
    ingredients: [{ itemId: 'copper_ingot', quantity: 2 }],
    output: { itemId: 'copper_plate', quantity: 2 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_copper_wire',
    name: 'Copper Wire (×3)',
    category: 'components',
    ingredients: [{ itemId: 'copper_ingot', quantity: 1 }],
    output: { itemId: 'copper_wire', quantity: 3 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_iron_gear',
    name: 'Iron Gear (×2)',
    category: 'components',
    ingredients: [{ itemId: 'iron_ingot', quantity: 2 }],
    output: { itemId: 'iron_gear', quantity: 2 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_reinforced_frame',
    name: 'Reinforced Frame',
    category: 'components',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 3 },
      { itemId: 'stone_brick', quantity: 4 },
    ],
    output: { itemId: 'reinforced_frame', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },

  // Storage
  {
    id: 'craft_storage_crate',
    name: 'Storage Crate',
    category: 'storage',
    ingredients: [
      { itemId: 'wood', quantity: 8 },
      { itemId: 'iron_ore', quantity: 2 },
    ],
    output: { itemId: 'storage_crate', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },

  // Tools
  {
    id: 'craft_basic_pickaxe',
    name: 'Miner Pickaxe',
    category: 'tools',
    ingredients: [
      { itemId: 'stone', quantity: 4 },
      { itemId: 'wood', quantity: 3 },
    ],
    output: { itemId: 'basic_pickaxe', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_copper_pickaxe',
    name: 'Reinforced Pickaxe (Tier 2)',
    category: 'tools',
    ingredients: [
      { itemId: 'copper_ingot', quantity: 6 },
      { itemId: 'wood', quantity: 4 },
      { itemId: 'iron_gear', quantity: 2 },
    ],
    output: { itemId: 'copper_pickaxe', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_survey_scanner',
    name: 'Geo Probe',
    category: 'tools',
    ingredients: [
      { itemId: 'copper_ore', quantity: 4 },
      { itemId: 'lumina_crystal', quantity: 1 },
    ],
    output: { itemId: 'survey_scanner', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },

  // Equipment
  {
    id: 'craft_miner_helmet',
    name: 'Lumina Headlamp Helmet',
    category: 'equipment',
    ingredients: [
      { itemId: 'copper_ingot', quantity: 4 },
      { itemId: 'lumina_crystal', quantity: 1 },
      { itemId: 'coal', quantity: 2 },
    ],
    output: { itemId: 'miner_helmet', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_canvas_tunic',
    name: 'Reinforced Coat',
    category: 'equipment',
    ingredients: [
      { itemId: 'fungal_fiber', quantity: 6 },
      { itemId: 'wood', quantity: 3 },
    ],
    output: { itemId: 'canvas_tunic', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_work_boots',
    name: 'Iron-Shod Boots',
    category: 'equipment',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 3 },
      { itemId: 'fungal_fiber', quantity: 4 },
    ],
    output: { itemId: 'work_boots', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_expedition_pack',
    name: 'Expedition Rig Pack (+9 Slots)',
    category: 'equipment',
    ingredients: [
      { itemId: 'fungal_fiber', quantity: 6 },
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'copper_plate', quantity: 2 },
    ],
    output: { itemId: 'expedition_pack', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_lumina_charm',
    name: 'Lumina Resonance Charm',
    category: 'equipment',
    ingredients: [
      { itemId: 'lumina_crystal', quantity: 3 },
      { itemId: 'copper_wire', quantity: 4 },
    ],
    output: { itemId: 'lumina_charm', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },

  // Phase 5 Structures & Industrial Chassis
  {
    id: 'craft_timber_wall',
    name: 'Timber Wall (×4)',
    category: 'structures',
    ingredients: [{ itemId: 'wood', quantity: 4 }],
    output: { itemId: 'timber_wall', quantity: 4 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_stone_wall_block',
    name: 'Masonry Block (×4)',
    category: 'structures',
    ingredients: [{ itemId: 'stone_brick', quantity: 4 }],
    output: { itemId: 'stone_wall_block', quantity: 4 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_timber_platform',
    name: 'Timber Platform (×4)',
    category: 'structures',
    ingredients: [{ itemId: 'wood', quantity: 4 }],
    output: { itemId: 'timber_platform', quantity: 4 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_iron_bridge',
    name: 'Steel Catwalk Bridge',
    category: 'structures',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'stone_brick', quantity: 1 },
    ],
    output: { itemId: 'iron_bridge', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_iron_ladder',
    name: 'Access Ladder (×3)',
    category: 'structures',
    ingredients: [{ itemId: 'iron_ingot', quantity: 2 }],
    output: { itemId: 'iron_ladder', quantity: 3 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_support_pillar',
    name: 'Support Strut',
    category: 'structures',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 1 },
      { itemId: 'wood', quantity: 2 },
    ],
    output: { itemId: 'support_pillar', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_wall_lamp',
    name: 'Copper Wall Lamp (×2)',
    category: 'exploration',
    ingredients: [
      { itemId: 'copper_ingot', quantity: 2 },
      { itemId: 'copper_wire', quantity: 2 },
    ],
    output: { itemId: 'wall_lamp', quantity: 2 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_industrial_floodlight',
    name: 'Industrial Floodlight',
    category: 'exploration',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'copper_wire', quantity: 3 },
      { itemId: 'lumina_crystal', quantity: 1 },
    ],
    output: { itemId: 'industrial_floodlight', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_lumina_lantern',
    name: 'Lumina Crystal Lantern',
    category: 'exploration',
    ingredients: [
      { itemId: 'copper_plate', quantity: 1 },
      { itemId: 'lumina_crystal', quantity: 1 },
    ],
    output: { itemId: 'lumina_lantern', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_industrial_locker',
    name: 'Heavy Iron Locker',
    category: 'storage',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 5 },
      { itemId: 'iron_gear', quantity: 2 },
    ],
    output: { itemId: 'industrial_locker', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_bulk_silo',
    name: 'Ore Supply Bin',
    category: 'storage',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 6 },
      { itemId: 'copper_plate', quantity: 4 },
      { itemId: 'reinforced_frame', quantity: 1 },
    ],
    output: { itemId: 'bulk_silo', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_industrial_door',
    name: 'Blast Door',
    category: 'structures',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 4 },
      { itemId: 'iron_gear', quantity: 1 },
    ],
    output: { itemId: 'industrial_door', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_control_switch',
    name: 'Toggle Switch',
    category: 'structures',
    ingredients: [
      { itemId: 'copper_ingot', quantity: 1 },
      { itemId: 'copper_wire', quantity: 2 },
    ],
    output: { itemId: 'control_switch', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_waystone_sign',
    name: 'Survey Marker Sign',
    category: 'structures',
    ingredients: [{ itemId: 'wood', quantity: 3 }],
    output: { itemId: 'waystone_sign', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_conveyor_belt',
    name: 'Conveyor Track (×2)',
    category: 'structures',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 2 },
      { itemId: 'iron_gear', quantity: 1 },
    ],
    output: { itemId: 'conveyor_belt', quantity: 2 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_drill_rig',
    name: 'Mining Drill Chassis',
    category: 'structures',
    ingredients: [
      { itemId: 'reinforced_frame', quantity: 1 },
      { itemId: 'iron_gear', quantity: 4 },
      { itemId: 'copper_plate', quantity: 2 },
    ],
    output: { itemId: 'drill_rig', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_smelter_furnace',
    name: 'Smelter Furnace',
    category: 'structures',
    ingredients: [
      { itemId: 'stone_brick', quantity: 8 },
      { itemId: 'iron_ingot', quantity: 4 },
    ],
    output: { itemId: 'smelter_furnace', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_ore_crusher',
    name: 'Jaw Crusher',
    category: 'structures',
    ingredients: [
      { itemId: 'iron_ingot', quantity: 4 },
      { itemId: 'iron_gear', quantity: 3 },
    ],
    output: { itemId: 'ore_crusher', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_fluid_pump',
    name: 'Subterranean Pump',
    category: 'structures',
    ingredients: [
      { itemId: 'copper_plate', quantity: 4 },
      { itemId: 'iron_gear', quantity: 2 },
    ],
    output: { itemId: 'fluid_pump', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_steam_generator',
    name: 'Coal Generator',
    category: 'structures',
    ingredients: [
      { itemId: 'reinforced_frame', quantity: 1 },
      { itemId: 'copper_wire', quantity: 6 },
      { itemId: 'iron_ingot', quantity: 4 },
    ],
    output: { itemId: 'steam_generator', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_assembler_unit',
    name: 'Assembler Chassis',
    category: 'structures',
    ingredients: [
      { itemId: 'reinforced_frame', quantity: 2 },
      { itemId: 'iron_gear', quantity: 4 },
      { itemId: 'copper_wire', quantity: 6 },
    ],
    output: { itemId: 'assembler_unit', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_explorer_bench',
    name: 'Expedition Bench',
    category: 'structures',
    ingredients: [
      { itemId: 'wood', quantity: 6 },
      { itemId: 'iron_ore', quantity: 1 },
    ],
    output: { itemId: 'explorer_bench', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
  {
    id: 'craft_supply_barrel',
    name: 'Steel Drum',
    category: 'structures',
    ingredients: [{ itemId: 'iron_ingot', quantity: 2 }],
    output: { itemId: 'supply_barrel', quantity: 1 },
    craftTimeSec: 0,
    requiredStation: null,
    requiredTech: null,
  },
];

export function getRecipeDef(id: string): RecipeDefinition | undefined {
  return RECIPE_DEFINITIONS.find((r) => r.id === id);
}
