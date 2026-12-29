import { getItemDef } from '../data/registries/ItemRegistry';
import type { ItemCategory, ItemRarity } from '../data/types/items';

export interface ItemStack {
  itemId: string;
  quantity: number;
}

export interface SerializedInventoryState {
  capacity: number;
  slots: Array<ItemStack | null>;
}

export interface InventoryAddResult {
  added: number;
  remainder: number;
}

export interface InventorySlotMatch {
  slotIndex: number;
  stack: ItemStack;
}

const CATEGORY_ORDER: Record<ItemCategory, number> = {
  tool: 0,
  weapon: 1,
  armor: 2,
  accessory: 3,
  consumable: 4,
  machinery: 5,
  component: 6,
  processed_material: 7,
  ore_mineral: 8,
  research: 9,
  organic: 10,
  raw_material: 11,
};

const RARITY_ORDER: Record<ItemRarity, number> = {
  relic: 0,
  rare: 1,
  uncommon: 2,
  common: 3,
};

/**
 * Pure, atomic grid inventory container supporting configurable stack limits,
 * slot drag/swap/merge, splitting, quick transfer, sorting, search/filtering,
 * and safe dynamic capacity expansion/contraction.
 * Shared by Player inventory (hotbar 0..8 + main grid 9..N-1) and StorageCrates.
 */
export class InventoryContainer {
  private slots: Array<ItemStack | null>;

  constructor(capacity = 36, initialSlots?: ReadonlyArray<ItemStack | null>) {
    const cleanCap = Math.max(1, Math.floor(capacity));
    this.slots = new Array<ItemStack | null>(cleanCap).fill(null);
    if (initialSlots) {
      this.hydrate({ capacity: cleanCap, slots: [...initialSlots] });
    }
  }

  getCapacity(): number {
    return this.slots.length;
  }

  getSlots(): ReadonlyArray<ItemStack | null> {
    return this.slots;
  }

  getSlot(index: number): ItemStack | null {
    if (index < 0 || index >= this.slots.length) return null;
    const s = this.slots[index];
    return s ? { itemId: s.itemId, quantity: s.quantity } : null;
  }

  setSlot(index: number, stack: ItemStack | null): boolean {
    if (index < 0 || index >= this.slots.length) return false;
    if (!stack || stack.quantity <= 0) {
      this.slots[index] = null;
      return true;
    }
    const maxStack = getItemDef(stack.itemId).maxStack;
    const qty = Math.max(1, Math.min(maxStack, Math.floor(stack.quantity)));
    this.slots[index] = { itemId: stack.itemId, quantity: qty };
    return true;
  }

