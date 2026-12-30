import type { PlacedWorldObject } from '../building/PlacedObjectManager';
import { getBuildingDef, getRotatedFootprint } from '../data/registries/BuildingRegistry';
import type { RotationDegrees } from '../data/types/building';
import {
  createDefaultLogisticsConfig,
  dirToRotation,
  dirToVec,
  oppositeDir,
  relativeDir,
  rotationToDir,
  vecToDir,
  type BeltDragPreview,
  type BeltDragSegment,
  type BeltItem,
  type CardinalDir,
  type FactoryStatsSnapshot,
  type LogisticsNodeConfig,
  type LogisticsNodeState,
  type RelativeDirOffset,
  type SerializedLogisticsState,
} from '../data/types/logistics';
import type { InventoryContainer } from '../inventory/InventoryContainer';
import type { MachineInstance } from '../machines/MachineInstance';
import type { WorldManager } from '../world/WorldManager';
import { FactoryAnalytics } from './FactoryAnalytics';
import { getLogisticsBuildingSpec } from './TransportInterface';
import { validateBuildingPlacement } from '../building/PlacementValidator';

export const MIN_BELT_ITEM_SPACING = 0.32;
const IO_TRANSFER_INTERVAL_SEC = 0.45;
const MACHINE_DIRECT_INTERVAL_SEC = 0.65;

/**
 * Single centralized logistics & automation simulation engine.
 * - Independent of camera position, zoom tier, and chunk unloading.
 * - Rebuilds connection topology and network IDs strictly when dirty.
 * - Maintains strict item spacing, atomic transfers, and zero duplication/loss.
 */
export class LogisticsManager {
  readonly analytics = new FactoryAnalytics();
  private readonly nodes = new Map<string, LogisticsNodeState>();
  private readonly tileToNodeIds = new Map<string, string>();
  private readonly inputEdges = new Map<string, string[]>();
  private readonly outputEdges = new Map<string, string[]>();
  private nextItemSeq = 1;
  private topologyDirty = true;
  private activeNetworkCount = 0;

  clear(): void {
    this.nodes.clear();
    this.tileToNodeIds.clear();
    this.inputEdges.clear();
    this.outputEdges.clear();
    this.nextItemSeq = 1;
    this.topologyDirty = true;
    this.activeNetworkCount = 0;
    this.analytics.clear();
  }

  markDirty(): void {
    this.topologyDirty = true;
  }

  getNode(objectId: string): LogisticsNodeState | null {
    return this.nodes.get(objectId) ?? null;
  }

  getAllNodes(): LogisticsNodeState[] {
    return Array.from(this.nodes.values());
  }

  getNodeAtTile(tx: number, ty: number): LogisticsNodeState | null {
    const id = this.tileToNodeIds.get(`${tx},${ty}`);
    return id ? (this.nodes.get(id) ?? null) : null;
  }

  getNetworkCount(): number {
    return this.activeNetworkCount;
  }

  getInputNeighbors(objectId: string): string[] {
    return this.inputEdges.get(objectId) ?? [];
  }

  getOutputNeighbors(objectId: string): string[] {
    return this.outputEdges.get(objectId) ?? [];
  }

  syncAllFromPlacedObjects(world: WorldManager): void {
    const presentIds = new Set<string>();
    for (const obj of world.placedObjects.getAllObjects()) {
      presentIds.add(obj.id);
      this.ensureNodeForObject(obj);
    }
    for (const id of Array.from(this.nodes.keys())) {
      if (!presentIds.has(id)) {
        this.nodes.delete(id);
      }
    }
    this.topologyDirty = true;
  }

  syncObjectAdded(obj: PlacedWorldObject, configPatch?: Partial<LogisticsNodeConfig>): void {
    const node = this.ensureNodeForObject(obj);
    if (node && configPatch) {
      node.config = createDefaultLogisticsConfig({ ...node.config, ...configPatch });
    }
    this.topologyDirty = true;
  }

  syncObjectRemoved(objectId: string): BeltItem[] {
    const node = this.nodes.get(objectId);
    if (!node) return [];
    const recovered = [...node.items];
    this.nodes.delete(objectId);
    this.topologyDirty = true;
    return recovered;
  }

  syncObjectRotated(obj: PlacedWorldObject): void {
    const node = this.nodes.get(obj.id);
    if (!node) return;
    const def = getBuildingDef(obj.buildingId);
    const fp = def ? getRotatedFootprint(def, obj.rotation) : { width: 1, height: 1 };
    node.dir = rotationToDir(obj.rotation);
    node.width = fp.width;
    node.height = fp.height;
    this.topologyDirty = true;
  }

  updateConfig(objectId: string, patch: Partial<LogisticsNodeConfig>): boolean {
    const node = this.nodes.get(objectId);
    if (!node) return false;
    node.config = {
      ...node.config,
      ...patch,
      filterItemIds: patch.filterItemIds ? [...patch.filterItemIds] : node.config.filterItemIds,
    };
    this.topologyDirty = true;
    return true;
  }

