import { getRotatedFootprint } from '../data/registries/BuildingRegistry';
import { getItemDef } from '../data/registries/ItemRegistry';
import { getTileMiningSpec } from '../data/registries/TileRegistry';
import type { RotationDegrees } from '../data/types/building';
import type { SerializedDepositState } from '../data/types/machines';
import { TileId } from '../data/types/world';
import type { WorldManager } from './WorldManager';

export const EXTRACTABLE_DEPOSIT_TILES = new Set<TileId>([
  TileId.CoalOre,
  TileId.CopperOre,
  TileId.TinOre,
  TileId.IronOre,
  TileId.SilverOre,
  TileId.GoldOre,
  TileId.TitaniumOre,
  TileId.LuminaCrystal,
  TileId.FrostCrystal,
  TileId.AbyssalCrystal,
]);

export interface DrillTargetInfo {
  key: string;
  tx: number;
  ty: number;
  tileId: TileId;
  itemId: string;
  itemName: string;
  remainingUnits: number;
  maxUnits: number;
}

export interface DrillExtractionResult {
  ok: boolean;
  itemId?: string;
  itemName?: string;
  tileId?: TileId;
  remainingAfter?: number;
  depleted?: boolean;
  reason?: string;
}

export interface WaterSourceCheck {
  ok: boolean;
  waterTileCount: number;
}

/**
 * Deterministic finite deposit reserve tracker & water proximity detector.
 * Guarantees two Mining Drills never extract or double-claim the same vein tile concurrently
 * and preserves finite ore reserves cleanly across Save Schema v6.
 */
export class ResourceDepositManager {
  private readonly deposits = new Map<string, SerializedDepositState>();
  private readonly claimByTileKey = new Map<string, string>(); // tileKey -> machineId
  private readonly targetKeyByMachine = new Map<string, string>(); // machineId -> tileKey

  clear(): void {
    this.deposits.clear();
    this.claimByTileKey.clear();
    this.targetKeyByMachine.clear();
  }

  static makeKey(tx: number, ty: number): string {
    return `${Math.floor(tx)},${Math.floor(ty)}`;
  }

  static isExtractableTile(tileId: TileId): boolean {
    return EXTRACTABLE_DEPOSIT_TILES.has(tileId);
  }

  computeDeterministicYield(world: WorldManager, tx: number, ty: number, tileId: TileId): number {
    const cfg = world.getConfig();
    const richness = cfg.generation.resourceRichness ?? 1;
    let h = (cfg.seed ^ (tx * 374761393) ^ (ty * 668265263) ^ (tileId * 2147483647)) >>> 0;
    h ^= h >>> 13;
    h = Math.imul(h, 1274126177) >>> 0;
    h ^= h >>> 16;

    const baseMin = tileId === TileId.CoalOre || tileId === TileId.CopperOre ? 20 : 18;
    const span = 9; // 18..26 or 20..28
    const raw = baseMin + (h % span);
    return Math.max(8, Math.round(raw * richness));
  }

  getOrInitDeposit(world: WorldManager, tx: number, ty: number, tileId: TileId): SerializedDepositState {
    const key = ResourceDepositManager.makeKey(tx, ty);
    const existing = this.deposits.get(key);
    if (existing) {
      return existing;
    }
    const maxUnits = this.computeDeterministicYield(world, tx, ty, tileId);
    const created: SerializedDepositState = {
      key,
      tx: Math.floor(tx),
      ty: Math.floor(ty),
      tileId,
      remainingUnits: maxUnits,
      maxUnits,
    };
    this.deposits.set(key, created);
    return created;
  }

  releaseMachineClaim(machineId: string): void {
    const key = this.targetKeyByMachine.get(machineId);
    if (key) {
      if (this.claimByTileKey.get(key) === machineId) {
        this.claimByTileKey.delete(key);
      }
      this.targetKeyByMachine.delete(machineId);
    }
  }

