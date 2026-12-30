import { getBuildingDef, getRotatedFootprint } from '../data/registries/BuildingRegistry';
import type {
  BuildingMaterialRequirement,
  PlacedObjectState,
  RotationDegrees,
} from '../data/types/building';
import type { SerializedInventoryState } from '../inventory/InventoryContainer';
import { InventoryContainer } from '../inventory/InventoryContainer';
import type { WorldManager } from '../world/WorldManager';

export interface PlacedWorldObject {
  id: string;
  buildingId: string;
  tx: number;
  ty: number;
  rotation: RotationDegrees;
  label: string;
  state: PlacedObjectState;
  container?: InventoryContainer;
}

export interface SerializedPlacedObject {
  id: string;
  buildingId: string;
  tx: number;
  ty: number;
  rotation: RotationDegrees;
  label: string;
  state?: PlacedObjectState;
  inventory?: SerializedInventoryState;
}

export interface ObjectInteractResult {
  kind: 'storage' | 'machine' | 'door' | 'switch' | 'none';
  object: PlacedWorldObject;
  message: string;
}

/**
 * Single authoritative runtime registry for every player-placed structure, lighting fixture,
 * storage container, utility door/switch, decoration, and Phase 6 machinery placeholder.
 * Indexed by multi-tile rotated footprint so queries work seamlessly across chunk seams.
 */
export class PlacedObjectManager {
  private readonly objectsById = new Map<string, PlacedWorldObject>();
  private readonly tileLookup = new Map<string, string>();
  private nextObjNum = 1;

  clear(): void {
    this.objectsById.clear();
    this.tileLookup.clear();
    this.nextObjNum = 1;
  }

  getAllObjects(): PlacedWorldObject[] {
    return Array.from(this.objectsById.values());
  }

  getObjectById(id: string): PlacedWorldObject | null {
    return this.objectsById.get(id) ?? null;
  }

  getObjectAtTile(tx: number, ty: number): PlacedWorldObject | null {
    const id = this.tileLookup.get(`${tx},${ty}`);
    return id ? (this.objectsById.get(id) ?? null) : null;
  }

  getStorageObjects(): PlacedWorldObject[] {
    const list: PlacedWorldObject[] = [];
    for (const obj of this.objectsById.values()) {
      if (obj.container) list.push(obj);
    }
    return list;
  }

  findNearestStorageObject(
    worldX: number,
    worldY: number,
    tileSizePx: number,
    maxDistPx = 64
  ): PlacedWorldObject | null {
    return this.findNearestObject(worldX, worldY, tileSizePx, maxDistPx, (obj) => Boolean(obj.container));
  }

  findNearestMachineObject(
    worldX: number,
    worldY: number,
    tileSizePx: number,
    maxDistPx = 68
  ): PlacedWorldObject | null {
    return this.findNearestObject(worldX, worldY, tileSizePx, maxDistPx, (obj) => {
      const def = getBuildingDef(obj.buildingId);
      return Boolean(def?.rules.machineType);
    });
  }

  findNearestInteractable(
    worldX: number,
    worldY: number,
    tileSizePx: number,
    maxDistPx = 68
  ): PlacedWorldObject | null {
    return this.findNearestObject(worldX, worldY, tileSizePx, maxDistPx, (obj) => {
      const def = getBuildingDef(obj.buildingId);
      if (!def) return false;
      return Boolean(obj.container || def.rules.machineType || def.rules.isToggleableDoor || def.rules.isSwitch);
    });
  }

  findNearestObject(
    worldX: number,
    worldY: number,
    tileSizePx: number,
    maxDistPx = 64,
    predicate?: (obj: PlacedWorldObject) => boolean
  ): PlacedWorldObject | null {
    let best: PlacedWorldObject | null = null;
    let bestDist = maxDistPx;
    for (const obj of this.objectsById.values()) {
      if (predicate && !predicate(obj)) continue;
      const def = getBuildingDef(obj.buildingId);
      const fp = def ? getRotatedFootprint(def, obj.rotation) : { width: 1, height: 1 };
      const minX = obj.tx * tileSizePx;
      const minY = obj.ty * tileSizePx;
      const maxX = minX + fp.width * tileSizePx;
      const maxY = minY + fp.height * tileSizePx;
      const closestX = Math.max(minX, Math.min(maxX, worldX));
      const closestY = Math.max(minY, Math.min(maxY, worldY));
      const d = Math.hypot(closestX - worldX, closestY - worldY);
      if (d <= bestDist) {
        bestDist = d;
        best = obj;
      }
    }
    return best;
  }