  /**
   * Upgrades a conveyor belt in place (Mk1 -> Mk2 -> Mk3), preserving items and position.
   */
  upgradeBelt(
    world: WorldManager,
    objectId: string,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): { ok: boolean; newBuildingId?: string; reason?: string } {
    const node = this.nodes.get(objectId);
    const obj = world.placedObjects.getObjectById(objectId);
    if (!node || !obj) return { ok: false, reason: 'Logistics node not found.' };
    const spec = getLogisticsBuildingSpec(node.buildingId);
    if (!spec?.upgradeToBuildingId || !spec.upgradeCost) {
      return { ok: false, reason: 'Already at maximum belt tier.' };
    }
    const nextSpec = getLogisticsBuildingSpec(spec.upgradeToBuildingId);
    const nextDef = getBuildingDef(spec.upgradeToBuildingId);
    if (!nextSpec || !nextDef) return { ok: false, reason: 'Upgrade definition unavailable.' };

    if (!unlimitedResources) {
      const hasDirect = inventory.countItem(spec.upgradeToBuildingId) > 0;
      const canPayMats = spec.upgradeCost.every((c) => inventory.countItem(c.itemId) >= c.quantity);
      if (!hasDirect && !canPayMats) {
        return { ok: false, reason: 'Insufficient materials for belt upgrade.' };
      }
      if (hasDirect) {
        inventory.removeItem(spec.upgradeToBuildingId, 1);
      } else {
        for (const c of spec.upgradeCost) {
          inventory.removeItem(c.itemId, c.quantity);
        }
      }
    }

    obj.buildingId = spec.upgradeToBuildingId;
    obj.label = nextDef.name;
    node.buildingId = spec.upgradeToBuildingId;
    node.speedTilesPerSec = nextSpec.speedTilesPerSec;
    node.tier = nextSpec.tier;
    this.topologyDirty = true;
    return { ok: true, newBuildingId: spec.upgradeToBuildingId };
  }

  /**
   * Generates an orthogonal L-shaped drag-to-build path for conveyor belts
   * with accurate per-segment orientations, validation, and material totals.
   */
  computeBeltDragPreview(
    buildingId: string,
    startTx: number,
    startTy: number,
    endTx: number,
    endTy: number,
    world: WorldManager,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): BeltDragPreview {
    const def = getBuildingDef(buildingId);
    const coords: Array<{ tx: number; ty: number }> = [];
    const dx = endTx - startTx;
    const dy = endTy - startTy;

    if (dx === 0 && dy === 0) {
      coords.push({ tx: startTx, ty: startTy });
    } else if (Math.abs(dx) >= Math.abs(dy)) {
      const stepX = dx >= 0 ? 1 : -1;
      for (let x = startTx; x !== endTx + stepX; x += stepX) {
        coords.push({ tx: x, ty: startTy });
      }
      const stepY = dy >= 0 ? 1 : -1;
      for (let y = startTy + stepY; dy !== 0 && y !== endTy + stepY; y += stepY) {
        coords.push({ tx: endTx, ty: y });
      }
    } else {
      const stepY = dy >= 0 ? 1 : -1;
      for (let y = startTy; y !== endTy + stepY; y += stepY) {
        coords.push({ tx: startTx, ty: y });
      }
      const stepX = dx >= 0 ? 1 : -1;
      for (let x = startTx + stepX; dx !== 0 && x !== endTx + stepX; x += stepX) {
        coords.push({ tx: x, ty: endTy });
      }
    }

    const capped = coords.slice(0, 48);
    const segments: BeltDragSegment[] = [];
    let validCount = 0;
    let blockedCount = 0;

    for (let i = 0; i < capped.length; i++) {
      const c = capped[i];
      let dir: CardinalDir = 'right';
      if (i < capped.length - 1) {
        dir = vecToDir(capped[i + 1].tx - c.tx, capped[i + 1].ty - c.ty);
      } else if (i > 0) {
        dir = vecToDir(c.tx - capped[i - 1].tx, c.ty - capped[i - 1].ty);
      }
      const rot = dirToRotation(dir);
      const check = def
        ? validateBuildingPlacement(def, c.tx, c.ty, rot, world, null)
        : { valid: false, reason: 'Invalid belt type.' };

      if (check.valid) validCount++;
      else blockedCount++;

      segments.push({
        tx: c.tx,
        ty: c.ty,
        rotation: rot,
        buildingId,
        valid: check.valid,
        reason: check.reason ?? undefined,
      });
    }

    const costMap = new Map<string, number>();
    if (def && validCount > 0) {
      const inBag = inventory.countItem(buildingId);
      const craftCount = Math.max(0, validCount - inBag);
      if (inBag > 0 && validCount > 0) {
        costMap.set(buildingId, Math.min(inBag, validCount));
      }
      if (craftCount > 0) {
        for (const c of def.cost) {
          costMap.set(c.itemId, (costMap.get(c.itemId) ?? 0) + c.quantity * craftCount);
        }
      }
    }

    const totalCost = Array.from(costMap.entries()).map(([itemId, quantity]) => ({ itemId, quantity }));
    const canAfford =
      unlimitedResources ||
      validCount === 0 ||
      totalCost.every((c) => inventory.countItem(c.itemId) >= c.quantity);

    return {
      buildingId,
      segments,
      validCount,
      blockedCount,
      totalCost,
      canAfford,
    };
  }

