import { getItemDef } from '../data/registries/ItemRegistry';
import type {
  FactoryDiagnostic,
  FactoryStatsSnapshot,
  ItemFlowMetric,
  LogisticsNodeState,
  NetworkSummary,
} from '../data/types/logistics';
import type { WorldManager } from '../world/WorldManager';

const ROLLING_WINDOW_SEC = 60;
const BUCKET_COUNT = 12;
const BUCKET_SEC = ROLLING_WINDOW_SEC / BUCKET_COUNT;

const NETWORK_PALETTE = [
  '#38bdf8',
  '#f59e0b',
  '#34d399',
  '#a78bfa',
  '#fb7185',
  '#22d3ee',
  '#facc15',
  '#f97316',
];

interface ItemBucketTracker {
  producedTotal: number;
  consumedTotal: number;
  transportedTotal: number;
  producedBuckets: number[];
  consumedBuckets: number[];
  transportedBuckets: number[];
}

export function getNetworkColorHex(networkId: number): string {
  if (networkId <= 0) return '#64748b';
  return NETWORK_PALETTE[(networkId - 1) % NETWORK_PALETTE.length];
}

/**
 * Tracks factory-wide production, consumption, belt throughput, storage occupancy,
 * machine utilization, and plain-English bottleneck diagnostics.
 */
export class FactoryAnalytics {
  private readonly trackers = new Map<string, ItemBucketTracker>();
  private elapsedSec = 0;
  private activeBucketIndex = 0;
  private bucketAccumSec = 0;

  clear(): void {
    this.trackers.clear();
    this.elapsedSec = 0;
    this.activeBucketIndex = 0;
    this.bucketAccumSec = 0;
  }

  private getTracker(itemId: string): ItemBucketTracker {
    let t = this.trackers.get(itemId);
    if (!t) {
      t = {
        producedTotal: 0,
        consumedTotal: 0,
        transportedTotal: 0,
        producedBuckets: new Array<number>(BUCKET_COUNT).fill(0),
        consumedBuckets: new Array<number>(BUCKET_COUNT).fill(0),
        transportedBuckets: new Array<number>(BUCKET_COUNT).fill(0),
      };
      this.trackers.set(itemId, t);
    }
    return t;
  }

  step(dtSeconds: number): void {
    if (dtSeconds <= 0) return;
    this.elapsedSec += dtSeconds;
    this.bucketAccumSec += dtSeconds;
    while (this.bucketAccumSec >= BUCKET_SEC) {
      this.bucketAccumSec -= BUCKET_SEC;
      this.activeBucketIndex = (this.activeBucketIndex + 1) % BUCKET_COUNT;
      for (const t of this.trackers.values()) {
        t.producedBuckets[this.activeBucketIndex] = 0;
        t.consumedBuckets[this.activeBucketIndex] = 0;
        t.transportedBuckets[this.activeBucketIndex] = 0;
      }
    }
  }

  recordProduced(itemId: string, qty = 1): void {
    if (!itemId || qty <= 0) return;
    const t = this.getTracker(itemId);
    t.producedTotal += qty;
    t.producedBuckets[this.activeBucketIndex] += qty;
  }

  recordConsumed(itemId: string, qty = 1): void {
    if (!itemId || qty <= 0) return;
    const t = this.getTracker(itemId);
    t.consumedTotal += qty;
    t.consumedBuckets[this.activeBucketIndex] += qty;
  }

  recordTransported(itemId: string, qty = 1): void {
    if (!itemId || qty <= 0) return;
    const t = this.getTracker(itemId);
    t.transportedTotal += qty;
    t.transportedBuckets[this.activeBucketIndex] += qty;
  }

