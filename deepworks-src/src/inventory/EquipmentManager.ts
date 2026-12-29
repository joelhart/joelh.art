import { getItemDef } from '../data/registries/ItemRegistry';
import { getToolDef } from '../data/registries/ToolRegistry';
import type { EquipmentSlotId } from '../data/types/items';
import { InventoryContainer } from './InventoryContainer';

export const EQUIPMENT_SLOT_ORDER: EquipmentSlotId[] = [
  'head',
  'body',
  'legs',
  'backpack',
  'primary_tool',
  'secondary_tool',
  'accessory_1',
  'accessory_2',
];

export const EQUIPMENT_SLOT_LABELS: Record<EquipmentSlotId, string> = {
  head: 'Head',
  body: 'Body',
  legs: 'Legs',
  backpack: 'Backpack',
  primary_tool: 'Primary Tool',
  secondary_tool: 'Utility Tool',
  accessory_1: 'Accessory I',
  accessory_2: 'Accessory II',
};

export type SerializedEquipmentState = Partial<Record<EquipmentSlotId, string>>;

export interface EquipmentModifiers {
  miningSpeedMult: number;
  miningTier: number;
  defense: number;
  moveSpeedMult: number;
  lightRadiusMult: number;
  oxygenBonus: number;
  tempResistance: number;
  extraInventorySlots: number;
}

export interface EquipOpResult {
  ok: boolean;
  slot?: EquipmentSlotId;
  reason?: string;
}

/**
 * Pure TypeScript 8-slot equipment manager with atomic inventory swaps,
 * backpack capacity safety guards, and aggregated character/tool modifiers.
 */
export class EquipmentManager {
  private readonly equipped = new Map<EquipmentSlotId, string>();

  getEquippedItemId(slot: EquipmentSlotId): string | null {
    return this.equipped.get(slot) ?? null;
  }

  getAllEquipped(): Partial<Record<EquipmentSlotId, string>> {
    const out: Partial<Record<EquipmentSlotId, string>> = {};
    for (const slot of EQUIPMENT_SLOT_ORDER) {
      const id = this.equipped.get(slot);
      if (id) out[slot] = id;
    }
    return out;
  }

  clear(): void {
    this.equipped.clear();
  }

  canEquipInSlot(itemId: string, slot: EquipmentSlotId): boolean {
    const def = getItemDef(itemId);
    if (!def.equippableSlot) return false;
    if (def.equippableSlot === slot) return true;
    // Allow any accessory item in either accessory_1 or accessory_2
    if (
      (def.equippableSlot === 'accessory_1' || def.equippableSlot === 'accessory_2') &&
      (slot === 'accessory_1' || slot === 'accessory_2')
    ) {
      return true;
    }
    return false;
  }

  resolveTargetSlot(itemId: string): EquipmentSlotId | null {
    const def = getItemDef(itemId);
    if (!def.equippableSlot) return null;
    if (def.equippableSlot === 'accessory_1' || def.equippableSlot === 'accessory_2') {
      if (!this.equipped.has('accessory_1')) return 'accessory_1';
      if (!this.equipped.has('accessory_2')) return 'accessory_2';
      return 'accessory_1';
    }
    return def.equippableSlot;
  }

  /**
   * Atomically equips an item from `inventory[slotIndex]`, swapping with any currently equipped item.
   */
  equipFromInventory(
    inventory: InventoryContainer,
    slotIndex: number,
    explicitTargetSlot?: EquipmentSlotId,
    baseInventoryCapacity = 36
  ): EquipOpResult {
    const src = inventory.getSlot(slotIndex);
    if (!src) return { ok: false, reason: 'Empty slot cannot be equipped.' };

    const targetSlot = explicitTargetSlot ?? this.resolveTargetSlot(src.itemId);
    if (!targetSlot || !this.canEquipInSlot(src.itemId, targetSlot)) {
      return { ok: false, reason: `${getItemDef(src.itemId).name} cannot be equipped there.` };
    }

    const prevItemId = this.equipped.get(targetSlot) ?? null;

    // Validate backpack capacity delta before mutating if replacing an existing backpack
    if (targetSlot === 'backpack') {
      const nextBonus = getItemDef(src.itemId).equipmentStats?.extraInventorySlots ?? 0;
      const targetCap = baseInventoryCapacity + nextBonus;
      if (!inventory.canResizeCapacity(targetCap)) {
        return { ok: false, reason: 'Clear excess backpack slots before swapping packs.' };
      }
    }

    if (src.quantity === 1) {
      // Direct atomic swap with source slot
      inventory.setSlot(slotIndex, prevItemId ? { itemId: prevItemId, quantity: 1 } : null);
      this.equipped.set(targetSlot, src.itemId);
    } else {
      // If a stack of >1 equippables existed, ensure previous equipped fits elsewhere before decrementing
      if (prevItemId && !inventory.canAddItem(prevItemId, 1)) {
        return { ok: false, reason: 'Inventory full: cannot unequip current item.' };
      }
      inventory.removeFromSlot(slotIndex, 1);
      if (prevItemId) {
        inventory.addItem(prevItemId, 1);
      }
      this.equipped.set(targetSlot, src.itemId);
    }

    if (targetSlot === 'backpack') {
      const nextBonus = getItemDef(src.itemId).equipmentStats?.extraInventorySlots ?? 0;
      inventory.setCapacity(baseInventoryCapacity + nextBonus);
    }

    return { ok: true, slot: targetSlot };
  }