  constructBeltDragRun(
    preview: BeltDragPreview,
    world: WorldManager,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): { ok: boolean; placedCount: number; skippedCount: number; reason?: string } {
    const def = getBuildingDef(preview.buildingId);
    if (!def) return { ok: false, placedCount: 0, skippedCount: preview.segments.length, reason: 'Unknown belt.' };

    let placedCount = 0;
    let skippedCount = 0;

    for (const seg of preview.segments) {
      if (!seg.valid) {
        skippedCount++;
        continue;
      }
      const hasItem = inventory.countItem(seg.buildingId) > 0;
      const canCraft = def.cost.every((c) => inventory.countItem(c.itemId) >= c.quantity);
      if (!unlimitedResources && !hasItem && !canCraft) {
        skippedCount++;
        continue;
      }

      const obj = world.placedObjects.addObject(seg.buildingId, seg.tx, seg.ty, seg.rotation);
      if (!obj) {
        skippedCount++;
        continue;
      }
      if (!unlimitedResources) {
        if (hasItem) {
          inventory.removeItem(seg.buildingId, 1);
        } else {
          for (const c of def.cost) {
            inventory.removeItem(c.itemId, c.quantity);
          }
        }
      }
      this.syncObjectAdded(obj);
      placedCount++;
    }

    if (placedCount > 0) {
      this.topologyDirty = true;
      return { ok: true, placedCount, skippedCount };
    }
    return {
      ok: false,
      placedCount: 0,
      skippedCount,
      reason: skippedCount > 0 ? 'Missing materials or blocked tiles.' : 'No valid tiles in path.',
    };
  }

  /**
   * Advances the entire logistics network uniformly by `dtSeconds`.
   */
  step(dtSeconds: number, world: WorldManager): void {
    if (dtSeconds <= 0) return;

    if (this.topologyDirty) {
      this.rebuildTopology(world);
    }

    this.analytics.step(dtSeconds);

    // 1. Advance item positions along every active conveyor/splitter/merger/sorter/underground node
    for (const node of this.nodes.values()) {
      if (node.kind === 'machine_port' || node.kind === 'storage_port' || node.kind === 'future_station') {
        continue;
      }
      if (node.items.length === 0) {
        node.blocked = false;
        node.blockedReason = null;
        continue;
      }

      // Sort items front-to-back (highest progress first)
      node.items.sort((a, b) => b.progress - a.progress);

      const moveDist = node.speedTilesPerSec * dtSeconds;
      for (let i = 0; i < node.items.length; i++) {
        const item = node.items[i];
        const maxPos = i === 0 ? 1.0 : Math.max(0, node.items[i - 1].progress - MIN_BELT_ITEM_SPACING);
        item.progress = Math.min(maxPos, item.progress + moveDist);
      }
    }

    // 2. Push items across edges & loaders/unloaders
    for (const node of this.nodes.values()) {
      if (node.kind === 'machine_port' || node.kind === 'storage_port' || node.kind === 'future_station') {
        continue;
      }

      if (node.kind === 'unloader') {
        this.stepUnloader(node, dtSeconds, world);
        continue;
      }
      if (node.kind === 'loader') {
        this.stepLoader(node, dtSeconds, world);
        continue;
      }

      if (node.items.length === 0) continue;
      const front = node.items[0];
      if (front.progress < 0.999) {
        node.blocked = false;
        node.blockedReason = null;
        continue;
      }

      const transferred = this.tryPushFrontItem(node, front, world);
      if (transferred) {
        node.items.shift();
        node.blocked = false;
        node.blockedReason = null;
        this.analytics.recordTransported(front.itemId, 1);
      } else {
        node.blocked = true;
        if (!node.blockedReason) {
          node.blockedReason =
            node.kind === 'underground_entry' && !node.pairedObjectId
              ? `Unpaired underground entrance at (${node.tx}, ${node.ty}).`
              : `Downstream output from (${node.tx}, ${node.ty}) is blocked or full.`;
        }
      }
    }

    // 3. Direct machine auto-output onto adjacent belts/containers & direct storage auto-extract
    for (const node of this.nodes.values()) {
      if (node.kind === 'machine_port') {
        this.stepMachineDirectOutput(node, dtSeconds, world);
      } else if (node.kind === 'storage_port') {
        this.stepStorageDirectOutput(node, dtSeconds, world);
      }
    }
  }

