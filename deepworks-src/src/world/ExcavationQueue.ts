import { getTileDef, getTileMiningSpec } from '../data/registries/TileRegistry';
import type {
  ExcavationOrder,
  ExcavationPreviewSummary,
  ExplorationEffectModifiers,
  SerializedExcavationOrder,
} from '../data/types/exploration';
import { TileId } from '../data/types/world';
import type { WorldManager } from './WorldManager';

export interface ExcavationCompletedEvent {
  orderId: string;
  tx: number;
  ty: number;
  tileId: TileId;
  tileName: string;
  dropResourceKey: string | null;
  dropLabel: string;
  colorHex: string;
  worldX: number;
  worldY: number;
}

export interface ExcavationQueueResult {
  queuedCount: number;
  skippedCount: number;
  reason?: string;
}

/**
 * Manages manual single-tile and rectangular area excavation orders without a character.
 * Enforces block hardness, required tool tier, fog discovery check, controlled execution rate,
 * and clean cancellation/persistence.
 */
export class ExcavationQueue {
  private readonly orders: ExcavationOrder[] = [];
  private readonly orderByTile = new Map<string, ExcavationOrder>();
  private nextOrderSeq = 1;
  private maxQueuedOrders = 240;

  clear(): void {
    this.orders.length = 0;
    this.orderByTile.clear();
    this.nextOrderSeq = 1;
  }

  getAll(): ReadonlyArray<ExcavationOrder> {
    return this.orders;
  }

  getOrderAt(tx: number, ty: number): ExcavationOrder | null {
    return this.orderByTile.get(`${tx},${ty}`) ?? null;
  }

  getActiveCount(): number {
    return this.orders.length;
  }

