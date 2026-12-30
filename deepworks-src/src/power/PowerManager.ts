import type { PlacedWorldObject } from '../building/PlacedObjectManager';
import { validateBuildingPlacement } from '../building/PlacementValidator';
import { getBuildingDef, getRotatedFootprint } from '../data/registries/BuildingRegistry';
import { getFuelDef, isValidFuelItem } from '../data/registries/MachineRegistry';
import {
  dirToRotation,
  vecToDir,
  type CardinalDir,
} from '../data/types/logistics';
import {
  POWER_PRIORITY_WEIGHT,
  createDefaultPowerConfig,
  getPowerBuildingSpec,
  type CableDragPreview,
  type CableDragSegment,
  type PowerDiagnostic,
  type PowerEdge,
  type PowerNetworkSummary,
  type PowerNodeConfig,
  type PowerNodeState,
  type PowerStatsSnapshot,
  type SerializedPowerState,
} from '../data/types/power';
import { TileId } from '../data/types/world';
import { InventoryContainer } from '../inventory/InventoryContainer';
import type { WorldManager } from '../world/WorldManager';

const POWER_NET_PALETTE = [
  '#38bdf8',
  '#facc15',
  '#34d399',
  '#a78bfa',
  '#fb923c',
  '#22d3ee',
];

export function getPowerNetworkColorHex(networkId: number): string {
  if (networkId <= 0) return '#64748b';
  return POWER_NET_PALETTE[(networkId - 1) % POWER_NET_PALETTE.length];
}

const STEAM_PER_SEC_BASE = 6; // steam units consumed per second at 100% steam generator load

/**
 * Centralized electricity & energy storage simulation engine.
 * - Independent of camera position, zoom tier, and chunk unloading (no offline production).
 * - Recalculates network topology strictly when dirty.
 * - Enforces generator fuel consumption, geothermal heat checks, battery conservation,
 *   pole connection ranges/limits, and priority-tiered power allocation.
 */
export class PowerManager {
  private readonly nodes = new Map<string, PowerNodeState>();
  private readonly fuelInventories = new Map<string, InventoryContainer>();
  private readonly edges: PowerEdge[] = [];
  private readonly networkColors = new Map<number, string>();
  private topologyDirty = true;
  private lastStats: PowerStatsSnapshot | null = null;

  clear(): void {
    this.nodes.clear();
    this.fuelInventories.clear();
    this.edges.length = 0;
    this.networkColors.clear();
    this.topologyDirty = true;
    this.lastStats = null;
  }

  markDirty(): void {
    this.topologyDirty = true;
  }

  getNode(objectId: string): PowerNodeState | null {
    return this.nodes.get(objectId) ?? null;
  }

  getAllNodes(): PowerNodeState[] {
    return Array.from(this.nodes.values());
  }

  getEdges(): ReadonlyArray<PowerEdge> {
    return this.edges;
  }

  getFuelInventory(objectId: string): InventoryContainer | null {
    return this.fuelInventories.get(objectId) ?? null;
  }

  insertGeneratorFuel(objectId: string, itemId: string, qty: number): { added: number; reason?: string } {
    const node = this.nodes.get(objectId);
    const inv = this.fuelInventories.get(objectId);
    if (!node || !inv || node.kind !== 'generator_basic') {
      return { added: 0, reason: 'This structure does not accept solid fuel.' };
    }
    if (!isValidFuelItem(itemId)) {
      return { added: 0, reason: 'Only Coal or Timber can fuel a Basic Generator.' };
    }
    const res = inv.addItem(itemId, qty);
    return { added: res.added, reason: res.added === 0 ? 'Fuel slot is full.' : undefined };
  }

  updateConfig(objectId: string, patch: Partial<PowerNodeConfig>): boolean {
    const node = this.nodes.get(objectId);
    if (!node) return false;
    node.config = { ...node.config, ...patch };
    this.topologyDirty = true;
    return true;
  }

  syncAllFromPlacedObjects(world: WorldManager): void {
    const present = new Set<string>();
    for (const obj of world.placedObjects.getAllObjects()) {
      const node = this.ensureNodeForObject(obj);
      if (node) present.add(obj.id);
    }
    for (const id of Array.from(this.nodes.keys())) {
      if (!present.has(id)) {
        this.nodes.delete(id);
        this.fuelInventories.delete(id);
      }
    }
    this.topologyDirty = true;
  }

