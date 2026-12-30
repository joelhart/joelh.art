import { getItemDef } from '../data/registries/ItemRegistry';
import { getRecipeDef, type RecipeDefinition } from '../data/registries/RecipeRegistry';
import { InventoryContainer } from '../inventory/InventoryContainer';

export interface IngredientCheckStatus {
  itemId: string;
  itemName: string;
  required: number;
  available: number;
  satisfied: boolean;
}

export interface RecipeEvaluation {
  recipe: RecipeDefinition;
  craftable: boolean;
  maxCraftable: number;
  stationMet: boolean;
  techMet: boolean;
  hasSpaceForOne: boolean;
  ingredients: IngredientCheckStatus[];
  blockedReason: string | null;
}

export interface CraftExecutionResult {
  ok: boolean;
  craftedQuantity: number;
  reason?: string;
}

export interface CraftingContext {
  nearbyStations?: ReadonlySet<string>;
  unlockedTechs?: ReadonlySet<string>;
  unlimitedResources?: boolean;
}

/**
 * Pure, stateless data-driven crafting engine shared by player hand-crafting UI
 * and future automated workstations. Guarantees atomic ingredient consumption
 * and full output overflow protection.
 */
export class CraftingEngine {
  static evaluateRecipe(
    recipe: RecipeDefinition,
    inventory: InventoryContainer,
    context: CraftingContext = {}
  ): RecipeEvaluation {
    const stationMet =
      !recipe.requiredStation || Boolean(context.nearbyStations?.has(recipe.requiredStation));
    const techMet = !recipe.requiredTech || Boolean(context.unlockedTechs?.has(recipe.requiredTech));

    const unlimited = Boolean(context.unlimitedResources);

    let maxByIngredients = unlimited ? 99 : Infinity;
    const ingredients: IngredientCheckStatus[] = recipe.ingredients.map((ing) => {
      const available = inventory.countItem(ing.itemId);
      const def = getItemDef(ing.itemId);
      if (!unlimited) {
        const sets = ing.quantity > 0 ? Math.floor(available / ing.quantity) : Infinity;
        maxByIngredients = Math.min(maxByIngredients, sets);
      }
      return {
        itemId: ing.itemId,
        itemName: def.name,
        required: ing.quantity,
        available,
        satisfied: unlimited || available >= ing.quantity,
      };
    });

    if (!Number.isFinite(maxByIngredients)) {
      maxByIngredients = 0;
    }

    const hasSpaceForOne = this.canCraftWithBatchSpace(recipe, inventory, 1, unlimited);

    let maxCraftable = 0;
    if (stationMet && techMet && maxByIngredients > 0) {
      const cap = Math.min(maxByIngredients, 99);
      for (let count = 1; count <= cap; count++) {
        if (this.canCraftWithBatchSpace(recipe, inventory, count, unlimited)) {
          maxCraftable = count;
        } else {
          break;
        }
      }
    }

    let blockedReason: string | null = null;
    if (!stationMet) {
      blockedReason = `Requires nearby ${recipe.requiredStation}`;
    } else if (!techMet) {
      blockedReason = `Requires research: ${recipe.requiredTech}`;
    } else if (!unlimited && maxByIngredients <= 0) {
      blockedReason = 'Missing required ingredients';
    } else if (!hasSpaceForOne) {
      blockedReason = 'Inventory full — free a slot first';
    }

    return {
      recipe,
      craftable: stationMet && techMet && maxByIngredients > 0 && hasSpaceForOne,
      maxCraftable,
      stationMet,
      techMet,
      hasSpaceForOne,
      ingredients,
      blockedReason,
    };
  }

  /**
   * Dry-runs ingredient removal + output insertion on a cloned inventory so stack freeing
   * (e.g. consuming full ingredient stacks frees slots for output!) is modeled accurately.
   */
  static canCraftWithBatchSpace(
    recipe: RecipeDefinition,
    inventory: InventoryContainer,
    batchCount = 1,
    unlimitedResources = false
  ): boolean {
    const count = Math.max(1, Math.floor(batchCount));
    const totalOutput = recipe.output.quantity * count;
    if (unlimitedResources) {
      return inventory.canAddItem(recipe.output.itemId, totalOutput);
    }
    const sim = new InventoryContainer(inventory.getCapacity(), inventory.getSlots());
    for (const ing of recipe.ingredients) {
      if (!sim.removeItem(ing.itemId, ing.quantity * count)) {
        return false;
      }
    }
    return sim.canAddItem(recipe.output.itemId, totalOutput);
  }

  /**
   * Atomically executes crafting `batchCount` repetitions of `recipeId`.
   * Validates station, tech, ingredients, and exact post-consumption slot space
   * BEFORE mutating `inventory`, preventing any partial consumption or lost items.
   */
  static craft(
    recipeId: string,
    inventory: InventoryContainer,
    batchCount = 1,
    context: CraftingContext = {}
  ): CraftExecutionResult {
    const recipe = getRecipeDef(recipeId);
    if (!recipe) {
      return { ok: false, craftedQuantity: 0, reason: 'Unknown recipe.' };
    }

    const cleanCount = Math.max(1, Math.floor(batchCount));
    const evalResult = this.evaluateRecipe(recipe, inventory, context);
    if (!evalResult.stationMet || !evalResult.techMet) {
      return { ok: false, craftedQuantity: 0, reason: evalResult.blockedReason ?? 'Requirement not met.' };
    }

    const unlimited = Boolean(context.unlimitedResources);
    if (!unlimited) {
      for (const ing of recipe.ingredients) {
        if (inventory.countItem(ing.itemId) < ing.quantity * cleanCount) {
          return {
            ok: false,
            craftedQuantity: 0,
            reason: `Insufficient ${getItemDef(ing.itemId).name} for ×${cleanCount}.`,
          };
        }
      }
    }

    if (!this.canCraftWithBatchSpace(recipe, inventory, cleanCount, unlimited)) {
      return {
        ok: false,
        craftedQuantity: 0,
        reason: 'Insufficient inventory space for crafted output.',
      };
    }

    // Commit atomically (all preconditions verified)
    if (!unlimited) {
      for (const ing of recipe.ingredients) {
        inventory.removeItem(ing.itemId, ing.quantity * cleanCount);
      }
    }
    const totalOut = recipe.output.quantity * cleanCount;
    inventory.addItem(recipe.output.itemId, totalOut);

    return {
      ok: true,
      craftedQuantity: totalOut,
    };
  }
}