  getUsedSlotCount(): number {
    let used = 0;
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i]) used++;
    }
    return used;
  }

  hasAnyItems(): boolean {
    return this.getUsedSlotCount() > 0;
  }

  countItem(itemId: string): number {
    if (!itemId) return 0;
    let total = 0;
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s && s.itemId === itemId) total += s.quantity;
    }
    return total;
  }

  getAllItemTotals(): Array<{ itemId: string; quantity: number }> {
    const map = new Map<string, number>();
    for (const s of this.slots) {
      if (!s) continue;
      map.set(s.itemId, (map.get(s.itemId) ?? 0) + s.quantity);
    }
    return Array.from(map.entries())
      .map(([itemId, quantity]) => ({ itemId, quantity }))
      .sort((a, b) => b.quantity - a.quantity || a.itemId.localeCompare(b.itemId));
  }

  /**
   * Simulates adding items into a cloned slot array to guarantee atomic capacity checks.
   */
  canAddItem(itemId: string, quantity = 1): boolean {
    return this.canAddBatch([{ itemId, quantity }]);
  }

  canAddBatch(entries: ReadonlyArray<{ itemId: string; quantity: number }>): boolean {
    const sim = new InventoryContainer(this.slots.length, this.slots);
    for (const entry of entries) {
      if (entry.quantity <= 0) continue;
      const res = sim.addItem(entry.itemId, entry.quantity);
      if (res.remainder > 0) return false;
    }
    return true;
  }

  /**
   * Adds up to `quantity` of `itemId` merging into existing partial stacks first,
   * then filling empty slots. Returns exact `{ added, remainder }` and never loses excess.
   */
  addItem(
    itemId: string,
    quantity = 1,
    rangeStart = 0,
    rangeEnd = this.slots.length - 1
  ): InventoryAddResult {
    const cleanQty = Math.floor(quantity);
    if (!itemId || cleanQty <= 0) return { added: 0, remainder: 0 };

    const start = Math.max(0, rangeStart);
    const end = Math.min(this.slots.length - 1, rangeEnd);
    const maxStack = Math.max(1, getItemDef(itemId).maxStack);
    let remaining = cleanQty;

    // 1. Merge into existing compatible stacks
    for (let i = start; i <= end && remaining > 0; i++) {
      const slot = this.slots[i];
      if (!slot || slot.itemId !== itemId || slot.quantity >= maxStack) continue;
      const room = maxStack - slot.quantity;
      const take = Math.min(room, remaining);
      slot.quantity += take;
      remaining -= take;
    }

    // 2. Fill empty slots
    for (let i = start; i <= end && remaining > 0; i++) {
      if (this.slots[i] !== null) continue;
      const take = Math.min(maxStack, remaining);
      this.slots[i] = { itemId, quantity: take };
      remaining -= take;
    }

    return {
      added: cleanQty - remaining,
      remainder: remaining,
    };
  }

  /**
   * Atomically removes `quantity` of `itemId` across the inventory.
   * Aborts without modifying any slots if available count is below `quantity`.
   */
  removeItem(itemId: string, quantity = 1): boolean {
    const cleanQty = Math.floor(quantity);
    if (!itemId || cleanQty <= 0) return false;
    if (this.countItem(itemId) < cleanQty) return false;

    let remaining = cleanQty;
    for (let i = this.slots.length - 1; i >= 0 && remaining > 0; i--) {
      const slot = this.slots[i];
      if (!slot || slot.itemId !== itemId) continue;
      if (slot.quantity <= remaining) {
        remaining -= slot.quantity;
        this.slots[i] = null;
      } else {
        slot.quantity -= remaining;
        remaining = 0;
      }
    }
    return true;
  }

  removeFromSlot(slotIndex: number, quantity = 1): ItemStack | null {
    if (slotIndex < 0 || slotIndex >= this.slots.length) return null;
    const slot = this.slots[slotIndex];
    const cleanQty = Math.floor(quantity);
    if (!slot || cleanQty <= 0) return null;

    const taken = Math.min(slot.quantity, cleanQty);
    const removed: ItemStack = { itemId: slot.itemId, quantity: taken };
    slot.quantity -= taken;
    if (slot.quantity <= 0) {
      this.slots[slotIndex] = null;
    }
    return removed;
  }

  /**
   * Moves, merges compatible stacks up to `maxStack`, or swaps incompatible items
   * between `this[fromIndex]` and `targetContainer[toIndex]`.
   */
  transferSlots(fromIndex: number, targetContainer: InventoryContainer, toIndex: number): boolean {
    if (fromIndex < 0 || fromIndex >= this.slots.length) return false;
    if (toIndex < 0 || toIndex >= targetContainer.slots.length) return false;
    if (targetContainer === this && fromIndex === toIndex) return false;

    const src = this.slots[fromIndex];
    if (!src) return false;
    const dst = targetContainer.slots[toIndex];

    if (!dst) {
      targetContainer.slots[toIndex] = src;
      this.slots[fromIndex] = null;
      return true;
    }

    if (dst.itemId === src.itemId) {
      const maxStack = Math.max(1, getItemDef(dst.itemId).maxStack);
      const room = maxStack - dst.quantity;
      if (room > 0) {
        const moved = Math.min(room, src.quantity);
        dst.quantity += moved;
        src.quantity -= moved;
        if (src.quantity <= 0) {
          this.slots[fromIndex] = null;
        }
        return true;
      }
      // If destination is already full stack, swap becomes a visual no-op unless quantities differ; return true cleanly
      targetContainer.slots[toIndex] = src;
      this.slots[fromIndex] = dst;
      return true;
    }

    // Swap incompatible stacks atomically
    targetContainer.slots[toIndex] = src;
    this.slots[fromIndex] = dst;
    return true;
  }

  /**
   * Splits a stack (default: half rounded up into new stack) into the first empty slot
   * in `targetContainer` (or this container). Returns destination slot index, or `-1` if blocked.
   */
  splitStack(
    slotIndex: number,
    splitAmount?: number,
    targetContainer: InventoryContainer = this,
    preferredStart = 0
  ): number {
    if (slotIndex < 0 || slotIndex >= this.slots.length) return -1;
    const src = this.slots[slotIndex];
    if (!src || src.quantity < 2) return -1;

    const amount =
      typeof splitAmount === 'number'
        ? Math.max(1, Math.min(src.quantity - 1, Math.floor(splitAmount)))
        : Math.ceil(src.quantity / 2);

    // Search for an empty slot in targetContainer (preferring preferredStart..end then 0..preferredStart-1)
    let destIndex = -1;
    for (let i = Math.max(0, preferredStart); i < targetContainer.slots.length; i++) {
      if (targetContainer.slots[i] === null) {
        destIndex = i;
        break;
      }
    }
    if (destIndex === -1 && preferredStart > 0) {
      for (let i = 0; i < Math.min(preferredStart, targetContainer.slots.length); i++) {
        if (targetContainer.slots[i] === null) {
          destIndex = i;
          break;
        }
      }
    }
    if (destIndex === -1) return -1;

    src.quantity -= amount;
    targetContainer.slots[destIndex] = { itemId: src.itemId, quantity: amount };
    return destIndex;
  }

  /**
   * Quick-transfers the stack at `slotIndex` into `targetContainer` (or another range within `this`).
   * Merges with compatible stacks first, then occupies empty slots; keeps any un-fitted remainder.
   */
  quickTransfer(
    slotIndex: number,
    targetContainer: InventoryContainer,
    rangeStart = 0,
    rangeEnd = targetContainer.slots.length - 1
  ): number {
    if (slotIndex < 0 || slotIndex >= this.slots.length) return 0;
    const src = this.slots[slotIndex];
    if (!src) return 0;

    if (targetContainer === this && slotIndex >= rangeStart && slotIndex <= rangeEnd) {
      return 0;
    }

    const res = targetContainer.addItem(src.itemId, src.quantity, rangeStart, rangeEnd);
    if (res.added <= 0) return 0;

    if (res.remainder <= 0) {
      this.slots[slotIndex] = null;
    } else {
      src.quantity = res.remainder;
    }
    return res.added;
  }

  /**
   * Consolidates partial stacks and sorts items inside `[startIndex .. end]` by category,
   * rarity, display name, and ID. Defaults `startIndex = 0` (pass `9` for player main bag).
   */
  sort(startIndex = 0): void {
    const start = Math.max(0, Math.min(this.slots.length, startIndex));
    if (start >= this.slots.length) return;

    const mergedTotals = new Map<string, number>();
    for (let i = start; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s) continue;
      mergedTotals.set(s.itemId, (mergedTotals.get(s.itemId) ?? 0) + s.quantity);
      this.slots[i] = null;
    }

    const sortedItems = Array.from(mergedTotals.entries()).sort(([idA], [idB]) => {
      const defA = getItemDef(idA);
      const defB = getItemDef(idB);
      const catDiff = (CATEGORY_ORDER[defA.category] ?? 99) - (CATEGORY_ORDER[defB.category] ?? 99);
      if (catDiff !== 0) return catDiff;
      const rarDiff = (RARITY_ORDER[defA.rarity] ?? 99) - (RARITY_ORDER[defB.rarity] ?? 99);
      if (rarDiff !== 0) return rarDiff;
      const nameDiff = defA.name.localeCompare(defB.name);
      if (nameDiff !== 0) return nameDiff;
      return idA.localeCompare(idB);
    });

    let cursor = start;
    for (const [itemId, totalQty] of sortedItems) {
      const maxStack = Math.max(1, getItemDef(itemId).maxStack);
      let rem = totalQty;
      while (rem > 0 && cursor < this.slots.length) {
        const take = Math.min(maxStack, rem);
        this.slots[cursor++] = { itemId, quantity: take };
        rem -= take;
      }
    }
  }

  /**
   * Checks whether shrinking capacity to `newCapacity` can be performed without losing items.
   */
  canResizeCapacity(newCapacity: number): boolean {
    const targetCap = Math.max(1, Math.floor(newCapacity));
    if (targetCap >= this.slots.length) return true;

    let overflowCount = 0;
    for (let i = targetCap; i < this.slots.length; i++) {
      if (this.slots[i] !== null) overflowCount++;
    }
    if (overflowCount === 0) return true;

    let freeLowerSlots = 0;
    for (let i = 0; i < targetCap; i++) {
      if (this.slots[i] === null) freeLowerSlots++;
    }
    if (freeLowerSlots >= overflowCount) return true;

    // Also test full compaction into `[0..targetCap-1]`
    const lowerSim = new InventoryContainer(targetCap, this.slots.slice(0, targetCap));
    for (let i = targetCap; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s) continue;
      if (!lowerSim.canAddItem(s.itemId, s.quantity)) return false;
      lowerSim.addItem(s.itemId, s.quantity);
    }
    return true;
  }

  /**
   * Dynamically expands or safely compacts-and-shrinks slot capacity.
   * Returns `false` (leaving state untouched) if shrinking would drop items.
   */
  setCapacity(newCapacity: number): boolean {
    const targetCap = Math.max(1, Math.floor(newCapacity));
    if (targetCap === this.slots.length) return true;
    if (targetCap > this.slots.length) {
      const extra = targetCap - this.slots.length;
      for (let i = 0; i < extra; i++) this.slots.push(null);
      return true;
    }

    if (!this.canResizeCapacity(targetCap)) {
      return false;
    }

    const overflow: ItemStack[] = [];
    for (let i = targetCap; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s) overflow.push(s);
    }
    this.slots.length = targetCap;
    for (const s of overflow) {
      this.addItem(s.itemId, s.quantity);
    }
    return true;
  }

  filterSlots(
    query: string,
    category: ItemCategory | 'all' = 'all',
    rangeStart = 0,
    rangeEnd = this.slots.length - 1
  ): InventorySlotMatch[] {
    const needle = query.trim().toLowerCase();
    const start = Math.max(0, rangeStart);
    const end = Math.min(this.slots.length - 1, rangeEnd);
    const matches: InventorySlotMatch[] = [];

    for (let i = start; i <= end; i++) {
      const stack = this.slots[i];
      if (!stack) continue;
      const def = getItemDef(stack.itemId);
      if (category !== 'all' && def.category !== category) continue;
      if (
        needle &&
        !def.name.toLowerCase().includes(needle) &&
        !def.description.toLowerCase().includes(needle) &&
        !def.id.toLowerCase().includes(needle)
      ) {
        continue;
      }
      matches.push({ slotIndex: i, stack: { ...stack } });
    }
    return matches;
  }

  serialize(): SerializedInventoryState {
    return {
      capacity: this.slots.length,
      slots: this.slots.map((s) => (s ? { itemId: s.itemId, quantity: s.quantity } : null)),
    };
  }

  hydrate(data?: Partial<SerializedInventoryState> | null): void {
    const targetCap =
      typeof data?.capacity === 'number' && data.capacity > 0
        ? Math.floor(data.capacity)
        : this.slots.length;
    this.slots = new Array<ItemStack | null>(targetCap).fill(null);

    if (!data?.slots || !Array.isArray(data.slots)) return;
    const len = Math.min(targetCap, data.slots.length);
    for (let i = 0; i < len; i++) {
      const entry = data.slots[i];
      if (entry && typeof entry.itemId === 'string' && typeof entry.quantity === 'number' && entry.quantity > 0) {
        const maxStack = Math.max(1, getItemDef(entry.itemId).maxStack);
        this.slots[i] = {
          itemId: entry.itemId,
          quantity: Math.min(maxStack, Math.floor(entry.quantity)),
        };
      }
    }
  }
}
