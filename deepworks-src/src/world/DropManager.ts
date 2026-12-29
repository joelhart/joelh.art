import { getItemDef } from '../data/registries/ItemRegistry';
import type { SerializedWorldDrop } from '../data/types/save';
import type { Player } from '../player/Player';
import { clamp } from '../utils/MathUtils';
import type { WorldManager } from './WorldManager';

export interface WorldDropItem {
  id: number;
  itemId: string;
  quantity: number;
  label: string;
  colorHex: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  ageSec: number;
  pickupRetryAt: number;
}

export interface CollectedDropEvent {
  itemId: string;
  quantityAdded: number;
  label: string;
  newTotal: number;
  worldX: number;
  worldY: number;
}

export interface DropUpdateResult {
  collected: CollectedDropEvent[];
  inventoryFullBlocked: boolean;
}

/**
 * Physical world item drop & magnetic pickup manager.
 * Handles mining drops, player item drops, full-inventory remainder preservation,
 * and persistent Save v4 serialization without duplicating items across chunk streaming.
 */
export class DropManager {
  private readonly drops: WorldDropItem[] = [];
  private nextId = 1;

  private readonly gravity = 640;
  private readonly pickupDelaySec = 0.16;
  private readonly magnetRadiusPx = 38;
  private readonly collectRadiusPx = 18;
  private readonly maxActiveDrops = 160;

  spawnDrop(
    itemId: string,
    labelOrUndefined: string | undefined,
    colorHexOrUndefined: string | undefined,
    worldX: number,
    worldY: number,
    quantity = 1,
    initialAgeSec = 0,
    vxOverride?: number
  ): WorldDropItem {
    if (this.drops.length >= this.maxActiveDrops) {
      this.drops.shift();
    }
    const def = getItemDef(itemId);
    const jitterVx = typeof vxOverride === 'number' ? vxOverride : (((this.nextId * 37) % 11) - 5) * 8;
    const item: WorldDropItem = {
      id: this.nextId++,
      itemId,
      quantity: Math.max(1, Math.floor(quantity)),
      label: labelOrUndefined || def.name,
      colorHex: colorHexOrUndefined || def.colorHex,
      x: worldX,
      y: worldY,
      vx: jitterVx,
      vy: -88,
      ageSec: initialAgeSec,
      pickupRetryAt: 0,
    };
    this.drops.push(item);
    return item;
  }

  dropFromPlayer(player: Player, itemId: string, quantity = 1): WorldDropItem {
    const chest = player.getChestPosition();
    return this.spawnDrop(
      itemId,
      undefined,
      undefined,
      chest.x + player.facing * 12,
      chest.y - 2,
      quantity,
      -0.85,
      player.facing * 72
    );
  }

  getDrops(): ReadonlyArray<WorldDropItem> {
    return this.drops;
  }

  clear(): void {
    this.drops.length = 0;
  }

  serializeDrops(): SerializedWorldDrop[] {
    return this.drops.map((d) => ({
      id: d.id,
      itemId: d.itemId,
      quantity: d.quantity,
      x: Math.round(d.x * 10) / 10,
      y: Math.round(d.y * 10) / 10,
      vx: Math.round(d.vx * 10) / 10,
      vy: Math.round(d.vy * 10) / 10,
      ageSec: Math.max(0, Math.round(d.ageSec * 100) / 100),
    }));
  }

  hydrateDrops(saved?: ReadonlyArray<SerializedWorldDrop> | null): void {
    this.drops.length = 0;
    let maxId = 0;
    if (!Array.isArray(saved)) return;
    for (const raw of saved) {
      if (!raw || typeof raw.itemId !== 'string' || typeof raw.quantity !== 'number' || raw.quantity <= 0) {
        continue;
      }
      const def = getItemDef(raw.itemId);
      const id = typeof raw.id === 'number' && raw.id > 0 ? Math.floor(raw.id) : this.nextId++;
      maxId = Math.max(maxId, id);
      this.drops.push({
        id,
        itemId: raw.itemId,
        quantity: Math.floor(raw.quantity),
        label: def.name,
        colorHex: def.colorHex,
        x: raw.x,
        y: raw.y,
        vx: typeof raw.vx === 'number' ? raw.vx : 0,
        vy: typeof raw.vy === 'number' ? raw.vy : 0,
        ageSec: typeof raw.ageSec === 'number' ? raw.ageSec : 0.2,
        pickupRetryAt: 0,
      });
    }
    this.nextId = Math.max(this.nextId, maxId + 1);
  }

  update(dtSeconds: number, world: WorldManager, player: Player): DropUpdateResult {
    const dt = Math.min(0.05, Math.max(0.0001, dtSeconds));
    const tilePx = world.getConfig().tileSizePx;
    const chest = player.getChestPosition();
    const collected: CollectedDropEvent[] = [];
    let inventoryFullBlocked = false;

    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.ageSec += dt;

      const dx = chest.x - d.x;
      const dy = chest.y - d.y;
      const dist = Math.hypot(dx, dy);
      const readyToCollect = d.ageSec >= this.pickupDelaySec && d.ageSec >= d.pickupRetryAt;

      if (readyToCollect && dist <= this.collectRadiusPx) {
        const res = player.addItem(d.itemId, d.quantity);
        if (res.added > 0) {
          collected.push({
            itemId: d.itemId,
            quantityAdded: res.added,
            label: d.label,
            newTotal: player.inventory.countItem(d.itemId),
            worldX: d.x,
            worldY: d.y,
          });
        }
        if (res.remainder <= 0) {
          this.drops.splice(i, 1);
          continue;
        }
        // Preserve leftover quantity safely on the ground
        d.quantity = res.remainder;
        d.pickupRetryAt = d.ageSec + 1.25;
        inventoryFullBlocked = true;
      }

      if (readyToCollect && dist <= this.magnetRadiusPx && dist > 1 && player.inventory.canAddItem(d.itemId, 1)) {
        const pull = 240;
        d.vx = (dx / dist) * pull;
        d.vy = (dy / dist) * pull;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        continue;
      }

      // Gravity + tile settling
      d.vy = clamp(d.vy + this.gravity * dt, -300, 380);
      d.vx *= Math.pow(0.04, dt);

      const nextX = d.x + d.vx * dt;
      const txX = Math.floor(nextX / tilePx);
      const tyCur = Math.floor(d.y / tilePx);
      if (!world.isSolidCollision(txX, tyCur)) {
        d.x = nextX;
      } else {
        d.vx = 0;
      }

      const nextY = d.y + d.vy * dt;
      const txCur = Math.floor(d.x / tilePx);
      const tyFoot = Math.floor((nextY + 3) / tilePx);
      if (!world.isSolidCollision(txCur, tyFoot)) {
        d.y = nextY;
      } else {
        d.y = tyFoot * tilePx - 3;
        d.vy = 0;
      }
    }

    return { collected, inventoryFullBlocked };
  }
}
