import type { PlacedWorldObject } from '../building/PlacedObjectManager';
import { validateBuildingPlacement } from '../building/PlacementValidator';
import { getBuildingDef, getRotatedFootprint } from '../data/registries/BuildingRegistry';
import {
  createDefaultFluidConfig,
  getFluidBuildingSpec,
  getFluidDef,
  type FluidDiagnostic,
  type FluidId,
  type FluidNetworkSummary,
  type FluidNodeConfig,
  type FluidNodeState,
  type FluidStatsSnapshot,
  type PipeDragPreview,
  type PipeDragSegment,
  type SerializedFluidState,
} from '../data/types/fluids';
import {
  dirToRotation,
  dirToVec,
  rotationToDir,
  vecToDir,
  type CardinalDir,
} from '../data/types/logistics';
import type { InventoryContainer } from '../inventory/InventoryContainer';
import type { WorldManager } from '../world/WorldManager';

/**
 * Centralized fluid transportation engine for water, steam, crude oil, lava,
 * chemical fluids, and liquid fuel.
 * - Independent of camera position, zoom tier, and chunk unloading (no offline production).
 * - Preserves strict fluid conservation with pressure equalization, pumps, tanks, valves, and filters.
 */
export class FluidManager {
  private readonly nodes = new Map<string, FluidNodeState>();
  private readonly tileToNodeId = new Map<string, string>();
  private topologyDirty = true;
  private lastStats: FluidStatsSnapshot | null = null;

  clear(): void {
    this.nodes.clear();
    this.tileToNodeId.clear();
    this.topologyDirty = true;
    this.lastStats = null;
  }

  markDirty(): void {
    this.topologyDirty = true;
  }

  getNode(objectId: string): FluidNodeState | null {
    return this.nodes.get(objectId) ?? null;
  }

  getAllNodes(): FluidNodeState[] {
    return Array.from(this.nodes.values());
  }

  getNodeAtTile(tx: number, ty: number): FluidNodeState | null {
    const id = this.tileToNodeId.get(`${tx},${ty}`);
    return id ? (this.nodes.get(id) ?? null) : null;
  }

