import { CRAFT_RECIPES, getItemDef } from '../data/items';
import { DIFFICULTY_PRESETS } from '../data/presets';
import { getTileDef, getWallDef } from '../data/tiles';
import { SavedWorldBundle, TouchActionMode } from '../types/bridge';
import { InventorySlot } from '../types/items';
import { InputState, PlayerState } from '../types/player';
import { DifficultyPreset, TILE_SIZE, TileId, WallId, WorldConfig } from '../types/world';
import { LightingEngine } from '../world/LightingEngine';
import { WorldManager } from '../world/WorldManager';
import { AudioSynth } from './AudioSynth';
import { PhysicsEvents, PlayerPhysics } from './PlayerPhysics';

export const INVENTORY_SIZE = 36;
export const HOTBAR_SIZE = 9;
export const MAX_INTERACT_REACH_TILES = 6.2;
const DAY_DURATION_SECONDS = 360; // 6 minutes full cycle

export interface MiningProgress {
  tx: number;
  ty: number;
  damage: number;
  hardness: number;
  isWall: boolean;
}

export interface TileBreakEvent {
  tx: number;
  ty: number;
  tileId: TileId;
  color: string;
}

export class GameSimulation {
  public readonly world: WorldManager;
  public readonly lighting: LightingEngine;
  public readonly physics: PlayerPhysics;
  public readonly audio: AudioSynth;
  public readonly difficulty: DifficultyPreset;
  public readonly player: PlayerState;

  public timeOfDay = 0.36; // 0 = midnight, 0.25 = dawn, 0.5 = noon, 0.75 = dusk
  public dayCount = 1;
  public playTimeSeconds = 0;
  public miningProgress: MiningProgress | null = null;
  public touchMode: TouchActionMode = 'auto';
  public cameraZoom = 2.5;
  public lastSavedAt: number | null = null;

  private lightingDirty = true;
  private lightingCooldown = 0;
  private lastSkyLevel = -1;
  private mineTickCooldown = 0;

  constructor(config: WorldConfig, saved?: SavedWorldBundle) {
    this.world = new WorldManager(config, saved?.modifiedChunks);
    this.lighting = new LightingEngine();
    this.physics = new PlayerPhysics();
    this.audio = new AudioSynth();
    this.difficulty = DIFFICULTY_PRESETS[config.difficulty] ?? DIFFICULTY_PRESETS.standard;

    const spawnTile = this.world.getSpawnTile();
    const spawnX = spawnTile.tx * TILE_SIZE + 2;
    const spawnY = spawnTile.ty * TILE_SIZE - 28;

    const initialInventory: (InventorySlot | null)[] = new Array(INVENTORY_SIZE).fill(null);
    if (saved?.player.inventory) {
      for (let i = 0; i < Math.min(INVENTORY_SIZE, saved.player.inventory.length); i++) {
        initialInventory[i] = saved.player.inventory[i];
      }
    } else {
      initialInventory[0] = { itemId: 'wood_pickaxe', count: 1 };
      initialInventory[1] = { itemId: 'torch', count: 16 };
      initialInventory[2] = { itemId: 'dirt_block', count: 24 };
      initialInventory[3] = { itemId: 'wood_platform', count: 12 };
      initialInventory[4] = { itemId: 'wood_plank', count: 16 };
      initialInventory[5] = { itemId: 'campfire', count: 1 };
    }

    this.player = {
      x: saved?.player.x ?? spawnX,
      y: saved?.player.y ?? spawnY,
      vx: 0,
      vy: 0,
      width: 12,
      height: 28,
      facing: 1,
      grounded: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      dropThroughTimer: 0,
      swingTimer: 0,
      animState: 'idle',
      hp: saved?.player.hp ?? 100,
      maxHp: saved?.player.maxHp ?? 100,
      invulnTimer: 0,
      fallStartY: null,
      spawnX: saved?.player.spawnX ?? spawnX,
      spawnY: saved?.player.spawnY ?? spawnY,
      selectedHotbarIndex: saved?.player.selectedHotbarIndex ?? 0,
      inventory: initialInventory,
    };

    if (saved) {
      this.timeOfDay = saved.timeOfDay ?? 0.36;
      this.playTimeSeconds = saved.playTimeSeconds ?? 0;
      this.dayCount = Math.floor(this.playTimeSeconds / DAY_DURATION_SECONDS) + 1;
      this.lastSavedAt = config.updatedAt;
    }

    const playerTx = Math.floor((this.player.x + this.player.width * 0.5) / TILE_SIZE);
    const playerTy = Math.floor((this.player.y + this.player.height * 0.5) / TILE_SIZE);
    this.world.ensureChunksAround(playerTx, playerTy, 2);
    this.lighting.recomputeRegion(this.world, playerTx, playerTy, this.getSkyLightLevel());
  }

