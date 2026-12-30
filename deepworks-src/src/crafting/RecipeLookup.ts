import { getAllBuildingDefinitions } from '../data/registries/BuildingRegistry';
import { getItemDef } from '../data/registries/ItemRegistry';
import {
  getMachineDef,
  MACHINE_RECIPES,
} from '../data/registries/MachineRegistry';
import { RECIPE_DEFINITIONS, type RecipeDefinition } from '../data/registries/RecipeRegistry';
import { getTileMiningSpec, TILE_DEFINITIONS } from '../data/registries/TileRegistry';
import type { BuildingDefinition } from '../data/types/building';
import type { ItemDefinition } from '../data/types/items';
import type { MachineRecipeDefinition } from '../data/types/machines';
import { TileId } from '../data/types/world';

export interface RawSourceInfo {
  label: string;
  method: string;
}

export interface ItemProductionLookup {
  item: ItemDefinition;
  handRecipes: RecipeDefinition[];
  machineRecipes: Array<{
    recipe: MachineRecipeDefinition;
    machineName: string;
  }>;
  buildingDefs: BuildingDefinition[];
  rawSources: RawSourceInfo[];
  usedIn: Array<{
    label: string;
    outputItemId: string;
    sourceKind: string;
  }>;
}

/**
 * Resolves every way an item can be obtained or produced (Hand Crafting,
 * Industrial Machines, Direct Construction, and Underground Mining / Pumping),
 * as well as downstream uses across the crafting & factory graph.
 */
export function lookupItemCraftingInfo(itemId: string): ItemProductionLookup {
  const item = getItemDef(itemId);

  const handRecipes = RECIPE_DEFINITIONS.filter((r) => r.output.itemId === itemId);

  const machineRecipes = MACHINE_RECIPES.filter((r) =>
    r.outputs.some((out) => out.itemId === itemId)
  ).map((recipe) => ({
    recipe,
    machineName: getMachineDef(recipe.machineType).name,
  }));

  const buildingDefs = getAllBuildingDefinitions().filter((b) => b.id === itemId);

  const rawSources: RawSourceInfo[] = [];
  if (itemId === 'water_canister') {
    rawSources.push({
      label: 'Subterranean Water Aquifer',
      method: 'Place a Basic Pump within 2 tiles of Subterranean Water',
    });
  } else {
    for (const tile of Object.values(TILE_DEFINITIONS)) {
      if (!tile || tile.id === TileId.Air || tile.id === TileId.Bedrock) continue;
      const spec = getTileMiningSpec(tile.id);
      if (spec.dropResourceKey === itemId) {
        const tierLabel = `Pickaxe Tier ${spec.requiredToolTier + 1}+`;
        const canDrill = tile.category === 'ore' || tile.category === 'crystal';
        rawSources.push({
          label: tile.name,
          method: canDrill
            ? `Mine with ${tierLabel} or extract automatically via Mining Drill`
            : `Excavate underground with ${tierLabel}`,
        });
      }
    }
  }

  const usedIn: ItemProductionLookup['usedIn'] = [];
  for (const r of RECIPE_DEFINITIONS) {
    if (r.ingredients.some((i) => i.itemId === itemId)) {
      usedIn.push({
        label: r.name,
        outputItemId: r.output.itemId,
        sourceKind: 'Hand Craft',
      });
    }
  }
  for (const mr of MACHINE_RECIPES) {
    if (mr.inputs.some((i) => i.itemId === itemId) && mr.outputs.length > 0) {
      usedIn.push({
        label: mr.name,
        outputItemId: mr.outputs[0].itemId,
        sourceKind: getMachineDef(mr.machineType).name,
      });
    }
  }

  return {
    item,
    handRecipes,
    machineRecipes,
    buildingDefs,
    rawSources,
    usedIn,
  };
}
