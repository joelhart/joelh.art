import { InputState, PlayerState } from '../types/player';
import { TILE_SIZE } from '../types/world';
import { WorldManager } from '../world/WorldManager';

export interface PathGoal {
  targetTx: number;
  targetTy: number;
  stopDistanceTiles: number;
}

/**
 * Lightweight platformer-aware navigator for touch tap-to-move / tap-to-approach.
 * Uses local reachability checks + jump triggers on ledges and stops cleanly if blocked.
 */
export class TouchPathfinder {
  private goal: PathGoal | null = null;
  private stalledTimer = 0;
  private lastPlayerX = 0;
  private lastJumpAt = 0;

  public setGoal(targetTx: number, targetTy: number, stopDistanceTiles = 0.75): void {
    this.goal = { targetTx, targetTy, stopDistanceTiles };
    this.stalledTimer = 0;
  }

  public clear(): void {
    this.goal = null;
    this.stalledTimer = 0;
  }

  public hasGoal(): boolean {
    return this.goal !== null;
  }

  public update(player: PlayerState, world: WorldManager, dt: number, nowSec: number): Partial<InputState> {
    if (!this.goal) return {};

    const centerTx = (player.x + player.width * 0.5) / TILE_SIZE;
    const feetTy = (player.y + player.height) / TILE_SIZE;
    const dx = this.goal.targetTx + 0.5 - centerTx;
    const dy = this.goal.targetTy + 0.5 - feetTy;

    if (Math.abs(dx) <= this.goal.stopDistanceTiles && Math.abs(dy) <= Math.max(1.5, this.goal.stopDistanceTiles)) {
      this.clear();
      return {};
    }

    // Abort cleanly if stalled against an obstacle player cannot jump over
    if (Math.abs(player.x - this.lastPlayerX) < 0.2 && player.grounded) {
      this.stalledTimer += dt;
      if (this.stalledTimer > 0.65) {
        this.clear();
        return {};
      }
    } else {
      this.stalledTimer = 0;
    }
    this.lastPlayerX = player.x;

    const dir = dx > 0.2 ? 1 : dx < -0.2 ? -1 : 0;
    const input: Partial<InputState> = {
      left: dir === -1,
      right: dir === 1,
      jumpHeld: !player.grounded && player.vy < 0,
    };

    if (dir !== 0 && player.grounded && nowSec - this.lastJumpAt > 0.25) {
      const aheadTx = Math.floor(centerTx + dir * 0.9);
      const footTy = Math.floor(feetTy - 0.1);
      const wall2 = world.isSolid(aheadTx, footTy - 1);
      const wall3 = world.isSolid(aheadTx, footTy - 2);
      const wall4 = world.isSolid(aheadTx, footTy - 3);

      // Jump over 2-tile obstacle if headroom is open
      if (wall2 && !wall3 && !wall4) {
        input.jumpPressed = true;
        input.jumpHeld = true;
        this.lastJumpAt = nowSec;
      } else if (wall2 && wall3) {
        // Tall vertical wall we cannot climb without digging -> abort instead of walking endlessly
        this.clear();
        return {};
      } else {
        // Jump across a 1-2 tile gap if target isn't down below
        const groundAhead = world.isSolid(aheadTx, footTy + 1) || world.isPlatform(aheadTx, footTy + 1);
        const groundBelow = world.isSolid(aheadTx, footTy + 2) || world.isPlatform(aheadTx, footTy + 2);
        if (!groundAhead && !groundBelow && dy <= 0.5) {
          input.jumpPressed = true;
          input.jumpHeld = true;
          this.lastJumpAt = nowSec;
        }
      }
    }

    return input;
  }
}
