import { TileId, WallId } from './world';

export type ItemCategory = 'tool' | 'block' | 'wall' | 'material' | 'light';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  maxStack: number;
  description: string;
  miningPower?: number;
  toolTier?: number;
  placesTile?: TileId;
  placesWall?: WallId;
  iconColor: string;
  accentColor: string;
}

export interface InventorySlot {
  itemId: string;
  count: number;
}

export interface CraftIngredient {
  itemId: string;
  count: number;
}

export interface CraftRecipe {
  id: string;
  outputItemId: string;
  outputCount: number;
  ingredients: CraftIngredient[];
}