  syncObjectAdded(obj: PlacedWorldObject): void {
    this.ensureNodeForObject(obj);
    this.topologyDirty = true;
  }

  syncObjectRemoved(objectId: string): Array<{ itemId: string; quantity: number }> {
    const recovered: Array<{ itemId: string; quantity: number }> = [];
    const inv = this.fuelInventories.get(objectId);
    if (inv) {
      for (const s of inv.getAllItemTotals()) {
        recovered.push({ itemId: s.itemId, quantity: s.quantity });
      }
    }
    this.nodes.delete(objectId);
    this.fuelInventories.delete(objectId);
    this.topologyDirty = true;
    return recovered;
  }

  syncObjectRotated(obj: PlacedWorldObject): void {
    const node = this.nodes.get(obj.id);
    if (!node) return;
    const def = getBuildingDef(obj.buildingId);
    const fp = def ? getRotatedFootprint(def, obj.rotation) : { width: 1, height: 1 };
    node.width = fp.width;
    node.height = fp.height;
    this.topologyDirty = true;
  }

  upgradePole(
    world: WorldManager,
    objectId: string,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): { ok: boolean; newBuildingId?: string; reason?: string } {
    const node = this.nodes.get(objectId);
    const obj = world.placedObjects.getObjectById(objectId);
    if (!node || !obj) return { ok: false, reason: 'Power node not found.' };
    const spec = getPowerBuildingSpec(node.buildingId);
    if (!spec?.upgradeToBuildingId || !spec.upgradeCost) {
      return { ok: false, reason: 'Already at maximum pole tier.' };
    }
    const nextSpec = getPowerBuildingSpec(spec.upgradeToBuildingId);
    const nextDef = getBuildingDef(spec.upgradeToBuildingId);
    if (!nextSpec || !nextDef) return { ok: false, reason: 'Upgrade unavailable.' };

    if (!unlimitedResources) {
      const hasDirect = inventory.countItem(spec.upgradeToBuildingId) > 0;
      const canMats = spec.upgradeCost.every((c) => inventory.countItem(c.itemId) >= c.quantity);
      if (!hasDirect && !canMats) {
        return { ok: false, reason: 'Insufficient materials for pole upgrade.' };
      }
      if (hasDirect) inventory.removeItem(spec.upgradeToBuildingId, 1);
      else for (const c of spec.upgradeCost) inventory.removeItem(c.itemId, c.quantity);
    }

    obj.buildingId = spec.upgradeToBuildingId;
    obj.label = nextDef.name;
    node.buildingId = spec.upgradeToBuildingId;
    node.kind = nextSpec.kind;
    node.config.connectionRangeOverride = nextSpec.connectionRangeTiles;
    node.config.maxConnectionsOverride = nextSpec.maxConnections;
    this.topologyDirty = true;
    return { ok: true, newBuildingId: spec.upgradeToBuildingId };
  }

  private ensureNodeForObject(obj: PlacedWorldObject): PowerNodeState | null {
    const existing = this.nodes.get(obj.id);
    const def = getBuildingDef(obj.buildingId);
    if (!def) return null;
    const fp = getRotatedFootprint(def, obj.rotation);

    if (existing) {
      existing.tx = obj.tx;
      existing.ty = obj.ty;
      existing.width = fp.width;
      existing.height = fp.height;
      return existing;
    }

    const pSpec = getPowerBuildingSpec(obj.buildingId);
    if (pSpec) {
      const node: PowerNodeState = {
        objectId: obj.id,
        buildingId: obj.buildingId,
        kind: pSpec.kind,
        tx: obj.tx,
        ty: obj.ty,
        width: fp.width,
        height: fp.height,
        networkId: 0,
        config: createDefaultPowerConfig(pSpec),
        currentOutputWatts: 0,
        currentDemandWatts: 0,
        satisfaction: 1,
        fuelRemainingSec: 0,
        fuelMaxSec: 0,
        activeFuelItemId: null,
        batteryChargeWh: 0,
        batteryCapacityWh: pSpec.batteryCapacityWh,
        batteryRateWatts: 0,
        hasHeatSource: false,
        steamAvailable: 0,
        connectedIds: [],
        warning: null,
      };
      this.nodes.set(obj.id, node);
      if (pSpec.kind === 'generator_basic') {
        this.fuelInventories.set(obj.id, new InventoryContainer(1));
      }
      return node;
    }

    // Track electrical consumers (machines with powerRequirementWatts > 0) and fluid inline pumps
    const machineDef = def.rules.machineType ? def.rules.machineType : null;
    const needsGrid = machineDef !== null || obj.buildingId === 'inline_pump';
    if (!needsGrid) return null;

    const consumerNode: PowerNodeState = {
      objectId: obj.id,
      buildingId: obj.buildingId,
      kind: 'consumer',
      tx: obj.tx,
      ty: obj.ty,
      width: fp.width,
      height: fp.height,
      networkId: 0,
      config: {
        enabled: true,
        configuredOutputWatts: 0,
        efficiencySetting: 1,
        maxConnectionsOverride: 4,
        connectionRangeOverride: 1,
        transformerLimitWatts: 0,
        batteryMaxChargeWatts: 0,
        batteryMaxDischargeWatts: 0,
      },
      currentOutputWatts: 0,
      currentDemandWatts: 0,
      satisfaction: 1,
      fuelRemainingSec: 0,
      fuelMaxSec: 0,
      activeFuelItemId: null,
      batteryChargeWh: 0,
      batteryCapacityWh: 0,
      batteryRateWatts: 0,
      hasHeatSource: false,
      steamAvailable: 0,
      connectedIds: [],
      warning: null,
    };
    this.nodes.set(obj.id, consumerNode);
    return consumerNode;
  }