  getFactoryStats(
    world: WorldManager,
    playerInventoryCounts?: Readonly<Record<string, number>>
  ): FactoryStatsSnapshot {
    if (this.topologyDirty) {
      this.rebuildTopology(world);
    }
    return this.analytics.buildSnapshot(world, this.getAllNodes(), playerInventoryCounts);
  }

  serialize(): SerializedLogisticsState {
    const outNodes = [];
    for (const node of this.nodes.values()) {
      if (node.items.length === 0 && node.kind !== 'belt' && node.kind !== 'splitter' && node.kind !== 'merger' && node.kind !== 'filter_sorter' && node.kind !== 'loader' && node.kind !== 'unloader' && node.kind !== 'underground_entry' && node.kind !== 'underground_exit' && node.kind !== 'storage_port' && node.kind !== 'machine_port') {
        continue;
      }
      outNodes.push({
        objectId: node.objectId,
        items: node.items.map((it) => ({ ...it })),
        config: {
          ...node.config,
          filterItemIds: [...node.config.filterItemIds],
        },
      });
    }
    return {
      nextItemSeq: this.nextItemSeq,
      nodes: outNodes,
    };
  }

  hydrate(data: SerializedLogisticsState | null | undefined, world: WorldManager): void {
    this.clear();
    this.syncAllFromPlacedObjects(world);
    if (!data || typeof data !== 'object') {
      this.topologyDirty = true;
      return;
    }
    if (typeof data.nextItemSeq === 'number' && data.nextItemSeq > 0) {
      this.nextItemSeq = Math.floor(data.nextItemSeq);
    }
    if (Array.isArray(data.nodes)) {
      let maxItem = this.nextItemSeq;
      for (const saved of data.nodes) {
        if (!saved || typeof saved.objectId !== 'string') continue;
        const node = this.nodes.get(saved.objectId);
        if (!node) continue;
        if (saved.config && typeof saved.config === 'object') {
          node.config = createDefaultLogisticsConfig(saved.config);
        }
        if (Array.isArray(saved.items)) {
          node.items = saved.items
            .filter((it) => it && typeof it.itemId === 'string')
            .slice(0, node.maxItems)
            .map((it) => {
              const id = typeof it.id === 'number' && it.id > 0 ? Math.floor(it.id) : maxItem++;
              maxItem = Math.max(maxItem, id + 1);
              return {
                id,
                itemId: it.itemId,
                progress: typeof it.progress === 'number' ? Math.max(0, Math.min(1, it.progress)) : 0,
              };
            });
        }
      }
      this.nextItemSeq = Math.max(this.nextItemSeq, maxItem);
    }
    this.topologyDirty = true;
    this.rebuildTopology(world);
  }

  private ensureNodeForObject(obj: PlacedWorldObject): LogisticsNodeState | null {
    const def = getBuildingDef(obj.buildingId);
    if (!def) return null;
    const fp = getRotatedFootprint(def, obj.rotation);

    const existing = this.nodes.get(obj.id);
    if (existing) {
      existing.tx = obj.tx;
      existing.ty = obj.ty;
      existing.width = fp.width;
      existing.height = fp.height;
      existing.dir = rotationToDir(obj.rotation);
      return existing;
    }

    const spec = getLogisticsBuildingSpec(obj.buildingId);
    if (spec) {
      const node: LogisticsNodeState = {
        objectId: obj.id,
        buildingId: obj.buildingId,
        kind: spec.kind,
        medium: spec.medium,
        tx: obj.tx,
        ty: obj.ty,
        width: fp.width,
        height: fp.height,
        dir: rotationToDir(obj.rotation),
        speedTilesPerSec: spec.speedTilesPerSec,
        tier: spec.tier,
        items: [],
        maxItems: spec.maxItems,
        config: createDefaultLogisticsConfig(),
        curveShape: 'straight',
        pairedObjectId: null,
        networkId: 0,
        blocked: false,
        blockedReason: null,
        disconnected: false,
        transferCooldownSec: 0,
      };
      this.nodes.set(obj.id, node);
      return node;
    }

    if (def.rules.machineType) {
      const node: LogisticsNodeState = {
        objectId: obj.id,
        buildingId: obj.buildingId,
        kind: 'machine_port',
        medium: 'conveyor',
        tx: obj.tx,
        ty: obj.ty,
        width: fp.width,
        height: fp.height,
        dir: rotationToDir(obj.rotation),
        speedTilesPerSec: 0,
        tier: 1,
        items: [],
        maxItems: 0,
        config: createDefaultLogisticsConfig(),
        curveShape: 'straight',
        pairedObjectId: null,
        networkId: 0,
        blocked: false,
        blockedReason: null,
        disconnected: false,
        transferCooldownSec: 0,
      };
      this.nodes.set(obj.id, node);
      return node;
    }

    if (obj.container) {
      const node: LogisticsNodeState = {
        objectId: obj.id,
        buildingId: obj.buildingId,
        kind: 'storage_port',
        medium: 'conveyor',
        tx: obj.tx,
        ty: obj.ty,
        width: fp.width,
        height: fp.height,
        dir: rotationToDir(obj.rotation),
        speedTilesPerSec: 0,
        tier: 1,
        items: [],
        maxItems: 0,
        config: createDefaultLogisticsConfig(),
        curveShape: 'straight',
        pairedObjectId: null,
        networkId: 0,
        blocked: false,
        blockedReason: null,
        disconnected: false,
        transferCooldownSec: 0,
      };
      this.nodes.set(obj.id, node);
      return node;
    }

    return null;
  }

