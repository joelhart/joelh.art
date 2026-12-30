import { getTileDef } from '../data/registries/TileRegistry';
import {
  computeExplorationModifiers,
  getDefaultUnlockedUpgrades,
  getTechUpgradeDef,
} from '../data/registries/TechUpgradeRegistry';
import type {
  DiscoveryLandmark,
  ExplorationEffectModifiers,
  ExplorationUpgradeId,
  SerializedCameraState,
} from '../data/types/exploration';
import type { PlayerSaveSnapshot, SaveEnvelope, SerializedWorldDrop } from '../data/types/save';
import { CURRENT_SAVE_SCHEMA_VERSION } from '../data/types/save';
import {
  BiomeId,
  CURRENT_GENERATION_VERSION,
  DEFAULT_GENERATION_SETTINGS,
  TileId,
  WORLD_SIZE_PRESETS,
  WallId,
  type ChunkData,
  type WorldConfig,
  type WorldMetadata,
  type WorldSizePreset,
} from '../data/types/world';
import type { InventoryContainer } from '../inventory/InventoryContainer';
import type { SaveManager } from '../storage/SaveManager';
import { Logger } from '../utils/Logger';
import { PlacedObjectManager } from '../building/PlacedObjectManager';
import { DiscoveryManager } from '../exploration/DiscoveryManager';
import { FogOfWarSystem } from '../exploration/FogOfWarSystem';
import { FluidManager } from '../fluids/FluidManager';
import { BlueprintManager } from '../logistics/BlueprintManager';
import { LogisticsManager } from '../logistics/LogisticsManager';
import { MachineManager } from '../machines/MachineManager';
import { PowerManager } from '../power/PowerManager';
import { ResearchManager } from '../research/ResearchManager';
import { ChunkManager } from './ChunkManager';
import { CreatureManager } from './CreatureManager';
import { EnvironmentManager } from './EnvironmentManager';
import { ExcavationQueue } from './ExcavationQueue';
import { ResourceDepositManager } from './ResourceDepositManager';

export const DEFAULT_FOUNDATION_WORLD: WorldConfig = {
  id: 'dw_default_frontier',
  name: 'Deepworks Frontier',
  seed: 482713,
  sizePreset: 'standard',
  widthTiles: WORLD_SIZE_PRESETS.standard.widthTiles,
  heightTiles: WORLD_SIZE_PRESETS.standard.heightTiles,
  tileSizePx: 16,
  chunkSizeTiles: 32,
  generation: { ...DEFAULT_GENERATION_SETTINGS },
};

export interface CreateWorldParams {
  id: string;
  name: string;
  seed: number;
  sizePreset: WorldSizePreset;
}

export class WorldManager {
  private config: WorldConfig;
  private metadata: WorldMetadata;
  private readonly chunkManager: ChunkManager;
  readonly placedObjects = new PlacedObjectManager();
  readonly depositManager = new ResourceDepositManager();
  readonly machineManager = new MachineManager(this.depositManager);
  readonly logistics = new LogisticsManager();
  readonly blueprints = new BlueprintManager();
  readonly power = new PowerManager();
  readonly fluids = new FluidManager();
  readonly fogOfWar = new FogOfWarSystem(32);
  readonly excavationQueue = new ExcavationQueue();
  readonly discoveryManager = new DiscoveryManager();
  readonly creatureManager = new CreatureManager();
  readonly environment = new EnvironmentManager();
  readonly research = new ResearchManager();
  private readonly unlockedUpgrades = new Set<ExplorationUpgradeId>(getDefaultUnlockedUpgrades());
  private readonly discoveredChunks = new Set<string>();
  private readonly depletedDeposits = new Set<string>();
  private visibleChunks: ChunkData[] = [];
  private playTimeSeconds = 0;
  private pendingLoadedDrops: SerializedWorldDrop[] = [];
  private pendingCameraState: SerializedCameraState | null = null;

