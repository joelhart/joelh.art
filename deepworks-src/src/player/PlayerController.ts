import type { InputSnapshot } from '../data/types/input';
import { clamp } from '../utils/MathUtils';
import type { Player } from './Player';

export interface TerrainCollisionProvider {
  isSolidCollision(wx: number, wy: number): boolean;
  isOneWayPlatform?(wx: number, wy: number): boolean;
  isClimbable?(wx: number, wy: number): boolean;
  getConfig(): { tileSizePx: number; widthTiles: number; heightTiles: number };
}

export interface PlayerPhysicsStepResult {
  respawned: boolean;
  landed: boolean;
}

/**
 * Pure TypeScript 2D side-scrolling movement & tile-grid collision solver.
 * Operates seamlessly across chunk boundaries with sub-stepping, coyote time,
 * jump buffering, variable jump height, 1-tile ledge auto-step, one-way platforms,
 * climbable ladders, and anti-stuck recovery.
 */
export class PlayerController {
  private readonly player: Player;

  private readonly maxWalkSpeed = 168;
  private readonly groundAccel = 1480;
  private readonly groundDecel = 1850;
  private readonly airAccel = 860;
  private readonly airDecel = 320;
  private readonly gravity = 980;
  private readonly maxFallSpeed = 540;
  private readonly climbSpeed = 128;
  private readonly jumpVelocity = -356;
  private readonly variableJumpCut = 0.46;
  private readonly coyoteDuration = 0.095;
  private readonly jumpBufferDuration = 0.11;
  private readonly maxStepPx = 5;
  private climbing = false;

  constructor(player: Player) {
    this.player = player;
  }

  getPlayer(): Player {
    return this.player;
  }

  isClimbing(): boolean {
    return this.climbing;
  }

  setPosition(x: number, y: number, facing: 1 | -1 = 1): void {
    this.player.position.x = x;
    this.player.position.y = y;
    this.player.velocity.x = 0;
    this.player.velocity.y = 0;
    this.player.facing = facing;
    this.climbing = false;
  }

  triggerMiningSwing(durationSec = 0.22): void {
    this.player.mineAnimTimer = Math.max(this.player.mineAnimTimer, durationSec);
  }

  triggerInteractAnim(durationSec = 0.28): void {
    this.player.interactAnimTimer = Math.max(this.player.interactAnimTimer, durationSec);
  }

