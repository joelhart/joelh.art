import type { OpResult } from '../data/types/common';
import {
  CURRENT_SAVE_SCHEMA_VERSION,
  type SaveEnvelope,
  type SaveMigrationFn,
  type SerializedChunkBlob,
  type StorageCapabilities,
} from '../data/types/save';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '../data/types/settings';
import {
  CURRENT_GENERATION_VERSION,
  DEFAULT_GENERATION_SETTINGS,
  type WorldId,
  type WorldMetadata,
} from '../data/types/world';
import { InventoryContainer } from '../inventory/InventoryContainer';
import { BASE_PLAYER_INVENTORY_SLOTS } from '../player/Player';
import { Logger } from '../utils/Logger';
import { WorldStorage } from './WorldStorage';

export class SaveManager {
  private readonly storage = new WorldStorage();
  private readonly migrations = new Map<number, SaveMigrationFn>();

  constructor() {
    // Migration from Phase 1 (v1) to Phase 2 (v2) save envelope
    this.registerMigration(1, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      const config = (raw.config as Record<string, unknown>) ?? {};
      return {
        ...raw,
        discoveredChunks: Array.isArray(raw.discoveredChunks) ? raw.discoveredChunks : [],
        depletedDeposits: Array.isArray(raw.depletedDeposits) ? raw.depletedDeposits : [],
        metadata: {
          ...meta,
          schemaVersion: 2,
          generationVersion: typeof meta.generationVersion === 'number' ? meta.generationVersion : CURRENT_GENERATION_VERSION,
          modifiedChunkCount: typeof meta.modifiedChunkCount === 'number' ? meta.modifiedChunkCount : 0,
          depletedDepositCount: typeof meta.depletedDepositCount === 'number' ? meta.depletedDepositCount : 0,
        },
        config: {
          ...config,
          generation: config.generation ?? { ...DEFAULT_GENERATION_SETTINGS },
        },
      };
    });

