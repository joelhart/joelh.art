import { RESOURCES } from '../data/resources';
import type { InventorySlot, ResourceId } from './types';

export class BackpackInventory {
  slots: InventorySlot[];
  capacity: number;

  constructor(capacity = 20, initial: InventorySlot[] = []) {
    this.capacity = capacity;
    this.slots = initial.map((s) => ({ resourceId: s.resourceId, quantity: s.quantity }));
  }

  add(resourceId: ResourceId, amount: number): { added: number; leftover: number } {
    if (amount <= 0) return { added: 0, leftover: 0 };
    const limit = RESOURCES[resourceId].stackLimit;
    let remaining = amount;

    // Fill existing stacks first
    for (let i = 0; i < this.slots.length && remaining > 0; i++) {
      const slot = this.slots[i];
      if (slot.resourceId === resourceId && slot.quantity < limit) {
        const space = limit - slot.quantity;
        const put = Math.min(space, remaining);
        slot.quantity += put;
        remaining -= put;
      }
    }

    // Create new stacks if backpack has open slots
    while (remaining > 0 && this.slots.length < this.capacity) {
      const put = Math.min(limit, remaining);
      this.slots.push({ resourceId, quantity: put });
      remaining -= put;
    }

    return { added: amount - remaining, leftover: remaining };
  }

  count(resourceId: ResourceId): number {
    let total = 0;
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].resourceId === resourceId) {
        total += this.slots[i].quantity;
      }
    }
    return total;
  }

  remove(resourceId: ResourceId, amount: number): boolean {
    if (this.count(resourceId) < amount) return false;
    let remaining = amount;
    for (let i = this.slots.length - 1; i >= 0 && remaining > 0; i--) {
      const slot = this.slots[i];
      if (slot.resourceId !== resourceId) continue;
      if (slot.quantity <= remaining) {
        remaining -= slot.quantity;
        this.slots.splice(i, 1);
      } else {
        slot.quantity -= remaining;
        remaining = 0;
      }
    }
    return true;
  }

  getUsedSlots(): number {
    return this.slots.length;
  }

  isFullFor(resourceId: ResourceId): boolean {
    const limit = RESOURCES[resourceId].stackLimit;
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].resourceId === resourceId && this.slots[i].quantity < limit) {
        return false;
      }
    }
    return this.slots.length >= this.capacity;
  }

  serialize(): InventorySlot[] {
    return this.slots.map((s) => ({ resourceId: s.resourceId, quantity: s.quantity }));
  }
}