  isSolidAt(tx: number, ty: number): boolean {
    const obj = this.getObjectAtTile(tx, ty);
    if (!obj) return false;
    const def = getBuildingDef(obj.buildingId);
    if (!def || !def.rules.blocksPlayerCollision) return false;
    if (def.rules.isToggleableDoor && obj.state.open) return false;
    return true;
  }

  isPlatformAt(tx: number, ty: number): boolean {
    const obj = this.getObjectAtTile(tx, ty);
    if (!obj) return false;
    const def = getBuildingDef(obj.buildingId);
    return Boolean(def?.rules.isOneWayPlatform);
  }

  isClimbableAt(tx: number, ty: number): boolean {
    const obj = this.getObjectAtTile(tx, ty);
    if (!obj) return false;
    const def = getBuildingDef(obj.buildingId);
    return Boolean(def?.rules.isClimbable);
  }

  addObject(
    buildingId: string,
    tx: number,
    ty: number,
    rotation: RotationDegrees = 0,
    customLabel?: string,
    explicitId?: string,
    explicitState?: PlacedObjectState
  ): PlacedWorldObject | null {
    const def = getBuildingDef(buildingId);
    if (!def) return null;

    const fp = getRotatedFootprint(def, rotation);
    for (let dy = 0; dy < fp.height; dy++) {
      for (let dx = 0; dx < fp.width; dx++) {
        if (this.tileLookup.has(`${tx + dx},${ty + dy}`)) {
          return null;
        }
      }
    }

    const id = explicitId ?? `obj_${this.nextObjNum++}`;
    const storageCount = this.getStorageObjects().length;
    const defaultLabel = def.rules.storageSlots ? `${def.name} #${storageCount + 1}` : def.name;
    const container =
      typeof def.rules.storageSlots === 'number' && def.rules.storageSlots > 0
        ? new InventoryContainer(def.rules.storageSlots)
        : undefined;

    const obj: PlacedWorldObject = {
      id,
      buildingId,
      tx: Math.floor(tx),
      ty: Math.floor(ty),
      rotation,
      label: customLabel ?? defaultLabel,
      state: explicitState ? { ...explicitState } : {},
      container,
    };

    this.objectsById.set(id, obj);
    for (let dy = 0; dy < fp.height; dy++) {
      for (let dx = 0; dx < fp.width; dx++) {
        this.tileLookup.set(`${obj.tx + dx},${obj.ty + dy}`, id);
      }
    }
    return obj;
  }

  removeObject(
    id: string,
    forceIgnoreContainer = false
  ): { ok: boolean; removed?: PlacedWorldObject; reason?: string } {
    const obj = this.objectsById.get(id);
    if (!obj) return { ok: false, reason: 'Structure not found.' };
    const def = getBuildingDef(obj.buildingId);
    if (
      !forceIgnoreContainer &&
      def?.rules.requiresEmptyContainerToDismantle &&
      obj.container?.hasAnyItems()
    ) {
      return { ok: false, reason: `Empty ${obj.label} before dismantling.` };
    }

    const fp = def ? getRotatedFootprint(def, obj.rotation) : { width: 1, height: 1 };
    for (let dy = 0; dy < fp.height; dy++) {
      for (let dx = 0; dx < fp.width; dx++) {
        this.tileLookup.delete(`${obj.tx + dx},${obj.ty + dy}`);
      }
    }
    this.objectsById.delete(id);
    return { ok: true, removed: obj };
  }

  toggleObjectInteraction(id: string): ObjectInteractResult | null {
    const obj = this.objectsById.get(id);
    if (!obj) return null;
    const def = getBuildingDef(obj.buildingId);
    if (!def) return null;

    if (def.rules.machineType) {
      return {
        kind: 'machine',
        object: obj,
        message: `Opened ${obj.label}`,
      };
    }

    if (obj.container) {
      return {
        kind: 'storage',
        object: obj,
        message: `Opened ${obj.label}`,
      };
    }

    if (def.rules.isToggleableDoor) {
      obj.state.open = !obj.state.open;
      return {
        kind: 'door',
        object: obj,
        message: obj.state.open ? `${obj.label} Opened` : `${obj.label} Closed`,
      };
    }

    if (def.rules.isSwitch) {
      obj.state.active = !obj.state.active;
      return {
        kind: 'switch',
        object: obj,
        message: obj.state.active ? `${obj.label}: ON` : `${obj.label}: OFF`,
      };
    }

    return {
      kind: 'none',
      object: obj,
      message: obj.label,
    };
  }

