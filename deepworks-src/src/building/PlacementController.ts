import { getBuildingDef, getNextRotation } from '../data/registries/BuildingRegistry';
import { getItemDef } from '../data/registries/ItemRegistry';
import type {
  BuildingDefinition,
  BuildingMaterialRequirement,
  RotationDegrees,
} from '../data/types/building';
import type { Player } from '../player/Player';
import type { DropManager } from '../world/DropManager';
import type { WorldManager } from '../world/WorldManager';
import type { PlacedWorldObject } from './PlacedObjectManager';
import {
  validateBuildingPlacement,
  type PlacementValidationResult,
} from './PlacementValidator';

export type PlacementMode = 'none' | 'place' | 'dismantle';
export type PlacementActivationSource = 'none' | 'hotbar' | 'menu';

export interface AffordabilityStatus {
  canAfford: boolean;
  method: 'item' | 'materials' | 'unlimited' | 'none';
  itemCount: number;
  requirements: Array<{
    itemId: string;
    name: string;
    required: number;
    available: number;
  }>;
}

export interface PlacementInspection {
  def: BuildingDefinition;
  anchorTx: number;
  anchorTy: number;
  rotation: RotationDegrees;
  validation: PlacementValidationResult;
  affordability: AffordabilityStatus;
}

export interface ExecutePlacementResult {
  ok: boolean;
  reason?: string;
  object?: PlacedWorldObject;
  def?: BuildingDefinition;
  paymentMethod?: 'item' | 'materials' | 'unlimited';
}

export interface ExecuteDismantleResult {
  ok: boolean;
  reason?: string;
  object?: PlacedWorldObject;
  def?: BuildingDefinition;
  recovered?: BuildingMaterialRequirement[];
}

/**
 * Coordinates universal placement & dismantle mode, preview coordinates, rotation,
 * atomic material consumption (crafted item stack OR direct raw materials),
 * and full material recovery upon dismantling.
 */
export class PlacementController {
  private mode: PlacementMode = 'none';
  private activationSource: PlacementActivationSource = 'none';
  private selectedBuildingId: string | null = null;
  private rotation: RotationDegrees = 0;
  private anchorTx = 0;
  private anchorTy = 0;

  getMode(): PlacementMode {
    return this.mode;
  }

  getActivationSource(): PlacementActivationSource {
    return this.activationSource;
  }

  getSelectedBuildingId(): string | null {
    return this.selectedBuildingId;
  }

  getRotation(): RotationDegrees {
    return this.rotation;
  }

  getAnchor(): { tx: number; ty: number } {
    return { tx: this.anchorTx, ty: this.anchorTy };
  }

  enterPlaceMode(buildingId: string, source: PlacementActivationSource = 'menu'): boolean {
    const def = getBuildingDef(buildingId);
    if (!def) return false;
    const sameBuilding = this.selectedBuildingId === buildingId;
    this.mode = 'place';
    this.activationSource = source;
    this.selectedBuildingId = buildingId;
    if (!sameBuilding || !def.rules.rotatable) {
      this.rotation = 0;
    }
    return true;
  }

  enterDismantleMode(): void {
    if (this.mode === 'dismantle') {
      this.cancelMode();
      return;
    }
    this.mode = 'dismantle';
    this.activationSource = 'menu';
    this.selectedBuildingId = null;
    this.rotation = 0;
  }

  cancelMode(): void {
    this.mode = 'none';
    this.activationSource = 'none';
    this.selectedBuildingId = null;
    this.rotation = 0;
  }

  setTargetTile(tx: number, ty: number): void {
    this.anchorTx = Math.floor(tx);
    this.anchorTy = Math.floor(ty);
  }

