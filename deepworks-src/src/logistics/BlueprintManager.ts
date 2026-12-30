import { validateBuildingPlacement } from '../building/PlacementValidator';
import { getBuildingDef, getRotatedFootprint } from '../data/registries/BuildingRegistry';
import type { RotationDegrees } from '../data/types/building';
import type {
  BlueprintItemEntry,
  BlueprintPlacementPreview,
  SerializedBlueprint,
} from '../data/types/logistics';
import type { InventoryContainer } from '../inventory/InventoryContainer';
import type { WorldManager } from '../world/WorldManager';

function rotateOffset(
  x: number,
  y: number,
  width: number,
  height: number,
  rotation: RotationDegrees
): { rx: number; ry: number } {
  switch (rotation) {
    case 90:
      return { rx: height - 1 - y, ry: x };
    case 180:
      return { rx: width - 1 - x, ry: height - 1 - y };
    case 270:
      return { rx: y, ry: width - 1 - x };
    default:
      return { rx: x, ry: y };
  }
}

function addRotation(base: RotationDegrees, delta: RotationDegrees): RotationDegrees {
  return (((base + delta) % 360) as RotationDegrees);
}

/**
 * Basic Blueprint library supporting area capture, rotation, preview with missing material
 * and collision checks, real-material construction, and Save v8 persistence.
 */
export class BlueprintManager {
  private blueprints: SerializedBlueprint[] = [];
  private nextSeq = 1;

  clear(): void {
    this.blueprints = [];
    this.nextSeq = 1;
  }

  getAll(): ReadonlyArray<SerializedBlueprint> {
    return this.blueprints;
  }

  getById(id: string): SerializedBlueprint | null {
    return this.blueprints.find((b) => b.id === id) ?? null;
  }

  deleteBlueprint(id: string): boolean {
    const idx = this.blueprints.findIndex((b) => b.id === id);
    if (idx < 0) return false;
    this.blueprints.splice(idx, 1);
    return true;
  }

  renameBlueprint(id: string, name: string): boolean {
    const bp = this.getById(id);
    const cleaned = name.trim().slice(0, 32);
    if (!bp || !cleaned) return false;
    bp.name = cleaned;
    return true;
  }

  mirrorBlueprint(id: string): boolean {
    const bp = this.getById(id);
    if (!bp) return false;
    for (const e of bp.entries) {
      const def = getBuildingDef(e.buildingId);
      const fp = def ? getRotatedFootprint(def, e.rotation) : { width: 1, height: 1 };
      e.relTx = Math.max(0, bp.width - e.relTx - fp.width);
      if (e.rotation === 0) e.rotation = 180;
      else if (e.rotation === 180) e.rotation = 0;
    }
    if (!bp.name.endsWith('(M)')) {
      bp.name = `${bp.name.slice(0, 28)} (M)`;
    }
    return true;
  }