  private rebuildTopology(world: WorldManager): void {
    this.topologyDirty = false;
    this.tileToNodeIds.clear();
    this.inputEdges.clear();
    this.outputEdges.clear();

    for (const node of this.nodes.values()) {
      node.pairedObjectId = null;
      node.curveShape = 'straight';
      node.networkId = 0;
      node.disconnected = false;
      this.inputEdges.set(node.objectId, []);
      this.outputEdges.set(node.objectId, []);
      for (let dy = 0; dy < node.height; dy++) {
        for (let dx = 0; dx < node.width; dx++) {
          this.tileToNodeIds.set(`${node.tx + dx},${node.ty + dy}`, node.objectId);
        }
      }
    }

    const addEdge = (fromId: string, toId: string): void => {
      if (fromId === toId) return;
      const out = this.outputEdges.get(fromId);
      const inp = this.inputEdges.get(toId);
      if (out && !out.includes(toId)) out.push(toId);
      if (inp && !inp.includes(fromId)) inp.push(fromId);
    };

    // Pair underground entrances to closest matching exit in facing direction
    const claimedExits = new Set<string>();
    for (const node of this.nodes.values()) {
      if (node.kind !== 'underground_entry') continue;
      const v = dirToVec(node.dir);
      const maxDist = Math.max(2, Math.min(12, node.config.maxUndergroundDistance || 6));
      for (let step = 1; step <= maxDist; step++) {
        const cand = this.getNodeAtTile(node.tx + v.dx * step, node.ty + v.dy * step);
        if (cand && cand.kind === 'underground_exit' && cand.dir === node.dir && !claimedExits.has(cand.objectId)) {
          node.pairedObjectId = cand.objectId;
          cand.pairedObjectId = node.objectId;
          claimedExits.add(cand.objectId);
          addEdge(node.objectId, cand.objectId);
          break;
        }
      }
    }

    // Wire directional output edges for all logistics nodes
    for (const node of this.nodes.values()) {
      if (node.kind === 'machine_port' || node.kind === 'storage_port' || node.kind === 'future_station') {
        continue;
      }

      if (node.kind === 'splitter' || node.kind === 'filter_sorter') {
        const offsets: RelativeDirOffset[] = ['straight', 'left', 'right'];
        for (const off of offsets) {
          const d = relativeDir(node.dir, off);
          const v = dirToVec(d);
          const target = this.getNodeAtTile(node.tx + v.dx, node.ty + v.dy);
          if (target && target.kind !== 'underground_exit') {
            addEdge(node.objectId, target.objectId);
          }
        }
        continue;
      }

      if (node.kind === 'underground_entry') {
        // Already paired above
        continue;
      }

      const v = dirToVec(node.dir);
      const target = this.getNodeAtTile(node.tx + v.dx, node.ty + v.dy);
      if (target && target.kind !== 'underground_exit') {
        addEdge(node.objectId, target.objectId);
      }
    }

    // Wire machine & storage direct adjacent belt outputs
    for (const node of this.nodes.values()) {
      if (node.kind !== 'machine_port' && node.kind !== 'storage_port') continue;
      for (const adj of this.getAdjacentNodeIds(node)) {
        const other = this.nodes.get(adj);
        if (!other) continue;
        // Connect if the belt faces away from this container/machine
        const away =
          (other.tx >= node.tx + node.width && other.dir === 'right') ||
          (other.tx < node.tx && other.dir === 'left') ||
          (other.ty >= node.ty + node.height && other.dir === 'down') ||
          (other.ty < node.ty && other.dir === 'up');
        if (away && other.kind !== 'loader' && other.kind !== 'unloader') {
          addEdge(node.objectId, other.objectId);
        }
      }
    }

    // Compute curve shape for belts fed primarily from one perpendicular side
    for (const node of this.nodes.values()) {
      if (node.kind !== 'belt') continue;
      const ins = this.inputEdges.get(node.objectId) ?? [];
      if (ins.length === 1) {
        const src = this.nodes.get(ins[0]);
        if (src) {
          const fromDir = vecToDir(src.tx - node.tx, src.ty - node.ty);
          const leftDir = relativeDir(node.dir, 'left');
          const rightDir = relativeDir(node.dir, 'right');
          if (fromDir === leftDir) node.curveShape = 'curve_left';
          else if (fromDir === rightDir) node.curveShape = 'curve_right';
        }
      }
      const outs = this.outputEdges.get(node.objectId) ?? [];
      node.disconnected = ins.length === 0 && outs.length === 0;
    }

    // Compute connected component network IDs via BFS (undirected connectivity)
    let nextNetId = 1;
    const visited = new Set<string>();
    for (const node of this.nodes.values()) {
      if (visited.has(node.objectId)) continue;
      const ins = this.inputEdges.get(node.objectId) ?? [];
      const outs = this.outputEdges.get(node.objectId) ?? [];
      if (ins.length === 0 && outs.length === 0) continue;
      const netId = nextNetId++;
      const queue = [node.objectId];
      visited.add(node.objectId);
      while (queue.length > 0) {
        const curId = queue.shift()!;
        const cur = this.nodes.get(curId);
        if (cur) cur.networkId = netId;
        const neigh = [
          ...(this.inputEdges.get(curId) ?? []),
          ...(this.outputEdges.get(curId) ?? []),
        ];
        for (const nid of neigh) {
          if (!visited.has(nid)) {
            visited.add(nid);
            queue.push(nid);
          }
        }
      }
    }
    this.activeNetworkCount = nextNetId - 1;

    // Ensure machines stay synced with placed objects
    void world;
  }