  previewRect(
    txA: number,
    tyA: number,
    txB: number,
    tyB: number,
    world: WorldManager,
    modifiers: ExplorationEffectModifiers
  ): ExcavationPreviewSummary {
    const minTx = Math.max(0, Math.min(txA, txB));
    const maxTx = Math.min(world.getConfig().widthTiles - 1, Math.max(txA, txB));
    const minTy = Math.max(0, Math.min(tyA, tyB));
    const maxTy = Math.min(world.getConfig().heightTiles - 1, Math.max(tyA, tyB));

    let totalTiles = 0;
    let queueableCount = 0;
    let alreadyQueuedCount = 0;
    let blockedTierCount = 0;
    let unexploredCount = 0;
    let indestructibleCount = 0;
    let totalWorkSec = 0;
    const breakdownMap = new Map<string, { label: string; count: number }>();

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        totalTiles++;
        if (this.orderByTile.has(`${tx},${ty}`)) {
          alreadyQueuedCount++;
          continue;
        }
        if (!world.fogOfWar.isDiscovered(tx, ty)) {
          unexploredCount++;
          continue;
        }
        const tileId = world.getTileCollisionSafe(tx, ty);
        const def = getTileDef(tileId);
        if (tileId === TileId.Air || def.liquid) {
          continue;
        }
        if (!def.destructible) {
          indestructibleCount++;
          continue;
        }
        const spec = getTileMiningSpec(tileId);
        if (modifiers.excavationTier < spec.requiredToolTier) {
          blockedTierCount++;
          continue;
        }
        queueableCount++;
        totalWorkSec += Math.max(0.18, spec.hardnessSec / Math.max(0.25, modifiers.excavationSpeedMult));
        if (spec.dropResourceKey) {
          const prev = breakdownMap.get(spec.dropResourceKey);
          if (prev) {
            prev.count += 1;
          } else {
            breakdownMap.set(spec.dropResourceKey, { label: spec.dropLabel, count: 1 });
          }
        }
      }
    }

    const parallel = Math.max(1, modifiers.maxParallelOrders);
    const resourceBreakdown = Array.from(breakdownMap.entries())
      .map(([key, v]) => ({ key, label: v.label, count: v.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    return {
      minTx,
      minTy,
      maxTx,
      maxTy,
      totalTiles,
      queueableCount,
      alreadyQueuedCount,
      blockedTierCount,
      unexploredCount,
      indestructibleCount,
      estimatedSeconds: Math.round((totalWorkSec / parallel) * 10) / 10,
      resourceBreakdown,
    };
  }

  queueTile(
    tx: number,
    ty: number,
    world: WorldManager,
    modifiers: ExplorationEffectModifiers,
    tick = 0
  ): ExcavationQueueResult {
    return this.queueRect(tx, ty, tx, ty, world, modifiers, tick);
  }

  queueRect(
    txA: number,
    tyA: number,
    txB: number,
    tyB: number,
    world: WorldManager,
    modifiers: ExplorationEffectModifiers,
    tick = 0
  ): ExcavationQueueResult {
    const minTx = Math.max(0, Math.min(txA, txB));
    const maxTx = Math.min(world.getConfig().widthTiles - 1, Math.max(txA, txB));
    const minTy = Math.max(0, Math.min(tyA, tyB));
    const maxTy = Math.min(world.getConfig().heightTiles - 1, Math.max(tyA, tyB));

    let queuedCount = 0;
    let skippedCount = 0;
    let lastReason: string | undefined;

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (this.orders.length >= this.maxQueuedOrders) {
          lastReason = `Excavation queue limit reached (${this.maxQueuedOrders}).`;
          skippedCount++;
          continue;
        }
        const key = `${tx},${ty}`;
        if (this.orderByTile.has(key)) {
          skippedCount++;
          continue;
        }
        if (!world.fogOfWar.isDiscovered(tx, ty)) {
          lastReason = 'Survey unexplored sectors before excavating.';
          skippedCount++;
          continue;
        }
        const tileId = world.getTileCollisionSafe(tx, ty);
        const def = getTileDef(tileId);
        if (tileId === TileId.Air || def.liquid) {
          continue;
        }
        if (!def.destructible) {
          lastReason = `${def.name} cannot be excavated.`;
          skippedCount++;
          continue;
        }
        const spec = getTileMiningSpec(tileId);
        if (modifiers.excavationTier < spec.requiredToolTier) {
          lastReason = `${def.name} requires Advanced Mining Tools (Tier ${spec.requiredToolTier + 1}).`;
          skippedCount++;
          continue;
        }

        const order: ExcavationOrder = {
          id: `exc_${this.nextOrderSeq++}`,
          tx,
          ty,
          tileId,
          tileName: def.name,
          hardnessSec: Math.max(0.25, spec.hardnessSec),
          requiredTier: spec.requiredToolTier,
          progress: 0,
          blockedReason: null,
          source: txA === txB && tyA === tyB ? 'manual' : 'planned',
          createdAtTick: tick,
        };
        this.orders.push(order);
        this.orderByTile.set(key, order);
        queuedCount++;
      }
    }

    return {
      queuedCount,
      skippedCount,
      reason: queuedCount === 0 ? lastReason : undefined,
    };
  }

  cancelAt(tx: number, ty: number): boolean {
    const key = `${tx},${ty}`;
    const order = this.orderByTile.get(key);
    if (!order) return false;
    this.orderByTile.delete(key);
    const idx = this.orders.indexOf(order);
    if (idx >= 0) this.orders.splice(idx, 1);
    return true;
  }

  cancelRect(txA: number, tyA: number, txB: number, tyB: number): number {
    const minTx = Math.min(txA, txB);
    const maxTx = Math.max(txA, txB);
    const minTy = Math.min(tyA, tyB);
    const maxTy = Math.max(tyA, tyB);
    let removed = 0;
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const o = this.orders[i];
      if (o.tx >= minTx && o.tx <= maxTx && o.ty >= minTy && o.ty <= maxTy) {
        this.orderByTile.delete(`${o.tx},${o.ty}`);
        this.orders.splice(i, 1);
        removed++;
      }
    }
    return removed;
  }

  /**
   * Advances up to `maxParallelOrders` queued excavations respecting hardness & tool tier.
   * Returns completed block events so GameScene can deposit items, emit audio, and reveal fog.
   */
  step(
    dtSeconds: number,
    world: WorldManager,
    modifiers: ExplorationEffectModifiers
  ): ExcavationCompletedEvent[] {
    if (this.orders.length === 0 || dtSeconds <= 0) return [];

    const completed: ExcavationCompletedEvent[] = [];
    const tilePx = world.getConfig().tileSizePx;
    let activeWorkersUsed = 0;
    const maxWorkers = Math.max(1, modifiers.maxParallelOrders);

    for (let i = 0; i < this.orders.length && activeWorkersUsed < maxWorkers; ) {
      const order = this.orders[i];
      const currentTile = world.getTileCollisionSafe(order.tx, order.ty);
      if (currentTile === TileId.Air || !getTileDef(currentTile).destructible) {
        this.orderByTile.delete(`${order.tx},${order.ty}`);
        this.orders.splice(i, 1);
        continue;
      }
      if (currentTile !== order.tileId) {
        order.tileId = currentTile;
        const spec = getTileMiningSpec(currentTile);
        order.tileName = getTileDef(currentTile).name;
        order.hardnessSec = Math.max(0.25, spec.hardnessSec);
        order.requiredTier = spec.requiredToolTier;
        order.progress = 0;
      }

      if (modifiers.excavationTier < order.requiredTier) {
        order.blockedReason = `Needs Tier ${order.requiredTier + 1} Excavation`;
        i++;
        continue;
      }
      order.blockedReason = null;

      activeWorkersUsed++;
      const duration = Math.max(0.2, order.hardnessSec / Math.max(0.25, modifiers.excavationSpeedMult));
      order.progress = Math.min(1, order.progress + dtSeconds / duration);

      if (order.progress >= 1) {
        const def = getTileDef(order.tileId);
        const spec = getTileMiningSpec(order.tileId);
        const removed = world.removeBlock(order.tx, order.ty);
        this.orderByTile.delete(`${order.tx},${order.ty}`);
        this.orders.splice(i, 1);

        if (removed) {
          // Expose adjacent tiles cleanly in fog of war when excavated
          world.fogOfWar.revealCircle(
            order.tx,
            order.ty,
            4.5,
            8.0,
            world.getConfig().widthTiles,
            world.getConfig().heightTiles
          );
          completed.push({
            orderId: order.id,
            tx: order.tx,
            ty: order.ty,
            tileId: order.tileId,
            tileName: def.name,
            dropResourceKey: spec.dropResourceKey,
            dropLabel: spec.dropLabel,
            colorHex: def.mapColorHex,
            worldX: order.tx * tilePx + tilePx * 0.5,
            worldY: order.ty * tilePx + tilePx * 0.5,
          });
        }
        continue;
      }

      i++;
    }

    return completed;
  }

  serialize(): SerializedExcavationOrder[] {
    return this.orders.map((o) => ({
      id: o.id,
      tx: o.tx,
      ty: o.ty,
      tileId: o.tileId,
      progress: Math.round(o.progress * 1000) / 1000,
    }));
  }

  hydrate(entries?: ReadonlyArray<SerializedExcavationOrder> | null): void {
    this.clear();
    if (!Array.isArray(entries)) return;
    let maxSeq = 0;
    for (const raw of entries) {
      if (!raw || typeof raw.tx !== 'number' || typeof raw.ty !== 'number') continue;
      const tx = Math.floor(raw.tx);
      const ty = Math.floor(raw.ty);
      const key = `${tx},${ty}`;
      if (this.orderByTile.has(key)) continue;
      const tileId = typeof raw.tileId === 'number' ? raw.tileId : TileId.Stone;
      const def = getTileDef(tileId as TileId);
      const spec = getTileMiningSpec(tileId as TileId);
      const id = typeof raw.id === 'string' && raw.id ? raw.id : `exc_${this.nextOrderSeq++}`;
      const m = /(\d+)$/.exec(id);
      if (m) maxSeq = Math.max(maxSeq, parseInt(m[1], 10));
      const order: ExcavationOrder = {
        id,
        tx,
        ty,
        tileId,
        tileName: def.name,
        hardnessSec: Math.max(0.25, spec.hardnessSec),
        requiredTier: spec.requiredToolTier,
        progress: typeof raw.progress === 'number' ? Math.max(0, Math.min(0.99, raw.progress)) : 0,
        blockedReason: null,
        source: 'planned',
        createdAtTick: 0,
      };
      this.orders.push(order);
      this.orderByTile.set(key, order);
    }
    this.nextOrderSeq = Math.max(this.nextOrderSeq, maxSeq + 1);
  }
}