  insertIntoObject(objectId: string, itemId: string, quantity = 1): { added: number; remainder: number } {
    const obj = this.objectsById.get(objectId);
    if (!obj?.container) return { added: 0, remainder: Math.max(0, quantity) };
    return obj.container.addItem(itemId, quantity);
  }

  extractFromObject(objectId: string, itemId: string, quantity = 1): boolean {
    const obj = this.objectsById.get(objectId);
    if (!obj?.container) return false;
    return obj.container.removeItem(itemId, quantity);
  }

  /**
   * When a terrain block is mined away directly beneath a floor-dependent fixture
   * (non-storage lighting or switch), detach fixtures that lost all support so items
   * never float mysteriously in empty void.
   */
  detachUnsupportedAround(
    minedTx: number,
    minedTy: number,
    world: WorldManager
  ): Array<{ object: PlacedWorldObject; recovery: BuildingMaterialRequirement[] }> {
    const detached: Array<{ object: PlacedWorldObject; recovery: BuildingMaterialRequirement[] }> = [];
    const checkCoords: Array<[number, number]> = [
      [minedTx, minedTy - 1],
      [minedTx - 1, minedTy],
      [minedTx + 1, minedTy],
      [minedTx, minedTy + 1],
    ];
    const checkedIds = new Set<string>();

    for (const [cx, cy] of checkCoords) {
      const obj = this.getObjectAtTile(cx, cy);
      if (!obj || checkedIds.has(obj.id)) continue;
      checkedIds.add(obj.id);
      const def = getBuildingDef(obj.buildingId);
      if (!def || obj.container?.hasAnyItems()) continue;
      if (def.category !== 'lighting' && !def.rules.isSwitch) continue;

      const hasBackwall = world.getWall(obj.tx, obj.ty) !== 0;
      const hasAdjacentSolid =
        world.isSolidCollision(obj.tx, obj.ty + 1) ||
        world.isSolidCollision(obj.tx - 1, obj.ty) ||
        world.isSolidCollision(obj.tx + 1, obj.ty) ||
        world.isSolidCollision(obj.tx, obj.ty - 1);

      if (!hasBackwall && !hasAdjacentSolid) {
        const rem = this.removeObject(obj.id);
        if (rem.ok && rem.removed) {
          detached.push({
            object: rem.removed,
            recovery: def.dismantleRecovery,
          });
        }
      }
    }

    return detached;
  }

  renameObject(id: string, nextLabel: string): boolean {
    const obj = this.objectsById.get(id);
    if (!obj) return false;
    const cleaned = nextLabel.trim().slice(0, 32);
    if (!cleaned) return false;
    obj.label = cleaned;
    return true;
  }

  /**
   * Seeds the Outpost starting Supply Crate with starter survival and construction materials
   * on brand-new world creation.
   */
  seedStarterOutpostCrate(world: WorldManager): PlacedWorldObject | null {
    const anchor = world.getOutpostAnchor();
    const crateTx = anchor.beaconTx - 2;
    const crateTy = anchor.floorTy - 1;
    const existing = this.getObjectAtTile(crateTx, crateTy);
    if (existing) return existing;

    const crate = this.addObject('storage_crate', crateTx, crateTy, 0, 'Outpost Supply Crate');
    if (crate?.container) {
      crate.container.addItem('wood', 16);
      crate.container.addItem('coal', 10);
      crate.container.addItem('iron_ore', 8);
      crate.container.addItem('copper_ore', 6);
      crate.container.addItem('torch', 6);
      crate.container.addItem('timber_platform', 4);
      crate.container.addItem('iron_ladder', 3);
      return crate;
    }
    return null;
  }