  updatePhysics(
    input: InputSnapshot,
    dtSeconds: number,
    world: TerrainCollisionProvider
  ): PlayerPhysicsStepResult {
    const dt = Math.min(0.05, Math.max(0.0001, dtSeconds));
    const cfg = world.getConfig();
    const tilePx = cfg.tileSizePx;
    const worldW = cfg.widthTiles * tilePx;
    const worldH = cfg.heightTiles * tilePx;

    const p = this.player;
    const wasOnGround = p.onGround;
    const dropThrough = input.movement.vertical > 0.55;

    // 1. Timers
    p.mineAnimTimer = Math.max(0, p.mineAnimTimer - dt);
    p.interactAnimTimer = Math.max(0, p.interactAnimTimer - dt);

    if (p.onGround || this.climbing) {
      p.coyoteTimer = this.coyoteDuration;
    } else {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (input.movement.jumpPressed) {
      p.jumpBufferTimer = this.jumpBufferDuration;
    } else {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    // 2. Horizontal acceleration & deceleration
    const mods = p.getEffectiveModifiers();
    const effectiveMaxSpeed = this.maxWalkSpeed * mods.moveSpeedMult;
    const moveAxis = Math.abs(input.movement.horizontal) > 0.08 ? clamp(input.movement.horizontal, -1, 1) : 0;
    if (moveAxis !== 0) {
      p.facing = moveAxis > 0 ? 1 : -1;
      const accel = p.onGround || this.climbing ? this.groundAccel : this.airAccel;
      const targetVx = moveAxis * effectiveMaxSpeed;
      if (p.velocity.x < targetVx) {
        p.velocity.x = Math.min(targetVx, p.velocity.x + accel * dt);
      } else if (p.velocity.x > targetVx) {
        p.velocity.x = Math.max(targetVx, p.velocity.x - accel * dt);
      }
    } else {
      const decel = p.onGround || this.climbing ? this.groundDecel : this.airDecel;
      if (p.velocity.x > 0) {
        p.velocity.x = Math.max(0, p.velocity.x - decel * dt);
      } else if (p.velocity.x < 0) {
        p.velocity.x = Math.min(0, p.velocity.x + decel * dt);
      }
    }

    // 3. Ladder climbing state & vertical velocity
    const onLadderTile = this.overlapsClimbable(p.position.x, p.position.y, tilePx, world);
    const verticalAxis = input.movement.vertical;
    const wantsClimb = Math.abs(verticalAxis) > 0.25;

    if (!onLadderTile) {
      this.climbing = false;
    } else if (wantsClimb) {
      this.climbing = true;
    }

    if (this.climbing) {
      if (Math.abs(verticalAxis) > 0.25) {
        p.velocity.y = Math.sign(verticalAxis) * this.climbSpeed;
      } else if (input.movement.jumpHeld && Math.abs(moveAxis) < 0.2) {
        p.velocity.y = -this.climbSpeed;
      } else if (input.movement.jumpPressed && Math.abs(moveAxis) >= 0.2) {
        this.climbing = false;
        p.velocity.y = this.jumpVelocity * 0.88;
        p.jumpBufferTimer = 0;
        p.coyoteTimer = 0;
      } else {
        p.velocity.y = 0;
      }
    } else {
      // Standard Jump & Variable Jump Height
      if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
        p.velocity.y = this.jumpVelocity;
        p.onGround = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
      } else if (!input.movement.jumpHeld && p.velocity.y < -90) {
        // Smoothly trim ascent when jump button/key is released early
        p.velocity.y = Math.max(p.velocity.y * Math.pow(this.variableJumpCut, dt * 16), -90);
      }

      // 4. Gravity
      p.velocity.y = Math.min(this.maxFallSpeed, p.velocity.y + this.gravity * dt);
    }

    // 5. Sub-stepped axis-separated terrain collision
    const totalDx = p.velocity.x * dt;
    const totalDy = p.velocity.y * dt;
    const steps = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(totalDx), Math.abs(totalDy)) / this.maxStepPx)
    );
    const stepDx = totalDx / steps;
    const stepDy = totalDy / steps;

    p.onGround = false;
    p.onCeiling = false;
    p.againstWall = 0;

    for (let s = 0; s < steps; s++) {
      this.moveHorizontalStep(stepDx, tilePx, worldW, world);
      this.moveVerticalStep(stepDy, tilePx, world, dropThrough);
    }

    // 6. Anti-stuck rescue & invalid world bounds safety respawn
    let respawned = false;
    if (this.overlapsSolid(p.position.x, p.position.y, tilePx, world)) {
      if (this.resolveEmbeddedPenetration(tilePx, world)) {
        respawned = true;
      }
    }

    if (
      p.health <= 0 ||
      p.position.y > worldH - tilePx * 0.5 ||
      p.position.y < tilePx * 0.5 ||
      p.position.x < tilePx * 0.5 ||
      p.position.x > worldW - tilePx * 0.5
    ) {
      p.respawnAtBase();
      this.climbing = false;
      respawned = true;
    }

    // 7. Animation state resolution
    this.updateAnimationState();

    return {
      respawned,
      landed: !wasOnGround && p.onGround,
    };
  }

  private moveHorizontalStep(
    dx: number,
    tilePx: number,
    worldW: number,
    world: TerrainCollisionProvider
  ): void {
    if (Math.abs(dx) < 1e-6) return;
    const p = this.player;
    const halfW = p.hitbox.widthPx * 0.5;
    const height = p.hitbox.heightPx;
    const nextX = clamp(p.position.x + dx, halfW + 2, worldW - halfW - 2);

    if (!this.overlapsSolid(nextX, p.position.y, tilePx, world)) {
      p.position.x = nextX;
      return;
    }

    // Try 1-tile smooth step-up over uneven natural cavern ledges
    const stepCandidateY = Math.floor((p.position.y - 0.1) / tilePx) * tilePx;
    if (
      p.velocity.y >= -40 &&
      p.position.y - stepCandidateY <= tilePx + 1 &&
      !this.overlapsSolid(nextX, stepCandidateY, tilePx, world) &&
      !this.overlapsSolid(p.position.x, stepCandidateY, tilePx, world)
    ) {
      p.position.x = nextX;
      p.position.y = stepCandidateY;
      p.onGround = true;
      return;
    }

    // Resolve flush against colliding tile face
    const edgeX = dx > 0 ? nextX + halfW : nextX - halfW;
    const hitTx = Math.floor(edgeX / tilePx);
    if (dx > 0) {
      p.position.x = Math.min(p.position.x, hitTx * tilePx - halfW - 0.02);
      p.againstWall = 1;
    } else {
      p.position.x = Math.max(p.position.x, (hitTx + 1) * tilePx + halfW + 0.02);
      p.againstWall = -1;
    }
    p.velocity.x = 0;

    // Double check top-to-bottom clearance in edge case
    if (this.overlapsSolid(p.position.x, p.position.y, tilePx, world)) {
      p.position.x = clamp(p.position.x - dx, halfW + 2, worldW - halfW - 2);
      void height;
    }
  }

  private moveVerticalStep(
    dy: number,
    tilePx: number,
    world: TerrainCollisionProvider,
    dropThrough: boolean
  ): void {
    const p = this.player;
    const prevY = p.position.y;
    const nextY = prevY + dy;

    if (this.overlapsSolid(p.position.x, nextY, tilePx, world)) {
      if (dy >= 0) {
        const hitTy = Math.floor(nextY / tilePx);
        p.position.y = hitTy * tilePx;
        p.velocity.y = 0;
        p.onGround = true;
        this.climbing = false;
      } else {
        const hitTy = Math.floor((nextY - p.hitbox.heightPx) / tilePx);
        p.position.y = (hitTy + 1) * tilePx + p.hitbox.heightPx + 0.02;
        p.velocity.y = 0;
        p.onCeiling = true;
      }
      return;
    }

    // One-way platform landing (only when moving downward and not intentionally holding Down)
    if (dy > 0 && !dropThrough && !this.climbing && world.isOneWayPlatform) {
      const platformTy = this.findCrossedPlatformRow(p.position.x, prevY, nextY, tilePx, world);
      if (platformTy !== null) {
        p.position.y = platformTy * tilePx;
        p.velocity.y = 0;
        p.onGround = true;
        return;
      }
    }

    p.position.y = nextY;
  }

  private findCrossedPlatformRow(
    centerX: number,
    prevY: number,
    nextY: number,
    tilePx: number,
    world: TerrainCollisionProvider
  ): number | null {
    if (!world.isOneWayPlatform) return null;
    const halfW = this.player.hitbox.widthPx * 0.5;
    const eps = 0.05;
    const minTx = Math.floor((centerX - halfW + eps) / tilePx);
    const maxTx = Math.floor((centerX + halfW - eps) / tilePx);
    const startTy = Math.floor(Math.max(0, prevY - 1.5) / tilePx);
    const endTy = Math.floor(nextY / tilePx);

    for (let ty = startTy; ty <= endTy; ty++) {
      const topSurfaceY = ty * tilePx;
      if (prevY <= topSurfaceY + 1.5 && nextY >= topSurfaceY) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          if (world.isOneWayPlatform(tx, ty)) {
            return ty;
          }
        }
      }
    }
    return null;
  }

  private overlapsClimbable(
    centerX: number,
    bottomY: number,
    tilePx: number,
    world: TerrainCollisionProvider
  ): boolean {
    if (!world.isClimbable) return false;
    const halfW = this.player.hitbox.widthPx * 0.4;
    const height = this.player.hitbox.heightPx;
    const minTx = Math.floor((centerX - halfW) / tilePx);
    const maxTx = Math.floor((centerX + halfW) / tilePx);
    const minTy = Math.floor((bottomY - height + 3) / tilePx);
    const maxTy = Math.floor((bottomY - 2) / tilePx);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (world.isClimbable(tx, ty)) {
          return true;
        }
      }
    }
    return false;
  }

  private overlapsSolid(
    centerX: number,
    bottomY: number,
    tilePx: number,
    world: TerrainCollisionProvider
  ): boolean {
    const halfW = this.player.hitbox.widthPx * 0.5;
    const height = this.player.hitbox.heightPx;
    const eps = 0.05;

    const minTx = Math.floor((centerX - halfW + eps) / tilePx);
    const maxTx = Math.floor((centerX + halfW - eps) / tilePx);
    const minTy = Math.floor((bottomY - height + eps) / tilePx);
    const maxTy = Math.floor((bottomY - eps) / tilePx);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (world.isSolidCollision(tx, ty)) {
          return true;
        }
      }
    }
    return false;
  }

  private resolveEmbeddedPenetration(tilePx: number, world: TerrainCollisionProvider): boolean {
    const p = this.player;
    const offsets: Array<[number, number]> = [
      [0, -tilePx * 0.5],
      [0, -tilePx],
      [0, -tilePx * 2],
      [-tilePx, 0],
      [tilePx, 0],
      [-tilePx, -tilePx],
      [tilePx, -tilePx],
    ];
    for (const [ox, oy] of offsets) {
      const cx = p.position.x + ox;
      const cy = p.position.y + oy;
      if (!this.overlapsSolid(cx, cy, tilePx, world)) {
        p.position.x = cx;
        p.position.y = cy;
        p.velocity.y = Math.min(0, p.velocity.y);
        return false;
      }
    }
    p.respawnAtBase();
    return true;
  }

  private updateAnimationState(): void {
    const p = this.player;
    if (p.mineAnimTimer > 0) {
      p.animationState = 'mine';
    } else if (p.interactAnimTimer > 0) {
      p.animationState = 'interact';
    } else if (!p.onGround) {
      p.animationState = p.velocity.y < 0 ? 'jump' : 'fall';
    } else if (Math.abs(p.velocity.x) > 12) {
      p.animationState = 'walk';
    } else {
      p.animationState = 'idle';
    }
  }
}
