import type { PlacedObjectManager, PlacedWorldObject } from '../building/PlacedObjectManager';
import { getBuildingDef } from '../data/registries/BuildingRegistry';
import type { SerializedMachineState } from '../data/types/machines';
import type { ResourceDepositManager } from '../world/ResourceDepositManager';
import type { WorldManager } from '../world/WorldManager';
import { MachineInstance } from './MachineInstance';

/**
 * Global simulation manager for all placed industrial machines.
 * Runs independently of camera position and chunk streaming/eviction
 * (active gameplay only — zero offline production).
 */
export class MachineManager {
  private readonly machines = new Map<string, MachineInstance>();
  private readonly depositManager: ResourceDepositManager;
  private visualDirty = false;

  constructor(depositManager: ResourceDepositManager) {
    this.depositManager = depositManager;
  }

  clear(): void {
    for (const id of this.machines.keys()) {
      this.depositManager.releaseMachineClaim(id);
    }
    this.machines.clear();
    this.visualDirty = false;
  }

  getMachine(id: string): MachineInstance | null {
    return this.machines.get(id) ?? null;
  }

  getAllMachines(): MachineInstance[] {
    return Array.from(this.machines.values());
  }

  getActiveMachineCount(): number {
    let count = 0;
    for (const m of this.machines.values()) {
      if (m.state === 'working') count++;
    }
    return count;
  }

  hasAnyStoredItems(id: string): boolean {
    return this.machines.get(id)?.hasAnyStoredItems() ?? false;
  }

  registerFromPlacedObject(obj: PlacedWorldObject): MachineInstance | null {
    const def = getBuildingDef(obj.buildingId);
    const mType = def?.rules.machineType;
    if (!mType) return null;

    const existing = this.machines.get(obj.id);
    if (existing) {
      existing.tx = obj.tx;
      existing.ty = obj.ty;
      existing.rotation = obj.rotation;
      return existing;
    }

    const inst = new MachineInstance(obj.id, mType, obj.tx, obj.ty, obj.rotation);
    this.machines.set(obj.id, inst);
    this.visualDirty = true;
    return inst;
  }

  unregister(objectId: string): void {
    this.depositManager.releaseMachineClaim(objectId);
    if (this.machines.delete(objectId)) {
      this.visualDirty = true;
    }
  }

  consumeVisualDirty(): boolean {
    const flag = this.visualDirty;
    this.visualDirty = false;
    return flag;
  }

  stepAll(dtSeconds: number, world: WorldManager): boolean {
    if (dtSeconds <= 0 || this.machines.size === 0) return false;
    let changed = false;

    for (const machine of this.machines.values()) {
      const transitioned = machine.step(dtSeconds, world, this.depositManager, {
        onProduced: (itemId, qty) => world.logistics.analytics.recordProduced(itemId, qty),
        onConsumed: (itemId, qty) => world.logistics.analytics.recordConsumed(itemId, qty),
      });
      const isWorking = machine.state === 'working';
      const placed = world.placedObjects.getObjectById(machine.id);
      if (placed && Boolean(placed.state.active) !== isWorking) {
        placed.state.active = isWorking;
        changed = true;
      } else if (transitioned) {
        changed = true;
      }
    }

    if (changed) {
      this.visualDirty = true;
    }
    return changed;
  }

  serialize(): SerializedMachineState[] {
    const out: SerializedMachineState[] = [];
    for (const machine of this.machines.values()) {
      out.push(machine.serialize());
    }
    return out;
  }

  hydrate(
    entries: ReadonlyArray<SerializedMachineState> | null | undefined,
    placedObjects: PlacedObjectManager
  ): void {
    this.clear();

    // Ensure every placed machine structure has a live MachineInstance
    for (const obj of placedObjects.getAllObjects()) {
      this.registerFromPlacedObject(obj);
    }

    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!entry || typeof entry.id !== 'string') continue;
      const inst = this.machines.get(entry.id);
      if (!inst) continue;
      inst.hydrate(entry);
      const placed = placedObjects.getObjectById(entry.id);
      if (placed) {
        placed.state.active = inst.state === 'working';
      }
    }
    this.visualDirty = true;
  }
}