    // Migration from Phase 2 (v2) to Phase 3 (v3) player state fields
    this.registerMigration(2, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      const p = (raw.playerSnapshot as Record<string, unknown>) ?? {};
      const px = typeof p.x === 'number' ? p.x : 0;
      const py = typeof p.y === 'number' ? p.y : 0;
      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 3,
        },
        playerSnapshot: {
          x: px,
          y: py,
          vx: typeof p.vx === 'number' ? p.vx : 0,
          vy: typeof p.vy === 'number' ? p.vy : 0,
          facing: p.facing === -1 ? -1 : 1,
          health: typeof p.health === 'number' ? p.health : 100,
          maxHealth: typeof p.maxHealth === 'number' ? p.maxHealth : 100,
          respawnX: typeof p.respawnX === 'number' ? p.respawnX : px,
          respawnY: typeof p.respawnY === 'number' ? p.respawnY : py,
          equipmentTier: typeof p.equipmentTier === 'number' ? p.equipmentTier : 0,
          selectedToolId: typeof p.selectedToolId === 'string' ? p.selectedToolId : 'basic_pickaxe',
          collectedResources:
            p.collectedResources && typeof p.collectedResources === 'object' ? p.collectedResources : {},
        },
      };
    });

    // Migration from Phase 3 (v3) to Phase 4 (v4) inventory, equipment, crates, torches, drops
    this.registerMigration(3, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      const p = (raw.playerSnapshot as Record<string, unknown>) ?? {};
      const legacyResources =
        p.collectedResources && typeof p.collectedResources === 'object'
          ? (p.collectedResources as Record<string, number>)
          : {};

      const inv = new InventoryContainer(BASE_PLAYER_INVENTORY_SLOTS);
      inv.setSlot(0, { itemId: 'basic_pickaxe', quantity: 1 });
      inv.setSlot(1, { itemId: 'survey_scanner', quantity: 1 });
      inv.setSlot(2, { itemId: 'torch', quantity: 4 });
      for (const [key, count] of Object.entries(legacyResources)) {
        if (typeof count === 'number' && count > 0) {
          inv.addItem(key, Math.floor(count));
        }
      }

      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 4,
        },
        playerSnapshot: {
          ...p,
          hotbarIndex: 0,
          inventory: inv.serialize(),
          equipment: {},
        },
        storageCrates: Array.isArray(raw.storageCrates) ? raw.storageCrates : [],
        placedTorches: Array.isArray(raw.placedTorches) ? raw.placedTorches : [],
        worldDrops: Array.isArray(raw.worldDrops) ? raw.worldDrops : [],
      };
    });

    // Migration from Phase 4 (v4) to Phase 5 (v5) universal placedObjects registry
    this.registerMigration(4, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      const existing = Array.isArray(raw.placedObjects)
        ? (raw.placedObjects as Array<Record<string, unknown>>)
        : [];
      const converted: Array<Record<string, unknown>> = [...existing];

      const legacyCrates = Array.isArray(raw.storageCrates)
        ? (raw.storageCrates as Array<Record<string, unknown>>)
        : [];
      let nextSeq = 1;
      for (const crate of legacyCrates) {
        if (!crate || typeof crate.tx !== 'number' || typeof crate.ty !== 'number') continue;
        const id = typeof crate.id === 'string' && crate.id ? crate.id : `obj_migrated_${nextSeq++}`;
        converted.push({
          id,
          buildingId: 'storage_crate',
          tx: Math.floor(crate.tx),
          ty: Math.floor(crate.ty),
          rotation: 0,
          label: typeof crate.label === 'string' ? crate.label : 'Storage Crate',
          inventory: crate.inventory,
        });
      }

      const legacyTorches = Array.isArray(raw.placedTorches)
        ? (raw.placedTorches as Array<Record<string, unknown>>)
        : [];
      for (const torch of legacyTorches) {
        if (!torch || typeof torch.tx !== 'number' || typeof torch.ty !== 'number') continue;
        converted.push({
          id: `obj_torch_${nextSeq++}`,
          buildingId: 'torch',
          tx: Math.floor(torch.tx),
          ty: Math.floor(torch.ty),
          rotation: 0,
          label: 'Mining Torch',
        });
      }

      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 5,
        },
        placedObjects: converted,
      };
    });

    // Migration from Phase 5 (v5) to Phase 6 (v6) machines & finite deposit reserves
    this.registerMigration(5, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 6,
        },
        machines: Array.isArray(raw.machines) ? raw.machines : [],
        depositStates: Array.isArray(raw.depositStates) ? raw.depositStates : [],
      };
    });

    // Migration from Phase 6 (v6) to Phase 6.5 (v7) characterless direct-management state
    this.registerMigration(6, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      const p = (raw.playerSnapshot as Record<string, unknown>) ?? {};
      const px = typeof p.x === 'number' ? p.x : 0;
      const py = typeof p.y === 'number' ? p.y : 0;
      const hasBackup = raw.legacyCharacterBackup && typeof raw.legacyCharacterBackup === 'object';
      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 7,
        },
        legacyCharacterBackup: hasBackup
          ? raw.legacyCharacterBackup
          : {
              x: px,
              y: py,
              health: typeof p.health === 'number' ? p.health : 100,
              maxHealth: typeof p.maxHealth === 'number' ? p.maxHealth : 100,
              retiredAtVersion: 7,
            },
        cameraState:
          raw.cameraState && typeof raw.cameraState === 'object'
            ? raw.cameraState
            : {
                focusX: px,
                focusY: py,
                zoom: 1.75,
              },
        excavationOrders: Array.isArray(raw.excavationOrders) ? raw.excavationOrders : [],
        discoveries: Array.isArray(raw.discoveries) ? raw.discoveries : [],
        techUpgrades:
          raw.techUpgrades && typeof raw.techUpgrades === 'object'
            ? raw.techUpgrades
            : { unlocked: ['geological_scanner'] },
      };
    });

    // Migration from Phase 6.5 (v7) to Phase 7 (v8) logistics, moving items, and blueprints
    this.registerMigration(7, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 8,
        },
        logistics:
          raw.logistics && typeof raw.logistics === 'object'
            ? raw.logistics
            : { nextItemSeq: 1, nodes: [] },
        blueprints: Array.isArray(raw.blueprints) ? raw.blueprints : [],
      };
    });

    // Migration from Phase 7 (v8) to Phase 8 (v9) electricity grids and fluid piping
    this.registerMigration(8, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 9,
        },
        power:
          raw.power && typeof raw.power === 'object'
            ? raw.power
            : { nodes: [] },
        fluids:
          raw.fluids && typeof raw.fluids === 'object'
            ? raw.fluids
            : { nodes: [] },
      };
    });

    // Migration from Phase 8/9 (v9) to Phase 10 (v10) environment hazards & expanded creatures
    this.registerMigration(9, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 10,
        },
        environment:
          raw.environment && typeof raw.environment === 'object'
            ? raw.environment
            : { cells: [], alerts: [] },
        creatures:
          raw.creatures && typeof raw.creatures === 'object'
            ? raw.creatures
            : { creatures: [], scannedSpecies: [] },
      };
    });

    // Migration from Phase 10 (v10) to Phase 11 (v11) research, tech tree, milestones & circuit logic
    this.registerMigration(10, (raw) => {
      const meta = (raw.metadata as Record<string, unknown>) ?? {};
      return {
        ...raw,
        metadata: {
          ...meta,
          schemaVersion: 11,
        },
        research:
          raw.research && typeof raw.research === 'object'
            ? raw.research
            : {
                unlockedTechIds: ['primitive_basics'],
                queue: [],
                history: [],
                achievedMilestoneIds: [],
                circuitRules: [],
                notifications: [],
              },
      };
    });
  }

  registerMigration(fromVersion: number, migrate: SaveMigrationFn): void {
    this.migrations.set(fromVersion, migrate);
  }

  generateWorldId(): WorldId {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `dw_${crypto.randomUUID()}`;
    }
    return `dw_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
  }

  async initialize(): Promise<OpResult<StorageCapabilities>> {
    const caps = await this.storage.getCapabilities();
    if (!caps.indexedDbAvailable) {
      return {
        ok: false,
        data: caps,
        error: 'IndexedDB is unavailable; local persistence will be disabled.',
      };
    }
    const opened = await this.storage.open();
    if (!opened.ok) {
      return {
        ok: false,
        data: caps,
        error: opened.error,
      };
    }
    Logger.info('SaveManager', 'IndexedDB save subsystem initialized', `schema v${CURRENT_SAVE_SCHEMA_VERSION}`);
    return { ok: true, data: caps };
  }

  async listWorlds(): Promise<OpResult<WorldMetadata[]>> {
    return this.storage.listWorldHeaders();
  }

  async loadUserSettings(): Promise<UserSettings> {
    const res = await this.storage.loadSettings();
    if (!res.ok || !res.data || typeof res.data !== 'object') {
      return { ...DEFAULT_USER_SETTINGS };
    }
    const merged: UserSettings = {
      ...DEFAULT_USER_SETTINGS,
      ...res.data,
    };
    const clamp01 = (v: unknown, fallback: number): number =>
      typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
    merged.masterVolume = clamp01(merged.masterVolume, DEFAULT_USER_SETTINGS.masterVolume);
    merged.musicVolume = clamp01(merged.musicVolume, DEFAULT_USER_SETTINGS.musicVolume);
    merged.sfxVolume = clamp01(merged.sfxVolume, DEFAULT_USER_SETTINGS.sfxVolume);
    merged.ambientVolume = clamp01(merged.ambientVolume, DEFAULT_USER_SETTINGS.ambientVolume);
    merged.defaultZoom =
      typeof merged.defaultZoom === 'number' && Number.isFinite(merged.defaultZoom)
        ? Math.max(1, Math.min(4, merged.defaultZoom))
        : DEFAULT_USER_SETTINGS.defaultZoom;
    merged.muted = Boolean(merged.muted);
    merged.reducedMotion = Boolean(merged.reducedMotion);
    return merged;
  }

  async saveUserSettings(settings: UserSettings): Promise<OpResult> {
    return this.storage.saveSettings(settings);
  }

  serializeEnvelope(envelope: SaveEnvelope): SaveEnvelope {
    return {
      ...envelope,
      schemaVersion: CURRENT_SAVE_SCHEMA_VERSION,
      savedAt: Date.now(),
    };
  }

  deserializeAndMigrateEnvelope(raw: unknown): OpResult<SaveEnvelope> {
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: 'Corrupted save envelope payload.' };
    }

    let current = { ...(raw as Record<string, unknown>) };
    let version = typeof current.schemaVersion === 'number' ? current.schemaVersion : 0;

    if (version > CURRENT_SAVE_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Save version v${version} is newer than supported v${CURRENT_SAVE_SCHEMA_VERSION}.`,
      };
    }

    while (version < CURRENT_SAVE_SCHEMA_VERSION) {
      const fn = this.migrations.get(version);
      if (!fn) {
        return {
          ok: false,
          error: `Missing save migration path from schema v${version} to v${version + 1}.`,
        };
      }
      current = fn(current);
      version += 1;
      current.schemaVersion = version;
    }

    const candidate = current as unknown as SaveEnvelope;
    if (!candidate.metadata?.id || !candidate.config?.id) {
      return { ok: false, error: 'Save envelope is missing required world identifiers.' };
    }
    if (!candidate.config.widthTiles || !candidate.config.heightTiles || !candidate.config.chunkSizeTiles) {
      return { ok: false, error: 'Save envelope has invalid world dimensions.' };
    }
    if (!candidate.playerSnapshot || typeof candidate.playerSnapshot !== 'object') {
      return { ok: false, error: 'Save envelope is missing operational inventory snapshot.' };
    }
    // Recover safely from any malformed optional collections
    if (!Array.isArray(candidate.discoveredChunks)) candidate.discoveredChunks = [];
    if (!Array.isArray(candidate.depletedDeposits)) candidate.depletedDeposits = [];
    if (!Array.isArray(candidate.placedObjects)) candidate.placedObjects = [];
    if (!Array.isArray(candidate.machines)) candidate.machines = [];
    if (!Array.isArray(candidate.blueprints)) candidate.blueprints = [];
    return { ok: true, data: candidate };
  }

  async saveWorldEnvelope(envelope: SaveEnvelope): Promise<OpResult> {
    return this.storage.putWorldEnvelope(this.serializeEnvelope(envelope));
  }

  async loadWorldEnvelope(worldId: WorldId): Promise<OpResult<SaveEnvelope | null>> {
    const res = await this.storage.getWorldEnvelope(worldId);
    if (!res.ok) return res;
    if (!res.data) return { ok: true, data: null };
    return this.deserializeAndMigrateEnvelope(res.data);
  }

  async deleteWorld(worldId: WorldId): Promise<OpResult> {
    return this.storage.deleteWorldAndChunks(worldId);
  }

  async saveChunk(blob: SerializedChunkBlob): Promise<OpResult> {
    return this.storage.putChunkBlob(blob);
  }

  async saveChunksBatch(blobs: ReadonlyArray<SerializedChunkBlob>): Promise<OpResult> {
    return this.storage.putChunkBlobsBatch(blobs);
  }

  async loadChunk(worldId: WorldId, chunkKey: string): Promise<OpResult<SerializedChunkBlob | null>> {
    return this.storage.getChunkBlob(worldId, chunkKey);
  }

  async loadAllWorldChunkBlobs(worldId: WorldId): Promise<OpResult<SerializedChunkBlob[]>> {
    return this.storage.getWorldChunkBlobs(worldId);
  }
}
