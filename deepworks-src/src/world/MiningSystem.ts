import { getTileDef, getTileMiningSpec } from '../data/registries/TileRegistry';
import { TileId } from '../data/types/world';
import type { WorldManager } from '../world/WorldManager';
import type { Player } from '../player/Player';

export type MiningTargetState = 'air' | 'ready' | 'mining' | 'out-of-range' | 'locked' | 'indestructible';

export interface MiningTargetStatus {
  tx: number;
  ty: number;
  tileId: TileId;
  tileName: string;
  state: MiningTargetState;
  progress: number;
  reason?: string;
}

export interface MinedBlockEvent {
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

/**
 * Handles block targeting, reach & tool-tier compatibility checks,
 * progressive mining, and synchronized terrain removal via WorldManager.
 */
export class MiningSystem {
  private activeTx = -1;
  private activeTy = -1;
  private progress = 0;

  resetProgress(): void {
    this.activeTx = -1;
    this.activeTy = -1;
    this.progress = 0;
  }

  /**
   * Resolves a nearby mineable block in front of / near the player when using mobile auto-aim Mine button.
   */
  resolveAutoAimTile(player: Player, world: WorldManager, aimDirX: number, aimDirY: number): { tx: number; ty: number } {
    const tilePx = world.getConfig().tileSizePx;
    const chest = player.getChestPosition();
    const baseTx = Math.floor(chest.x / tilePx);
    const baseTy = Math.floor(chest.y / tilePx);

    const dirX = Math.abs(aimDirX) > 0.2 ? Math.sign(aimDirX) : player.facing;
    const dirY = Math.abs(aimDirY) > 0.2 ? Math.sign(aimDirY) : 0;

    const candidates: Array<[number, number]> =
      dirY !== 0
        ? [
            [baseTx, baseTy + dirY],
            [baseTx + dirX, baseTy + dirY],
            [baseTx, baseTy + dirY * 2],
            [baseTx + dirX, baseTy],
          ]
        : [
            [baseTx + dirX, baseTy],
            [baseTx + dirX, baseTy + 1],
            [baseTx + dirX, baseTy - 1],
            [baseTx + dirX * 2, baseTy],
            [baseTx, baseTy + 1],
          ];

    for (const [tx, ty] of candidates) {
      if (!world.inBounds(tx, ty)) continue;
      const t = world.getTile(tx, ty);
      if (t !== TileId.Air && getTileDef(t).destructible) {
        return { tx, ty };
      }
    }

    return {
      tx: baseTx + dirX,
      ty: baseTy + dirY,
    };
  }

  inspectTarget(player: Player, world: WorldManager, tx: number, ty: number): MiningTargetStatus {
    if (!world.inBounds(tx, ty)) {
      return {
        tx,
        ty,
        tileId: TileId.Bedrock,
        tileName: 'World Boundary',
        state: 'indestructible',
        progress: 0,
        reason: 'World edge cannot be mined',
      };
    }

    const tileId = world.getTile(tx, ty);
    const def = getTileDef(tileId);
    if (tileId === TileId.Air || def.liquid) {
      return {
        tx,
        ty,
        tileId,
        tileName: def.name,
        state: 'air',
        progress: 0,
      };
    }

    const tilePx = world.getConfig().tileSizePx;
    const chest = player.getChestPosition();
    const blockCx = tx * tilePx + tilePx * 0.5;
    const blockCy = ty * tilePx + tilePx * 0.5;
    const dist = Math.hypot(blockCx - chest.x, blockCy - chest.y);
    const tool = player.getEffectiveMiningSpec();
    const maxRangePx = tool.rangeTiles * tilePx;

    if (!def.destructible) {
      return {
        tx,
        ty,
        tileId,
        tileName: def.name,
        state: 'indestructible',
        progress: 0,
        reason: `${def.name} cannot be broken`,
      };
    }

    const spec = getTileMiningSpec(tileId);
    if (tool.tier < spec.requiredToolTier) {
      return {
        tx,
        ty,
        tileId,
        tileName: def.name,
        state: 'locked',
        progress: 0,
        reason: `${def.name} requires Tier ${spec.requiredToolTier + 1} Pickaxe (craft Reinforced Pickaxe)`,
      };
    }

    if (dist > maxRangePx) {
      return {
        tx,
        ty,
        tileId,
        tileName: def.name,
        state: 'out-of-range',
        progress: 0,
        reason: 'Move closer to mine',
      };
    }

    const isSame = tx === this.activeTx && ty === this.activeTy;
    return {
      tx,
      ty,
      tileId,
      tileName: def.name,
      state: isSame && this.progress > 0 ? 'mining' : 'ready',
      progress: isSame ? this.progress : 0,
    };
  }

  stepMining(
    player: Player,
    world: WorldManager,
    tx: number,
    ty: number,
    miningHeld: boolean,
    dtSeconds: number
  ): { status: MiningTargetStatus; minedEvent: MinedBlockEvent | null } {
    const status = this.inspectTarget(player, world, tx, ty);
    const tool = player.getEffectiveMiningSpec();

    if (!miningHeld || tool.miningPower <= 0 || (status.state !== 'ready' && status.state !== 'mining')) {
      if (tx !== this.activeTx || ty !== this.activeTy || !miningHeld) {
        this.resetProgress();
      }
      return { status, minedEvent: null };
    }

    if (tx !== this.activeTx || ty !== this.activeTy) {
      this.activeTx = tx;
      this.activeTy = ty;
      this.progress = 0;
    }

    const spec = getTileMiningSpec(status.tileId);
    const duration = Math.max(0.08, spec.hardnessSec / Math.max(0.1, tool.miningPower));
    this.progress = Math.min(1, this.progress + dtSeconds / duration);

    const tilePx = world.getConfig().tileSizePx;
    player.facing = tx * tilePx + 8 >= player.position.x ? 1 : -1;

    if (this.progress >= 1) {
      const def = getTileDef(status.tileId);
      const removed = world.removeBlock(tx, ty);
      this.resetProgress();

      if (removed) {
        return {
          status: {
            ...status,
            state: 'air',
            progress: 1,
          },
          minedEvent: {
            tx,
            ty,
            tileId: status.tileId,
            tileName: def.name,
            dropResourceKey: spec.dropResourceKey,
            dropLabel: spec.dropLabel,
            colorHex: def.mapColorHex,
            worldX: tx * tilePx + tilePx * 0.5,
            worldY: ty * tilePx + tilePx * 0.5,
          },
        };
      }
    }

    return {
      status: {
        ...status,
        state: 'mining',
        progress: this.progress,
      },
      minedEvent: null,
    };
  }
}
