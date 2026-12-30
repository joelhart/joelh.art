export type ItemCategory =
  | 'raw_material'
  | 'processed_material'
  | 'ore_mineral'
  | 'organic'
  | 'component'
  | 'tool'
  | 'weapon'
  | 'armor'
  | 'accessory'
  | 'consumable'
  | 'research'
  | 'machinery';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'relic';

export type EquipmentSlotId =
  | 'head'
  | 'body'
  | 'legs'
  | 'backpack'
  | 'primary_tool'
  | 'secondary_tool'
  | 'accessory_1'
  | 'accessory_2';

export type ItemIconKind =
  | 'lump'
  | 'ore'
  | 'crystal'
  | 'ingot'
  | 'brick'
  | 'wood'
  | 'gear'
  | 'plate'
  | 'wire'
  | 'frame'
  | 'pickaxe'
  | 'probe'
  | 'helmet'
  | 'tunic'
  | 'boots'
  | 'pack'
  | 'charm'
  | 'crate'
  | 'torch'
  | 'ration'
  | 'potion'
  | 'wall'
  | 'platform'
  | 'bridge'
  | 'ladder'
  | 'pillar'
  | 'lamp'
  | 'floodlight'
  | 'lantern'
  | 'locker'
  | 'silo'
  | 'door'
  | 'switch_icon'
  | 'sign'
  | 'drill'
  | 'furnace'
  | 'crusher'
  | 'pump'
  | 'generator'
  | 'assembler'
  | 'conveyor'
  | 'bench'
  | 'barrel'
  | 'press'
  | 'crushed_ore'
  | 'canister'
  | 'component_part'
  | 'slag'
  | 'splitter'
  | 'merger'
  | 'underground'
  | 'loader'
  | 'sorter'
  | 'cable'
  | 'pole'
  | 'transformer'
  | 'battery'
  | 'pipe'
  | 'tank'
  | 'valve'
  | 'filter'
  | 'boiler'
  | 'refinery'
  | 'chem_plant';

export interface EquipmentStats {
  miningSpeedBonus?: number;
  miningTierBonus?: number;
  defense?: number;
  moveSpeedBonus?: number;
  lightRadiusBonus?: number;
  oxygenBonus?: number;
  tempResistance?: number;
  extraInventorySlots?: number;
}

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  category: ItemCategory;
  rarity: ItemRarity;
  maxStack: number;
  iconKind: ItemIconKind;
  colorHex: string;
  accentHex?: string;
  consumable?: boolean;
  placeable?: boolean;
  equippableSlot?: EquipmentSlotId;
  usable?: boolean;
  toolId?: string;
  healAmount?: number;
  equipmentStats?: EquipmentStats;
  placeableBuildingId?: string;
}