  private getDirectionalPriorityOffsets(
    fp: { width: number; height: number },
    rotation: RotationDegrees
  ): Array<{ dx: number; dy: number }> {
    const coords: Array<{ dx: number; dy: number; score: number }> = [];
    const seen = new Set<string>();

    const pushCandidate = (dx: number, dy: number, baseScore: number): void => {
      const k = `${dx},${dy}`;
      if (seen.has(k)) return;
      seen.add(k);
      coords.push({ dx, dy, score: baseScore });
    };

    // Priority 1: Directly beneath drill head (standard ground drilling)
    for (let dx = 0; dx < fp.width; dx++) {
      pushCandidate(dx, fp.height, rotation === 0 ? 0 : 12);
      pushCandidate(dx, fp.height + 1, rotation === 0 ? 4 : 16);
    }

    // Priority 2: Directional face based on rotation (90 = right, 180 = up, 270 = left)
    if (rotation === 90) {
      for (let dy = 0; dy < fp.height; dy++) {
        pushCandidate(fp.width, dy, 1);
        pushCandidate(fp.width + 1, dy, 5);
      }
    } else if (rotation === 270) {
      for (let dy = 0; dy < fp.height; dy++) {
        pushCandidate(-1, dy, 1);
        pushCandidate(-2, dy, 5);
      }
    } else if (rotation === 180) {
      for (let dx = 0; dx < fp.width; dx++) {
        pushCandidate(dx, -1, 1);
        pushCandidate(dx, -2, 5);
      }
    }

    // Priority 3: Tiles overlapping footprint or immediate 1-2 tile ring around footprint
    for (let dy = -1; dy <= fp.height + 2; dy++) {
      for (let dx = -2; dx <= fp.width + 1; dx++) {
        const inside = dx >= 0 && dx < fp.width && dy >= 0 && dy < fp.height;
        const dist =
          Math.max(0, dx < 0 ? -dx : dx >= fp.width ? dx - fp.width + 1 : 0) +
          Math.max(0, dy < 0 ? -dy : dy >= fp.height ? dy - fp.height + 1 : 0);
        pushCandidate(dx, dy, inside ? 8 : 20 + dist * 4);
      }
    }

    coords.sort((a, b) => a.score - b.score);
    return coords.map(({ dx, dy }) => ({ dx, dy }));
  }

  /**
   * Finds and claims the next valid ore/crystal tile for a Mining Drill.
   * Respects claims held by other Mining Drills so multiple drills never share the same tile.
   */
  findAndClaimDrillTarget(
    world: WorldManager,
    machineId: string,
    tx: number,
    ty: number,
    footprint: { width: number; height: number },
    rotation: RotationDegrees,
    mode: 'nearest' | 'rich_first' = 'nearest'
  ): DrillTargetInfo | null {
    // 1. Validate existing claim if still intact and extractable
    const currentKey = this.targetKeyByMachine.get(machineId);
    if (currentKey) {
      const dep = this.deposits.get(currentKey);
      if (dep && dep.remainingUnits > 0) {
        const liveTile = world.getTileCollisionSafe(dep.tx, dep.ty);
        if (ResourceDepositManager.isExtractableTile(liveTile)) {
          const spec = getTileMiningSpec(liveTile);
          if (spec.dropResourceKey) {
            return {
              key: dep.key,
              tx: dep.tx,
              ty: dep.ty,
              tileId: liveTile,
              itemId: spec.dropResourceKey,
              itemName: getItemDef(spec.dropResourceKey).name,
              remainingUnits: dep.remainingUnits,
              maxUnits: dep.maxUnits,
            };
          }
        }
      }
      this.releaseMachineClaim(machineId);
    }

    // 2. Scan priority offsets around footprint
    const offsets = this.getDirectionalPriorityOffsets(footprint, rotation);
    let bestTarget: DrillTargetInfo | null = null;

    for (const off of offsets) {
      const candTx = Math.floor(tx + off.dx);
      const candTy = Math.floor(ty + off.dy);
      if (!world.inBounds(candTx, candTy)) continue;

      const candKey = ResourceDepositManager.makeKey(candTx, candTy);
      const owner = this.claimByTileKey.get(candKey);
      if (owner && owner !== machineId) continue;

      const tileId = world.getTileCollisionSafe(candTx, candTy);
      if (!ResourceDepositManager.isExtractableTile(tileId)) continue;

      const spec = getTileMiningSpec(tileId);
      if (!spec.dropResourceKey) continue;

      const dep = this.getOrInitDeposit(world, candTx, candTy, tileId);
      if (dep.remainingUnits <= 0) continue;

      const info: DrillTargetInfo = {
        key: dep.key,
        tx: candTx,
        ty: candTy,
        tileId,
        itemId: spec.dropResourceKey,
        itemName: getItemDef(spec.dropResourceKey).name,
        remainingUnits: dep.remainingUnits,
        maxUnits: dep.maxUnits,
      };

      if (mode === 'nearest') {
        this.claimByTileKey.set(info.key, machineId);
        this.targetKeyByMachine.set(machineId, info.key);
        return info;
      }

      if (!bestTarget || info.remainingUnits > bestTarget.remainingUnits) {
        bestTarget = info;
      }
    }

    if (bestTarget) {
      this.claimByTileKey.set(bestTarget.key, machineId);
      this.targetKeyByMachine.set(machineId, bestTarget.key);
    }
    return bestTarget;
  }