  buildSnapshot(
    world: WorldManager,
    nodes: ReadonlyArray<LogisticsNodeState>,
    playerInventoryCounts?: Readonly<Record<string, number>>
  ): FactoryStatsSnapshot {
    let totalBelts = 0;
    let totalSplitters = 0;
    let totalMergers = 0;
    let totalUndergroundLinks = 0;
    let totalLoaders = 0;
    let totalSorters = 0;
    let itemsInTransit = 0;
    let blockedBeltCount = 0;
    let disconnectedBeltCount = 0;

    const netMap = new Map<number, NetworkSummary>();
    const diagnostics: FactoryDiagnostic[] = [];

    for (const n of nodes) {
      itemsInTransit += n.items.length;
      if (n.kind === 'belt') totalBelts++;
      else if (n.kind === 'splitter') totalSplitters++;
      else if (n.kind === 'merger') totalMergers++;
      else if (n.kind === 'underground_entry' && n.pairedObjectId) totalUndergroundLinks++;
      else if (n.kind === 'loader' || n.kind === 'unloader') totalLoaders++;
      else if (n.kind === 'filter_sorter') totalSorters++;

      if (n.blocked) blockedBeltCount++;
      if (n.disconnected) disconnectedBeltCount++;

      if (n.networkId > 0) {
        let net = netMap.get(n.networkId);
        if (!net) {
          net = {
            networkId: n.networkId,
            nodeCount: 0,
            beltCount: 0,
            machineCount: 0,
            storageCount: 0,
            itemsInTransit: 0,
            blockedCount: 0,
            disconnectedCount: 0,
            colorHex: getNetworkColorHex(n.networkId),
          };
          netMap.set(n.networkId, net);
        }
        net.nodeCount++;
        if (n.kind === 'belt' || n.kind === 'underground_entry' || n.kind === 'underground_exit') {
          net.beltCount++;
        } else if (n.kind === 'machine_port') {
          net.machineCount++;
        } else if (n.kind === 'storage_port') {
          net.storageCount++;
        }
        net.itemsInTransit += n.items.length;
        if (n.blocked) net.blockedCount++;
        if (n.disconnected) net.disconnectedCount++;
      }

      if (n.blocked && diagnostics.length < 40) {
        const label =
          n.kind === 'splitter'
            ? 'Splitter'
            : n.kind === 'filter_sorter'
              ? 'Filter Sorter'
              : n.kind === 'underground_entry'
                ? 'Underground Entry'
                : 'Conveyor Belt';
        diagnostics.push({
          id: `blk_${n.objectId}`,
          severity: 'warning',
          category: 'logistics',
          title: `${label} blocked`,
          explanation: n.blockedReason ?? `${label} at (${n.tx}, ${n.ty}) cannot push items downstream.`,
          tx: n.tx,
          ty: n.ty,
          objectId: n.objectId,
        });
      } else if (n.kind === 'underground_entry' && !n.pairedObjectId && diagnostics.length < 40) {
        diagnostics.push({
          id: `ug_${n.objectId}`,
          severity: 'warning',
          category: 'logistics',
          title: 'Unpaired underground belt',
          explanation: `Underground entrance at (${n.tx}, ${n.ty}) has no matching exit within ${n.config.maxUndergroundDistance} tiles facing ${n.dir}.`,
          tx: n.tx,
          ty: n.ty,
          objectId: n.objectId,
        });
      } else if (n.disconnected && n.kind === 'belt' && diagnostics.length < 40) {
        diagnostics.push({
          id: `disc_${n.objectId}`,
          severity: 'info',
          category: 'logistics',
          title: 'Disconnected belt segment',
          explanation: `Conveyor at (${n.tx}, ${n.ty}) has no connected upstream or downstream machine, storage, or belt.`,
          tx: n.tx,
          ty: n.ty,
          objectId: n.objectId,
        });
      }
    }

    // Aggregate storage totals and detect full storage units
    const storedTotals = new Map<string, number>();
    if (playerInventoryCounts) {
      for (const [itemId, qty] of Object.entries(playerInventoryCounts)) {
        if (qty > 0) storedTotals.set(itemId, (storedTotals.get(itemId) ?? 0) + qty);
      }
    }
    let fullStorageCount = 0;
    for (const obj of world.placedObjects.getStorageObjects()) {
      const c = obj.container;
      if (!c) continue;
      let totalInCrate = 0;
      for (let i = 0; i < c.getCapacity(); i++) {
        const s = c.getSlot(i);
        if (s) {
          totalInCrate += s.quantity;
          storedTotals.set(s.itemId, (storedTotals.get(s.itemId) ?? 0) + s.quantity);
        }
      }
      const node = nodes.find((x) => x.objectId === obj.id);
      const limit = node?.config.storageLimitTotal ?? 0;
      const isFull =
        c.getUsedSlotCount() >= c.getCapacity() || (limit > 0 && totalInCrate >= limit);
      if (isFull) {
        fullStorageCount++;
        if (diagnostics.length < 40) {
          diagnostics.push({
            id: `full_${obj.id}`,
            severity: 'warning',
            category: 'storage',
            title: `${obj.label} is full`,
            explanation:
              limit > 0 && totalInCrate >= limit
                ? `${obj.label} at (${obj.tx}, ${obj.ty}) reached its configured limit of ${limit} items.`
                : `${obj.label} at (${obj.tx}, ${obj.ty}) has no open storage slots remaining.`,
            tx: obj.tx,
            ty: obj.ty,
            objectId: obj.id,
          });
        }
      }
    }

    // Machine utilization & diagnostics
    const machines = world.machineManager.getAllMachines();
    let workingMachineCount = 0;
    let inputShortageCount = 0;
    let outputCongestionCount = 0;
    let utilSum = 0;

    for (const m of machines) {
      const totalTime = m.stats.activeTimeSec + m.stats.idleTimeSec;
      const util = totalTime > 1 ? (m.stats.activeTimeSec / totalTime) * 100 : m.state === 'working' ? 100 : 0;
      utilSum += util;
      if (m.state === 'working') {
        workingMachineCount++;
      } else if (m.state === 'waiting_for_input') {
        inputShortageCount++;
        if (diagnostics.length < 45) {
          const obj = world.placedObjects.getObjectById(m.id);
          const recipe = m.getSelectedRecipe();
          const outName = recipe?.outputs[0] ? getItemDef(recipe.outputs[0].itemId).name : (obj?.label ?? m.def.name);
          diagnostics.push({
            id: `min_${m.id}`,
            severity: 'warning',
            category: 'production',
            title: `${outName} shortage`,
            explanation: `${obj?.label ?? m.def.name} at (${m.tx}, ${m.ty}) is paused: ${m.diagnostic}.`,
            tx: m.tx,
            ty: m.ty,
            objectId: m.id,
          });
        }
      } else if (m.state === 'output_full') {
        outputCongestionCount++;
        if (diagnostics.length < 45) {
          const obj = world.placedObjects.getObjectById(m.id);
          diagnostics.push({
            id: `mout_${m.id}`,
            severity: 'critical',
            category: 'machine',
            title: `${obj?.label ?? m.def.name} output blocked`,
            explanation: `${obj?.label ?? m.def.name} at (${m.tx}, ${m.ty}) stopped because its output inventory or downstream belt is full.`,
            tx: m.tx,
            ty: m.ty,
            objectId: m.id,
          });
        }
      }
    }

    // Build item flow table
    const itemIds = new Set<string>([...this.trackers.keys(), ...storedTotals.keys()]);
    const windowFactor = 60 / Math.max(5, Math.min(ROLLING_WINDOW_SEC, this.elapsedSec || 5));
    const itemFlows: ItemFlowMetric[] = [];
    let totalThroughputPerMin = 0;

    for (const itemId of itemIds) {
      const t = this.trackers.get(itemId);
      const pSum = t ? t.producedBuckets.reduce((a, b) => a + b, 0) : 0;
      const cSum = t ? t.consumedBuckets.reduce((a, b) => a + b, 0) : 0;
      const trSum = t ? t.transportedBuckets.reduce((a, b) => a + b, 0) : 0;
      const producedPerMin = Math.round(pSum * windowFactor * 10) / 10;
      const consumedPerMin = Math.round(cSum * windowFactor * 10) / 10;
      const transportedPerMin = Math.round(trSum * windowFactor * 10) / 10;
      totalThroughputPerMin += transportedPerMin;

      const metric: ItemFlowMetric = {
        itemId,
        itemName: getItemDef(itemId).name,
        producedTotal: t?.producedTotal ?? 0,
        consumedTotal: t?.consumedTotal ?? 0,
        transportedTotal: t?.transportedTotal ?? 0,
        producedPerMin,
        consumedPerMin,
        transportedPerMin,
        storedTotal: storedTotals.get(itemId) ?? 0,
      };
      if (
        metric.producedTotal > 0 ||
        metric.consumedTotal > 0 ||
        metric.transportedTotal > 0 ||
        metric.storedTotal > 0
      ) {
        itemFlows.push(metric);
      }
    }

    itemFlows.sort(
      (a, b) =>
        b.transportedPerMin + b.producedPerMin + b.storedTotal * 0.05 -
        (a.transportedPerMin + a.producedPerMin + a.storedTotal * 0.05)
    );

    // Also include machine lifetime stats if no belt traffic recorded yet
    if (diagnostics.length === 0 && machines.length > 0) {
      diagnostics.push({
        id: 'ok_all',
        severity: 'info',
        category: 'logistics',
        title: 'Networks nominal',
        explanation: `${workingMachineCount}/${machines.length} machines running with ${itemsInTransit} item(s) moving across ${netMap.size} connected network(s).`,
      });
    }

    const severityRank = { critical: 0, warning: 1, info: 2 };
    diagnostics.sort((a, b) => severityRank[a.severity] - severityRank[b.severity]);

    return {
      capturedAtSec: Math.round(this.elapsedSec),
      totalBelts,
      totalSplitters,
      totalMergers,
      totalUndergroundLinks,
      totalLoaders,
      totalSorters,
      itemsInTransit,
      blockedBeltCount,
      disconnectedBeltCount,
      fullStorageCount,
      inputShortageCount,
      outputCongestionCount,
      machineCount: machines.length,
      workingMachineCount,
      avgMachineUtilizationPct: machines.length > 0 ? Math.round(utilSum / machines.length) : 0,
      totalThroughputPerMin: Math.round(totalThroughputPerMin * 10) / 10,
      itemFlows: itemFlows.slice(0, 24),
      networks: Array.from(netMap.values()).sort((a, b) => b.nodeCount - a.nodeCount),
      diagnostics,
    };
  }
}