  captureArea(
    world: WorldManager,
    txA: number,
    tyA: number,
    txB: number,
    tyB: number,
    name: string
  ): { ok: boolean; blueprint?: SerializedBlueprint; reason?: string } {
    const maxSlots = world.research.getModifiers().maxBlueprints;
    if (this.blueprints.length >= maxSlots) {
      return {
        ok: false,
        reason: `Blueprint limit reached (${this.blueprints.length}/${maxSlots}). Research Logistics tech for more slots.`,
      };
    }

    const minTx = Math.min(txA, txB);
    const maxTx = Math.max(txA, txB);
    const minTy = Math.min(tyA, tyB);
    const maxTy = Math.max(tyA, tyB);

    const seenIds = new Set<string>();
    const entries: BlueprintItemEntry[] = [];

    for (const obj of world.placedObjects.getAllObjects()) {
      if (seenIds.has(obj.id)) continue;
      if (obj.tx < minTx || obj.tx > maxTx || obj.ty < minTy || obj.ty > maxTy) continue;
      seenIds.add(obj.id);
      const node = world.logistics.getNode(obj.id);
      entries.push({
        relTx: obj.tx - minTx,
        relTy: obj.ty - minTy,
        buildingId: obj.buildingId,
        rotation: obj.rotation,
        config: node
          ? {
              splitterPriority: node.config.splitterPriority,
              mergerPriority: node.config.mergerPriority,
              filterMode: node.config.filterMode,
              filterItemIds: [...node.config.filterItemIds],
              filteredDirOffset: node.config.filteredDirOffset,
              overflowEnabled: node.config.overflowEnabled,
              maxUndergroundDistance: node.config.maxUndergroundDistance,
              autoInsertEnabled: node.config.autoInsertEnabled,
              autoExtractEnabled: node.config.autoExtractEnabled,
              storagePriority: node.config.storagePriority,
              storageLimitTotal: node.config.storageLimitTotal,
              machineAutoInput: node.config.machineAutoInput,
              machineAutoOutput: node.config.machineAutoOutput,
            }
          : undefined,
      });
    }

    if (entries.length === 0) {
      return { ok: false, reason: 'No placed buildings or conveyors found in selected area.' };
    }

    // Normalize top-left to (0, 0)
    const originX = Math.min(...entries.map((e) => e.relTx));
    const originY = Math.min(...entries.map((e) => e.relTy));
    let width = 1;
    let height = 1;
    for (const e of entries) {
      e.relTx -= originX;
      e.relTy -= originY;
      const def = getBuildingDef(e.buildingId);
      const fp = def ? getRotatedFootprint(def, e.rotation) : { width: 1, height: 1 };
      width = Math.max(width, e.relTx + fp.width);
      height = Math.max(height, e.relTy + fp.height);
    }

    const id = `bp_${this.nextSeq++}`;
    const bp: SerializedBlueprint = {
      id,
      name: name.trim().slice(0, 32) || `Layout #${this.nextSeq - 1}`,
      width,
      height,
      createdAt: Date.now(),
      entries,
    };
    this.blueprints.push(bp);
    return { ok: true, blueprint: bp };
  }

  previewPlacement(
    blueprintId: string,
    anchorTx: number,
    anchorTy: number,
    rotation: RotationDegrees,
    world: WorldManager,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): BlueprintPlacementPreview | null {
    const bp = this.getById(blueprintId);
    if (!bp) return null;

    const resolvedEntries: BlueprintPlacementPreview['resolvedEntries'] = [];
    const reqMap = new Map<string, number>();
    let conflictCount = 0;

    for (const entry of bp.entries) {
      const def = getBuildingDef(entry.buildingId);
      if (!def) continue;
      const off = rotateOffset(entry.relTx, entry.relTy, bp.width, bp.height, rotation);
      const tx = anchorTx + off.rx;
      const ty = anchorTy + off.ry;
      const rot = def.rules.rotatable ? addRotation(entry.rotation, rotation) : entry.rotation;
      const check = validateBuildingPlacement(def, tx, ty, rot, world, null);
      if (!check.valid) conflictCount++;
      resolvedEntries.push({
        tx,
        ty,
        buildingId: entry.buildingId,
        rotation: rot,
        valid: check.valid,
        reason: check.reason ?? undefined,
        config: entry.config,
      });

      if (check.valid) {
        // Count item stack or raw material cost
        if (inventory.countItem(entry.buildingId) > 0) {
          reqMap.set(entry.buildingId, (reqMap.get(entry.buildingId) ?? 0) + 1);
        } else {
          for (const c of def.cost) {
            reqMap.set(c.itemId, (reqMap.get(c.itemId) ?? 0) + c.quantity);
          }
        }
      }
    }

    const requiredMaterials = Array.from(reqMap.entries()).map(([itemId, required]) => {
      const available = unlimitedResources ? required : inventory.countItem(itemId);
      return {
        itemId,
        required,
        available,
        missing: Math.max(0, required - available),
      };
    });

    const hasValidSlot = resolvedEntries.some((e) => e.valid);
    const canConstructAll =
      hasValidSlot &&
      conflictCount === 0 &&
      (unlimitedResources || requiredMaterials.every((m) => m.missing === 0));

    return {
      blueprintId,
      anchorTx,
      anchorTy,
      rotation,
      resolvedEntries,
      requiredMaterials,
      canConstructAny: hasValidSlot,
      canConstructAll,
      conflictCount,
    };
  }