  constructor(config: WorldConfig = DEFAULT_FOUNDATION_WORLD) {
    this.config = { ...config, generation: { ...config.generation } };
    this.metadata = {
      id: this.config.id,
      name: this.config.name,
      seed: this.config.seed,
      sizePreset: this.config.sizePreset,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      playTimeSeconds: 0,
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      generationVersion: this.config.generation.generationVersion,
      discoveredChunkCount: 0,
      modifiedChunkCount: 0,
      depletedDepositCount: 0,
    };
    this.chunkManager = new ChunkManager(config.chunkSizeTiles);
    this.fogOfWar.configure(config.chunkSizeTiles);
  }

  static buildWorldConfig(params: CreateWorldParams): WorldConfig {
    const preset = WORLD_SIZE_PRESETS[params.sizePreset];
    return {
      id: params.id,
      name: params.name.trim() || 'Subterranean Frontier',
      seed: Math.abs(Math.floor(params.seed)) || 104729,
      sizePreset: params.sizePreset,
      widthTiles: preset.widthTiles,
      heightTiles: preset.heightTiles,
      tileSizePx: 16,
      chunkSizeTiles: 32,
      generation: {
        generationVersion: CURRENT_GENERATION_VERSION,
        caveDensity: 1,
        resourceRichness: 1,
        fluidFrequency: 1,
      },
    };
  }