  private getAdjacentNodeIds(node: LogisticsNodeState): string[] {
    const ids = new Set<string>();
    for (let dx = 0; dx < node.width; dx++) {
      const top = this.tileToNodeIds.get(`${node.tx + dx},${node.ty - 1}`);
      const bot = this.tileToNodeIds.get(`${node.tx + dx},${node.ty + node.height}`);
      if (top) ids.add(top);
      if (bot) ids.add(bot);
    }
    for (let dy = 0; dy < node.height; dy++) {
      const left = this.tileToNodeIds.get(`${node.tx - 1},${node.ty + dy}`);
      const right = this.tileToNodeIds.get(`${node.tx + node.width},${node.ty + dy}`);
      if (left) ids.add(left);
      if (right) ids.add(right);
    }
    ids.delete(node.objectId);
    return Array.from(ids);
  }

  private canBeltAccept(node: LogisticsNodeState): boolean {
    if (node.items.length >= node.maxItems) return false;
    // Ensure entry slot near progress = 0 is clear of overlap
    for (const it of node.items) {
      if (it.progress < MIN_BELT_ITEM_SPACING) return false;
    }
    return true;
  }

  private insertItemIntoBelt(node: LogisticsNodeState, itemId: string, existingId?: number): boolean {
    if (!this.canBeltAccept(node)) return false;
    node.items.push({
      id: existingId ?? this.nextItemSeq++,
      itemId,
      progress: 0,
    });
    return true;
  }

  private matchesFilter(node: LogisticsNodeState, itemId: string): boolean {
    const list = node.config.filterItemIds;
    if (list.length === 0) return true;
    const hit = list.includes(itemId);
    return node.config.filterMode === 'allow' ? hit : !hit;
  }

  private canAcceptIntoContainer(
    obj: PlacedWorldObject,
    node: LogisticsNodeState,
    itemId: string
  ): boolean {
    const c = obj.container;
    if (!c || !node.config.autoInsertEnabled) return false;
    if (!this.matchesFilter(node, itemId)) return false;
    if (node.config.storageLimitTotal > 0) {
      let total = 0;
      for (let i = 0; i < c.getCapacity(); i++) {
        total += c.getSlot(i)?.quantity ?? 0;
      }
      if (total >= node.config.storageLimitTotal) return false;
    }
    return c.canAddItem(itemId, 1);
  }

  private tryInsertIntoMachine(machine: MachineInstance, node: LogisticsNodeState, itemId: string): boolean {
    if (!node.config.machineAutoInput) return false;
    // Route fuel items cleanly into fuel slot if the machine burns fuel and needs fuel
    if (machine.def.hasFuelSlot && (itemId === 'coal' || itemId === 'wood')) {
      const fRes = machine.insertFuel(itemId, 1);
      if (fRes.added > 0) return true;
    }
    const res = machine.insertInput(itemId, 1);
    return res.added > 0;
  }