  /**
   * Seeds the full Abandoned Mining Outpost base experience:
   * shelter supply crate, expedition bench, damaged coal generator, basic mining drill
   * awaiting fuel/maintenance, partially broken conveyor track, and shelter lanterns.
   */
  seedStarterOutpost(world: WorldManager): void {
    const anchor = world.getOutpostAnchor();
    const floorTy = anchor.floorTy;
    const ax = anchor.anchorTx;

    this.seedStarterOutpostCrate(world);

    // Expedition workbench inside shelter
    if (!this.getObjectAtTile(ax - 2, floorTy - 1)) {
      this.addObject('explorer_bench', ax - 2, floorTy - 1, 0, 'Expedition Workbench', undefined, {
        note: 'Leftover field station from the prior survey crew.',
      });
    }

    // Shelter wall torches illuminating the base
    if (!this.getObjectAtTile(ax - 6, floorTy - 3)) {
      this.addObject('torch', ax - 6, floorTy - 3, 0, 'Outpost Lantern');
    }
    if (!this.getObjectAtTile(ax + 6, floorTy - 3)) {
      this.addObject('torch', ax + 6, floorTy - 3, 0, 'Mine Entrance Lantern');
    }

    // Damaged coal generator (atmospheric starter fixture awaiting future power grid repair)
    if (!this.getObjectAtTile(ax + 1, floorTy - 2)) {
      this.addObject('steam_generator', ax + 1, floorTy - 2, 0, 'Damaged Coal Generator', undefined, {
        damaged: true,
        note: 'Boiler casing cracked during shutdown. Reserved for future electrical network.',
      });
    }

    // Partially broken conveyor line leading toward the mine shaft entrance
    if (!this.getObjectAtTile(ax + 4, floorTy - 1)) {
      this.addObject('conveyor_belt', ax + 4, floorTy - 1, 0, 'Broken Conveyor Track', undefined, {
        damaged: true,
        note: 'Missing drive belt; marks original ore haulage line.',
      });
    }
    if (!this.getObjectAtTile(ax + 6, floorTy - 1)) {
      this.addObject('conveyor_belt', ax + 6, floorTy - 1, 0, 'Conveyor Roller Section', undefined, {
        damaged: true,
        note: 'Gap between roller sections needs future logistics retrofit.',
      });
    }

    // Starter mining drill near the right-side descending shaft requiring fuel/maintenance
    const drillTx = ax + 7;
    const drillTy = floorTy - 2;
    if (!this.getObjectAtTile(drillTx, drillTy)) {
      const drill = this.addObject('drill_rig', drillTx, drillTy, 0, 'Outpost Bore Drill', undefined, {
        maintenanceNeeded: true,
        note: 'Basic rotary drill. Load Coal or relocate directly onto ore seams to extract.',
      });
      if (drill) {
        world.machineManager.registerFromPlacedObject(drill);
      }
    }
  }

  serialize(): SerializedPlacedObject[] {
    return Array.from(this.objectsById.values()).map((obj) => ({
      id: obj.id,
      buildingId: obj.buildingId,
      tx: obj.tx,
      ty: obj.ty,
      rotation: obj.rotation,
      label: obj.label,
      state: Object.keys(obj.state).length > 0 ? { ...obj.state } : undefined,
      inventory: obj.container ? obj.container.serialize() : undefined,
    }));
  }

  hydrate(entries?: ReadonlyArray<SerializedPlacedObject> | null): void {
    this.clear();
    if (!Array.isArray(entries)) return;

    let maxSuffix = 0;
    for (const entry of entries) {
      if (!entry || typeof entry.id !== 'string' || typeof entry.buildingId !== 'string') continue;
      const def = getBuildingDef(entry.buildingId);
      if (!def) continue;

      const rot: RotationDegrees =
        entry.rotation === 90 || entry.rotation === 180 || entry.rotation === 270 ? entry.rotation : 0;
      const obj = this.addObject(
        entry.buildingId,
        Math.floor(entry.tx),
        Math.floor(entry.ty),
        rot,
        entry.label || def.name,
        entry.id,
        entry.state
      );
      if (obj && obj.container && entry.inventory) {
        obj.container.hydrate(entry.inventory);
      }
      const match = /(\d+)$/.exec(entry.id);
      if (match) {
        maxSuffix = Math.max(maxSuffix, parseInt(match[1], 10));
      }
    }
    this.nextObjNum = Math.max(this.objectsById.size + 1, maxSuffix + 1);
  }
}