  createNewWorld(params: CreateWorldParams): void {
    const cfg = WorldManager.buildWorldConfig(params);
    this.setConfig(cfg);
    // Ensure spawn neighborhood chunks are generated so starter outpost sits cleanly on solid shelter floor
    const anchor = this.getOutpostAnchor();
    const { cx, cy } = this.chunkManager.worldTileToChunkCoord(anchor.beaconTx, anchor.floorTy);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        this.chunkManager.getOrCreateChunkSync(this.config, cx + dx, cy + dy, 0);
      }
    }
    this.placedObjects.seedStarterOutpost(this);
    this.logistics.syncAllFromPlacedObjects(this);
    this.power.syncAllFromPlacedObjects(this);
    this.fluids.syncAllFromPlacedObjects(this);
    this.discoveryManager.generateForWorld(this.config, anchor.anchorTx, anchor.floorTy);
    this.revealInitialOutpostFog();
    this.creatureManager.seedNearOutpost(this);
    this.pendingCameraState = {
      focusX: anchor.anchorTx * this.config.tileSizePx + 8,
      focusY: (anchor.floorTy - 2) * this.config.tileSizePx,
      zoom: 1.75,
    };
  }

  loadFromSaveEnvelope(envelope: SaveEnvelope, savedChunkBlobs: Parameters<ChunkManager['hydrateSavedDeltas']>[0]): void {
    this.config = {
      ...envelope.config,
      generation: {
        ...DEFAULT_GENERATION_SETTINGS,
        ...(envelope.config.generation ?? {}),
      },
    };
    this.metadata = { ...envelope.metadata };
    this.playTimeSeconds = envelope.metadata.playTimeSeconds ?? 0;
    this.discoveredChunks.clear();
    for (const k of envelope.discoveredChunks ?? []) {
      this.discoveredChunks.add(k);
    }
    this.depletedDeposits.clear();
    for (const d of envelope.depletedDeposits ?? []) {
      this.depletedDeposits.add(d);
    }
    this.chunkManager.clear();
    this.chunkManager.hydrateSavedDeltas(savedChunkBlobs);
    this.depositManager.hydrate(envelope.depositStates ?? []);
    this.placedObjects.hydrate(envelope.placedObjects ?? []);
    this.machineManager.hydrate(envelope.machines ?? [], this.placedObjects);
    this.logistics.hydrate(envelope.logistics ?? null, this);
    this.blueprints.hydrate(envelope.blueprints ?? null);
    this.power.hydrate(envelope.power ?? null, this);
    this.fluids.hydrate(envelope.fluids ?? null, this);
    this.environment.hydrate(envelope.environment ?? null);
    this.research.hydrate(envelope.research ?? null);


    // Restore upgrades
    this.unlockedUpgrades.clear();
    for (const u of getDefaultUnlockedUpgrades()) {
      this.unlockedUpgrades.add(u);
    }
    if (Array.isArray(envelope.techUpgrades?.unlocked)) {
      for (const id of envelope.techUpgrades.unlocked) {
        this.unlockedUpgrades.add(id);
      }
    }

    // Restore fog of war (or migrate cleanly from legacy discoveredChunks)
    this.fogOfWar.configure(this.config.chunkSizeTiles);
    if (envelope.fogState && envelope.fogState.chunks && Object.keys(envelope.fogState.chunks).length > 0) {
      this.fogOfWar.hydrate(envelope.fogState);
    } else {
      for (const key of this.discoveredChunks) {
        const [cxStr, cyStr] = key.split(',');
        const cx = parseInt(cxStr, 10);
        const cy = parseInt(cyStr, 10);
        if (Number.isFinite(cx) && Number.isFinite(cy)) {
          this.fogOfWar.revealChunkAtLeast(cx, cy, 1);
        }
      }
      this.revealInitialOutpostFog();
    }

    // Restore discoveries & excavation queue
    const anchor = this.getOutpostAnchor();
    this.discoveryManager.generateForWorld(this.config, anchor.anchorTx, anchor.floorTy);
    this.discoveryManager.hydrate(envelope.discoveries ?? null);
    this.excavationQueue.hydrate(envelope.excavationOrders ?? null);

    // Ensure creature ecosystem is hydrated or seeded near outpost
    if (envelope.creatures && Array.isArray(envelope.creatures.creatures) && envelope.creatures.creatures.length > 0) {
      this.creatureManager.hydrate(envelope.creatures);
    } else {
      this.creatureManager.clear();
      this.creatureManager.seedNearOutpost(this);
    }

    this.pendingLoadedDrops = Array.isArray(envelope.worldDrops) ? [...envelope.worldDrops] : [];
    this.pendingCameraState = envelope.cameraState
      ? { ...envelope.cameraState }
      : {
          focusX: anchor.anchorTx * this.config.tileSizePx + 8,
          focusY: (anchor.floorTy - 2) * this.config.tileSizePx,
          zoom: 1.75,
        };
    this.visibleChunks = [];
  }

  setConfig(config: WorldConfig): void {
    this.config = {
      ...config,
      generation: {
        ...DEFAULT_GENERATION_SETTINGS,
        ...(config.generation ?? {}),
      },
    };
    const now = Date.now();
    this.metadata = {
      id: this.config.id,
      name: this.config.name,
      seed: this.config.seed,
      sizePreset: this.config.sizePreset,
      createdAt: now,
      updatedAt: now,
      playTimeSeconds: 0,
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      generationVersion: this.config.generation.generationVersion,
      discoveredChunkCount: 0,
      modifiedChunkCount: 0,
      depletedDepositCount: 0,
    };
    this.playTimeSeconds = 0;
    this.discoveredChunks.clear();
    this.depletedDeposits.clear();
    this.unlockedUpgrades.clear();
    for (const u of getDefaultUnlockedUpgrades()) {
      this.unlockedUpgrades.add(u);
    }
    this.machineManager.clear();
    this.depositManager.clear();
    this.placedObjects.clear();
    this.logistics.clear();
    this.blueprints.clear();
    this.power.clear();
    this.fluids.clear();
    this.fogOfWar.configure(this.config.chunkSizeTiles);
    this.excavationQueue.clear();
    this.discoveryManager.clear();
    this.creatureManager.clear();
    this.environment.clear();
    this.research.clear();
    this.pendingLoadedDrops = [];
    this.pendingCameraState = null;
    this.chunkManager.clear();
    this.visibleChunks = [];
  }

  consumePendingLoadedDrops(): SerializedWorldDrop[] {
    const copy = [...this.pendingLoadedDrops];
    this.pendingLoadedDrops = [];
    return copy;
  }

  consumePendingCameraState(): SerializedCameraState | null {
    const copy = this.pendingCameraState;
    this.pendingCameraState = null;
    return copy;
  }

  getUnlockedUpgrades(): ReadonlySet<ExplorationUpgradeId> {
    return this.unlockedUpgrades;
  }

  isUpgradeUnlocked(id: ExplorationUpgradeId): boolean {
    return this.unlockedUpgrades.has(id);
  }

  getExplorationModifiers(): ExplorationEffectModifiers {
    const base = computeExplorationModifiers(this.unlockedUpgrades);
    const res = this.research.getModifiers();
    return {
      ...base,
      excavationTier: Math.max(base.excavationTier, res.excavationTierMin),
      excavationSpeedMult: base.excavationSpeedMult + res.excavationSpeedBonus,
      maxParallelOrders: base.maxParallelOrders + res.extraParallelOrders,
      scanRadiusTiles: base.scanRadiusTiles + res.scanRadiusBonus,
      scanDepthLimitTiles: base.scanDepthLimitTiles + res.scanDepthBonus,
      drillSpeedMult: base.drillSpeedMult * res.drillSpeedMult,
    };
  }

  unlockUpgrade(
    id: ExplorationUpgradeId,
    inventory?: InventoryContainer,
    unlimitedResources = false
  ): { ok: boolean; reason?: string } {
    if (this.unlockedUpgrades.has(id)) {
      return { ok: false, reason: 'Already researched.' };
    }
    const def = getTechUpgradeDef(id);
    if (def.requires) {
      for (const reqId of def.requires) {
        if (!this.unlockedUpgrades.has(reqId)) {
          return { ok: false, reason: `Requires ${getTechUpgradeDef(reqId).name}.` };
        }
      }
    }
    if (!unlimitedResources && inventory) {
      for (const cost of def.cost) {
        if (inventory.countItem(cost.itemId) < cost.quantity) {
          return { ok: false, reason: 'Insufficient materials.' };
        }
      }
      for (const cost of def.cost) {
        inventory.removeItem(cost.itemId, cost.quantity);
      }
    }
    this.unlockedUpgrades.add(id);
    this.discoveryManager.syncWithFog(
      (tx, ty) => this.fogOfWar.isDiscovered(tx, ty),
      this.getExplorationModifiers().detectsAncientSignals
    );
    return { ok: true };
  }

  revealInitialOutpostFog(): void {
    const anchor = this.getOutpostAnchor();
    this.fogOfWar.revealCircle(
      anchor.anchorTx + 3,
      anchor.floorTy - 2,
      19,
      30,
      this.config.widthTiles,
      this.config.heightTiles
    );
    // Reveal descending starter shaft corridor so player sees immediate ore targets
    this.fogOfWar.revealCircle(
      anchor.anchorTx + 20,
      anchor.floorTy + 6,
      10,
      17,
      this.config.widthTiles,
      this.config.heightTiles
    );
    this.fogOfWar.revealSurfaceBand(
      Math.max(0, anchor.anchorTx - 36),
      Math.min(this.config.widthTiles - 1, anchor.anchorTx + 36),
      (tx) => this.getSurfaceHeight(tx),
      6
    );
  }

  performScanPulse(centerTx: number, centerTy: number): {
    revealedSectors: number;
    newLandmarks: DiscoveryLandmark[];
    blockedByDepth: boolean;
    radiusTiles: number;
  } {
    const mods = this.getExplorationModifiers();
    const surfaceY = this.getSurfaceHeight(centerTx);
    const depthBelowSurface = Math.max(0, centerTy - surfaceY);
    if (depthBelowSurface > mods.scanDepthLimitTiles) {
      return {
        revealedSectors: 0,
        newLandmarks: [],
        blockedByDepth: true,
        radiusTiles: mods.scanRadiusTiles,
      };
    }

    const revealedSectors = this.fogOfWar.revealCircle(
      centerTx,
      centerTy,
      mods.scanRadiusTiles * 0.72,
      mods.scanRadiusTiles,
      this.config.widthTiles,
      this.config.heightTiles
    );
    const newLandmarks = this.discoveryManager.revealInScan(
      centerTx,
      centerTy,
      mods.scanRadiusTiles,
      mods.detectsAncientSignals
    );
    return {
      revealedSectors,
      newLandmarks,
      blockedByDepth: false,
      radiusTiles: mods.scanRadiusTiles,
    };
  }

  getDiscoveredChunkKeys(): ReadonlySet<string> {
    return this.discoveredChunks;
  }

  getConfig(): WorldConfig {
    return this.config;
  }

  getMetadata(): WorldMetadata {
    return {
      ...this.metadata,
      updatedAt: Date.now(),
      playTimeSeconds: Math.floor(this.playTimeSeconds),
      discoveredChunkCount: this.discoveredChunks.size,
      modifiedChunkCount: this.chunkManager.getModifiedChunkKeys().length,
      depletedDepositCount: this.depletedDeposits.size,
    };
  }

  getWorldPixelSize(): { widthPx: number; heightPx: number } {
    return {
      widthPx: this.config.widthTiles * this.config.tileSizePx,
      heightPx: this.config.heightTiles * this.config.tileSizePx,
    };
  }

  getChunkManager(): ChunkManager {
    return this.chunkManager;
  }

  getVisibleChunks(): ReadonlyArray<ChunkData> {
    return this.visibleChunks;
  }

  inBounds(wx: number, wy: number): boolean {
    return wx >= 0 && wy >= 0 && wx < this.config.widthTiles && wy < this.config.heightTiles;
  }

  getSurfaceHeight(wx: number): number {
    const clampedX = Math.max(0, Math.min(this.config.widthTiles - 1, Math.floor(wx)));
    return this.chunkManager.getTerrainGenerator().getSurfaceHeight(this.config, clampedX);
  }

  getOutpostAnchor() {
    return this.chunkManager.getTerrainGenerator().getOutpostAnchor(this.config);
  }

  getOutpostBeaconPosition(): { x: number; y: number } {
    const anchor = this.getOutpostAnchor();
    return {
      x: anchor.beaconTx * this.config.tileSizePx + 8,
      y: anchor.beaconTy * this.config.tileSizePx,
    };
  }

  getSpawnPosition(): { x: number; y: number } {
    const anchor = this.getOutpostAnchor();
    return {
      x: anchor.anchorTx * this.config.tileSizePx + 8,
      y: anchor.floorTy * this.config.tileSizePx,
    };
  }

  getTile(wx: number, wy: number): TileId {
    if (!this.inBounds(wx, wy)) return TileId.Bedrock;
    const size = this.config.chunkSizeTiles;
    const cx = Math.floor(wx / size);
    const cy = Math.floor(wy / size);
    const chunk = this.chunkManager.getLoadedChunk(cx, cy);
    if (!chunk) return TileId.Air;
    const lx = wx - cx * size;
    const ly = wy - cy * size;
    return chunk.tiles[ly * size + lx] as TileId;
  }

  getWall(wx: number, wy: number): WallId {
    if (!this.inBounds(wx, wy)) return WallId.None;
    const size = this.config.chunkSizeTiles;
    const cx = Math.floor(wx / size);
    const cy = Math.floor(wy / size);
    const chunk = this.chunkManager.getLoadedChunk(cx, cy);
    if (!chunk) return WallId.None;
    const lx = wx - cx * size;
    const ly = wy - cy * size;
    return chunk.walls[ly * size + lx] as WallId;
  }

  getBiome(wx: number, wy: number): BiomeId {
    if (!this.inBounds(wx, wy)) return BiomeId.UpperCaverns;
    const size = this.config.chunkSizeTiles;
    const cx = Math.floor(wx / size);
    const cy = Math.floor(wy / size);
    const chunk = this.chunkManager.getLoadedChunk(cx, cy);
    if (chunk) {
      const lx = wx - cx * size;
      const ly = wy - cy * size;
      return chunk.biomes[ly * size + lx] as BiomeId;
    }
    return this.chunkManager.getTerrainGenerator().sampleBiomeAt(this.config, wx, wy);
  }

  getLight(wx: number, wy: number): number {
    if (!this.inBounds(wx, wy)) return 15;
    const size = this.config.chunkSizeTiles;
    const cx = Math.floor(wx / size);
    const cy = Math.floor(wy / size);
    const chunk = this.chunkManager.getLoadedChunk(cx, cy);
    if (!chunk) return 15;
    const lx = wx - cx * size;
    const ly = wy - cy * size;
    return chunk.light[ly * size + lx];
  }

  isSolid(wx: number, wy: number): boolean {
    return getTileDef(this.getTile(wx, wy)).solid || this.placedObjects.isSolidAt(wx, wy);
  }

  getTileCollisionSafe(wx: number, wy: number): TileId {
    if (!this.inBounds(wx, wy)) return TileId.Bedrock;
    const size = this.config.chunkSizeTiles;
    const cx = Math.floor(wx / size);
    const cy = Math.floor(wy / size);
    const chunk = this.chunkManager.getOrCreateChunkSync(this.config, cx, cy, 0);
    if (!chunk) return TileId.Bedrock;
    const lx = wx - cx * size;
    const ly = wy - cy * size;
    return chunk.tiles[ly * size + lx] as TileId;
  }

  getWallCollisionSafe(wx: number, wy: number): WallId {
    if (!this.inBounds(wx, wy)) return WallId.None;
    const size = this.config.chunkSizeTiles;
    const cx = Math.floor(wx / size);
    const cy = Math.floor(wy / size);
    const chunk = this.chunkManager.getOrCreateChunkSync(this.config, cx, cy, 0);
    if (!chunk) return WallId.None;
    const lx = wx - cx * size;
    const ly = wy - cy * size;
    return chunk.walls[ly * size + lx] as WallId;
  }

  /**
   * Collision-safe solid query that synchronously generates/hydrates an in-bounds chunk
   * if physics ever probes ahead of the streaming queue, preventing falling through seams.
   */
  isSolidCollision(wx: number, wy: number): boolean {
    if (!this.inBounds(wx, wy)) return true;
    const tile = this.getTileCollisionSafe(wx, wy);
    if (getTileDef(tile).solid) return true;
    return this.placedObjects.isSolidAt(wx, wy);
  }

  isOneWayPlatform(wx: number, wy: number): boolean {
    if (!this.inBounds(wx, wy)) return false;
    return this.placedObjects.isPlatformAt(wx, wy);
  }

  isClimbable(wx: number, wy: number): boolean {
    if (!this.inBounds(wx, wy)) return false;
    return this.placedObjects.isClimbableAt(wx, wy);
  }

  /**
   * Destructible terrain foundation: removes foreground block, updates neighbor rendering & light,
   * tracks depleted resource deposits, and marks the chunk delta dirty for persistence.
   */
  removeBlock(wx: number, wy: number): boolean {
    if (!this.inBounds(wx, wy)) return false;
    const size = this.config.chunkSizeTiles;
    const cx = Math.floor(wx / size);
    const cy = Math.floor(wy / size);
    const chunk = this.chunkManager.getOrCreateChunkSync(this.config, cx, cy, 0);
    if (!chunk) return false;

    const lx = wx - cx * size;
    const ly = wy - cy * size;
    const idx = ly * size + lx;
    const current = chunk.tiles[idx] as TileId;
    const def = getTileDef(current);
    if (current === TileId.Air || !def.destructible) {
      return false;
    }

    if (def.category === 'ore' || def.category === 'crystal') {
      this.depletedDeposits.add(`${wx},${wy}:${def.key}`);
    }

    const wall = chunk.walls[idx] as WallId;
    this.chunkManager.recordTileDelta(chunk, lx, ly, TileId.Air, wall, 0);
    this.chunkManager.getTerrainGenerator().recomputeChunkLight(this.config, chunk);
    this.markBorderNeighborsDirty(cx, cy, lx, ly);
    this.environment.onTileExcavated(wx, wy, current, this);
    return true;
  }

  /**
   * Places or replaces a foreground block (and optionally background wall), preserving delta persistence.
   */
  setBlock(wx: number, wy: number, tileId: TileId, wallId?: WallId): boolean {
    if (!this.inBounds(wx, wy)) return false;
    const size = this.config.chunkSizeTiles;
    const cx = Math.floor(wx / size);
    const cy = Math.floor(wy / size);
    const chunk = this.chunkManager.getOrCreateChunkSync(this.config, cx, cy, 0);
    if (!chunk) return false;

    const lx = wx - cx * size;
    const ly = wy - cy * size;
    const idx = ly * size + lx;
    if (chunk.tiles[idx] === TileId.Bedrock && tileId !== TileId.Bedrock) {
      return false;
    }

    const nextWall = wallId ?? (chunk.walls[idx] as WallId);
    const liquidLevel = tileId === TileId.Water || tileId === TileId.Lava ? 255 : 0;
    this.chunkManager.recordTileDelta(chunk, lx, ly, tileId, nextWall, liquidLevel);
    this.chunkManager.getTerrainGenerator().recomputeChunkLight(this.config, chunk);
    this.markBorderNeighborsDirty(cx, cy, lx, ly);
    return true;
  }

  stepSimulation(
    focusWorldX: number,
    focusWorldY: number,
    tick: number,
    dtSeconds: number,
    loadRadius = 3,
    renderRadius = 2,
    saveManager?: SaveManager
  ): void {
    this.playTimeSeconds += dtSeconds;

    const tx = Math.floor(focusWorldX / this.config.tileSizePx);
    const ty = Math.floor(focusWorldY / this.config.tileSizePx);
    const { cx, cy } = this.chunkManager.worldTileToChunkCoord(tx, ty);

    const { visibleChunks } = this.chunkManager.streamAround(
      this.config,
      cx,
      cy,
      loadRadius,
      renderRadius,
      Math.max(loadRadius + 2, 5),
      tick,
      6,
      (evictedBlob) => {
        if (saveManager) {
          void saveManager.saveChunk(evictedBlob);
        }
      }
    );

    this.visibleChunks = visibleChunks;
    for (const chunk of visibleChunks) {
      this.discoveredChunks.add(chunk.key);
    }

    // Active gameplay machine, logistics, power, fluid & ambient creature simulation (independent of camera zoom & chunk unloading)
    if (dtSeconds > 0) {
      this.power.step(dtSeconds, this);
      this.fluids.step(dtSeconds, this);
      this.machineManager.stepAll(dtSeconds, this);
      this.logistics.step(dtSeconds, this);
      this.environment.step(dtSeconds, this, focusWorldX, focusWorldY);
      this.creatureManager.step(dtSeconds, this, focusWorldX, focusWorldY);
      this.research.step(dtSeconds, this);
    }
  }

  async saveWorldState(
    saveManager: SaveManager,
    playerSnapshot: PlayerSaveSnapshot,
    simulationTick: number,
    worldDrops: SerializedWorldDrop[] = [],
    cameraState?: SerializedCameraState
  ): Promise<boolean> {
    const blobs = this.chunkManager.exportModifiedChunkBlobs(this.config);
    const chunkRes = await saveManager.saveChunksBatch(blobs);
    if (!chunkRes.ok) {
      Logger.warn('WorldManager', 'Failed persisting modified chunks', chunkRes.error);
    }

    const envelope: SaveEnvelope = {
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      savedAt: Date.now(),
      metadata: { ...this.getMetadata(), schemaVersion: CURRENT_SAVE_SCHEMA_VERSION },
      config: this.config,
      playerSnapshot,
      discoveredChunks: Array.from(this.discoveredChunks),
      depletedDeposits: Array.from(this.depletedDeposits),
      placedObjects: this.placedObjects.serialize(),
      machines: this.machineManager.serialize(),
      depositStates: this.depositManager.serialize(),
      fogState: this.fogOfWar.serialize(),
      excavationOrders: this.excavationQueue.serialize(),
      discoveries: this.discoveryManager.serialize(),
      techUpgrades: { unlocked: Array.from(this.unlockedUpgrades) },
      cameraState,
      logistics: this.logistics.serialize(),
      blueprints: this.blueprints.serialize(),
      power: this.power.serialize(),
      fluids: this.fluids.serialize(),
      environment: this.environment.serialize(),
      creatures: this.creatureManager.serialize(),
      research: this.research.serialize(),
      worldDrops,
      simulationTick,
    };

    const envRes = await saveManager.saveWorldEnvelope(envelope);
    return envRes.ok && chunkRes.ok;
  }

  private markBorderNeighborsDirty(cx: number, cy: number, lx: number, ly: number): void {
    const last = this.config.chunkSizeTiles - 1;
    if (lx === 0) {
      const n = this.chunkManager.getLoadedChunk(cx - 1, cy);
      if (n) n.dirtyRender = true;
    } else if (lx === last) {
      const n = this.chunkManager.getLoadedChunk(cx + 1, cy);
      if (n) n.dirtyRender = true;
    }
    if (ly === 0) {
      const n = this.chunkManager.getLoadedChunk(cx, cy - 1);
      if (n) n.dirtyRender = true;
    } else if (ly === last) {
      const n = this.chunkManager.getLoadedChunk(cx, cy + 1);
      if (n) n.dirtyRender = true;
    }
  }
}
