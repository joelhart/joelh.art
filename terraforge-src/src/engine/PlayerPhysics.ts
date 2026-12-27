import { DifficultyPreset } from '../types/world';
import { InputState, PlayerState } from '../types/player';
import { TILE_SIZE } from '../types/world';
import { WorldManager } from '../world/WorldManager';

const GRAVITY = 960;
const MAX_FALL_SPEED = 540;
const MOVE_ACCEL_GROUND = 1550;
const MOVE_ACCEL_AIR = 980;
const MAX_MOVE_SPEED = 148;
const GROUND_FRICTION = 1750;
const AIR_DRAG = 320;
const JUMP_VELOCITY = -328;
const COYOTE_DURATION = 0.11;
const JUMP_BUFFER_DURATION = 0.12;
const EPS = 0.01;

export interface PhysicsEvents {
  jumped: boolean;
  landed: boolean;
  fallDamage: number;
  respawned: boolean;
}

export class PlayerPhysics {
  public step(
    player: PlayerState,
    input: InputState,
    world: WorldManager,
    difficulty: DifficultyPreset,
    dt: number,
  ): PhysicsEvents {
    const events: PhysicsEvents = {
      jumped: false,
      landed: false,
      fallDamage: 0,
      respawned: false,
    };

    const wasGrounded = player.grounded;

    if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
    if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
    if (player.dropThroughTimer > 0) player.dropThroughTimer = Math.max(0, player.dropThroughTimer - dt);

    // Drop through one-way platforms when pressing down while standing on one
    if (player.grounded && input.down && this.isStandingOnPlatform(player, world)) {
      player.dropThroughTimer = 0.18;
      player.grounded = false;
      player.y += 2;
    }

    // Horizontal acceleration & friction
    const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (moveDir !== 0) {
      player.facing = moveDir as 1 | -1;
      const accel = player.grounded ? MOVE_ACCEL_GROUND : MOVE_ACCEL_AIR;
      player.vx += moveDir * accel * dt;
      if (Math.abs(player.vx) > MAX_MOVE_SPEED) {
        player.vx = moveDir * MAX_MOVE_SPEED;
      }
    } else {
      const decel = (player.grounded ? GROUND_FRICTION : AIR_DRAG) * dt;
      if (Math.abs(player.vx) <= decel) {
        player.vx = 0;
      } else {
        player.vx -= Math.sign(player.vx) * decel;
      }
    }

    // Coyote time & jump buffer
    if (player.grounded) {
      player.coyoteTimer = COYOTE_DURATION;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    if (input.jumpPressed) {
      player.jumpBufferTimer = JUMP_BUFFER_DURATION;
    } else {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }

    if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
      player.vy = JUMP_VELOCITY;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.jumpBufferTimer = 0;
      player.fallStartY = player.y + player.height;
      events.jumped = true;
    }

    // Variable jump height cut
    if (!input.jumpHeld && player.vy < -110) {
      player.vy *= 0.58;
    }

    // Apply gravity
    player.vy = Math.min(MAX_FALL_SPEED, player.vy + GRAVITY * dt);

    // Track apex for fall damage
    if (!player.grounded) {
      const feetY = player.y + player.height;
      if (player.vy >= 0 && (player.fallStartY === null || feetY < player.fallStartY)) {
        player.fallStartY = feetY;
      } else if (player.vy < 0) {
        player.fallStartY = feetY;
      }
    }

    // Move & resolve X with 1-tile auto-step
    this.moveHorizontal(player, world, dt);

    // Move & resolve Y (solid + one-way platforms)
    this.moveVertical(player, world, dt);

    // Clamp to horizontal world bounds
    const maxWorldX = world.widthTiles * TILE_SIZE - player.width;
    if (player.x < 0) {
      player.x = 0;
      player.vx = 0;
    } else if (player.x > maxWorldX) {
      player.x = maxWorldX;
      player.vx = 0;
    }

    // Landing & fall damage
    if (!wasGrounded && player.grounded) {
      events.landed = true;
      if (player.fallStartY !== null) {
        const dropTiles = (player.y + player.height - player.fallStartY) / TILE_SIZE;
        if (dropTiles > 16) {
          const dmg = Math.round((dropTiles - 16) * 5 * difficulty.fallDamageMultiplier);
          if (dmg > 0) {
            player.hp = Math.max(0, player.hp - dmg);
            player.invulnTimer = 0.4;
            events.fallDamage = dmg;
          }
        }
      }
      player.fallStartY = null;
    } else if (player.grounded) {
      player.fallStartY = null;
    }

    // Respawn if HP depleted or fell out of world
    if (player.hp <= 0 || player.y > world.heightTiles * TILE_SIZE + 64) {
      player.x = player.spawnX;
      player.y = player.spawnY;
      player.vx = 0;
      player.vy = 0;
      player.hp = player.maxHp;
      player.fallStartY = null;
      player.grounded = false;
      events.respawned = true;
    }

    // Animation state
    if (player.swingTimer > 0) {
      player.animState = 'swing';
    } else if (!player.grounded) {
      player.animState = player.vy < 0 ? 'jump' : 'fall';
    } else if (Math.abs(player.vx) > 12) {
      player.animState = 'walk';
    } else {
      player.animState = 'idle';
    }

    return events;
  }

