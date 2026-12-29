import { getItemDef } from '../data/registries/ItemRegistry';
import { getToolDef } from '../data/registries/ToolRegistry';
import type { Vec2 } from '../data/types/common';
import type { PlayerSaveSnapshot } from '../data/types/save';
import { EquipmentManager, type EquipmentModifiers } from '../inventory/EquipmentManager';
import { InventoryContainer, type InventoryAddResult, type ItemStack } from '../inventory/InventoryContainer';

export type PlayerAnimState = 'idle' | 'walk' | 'jump' | 'fall' | 'mine' | 'interact';

export interface PlayerHitboxSpec {
  readonly widthPx: number;
  readonly heightPx: number;
}

export interface CollectedResourceEntry {
  key: string;
  count: number;
}

export interface EffectiveMiningSpec {
  toolId: string;
  toolName: string;
  miningPower: number;
  tier: number;
  rangeTiles: number;
}

export const BASE_PLAYER_INVENTORY_SLOTS = 36;
export const HOTBAR_SLOT_COUNT = 9;

/**
 * Playable explorer domain state. Decoupled from Phaser rendering so physics,
 * inventory, equipment, crafting, mining, and serialization test cleanly.
 */
export class Player {
  readonly position: Vec2;
  readonly velocity: Vec2 = { x: 0, y: 0 };
  readonly respawnPosition: Vec2;
  readonly hitbox: PlayerHitboxSpec = {
    widthPx: 12,
    heightPx: 26,
  };

  readonly inventory = new InventoryContainer(BASE_PLAYER_INVENTORY_SLOTS);
  readonly equipment = new EquipmentManager();

  facing: 1 | -1 = 1;
  animationState: PlayerAnimState = 'idle';
  onGround = false;
  onCeiling = false;
  againstWall: -1 | 0 | 1 = 0;

  health = 100;
  maxHealth = 100;
  equipmentTier = 0;
  selectedToolId = 'basic_pickaxe';
  selectedHotbarIndex = 0;

  coyoteTimer = 0;
  jumpBufferTimer = 0;
  mineAnimTimer = 0;
  interactAnimTimer = 0;

  constructor(startX = 0, startY = 0) {
    this.position = { x: startX, y: startY };
    this.respawnPosition = { x: startX, y: startY };
  }

  seedStarterLoadout(): void {
    this.equipment.clear();
    this.inventory.hydrate({ capacity: BASE_PLAYER_INVENTORY_SLOTS, slots: [] });
    this.inventory.setSlot(0, { itemId: 'basic_pickaxe', quantity: 1 });
    this.inventory.setSlot(1, { itemId: 'survey_scanner', quantity: 1 });
    this.inventory.setSlot(2, { itemId: 'torch', quantity: 4 });
    this.selectedHotbarIndex = 0;
    this.syncEquipmentState();
  }

  getChestPosition(): Vec2 {
    return {
      x: this.position.x,
      y: this.position.y - this.hitbox.heightPx * 0.52,
    };
  }

  setRespawnPoint(x: number, y: number): void {
    this.respawnPosition.x = x;
    this.respawnPosition.y = y;
  }

  /**
   * Respawns the explorer at the base beacon retaining full inventory & equipment.
   */
  respawnAtBase(): void {
    this.position.x = this.respawnPosition.x;
    this.position.y = this.respawnPosition.y;
    this.velocity.x = 0;
    this.velocity.y = 0;
    this.health = this.maxHealth;
    this.onGround = false;
    this.animationState = 'idle';
  }

  getSelectedHotbarStack(): ItemStack | null {
    return this.inventory.getSlot(this.selectedHotbarIndex);
  }

  setHotbarIndex(index: number): void {
    const wrapped = ((Math.floor(index) % HOTBAR_SLOT_COUNT) + HOTBAR_SLOT_COUNT) % HOTBAR_SLOT_COUNT;
    this.selectedHotbarIndex = wrapped;
    this.syncEquipmentState();
  }

  selectToolOnHotbarOrActive(toolId: string): void {
    for (let i = 0; i < HOTBAR_SLOT_COUNT; i++) {
      const s = this.inventory.getSlot(i);
      if (s && s.itemId === toolId) {
        this.selectedHotbarIndex = i;
        this.syncEquipmentState();
        return;
      }
    }
    this.selectedToolId = toolId;
  }

  getEffectiveModifiers(): EquipmentModifiers {
    const held = this.getSelectedHotbarStack();
    return this.equipment.getModifiers(held?.itemId ?? null);
  }

  getEffectiveMiningSpec(): EffectiveMiningSpec {
    const mods = this.getEffectiveModifiers();
    const held = this.getSelectedHotbarStack();
    const heldDef = held ? getItemDef(held.itemId) : null;

    if (heldDef?.toolId === 'survey_scanner') {
      const probe = getToolDef('survey_scanner');
      return {
        toolId: probe.id,
        toolName: probe.name,
        miningPower: 0,
        tier: mods.miningTier,
        rangeTiles: probe.rangeTiles,
      };
    }

    let toolId = 'basic_pickaxe';
    if (heldDef?.toolId) {
      toolId = heldDef.toolId;
    } else {
      const primary = this.equipment.getEquippedItemId('primary_tool');
      if (primary) {
        toolId = getItemDef(primary).toolId ?? primary;
      } else if (this.inventory.countItem('copper_pickaxe') > 0) {
        toolId = 'copper_pickaxe';
      }
    }

    const baseTool = getToolDef(toolId);
    const tier = Math.max(baseTool.tier, mods.miningTier);
    const miningPower = baseTool.miningPower > 0 ? baseTool.miningPower * mods.miningSpeedMult : 0;
    return {
      toolId: baseTool.id,
      toolName: baseTool.name,
      miningPower,
      tier,
      rangeTiles: baseTool.rangeTiles,
    };
  }