  private tryPushFrontItem(node: LogisticsNodeState, front: BeltItem, world: WorldManager): boolean {
    if (node.kind === 'underground_entry') {
      if (!node.pairedObjectId) return false;
      const exitNode = this.nodes.get(node.pairedObjectId);
      if (!exitNode) return false;
      return this.insertItemIntoBelt(exitNode, front.itemId, front.id);
    }

    if (node.kind === 'splitter') {
      const outs = this.getDirectionalOutputs(node);
      if (outs.length === 0) return false;
      const ordered = this.orderSplitterOutputs(node, outs);
      for (let attempt = 0; attempt < ordered.length; attempt++) {
        const target = ordered[attempt];
        if (this.tryDeliverToNode(target, front, world)) {
          node.config.roundRobinIndex = (node.config.roundRobinIndex + 1) % Math.max(1, outs.length);
          return true;
        }
      }
      return false;
    }

    if (node.kind === 'filter_sorter') {
      const match = this.matchesFilter(node, front.itemId);
      const preferredDir = relativeDir(node.dir, node.config.filteredDirOffset);
      const outs = this.getDirectionalOutputs(node);
      const prefTarget = outs.find((o) => o.dir === preferredDir)?.node ?? null;
      const altTargets = outs.filter((o) => o.dir !== preferredDir).map((o) => o.node);

      if (match && node.config.filterItemIds.length > 0) {
        if (prefTarget && this.tryDeliverToNode(prefTarget, front, world)) return true;
        if (node.config.overflowEnabled) {
          for (const alt of altTargets) {
            if (this.tryDeliverToNode(alt, front, world)) return true;
          }
        }
        return false;
      }

      // Unmatched items route to alternate/overflow exits first
      for (const alt of altTargets) {
        if (this.tryDeliverToNode(alt, front, world)) return true;
      }
      if (node.config.filterItemIds.length === 0 && prefTarget) {
        return this.tryDeliverToNode(prefTarget, front, world);
      }
      return false;
    }

    // Standard belt, merger, underground_exit
    const v = dirToVec(node.dir);
    const target = this.getNodeAtTile(node.tx + v.dx, node.ty + v.dy);
    if (!target || target.kind === 'underground_exit') return false;
    return this.tryDeliverToNode(target, front, world);
  }

  private getDirectionalOutputs(
    node: LogisticsNodeState
  ): Array<{ dir: CardinalDir; offset: RelativeDirOffset; node: LogisticsNodeState }> {
    const out: Array<{ dir: CardinalDir; offset: RelativeDirOffset; node: LogisticsNodeState }> = [];
    const offsets: RelativeDirOffset[] = ['straight', 'left', 'right'];
    for (const off of offsets) {
      const d = relativeDir(node.dir, off);
      const v = dirToVec(d);
      const t = this.getNodeAtTile(node.tx + v.dx, node.ty + v.dy);
      if (t && t.kind !== 'underground_exit') {
        out.push({ dir: d, offset: off, node: t });
      }
    }
    return out;
  }

  private orderSplitterOutputs(
    node: LogisticsNodeState,
    outs: Array<{ dir: CardinalDir; offset: RelativeDirOffset; node: LogisticsNodeState }>
  ): LogisticsNodeState[] {
    if (outs.length === 1) return [outs[0].node];
    const prio = node.config.splitterPriority;
    if (prio !== 'balanced') {
      const preferred = outs.find((o) => o.offset === prio);
      if (preferred) {
        return [
          preferred.node,
          ...outs.filter((o) => o !== preferred).map((o) => o.node),
        ];
      }
    }
    const startIdx = node.config.roundRobinIndex % outs.length;
    const rotated: LogisticsNodeState[] = [];
    for (let i = 0; i < outs.length; i++) {
      rotated.push(outs[(startIdx + i) % outs.length].node);
    }
    return rotated;
  }

  private tryDeliverToNode(target: LogisticsNodeState, item: BeltItem, world: WorldManager): boolean {
    if (target.kind === 'machine_port') {
      const m = world.machineManager.getMachine(target.objectId);
      if (!m) return false;
      return this.tryInsertIntoMachine(m, target, item.itemId);
    }
    if (target.kind === 'storage_port') {
      const obj = world.placedObjects.getObjectById(target.objectId);
      if (!obj || !this.canAcceptIntoContainer(obj, target, item.itemId)) return false;
      const res = obj.container!.addItem(item.itemId, 1);
      return res.added > 0;
    }
    if (target.kind === 'future_station') {
      return false;
    }
    // Check merger fair priority ordering when multiple belts feed into a merger
    if (target.kind === 'merger') {
      const ok = this.insertItemIntoBelt(target, item.itemId, item.id);
      if (ok) {
        target.config.roundRobinIndex = (target.config.roundRobinIndex + 1) % 4;
      }
      return ok;
    }
    return this.insertItemIntoBelt(target, item.itemId, item.id);
  }

  private stepLoader(node: LogisticsNodeState, dtSeconds: number, world: WorldManager): void {
    node.transferCooldownSec = Math.max(0, node.transferCooldownSec - dtSeconds);
    const v = dirToVec(node.dir);
    const dest = this.getNodeAtTile(node.tx + v.dx, node.ty + v.dy);
    const backV = dirToVec(oppositeDir(node.dir));
    const src = this.getNodeAtTile(node.tx + backV.dx, node.ty + backV.dy);

    // If holding an item, push it into destination machine/storage/belt
    if (node.items.length > 0 && node.transferCooldownSec <= 0) {
      const front = node.items[0];
      if (dest && this.tryDeliverToNode(dest, front, world)) {
        node.items.shift();
        node.transferCooldownSec = IO_TRANSFER_INTERVAL_SEC;
        node.blocked = false;
        this.analytics.recordTransported(front.itemId, 1);
      } else {
        node.blocked = true;
        node.blockedReason = `Loader at (${node.tx}, ${node.ty}) waiting for destination space.`;
      }
    }

    // Pull item from behind belt if loader is empty
    if (node.items.length === 0 && src && src.items.length > 0) {
      src.items.sort((a, b) => b.progress - a.progress);
      const candidate = src.items[0];
      if (candidate.progress >= 0.85 && this.matchesFilter(node, candidate.itemId)) {
        if (this.insertItemIntoBelt(node, candidate.itemId, candidate.id)) {
          src.items.shift();
          node.items[0].progress = 0.5;
        }
      }
    }
  }