  /**
   * Shifts the multi-tile footprint so cursor tile sits smoothly around its center/bottom-center
   * for natural placement feel.
   */
  setAnchorFromCursorTile(cursorTx: number, cursorTy: number): void {
    if (this.mode === 'place' && this.selectedBuildingId) {
      const def = getBuildingDef(this.selectedBuildingId);
      if (def) {
        const swap = this.rotation === 90 || this.rotation === 270;
        const w = swap ? def.rules.footprint.height : def.rules.footprint.width;
        const h = swap ? def.rules.footprint.width : def.rules.footprint.height;
        this.anchorTx = Math.floor(cursorTx - Math.floor((w - 1) * 0.5));
        this.anchorTy = Math.floor(cursorTy - (h - 1));
        return;
      }
    }
    this.anchorTx = Math.floor(cursorTx);
    this.anchorTy = Math.floor(cursorTy);
  }

  rotate(): RotationDegrees {
    if (this.mode !== 'place' || !this.selectedBuildingId) return this.rotation;
    const def = getBuildingDef(this.selectedBuildingId);
    if (!def) return this.rotation;
    this.rotation = getNextRotation(def, this.rotation);
    return this.rotation;
  }

  getAffordability(
    player: Player,
    buildingId: string,
    unlimitedResources = false
  ): AffordabilityStatus {
    const def = getBuildingDef(buildingId);
    if (!def) {
      return { canAfford: false, method: 'none', itemCount: 0, requirements: [] };
    }

    const itemCount = player.inventory.countItem(def.id);
    const requirements = def.cost.map((req) => ({
      itemId: req.itemId,
      name: getItemDef(req.itemId).name,
      required: req.quantity,
      available: player.inventory.countItem(req.itemId),
    }));

    if (unlimitedResources) {
      return {
        canAfford: true,
        method: 'unlimited',
        itemCount,
        requirements,
      };
    }

    const hasRawMaterials =
      requirements.length > 0 && requirements.every((r) => r.available >= r.required);

    if (itemCount >= 1) {
      return {
        canAfford: true,
        method: 'item',
        itemCount,
        requirements,
      };
    }
    if (hasRawMaterials) {
      return {
        canAfford: true,
        method: 'materials',
        itemCount,
        requirements,
      };
    }
    return {
      canAfford: false,
      method: 'none',
      itemCount,
      requirements,
    };
  }

  inspectPlacement(
    world: WorldManager,
    player: Player,
    unlimitedResources = false
  ): PlacementInspection | null {
    if (this.mode !== 'place' || !this.selectedBuildingId) return null;
    const def = getBuildingDef(this.selectedBuildingId);
    if (!def) return null;

    const validation = validateBuildingPlacement(
      def,
      this.anchorTx,
      this.anchorTy,
      this.rotation,
      world,
      null
    );
    const affordability = this.getAffordability(player, def.id, unlimitedResources);
    return {
      def,
      anchorTx: this.anchorTx,
      anchorTy: this.anchorTy,
      rotation: this.rotation,
      validation,
      affordability,
    };
  }

  tryConfirmPlacement(
    world: WorldManager,
    player: Player,
    unlimitedResources = false
  ): ExecutePlacementResult {
    const info = this.inspectPlacement(world, player, unlimitedResources);
    if (!info) {
      return { ok: false, reason: 'No placeable structure selected.' };
    }
    if (!info.validation.valid) {
      return { ok: false, reason: info.validation.reason ?? 'Invalid placement location.' };
    }
    if (!info.affordability.canAfford) {
      return { ok: false, reason: `Missing required materials for ${info.def.name}.` };
    }

    // Consume cost atomically ONLY after validation succeeds
    let paymentMethod: 'item' | 'materials' | 'unlimited' = 'item';
    if (info.affordability.method === 'unlimited') {
      paymentMethod = 'unlimited';
    } else if (info.affordability.method === 'item') {
      const selectedStack = player.getSelectedHotbarStack();
      if (selectedStack && selectedStack.itemId === info.def.id) {
        player.inventory.removeFromSlot(player.selectedHotbarIndex, 1);
      } else {
        player.inventory.removeItem(info.def.id, 1);
      }
      paymentMethod = 'item';
    } else {
      // Pre-verified above that every ingredient is available
      for (const req of info.def.cost) {
        player.inventory.removeItem(req.itemId, req.quantity);
      }
      paymentMethod = 'materials';
    }

    const obj = world.placedObjects.addObject(
      info.def.id,
      info.anchorTx,
      info.anchorTy,
      info.rotation
    );
    if (!obj) {
      return { ok: false, reason: 'Failed registering structure in world.' };
    }
    if (info.def.rules.machineType) {
      world.machineManager.registerFromPlacedObject(obj);
    }
    world.logistics.syncObjectAdded(obj);
    world.power.syncObjectAdded(obj);
    world.fluids.syncObjectAdded(obj);

    return {
      ok: true,
      object: obj,
      def: info.def,
      paymentMethod,
    };
  }