  syncEquipmentState(): EquipmentModifiers {
    const mods = this.getEffectiveModifiers();
    const targetCap = BASE_PLAYER_INVENTORY_SLOTS + mods.extraInventorySlots;
    if (this.inventory.getCapacity() < targetCap) {
      this.inventory.setCapacity(targetCap);
    } else if (this.inventory.getCapacity() > targetCap) {
      this.inventory.setCapacity(targetCap);
    }
    const spec = this.getEffectiveMiningSpec();
    this.selectedToolId = spec.toolId;
    this.equipmentTier = spec.tier;
    return mods;
  }

  addItem(itemId: string, quantity = 1): InventoryAddResult {
    return this.inventory.addItem(itemId, quantity);
  }

  addResource(resourceKey: string, amount = 1): number {
    if (!resourceKey || amount <= 0) return 0;
    this.inventory.addItem(resourceKey, amount);
    return this.inventory.countItem(resourceKey);
  }

  getResourceCount(resourceKey: string): number {
    return this.inventory.countItem(resourceKey);
  }

  getTotalResourceCount(): number {
    let total = 0;
    for (const entry of this.inventory.getAllItemTotals()) {
      const cat = getItemDef(entry.itemId).category;
      if (cat !== 'tool' && cat !== 'armor' && cat !== 'accessory') {
        total += entry.quantity;
      }
    }
    return total;
  }

  getCollectedResourceList(): CollectedResourceEntry[] {
    return this.inventory
      .getAllItemTotals()
      .map((entry) => ({ key: entry.itemId, count: entry.quantity }));
  }

  consumeSlotItem(slotIndex: number): { ok: boolean; healed: number; itemName?: string; reason?: string } {
    const stack = this.inventory.getSlot(slotIndex);
    if (!stack) return { ok: false, healed: 0, reason: 'Empty slot.' };
    const def = getItemDef(stack.itemId);
    if (!def.consumable || typeof def.healAmount !== 'number') {
      return { ok: false, healed: 0, reason: `${def.name} cannot be consumed.` };
    }
    if (this.health >= this.maxHealth) {
      return { ok: false, healed: 0, reason: 'Health is already full.' };
    }
    this.inventory.removeFromSlot(slotIndex, 1);
    const before = this.health;
    this.health = Math.min(this.maxHealth, this.health + def.healAmount);
    return {
      ok: true,
      healed: Math.round(this.health - before),
      itemName: def.name,
    };
  }

  loadSnapshot(snapshot: Partial<PlayerSaveSnapshot>): void {
    if (typeof snapshot.x === 'number') this.position.x = snapshot.x;
    if (typeof snapshot.y === 'number') this.position.y = snapshot.y;
    this.velocity.x = typeof snapshot.vx === 'number' ? snapshot.vx : 0;
    this.velocity.y = typeof snapshot.vy === 'number' ? snapshot.vy : 0;
    this.facing = snapshot.facing === -1 ? -1 : 1;
    this.maxHealth = typeof snapshot.maxHealth === 'number' && snapshot.maxHealth > 0 ? snapshot.maxHealth : 100;
    this.health =
      typeof snapshot.health === 'number'
        ? Math.max(1, Math.min(this.maxHealth, snapshot.health))
        : this.maxHealth;
    this.respawnPosition.x =
      typeof snapshot.respawnX === 'number' ? snapshot.respawnX : this.position.x;
    this.respawnPosition.y =
      typeof snapshot.respawnY === 'number' ? snapshot.respawnY : this.position.y;
    this.equipmentTier = typeof snapshot.equipmentTier === 'number' ? snapshot.equipmentTier : 0;
    this.selectedToolId =
      typeof snapshot.selectedToolId === 'string' && snapshot.selectedToolId
        ? snapshot.selectedToolId
        : 'basic_pickaxe';
    this.selectedHotbarIndex =
      typeof snapshot.hotbarIndex === 'number'
        ? ((Math.floor(snapshot.hotbarIndex) % HOTBAR_SLOT_COUNT) + HOTBAR_SLOT_COUNT) % HOTBAR_SLOT_COUNT
        : 0;

    if (snapshot.equipment) {
      this.equipment.hydrate(snapshot.equipment);
    } else {
      this.equipment.clear();
    }

    if (snapshot.inventory && Array.isArray(snapshot.inventory.slots)) {
      this.inventory.hydrate(snapshot.inventory);
    } else {
      this.seedStarterLoadout();
      if (snapshot.collectedResources && typeof snapshot.collectedResources === 'object') {
        for (const [key, count] of Object.entries(snapshot.collectedResources)) {
          if (typeof count === 'number' && count > 0) {
            this.inventory.addItem(key, Math.floor(count));
          }
        }
      }
    }

    this.syncEquipmentState();
  }

  toSnapshot(): PlayerSaveSnapshot {
    const resourcesObj: Record<string, number> = {};
    for (const entry of this.inventory.getAllItemTotals()) {
      resourcesObj[entry.itemId] = entry.quantity;
    }
    this.syncEquipmentState();
    return {
      x: this.position.x,
      y: this.position.y,
      vx: this.velocity.x,
      vy: this.velocity.y,
      facing: this.facing,
      health: this.health,
      maxHealth: this.maxHealth,
      respawnX: this.respawnPosition.x,
      respawnY: this.respawnPosition.y,
      equipmentTier: this.equipmentTier,
      selectedToolId: this.selectedToolId,
      collectedResources: resourcesObj,
      hotbarIndex: this.selectedHotbarIndex,
      inventory: this.inventory.serialize(),
      equipment: this.equipment.serialize(),
    };
  }
}