  private isStandingOnPlatform(player: PlayerState, world: WorldManager): boolean {
    const ty = Math.floor((player.y + player.height + 1) / TILE_SIZE);
    const minTx = Math.floor((player.x + EPS) / TILE_SIZE);
    const maxTx = Math.floor((player.x + player.width - EPS) / TILE_SIZE);
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (world.isSolid(tx, ty)) return false;
    }
    for (let tx = minTx; tx <= maxTx; tx++) {
      if (world.isPlatform(tx, ty)) return true;
    }
    return false;
  }

  private moveHorizontal(player: PlayerState, world: WorldManager, dt: number): void {
    if (Math.abs(player.vx) < 0.001) return;
    const prevX = player.x;
    player.x += player.vx * dt;

    const minTy = Math.floor((player.y + EPS) / TILE_SIZE);
    const maxTy = Math.floor((player.y + player.height - EPS) / TILE_SIZE);
    const checkTx =
      player.vx > 0
        ? Math.floor((player.x + player.width - EPS) / TILE_SIZE)
        : Math.floor((player.x + EPS) / TILE_SIZE);

    let hitWall = false;
    let highestHitTy = Infinity;
    for (let ty = minTy; ty <= maxTy; ty++) {
      if (world.isSolid(checkTx, ty)) {
        hitWall = true;
        if (ty < highestHitTy) highestHitTy = ty;
      }
    }

    if (!hitWall) return;

    // Attempt smooth 1-tile step-up if grounded and obstacle top is <= 1 tile above feet
    if (player.grounded) {
      const feetY = player.y + player.height;
      const stepTopY = highestHitTy * TILE_SIZE;
      const stepDelta = feetY - stepTopY;
      if (stepDelta > 0 && stepDelta <= TILE_SIZE + 0.5) {
        const candidateY = stepTopY - player.height;
        if (!this.overlapsAnySolid(player.x, candidateY, player.width, player.height, world)) {
          player.y = candidateY;
          return;
        }
      }
    }

    // Standard horizontal resolution
    if (player.vx > 0) {
      player.x = checkTx * TILE_SIZE - player.width;
    } else {
      player.x = (checkTx + 1) * TILE_SIZE;
    }
    if (Math.abs(player.x - prevX) < 0.001 || (player.vx > 0 && player.x < prevX)) {
      player.x = prevX;
    }
    player.vx = 0;
  }

  private moveVertical(player: PlayerState, world: WorldManager, dt: number): void {
    const prevBottom = player.y + player.height;
    player.y += player.vy * dt;
    player.grounded = false;

    const minTx = Math.floor((player.x + EPS) / TILE_SIZE);
    const maxTx = Math.floor((player.x + player.width - EPS) / TILE_SIZE);

    if (player.vy >= 0) {
      const bottomTy = Math.floor((player.y + player.height - EPS) / TILE_SIZE);
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (world.isSolid(tx, bottomTy)) {
          player.y = bottomTy * TILE_SIZE - player.height;
          player.vy = 0;
          player.grounded = true;
          return;
        }
      }

      // One-way platform check
      if (player.dropThroughTimer <= 0) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          if (world.isPlatform(tx, bottomTy)) {
            const platTop = bottomTy * TILE_SIZE;
            if (prevBottom <= platTop + 3 && player.y + player.height >= platTop) {
              player.y = platTop - player.height;
              player.vy = 0;
              player.grounded = true;
              return;
            }
          }
        }
      }
    } else {
      const topTy = Math.floor((player.y + EPS) / TILE_SIZE);
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (world.isSolid(tx, topTy)) {
          player.y = (topTy + 1) * TILE_SIZE;
          player.vy = 0;
          return;
        }
      }
    }
  }

  public overlapsAnySolid(
    x: number,
    y: number,
    width: number,
    height: number,
    world: WorldManager,
  ): boolean {
    const minTx = Math.floor((x + EPS) / TILE_SIZE);
    const maxTx = Math.floor((x + width - EPS) / TILE_SIZE);
    const minTy = Math.floor((y + EPS) / TILE_SIZE);
    const maxTy = Math.floor((y + height - EPS) / TILE_SIZE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (world.isSolid(tx, ty)) return true;
      }
    }
    return false;
  }
}