  private stepUnloader(node: LogisticsNodeState, dtSeconds: number, world: WorldManager): void {
    node.transferCooldownSec = Math.max(0, node.transferCooldownSec - dtSeconds);
    const v = dirToVec(node.dir);
    const dest = this.getNodeAtTile(node.tx + v.dx, node.ty + v.dy);
    const backV = dirToVec(oppositeDir(node.dir));
    const src = this.getNodeAtTile(node.tx + backV.dx, node.ty + backV.dy);

    if (node.items.length > 0 && dest) {
      const front = node.items[0];
      if (this.tryDeliverToNode(dest, front, world)) {
        node.items.shift();
        node.blocked = false;
        this.analytics.recordTransported(front.itemId, 1);
      } else {
        node.blocked = true;
        node.blockedReason = `Unloader at (${node.tx}, ${node.ty}) output belt is full.`;
      }
    }

    if (node.items.length === 0 && node.transferCooldownSec <= 0 && src) {
      let pulledItemId: string | null = null;
      if (src.kind === 'machine_port') {
        const m = world.machineManager.getMachine(src.objectId);
        if (m && src.config.machineAutoOutput) {
          pulledItemId = this.extractOneFromContainer(m.outputInventory, node);
        }
      } else if (src.kind === 'storage_port') {
        const obj = world.placedObjects.getObjectById(src.objectId);
        if (obj?.container && src.config.autoExtractEnabled) {
          pulledItemId = this.extractOneFromContainer(obj.container, node);
        }
      }

      if (pulledItemId) {
        this.insertItemIntoBelt(node, pulledItemId);
        node.items[0].progress = 0.9;
        node.transferCooldownSec = IO_TRANSFER_INTERVAL_SEC;
        node.blocked = false;
      }
    }
  }

  private extractOneFromContainer(container: InventoryContainer, filterNode: LogisticsNodeState): string | null {
    for (let i = 0; i < container.getCapacity(); i++) {
      const s = container.getSlot(i);
      if (!s) continue;
      if (!this.matchesFilter(filterNode, s.itemId)) continue;
      const ok = container.removeFromSlot(i, 1);
      if (ok) return s.itemId;
    }
    return null;
  }

  private stepMachineDirectOutput(node: LogisticsNodeState, dtSeconds: number, world: WorldManager): void {
    if (!node.config.machineAutoOutput) return;
    node.transferCooldownSec = Math.max(0, node.transferCooldownSec - dtSeconds);
    if (node.transferCooldownSec > 0) return;

    const machine = world.machineManager.getMachine(node.objectId);
    if (!machine || !machine.outputInventory.hasAnyItems()) return;

    const outs = this.outputEdges.get(node.objectId) ?? [];
    if (outs.length === 0) return;

    for (const outId of outs) {
      const target = this.nodes.get(outId);
      if (!target || !this.canBeltAccept(target)) continue;
      const pulled = this.extractOneFromContainer(machine.outputInventory, node);
      if (pulled && this.insertItemIntoBelt(target, pulled)) {
        node.transferCooldownSec = MACHINE_DIRECT_INTERVAL_SEC;
        this.analytics.recordTransported(pulled, 1);
        return;
      }
    }
  }

  private stepStorageDirectOutput(node: LogisticsNodeState, dtSeconds: number, world: WorldManager): void {
    if (!node.config.autoExtractEnabled) return;
    node.transferCooldownSec = Math.max(0, node.transferCooldownSec - dtSeconds);
    if (node.transferCooldownSec > 0) return;

    const obj = world.placedObjects.getObjectById(node.objectId);
    if (!obj?.container || !obj.container.hasAnyItems()) return;

    const outs = this.outputEdges.get(node.objectId) ?? [];
    if (outs.length === 0) return;

    for (const outId of outs) {
      const target = this.nodes.get(outId);
      if (!target || !this.canBeltAccept(target)) continue;
      const pulled = this.extractOneFromContainer(obj.container, node);
      if (pulled && this.insertItemIntoBelt(target, pulled)) {
        node.transferCooldownSec = IO_TRANSFER_INTERVAL_SEC;
        this.analytics.recordTransported(pulled, 1);
        return;
      }
    }
  }
}