  /**
   * Atomically unequips `slot` into `inventory` (checks backpack space & inventory capacity first).
   */
  unequipToInventory(
    slot: EquipmentSlotId,
    inventory: InventoryContainer,
    preferredSlotIndex?: number,
    baseInventoryCapacity = 36
  ): EquipOpResult {
    const equippedId = this.equipped.get(slot);
    if (!equippedId) return { ok: false, reason: 'Nothing equipped in that slot.' };

    // If unequipping backpack, verify items fit inside shrunk capacity AND the pack itself fits
    if (slot === 'backpack') {
      if (!inventory.canResizeCapacity(baseInventoryCapacity)) {
        return { ok: false, reason: 'Free up extended backpack slots before unequipping pack.' };
      }
      // Also check that after shrinking there is still room to place the backpack item
      const sim = new InventoryContainer(inventory.getCapacity(), inventory.getSlots());
      sim.setCapacity(baseInventoryCapacity);
      if (!sim.canAddItem(equippedId, 1)) {
        return { ok: false, reason: 'No inventory space to store unequipped pack.' };
      }
      inventory.setCapacity(baseInventoryCapacity);
    }

    if (
      typeof preferredSlotIndex === 'number' &&
      preferredSlotIndex >= 0 &&
      preferredSlotIndex < inventory.getCapacity() &&
      inventory.getSlot(preferredSlotIndex) === null
    ) {
      inventory.setSlot(preferredSlotIndex, { itemId: equippedId, quantity: 1 });
      this.equipped.delete(slot);
      return { ok: true, slot };
    }

    if (!inventory.canAddItem(equippedId, 1)) {
      return { ok: false, reason: 'Inventory full: cannot unequip item.' };
    }
    inventory.addItem(equippedId, 1);
    this.equipped.delete(slot);
    return { ok: true, slot };
  }

  /**
   * Computes aggregated character and mining modifiers from all equipped slots
   * plus an optional active hotbar tool item (if the player holds a pickaxe in hotbar).
   */
  getModifiers(activeHotbarItemId?: string | null): EquipmentModifiers {
    let miningSpeedBonus = 0;
    let miningTier = 0;
    let defense = 0;
    let moveSpeedBonus = 0;
    let lightRadiusBonus = 0;
    let oxygenBonus = 0;
    let tempResistance = 0;
    let extraInventorySlots = 0;

    for (const slot of EQUIPMENT_SLOT_ORDER) {
      const id = this.equipped.get(slot);
      if (!id) continue;
      const def = getItemDef(id);
      const stats = def.equipmentStats;
      if (stats) {
        miningSpeedBonus += stats.miningSpeedBonus ?? 0;
        miningTier = Math.max(miningTier, stats.miningTierBonus ?? 0);
        defense += stats.defense ?? 0;
        moveSpeedBonus += stats.moveSpeedBonus ?? 0;
        lightRadiusBonus += stats.lightRadiusBonus ?? 0;
        oxygenBonus += stats.oxygenBonus ?? 0;
        tempResistance += stats.tempResistance ?? 0;
        extraInventorySlots += stats.extraInventorySlots ?? 0;
      }
      if (def.toolId) {
        const tool = getToolDef(def.toolId);
        miningTier = Math.max(miningTier, tool.tier);
      }
    }

    // If holding a different/stronger pickaxe directly on hotbar, apply its tier/power cleanly
    const activeToolId = activeHotbarItemId ? getItemDef(activeHotbarItemId).toolId : undefined;
    const equippedPrimaryId = this.equipped.get('primary_tool');
    if (activeToolId && activeHotbarItemId !== equippedPrimaryId) {
      const heldDef = getItemDef(activeHotbarItemId!);
      const heldTool = getToolDef(activeToolId);
      if (heldTool.miningPower > 0) {
        miningTier = Math.max(miningTier, heldTool.tier);
        const heldSpeedBonus = heldDef.equipmentStats?.miningSpeedBonus ?? 0;
        const primarySpeedBonus = equippedPrimaryId
          ? getItemDef(equippedPrimaryId).equipmentStats?.miningSpeedBonus ?? 0
          : 0;
        if (heldSpeedBonus > primarySpeedBonus) {
          miningSpeedBonus += heldSpeedBonus - primarySpeedBonus;
        }
      }
    }

    return {
      miningSpeedMult: Math.max(0.5, 1 + miningSpeedBonus),
      miningTier,
      defense,
      moveSpeedMult: Math.max(0.5, 1 + moveSpeedBonus),
      lightRadiusMult: Math.max(0.75, 1 + lightRadiusBonus),
      oxygenBonus,
      tempResistance,
      extraInventorySlots,
    };
  }

  serialize(): SerializedEquipmentState {
    return this.getAllEquipped();
  }

  hydrate(data?: SerializedEquipmentState | null): void {
    this.equipped.clear();
    if (!data || typeof data !== 'object') return;
    for (const slot of EQUIPMENT_SLOT_ORDER) {
      const itemId = data[slot];
      if (typeof itemId === 'string' && itemId && this.canEquipInSlot(itemId, slot)) {
        this.equipped.set(slot, itemId);
      }
    }
  }
}