  inspectDrillSummary(
    world: WorldManager,
    machineId: string,
    tx: number,
    ty: number,
    footprint: { width: number; height: number },
    rotation: RotationDegrees,
    mode: 'nearest' | 'rich_first' = 'nearest'
  ): {
    target: DrillTargetInfo | null;
    totalNearbyReserve: number;
    nearbyNodesCount: number;
  } {
    const target = this.findAndClaimDrillTarget(world, machineId, tx, ty, footprint, rotation, mode);
    const offsets = this.getDirectionalPriorityOffsets(footprint, rotation);
    let totalNearbyReserve = 0;
    let nearbyNodesCount = 0;

    for (const off of offsets) {
      const cx = Math.floor(tx + off.dx);
      const cy = Math.floor(ty + off.dy);
      if (!world.inBounds(cx, cy)) continue;
      const tileId = world.getTileCollisionSafe(cx, cy);
      if (!ResourceDepositManager.isExtractableTile(tileId)) continue;
      const dep = this.getOrInitDeposit(world, cx, cy, tileId);
      if (dep.remainingUnits > 0) {
        totalNearbyReserve += dep.remainingUnits;
        nearbyNodesCount++;
      }
    }

    return { target, totalNearbyReserve, nearbyNodesCount };
  }

  extractOneFromDrill(
    world: WorldManager,
    machineId: string,
    tx: number,
    ty: number,
    footprint: { width: number; height: number },
    rotation: RotationDegrees,
    mode: 'nearest' | 'rich_first' = 'nearest'
  ): DrillExtractionResult {
    const target = this.findAndClaimDrillTarget(world, machineId, tx, ty, footprint, rotation, mode);
    if (!target) {
      return { ok: false, reason: 'Resource deposit depleted' };
    }

    const dep = this.deposits.get(target.key);
    if (!dep || dep.remainingUnits <= 0) {
      this.releaseMachineClaim(machineId);
      return { ok: false, reason: 'Resource deposit depleted' };
    }

    dep.remainingUnits = Math.max(0, dep.remainingUnits - 1);
    const exhausted = dep.remainingUnits <= 0;
    if (exhausted) {
      world.removeBlock(dep.tx, dep.ty);
      this.releaseMachineClaim(machineId);
    }

    return {
      ok: true,
      itemId: target.itemId,
      itemName: target.itemName,
      tileId: target.tileId,
      remainingAfter: dep.remainingUnits,
      depleted: exhausted,
    };
  }

  findNearbyWaterSource(
    world: WorldManager,
    tx: number,
    ty: number,
    footprint: { width: number; height: number }
  ): WaterSourceCheck {
    let waterTileCount = 0;
    const minX = tx - 2;
    const maxX = tx + footprint.width + 1;
    const minY = ty - 1;
    const maxY = ty + footprint.height + 2;

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        if (!world.inBounds(cx, cy)) continue;
        if (world.getTileCollisionSafe(cx, cy) === TileId.Water) {
          waterTileCount++;
        }
      }
    }

    return {
      ok: waterTileCount > 0,
      waterTileCount,
    };
  }

  serialize(): SerializedDepositState[] {
    const out: SerializedDepositState[] = [];
    for (const dep of this.deposits.values()) {
      out.push({ ...dep });
    }
    return out;
  }

  hydrate(entries?: ReadonlyArray<SerializedDepositState> | null): void {
    this.clear();
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (!entry || typeof entry.key !== 'string') continue;
      this.deposits.set(entry.key, {
        key: entry.key,
        tx: Math.floor(entry.tx),
        ty: Math.floor(entry.ty),
        tileId: Number(entry.tileId),
        remainingUnits: Math.max(0, Math.floor(entry.remainingUnits)),
        maxUnits: Math.max(1, Math.floor(entry.maxUnits)),
      });
    }
  }
}

export { getRotatedFootprint };