  inspectDismantleTarget(
    tx: number,
    ty: number,
    world: WorldManager,
    _player?: Player | null
  ): {
    target: PlacedWorldObject | null;
    inReach: boolean;
    canDismantle: boolean;
    reason: string | null;
  } {
    const obj = world.placedObjects.getObjectAtTile(tx, ty);
    if (!obj) {
      return { target: null, inReach: false, canDismantle: false, reason: null };
    }

    const def = getBuildingDef(obj.buildingId);
    if (
      def?.rules.requiresEmptyContainerToDismantle &&
      (obj.container?.hasAnyItems() || world.machineManager.hasAnyStoredItems(obj.id))
    ) {
      return {
        target: obj,
        inReach: true,
        canDismantle: false,
        reason: `Empty ${obj.label} before dismantling.`,
      };
    }

    return {
      target: obj,
      inReach: true,
      canDismantle: true,
      reason: `Dismantle ${obj.label}`,
    };
  }

  tryDismantleAt(
    tx: number,
    ty: number,
    world: WorldManager,
    player: Player,
    drops?: DropManager
  ): ExecuteDismantleResult {
    const check = this.inspectDismantleTarget(tx, ty, world, player);
    if (!check.target) {
      return { ok: false, reason: 'No placed structure at target location.' };
    }
    if (!check.inReach || !check.canDismantle) {
      return { ok: false, reason: check.reason ?? 'Cannot dismantle structure.' };
    }

    const def = getBuildingDef(check.target.buildingId);
    if (!def) {
      return { ok: false, reason: 'Unknown building definition.' };
    }

    const rem = world.placedObjects.removeObject(check.target.id);
    if (!rem.ok || !rem.removed) {
      return { ok: false, reason: rem.reason ?? 'Unable to remove structure.' };
    }
    if (def.rules.machineType) {
      world.machineManager.unregister(check.target.id);
    }
    const transitItems = world.logistics.syncObjectRemoved(check.target.id);
    for (const ti of transitItems) {
      player.inventory.addItem(ti.itemId, 1);
    }
    const recoveredFuel = world.power.syncObjectRemoved(check.target.id);
    for (const rf of recoveredFuel) {
      player.inventory.addItem(rf.itemId, rf.quantity);
    }
    world.fluids.syncObjectRemoved(check.target.id);

    const tilePx = world.getConfig().tileSizePx;
    const dropX = check.target.tx * tilePx + tilePx * 0.5;
    const dropY = check.target.ty * tilePx + tilePx * 0.5;

    for (const mat of def.dismantleRecovery) {
      const addRes = player.inventory.addItem(mat.itemId, mat.quantity);
      if (addRes.remainder > 0 && drops) {
        const itemDef = getItemDef(mat.itemId);
        drops.spawnDrop(
          mat.itemId,
          itemDef.name,
          itemDef.colorHex,
          dropX,
          dropY,
          addRes.remainder
        );
      }
    }

    return {
      ok: true,
      object: rem.removed,
      def,
      recovered: def.dismantleRecovery,
    };
  }
}