  public getSkyLightLevel(): number {
    // Smooth day/night curve: 0.5 = noon (15), 0.0/1.0 = midnight (4)
    const phase = Math.sin((this.timeOfDay - 0.25) * Math.PI * 2);
    const normalized = Math.max(-1, Math.min(1, phase));
    return Math.round(9.5 + normalized * 5.5);
  }

  public getTimeLabel(): string {
    const t = this.timeOfDay;
    if (t >= 0.2 && t < 0.32) return 'Dawn';
    if (t >= 0.32 && t < 0.68) return 'Day';
    if (t >= 0.68 && t < 0.8) return 'Dusk';
    return 'Night';
  }

  public getZoneLabel(): string {
    const playerTx = Math.floor((this.player.x + this.player.width * 0.5) / TILE_SIZE);
    const playerTy = Math.floor((this.player.y + this.player.height * 0.5) / TILE_SIZE);
    const surfaceY = this.world.getSurfaceY(playerTx);
    const delta = playerTy - surfaceY;
    if (delta <= 4) return 'Verdant Surface';
    if (delta <= 42) return 'Shallow Caverns';
    return 'Deep Slate Strata';
  }

  public getDepthMeters(): number {
    const playerTx = Math.floor((this.player.x + this.player.width * 0.5) / TILE_SIZE);
    const playerTy = Math.floor((this.player.y + this.player.height) / TILE_SIZE);
    const surfaceY = this.world.getSurfaceY(playerTx);
    return Math.round((playerTy - surfaceY) * 2);
  }

  public step(dt: number, input: InputState): PhysicsEvents {
    const clampedDt = Math.min(0.05, dt);
    this.playTimeSeconds += clampedDt;
    this.timeOfDay += clampedDt / DAY_DURATION_SECONDS;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.dayCount++;
    }

    const playerTx = Math.floor((this.player.x + this.player.width * 0.5) / TILE_SIZE);
    const playerTy = Math.floor((this.player.y + this.player.height * 0.5) / TILE_SIZE);
    this.world.ensureChunksAround(playerTx, playerTy, 2);

    const events = this.physics.step(this.player, input, this.world, this.difficulty, clampedDt);
    if (events.jumped) {
      this.audio.playJump();
    }

    if (this.mineTickCooldown > 0) {
      this.mineTickCooldown = Math.max(0, this.mineTickCooldown - clampedDt);
    }

    // Lighting recomputation when blocks changed or sky level shifted
    const skyLevel = this.getSkyLightLevel();
    if (skyLevel !== this.lastSkyLevel) {
      this.lastSkyLevel = skyLevel;
      this.lightingDirty = true;
    }

    this.lightingCooldown -= clampedDt;
    if (this.lightingDirty && this.lightingCooldown <= 0) {
      this.lighting.recomputeRegion(this.world, playerTx, playerTy, skyLevel);
      this.lightingDirty = false;
      this.lightingCooldown = 0.08;
    }