  /**
   * Places every valid non-conflicting entry that the player can afford using real materials
   * (either building item stack or raw crafting materials) unless unlimited testing mode is active.
   */
  constructBlueprint(
    blueprintId: string,
    anchorTx: number,
    anchorTy: number,
    rotation: RotationDegrees,
    world: WorldManager,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): { ok: boolean; placedCount: number; skippedCount: number; reason?: string } {
    const preview = this.previewPlacement(
      blueprintId,
      anchorTx,
      anchorTy,
      rotation,
      world,
      inventory,
      unlimitedResources
    );
    if (!preview) return { ok: false, placedCount: 0, skippedCount: 0, reason: 'Blueprint not found.' };

    let placedCount = 0;
    let skippedCount = 0;

    for (const entry of preview.resolvedEntries) {
      if (!entry.valid) {
        skippedCount++;
        continue;
      }
      const def = getBuildingDef(entry.buildingId);
      if (!def) {
        skippedCount++;
        continue;
      }

      // Check real material cost before committing placement
      const hasItem = inventory.countItem(entry.buildingId) > 0;
      const canAffordMats = def.cost.every((c) => inventory.countItem(c.itemId) >= c.quantity);
      if (!unlimitedResources && !hasItem && !canAffordMats) {
        skippedCount++;
        continue;
      }

      const obj = world.placedObjects.addObject(entry.buildingId, entry.tx, entry.ty, entry.rotation);
      if (!obj) {
        skippedCount++;
        continue;
      }

      if (!unlimitedResources) {
        if (hasItem) {
          inventory.removeItem(entry.buildingId, 1);
        } else {
          for (const c of def.cost) {
            inventory.removeItem(c.itemId, c.quantity);
          }
        }
      }

      if (def.rules.machineType) {
        world.machineManager.registerFromPlacedObject(obj);
      }
      world.logistics.syncObjectAdded(obj, entry.config);
      world.power.syncObjectAdded(obj);
      world.fluids.syncObjectAdded(obj);
      placedCount++;
    }

    if (placedCount > 0) {
      world.logistics.markDirty();
      return { ok: true, placedCount, skippedCount };
    }
    return {
      ok: false,
      placedCount: 0,
      skippedCount,
      reason: skippedCount > 0 ? 'Missing materials or blocked by terrain/structures.' : 'Nothing to build.',
    };
  }

  serialize(): SerializedBlueprint[] {
    return this.blueprints.map((bp) => ({
      ...bp,
      entries: bp.entries.map((e) => ({
        ...e,
        config: e.config ? { ...e.config, filterItemIds: e.config.filterItemIds ? [...e.config.filterItemIds] : undefined } : undefined,
      })),
    }));
  }

  hydrate(entries?: ReadonlyArray<SerializedBlueprint> | null): void {
    this.clear();
    if (!Array.isArray(entries)) return;
    let maxSeq = 0;
    for (const raw of entries) {
      if (!raw || typeof raw.id !== 'string' || !Array.isArray(raw.entries)) continue;
      this.blueprints.push({
        id: raw.id,
        name: typeof raw.name === 'string' && raw.name ? raw.name : 'Saved Blueprint',
        width: Math.max(1, Math.floor(raw.width || 1)),
        height: Math.max(1, Math.floor(raw.height || 1)),
        createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
        entries: raw.entries.map((e: BlueprintItemEntry) => ({
          relTx: Math.floor(e.relTx || 0),
          relTy: Math.floor(e.relTy || 0),
          buildingId: String(e.buildingId),
          rotation: e.rotation === 90 || e.rotation === 180 || e.rotation === 270 ? e.rotation : 0,
          config: e.config ? { ...e.config } : undefined,
        })),
      });
      const m = /(\d+)$/.exec(raw.id);
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
    }
    this.nextSeq = Math.max(1, maxSeq + 1);
  }
}