  /**
   * Computes L-shaped orthogonal drag-to-build path for electrical cables.
   */
  computeCableDragPreview(
    startTx: number,
    startTy: number,
    endTx: number,
    endTy: number,
    world: WorldManager,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): CableDragPreview {
    const buildingId = 'electrical_cable';
    const def = getBuildingDef(buildingId);
    const coords: Array<{ tx: number; ty: number }> = [];
    const dx = endTx - startTx;
    const dy = endTy - startTy;

    if (dx === 0 && dy === 0) {
      coords.push({ tx: startTx, ty: startTy });
    } else if (Math.abs(dx) >= Math.abs(dy)) {
      const stepX = dx >= 0 ? 1 : -1;
      for (let x = startTx; x !== endTx + stepX; x += stepX) coords.push({ tx: x, ty: startTy });
      const stepY = dy >= 0 ? 1 : -1;
      for (let y = startTy + stepY; dy !== 0 && y !== endTy + stepY; y += stepY) coords.push({ tx: endTx, ty: y });
    } else {
      const stepY = dy >= 0 ? 1 : -1;
      for (let y = startTy; y !== endTy + stepY; y += stepY) coords.push({ tx: startTx, ty: y });
      const stepX = dx >= 0 ? 1 : -1;
      for (let x = startTx + stepX; dx !== 0 && x !== endTx + stepX; x += stepX) coords.push({ tx: x, ty: endTy });
    }

    const capped = coords.slice(0, 48);
    const segments: CableDragSegment[] = [];
    let validCount = 0;
    let blockedCount = 0;
    for (let i = 0; i < capped.length; i++) {
      const c = capped[i];
      let dir: CardinalDir = 'right';
      if (i < capped.length - 1) dir = vecToDir(capped[i + 1].tx - c.tx, capped[i + 1].ty - c.ty);
      else if (i > 0) dir = vecToDir(c.tx - capped[i - 1].tx, c.ty - capped[i - 1].ty);
      const rot = dirToRotation(dir);
      const check = def
        ? validateBuildingPlacement(def, c.tx, c.ty, rot, world, null)
        : { valid: false, reason: 'Invalid cable.' };
      if (check.valid) validCount++;
      else blockedCount++;
      segments.push({ tx: c.tx, ty: c.ty, rotation: rot, buildingId, valid: check.valid, reason: check.reason ?? undefined });
    }

    const costMap = new Map<string, number>();
    if (def && validCount > 0) {
      const inBag = inventory.countItem(buildingId);
      const craftCount = Math.max(0, validCount - inBag);
      if (inBag > 0) costMap.set(buildingId, Math.min(inBag, validCount));
      if (craftCount > 0) {
        for (const c of def.cost) costMap.set(c.itemId, (costMap.get(c.itemId) ?? 0) + c.quantity * craftCount);
      }
    }
    const totalCost = Array.from(costMap.entries()).map(([itemId, quantity]) => ({ itemId, quantity }));
    const canAfford =
      unlimitedResources || validCount === 0 || totalCost.every((c) => inventory.countItem(c.itemId) >= c.quantity);

    return { buildingId, segments, validCount, blockedCount, totalCost, canAfford };
  }