    return events;
  }

  public isTileInReach(tx: number, ty: number): boolean {
    const px = (this.player.x + this.player.width * 0.5) / TILE_SIZE;
    const py = (this.player.y + this.player.height * 0.45) / TILE_SIZE;
    const dx = tx + 0.5 - px;
    const dy = ty + 0.5 - py;
    return Math.hypot(dx, dy) <= MAX_INTERACT_REACH_TILES;
  }

  public getBestPickaxePower(): { power: number; tier: number } {
    let bestPower = 0.75; // Bare hands fallback
    let bestTier = 1;
    const active = this.getActiveItemDef();
    if (active?.miningPower) {
      bestPower = active.miningPower;
      bestTier = active.toolTier ?? 1;
    } else {
      for (const slot of this.player.inventory) {
        if (!slot) continue;
        const def = getItemDef(slot.itemId);
        if (def?.miningPower && def.miningPower > bestPower) {
          bestPower = def.miningPower;
          bestTier = def.toolTier ?? 1;
        }
      }
    }
    return { power: bestPower, tier: bestTier };
  }

  public getActiveSlot(): InventorySlot | null {
    return this.player.inventory[this.player.selectedHotbarIndex] ?? null;
  }

  public getActiveItemDef() {
    const slot = this.getActiveSlot();
    return slot ? getItemDef(slot.itemId) : undefined;
  }

  public mineAt(tx: number, ty: number, dt: number, mineWallIfEmpty = false): TileBreakEvent | null {
    if (!this.world.inBounds(tx, ty) || !this.isTileInReach(tx, ty)) {
      this.miningProgress = null;
      return null;
    }

    const tileId = this.world.getTile(tx, ty);
    const wallId = this.world.getWall(tx, ty);
    const pxCenter = this.player.x + this.player.width * 0.5;
    const targetWorldX = (tx + 0.5) * TILE_SIZE;
    this.player.facing = targetWorldX >= pxCenter ? 1 : -1;
    this.player.swingTimer = 0.18;

    const { power, tier } = this.getBestPickaxePower();

    if (tileId !== TileId.Air) {
      const def = getTileDef(tileId);
      if (!Number.isFinite(def.hardness) || def.requiredTier > tier) {
        this.miningProgress = null;
        return null;
      }

      if (
        !this.miningProgress ||
        this.miningProgress.tx !== tx ||
        this.miningProgress.ty !== ty ||
        this.miningProgress.isWall
      ) {
        this.miningProgress = {
          tx,
          ty,
          damage: 0,
          hardness: def.hardness,
          isWall: false,
        };
      }

      this.miningProgress.damage += power * this.difficulty.miningSpeedMultiplier * dt;
      if (this.mineTickCooldown <= 0) {
        this.audio.playMineTick(def.hardness >= 0.8);
        this.mineTickCooldown = 0.16;
      }

      if (this.miningProgress.damage >= def.hardness) {
        this.world.setTile(tx, ty, TileId.Air);
        this.miningProgress = null;
        this.lightingDirty = true;
        this.audio.playBreak();

        if (def.dropItemId && def.dropCount > 0) {
          this.addItem(def.dropItemId, def.dropCount);
        }

        // Remove torch resting directly above if its sole support vanished
        const aboveTile = this.world.getTile(tx, ty - 1);
        if (aboveTile === TileId.Torch || aboveTile === TileId.Campfire) {
          if (!this.world.hasPlacementSupport(tx, ty - 1, false)) {
            const aboveDef = getTileDef(aboveTile);
            this.world.setTile(tx, ty - 1, TileId.Air);
            if (aboveDef.dropItemId) this.addItem(aboveDef.dropItemId, aboveDef.dropCount);
          }
        }

        return { tx, ty, tileId, color: def.mapColor };
      }
      return null;
    }

    // Optional background wall mining
    if (mineWallIfEmpty && wallId !== WallId.None) {
      const wallDef = getWallDef(wallId);
      if (!this.miningProgress || this.miningProgress.tx !== tx || this.miningProgress.ty !== ty || !this.miningProgress.isWall) {
        this.miningProgress = { tx, ty, damage: 0, hardness: wallDef.hardness, isWall: true };
      }
      this.miningProgress.damage += power * this.difficulty.miningSpeedMultiplier * dt;
      if (this.mineTickCooldown <= 0) {
        this.audio.playMineTick(true);
        this.mineTickCooldown = 0.16;
      }
      if (this.miningProgress.damage >= wallDef.hardness) {
        this.world.setWall(tx, ty, WallId.None);
        this.miningProgress = null;
        this.lightingDirty = true;
        this.audio.playBreak();
        if (wallDef.dropItemId) this.addItem(wallDef.dropItemId, 1);
        return { tx, ty, tileId: TileId.Air, color: wallDef.tint };
      }
    }

    return null;
  }

  public clearMining(): void {
    this.miningProgress = null;
  }

  public canPlaceAt(tx: number, ty: number): { valid: boolean; reason?: string } {
    const active = this.getActiveItemDef();
    if (!active || (active.placesTile === undefined && active.placesWall === undefined)) {
      return { valid: false, reason: 'No placeable item' };
    }
    if (!this.world.inBounds(tx, ty) || !this.isTileInReach(tx, ty)) {
      return { valid: false, reason: 'Out of reach' };
    }

    if (active.placesWall !== undefined) {
      if (this.world.getWall(tx, ty) !== WallId.None) {
        return { valid: false, reason: 'Wall already present' };
      }
      if (!this.world.hasPlacementSupport(tx, ty, true)) {
        return { valid: false, reason: 'Needs adjacent wall or block' };
      }
      return { valid: true };
    }

    const tileId = active.placesTile!;
    const existing = this.world.getTile(tx, ty);
    const existingDef = getTileDef(existing);
    if (existing !== TileId.Air && !existingDef.replaceable) {
      return { valid: false, reason: 'Occupied' };
    }
    if (existing === tileId) {
      return { valid: false, reason: 'Already placed' };
    }

    const placeDef = getTileDef(tileId);
    // Prevent trapping player inside solid block
    if (placeDef.solid) {
      const tileLeft = tx * TILE_SIZE;
      const tileRight = tileLeft + TILE_SIZE;
      const tileTop = ty * TILE_SIZE;
      const tileBottom = tileTop + TILE_SIZE;
      const overlapX = this.player.x < tileRight - 0.5 && this.player.x + this.player.width > tileLeft + 0.5;
      const overlapY = this.player.y < tileBottom - 0.5 && this.player.y + this.player.height > tileTop + 0.5;
      if (overlapX && overlapY) {
        return { valid: false, reason: 'Blocked by player' };
      }
    }

    if (!this.world.hasPlacementSupport(tx, ty, false)) {
      return { valid: false, reason: 'Needs adjacent block or wall' };
    }

    return { valid: true };
  }

  public placeAt(tx: number, ty: number): boolean {
    const check = this.canPlaceAt(tx, ty);
    if (!check.valid) return false;

    const slot = this.getActiveSlot();
    const active = this.getActiveItemDef();
    if (!slot || !active) return false;

    const pxCenter = this.player.x + this.player.width * 0.5;
    this.player.facing = (tx + 0.5) * TILE_SIZE >= pxCenter ? 1 : -1;
    this.player.swingTimer = 0.16;

    if (active.placesWall !== undefined) {
      this.world.setWall(tx, ty, active.placesWall);
    } else if (active.placesTile !== undefined) {
      this.world.setTile(tx, ty, active.placesTile);
    } else {
      return false;
    }

    slot.count -= 1;
    if (slot.count <= 0) {
      this.player.inventory[this.player.selectedHotbarIndex] = null;
    }

    this.lightingDirty = true;
    this.audio.playPlace();
    return true;
  }

  public addItem(itemId: string, count: number): number {
    const def = getItemDef(itemId);
    if (!def || count <= 0) return count;
    let remaining = count;

    // 1. Stack onto existing matching slots
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      const slot = this.player.inventory[i];
      if (slot && slot.itemId === itemId && slot.count < def.maxStack) {
        const space = def.maxStack - slot.count;
        const add = Math.min(space, remaining);
        slot.count += add;
        remaining -= add;
      }
    }

    // 2. Fill empty slots
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      if (!this.player.inventory[i]) {
        const add = Math.min(def.maxStack, remaining);
        this.player.inventory[i] = { itemId, count: add };
        remaining -= add;
      }
    }

    return remaining;
  }

  public getItemCount(itemId: string): number {
    let total = 0;
    for (const slot of this.player.inventory) {
      if (slot && slot.itemId === itemId) total += slot.count;
    }
    return total;
  }

  public consumeItem(itemId: string, count: number): boolean {
    if (this.getItemCount(itemId) < count) return false;
    let remaining = count;
    for (let i = INVENTORY_SIZE - 1; i >= 0 && remaining > 0; i--) {
      const slot = this.player.inventory[i];
      if (slot && slot.itemId === itemId) {
        const take = Math.min(slot.count, remaining);
        slot.count -= take;
        remaining -= take;
        if (slot.count <= 0) {
          this.player.inventory[i] = null;
        }
      }
    }
    return true;
  }

  public canCraft(recipeId: string): boolean {
    const recipe = CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!recipe) return false;
    return recipe.ingredients.every((ing) => this.getItemCount(ing.itemId) >= ing.count);
  }

  public craft(recipeId: string): boolean {
    const recipe = CRAFT_RECIPES.find((r) => r.id === recipeId);
    if (!recipe || !this.canCraft(recipeId)) return false;

    for (const ing of recipe.ingredients) {
      this.consumeItem(ing.itemId, ing.count);
    }
    this.addItem(recipe.outputItemId, recipe.outputCount);
    this.audio.playCraft();
    return true;
  }

  public swapSlots(indexA: number, indexB: number): void {
    if (indexA < 0 || indexA >= INVENTORY_SIZE || indexB < 0 || indexB >= INVENTORY_SIZE || indexA === indexB) {
      return;
    }
    const a = this.player.inventory[indexA];
    const b = this.player.inventory[indexB];
    if (a && b && a.itemId === b.itemId) {
      const def = getItemDef(a.itemId);
      if (def && b.count < def.maxStack) {
        const add = Math.min(def.maxStack - b.count, a.count);
        b.count += add;
        a.count -= add;
        if (a.count <= 0) this.player.inventory[indexA] = null;
        return;
      }
    }
    this.player.inventory[indexA] = b;
    this.player.inventory[indexB] = a;
  }

  public sortBackpack(): void {
    // Sort slots 9..35 while keeping hotbar slots 0..8 fixed
    const backpack = this.player.inventory.slice(HOTBAR_SIZE).filter((s): s is InventorySlot => s !== null);
    const merged = new Map<string, number>();
    for (const slot of backpack) {
      merged.set(slot.itemId, (merged.get(slot.itemId) ?? 0) + slot.count);
    }
    const nextSlots: (InventorySlot | null)[] = [];
    const sortedIds = Array.from(merged.keys()).sort((a, b) => {
      const da = getItemDef(a);
      const db = getItemDef(b);
      return (da?.category ?? '').localeCompare(db?.category ?? '') || (da?.name ?? a).localeCompare(db?.name ?? b);
    });
    for (const itemId of sortedIds) {
      const def = getItemDef(itemId);
      const maxStack = def?.maxStack ?? 999;
      let total = merged.get(itemId) ?? 0;
      while (total > 0) {
        const count = Math.min(maxStack, total);
        nextSlots.push({ itemId, count });
        total -= count;
      }
    }
    for (let i = HOTBAR_SIZE; i < INVENTORY_SIZE; i++) {
      this.player.inventory[i] = nextSlots[i - HOTBAR_SIZE] ?? null;
    }
  }

  public respawnPlayer(): void {
    this.player.x = this.player.spawnX;
    this.player.y = this.player.spawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.hp = this.player.maxHp;
    this.player.fallStartY = null;
  }

  public exportSaveBundle(): SavedWorldBundle {
    const now = Date.now();
    this.world.config.updatedAt = now;
    this.lastSavedAt = now;
    return {
      version: 1,
      config: { ...this.world.config },
      timeOfDay: this.timeOfDay,
      playTimeSeconds: this.playTimeSeconds,
      player: {
        x: this.player.x,
        y: this.player.y,
        hp: this.player.hp,
        maxHp: this.player.maxHp,
        spawnX: this.player.spawnX,
        spawnY: this.player.spawnY,
        selectedHotbarIndex: this.player.selectedHotbarIndex,
        inventory: this.player.inventory.map((s) => (s ? { ...s } : null)),
      },
      modifiedChunks: this.world.exportModifiedChunks(),
    };
  }
}