  updateConfig(objectId: string, patch: Partial<FluidNodeConfig>): boolean {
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
      }
    }
    this.topologyDirty = true;
  }

  syncObjectAdded(obj: PlacedWorldObject): void {
    this.ensureNodeForObject(obj);
    this.topologyDirty = true;
  }

  syncObjectRemoved(objectId: string): void {
    this.nodes.delete(objectId);
    this.topologyDirty = true;
  }

  syncObjectRotated(obj: PlacedWorldObject): void {
    const node = this.nodes.get(obj.id);
    if (!node) return;
    node.rotation = obj.rotation;
    const def = getBuildingDef(obj.buildingId);
    const fp = def ? getRotatedFootprint(def, obj.rotation) : { width: 1, height: 1 };
    node.width = fp.width;
    node.height = fp.height;
    this.topologyDirty = true;
  }

  private ensureNodeForObject(obj: PlacedWorldObject): FluidNodeState | null {
    const existing = this.nodes.get(obj.id);
    const def = getBuildingDef(obj.buildingId);
    if (!def) return null;
    const fp = getRotatedFootprint(def, obj.rotation);

    if (existing) {
      existing.tx = obj.tx;
      existing.ty = obj.ty;
      existing.width = fp.width;
      existing.height = fp.height;
      existing.rotation = obj.rotation;
      return existing;
    }

    const spec = getFluidBuildingSpec(obj.buildingId);
    if (!spec) return null;

    const node: FluidNodeState = {
      objectId: obj.id,
      buildingId: obj.buildingId,
      kind: spec.kind,
      tx: obj.tx,
      ty: obj.ty,
      width: fp.width,
      height: fp.height,
      rotation: obj.rotation,
      networkId: 0,
      fluidId: null,
      amount: 0,
      capacity: spec.capacity,
      flowRatePerSec: 0,
      pressure: 0,
      blocked: false,
      warning: null,
      config: createDefaultFluidConfig(spec),
      connectedIds: [],
    };
    this.nodes.set(obj.id, node);
    return node;
  }

  /**
   * Computes L-shaped orthogonal drag-to-build path for fluid pipes.
   */
  computePipeDragPreview(
    startTx: number,
    startTy: number,
    endTx: number,
    endTy: number,
    world: WorldManager,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): PipeDragPreview {
    const buildingId = 'fluid_pipe';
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
    const segments: PipeDragSegment[] = [];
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
        : { valid: false, reason: 'Invalid pipe.' };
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

  constructPipeDragRun(
    preview: PipeDragPreview,
    world: WorldManager,
    inventory: InventoryContainer,
    unlimitedResources: boolean
  ): { ok: boolean; placedCount: number; skippedCount: number; reason?: string } {
    const def = getBuildingDef(preview.buildingId);
    if (!def) return { ok: false, placedCount: 0, skippedCount: preview.segments.length, reason: 'Unknown pipe.' };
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

  private getAdjacentNodesForFootprint(tx: number, ty: number, width: number, height: number): FluidNodeState[] {
    const seen = new Set<string>();
    const out: FluidNodeState[] = [];
    const check = (x: number, y: number) => {
      const n = this.getNodeAtTile(x, y);
      if (n && !seen.has(n.objectId)) {
        seen.add(n.objectId);
        out.push(n);
      }
    };
    for (let x = tx; x < tx + width; x++) {
      check(x, ty - 1);
      check(x, ty + height);
    }
    for (let y = ty; y < ty + height; y++) {
      check(tx - 1, y);
      check(tx + width, y);
    }
    return out;
  }

  /**
   * Injects fluid into any adjacent compatible pipe/tank node (used by machines, extractors, and boilers).
   * Returns exact amount inserted. Never discards or creates fluid.
   */
  injectAdjacentFluid(
    tx: number,
    ty: number,
    width: number,
    height: number,
    fluidId: FluidId,
    amount: number
  ): number {
    if (amount <= 0) return 0;
    const adj = this.getAdjacentNodesForFootprint(tx, ty, width, height);
    let remaining = amount;
    for (const node of adj) {
      if (remaining <= 0.0001) break;
      if (node.kind === 'valve' && !node.config.valveOpen) continue;
      if (node.config.filterFluidId && node.config.filterFluidId !== fluidId) continue;
      if (node.fluidId && node.fluidId !== fluidId && node.amount > 0.01) continue;
      const room = Math.max(0, node.capacity - node.amount);
      if (room <= 0.0001) continue;
      const add = Math.min(remaining, room);
      node.fluidId = fluidId;
      node.amount += add;
      remaining -= add;
    }
    return amount - remaining;
  }

  /**
   * Checks free room available across adjacent compatible fluid nodes.
   */
  getAdjacentFluidRoom(
    tx: number,
    ty: number,
    width: number,
    height: number,
    fluidId: FluidId
  ): number {
    const adj = this.getAdjacentNodesForFootprint(tx, ty, width, height);
    let room = 0;
    for (const node of adj) {
      if (node.kind === 'valve' && !node.config.valveOpen) continue;
      if (node.config.filterFluidId && node.config.filterFluidId !== fluidId) continue;
      if (node.fluidId && node.fluidId !== fluidId && node.amount > 0.01) continue;
      room += Math.max(0, node.capacity - node.amount);
    }
    return room;
  }

  /**
   * Returns total available amount of a specific fluid across adjacent open pipes/tanks.
   */
  getAdjacentFluidAmount(
    tx: number,
    ty: number,
    width: number,
    height: number,
    fluidId: FluidId
  ): number {
    const adj = this.getAdjacentNodesForFootprint(tx, ty, width, height);
    let total = 0;
    for (const node of adj) {
      if (node.kind === 'valve' && !node.config.valveOpen) continue;
      if (node.fluidId === fluidId && node.amount > 0.0001) {
        total += node.amount;
      }
    }
    return total;
  }

  /**
   * Consumes fluid from adjacent compatible pipe/tank nodes.
   * Returns exact amount consumed.
   */
  consumeAdjacentFluid(
    tx: number,
    ty: number,
    width: number,
    height: number,
    fluidId: FluidId,
    amount: number
  ): number {
    if (amount <= 0) return 0;
    const adj = this.getAdjacentNodesForFootprint(tx, ty, width, height);
    let remaining = amount;
    for (const node of adj) {
      if (remaining <= 0.0001) break;
      if (node.kind === 'valve' && !node.config.valveOpen) continue;
      if (node.fluidId !== fluidId || node.amount <= 0.0001) continue;
      const take = Math.min(remaining, node.amount);
      node.amount -= take;
      if (node.amount <= 0.0001) {
        node.amount = 0;
        node.fluidId = null;
      }
      remaining -= take;
    }
    return amount - remaining;
  }

  hasWrongAdjacentFluid(
    tx: number,
    ty: number,
    width: number,
    height: number,
    expectedFluidId: FluidId
  ): FluidId | null {
    const adj = this.getAdjacentNodesForFootprint(tx, ty, width, height);
    for (const node of adj) {
      if (node.fluidId && node.fluidId !== expectedFluidId && node.amount > 0.1) {
        return node.fluidId;
      }
    }
    return null;
  }

  rebuildTopology(): void {
    this.topologyDirty = false;
    this.tileToNodeId.clear();
    const all = Array.from(this.nodes.values());
    for (const n of all) {
      n.connectedIds = [];
      n.networkId = 0;
      for (let dy = 0; dy < n.height; dy++) {
        for (let dx = 0; dx < n.width; dx++) {
          this.tileToNodeId.set(`${n.tx + dx},${n.ty + dy}`, n.objectId);
        }
      }
    }

    for (const n of all) {
      if (n.kind === 'valve' && !n.config.valveOpen) continue;
      const adj = this.getAdjacentNodesForFootprint(n.tx, n.ty, n.width, n.height);
      for (const other of adj) {
        if (other.kind === 'valve' && !other.config.valveOpen) continue;
        if (!n.connectedIds.includes(other.objectId)) {
          n.connectedIds.push(other.objectId);
        }
      }
    }

    // BFS connected fluid networks
    let nextNet = 1;
    const visited = new Set<string>();
    for (const start of all) {
      if (visited.has(start.objectId)) continue;
      const netId = nextNet++;
      const q: FluidNodeState[] = [start];
      visited.add(start.objectId);
      while (q.length > 0) {
        const cur = q.shift()!;
        cur.networkId = netId;
        for (const nid of cur.connectedIds) {
          if (visited.has(nid)) continue;
          const nb = this.nodes.get(nid);
          if (nb) {
            visited.add(nid);
            q.push(nb);
          }
        }
      }
    }
  }

  /**
   * Advances fluid equalization, pump-assisted flow, valve/filter checks, and pressure stats.
   */
  step(dtSeconds: number, world: WorldManager): void {
    if (dtSeconds <= 0) return;
    if (this.topologyDirty) {
      this.rebuildTopology();
    }

    const all = Array.from(this.nodes.values());
    for (const n of all) {
      n.flowRatePerSec = 0;
      n.blocked = false;
      n.warning = null;
      if (n.amount <= 0.0001) {
        n.amount = 0;
        n.fluidId = null;
      }
    }

    // 1. Active directional pump transfers
    for (const node of all) {
      if (node.kind !== 'pump' || !node.config.pumpEnabled) continue;
      const pwrSat = world.power.getSatisfactionForObject(node.objectId);
      const effectiveMult = pwrSat > 0.05 ? pwrSat : 0.25; // slight manual backup head
      const dir = rotationToDir(node.rotation);
      const v = dirToVec(dir);
      const src = this.getNodeAtTile(node.tx - v.dx, node.ty - v.dy);
      const dst = this.getNodeAtTile(node.tx + v.dx, node.ty + v.dy);
      if (!src || !dst || !src.fluidId || src.amount <= 0.001) continue;
      if (dst.kind === 'valve' && !dst.config.valveOpen) {
        node.blocked = true;
        node.warning = 'Output valve is closed.';
        continue;
      }
      if (dst.config.filterFluidId && dst.config.filterFluidId !== src.fluidId) {
        node.blocked = true;
        node.warning = `Blocked by filter (${getFluidDef(dst.config.filterFluidId).name} only).`;
        continue;
      }
      if (dst.fluidId && dst.fluidId !== src.fluidId && dst.amount > 0.01) {
        node.blocked = true;
        node.warning = `Wrong fluid (${getFluidDef(dst.fluidId).name}) in downstream pipe.`;
        continue;
      }
      const fDef = getFluidDef(src.fluidId);
      const maxMove = node.config.maxFlowRatePerSec * fDef.flowFactor * effectiveMult * dtSeconds;
      const room = Math.max(0, dst.capacity - dst.amount);
      const moved = Math.min(src.amount, room, maxMove);
      if (moved > 0.0001) {
        dst.fluidId = src.fluidId;
        dst.amount += moved;
        src.amount -= moved;
        if (src.amount <= 0.0001) {
          src.amount = 0;
          src.fluidId = null;
        }
        node.fluidId = dst.fluidId;
        node.flowRatePerSec = moved / dtSeconds;
      } else if (room <= 0.01) {
        node.blocked = true;
        node.warning = 'Downstream pipe or tank is full.';
      }
    }

    // 2. Pressure-based equalization across connected pairs (strict mass conservation)
    for (const a of all) {
      if (a.kind === 'valve' && !a.config.valveOpen) {
        a.blocked = true;
        a.warning = 'Valve closed';
        continue;
      }
      if (!a.fluidId || a.amount <= 0.001) continue;
      const fDef = getFluidDef(a.fluidId);

      for (const nid of a.connectedIds) {
        const b = this.nodes.get(nid);
        if (!b || b.objectId <= a.objectId) continue;
        if (b.kind === 'valve' && !b.config.valveOpen) continue;

        // Enforce one-way valve direction if set
        if (a.kind === 'valve' && a.config.oneWayOnly) {
          const v = dirToVec(rotationToDir(a.rotation));
          if (b.tx !== a.tx + v.dx || b.ty !== a.ty + v.dy) continue;
        }

        // Respect fluid filters
        if (a.config.filterFluidId && a.fluidId && a.config.filterFluidId !== a.fluidId) {
          a.blocked = true;
          a.warning = `Filter allows ${getFluidDef(a.config.filterFluidId).name} only`;
          continue;
        }
        if (b.config.filterFluidId && a.fluidId && b.config.filterFluidId !== a.fluidId) {
          a.blocked = true;
          a.warning = `Blocked by neighbor filter (${getFluidDef(b.config.filterFluidId).name} only)`;
          continue;
        }

        // Prevent silent mixing/overwriting of incompatible fluids
        if (b.fluidId && b.fluidId !== a.fluidId && b.amount > 0.01) {
          a.blocked = true;
          b.blocked = true;
          a.warning = `Fluid conflict: ${fDef.name} vs ${getFluidDef(b.fluidId).name}`;
          b.warning = a.warning;
          continue;
        }

        const pA = a.amount / a.capacity;
        const pB = b.amount / b.capacity;
        const diff = pA - pB;
        if (Math.abs(diff) < 0.005) continue;

        const maxRate = Math.min(a.config.maxFlowRatePerSec, b.config.maxFlowRatePerSec) * fDef.flowFactor;
        const targetFlow = Math.abs(diff) * Math.min(a.capacity, b.capacity) * 0.5;
        const moved = Math.min(targetFlow, maxRate * dtSeconds);

        if (diff > 0) {
          const actual = Math.min(moved, a.amount, b.capacity - b.amount);
          if (actual > 0.0001) {
            b.fluidId = a.fluidId;
            a.amount -= actual;
            b.amount += actual;
            const rate = actual / dtSeconds;
            a.flowRatePerSec = Math.max(a.flowRatePerSec, rate);
            b.flowRatePerSec = Math.max(b.flowRatePerSec, rate);
          }
        } else {
          const actual = Math.min(moved, b.amount, a.capacity - a.amount);
          if (actual > 0.0001) {
            a.fluidId = b.fluidId;
            b.amount -= actual;
            a.amount += actual;
            const rate = actual / dtSeconds;
            a.flowRatePerSec = Math.max(a.flowRatePerSec, rate);
            b.flowRatePerSec = Math.max(b.flowRatePerSec, rate);
          }
        }
      }
    }

    // 3. Recompute pressures & summarize networks/diagnostics
    const netMap = new Map<number, FluidNodeState[]>();
    let totalPipes = 0;
    let totalTanks = 0;
    let totalPumps = 0;
    let totalValves = 0;
    let totalVol = 0;
    let totalCap = 0;
    let blockedCount = 0;
    const diagnostics: FluidDiagnostic[] = [];

    for (const n of all) {
      n.pressure = Math.min(1, n.amount / Math.max(1, n.capacity));
      if (n.kind === 'pipe' || n.kind === 'junction' || n.kind === 'filter') totalPipes++;
      if (n.kind === 'tank') totalTanks++;
      if (n.kind === 'pump') totalPumps++;
      if (n.kind === 'valve') totalValves++;
      totalVol += n.amount;
      totalCap += n.capacity;
      if (n.blocked) blockedCount++;

      if (n.kind === 'tank' && n.amount >= n.capacity * 0.99) {
        diagnostics.push({
          id: `tfull_${n.objectId}`,
          severity: 'info',
          kind: 'tank_full',
          message: `Storage Tank at (${n.tx}, ${n.ty}) is full (${Math.round(n.amount)}/${n.capacity}).`,
          objectId: n.objectId,
          tx: n.tx,
          ty: n.ty,
        });
      }
      if (n.warning && n.warning.includes('conflict')) {
        diagnostics.push({
          id: `fconf_${n.objectId}`,
          severity: 'critical',
          kind: 'wrong_fluid',
          message: `${n.warning} at (${n.tx}, ${n.ty}).`,
          objectId: n.objectId,
          tx: n.tx,
          ty: n.ty,
        });
      } else if (n.blocked && n.warning) {
        diagnostics.push({
          id: `fblk_${n.objectId}`,
          severity: 'warning',
          kind: 'pipe_blocked',
          message: `Pipe/Pump at (${n.tx}, ${n.ty}): ${n.warning}`,
          objectId: n.objectId,
          tx: n.tx,
          ty: n.ty,
        });
      }

      if (n.networkId > 0) {
        let arr = netMap.get(n.networkId);
        if (!arr) {
          arr = [];
          netMap.set(n.networkId, arr);
        }
        arr.push(n);
      }
    }

    const networks: FluidNetworkSummary[] = [];
    for (const [netId, members] of netMap.entries()) {
      const vol = members.reduce((s, m) => s + m.amount, 0);
      const cap = members.reduce((s, m) => s + m.capacity, 0);
      const domFluid = members.find((m) => m.fluidId && m.amount > 0.01)?.fluidId ?? null;
      const flow = members.reduce((s, m) => Math.max(s, m.flowRatePerSec), 0);
      const blk = members.filter((m) => m.blocked).length;
      networks.push({
        networkId: netId,
        fluidId: domFluid,
        totalAmount: Number(vol.toFixed(1)),
        totalCapacity: cap,
        avgPressurePct: cap > 0 ? Math.round((vol / cap) * 100) : 0,
        totalFlowRate: Number(flow.toFixed(1)),
        nodeCount: members.length,
        blockedCount: blk,
        colorHex: domFluid ? getFluidDef(domFluid).colorHex : '#64748b',
      });
    }

    this.lastStats = {
      totalPipeNodes: totalPipes,
      totalTanks,
      totalPumps,
      totalValves,
      totalFluidVolume: Number(totalVol.toFixed(1)),
      totalFluidCapacity: totalCap,
      blockedCount,
      networks,
      diagnostics,
    };
  }

  getStats(): FluidStatsSnapshot {
    if (this.lastStats) return this.lastStats;
    return {
      totalPipeNodes: 0,
      totalTanks: 0,
      totalPumps: 0,
      totalValves: 0,
      totalFluidVolume: 0,
      totalFluidCapacity: 0,
      blockedCount: 0,
      networks: [],
      diagnostics: [],
    };
  }

  serialize(): SerializedFluidState {
    const nodes = [];
    for (const n of this.nodes.values()) {
      nodes.push({
        objectId: n.objectId,
        fluidId: n.fluidId,
        amount: n.amount,
        config: { ...n.config },
      });
    }
    return { nodes };
  }

  hydrate(state: SerializedFluidState | null | undefined, world: WorldManager): void {
    this.clear();
    this.syncAllFromPlacedObjects(world);
    if (!state || !Array.isArray(state.nodes)) return;
    for (const raw of state.nodes) {
      if (!raw || typeof raw.objectId !== 'string') continue;
      const node = this.nodes.get(raw.objectId);
      if (!node) continue;
      if (raw.config) node.config = { ...node.config, ...raw.config };
      if (raw.fluidId && typeof raw.amount === 'number' && Number.isFinite(raw.amount) && raw.amount > 0) {
        node.fluidId = raw.fluidId;
        node.amount = Math.max(0, Math.min(node.capacity, raw.amount));
      }
    }
    this.topologyDirty = true;
  }
}