  constructCableDragRun(
    preview: CableDragPreview,
    world: WorldManager,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): { ok: boolean; placedCount: number; skippedCount: number; reason?: string } {
    const def = getBuildingDef(preview.buildingId);
    if (!def) return { ok: false, placedCount: 0, skippedCount: preview.segments.length, reason: 'Unknown cable.' };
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
        if (hasItem) inventory.removeItem(seg.buildingId, 1);
        else for (const c of def.cost) inventory.removeItem(c.itemId, c.quantity);
      }
      this.syncObjectAdded(obj);
      placedCount++;
    }
    if (placedCount > 0) {
      this.topologyDirty = true;
      return { ok: true, placedCount, skippedCount };
    }
    return { ok: false, placedCount: 0, skippedCount, reason: 'Missing materials or blocked tiles.' };
  }

  /**
   * Returns 0..1 power satisfaction for a machine or inline pump.
   * Fuel-powered machines without powerRequirementWatts always return 1.
   */
  getSatisfactionForObject(objectId: string): number {
    const node = this.nodes.get(objectId);
    if (!node) return 1;
    return node.satisfaction;
  }

  private nodeDistanceTiles(a: PowerNodeState, b: PowerNodeState): number {
    const ax = a.tx + a.width * 0.5;
    const ay = a.ty + a.height * 0.5;
    const bx = b.tx + b.width * 0.5;
    const by = b.ty + b.height * 0.5;
    return Math.hypot(ax - bx, ay - by);
  }

  private footprintsAdjacent(a: PowerNodeState, b: PowerNodeState): boolean {
    const ax2 = a.tx + a.width - 1;
    const ay2 = a.ty + a.height - 1;
    const bx2 = b.tx + b.width - 1;
    const by2 = b.ty + b.height - 1;
    const dx = Math.max(0, Math.max(a.tx - bx2, b.tx - ax2));
    const dy = Math.max(0, Math.max(a.ty - by2, b.ty - ay2));
    return dx + dy <= 1;
  }

  private isGeothermalSite(world: WorldManager, node: PowerNodeState): boolean {
    const cfg = world.getConfig();
    if (node.ty >= Math.floor(cfg.heightTiles * 0.72)) return true;
    for (let y = node.ty - 3; y <= node.ty + node.height + 2; y++) {
      for (let x = node.tx - 3; x <= node.tx + node.width + 2; x++) {
        if (!world.inBounds(x, y)) continue;
        if (world.getTile(x, y) === TileId.Lava) return true;
      }
    }
    return false;
  }

  rebuildTopology(): void {
    this.topologyDirty = false;
    this.edges.length = 0;
    const all = Array.from(this.nodes.values());
    for (const n of all) {
      n.connectedIds = [];
      n.networkId = 0;
      n.warning = null;
    }

    const addEdge = (a: PowerNodeState, b: PowerNodeState, kind: 'cable' | 'pole_wire'): boolean => {
      if (a.connectedIds.includes(b.objectId)) return false;
      const aPole = a.kind === 'pole' || a.kind === 'pole_hv';
      const bPole = b.kind === 'pole' || b.kind === 'pole_hv';
      if (aPole && a.connectedIds.length >= a.config.maxConnectionsOverride) {
        a.warning = `Pole reached max connections (${a.config.maxConnectionsOverride}).`;
        return false;
      }
      if (bPole && b.connectedIds.length >= b.config.maxConnectionsOverride) {
        b.warning = `Pole reached max connections (${b.config.maxConnectionsOverride}).`;
        return false;
      }
      a.connectedIds.push(b.objectId);
      b.connectedIds.push(a.objectId);
      this.edges.push({ fromId: a.objectId, toId: b.objectId, networkId: 0, kind });
      return true;
    };

    // 1. Direct tile adjacency (cables, transformers, machines, generators, batteries)
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i];
        const b = all[j];
        if (this.footprintsAdjacent(a, b)) {
          addEdge(a, b, 'cable');
        }
      }
    }

    // 2. Pole / HV pole / transformer wireless range connections (connect closest first)
    const hubs = all.filter(
      (n) => n.kind === 'pole' || n.kind === 'pole_hv' || n.kind === 'transformer'
    );
    for (const hub of hubs) {
      const range = hub.config.connectionRangeOverride;
      const candidates = all
        .filter((other) => other.objectId !== hub.objectId && !hub.connectedIds.includes(other.objectId))
        .map((other) => ({ other, dist: this.nodeDistanceTiles(hub, other) }))
        .filter((c) => c.dist <= range)
        .sort((x, y) => x.dist - y.dist);

      for (const c of candidates) {
        addEdge(hub, c.other, 'pole_wire');
      }
    }

    // 3. BFS network IDs
    let nextNetId = 1;
    const visited = new Set<string>();
    for (const start of all) {
      if (visited.has(start.objectId)) continue;
      if (start.connectedIds.length === 0) {
        start.networkId = 0;
        continue;
      }
      const netId = nextNetId++;
      const queue: PowerNodeState[] = [start];
      visited.add(start.objectId);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        cur.networkId = netId;
        for (const nid of cur.connectedIds) {
          if (visited.has(nid)) continue;
          const nb = this.nodes.get(nid);
          if (nb) {
            visited.add(nid);
            queue.push(nb);
          }
        }
      }
    }

    for (const e of this.edges) {
      const from = this.nodes.get(e.fromId);
      e.networkId = from?.networkId ?? 0;
    }
  }

  /**
   * Advances electricity generation, battery charge/discharge, and priority-tiered distribution.
   */
  step(dtSeconds: number, world: WorldManager): void {
    if (dtSeconds <= 0) return;
    if (this.topologyDirty) {
      this.rebuildTopology();
    }

    const networkNodes = new Map<number, PowerNodeState[]>();
    for (const node of this.nodes.values()) {
      node.currentOutputWatts = 0;
      node.currentDemandWatts = 0;
      node.batteryRateWatts = 0;
      if (
        node.kind === 'generator_basic' ||
        node.kind === 'generator_steam' ||
        node.kind === 'generator_geothermal' ||
        node.kind === 'generator_ancient'
      ) {
        this.stepGenerator(node, dtSeconds, world);
      } else if (node.kind === 'consumer') {
        node.currentDemandWatts = this.measureConsumerDemand(node, world);
      }
      if (node.networkId > 0) {
        let arr = networkNodes.get(node.networkId);
        if (!arr) {
          arr = [];
          networkNodes.set(node.networkId, arr);
        }
        arr.push(node);
      } else if (node.kind === 'consumer') {
        node.satisfaction = node.currentDemandWatts > 0 ? 0 : 1;
        node.warning =
          node.currentDemandWatts > 0
            ? `Disconnected from power network (needs ${Math.round(node.currentDemandWatts)}W).`
            : null;
      }
    }

    const networks: PowerNetworkSummary[] = [];
    const diagnostics: PowerDiagnostic[] = [];
    let totalGen = 0;
    let totalCap = 0;
    let totalCon = 0;
    let totalBatCh = 0;
    let totalBatCap = 0;
    let totalBatNet = 0;
    let connectedMachines = 0;
    let shortageCount = 0;

    // Collect disconnected / generator warnings
    for (const node of this.nodes.values()) {
      if (node.warning && node.kind === 'consumer' && node.networkId === 0 && node.currentDemandWatts > 0) {
        shortageCount++;
        diagnostics.push({
          id: `disc_${node.objectId}`,
          severity: 'critical',
          kind: 'disconnected_machine',
          message: node.warning,
          objectId: node.objectId,
          tx: node.tx,
          ty: node.ty,
        });
      }
      if (node.kind === 'generator_basic' && node.config.enabled && node.currentOutputWatts === 0) {
        diagnostics.push({
          id: `nofuel_${node.objectId}`,
          severity: 'warning',
          kind: 'generator_no_fuel',
          message: `Basic Generator at (${node.tx}, ${node.ty}) has run out of fuel.`,
          objectId: node.objectId,
          tx: node.tx,
          ty: node.ty,
        });
      }
      if (node.kind === 'generator_steam' && node.config.enabled && node.currentOutputWatts === 0) {
        diagnostics.push({
          id: `nosteam_${node.objectId}`,
          severity: 'warning',
          kind: 'generator_no_steam',
          message: `Steam Generator at (${node.tx}, ${node.ty}) is waiting for Steam supply.`,
          objectId: node.objectId,
          tx: node.tx,
          ty: node.ty,
        });
      }
      if (node.kind === 'generator_geothermal' && node.config.enabled && !node.hasHeatSource) {
        diagnostics.push({
          id: `noheat_${node.objectId}`,
          severity: 'warning',
          kind: 'generator_no_heat',
          message: `Geothermal Generator at (${node.tx}, ${node.ty}) requires lava or deep magma strata nearby.`,
          objectId: node.objectId,
          tx: node.tx,
          ty: node.ty,
        });
      }
      if (node.warning && (node.kind === 'pole' || node.kind === 'pole_hv')) {
        diagnostics.push({
          id: `pole_${node.objectId}`,
          severity: 'info',
          kind: 'pole_limit',
          message: node.warning,
          objectId: node.objectId,
          tx: node.tx,
          ty: node.ty,
        });
      }
    }

    // Balance each independent network
    for (const [netId, members] of networkNodes.entries()) {
      const generators = members.filter(
        (m) =>
          m.kind === 'generator_basic' ||
          m.kind === 'generator_steam' ||
          m.kind === 'generator_geothermal' ||
          m.kind === 'generator_ancient'
      );
      const batteries = members.filter((m) => m.kind === 'battery' && m.config.enabled);
      const consumers = members.filter((m) => m.kind === 'consumer');

      const genWatts = generators.reduce((s, g) => s + g.currentOutputWatts, 0);
      const capWatts = generators.reduce(
        (s, g) => s + (g.config.enabled ? g.config.configuredOutputWatts * g.config.efficiencySetting : 0),
        0
      );
      const demandWatts = consumers.reduce((s, c) => s + c.currentDemandWatts, 0);

      let availableWatts = genWatts;
      let netBatWatts = 0;

      // Excess power charges batteries (strict energy conservation: Wh += W * dt / 3600)
      const dtHours = dtSeconds / 3600;
      if (genWatts > demandWatts && batteries.length > 0) {
        let surplus = genWatts - demandWatts;
        for (const bat of batteries) {
          const roomWh = Math.max(0, bat.batteryCapacityWh - bat.batteryChargeWh);
          if (roomWh <= 0.0001 || surplus <= 0.01) continue;
          const maxRoomW = roomWh / Math.max(1e-6, dtHours);
          const chargeW = Math.min(surplus, bat.config.batteryMaxChargeWatts, maxRoomW);
          bat.batteryChargeWh += chargeW * dtHours;
          bat.batteryRateWatts = chargeW;
          surplus -= chargeW;
          netBatWatts += chargeW;
        }
      } else if (demandWatts > genWatts && batteries.length > 0) {
        let deficit = demandWatts - genWatts;
        for (const bat of batteries) {
          if (bat.batteryChargeWh <= 0.0001 || deficit <= 0.01) continue;
          const maxStoredW = bat.batteryChargeWh / Math.max(1e-6, dtHours);
          const dischargeW = Math.min(deficit, bat.config.batteryMaxDischargeWatts, maxStoredW);
          bat.batteryChargeWh = Math.max(0, bat.batteryChargeWh - dischargeW * dtHours);
          bat.batteryRateWatts = -dischargeW;
          availableWatts += dischargeW;
          deficit -= dischargeW;
          netBatWatts -= dischargeW;
        }
      }

      // Priority-tiered power allocation (critical -> high -> normal -> low)
      const grouped = new Map<number, PowerNodeState[]>();
      for (const c of consumers) {
        const machine = world.machineManager.getMachine(c.objectId);
        const prio = machine ? POWER_PRIORITY_WEIGHT[machine.settings.powerPriority ?? 'normal'] : 1;
        let arr = grouped.get(prio);
        if (!arr) {
          arr = [];
          grouped.set(prio, arr);
        }
        arr.push(c);
      }

      let remaining = availableWatts;
      let netShortages = 0;
      for (const prio of [3, 2, 1, 0]) {
        const tier = grouped.get(prio);
        if (!tier || tier.length === 0) continue;
        const tierDemand = tier.reduce((s, c) => s + c.currentDemandWatts, 0);
        if (tierDemand <= 0.001) {
          for (const c of tier) {
            c.satisfaction = 1;
            c.warning = null;
          }
          continue;
        }
        const ratio = Math.max(0, Math.min(1, remaining / tierDemand));
        remaining = Math.max(0, remaining - tierDemand * ratio);
        for (const c of tier) {
          c.satisfaction = c.currentDemandWatts > 0 ? ratio : 1;
          if (c.currentDemandWatts > 0 && ratio < 0.99) {
            netShortages++;
            c.warning = `Low power (${Math.round(ratio * 100)}%) on Network #${netId}.`;
          } else {
            c.warning = null;
          }
        }
      }

      const batCh = batteries.reduce((s, b) => s + b.batteryChargeWh, 0);
      const batCap = batteries.reduce((s, b) => s + b.batteryCapacityWh, 0);
      const effPct = demandWatts > 0.01 ? Math.min(100, Math.round((availableWatts / demandWatts) * 100)) : 100;

      if (batCap > 0 && batCh / batCap < 0.15) {
        diagnostics.push({
          id: `batlow_${netId}`,
          severity: 'warning',
          kind: 'battery_low',
          message: `Battery storage on Power Network #${netId} is nearly depleted (${Math.round((batCh / batCap) * 100)}%).`,
        });
      }
      if (demandWatts > genWatts + 0.5 && netShortages > 0) {
        diagnostics.push({
          id: `def_${netId}`,
          severity: 'critical',
          kind: 'power_deficit',
          message: `Power Network #${netId} needs ${Math.round(demandWatts)}W but only supplies ${Math.round(availableWatts)}W.`,
        });
      }

      networks.push({
        networkId: netId,
        generationWatts: Math.round(genWatts),
        capacityWatts: Math.round(capWatts),
        consumptionWatts: Math.round(demandWatts),
        batteryChargeWh: Number(batCh.toFixed(1)),
        batteryCapacityWh: batCap,
        batteryNetWatts: Math.round(netBatWatts),
        efficiencyPct: effPct,
        nodeCount: members.length,
        generatorCount: generators.length,
        consumerCount: consumers.length,
        shortageCount: netShortages,
        colorHex: getPowerNetworkColorHex(netId),
      });

      totalGen += genWatts;
      totalCap += capWatts;
      totalCon += demandWatts;
      totalBatCh += batCh;
      totalBatCap += batCap;
      totalBatNet += netBatWatts;
      connectedMachines += consumers.length;
      shortageCount += netShortages;
    }

    this.lastStats = {
      totalGenerationWatts: Math.round(totalGen),
      totalCapacityWatts: Math.round(totalCap),
      totalConsumptionWatts: Math.round(totalCon),
      totalBatteryChargeWh: Number(totalBatCh.toFixed(1)),
      totalBatteryCapacityWh: totalBatCap,
      totalBatteryNetWatts: Math.round(totalBatNet),
      avgEfficiencyPct: totalCon > 0.01 ? Math.min(100, Math.round((totalGen / totalCon) * 100)) : 100,
      connectedMachineCount: connectedMachines,
      shortageCount,
      networks,
      diagnostics,
    };
  }

  private stepGenerator(node: PowerNodeState, dtSeconds: number, world: WorldManager): void {
    if (!node.config.enabled) {
      node.currentOutputWatts = 0;
      return;
    }
    const researchGenMult = world.research.getModifiers().powerGenMult;
    const baseOut = node.config.configuredOutputWatts * node.config.efficiencySetting * researchGenMult;

    if (node.kind === 'generator_basic') {
      if (node.fuelRemainingSec <= 0.0001) {
        const inv = this.fuelInventories.get(node.objectId);
        const stack = inv?.getSlot(0);
        if (stack) {
          const fuelDef = getFuelDef(stack.itemId);
          if (fuelDef && inv!.removeFromSlot(0, 1)) {
            node.activeFuelItemId = fuelDef.itemId;
            node.fuelMaxSec = fuelDef.burnTimeSec;
            node.fuelRemainingSec = fuelDef.burnTimeSec;
          }
        }
      }
      if (node.fuelRemainingSec > 0.0001) {
        node.fuelRemainingSec = Math.max(0, node.fuelRemainingSec - dtSeconds * node.config.efficiencySetting);
        node.currentOutputWatts = baseOut;
        node.warning = null;
      } else {
        node.activeFuelItemId = null;
        node.fuelMaxSec = 0;
        node.currentOutputWatts = 0;
        node.warning = 'Out of fuel (insert Coal or Timber)';
      }
      return;
    }

    if (node.kind === 'generator_steam') {
      const needSteam = STEAM_PER_SEC_BASE * dtSeconds * node.config.efficiencySetting;
      const pulled = world.fluids.consumeAdjacentFluid(node.tx, node.ty, node.width, node.height, 'steam', needSteam);
      node.steamAvailable = pulled;
      if (pulled > 0.001) {
        const ratio = Math.min(1, pulled / Math.max(1e-6, needSteam));
        node.currentOutputWatts = baseOut * ratio;
        node.warning = ratio < 0.95 ? 'Low steam supply' : null;
      } else {
        node.currentOutputWatts = 0;
        node.warning = 'Waiting for Steam pipe connection';
      }
      return;
    }

    if (node.kind === 'generator_geothermal') {
      node.hasHeatSource = this.isGeothermalSite(world, node);
      if (node.hasHeatSource) {
        node.currentOutputWatts = baseOut;
        node.warning = null;
      } else {
        node.currentOutputWatts = 0;
        node.warning = 'Requires nearby lava or deep magma strata';
      }
      return;
    }

    if (node.kind === 'generator_ancient') {
      node.hasHeatSource = true;
      node.currentOutputWatts = baseOut;
      node.warning = null;
    }
  }

  private measureConsumerDemand(node: PowerNodeState, world: WorldManager): number {
    const researchDemandMult = world.research.getModifiers().powerDemandMult;
    const machine = world.machineManager.getMachine(node.objectId);
    if (machine) {
      if (!machine.enabled) return 0;
      const recipe = machine.getSelectedRecipe();
      const baseWatts = recipe?.powerDemandWatts ?? machine.def.powerRequirementWatts;
      if (baseWatts <= 0) return 0;
      const modMult = machine.getUpgradeModuleEffects().powerDemandMult;
      // Standby 10% draw when waiting/idle; full scaled draw when active
      if (machine.state === 'waiting_for_input' || machine.state === 'output_full' || machine.state === 'idle') {
        return baseWatts * 0.1 * researchDemandMult;
      }
      return baseWatts * machine.settings.speedSetting * researchDemandMult * modMult;
    }
    if (node.buildingId === 'inline_pump') {
      const fn = world.fluids.getNode(node.objectId);
      if (fn && fn.config.pumpEnabled) return 15 * researchDemandMult;
    }
    if (node.buildingId === 'automated_lab') {
      return 65 * researchDemandMult;
    }
    if (node.buildingId === 'ancient_chamber') {
      return 120 * researchDemandMult;
    }
    return 0;
  }

  getStats(): PowerStatsSnapshot {
    if (this.lastStats) return this.lastStats;
    return {
      totalGenerationWatts: 0,
      totalCapacityWatts: 0,
      totalConsumptionWatts: 0,
      totalBatteryChargeWh: 0,
      totalBatteryCapacityWh: 0,
      totalBatteryNetWatts: 0,
      avgEfficiencyPct: 100,
      connectedMachineCount: 0,
      shortageCount: 0,
      networks: [],
      diagnostics: [],
    };
  }

  serialize(): SerializedPowerState {
    const nodes = [];
    for (const n of this.nodes.values()) {
      const fInv = this.fuelInventories.get(n.objectId);
      nodes.push({
        objectId: n.objectId,
        config: { ...n.config },
        fuelRemainingSec: n.fuelRemainingSec,
        fuelMaxSec: n.fuelMaxSec,
        activeFuelItemId: n.activeFuelItemId,
        fuelInventory: fInv ? fInv.serialize() : undefined,
        batteryChargeWh: n.batteryChargeWh,
      });
    }
    return { nodes };
  }

  hydrate(state: SerializedPowerState | null | undefined, world: WorldManager): void {
    this.clear();
    this.syncAllFromPlacedObjects(world);
    if (!state || !Array.isArray(state.nodes)) return;
    for (const raw of state.nodes) {
      if (!raw || typeof raw.objectId !== 'string') continue;
      const node = this.nodes.get(raw.objectId);
      if (!node) continue;
      if (raw.config) node.config = { ...node.config, ...raw.config };
      if (typeof raw.fuelRemainingSec === 'number') node.fuelRemainingSec = Math.max(0, raw.fuelRemainingSec);
      if (typeof raw.fuelMaxSec === 'number') node.fuelMaxSec = Math.max(0, raw.fuelMaxSec);
      if (typeof raw.activeFuelItemId === 'string' || raw.activeFuelItemId === null) {
        node.activeFuelItemId = raw.activeFuelItemId ?? null;
      }
      if (typeof raw.batteryChargeWh === 'number' && Number.isFinite(raw.batteryChargeWh)) {
        node.batteryChargeWh = Math.max(0, Math.min(node.batteryCapacityWh, raw.batteryChargeWh));
      }
      if (raw.fuelInventory && node.kind === 'generator_basic') {
        const inv = this.fuelInventories.get(node.objectId) ?? new InventoryContainer(1);
        inv.hydrate(raw.fuelInventory);
        this.fuelInventories.set(node.objectId, inv);
      }
    }
    this.topologyDirty = true;
  }
}
