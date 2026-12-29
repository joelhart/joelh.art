export interface ToolDefinition {
  id: string;
  name: string;
  tier: number;
  miningPower: number;
  rangeTiles: number;
  description: string;
}

export const TOOL_DEFINITIONS: Record<string, ToolDefinition> = {
  basic_pickaxe: {
    id: 'basic_pickaxe',
    name: 'Miner Pickaxe',
    tier: 0,
    miningPower: 1.0,
    rangeTiles: 5.2,
    description: 'Standard iron-headed expedition pickaxe for soil, stone, and basic ore seams.',
  },
  copper_pickaxe: {
    id: 'copper_pickaxe',
    name: 'Reinforced Pickaxe',
    tier: 1,
    miningPower: 1.45,
    rangeTiles: 5.6,
    description: 'Tier 2 copper-braced pickaxe. Faster excavation and breaks Obsidian, Titanium, and Abyssal cores.',
  },
  survey_scanner: {
    id: 'survey_scanner',
    name: 'Geo Probe',
    tier: 0,
    miningPower: 0,
    rangeTiles: 8.0,
    description: 'Inspects rock strata, biomes, and mineral veins without disturbing terrain.',
  },
};

export function getToolDef(id: string): ToolDefinition {
  return TOOL_DEFINITIONS[id] ?? TOOL_DEFINITIONS.basic_pickaxe;
}
