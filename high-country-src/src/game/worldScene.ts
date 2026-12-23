import Phaser from 'phaser';
import { BIOMES } from '../data/biomes';
import {
  AXE_SPEED_MULT,
  BUILDINGS,
  PACK_CAPACITIES,
  PICK_SPEED_MULT,
  RECIPES,
  getRecipeById,
} from '../data/recipes';
import { NODE_DEFS, RESOURCES } from '../data/resources';
import { GREENHOUSE_CROPS, SELL_PRICE_MAP, TRADE_MARKET, generateTradeContracts } from '../data/trade';
import { FogOfWar, PLAYER_VISION_RADIUS } from './fogOfWar';
import { BackpackInventory } from './inventory';
import { findPath } from './pathfinding';
import { generateRandomSeedString, hashCoords, hashStringToSeed } from './rng';
import { loadPrefs, saveGame, savePrefs } from './save';
import { WildernessAudio } from './sound';
import { buildAllSprites } from './sprites';
import {
  CHUNK_SIZE,
  TILE_SIZE,
  type BiomeId,
  type BuildingKind,
  type ChunkData,
  type Direction4,
  type InventorySlot,
  type Landmark,
  type PlacedBuilding,
  type PlayerState,
  type ResourceAmount,
  type ResourceId,
  type ResourceNode,
  type SaveDataV1,
  type SavedChunkPatch,
  type TileData,
  type ToolState,
  type TradeContract,
  type WeatherId,
} from './types';
import {
  CAVE_CENTER_TX,
  CAVE_CENTER_TY,
  SURFACE_BOUND,
  WorldGenerator,
  chunkKey,
  isCaveCoord,
  isInsideSurfaceBounds,
  tileToChunk,
} from './worldGen';

export type GameMode = 'title' | 'playing';

export interface PowerStats {
  producedKw: number;
  consumedKw: number;
  efficiency: number; // 0..1
  hasGrid: boolean;
  storedEnergyKwh: number;
  batteryCapacityKwh: number;
  batteryDischarging: boolean;
}

export interface TargetInfo {
  kind: 'node' | 'landmark' | 'water' | 'building';
  id: string;
  name: string;
  subtitle: string;
  description?: string;
  iconResourceId?: ResourceId;
  charges?: number;
  maxCharges?: number;
  regenRemainingSec?: number;
  gatherProgress: number;
  isGathering: boolean;
  canGather: boolean;
  buildingKind?: BuildingKind;
  buildingStation?: 'workbench' | 'furnace' | 'electric_furnace' | 'sawmill' | 'assembler' | 'storage' | 'campfire' | 'miner' | 'harvester' | 'generator' | 'beacon' | 'quarry' | 'summit_relay' | 'drone_pad' | 'greenhouse' | 'trade' | 'water_pump' | 'sorter';
  readyOutputCount?: number;
  rotatable?: boolean;
  dir?: Direction4;
  landmarkKind?: Landmark['kind'];
}

export interface ObjectiveItem {
  id: string;
  label: string;
  progress: string;
  done: boolean;
}

export interface HudSnapshot {
  mode: GameMode;
  seed: string;
  gameSeconds: number;
  dayNumber: number;
  timeLabel: string;
  biomeName: string;
  wood: number;
  stone: number;
  berries: number;
  copper: number;
  usedSlots: number;
  capacity: number;
  inventory: InventorySlot[];
  selectedTarget: TargetInfo | null;
  objectives: ObjectiveItem[];
  exploredTiles: number;
  muted: boolean;
  volume: number;
  playerTile: { tx: number; ty: number };
  tools: ToolState;
  hasWorkbench: boolean;
  totalCrafted: number;
  buildModeKind: BuildingKind | null;
  buildModeDir: Direction4;
  buildPreviewTile: { tx: number; ty: number } | null;
  buildPreviewValid: boolean;
  buildings: PlacedBuilding[];
  selectedBuilding: PlacedBuilding | null;
  phaseTitle: string;
  power: PowerStats;
  beltDeliveredCount: number;
  devMode: boolean;
  tonicRemainingSec: number;
  weather: WeatherId;
  weatherLabel: string;
  summitActive: boolean;
  credits: number;
  tradeContracts: TradeContract[];
  contractsCompleted: number;
  ridingVehicle: boolean;
  inCave: boolean;
}

interface ChunkRender {
  cx: number;
  cy: number;
  container: Phaser.GameObjects.Container;
  waterTiles: Array<{ sprite: Phaser.GameObjects.Image; tx: number; ty: number; deep: boolean }>;
  nodeSprites: Map<string, Phaser.GameObjects.Image>;
  landmarkSprites: Map<string, Phaser.GameObjects.Image>;
  fogCanvas: HTMLCanvasElement;
  fogCtx: CanvasRenderingContext2D;
  fogTexKey: string;
  fogImage: Phaser.GameObjects.Image;
  fogDirty: boolean;
}

interface BuildingRender {
  sprite: Phaser.GameObjects.Image;
  readyBadge: Phaser.GameObjects.Rectangle;
  readyGlow: Phaser.GameObjects.Rectangle;
  noPowerBadge: Phaser.GameObjects.Rectangle;
  smokeTimer: number;
  beltSprites: Map<string, Phaser.GameObjects.Image>;
}

interface WildlifeEntity {
  kind: 'deer' | 'bird';
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  timer: number;
  fleeing: boolean;
}

interface FloatingText {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
  maxLife: number;
}

interface SmokePuff {
  rect: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface DustMote {
  graphic: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  baseAlpha: number;
  phase: number;
}

export interface SceneCallbacks {
  onSnapshot: (snap: HudSnapshot) => void;
  onToast: (msg: string) => void;
  onOpenStation?: (building: PlacedBuilding) => void;
}

const DIR_ORDER: Direction4[] = ['right', 'down', 'left', 'up'];
const DIR_VEC: Record<Direction4, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  right: { dx: 1, dy: 0 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
};

const MINER_NODES = new Set<ResourceNode['kind']>([
  'stone_boulder',
  'clay_bank',
  'sand_patch',
  'copper_vein',
  'iron_vein',
  'silver_outcrop',
  'quartz_cluster',
  'crystal_spire',
]);

const HARVESTER_NODES = new Set<ResourceNode['kind']>([
  'pine_tree',
  'resin_stump',
  'berry_bush',
  'herb_patch',
  'flower_clump',
  'fiber_reeds',
]);

const PLAYER_SPEED = 112;
const BELT_SPEED = 0.72; // tiles/sec
const FAST_BELT_SPEED = 1.6; // tiles/sec (2.2x)

function isBeltKind(kind: BuildingKind): boolean {
  return kind === 'conveyor' || kind === 'fast_conveyor';
}

function isStorageKind(kind: BuildingKind): boolean {
  return kind === 'storage_crate' || kind === 'silo';
}

function isSmelterKind(kind: BuildingKind): boolean {
  return kind === 'furnace' || kind === 'electric_furnace';
}

function isExtractorKind(kind: BuildingKind): boolean {
  return (
    kind === 'auto_miner' ||
    kind === 'auto_harvester' ||
    kind === 'quarry' ||
    kind === 'greenhouse' ||
    kind === 'water_pump'
  );
}

interface ActiveDrone {
  padId: string;
  sprite: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  cargoSprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  state: 'idle' | 'to_source' | 'to_dest' | 'returning';
  sourceId: string | null;
  destId: string | null;
  carrying: ResourceId | null;
  waitTimer: number;
}

const WEATHER_ORDER: WeatherId[] = ['clear', 'overcast', 'rain', 'snow'];
const WEATHER_LABELS: Record<WeatherId, string> = {
  clear: 'Clear',
  overcast: 'Overcast',
  rain: 'Rain',
  snow: 'Snow',
};
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.8;
const DEFAULT_ZOOM = 1.45;
const LOAD_RADIUS = 2;
const UNLOAD_RADIUS = 4;
const AUTOSAVE_INTERVAL_SEC = 15;
const DAY_LENGTH_SEC = 480;

export class WorldScene extends Phaser.Scene {
  private callbacks: SceneCallbacks;
  private iconUrls: Record<ResourceId, string> = {} as Record<ResourceId, string>;
  private audio = new WildernessAudio();

  private mode: GameMode = 'title';
  private pausedInput = false;
  private devMode = false;

  private seedString = 'SAWTOOTH-1';
  private worldGen!: WorldGenerator;
  private fog = new FogOfWar();
  private inventory = new BackpackInventory(20);
  private tools: ToolState = { axeTier: 0, pickTier: 0, packTier: 0 };
  private totalCrafted = 0;
  private beltDeliveredCount = 0;
  private tonicRemainingSec = 0;
  private weather: WeatherId = 'clear';
  private weatherTimerSec = 120;
  private storedEnergyKwh = 0;
  private credits = 0;
  private tradeContracts: TradeContract[] = [];
  private contractsCompleted = 0;
  private ridingVehicle = false;
  private caveReturnTile: { tx: number; ty: number } | null = null;
  private ambienceTimer = 0;
  private panKeys: {
    w?: Phaser.Input.Keyboard.Key;
    a?: Phaser.Input.Keyboard.Key;
    s?: Phaser.Input.Keyboard.Key;
    d?: Phaser.Input.Keyboard.Key;
    up?: Phaser.Input.Keyboard.Key;
    down?: Phaser.Input.Keyboard.Key;
    left?: Phaser.Input.Keyboard.Key;
    right?: Phaser.Input.Keyboard.Key;
  } = {};
  private drones = new Map<string, ActiveDrone>();
  private itemSeq = 1;

  private chunks = new Map<string, ChunkData>();
  private savedPatches = new Map<string, SavedChunkPatch>();
  private chunkRenders = new Map<string, ChunkRender>();

  private buildings: PlacedBuilding[] = [];
  private buildingRenders = new Map<string, BuildingRender>();

  // Build placement state
  private buildModeKind: BuildingKind | null = null;
  private buildModeDir: Direction4 = 'right';
  private buildPreviewTile: { tx: number; ty: number } | null = null;
  private buildPreviewValid = false;
  private buildGhostSprite!: Phaser.GameObjects.Image;
  private buildGhostBox!: Phaser.GameObjects.Graphics;

  private player: PlayerState = {
    x: 0,
    y: 0,
    facing: 'down',
    state: 'idle',
    path: [],
    targetNodeId: null,
    targetLandmarkId: null,
    targetBuildingId: null,
    gatherProgress: 0,
    gatherElapsed: 0,
    gatherDuration: 1,
  };
  private virtualWaterNode: ResourceNode | null = null;
  private selectedLandmark: Landmark | null = null;
  private totalGathered: Record<string, number> = {};
  private discoveredBiomes = new Set<BiomeId>();
  private exploredTileCount = 0;

  private gameSeconds = 170;
  private animTimer = 0;
  private walkFrame = 0;
  private waterFrameTimer = 0;
  private hudEmitTimer = 0;
  private autosaveTimer = 0;
  private swayTimer = 0;
  private powerCache: PowerStats = {
    producedKw: 0,
    consumedKw: 0,
    efficiency: 1,
    hasGrid: false,
    storedEnergyKwh: 0,
    batteryCapacityKwh: 0,
    batteryDischarging: false,
  };

  private playerSprite!: Phaser.GameObjects.Image;
  private hoverBox!: Phaser.GameObjects.Graphics;
  private moveMarker!: Phaser.GameObjects.Graphics;
  private moveMarkerLife = 0;
  private moveMarkerPos = { x: 0, y: 0 };
  private gatherBarBg!: Phaser.GameObjects.Rectangle;
  private gatherBarFill!: Phaser.GameObjects.Rectangle;
  private ambientOverlay!: Phaser.GameObjects.Rectangle;
  private weatherGfx!: Phaser.GameObjects.Graphics;
  private weatherDrops: Array<{ x: number; y: number; speed: number; len: number }> = [];

  private wildlife: WildlifeEntity[] = [];
  private floatingTexts: FloatingText[] = [];
  private smokePuffs: SmokePuff[] = [];
  private dustMotes: DustMote[] = [];

  private cameraTargetFollow = true;
  private isDragging = false;
  private dragStartScreen = { x: 0, y: 0 };
  private dragLastScreen = { x: 0, y: 0 };
  private dragMovedDist = 0;
  private dragButton = 0;
  private activePinchDist: number | null = null;
  private touchActiveCount = 0;
  private lastTapTimestamp = 0;

  private readonly DEPTH_TERRAIN = 0;
  private readonly DEPTH_PATH = 5;
  private readonly DEPTH_BELT = 6;
  private readonly DEPTH_BELT_ITEM = 8;
  private readonly DEPTH_MARKER = 10;
  private readonly DEPTH_WORLD_BASE = 100000;
  private readonly DEPTH_FOG = 500000;
  private readonly DEPTH_FX = 550000;
  private readonly DEPTH_AMBIENT = 600000;

  private worldDepth(worldY: number, bias = 0): number {
    return this.DEPTH_WORLD_BASE + Phaser.Math.Clamp(worldY * 0.05, -90000, 350000) + bias;
  }

  constructor(callbacks: SceneCallbacks) {
    super({ key: 'WorldScene' });
    this.callbacks = callbacks;
  }

  create(): void {
    const prefs = loadPrefs();
    this.audio.setMuted(prefs.muted);
    this.audio.setVolume(prefs.volume);
    this.devMode = false;
    this.iconUrls = buildAllSprites(this);

    this.hoverBox = this.add.graphics().setDepth(this.DEPTH_MARKER);
    this.moveMarker = this.add.graphics().setDepth(this.DEPTH_MARKER);

    this.buildGhostSprite = this.add.image(0, 0, 'bldg_campfire_0')
      .setAlpha(0.72)
      .setDepth(this.DEPTH_FX - 1)
      .setVisible(false);
    this.buildGhostBox = this.add.graphics().setDepth(this.DEPTH_FX);

    this.gatherBarBg = this.add.rectangle(0, 0, 32, 6, 0x0f1613, 0.88)
      .setStrokeStyle(1, 0xd4a359, 0.85)
      .setDepth(this.DEPTH_FX)
      .setVisible(false);
    this.gatherBarFill = this.add.rectangle(0, 0, 28, 3, 0xe6bc74, 1)
      .setOrigin(0, 0.5)
      .setDepth(this.DEPTH_FX + 1)
      .setVisible(false);

    this.ambientOverlay = this.add.rectangle(0, 0, 2000, 2000, 0x162436, 0)
      .setScrollFactor(0)
      .setOrigin(0.5, 0.5)
      .setDepth(this.DEPTH_AMBIENT);

    this.weatherGfx = this.add.graphics()
      .setScrollFactor(0)
      .setDepth(this.DEPTH_AMBIENT + 2);
    for (let i = 0; i < 60; i++) {
      this.weatherDrops.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.45 + Math.random() * 0.55,
        len: 7 + Math.random() * 8,
      });
    }

    this.playerSprite = this.add.image(0, 0, 'player_down_0').setOrigin(0.5, 0.82);

    const initialSeed = prefs.lastSeed || generateRandomSeedString();
    this.resetWorldState(initialSeed, null);
    this.mode = 'title';

    this.cameras.main.setZoom(this.isSmallViewport() ? 1.25 : DEFAULT_ZOOM);
    this.cameras.main.centerOn(0, -16);
    this.cameras.main.setRoundPixels(true);

    this.spawnDustMotes();
    this.spawnWildlife();
    this.setupInputs();
    this.setupLifecycleListeners();

    this.scale.on('resize', this.handleResize, this);
    this.handleResize();
    this.emitSnapshot();
  }

  private isSmallViewport(): boolean {
    return this.scale.width < 768;
  }

  private handleResize(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const cover = Math.max(w, h) * 3.2;
    this.ambientOverlay.setPosition(w / 2, h / 2).setSize(cover, cover);
  }

  getIconUrls(): Record<ResourceId, string> {
    return this.iconUrls;
  }

  setPausedInput(paused: boolean): void {
    this.pausedInput = paused;
    if (paused) {
      this.hoverBox.clear();
      this.isDragging = false;
    }
  }

  startNewWorld(seedInput: string): void {
    this.audio.unlock();
    const cleaned = seedInput.trim() || generateRandomSeedString();
    this.resetWorldState(cleaned, null);
    this.mode = 'playing';
    this.cameraTargetFollow = true;
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.setZoom(this.isSmallViewport() ? 1.25 : DEFAULT_ZOOM);
    savePrefs({ muted: this.audio.muted, volume: this.audio.volume, lastSeed: cleaned, devMode: this.devMode });
    void this.saveNow(true);
    this.callbacks.onToast(`Entered valley: ${cleaned}`);
    this.emitSnapshot();
  }

  loadWorld(save: SaveDataV1): void {
    this.audio.unlock();
    this.resetWorldState(save.seed, save);
    this.mode = 'playing';
    this.cameraTargetFollow = true;
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.setZoom(this.isSmallViewport() ? 1.25 : DEFAULT_ZOOM);
    savePrefs({ muted: this.audio.muted, volume: this.audio.volume, lastSeed: save.seed, devMode: this.devMode });
    this.callbacks.onToast(`Loaded ${save.seed}`);
    this.emitSnapshot();
  }

  async returnToTitle(): Promise<void> {
    await this.saveNow(true);
    this.mode = 'title';
    this.cancelBuildMode();
    this.cancelCommand();
    this.emitSnapshot();
  }

  private resetWorldState(seedStr: string, save: SaveDataV1 | null): void {
    this.chunkRenders.forEach((cr) => this.destroyChunkRender(cr));
    this.chunkRenders.clear();
    this.buildingRenders.forEach((br) => this.destroyBuildingRender(br));
    this.buildingRenders.clear();
    this.drones.forEach((d) => {
      d.sprite.destroy();
      d.shadow.destroy();
      d.cargoSprite.destroy();
    });
    this.drones.clear();
    this.chunks.clear();
    this.savedPatches.clear();
    this.floatingTexts.forEach((ft) => ft.text.destroy());
    this.floatingTexts = [];
    this.smokePuffs.forEach((sp) => sp.rect.destroy());
    this.smokePuffs = [];
    this.wildlife.forEach((w) => w.sprite.destroy());
    this.wildlife = [];

    this.seedString = seedStr;
    this.worldGen = new WorldGenerator(hashStringToSeed(seedStr), seedStr);
    this.fog = new FogOfWar();
    this.virtualWaterNode = null;
    this.selectedLandmark = null;
    this.exploredTileCount = 0;
    this.discoveredBiomes.clear();
    this.cancelBuildMode();

    if (save) {
      this.gameSeconds = save.gameSeconds || 170;
      this.tools = save.tools
        ? {
            axeTier: save.tools.axeTier || 0,
            pickTier: save.tools.pickTier || 0,
            packTier: save.tools.packTier || 0,
            vehicleTier: save.tools.vehicleTier || 0,
          }
        : { axeTier: 0, pickTier: 0, packTier: 0, vehicleTier: 0 };
      const cap =
        Math.max(save.backpackSlots || 20, PACK_CAPACITIES[this.tools.packTier] ?? 20) +
        (this.tools.vehicleTier ? 0 : 0);
      const minWithVehicle = (PACK_CAPACITIES[this.tools.packTier] ?? 20) + (this.tools.vehicleTier ? 12 : 0);
      this.inventory = new BackpackInventory(Math.max(cap, minWithVehicle), save.inventory || []);
      this.totalGathered = { ...(save.totalGathered || {}) };
      this.totalCrafted = save.totalCrafted || 0;
      this.beltDeliveredCount = save.beltDeliveredCount || 0;
      this.tonicRemainingSec = save.tonicRemainingSec || 0;
      this.weather = save.weather && WEATHER_ORDER.includes(save.weather) ? save.weather : 'clear';
      this.weatherTimerSec = typeof save.weatherTimerSec === 'number' && save.weatherTimerSec > 0 ? save.weatherTimerSec : 120;
      this.storedEnergyKwh = typeof save.storedEnergyKwh === 'number' && save.storedEnergyKwh >= 0 ? save.storedEnergyKwh : 0;
      this.credits = typeof save.credits === 'number' && save.credits >= 0 ? save.credits : 0;
      this.tradeContracts = Array.isArray(save.tradeContracts) && save.tradeContracts.length > 0
        ? save.tradeContracts.map((c) => ({ ...c }))
        : generateTradeContracts(3);
      this.contractsCompleted = save.contractsCompleted || 0;
      this.ridingVehicle = Boolean(save.ridingVehicle && (this.tools.vehicleTier ?? 0) > 0);
      this.caveReturnTile = save.caveReturnTile ?? null;
      (save.discoveredBiomes || []).forEach((b) => this.discoveredBiomes.add(b));
      (save.chunks || []).forEach((patch) => this.savedPatches.set(patch.key, patch));
      this.buildings = (save.buildings || []).map((b) => ({
        ...b,
        storage: b.storage ? b.storage.map((s) => ({ ...s })) : undefined,
        beltItems: b.beltItems ? b.beltItems.map((it) => ({ ...it })) : undefined,
        buffer: b.buffer ? b.buffer.map((bf) => ({ ...bf })) : undefined,
        processing: b.processing
          ? {
              ...b.processing,
              readyOutputs: b.processing.readyOutputs.map((o) => ({ ...o })),
            }
          : null,
      }));
      this.player = {
        x: save.player.x,
        y: save.player.y,
        facing: save.player.facing || 'down',
        state: 'idle',
        path: [],
        targetNodeId: null,
        targetLandmarkId: null,
        targetBuildingId: null,
        gatherProgress: 0,
        gatherElapsed: 0,
        gatherDuration: 1,
      };
    } else {
      this.gameSeconds = 170;
      this.tools = { axeTier: 0, pickTier: 0, packTier: 0, vehicleTier: 0 };
      this.inventory = new BackpackInventory(20, []);
      this.totalGathered = {};
      this.totalCrafted = 0;
      this.beltDeliveredCount = 0;
      this.tonicRemainingSec = 0;
      this.weather = 'clear';
      this.weatherTimerSec = 120;
      this.storedEnergyKwh = 0;
      this.credits = 0;
      this.tradeContracts = generateTradeContracts(3);
      this.contractsCompleted = 0;
      this.ridingVehicle = false;
      this.caveReturnTile = null;
      this.buildings = [];
      this.player = {
        x: TILE_SIZE * 0.5,
        y: TILE_SIZE * 0.5,
        facing: 'down',
        state: 'idle',
        path: [],
        targetNodeId: null,
        targetLandmarkId: null,
        targetBuildingId: null,
        gatherProgress: 0,
        gatherElapsed: 0,
        gatherDuration: 1,
      };
    }

    const rawPt = this.worldToTile(this.player.x, this.player.y);
    if (!isCaveCoord(rawPt.tx, rawPt.ty) && !isInsideSurfaceBounds(rawPt.tx, rawPt.ty)) {
      const clampedTx = Phaser.Math.Clamp(rawPt.tx, -SURFACE_BOUND + 2, SURFACE_BOUND - 2);
      const clampedTy = Phaser.Math.Clamp(rawPt.ty, -SURFACE_BOUND + 2, SURFACE_BOUND - 2);
      this.ensureChunksAround(clampedTx, clampedTy);
      let safeTx = 0;
      let safeTy = 0;
      let found = false;
      for (let r = 0; r <= 12 && !found; r++) {
        for (let dy = -r; dy <= r && !found; dy++) {
          for (let dx = -r; dx <= r && !found; dx++) {
            const cx = clampedTx + dx;
            const cy = clampedTy + dy;
            if (isInsideSurfaceBounds(cx, cy) && this.isTileWalkable(cx, cy)) {
              safeTx = cx;
              safeTy = cy;
              found = true;
            }
          }
        }
      }
      this.player.x = safeTx * TILE_SIZE + TILE_SIZE / 2;
      this.player.y = safeTy * TILE_SIZE + TILE_SIZE / 2;
    }

    this.playerSprite.setPosition(this.player.x, this.player.y);
    this.playerSprite.setDepth(this.worldDepth(this.player.y, 10));
    this.playerSprite.setTexture(this.playerTexKey(0));

    const pt = this.worldToTile(this.player.x, this.player.y);
    this.ensureChunksAround(pt.tx, pt.ty);
    this.buildings.forEach((b) => this.createBuildingRender(b));
    this.powerCache = this.computePowerStats();
    this.updateFogAroundPlayer();
    this.recountExploredTiles();
    this.spawnWildlife();
  }

  private setupInputs(): void {
    const canvas = this.game.canvas;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.mode !== 'playing' || this.pausedInput) return;
        e.preventDefault();
        this.zoomBy(e.deltaY > 0 ? 0.9 : 1.11);
      },
      { passive: false }
    );

    canvas.addEventListener(
      'touchstart',
      (e) => {
        this.touchActiveCount = e.touches.length;
        if (e.touches.length === 2) {
          this.activePinchDist = this.touchDistance(e.touches[0], e.touches[1]);
          this.isDragging = false;
        }
      },
      { passive: true }
    );
    canvas.addEventListener(
      'touchmove',
      (e) => {
        if (this.mode !== 'playing' || this.pausedInput) return;
        if (e.touches.length === 2 && this.activePinchDist !== null) {
          const d = this.touchDistance(e.touches[0], e.touches[1]);
          if (this.activePinchDist > 10) {
            this.zoomBy(d / this.activePinchDist);
          }
          this.activePinchDist = d;
        }
      },
      { passive: true }
    );
    canvas.addEventListener(
      'touchend',
      (e) => {
        this.touchActiveCount = e.touches.length;
        if (e.touches.length < 2) {
          this.activePinchDist = null;
        }
      },
      { passive: true }
    );

    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.mode !== 'playing' || this.pausedInput) return;
      if (this.touchActiveCount >= 2) return;
      this.audio.unlock();
      this.isDragging = true;
      this.dragButton = pointer.button;
      this.dragStartScreen = { x: pointer.x, y: pointer.y };
      this.dragLastScreen = { x: pointer.x, y: pointer.y };
      this.dragMovedDist = 0;
    });

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.mode !== 'playing' || this.pausedInput) {
        this.hoverBox.clear();
        return;
      }

      if (this.isDragging && this.touchActiveCount < 2) {
        const dx = pointer.x - this.dragLastScreen.x;
        const dy = pointer.y - this.dragLastScreen.y;
        this.dragMovedDist += Math.hypot(dx, dy);
        this.dragLastScreen = { x: pointer.x, y: pointer.y };

        const shouldPan = this.dragButton === 1 || this.dragButton === 2 || this.dragMovedDist > 10;
        if (shouldPan) {
          this.cameraTargetFollow = false;
          const zoom = this.cameras.main.zoom;
          this.cameras.main.scrollX -= dx / zoom;
          this.cameras.main.scrollY -= dy / zoom;
          this.clampCameraToMapBounds();
          return;
        }
      }

      if (!pointer.wasTouch) {
        const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const { tx, ty } = this.worldToTile(wp.x, wp.y);
        if (this.buildModeKind) {
          this.updateBuildPreview(tx, ty);
          this.hoverBox.clear();
        } else {
          this.drawHoverTile(tx, ty);
        }
      }
    });

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.mode !== 'playing' || this.pausedInput) {
        this.isDragging = false;
        return;
      }
      const wasDrag = this.dragMovedDist > 10;
      const btn = this.dragButton;
      this.isDragging = false;
      if (this.touchActiveCount >= 2 || wasDrag) return;

      if (btn === 2) {
        if (this.buildModeKind) this.cancelBuildMode();
        else this.cancelCommand();
        return;
      }
      if (btn === 1) return;

      const now = performance.now();
      if (now - this.lastTapTimestamp < 60) return;
      this.lastTapTimestamp = now;

      const wp = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      if (this.buildModeKind) {
        const { tx, ty } = this.worldToTile(wp.x, wp.y);
        this.updateBuildPreview(tx, ty);
        if (!pointer.wasTouch && this.buildPreviewValid) {
          this.confirmBuildPlacement();
        } else {
          this.emitSnapshot();
        }
        return;
      }
      this.handleWorldTap(wp.x, wp.y);
    });

    this.input.keyboard?.on('keydown-ESC', () => {
      if (this.mode === 'playing') {
        if (this.buildModeKind) this.cancelBuildMode();
        else this.cancelCommand();
      }
    });
    this.input.keyboard?.on('keydown-R', () => {
      if (this.mode === 'playing' && !this.pausedInput) {
        if (this.buildModeKind) this.rotateBuildDir();
        else if (this.player.targetBuildingId) this.rotateSelectedBuilding();
      }
    });
    if (this.input.keyboard) {
      const K = Phaser.Input.Keyboard.KeyCodes;
      this.panKeys = {
        w: this.input.keyboard.addKey(K.W, false),
        a: this.input.keyboard.addKey(K.A, false),
        s: this.input.keyboard.addKey(K.S, false),
        d: this.input.keyboard.addKey(K.D, false),
        up: this.input.keyboard.addKey(K.UP, false),
        down: this.input.keyboard.addKey(K.DOWN, false),
        left: this.input.keyboard.addKey(K.LEFT, false),
        right: this.input.keyboard.addKey(K.RIGHT, false),
      };
    }
  }

  private setupLifecycleListeners(): void {
    const saveHandler = () => {
      if (this.mode === 'playing') {
        void this.saveNow(true);
      }
    };
    window.addEventListener('pagehide', saveHandler);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveHandler();
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener('pagehide', saveHandler);
    });
  }

  private touchDistance(a: Touch, b: Touch): number {
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }

  // ---- POWER SYSTEM ----

  computePowerStats(): PowerStats {
    const phase = (this.gameSeconds % DAY_LENGTH_SEC) / DAY_LENGTH_SEC;
    const isDaylight = phase >= 0.10 && phase <= 0.78;
    const solarWeatherMult =
      this.weather === 'rain' ? 0.45 : this.weather === 'snow' ? 0.6 : this.weather === 'overcast' ? 0.7 : 1.0;
    const windWeatherMult =
      this.weather === 'snow' ? 1.45 : this.weather === 'rain' ? 1.35 : this.weather === 'overcast' ? 1.25 : 1.0;
    const hydroWeatherMult = this.weather === 'rain' ? 1.3 : 1.0;

    let producedKw = 0;
    let consumedKw = 0;
    let batteryCapacityKwh = 0;
    let hasGrid = false;

    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      const def = BUILDINGS[b.kind];
      if (def.powerProduceKw) {
        hasGrid = true;
        if (b.kind === 'water_wheel') producedKw += Math.round(def.powerProduceKw * hydroWeatherMult);
        else if (b.kind === 'solar_panel') {
          producedKw += isDaylight ? Math.max(2, Math.round(def.powerProduceKw * solarWeatherMult)) : 3;
        } else if (b.kind === 'generator') producedKw += (b.fuelSec ?? 0) > 0 ? def.powerProduceKw : 0;
        else if (b.kind === 'wind_turbine') {
          const tile = this.getTile(b.tx, b.ty);
          const ridge = tile && (tile.biome === 'rocky_foothills' || tile.biome === 'alpine');
          producedKw += Math.round((ridge ? 22 : def.powerProduceKw) * windWeatherMult);
        }
      }
      if (def.powerStorageKwh) {
        hasGrid = true;
        batteryCapacityKwh += def.powerStorageKwh;
      }
      if (def.powerConsumeKw) {
        hasGrid = true;
        consumedKw += def.powerConsumeKw;
      }
    }

    const storedEnergyKwh = Math.min(batteryCapacityKwh, Math.max(0, this.storedEnergyKwh));
    const batteryDischarging = consumedKw > producedKw && storedEnergyKwh > 0.05;

    let efficiency = 1;
    if (consumedKw > 0) {
      if (producedKw >= consumedKw || batteryDischarging) efficiency = 1;
      else if (producedKw > 0) efficiency = Math.max(0.25, producedKw / consumedKw);
      else efficiency = 0;
    }

    return {
      producedKw,
      consumedKw,
      efficiency,
      hasGrid,
      storedEnergyKwh,
      batteryCapacityKwh,
      batteryDischarging,
    };
  }

  cycleWeather(): WeatherId {
    const idx = WEATHER_ORDER.indexOf(this.weather);
    this.weather = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    this.weatherTimerSec = 135;
    this.powerCache = this.computePowerStats();
    this.audio.playCommand();
    this.callbacks.onToast(`Weather: ${WEATHER_LABELS[this.weather]}`);
    this.emitSnapshot();
    return this.weather;
  }

  addGeneratorFuel(buildingId: string, resourceId: 'wood' | 'charcoal'): boolean {
    const b = this.buildings.find((x) => x.id === buildingId);
    if (!b || b.kind !== 'generator') return false;
    if (!this.devMode) {
      if (this.inventory.count(resourceId) <= 0) {
        this.callbacks.onToast(`No ${RESOURCES[resourceId].name} in backpack`);
        return false;
      }
      this.inventory.remove(resourceId, 1);
    }
    const addSec = resourceId === 'charcoal' ? 60 : 28;
    b.fuelSec = (b.fuelSec ?? 0) + addSec;
    this.audio.playPickup();
    this.powerCache = this.computePowerStats();
    this.updateFogAroundPlayer();
    this.spawnFloatingText(b.tx * TILE_SIZE + 16, b.ty * TILE_SIZE - 8, `+${addSec}s Fuel`, '#f2c977');
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  // ---- BUILDING & PLACEMENT ----

  hasWorkbenchBuilt(): boolean {
    return this.buildings.some((b) => b.kind === 'workbench');
  }

  canAfford(costs: ResourceAmount[]): boolean {
    if (this.devMode) return true;
    return costs.every((c) => this.inventory.count(c.id) >= c.qty);
  }

  private consumeCosts(costs: ResourceAmount[]): boolean {
    if (this.devMode) return true;
    if (!this.canAfford(costs)) return false;
    for (const c of costs) {
      this.inventory.remove(c.id, c.qty);
    }
    return true;
  }

  rotateBuildDir(): void {
    const idx = DIR_ORDER.indexOf(this.buildModeDir);
    this.buildModeDir = DIR_ORDER[(idx + 1) % 4];
    if (this.buildModeKind && this.buildPreviewTile) {
      this.buildGhostSprite.setTexture(this.buildingBaseTexture(this.buildModeKind, this.buildModeDir));
      this.updateBuildPreview(this.buildPreviewTile.tx, this.buildPreviewTile.ty);
    }
    this.emitSnapshot();
  }

  rotateSelectedBuilding(): void {
    const b = this.buildings.find((x) => x.id === this.player.targetBuildingId);
    if (!b || !BUILDINGS[b.kind].rotatable) return;
    const idx = DIR_ORDER.indexOf(b.dir ?? 'right');
    b.dir = DIR_ORDER[(idx + 1) % 4];
    const br = this.buildingRenders.get(b.id);
    if (br) {
      br.sprite.setTexture(this.buildingBaseTexture(b.kind, b.dir));
    }
    this.audio.playCommand();
    void this.saveNow(true);
    this.emitSnapshot();
  }

  startBuildMode(kind: BuildingKind): void {
    const def = BUILDINGS[kind];
    if (def.requiresWorkbench && !this.hasWorkbenchBuilt() && !this.devMode) {
      this.callbacks.onToast('Build a Workbench first');
      return;
    }
    if (!this.canAfford(def.costs)) {
      this.callbacks.onToast(`Need more resources for ${def.name}`);
      return;
    }
    this.cancelCommand();
    this.buildModeKind = kind;
    this.buildGhostSprite.setTexture(this.buildingBaseTexture(kind, this.buildModeDir));
    this.buildGhostSprite.setOrigin(0, 1).setVisible(true);

    const pTile = this.worldToTile(this.player.x, this.player.y);
    const candidates = [
      [pTile.tx + 1, pTile.ty],
      [pTile.tx - 1, pTile.ty],
      [pTile.tx, pTile.ty + 1],
      [pTile.tx, pTile.ty - 1],
    ];
    let pick = { tx: pTile.tx + 1, ty: pTile.ty };
    for (const [cx, cy] of candidates) {
      if (this.canPlaceBuilding(kind, cx, cy)) {
        pick = { tx: cx, ty: cy };
        break;
      }
    }
    this.updateBuildPreview(pick.tx, pick.ty);
    this.emitSnapshot();
  }

  cancelBuildMode(): void {
    this.buildModeKind = null;
    this.buildPreviewTile = null;
    this.buildPreviewValid = false;
    this.buildGhostSprite?.setVisible(false);
    this.buildGhostBox?.clear();
    this.emitSnapshot();
  }

  private updateBuildPreview(tx: number, ty: number): void {
    if (!this.buildModeKind) return;
    const def = BUILDINGS[this.buildModeKind];
    this.buildPreviewTile = { tx, ty };
    this.buildPreviewValid = this.canPlaceBuilding(this.buildModeKind, tx, ty);

    this.buildGhostSprite
      .setPosition(
        tx * TILE_SIZE,
        (ty + def.height) * TILE_SIZE + (def.kind === 'wood_path' || isBeltKind(def.kind) ? 0 : 2)
      )
      .setTint(this.buildPreviewValid ? 0xffffff : 0xd97366)
      .setVisible(true);

    this.buildGhostBox.clear();
    this.buildGhostBox.lineStyle(2, this.buildPreviewValid ? 0x7bc988 : 0xd9665b, 0.92);
    this.buildGhostBox.fillStyle(this.buildPreviewValid ? 0x7bc988 : 0xd9665b, 0.16);
    this.buildGhostBox.fillRect(tx * TILE_SIZE, ty * TILE_SIZE, def.width * TILE_SIZE, def.height * TILE_SIZE);
    this.buildGhostBox.strokeRect(
      tx * TILE_SIZE + 1,
      ty * TILE_SIZE + 1,
      def.width * TILE_SIZE - 2,
      def.height * TILE_SIZE - 2
    );
  }

  private findAdjacentExtractNode(kind: BuildingKind, tx: number, ty: number): ResourceNode | null {
    const allowed = kind === 'auto_miner' ? MINER_NODES : HARVESTER_NODES;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const n = this.findNodeAtTile(tx + dx, ty + dy);
        if (n && allowed.has(n.kind)) {
          return n;
        }
      }
    }
    return null;
  }

  private isWaterAdjacent(tx: number, ty: number): boolean {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const tile = this.getTile(tx + dx, ty + dy);
        if (tile && (tile.terrain === 'water_shallow' || tile.terrain === 'water_deep' || tile.terrain === 'cave_water')) {
          return true;
        }
      }
    }
    return false;
  }

  canPlaceBuilding(kind: BuildingKind, tx: number, ty: number): boolean {
    const def = BUILDINGS[kind];
    const pTile = this.worldToTile(this.player.x, this.player.y);

    for (let dy = 0; dy < def.height; dy++) {
      for (let dx = 0; dx < def.width; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        if (!isCaveCoord(x, y) && !isInsideSurfaceBounds(x, y)) return false;
        if (this.getFogStateAtTile(x, y) === 0) return false;
        const tile = this.getTile(x, y);
        if (!tile) return false;
        const isBridgeTile =
          kind === 'wood_path' &&
          (tile.terrain === 'water_shallow' || tile.terrain === 'water_deep' || tile.terrain === 'cave_water');
        if (!tile.walkable && !isBridgeTile) return false;
        if (this.findLandmarkAtTile(x, y)) return false;
        if (this.findBuildingAtTile(x, y)) return false;
        const node = this.findNodeAtTile(x, y);
        if (node && node.charges > 0) return false;
        if (def.solid && x === pTile.tx && y === pTile.ty) return false;
      }
    }

    if (def.requiresWaterAdjacent && !this.isWaterAdjacent(tx, ty)) return false;
    if (kind === 'auto_miner' && !this.findAdjacentExtractNode('auto_miner', tx, ty)) return false;
    if (kind === 'auto_harvester' && !this.findAdjacentExtractNode('auto_harvester', tx, ty)) return false;

    return true;
  }

  confirmBuildPlacement(): boolean {
    if (!this.buildModeKind || !this.buildPreviewTile) return false;
    const kind = this.buildModeKind;
    const def = BUILDINGS[kind];
    const { tx, ty } = this.buildPreviewTile;

    if (!this.canPlaceBuilding(kind, tx, ty)) {
      const hint = def.requiresWaterAdjacent
        ? 'Must be placed next to the stream'
        : kind === 'auto_miner'
          ? 'Place next to stone, clay, sand, or ore'
          : kind === 'auto_harvester'
            ? 'Place next to trees, berries, herbs, or reeds'
            : 'Blocked — choose open ground';
      this.callbacks.onToast(hint);
      return false;
    }
    if (!this.consumeCosts(def.costs)) {
      this.callbacks.onToast(`Not enough materials for ${def.name}`);
      return false;
    }

    let extractResourceId: ResourceId | undefined;
    let extractDuration: number | undefined;
    if (kind === 'auto_miner' || kind === 'auto_harvester') {
      const targetNode = this.findAdjacentExtractNode(kind, tx, ty);
      if (targetNode) {
        extractResourceId = NODE_DEFS[targetNode.kind].resourceId;
        extractDuration = kind === 'auto_miner' ? 4.5 : 5.5;
      }
    }

    const placed: PlacedBuilding = {
      id: `b-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      kind,
      tx,
      ty,
      width: def.width,
      height: def.height,
      builtAt: this.gameSeconds,
      dir: def.rotatable ? this.buildModeDir : undefined,
      storage: def.storageSlots ? [] : undefined,
      processing: null,
      beltItems: isBeltKind(kind) ? [] : undefined,
      extractResourceId,
      extractElapsed: extractResourceId || kind === 'quarry' || kind === 'greenhouse' || kind === 'water_pump' ? 0 : undefined,
      extractDuration: kind === 'quarry' ? 4.0 : kind === 'greenhouse' ? 5.0 : kind === 'water_pump' ? 3.5 : extractDuration,
      buffer: isExtractorKind(kind) ? [] : undefined,
      fuelSec: kind === 'generator' ? 0 : undefined,
      inserterCooldown: kind === 'inserter' ? 0 : undefined,
      inserterSwing: kind === 'inserter' ? 0 : undefined,
      cropId: kind === 'greenhouse' ? 'berries' : undefined,
      droneStatus: kind === 'drone_pad' ? 'Standby' : undefined,
      filterResourceId: kind === 'sorter' ? 'iron' : undefined,
      sorterToggle: kind === 'sorter' ? false : undefined,
    };

    this.buildings.push(placed);
    this.createBuildingRender(placed);
    this.powerCache = this.computePowerStats();
    this.audio.playBuild();
    this.spawnFloatingText(
      tx * TILE_SIZE + (def.width * TILE_SIZE) / 2,
      ty * TILE_SIZE - 8,
      `Built ${def.name}`,
      '#e6bc74'
    );
    this.updateFogAroundPlayer();
    void this.saveNow(true);

    // Stay in placement mode for continuous trails & conveyor lines
    if ((kind === 'wood_path' || isBeltKind(kind)) && this.canAfford(def.costs)) {
      const v = DIR_VEC[this.buildModeDir];
      const nextTx = isBeltKind(kind) ? tx + v.dx : tx;
      const nextTy = isBeltKind(kind) ? ty + v.dy : ty;
      this.updateBuildPreview(nextTx, nextTy);
      this.emitSnapshot();
    } else {
      this.cancelBuildMode();
    }
    return true;
  }

  demolishBuilding(buildingId: string): void {
    const idx = this.buildings.findIndex((b) => b.id === buildingId);
    if (idx === -1) return;
    const b = this.buildings[idx];
    const def = BUILDINGS[b.kind];

    for (const c of def.costs) this.inventory.add(c.id, c.qty);
    if (b.storage) {
      for (const s of b.storage) this.inventory.add(s.resourceId, s.quantity);
    }
    if (b.processing?.readyOutputs) {
      for (const o of b.processing.readyOutputs) this.inventory.add(o.id, o.qty);
    }
    if (b.buffer) {
      for (const bf of b.buffer) this.inventory.add(bf.id, bf.qty);
    }
    if (b.beltItems) {
      for (const it of b.beltItems) this.inventory.add(it.resourceId, 1);
    }

    const render = this.buildingRenders.get(b.id);
    if (render) {
      this.destroyBuildingRender(render);
      this.buildingRenders.delete(b.id);
    }
    const drone = this.drones.get(b.id);
    if (drone) {
      drone.sprite.destroy();
      drone.shadow.destroy();
      drone.cargoSprite.destroy();
      this.drones.delete(b.id);
    }
    this.buildings.splice(idx, 1);
    if (this.player.targetBuildingId === buildingId) {
      this.player.targetBuildingId = null;
    }
    this.powerCache = this.computePowerStats();
    this.updateFogAroundPlayer();
    this.callbacks.onToast(`Removed ${def.name} (materials returned)`);
    void this.saveNow(true);
    this.emitSnapshot();
  }

  private buildingBaseTexture(kind: BuildingKind, dir: Direction4 = 'right'): string {
    if (kind === 'campfire') return 'bldg_campfire_0';
    if (kind === 'furnace') return 'bldg_furnace_idle';
    if (kind === 'electric_furnace') return 'bldg_electric_furnace_idle';
    if (kind === 'sawmill') return 'bldg_sawmill_0';
    if (kind === 'assembler') return 'bldg_assembler_idle';
    if (kind === 'conveyor') return `bldg_conveyor_${dir}_0`;
    if (kind === 'fast_conveyor') return `bldg_fast_conveyor_${dir}_0`;
    if (kind === 'inserter') return `bldg_inserter_${dir}_0`;
    if (kind === 'auto_miner') return 'bldg_auto_miner_0';
    if (kind === 'auto_harvester') return 'bldg_auto_harvester_0';
    if (kind === 'water_wheel') return 'bldg_water_wheel_0';
    if (kind === 'wind_turbine') return 'bldg_wind_turbine_0';
    if (kind === 'beacon') return 'bldg_beacon_idle';
    if (kind === 'quarry') return 'bldg_quarry_idle';
    if (kind === 'battery_bank') return 'bldg_battery_bank_0';
    if (kind === 'summit_relay') return 'bldg_summit_relay_idle';
    if (kind === 'drone_pad') return 'bldg_drone_pad_idle';
    if (kind === 'greenhouse') return 'bldg_greenhouse_idle';
    if (kind === 'trading_post') return 'bldg_trading_post';
    if (kind === 'water_pump') return 'bldg_water_pump_idle';
    if (kind === 'sorter') return `bldg_sorter_${dir}_0`;
    if (kind === 'generator') return 'bldg_generator_idle';
    return `bldg_${kind}`;
  }

  private createBuildingRender(b: PlacedBuilding): void {
    const def = BUILDINGS[b.kind];
    const isFlat = b.kind === 'wood_path' || isBeltKind(b.kind);
    const depth =
      b.kind === 'wood_path'
        ? this.DEPTH_PATH
        : isBeltKind(b.kind)
          ? this.DEPTH_BELT
          : this.worldDepth((b.ty + b.height) * TILE_SIZE);

    const sprite = this.add
      .image(
        b.tx * TILE_SIZE,
        (b.ty + b.height) * TILE_SIZE + (isFlat ? 0 : 2),
        this.buildingBaseTexture(b.kind, b.dir ?? 'right')
      )
      .setOrigin(0, 1)
      .setDepth(depth);

    const cx = b.tx * TILE_SIZE + (def.width * TILE_SIZE) / 2;
    const cy = b.ty * TILE_SIZE - 6;
    const readyGlow = this.add
      .rectangle(cx, cy, 12, 12, 0xe6bc74, 0.28)
      .setDepth(this.DEPTH_FX - 1)
      .setVisible(false);
    const readyBadge = this.add
      .rectangle(cx, cy, 6, 6, 0xffe296, 1)
      .setStrokeStyle(1, 0x1a150b, 1)
      .setDepth(this.DEPTH_FX)
      .setVisible(false);
    const noPowerBadge = this.add
      .rectangle(cx, cy - 2, 7, 7, 0xd9665b, 1)
      .setStrokeStyle(1, 0x1a0f0e, 1)
      .setDepth(this.DEPTH_FX)
      .setVisible(false);

    this.buildingRenders.set(b.id, {
      sprite,
      readyBadge,
      readyGlow,
      noPowerBadge,
      smokeTimer: Math.random(),
      beltSprites: new Map(),
    });
  }

  private destroyBuildingRender(br: BuildingRender): void {
    br.sprite.destroy();
    br.readyBadge.destroy();
    br.readyGlow.destroy();
    br.noPowerBadge.destroy();
    br.beltSprites.forEach((s) => s.destroy());
    br.beltSprites.clear();
  }

  // ---- AUTOMATION HANDOFFS ----

  private canAcceptOnBelt(belt: PlacedBuilding): boolean {
    const items = belt.beltItems ?? [];
    if (items.length >= 2) return false;
    return !items.some((it) => it.progress < 0.42);
  }

  private pushOntoBelt(belt: PlacedBuilding, resourceId: ResourceId, progress = 0.02): boolean {
    if (!belt.beltItems) belt.beltItems = [];
    if (!this.canAcceptOnBelt(belt)) return false;
    belt.beltItems.push({ id: `i${this.itemSeq++}`, resourceId, progress });
    return true;
  }

  private tryAcceptIntoStation(target: PlacedBuilding, resourceId: ResourceId): boolean {
    if (isBeltKind(target.kind)) {
      return this.pushOntoBelt(target, resourceId, 0.02);
    }
    if (target.kind === 'sorter') {
      const dir = target.dir ?? 'right';
      const fVec = DIR_VEC[dir];
      const sideDir: Direction4 = dir === 'right' ? 'down' : dir === 'down' ? 'left' : dir === 'left' ? 'up' : 'right';
      const sVec = DIR_VEC[sideDir];
      const altSideDir: Direction4 = dir === 'right' ? 'up' : dir === 'up' ? 'left' : dir === 'left' ? 'down' : 'right';
      const aVec = DIR_VEC[altSideDir];
      const matches = target.filterResourceId ? resourceId === target.filterResourceId : true;
      const targets = matches
        ? [{ dx: fVec.dx, dy: fVec.dy }]
        : [{ dx: sVec.dx, dy: sVec.dy }, { dx: aVec.dx, dy: aVec.dy }];
      for (const off of targets) {
        const out = this.findBuildingAtTile(target.tx + off.dx, target.ty + off.dy);
        if (out && out.id !== target.id && this.tryAcceptIntoStation(out, resourceId)) {
          target.sorterToggle = !target.sorterToggle;
          return true;
        }
      }
      return false;
    }
    if (isStorageKind(target.kind)) {
      const def = BUILDINGS[target.kind];
      if (!target.storage) target.storage = [];
      const crateInv = new BackpackInventory(def.storageSlots ?? 16, target.storage);
      const res = crateInv.add(resourceId, 1);
      if (res.added > 0) {
        target.storage = crateInv.serialize();
        return true;
      }
      return false;
    }
    if (isSmelterKind(target.kind) || target.kind === 'sawmill' || target.kind === 'assembler') {
      const matchingRecipe = RECIPES.find((r) => {
        if (target.kind === 'sawmill') return r.station === 'sawmill' && r.inputs.length === 1 && r.inputs[0].id === resourceId;
        if (isSmelterKind(target.kind)) return r.station === 'furnace' && r.inputs.length === 1 && r.inputs[0].id === resourceId;
        return (
          r.category === 'material' &&
          (r.station === 'hand' || r.station === 'workbench') &&
          r.inputs.length === 1 &&
          r.inputs[0].id === resourceId
        );
      });
      if (!matchingRecipe) return false;
      const craftSec = matchingRecipe.craftSec ?? 4.5;

      if (!target.buffer) target.buffer = [];
      const staged = target.buffer.find((x) => x.id === resourceId);
      const needed = matchingRecipe.inputs[0].qty;

      if (target.processing && target.processing.queued > 0 && target.processing.recipeId !== matchingRecipe.id) {
        return false;
      }

      if (staged) staged.qty += 1;
      else target.buffer.push({ id: resourceId, qty: 1 });

      const cur = target.buffer.find((x) => x.id === resourceId)!;
      if (cur.qty >= needed) {
        cur.qty -= needed;
        if (cur.qty === 0) {
          target.buffer = target.buffer.filter((x) => x.id !== resourceId);
        }
        if (target.processing) {
          if (target.processing.queued === 0) {
            target.processing.recipeId = matchingRecipe.id;
            target.processing.elapsed = 0;
            target.processing.duration = craftSec;
          }
          target.processing.queued += 1;
        } else {
          target.processing = {
            recipeId: matchingRecipe.id,
            queued: 1,
            elapsed: 0,
            duration: craftSec,
            readyOutputs: [],
          };
        }
      }
      return true;
    }
    if (target.kind === 'generator' && (resourceId === 'charcoal' || resourceId === 'wood')) {
      target.fuelSec = (target.fuelSec ?? 0) + (resourceId === 'charcoal' ? 60 : 28);
      return true;
    }
    return false;
  }

  private tryPushItemFromBuilding(source: PlacedBuilding, resourceId: ResourceId): boolean {
    const candidates: PlacedBuilding[] = [];
    const seen = new Set<string>();
    for (let dx = -1; dx <= source.width; dx++) {
      for (let dy = -1; dy <= source.height; dy++) {
        const inside = dx >= 0 && dx < source.width && dy >= 0 && dy < source.height;
        if (inside) continue;
        // Skip diagonal corners
        const horiz = dy >= 0 && dy < source.height;
        const vert = dx >= 0 && dx < source.width;
        if (!horiz && !vert) continue;
        const nb = this.findBuildingAtTile(source.tx + dx, source.ty + dy);
        if (nb && nb.id !== source.id && !seen.has(nb.id)) {
          seen.add(nb.id);
          candidates.push(nb);
        }
      }
    }
    candidates.sort((a, b) => {
      const rank = (k: BuildingKind) =>
        isBeltKind(k) || k === 'sorter' ? 0 : isStorageKind(k) ? 1 : isSmelterKind(k) || k === 'sawmill' || k === 'assembler' ? 2 : 9;
      return rank(a.kind) - rank(b.kind);
    });
    for (const target of candidates) {
      if (isBeltKind(target.kind) || target.kind === 'sorter' || isStorageKind(target.kind) || isSmelterKind(target.kind) || target.kind === 'sawmill' || target.kind === 'assembler') {
        if (this.tryAcceptIntoStation(target, resourceId)) {
          if (!isBeltKind(target.kind) && target.kind !== 'sorter') this.beltDeliveredCount++;
          return true;
        }
      }
    }
    return false;
  }

  private pullOneFromBuilding(source: PlacedBuilding): ResourceId | null {
    if (isBeltKind(source.kind) && source.beltItems && source.beltItems.length > 0) {
      const item = source.beltItems.shift()!;
      return item.resourceId;
    }
    if (isExtractorKind(source.kind) && source.buffer && source.buffer.length > 0) {
      const entry = source.buffer[0];
      entry.qty -= 1;
      const id = entry.id;
      if (entry.qty <= 0) source.buffer.shift();
      return id;
    }
    if (source.processing && source.processing.readyOutputs.length > 0) {
      const out = source.processing.readyOutputs[0];
      out.qty -= 1;
      const id = out.id;
      if (out.qty <= 0) source.processing.readyOutputs.shift();
      return id;
    }
    if (isStorageKind(source.kind) && source.storage && source.storage.length > 0) {
      const slot = source.storage[0];
      slot.quantity -= 1;
      const id = slot.resourceId;
      if (slot.quantity <= 0) source.storage.shift();
      return id;
    }
    return null;
  }

  // ---- CRAFTING, SMELTING & STORAGE ----

  craftRecipe(recipeId: string): boolean {
    const recipe = getRecipeById(recipeId);
    if (!recipe) return false;
    if (recipe.station === 'workbench' && !this.hasWorkbenchBuilt() && !this.devMode) {
      this.callbacks.onToast('Build a Workbench first');
      return false;
    }

    if (recipe.toolEffect) {
      const { slot, tier } = recipe.toolEffect;
      const cur =
        slot === 'axe'
          ? this.tools.axeTier
          : slot === 'pick'
            ? this.tools.pickTier
            : slot === 'pack'
              ? this.tools.packTier
              : this.tools.vehicleTier ?? 0;
      if (cur >= tier) {
        this.callbacks.onToast('Already crafted');
        return false;
      }
      if (tier > cur + 1) {
        this.callbacks.onToast('Craft the previous tier first');
        return false;
      }
    }

    if (!this.canAfford(recipe.inputs)) {
      this.callbacks.onToast('Missing ingredients');
      return false;
    }

    for (const out of recipe.outputs) {
      if (this.inventory.isFullFor(out.id)) {
        this.callbacks.onToast('Backpack is full');
        return false;
      }
    }

    this.consumeCosts(recipe.inputs);

    if (recipe.toolEffect) {
      const { slot, tier } = recipe.toolEffect;
      if (slot === 'axe') this.tools.axeTier = tier;
      else if (slot === 'pick') this.tools.pickTier = tier;
      else if (slot === 'pack') {
        this.tools.packTier = tier;
        this.inventory.capacity = (PACK_CAPACITIES[tier] ?? 20) + ((this.tools.vehicleTier ?? 0) > 0 ? 12 : 0);
      } else if (slot === 'vehicle') {
        this.tools.vehicleTier = tier;
        this.inventory.capacity = (PACK_CAPACITIES[this.tools.packTier] ?? 20) + 12;
        this.ridingVehicle = true;
        this.playerSprite.setTexture(this.playerTexKey(0));
        this.callbacks.onToast('Trail Rover ready! Press V to mount/dismount (+75% speed, +12 slots)');
      }
    } else {
      for (const out of recipe.outputs) {
        const res = this.inventory.add(out.id, out.qty);
        this.totalGathered[out.id] = (this.totalGathered[out.id] || 0) + res.added;
      }
    }

    this.totalCrafted++;
    this.audio.playCraft();
    this.callbacks.onToast(`Crafted ${recipe.name}`);
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  drinkFieldTonic(): boolean {
    if (!this.devMode) {
      if (this.inventory.count('field_tonic') <= 0) {
        this.callbacks.onToast('No Alpine Tonic in backpack');
        return false;
      }
      this.inventory.remove('field_tonic', 1);
    }
    this.tonicRemainingSec = 60;
    this.audio.playPickup();
    this.spawnFloatingText(this.player.x, this.player.y - 24, '+40% Speed (60s)', '#eb788d');
    this.callbacks.onToast('Alpine Tonic active — +40% speed');
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  fastTravelToCamp(): void {
    this.cancelCommand();
    this.player.x = TILE_SIZE * 0.5;
    this.player.y = TILE_SIZE * 0.5;
    this.cameraTargetFollow = true;
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.audio.playPickup();
    this.updateFogAroundPlayer();
    this.callbacks.onToast('Returned to Starting Valley');
    this.emitSnapshot();
  }

  fastTravelToBeacon(buildingId: string): boolean {
    const b = this.buildings.find((x) => x.id === buildingId && (x.kind === 'beacon' || x.kind === 'summit_relay'));
    if (!b) return false;
    this.cancelCommand();
    const offsets = [[0, b.height], [b.width, 0], [-1, 0], [0, -1], [1, b.height]];
    let tx = b.tx;
    let ty = b.ty + b.height;
    for (const [dx, dy] of offsets) {
      const tile = this.getTile(b.tx + dx, b.ty + dy);
      if (tile?.walkable) {
        tx = b.tx + dx;
        ty = b.ty + dy;
        break;
      }
    }
    this.player.x = (tx + 0.5) * TILE_SIZE;
    this.player.y = (ty + 0.5) * TILE_SIZE;
    this.cameraTargetFollow = true;
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.audio.playPickup();
    this.updateFogAroundPlayer();
    const label = b.kind === 'summit_relay' ? 'Summit Relay' : 'Radio Beacon';
    this.spawnFloatingText(this.player.x, this.player.y - 24, 'Signal Jump', '#f2c977');
    this.callbacks.onToast(`Fast traveled to ${label}`);
    this.emitSnapshot();
    return true;
  }

  queueProcessing(buildingId: string, recipeId: string, count: number): boolean {
    const b = this.buildings.find((x) => x.id === buildingId);
    const recipe = getRecipeById(recipeId);
    if (!b || !recipe) return false;
    const isAllowed =
      (b.kind === 'sawmill' && recipe.station === 'sawmill') ||
      (isSmelterKind(b.kind) && recipe.station === 'furnace') ||
      (b.kind === 'assembler' && recipe.category === 'material' && (recipe.station === 'hand' || recipe.station === 'workbench'));
    if (!isAllowed) return false;
    const craftSec = recipe.craftSec ?? 4.5;

    if (b.processing && b.processing.queued > 0 && b.processing.recipeId !== recipeId) {
      this.callbacks.onToast('Finish or wait for current batch');
      return false;
    }

    let queuedAdded = 0;
    for (let i = 0; i < count; i++) {
      if (!this.consumeCosts(recipe.inputs)) break;
      queuedAdded++;
    }
    if (queuedAdded === 0) {
      this.callbacks.onToast('Missing input materials');
      return false;
    }

    if (b.processing) {
      if (b.processing.queued === 0) {
        b.processing.recipeId = recipeId;
        b.processing.elapsed = 0;
        b.processing.duration = craftSec;
      }
      b.processing.queued += queuedAdded;
    } else {
      b.processing = {
        recipeId,
        queued: queuedAdded,
        elapsed: 0,
        duration: craftSec,
        readyOutputs: [],
      };
    }

    this.audio.playCommand();
    this.callbacks.onToast(`Queued ${queuedAdded}× ${recipe.name}`);
    this.updateFogAroundPlayer();
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  collectProcessingOutputs(buildingId: string): number {
    const b = this.buildings.find((x) => x.id === buildingId);
    if (!b) return 0;
    let totalCollected = 0;

    if (b.processing && b.processing.readyOutputs.length > 0) {
      const remaining: ResourceAmount[] = [];
      for (const out of b.processing.readyOutputs) {
        const res = this.inventory.add(out.id, out.qty);
        if (res.added > 0) {
          totalCollected += res.added;
          this.totalGathered[out.id] = (this.totalGathered[out.id] || 0) + res.added;
          this.spawnFloatingText(
            b.tx * TILE_SIZE + (b.width * TILE_SIZE) / 2,
            b.ty * TILE_SIZE - 12,
            `+${res.added} ${RESOURCES[out.id].name}`,
            RESOURCES[out.id].color
          );
        }
        if (res.leftover > 0) remaining.push({ id: out.id, qty: res.leftover });
      }
      b.processing.readyOutputs = remaining;
      if (b.processing.queued === 0 && b.processing.readyOutputs.length === 0) b.processing = null;
    }

    if (b.buffer && b.buffer.length > 0 && isExtractorKind(b.kind)) {
      const remaining: ResourceAmount[] = [];
      for (const out of b.buffer) {
        const res = this.inventory.add(out.id, out.qty);
        if (res.added > 0) {
          totalCollected += res.added;
          this.totalGathered[out.id] = (this.totalGathered[out.id] || 0) + res.added;
          this.spawnFloatingText(
            b.tx * TILE_SIZE + 16,
            b.ty * TILE_SIZE - 12,
            `+${res.added} ${RESOURCES[out.id].name}`,
            RESOURCES[out.id].color
          );
        }
        if (res.leftover > 0) remaining.push({ id: out.id, qty: res.leftover });
      }
      b.buffer = remaining;
    }

    if (totalCollected > 0) {
      this.audio.playPickup();
      void this.saveNow(true);
      this.emitSnapshot();
    }
    return totalCollected;
  }

  depositToCrate(buildingId: string, resourceId: ResourceId, qty: number): boolean {
    const b = this.buildings.find((x) => x.id === buildingId);
    const def = b ? BUILDINGS[b.kind] : null;
    if (!b || !def?.storageSlots) return false;
    if (!b.storage) b.storage = [];

    const move = Math.min(this.inventory.count(resourceId), qty);
    if (move <= 0) return false;

    const crateInv = new BackpackInventory(def.storageSlots, b.storage);
    const res = crateInv.add(resourceId, move);
    if (res.added === 0) {
      this.callbacks.onToast('Storage crate is full');
      return false;
    }
    this.inventory.remove(resourceId, res.added);
    b.storage = crateInv.serialize();
    this.audio.playPickup();
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  depositMatchingToCrate(buildingId: string): number {
    const b = this.buildings.find((x) => x.id === buildingId);
    const def = b ? BUILDINGS[b.kind] : null;
    if (!b || !def?.storageSlots) return 0;
    if (!b.storage || b.storage.length === 0) return 0;
    const storedTypes = new Set<ResourceId>(b.storage.map((s) => s.resourceId));
    const crateInv = new BackpackInventory(def.storageSlots, b.storage);
    let moved = 0;
    for (const id of storedTypes) {
      const have = this.inventory.count(id);
      if (have <= 0) continue;
      const res = crateInv.add(id, have);
      if (res.added > 0) {
        this.inventory.remove(id, res.added);
        moved += res.added;
      }
    }
    if (moved > 0) {
      b.storage = crateInv.serialize();
      this.audio.playPickup();
      this.callbacks.onToast(`Deposited ${moved} matching item${moved === 1 ? '' : 's'}`);
      void this.saveNow(true);
      this.emitSnapshot();
    } else {
      this.callbacks.onToast('No matching items to deposit');
    }
    return moved;
  }

  setGreenhouseCrop(buildingId: string, cropId: ResourceId): boolean {
    const b = this.buildings.find((x) => x.id === buildingId && x.kind === 'greenhouse');
    const crop = GREENHOUSE_CROPS.find((c) => c.id === cropId);
    if (!b || !crop) return false;
    b.cropId = crop.id;
    b.extractDuration = crop.growSec;
    b.extractElapsed = 0;
    this.audio.playCommand();
    this.callbacks.onToast(`Greenhouse set to ${RESOURCES[crop.id].name}`);
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  sellResource(resourceId: ResourceId, qty: number): boolean {
    const unit = SELL_PRICE_MAP[resourceId] ?? 0;
    if (unit <= 0) return false;
    const have = this.inventory.count(resourceId);
    const amount = Math.min(have, qty);
    if (amount <= 0) return false;
    this.inventory.remove(resourceId, amount);
    const earned = unit * amount;
    this.credits += earned;
    this.audio.playPickup();
    this.spawnFloatingText(this.player.x, this.player.y - 24, `+${earned} Cr`, '#f2c977');
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  buyMarketItem(resourceId: ResourceId): boolean {
    const entry = TRADE_MARKET.find((m) => m.id === resourceId);
    if (!entry || !entry.buyPrice || !entry.buyQty) return false;
    if (!this.devMode && this.credits < entry.buyPrice) {
      this.callbacks.onToast(`Need ${entry.buyPrice} Credits`);
      return false;
    }
    const res = this.inventory.add(entry.id, entry.buyQty);
    if (res.added === 0) {
      this.callbacks.onToast('Backpack is full');
      return false;
    }
    if (!this.devMode) {
      const cost = Math.round((entry.buyPrice * res.added) / entry.buyQty);
      this.credits = Math.max(0, this.credits - cost);
    }
    this.totalGathered[entry.id] = (this.totalGathered[entry.id] || 0) + res.added;
    this.audio.playPickup();
    this.spawnFloatingText(this.player.x, this.player.y - 24, `+${res.added} ${RESOURCES[entry.id].name}`, '#9be0ad');
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  fulfillTradeContract(contractId: string): boolean {
    const idx = this.tradeContracts.findIndex((c) => c.id === contractId);
    if (idx === -1) return false;
    const ct = this.tradeContracts[idx];
    if (!this.devMode) {
      if (this.inventory.count(ct.resourceId) < ct.qty) {
        this.callbacks.onToast(`Need ${ct.qty}× ${RESOURCES[ct.resourceId].name}`);
        return false;
      }
      this.inventory.remove(ct.resourceId, ct.qty);
    }
    this.credits += ct.rewardCredits;
    this.contractsCompleted += 1;
    const exclude = this.tradeContracts.map((c) => c.resourceId);
    const [replacement] = generateTradeContracts(1, exclude);
    this.tradeContracts.splice(idx, 1, replacement);
    this.audio.playCraft();
    this.spawnFloatingText(this.player.x, this.player.y - 28, `Order Complete! +${ct.rewardCredits} Cr`, '#fff3a1');
    this.callbacks.onToast(`Contract fulfilled (+${ct.rewardCredits} Credits)`);
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  refreshTradeContracts(): void {
    this.tradeContracts = generateTradeContracts(3);
    this.audio.playCommand();
    this.callbacks.onToast('Trade contracts updated');
    void this.saveNow(true);
    this.emitSnapshot();
  }

  private playerTexKey(frame: number): string {
    if (this.ridingVehicle && (this.tools.vehicleTier ?? 0) > 0 && frame < 2) {
      return `rover_${this.player.facing}_${frame}`;
    }
    return `player_${this.player.facing}_${frame}`;
  }

  toggleVehicle(): boolean {
    if ((this.tools.vehicleTier ?? 0) <= 0) {
      this.callbacks.onToast('Craft the Trail Rover at a Workbench first');
      return false;
    }
    this.ridingVehicle = !this.ridingVehicle;
    this.playerSprite.setTexture(this.playerTexKey(0));
    this.audio.playCommand();
    this.callbacks.onToast(this.ridingVehicle ? 'Mounted Trail Rover (+75% speed)' : 'On foot');
    void this.saveNow(true);
    this.emitSnapshot();
    return this.ridingVehicle;
  }

  setSorterFilter(buildingId: string, resourceId: ResourceId | null): void {
    const b = this.buildings.find((x) => x.id === buildingId && x.kind === 'sorter');
    if (!b) return;
    b.filterResourceId = resourceId;
    this.audio.playCommand();
    this.callbacks.onToast(
      resourceId ? `Sorter sends ${RESOURCES[resourceId].name} forward` : 'Sorter passes all items forward'
    );
    void this.saveNow(true);
    this.emitSnapshot();
  }

  enterCaveFromLandmark(landmark: Landmark): void {
    this.cancelCommand();
    this.caveReturnTile = { tx: landmark.tx + 1, ty: landmark.ty + landmark.height };
    this.player.x = (CAVE_CENTER_TX + 0.5) * TILE_SIZE;
    this.player.y = (CAVE_CENTER_TY + 1.5) * TILE_SIZE;
    this.player.facing = 'down';
    this.ensureChunksAround(CAVE_CENTER_TX, CAVE_CENTER_TY);
    this.cameraTargetFollow = true;
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.flash(280, 18, 16, 26);
    this.discoveredBiomes.add('caves');
    this.audio.playDiscover();
    this.updateFogAroundPlayer();
    this.recountExploredTiles();
    this.callbacks.onToast('Entered Underground Caves');
    void this.saveNow(true);
    this.emitSnapshot();
  }

  exitCaveToSurface(): void {
    this.cancelCommand();
    const ret = this.caveReturnTile ?? { tx: -9, ty: -6 };
    this.player.x = (ret.tx + 0.5) * TILE_SIZE;
    this.player.y = (ret.ty + 0.5) * TILE_SIZE;
    this.player.facing = 'down';
    this.ensureChunksAround(ret.tx, ret.ty);
    this.cameraTargetFollow = true;
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameras.main.flash(280, 232, 240, 236);
    this.audio.playCommand();
    this.updateFogAroundPlayer();
    this.callbacks.onToast('Returned to the surface');
    void this.saveNow(true);
    this.emitSnapshot();
  }

  jumpToBuilding(buildingId: string): boolean {
    const b = this.buildings.find((x) => x.id === buildingId);
    if (!b) return false;
    this.cameraTargetFollow = false;
    this.player.targetBuildingId = b.id;
    this.selectedLandmark = null;
    this.virtualWaterNode = null;
    const cx = b.tx * TILE_SIZE + (b.width * TILE_SIZE) / 2;
    const cy = b.ty * TILE_SIZE + (b.height * TILE_SIZE) / 2;
    this.ensureChunksAround(b.tx, b.ty);
    this.cameras.main.centerOn(cx, cy);
    this.spawnMoveMarker(cx, cy, 0xe6bc74);
    this.audio.playCommand();
    this.emitSnapshot();
    return true;
  }

  getBuildingStatusText(b: PlacedBuilding): { label: string; tone: 'ok' | 'warn' | 'idle' } {
    const needsPwr = Boolean(BUILDINGS[b.kind].powerConsumeKw);
    const powered = !needsPwr || this.powerCache.efficiency > 0;
    if (needsPwr && !powered) return { label: 'No Power', tone: 'warn' };
    if (b.kind === 'generator') return (b.fuelSec ?? 0) > 0 ? { label: `${Math.ceil(b.fuelSec ?? 0)}s Fuel`, tone: 'ok' } : { label: 'No Fuel', tone: 'warn' };
    if (b.kind === 'water_wheel' || b.kind === 'solar_panel' || b.kind === 'wind_turbine') return { label: 'Generating', tone: 'ok' };
    if (b.kind === 'battery_bank') {
      const pct = this.powerCache.batteryCapacityKwh > 0 ? Math.round((this.storedEnergyKwh / this.powerCache.batteryCapacityKwh) * 100) : 0;
      return { label: `${pct}% Charged`, tone: pct > 10 ? 'ok' : 'warn' };
    }
    if (b.kind === 'drone_pad') return { label: b.droneStatus || 'Standby', tone: powered ? 'ok' : 'warn' };
    if (b.kind === 'quarry' || b.kind === 'auto_miner' || b.kind === 'auto_harvester' || b.kind === 'greenhouse' || b.kind === 'water_pump') {
      const buf = (b.buffer ?? []).reduce((a, x) => a + x.qty, 0);
      return buf >= 20 ? { label: 'Buffer Full', tone: 'warn' } : { label: 'Producing', tone: 'ok' };
    }
    if (b.processing && b.processing.queued > 0) return { label: `Working (${b.processing.queued})`, tone: 'ok' };
    if (isStorageKind(b.kind)) {
      const cap = BUILDINGS[b.kind].storageSlots ?? 16;
      const used = b.storage?.length ?? 0;
      return used >= cap ? { label: 'Full', tone: 'warn' } : { label: `${used}/${cap} Slots`, tone: 'idle' };
    }
    return { label: 'Idle', tone: 'idle' };
  }

  withdrawFromCrate(buildingId: string, resourceId: ResourceId, qty: number): boolean {
    const b = this.buildings.find((x) => x.id === buildingId);
    const def = b ? BUILDINGS[b.kind] : null;
    if (!b || !def?.storageSlots || !b.storage) return false;

    const crateInv = new BackpackInventory(def.storageSlots, b.storage);
    const move = Math.min(crateInv.count(resourceId), qty);
    if (move <= 0) return false;

    const res = this.inventory.add(resourceId, move);
    if (res.added === 0) {
      this.callbacks.onToast('Backpack is full');
      return false;
    }
    crateInv.remove(resourceId, res.added);
    b.storage = crateInv.serialize();
    this.audio.playPickup();
    void this.saveNow(true);
    this.emitSnapshot();
    return true;
  }

  openSelectedStation(): void {
    const b = this.buildings.find((x) => x.id === this.player.targetBuildingId);
    if (!b) return;
    if (b.kind === 'campfire') {
      void this.saveNow(false);
      this.spawnFloatingText(b.tx * TILE_SIZE + 16, b.ty * TILE_SIZE - 8, 'Rested & Saved', '#f2c977');
      return;
    }
    this.callbacks.onOpenStation?.(b);
  }

  private drawHoverTile(tx: number, ty: number): void {
    this.hoverBox.clear();
    if (this.getFogStateAtTile(tx, ty) === 0) return;
    const node = this.findNodeAtTile(tx, ty);
    const bldg = this.findBuildingAtTile(tx, ty);
    const tile = this.getTile(tx, ty);
    const isWater = tile && (tile.terrain === 'water_shallow' || tile.terrain === 'water_deep');
    const highlight = Boolean(node || isWater || (bldg && bldg.kind !== 'wood_path'));
    this.hoverBox.lineStyle(1.5, highlight ? 0xe6bc74 : 0xf0ebe0, highlight ? 0.72 : 0.35);
    this.hoverBox.strokeRect(tx * TILE_SIZE + 1, ty * TILE_SIZE + 1, TILE_SIZE - 2, TILE_SIZE - 2);
  }

  private handleWorldTap(wx: number, wy: number): void {
    const { tx, ty } = this.worldToTile(wx, wy);
    const fogState = this.getFogStateAtTile(tx, ty);
    const pTile = this.worldToTile(this.player.x, this.player.y);

    const bldg = this.findBuildingAtTile(tx, ty);
    if (bldg && bldg.kind !== 'wood_path' && fogState > 0) {
      this.selectedLandmark = null;
      this.virtualWaterNode = null;
      this.player.targetLandmarkId = null;
      this.player.targetNodeId = null;
      this.player.targetBuildingId = bldg.id;
      this.stopGathering();
      this.audio.playCommand();
      this.spawnMoveMarker(
        bldg.tx * TILE_SIZE + (bldg.width * TILE_SIZE) / 2,
        bldg.ty * TILE_SIZE + (bldg.height * TILE_SIZE) / 2,
        0xe6bc74
      );
      const close = Math.abs(pTile.tx - bldg.tx) <= 2 && Math.abs(pTile.ty - bldg.ty) <= 2;
      if (close && ((bldg.processing && bldg.processing.readyOutputs.length > 0) || (bldg.buffer && bldg.buffer.length > 0 && isExtractorKind(bldg.kind)))) {
        this.collectProcessingOutputs(bldg.id);
      }
      this.emitSnapshot();
      return;
    }

    const lm = this.findLandmarkAtTile(tx, ty);
    if (lm && fogState > 0) {
      const nearLm = Math.abs(pTile.tx - (lm.tx + Math.floor(lm.width / 2))) <= 3 &&
        Math.abs(pTile.ty - (lm.ty + lm.height)) <= 3;
      if (nearLm && lm.kind === 'cave_entrance') {
        this.enterCaveFromLandmark(lm);
        return;
      }
      if (nearLm && lm.kind === 'cave_exit') {
        this.exitCaveToSurface();
        return;
      }
      this.selectedLandmark = lm;
      this.player.targetLandmarkId = lm.id;
      this.player.targetNodeId = null;
      this.player.targetBuildingId = null;
      this.virtualWaterNode = null;
      this.stopGathering();
      this.commandMoveTo(lm.tx + Math.floor(lm.width / 2), lm.ty + lm.height, false);
      this.audio.playCommand();
      this.emitSnapshot();
      return;
    }

    let node = this.findNodeAtTile(tx, ty);
    if (!node && fogState > 0) {
      const below = this.findNodeAtTile(tx, ty + 1);
      if (below && below.kind === 'pine_tree' && below.charges > 0) node = below;
    }

    if (node && fogState > 0) {
      this.selectedLandmark = null;
      this.virtualWaterNode = null;
      this.player.targetLandmarkId = null;
      this.player.targetBuildingId = null;
      this.player.targetNodeId = node.id;
      this.stopGathering();
      this.spawnMoveMarker(node.tx * TILE_SIZE + TILE_SIZE / 2, node.ty * TILE_SIZE + TILE_SIZE / 2, 0xe6bc74);
      this.audio.playCommand();

      if (node.charges > 0) {
        const canReachNow = this.canReachAdjacent(pTile.tx, pTile.ty, node.tx, node.ty);
        if (canReachNow) {
          this.player.path = [];
          this.startGatheringNode(node);
        } else {
          this.player.path = findPath(
            pTile.tx,
            pTile.ty,
            node.tx,
            node.ty,
            (x, y) => this.isTileWalkable(x, y),
            { stopAdjacent: NODE_DEFS[node.kind].solid }
          );
          this.player.state = this.player.path.length > 0 ? 'walking' : 'idle';
          if (this.player.path.length > 0) {
            this.cameraTargetFollow = true;
          } else {
            this.callbacks.onToast('Blocked or across river — build a Plank Path bridge');
          }
        }
      }
      this.emitSnapshot();
      return;
    }

    const tile = this.getTile(tx, ty);
    if (tile && fogState > 0 && (tile.terrain === 'water_shallow' || tile.terrain === 'water_deep')) {
      this.selectedLandmark = null;
      this.player.targetLandmarkId = null;
      this.player.targetBuildingId = null;
      const waterNode: ResourceNode = {
        id: `water-${tx}-${ty}`,
        kind: 'water_edge',
        tx,
        ty,
        charges: 999,
        maxCharges: 999,
        depletedAt: null,
        variant: 0,
      };
      this.virtualWaterNode = waterNode;
      this.player.targetNodeId = waterNode.id;
      this.stopGathering();
      this.spawnMoveMarker(tx * TILE_SIZE + TILE_SIZE / 2, ty * TILE_SIZE + TILE_SIZE / 2, 0x7db2cc);
      this.audio.playCommand();

      const isAdjacent = this.canReachAdjacent(pTile.tx, pTile.ty, tx, ty);
      if (isAdjacent) {
        this.player.path = [];
        this.startGatheringNode(waterNode);
      } else {
        this.player.path = findPath(
          pTile.tx,
          pTile.ty,
          tx,
          ty,
          (x, y) => this.isTileWalkable(x, y),
          { stopAdjacent: true }
        );
        this.player.state = this.player.path.length > 0 ? 'walking' : 'idle';
        if (this.player.path.length > 0) {
          this.cameraTargetFollow = true;
        } else {
          this.callbacks.onToast('Walk closer to the shoreline');
        }
      }
      this.emitSnapshot();
      return;
    }

    this.selectedLandmark = null;
    this.virtualWaterNode = null;
    this.player.targetNodeId = null;
    this.player.targetLandmarkId = null;
    this.player.targetBuildingId = null;
    this.stopGathering();
    this.commandMoveTo(tx, ty, true);
    this.audio.playCommand();
    this.emitSnapshot();
  }

  private canReachAdjacent(pTx: number, pTy: number, tTx: number, tTy: number): boolean {
    const dx = pTx - tTx;
    const dy = pTy - tTy;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
    if (dx === 0 || dy === 0) return true;
    // Prevent diagonal gathering across corners blocked by water or cliffs
    return this.isTileWalkable(tTx + dx, tTy) || this.isTileWalkable(tTx, tTy + dy);
  }

  private commandMoveTo(tx: number, ty: number, showMarker: boolean): void {
    const pTile = this.worldToTile(this.player.x, this.player.y);
    const targetWalkable = this.isTileWalkable(tx, ty);
    this.player.path = findPath(
      pTile.tx,
      pTile.ty,
      tx,
      ty,
      (x, y) => this.isTileWalkable(x, y),
      { stopAdjacent: !targetWalkable }
    );
    if (this.player.path.length > 0) {
      this.player.state = 'walking';
      this.cameraTargetFollow = true;
      if (showMarker) {
        const dest = this.player.path[this.player.path.length - 1];
        this.spawnMoveMarker(dest.tx * TILE_SIZE + TILE_SIZE / 2, dest.ty * TILE_SIZE + TILE_SIZE / 2, 0xf0ebe0);
      }
    } else {
      this.player.state = 'idle';
    }
  }

  private spawnMoveMarker(x: number, y: number, color: number): void {
    this.moveMarkerPos = { x, y };
    this.moveMarkerLife = 0.48;
    this.moveMarker.clear();
    this.moveMarker.lineStyle(2, color, 0.9);
    this.moveMarker.strokeCircle(x, y, 8);
  }

  gatherSelected(): void {
    if (this.mode !== 'playing') return;
    const node = this.getActiveTargetNode();
    if (!node || node.charges <= 0) return;
    const pTile = this.worldToTile(this.player.x, this.player.y);
    const isAdjacent = this.canReachAdjacent(pTile.tx, pTile.ty, node.tx, node.ty);
    if (isAdjacent) {
      this.startGatheringNode(node);
    } else {
      this.player.path = findPath(
        pTile.tx,
        pTile.ty,
        node.tx,
        node.ty,
        (x, y) => this.isTileWalkable(x, y),
        { stopAdjacent: NODE_DEFS[node.kind].solid }
      );
      this.player.state = this.player.path.length > 0 ? 'walking' : 'idle';
      if (this.player.path.length > 0) {
        this.cameraTargetFollow = true;
      } else {
        this.callbacks.onToast('Blocked or across river — build a Plank Path bridge');
      }
    }
    this.emitSnapshot();
  }

  cancelCommand(): void {
    this.player.path = [];
    this.player.targetNodeId = null;
    this.player.targetLandmarkId = null;
    this.player.targetBuildingId = null;
    this.virtualWaterNode = null;
    this.selectedLandmark = null;
    this.stopGathering();
    this.player.state = 'idle';
    this.emitSnapshot();
  }

  centerCamera(): void {
    this.cameraTargetFollow = true;
    this.cameras.main.panEffect.reset();
    this.cameras.main.pan(this.player.x, this.player.y, 240, 'Quad.easeOut');
  }

  zoomBy(factor: number): void {
    const cam = this.cameras.main;
    cam.setZoom(Phaser.Math.Clamp(cam.zoom * factor, MIN_ZOOM, MAX_ZOOM));
  }

  toggleMute(): boolean {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.muted);
    savePrefs({ muted: this.audio.muted, volume: this.audio.volume, lastSeed: this.seedString, devMode: this.devMode });
    this.emitSnapshot();
    return this.audio.muted;
  }

  setVolume(val: number): void {
    this.audio.unlock();
    this.audio.setVolume(val);
    savePrefs({ muted: this.audio.muted, volume: this.audio.volume, lastSeed: this.seedString, devMode: this.devMode });
    this.emitSnapshot();
  }

  unlockDevMode(password: string): boolean {
    if (password.trim() !== 'vibe') {
      this.callbacks.onToast('Incorrect Dev Mode password');
      return false;
    }
    this.devMode = true;
    savePrefs({ muted: this.audio.muted, volume: this.audio.volume, lastSeed: this.seedString, devMode: false });
    this.audio.playCommand();
    this.callbacks.onToast('Dev Mode ON — unlimited materials');
    this.emitSnapshot();
    return true;
  }

  disableDevMode(): void {
    this.devMode = false;
    savePrefs({ muted: this.audio.muted, volume: this.audio.volume, lastSeed: this.seedString, devMode: false });
    this.audio.playCommand();
    this.callbacks.onToast('Dev Mode OFF');
    this.emitSnapshot();
  }

  exportSaveObject(): SaveDataV1 {
    return this.buildSaveData();
  }

  async importSaveObject(data: SaveDataV1): Promise<void> {
    this.mode = 'playing';
    this.resetWorldState(data.seed, data);
    this.cameras.main.centerOn(this.player.x, this.player.y);
    this.cameraTargetFollow = true;
    savePrefs({ muted: this.audio.muted, volume: this.audio.volume, lastSeed: data.seed, devMode: false });
    await this.saveNow(true);
    this.callbacks.onToast(`Imported world: ${data.seed}`);
    this.emitSnapshot();
  }

  devStockMaterials(): void {
    if (!this.devMode) return;
    const items: ResourceId[] = [
      'wood', 'stone', 'fiber', 'clay', 'sand', 'resin',
      'copper', 'iron', 'silver', 'quartz', 'crystal', 'gemstone',
      'planks', 'rope', 'brick', 'charcoal',
      'copper_ingot', 'iron_ingot', 'silver_ingot', 'steel_ingot', 'alpine_alloy', 'glass',
      'copper_wire', 'iron_gear', 'circuit', 'battery', 'processor', 'field_tonic',
    ];
    let added = 0;
    for (const id of items) {
      const res = this.inventory.add(id, 20);
      added += res.added;
    }
    this.audio.playPickup();
    this.callbacks.onToast(added > 0 ? `Added ${added} items to pack` : 'Backpack is full');
    void this.saveNow(true);
    this.emitSnapshot();
  }

  private effectiveGatherDuration(kind: ResourceNode['kind']): number {
    const def = NODE_DEFS[kind];
    let mult = 1.0;
    if (def.toolGroup === 'axe') mult = AXE_SPEED_MULT[this.tools.axeTier] ?? 1;
    else if (def.toolGroup === 'pick') mult = PICK_SPEED_MULT[this.tools.pickTier] ?? 1;
    return Math.max(0.32, def.gatherTimeSec / mult);
  }

  private startGatheringNode(node: ResourceNode): void {
    const def = NODE_DEFS[node.kind];
    if (this.inventory.isFullFor(def.resourceId)) {
      this.callbacks.onToast('Backpack is full');
      this.player.state = 'idle';
      return;
    }
    this.player.state = 'gathering';
    this.player.gatherElapsed = 0;
    this.player.gatherDuration = this.effectiveGatherDuration(node.kind);
    this.player.gatherProgress = 0;
    this.faceToward(node.tx * TILE_SIZE + TILE_SIZE / 2, node.ty * TILE_SIZE + TILE_SIZE / 2);
  }

  private stopGathering(): void {
    this.player.gatherElapsed = 0;
    this.player.gatherProgress = 0;
    this.gatherBarBg.setVisible(false);
    this.gatherBarFill.setVisible(false);
    if (this.playerSprite) {
      this.playerSprite.setTexture(this.playerTexKey(0));
    }
  }

  private faceToward(wx: number, wy: number): void {
    const dx = wx - this.player.x;
    const dy = wy - this.player.y;
    if (Math.abs(dx) > Math.abs(dy)) this.player.facing = dx >= 0 ? 'right' : 'left';
    else this.player.facing = dy >= 0 ? 'down' : 'up';
  }

  private updateDrones(dt: number): void {
    const pEff = this.powerCache.efficiency;
    const animFrame = Math.floor(this.swayTimer * 18) % 2;
    const rangePx = 14 * TILE_SIZE;
    const padIds = new Set<string>();

    for (const b of this.buildings) {
      if (b.kind !== 'drone_pad') continue;
      padIds.add(b.id);
      const padCx = (b.tx + b.width / 2) * TILE_SIZE;
      const padCy = (b.ty + b.height / 2) * TILE_SIZE - 8;

      let drone = this.drones.get(b.id);
      if (!drone) {
        const shadow = this.add.ellipse(padCx, padCy + 14, 14, 6, 0x0b120e, 0.34).setDepth(this.DEPTH_FX - 3);
        const cargoSprite = this.add.image(padCx, padCy + 8, 'item_wood').setDisplaySize(10, 10).setDepth(this.DEPTH_FX + 2).setVisible(false);
        const sprite = this.add.image(padCx, padCy, 'drone_unit_0').setDepth(this.DEPTH_FX + 3);
        drone = {
          padId: b.id,
          sprite,
          shadow,
          cargoSprite,
          x: padCx,
          y: padCy,
          state: 'idle',
          sourceId: null,
          destId: null,
          carrying: null,
          waitTimer: 0.4,
        };
        this.drones.set(b.id, drone);
      }

      drone.sprite.setTexture(`drone_unit_${animFrame}`);

      if (pEff <= 0) {
        b.droneStatus = 'No Power';
        drone.shadow.setPosition(drone.x, drone.y + 12);
        drone.sprite.setPosition(drone.x, drone.y);
        drone.cargoSprite.setVisible(Boolean(drone.carrying));
        if (drone.carrying) drone.cargoSprite.setPosition(drone.x, drone.y + 9);
        continue;
      }

      const speed = 175 * pEff;
      const moveToward = (tx: number, ty: number): boolean => {
        const dx = tx - drone!.x;
        const dy = ty - drone!.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= speed * dt + 2) {
          drone!.x = tx;
          drone!.y = ty;
          return true;
        }
        drone!.x += (dx / dist) * speed * dt;
        drone!.y += (dy / dist) * speed * dt;
        return false;
      };

      if (drone.state === 'idle') {
        drone.waitTimer -= dt;
        b.droneStatus = 'Standby';
        if (drone.waitTimer <= 0) {
          drone.waitTimer = 0.65;
          // Find nearest producer with ready output inside range and nearest storage with capacity
          let bestSrc: PlacedBuilding | null = null;
          let bestSrcDist = rangePx;
          for (const cand of this.buildings) {
            if (isStorageKind(cand.kind)) continue;
            const hasBuf = Boolean(cand.buffer && cand.buffer.length > 0);
            const hasProc = Boolean(cand.processing && cand.processing.readyOutputs.length > 0);
            if (!hasBuf && !hasProc) continue;
            const cx = (cand.tx + cand.width / 2) * TILE_SIZE;
            const cy = (cand.ty + cand.height / 2) * TILE_SIZE;
            const d = Math.hypot(cx - padCx, cy - padCy);
            if (d <= bestSrcDist) {
              bestSrcDist = d;
              bestSrc = cand;
            }
          }
          let bestDst: PlacedBuilding | null = null;
          let bestDstDist = rangePx;
          if (bestSrc) {
            for (const cand of this.buildings) {
              if (!isStorageKind(cand.kind)) continue;
              const def = BUILDINGS[cand.kind];
              if (!def.storageSlots) continue;
              const inv = new BackpackInventory(def.storageSlots, cand.storage || []);
              const previewId = bestSrc.buffer?.[0]?.id ?? bestSrc.processing?.readyOutputs[0]?.id;
              if (!previewId || inv.isFullFor(previewId)) continue;
              const cx = (cand.tx + cand.width / 2) * TILE_SIZE;
              const cy = (cand.ty + cand.height / 2) * TILE_SIZE;
              const d = Math.hypot(cx - padCx, cy - padCy);
              if (d <= bestDstDist) {
                bestDstDist = d;
                bestDst = cand;
              }
            }
          }
          if (bestSrc && bestDst) {
            drone.sourceId = bestSrc.id;
            drone.destId = bestDst.id;
            drone.state = 'to_source';
            b.droneStatus = `Inbound to ${BUILDINGS[bestSrc.kind].name}`;
          }
        }
      } else if (drone.state === 'to_source') {
        const src = this.buildings.find((x) => x.id === drone!.sourceId);
        if (!src) {
          drone.state = 'returning';
        } else {
          const sx = (src.tx + src.width / 2) * TILE_SIZE;
          const sy = (src.ty + src.height / 2) * TILE_SIZE - 12;
          b.droneStatus = `Fetching from ${BUILDINGS[src.kind].name}`;
          if (moveToward(sx, sy)) {
            const item = this.pullOneFromBuilding(src);
            if (item) {
              drone.carrying = item;
              drone.cargoSprite.setTexture(`item_${item}`);
              drone.state = 'to_dest';
            } else {
              drone.state = 'returning';
            }
          }
        }
      } else if (drone.state === 'to_dest') {
        const dst = this.buildings.find((x) => x.id === drone!.destId);
        if (!dst || !drone.carrying) {
          if (drone.carrying) this.inventory.add(drone.carrying, 1);
          drone.carrying = null;
          drone.state = 'returning';
        } else {
          const dx = (dst.tx + dst.width / 2) * TILE_SIZE;
          const dy = (dst.ty + dst.height / 2) * TILE_SIZE - 12;
          b.droneStatus = `Delivering ${RESOURCES[drone.carrying].name}`;
          if (moveToward(dx, dy)) {
            const accepted = this.tryAcceptIntoStation(dst, drone.carrying);
            if (accepted) {
              this.beltDeliveredCount++;
              this.spawnFloatingText(dx, dy - 8, `+1 ${RESOURCES[drone.carrying].name}`, '#79d0f2');
            } else {
              this.inventory.add(drone.carrying, 1);
            }
            drone.carrying = null;
            drone.state = 'returning';
          }
        }
      } else if (drone.state === 'returning') {
        b.droneStatus = 'Returning to pad';
        if (moveToward(padCx, padCy)) {
          drone.state = 'idle';
          drone.waitTimer = 0.25;
        }
      }

      const hover = drone.state === 'idle' ? 0 : Math.sin(this.swayTimer * 6) * 2.5;
      drone.shadow.setPosition(drone.x, drone.y + 14);
      drone.sprite.setPosition(drone.x, drone.y + hover);
      if (drone.carrying) {
        drone.cargoSprite.setVisible(true).setPosition(drone.x, drone.y + hover + 9);
      } else {
        drone.cargoSprite.setVisible(false);
      }
    }

    // Remove orphan drones if pad disappeared
    this.drones.forEach((d, id) => {
      if (!padIds.has(id)) {
        d.sprite.destroy();
        d.shadow.destroy();
        d.cargoSprite.destroy();
        this.drones.delete(id);
      }
    });
  }

  private getActiveTargetNode(): ResourceNode | null {
    if (!this.player.targetNodeId) return null;
    if (this.virtualWaterNode && this.player.targetNodeId === this.virtualWaterNode.id) return this.virtualWaterNode;
    for (const chunk of this.chunks.values()) {
      const found = chunk.nodes.find((n) => n.id === this.player.targetNodeId);
      if (found) return found;
    }
    return null;
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, 0.05);

    this.waterFrameTimer += dt;
    this.swayTimer += dt;
    this.updateAmbientLighting(dt);
    this.updateWaterShimmer();
    this.updateTreeSway();
    this.updateDustMotes(dt);
    this.updateWildlife(dt);
    this.updateFloatingTexts(dt);
    this.updateSmokePuffs(dt);

    if (this.mode === 'title') {
      const driftX = Math.sin(this.swayTimer * 0.14) * 38;
      const driftY = -12 + Math.cos(this.swayTimer * 0.11) * 20;
      this.cameras.main.centerOn(driftX, driftY);
      return;
    }

    this.gameSeconds += dt;
    if (this.tonicRemainingSec > 0) {
      this.tonicRemainingSec = Math.max(0, this.tonicRemainingSec - dt);
    }
    this.updateWeather(dt);
    this.powerCache = this.computePowerStats();
    if (this.powerCache.batteryCapacityKwh > 0) {
      const netKw = this.powerCache.producedKw - this.powerCache.consumedKw;
      this.storedEnergyKwh = Math.min(
        this.powerCache.batteryCapacityKwh,
        Math.max(0, this.storedEnergyKwh + netKw * dt * 0.12)
      );
      this.powerCache.storedEnergyKwh = this.storedEnergyKwh;
    } else {
      this.storedEnergyKwh = 0;
    }
    this.updateMoveMarker(dt);
    this.updatePlayerMovement(dt);
    this.updatePlayerGathering(dt);
    this.updateBuildings(dt);
    this.updateDrones(dt);
    this.updateRegeneration();

    if (this.cameraTargetFollow && !this.cameras.main.panEffect.isRunning) {
      const cam = this.cameras.main;
      const lerp = 1 - Math.exp(-6.5 * dt);
      cam.centerOn(
        Phaser.Math.Linear(cam.midPoint.x, this.player.x, lerp),
        Phaser.Math.Linear(cam.midPoint.y, this.player.y, lerp)
      );
    }

    // Desktop WASD / Arrow smooth camera pan
    if (!this.pausedInput) {
      let kx = 0;
      let ky = 0;
      if (this.panKeys.a?.isDown || this.panKeys.left?.isDown) kx -= 1;
      if (this.panKeys.d?.isDown || this.panKeys.right?.isDown) kx += 1;
      if (this.panKeys.w?.isDown || this.panKeys.up?.isDown) ky -= 1;
      if (this.panKeys.s?.isDown || this.panKeys.down?.isDown) ky += 1;
      if (kx !== 0 || ky !== 0) {
        const len = Math.hypot(kx, ky);
        const cam = this.cameras.main;
        const panSpeed = 320 / cam.zoom;
        cam.scrollX += (kx / len) * panSpeed * dt;
        cam.scrollY += (ky / len) * panSpeed * dt;
        this.cameraTargetFollow = false;
        this.clampCameraToMapBounds();
      }
    }

    // Periodic ambient audio cross-fade
    this.ambienceTimer += dt;
    if (this.ambienceTimer >= 0.45) {
      this.ambienceTimer = 0;
      const ptA = this.worldToTile(this.player.x, this.player.y);
      const nearFire = this.buildings.some(
        (b) => (b.kind === 'campfire' || (b.kind === 'furnace' && (b.processing?.queued ?? 0) > 0)) &&
          Math.hypot(b.tx - ptA.tx, b.ty - ptA.ty) <= 7
      );
      let nearWater = false;
      for (let dy = -5; dy <= 5 && !nearWater; dy += 2) {
        for (let dx = -5; dx <= 5 && !nearWater; dx += 2) {
          const t = this.getTile(ptA.tx + dx, ptA.ty + dy);
          if (t && (t.terrain === 'water_shallow' || t.terrain === 'water_deep' || t.terrain === 'cave_water')) {
            nearWater = true;
          }
        }
      }
      this.audio.updateAmbience({
        weather: this.weather,
        inCave: isCaveCoord(ptA.tx, ptA.ty),
        nearWater,
        nearFire,
        active: this.mode === 'playing',
      });
    }

    const pTile = this.worldToTile(this.player.x, this.player.y);
    const camTile = this.worldToTile(this.cameras.main.midPoint.x, this.cameras.main.midPoint.y);
    this.ensureChunksAround(pTile.tx, pTile.ty);
    this.ensureChunksAround(camTile.tx, camTile.ty);
    this.unloadFarChunks(camTile.tx, camTile.ty, pTile.tx, pTile.ty);
    this.flushDirtyFogTextures();

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.16) {
      this.hudEmitTimer = 0;
      this.emitSnapshot();
    }

    this.autosaveTimer += dt;
    if (this.autosaveTimer >= AUTOSAVE_INTERVAL_SEC) {
      this.autosaveTimer = 0;
      void this.saveNow(true);
    }
  }

  private updateBuildings(dt: number): void {
    const animFrame = Math.floor(this.swayTimer * 6.5) % 2;
    const beltFrame = Math.floor(this.swayTimer * 9) % 4;
    const fastBeltFrame = Math.floor(this.swayTimer * 18) % 4;
    const wheelFrame = Math.floor(this.swayTimer * 4.5) % 3;
    const windFrame = Math.floor(this.swayTimer * 7.5) % 3;
    const pEff = this.powerCache.efficiency;
    const stationBoost = this.powerCache.producedKw > 0 && pEff >= 0.8 ? 1.5 : 1.0;
    let lightChanged = false;

    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      const br = this.buildingRenders.get(b.id);
      if (!br) continue;

      if (b.kind === 'campfire') {
        br.sprite.setTexture(`bldg_campfire_${animFrame}`);
        br.smokeTimer -= dt;
        if (br.smokeTimer <= 0) {
          br.smokeTimer = 0.7 + Math.random() * 0.5;
          this.spawnSmokePuff(b.tx * TILE_SIZE + 16, b.ty * TILE_SIZE + 10, 0xd9c9b6);
        }
        continue;
      }

      if (b.kind === 'water_wheel') {
        br.sprite.setTexture(`bldg_water_wheel_${wheelFrame}`);
        continue;
      }

      if (b.kind === 'wind_turbine') {
        br.sprite.setTexture(`bldg_wind_turbine_${windFrame}`);
        continue;
      }

      if (b.kind === 'beacon') {
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        br.sprite.setTexture(powered ? `bldg_beacon_on_${animFrame}` : 'bldg_beacon_idle');
        continue;
      }

      if (b.kind === 'summit_relay') {
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        br.sprite.setTexture(powered ? `bldg_summit_relay_on_${animFrame}` : 'bldg_summit_relay_idle');
        continue;
      }

      if (b.kind === 'drone_pad') {
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        br.sprite.setTexture(powered ? `bldg_drone_pad_on_${animFrame}` : 'bldg_drone_pad_idle');
        continue;
      }

      if (b.kind === 'water_pump') {
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        if (!b.buffer) b.buffer = [];
        const dur = b.extractDuration ?? 3.5;
        const totalBuf = b.buffer.reduce((a, x) => a + x.qty, 0);
        if (powered) {
          b.extractElapsed = (b.extractElapsed ?? 0) + dt * pEff;
          if (b.extractElapsed >= dur) {
            b.extractElapsed -= dur;
            if (!this.tryPushItemFromBuilding(b, 'water')) {
              if (totalBuf < 24) {
                const ex = b.buffer.find((x) => x.id === 'water');
                if (ex) ex.qty += 1;
                else b.buffer.push({ id: 'water', qty: 1 });
              }
            } else {
              this.beltDeliveredCount++;
            }
          }
          if (b.buffer.length > 0 && this.tryPushItemFromBuilding(b, b.buffer[0].id)) {
            b.buffer[0].qty -= 1;
            if (b.buffer[0].qty <= 0) b.buffer.shift();
          }
          br.sprite.setTexture(`bldg_water_pump_on_${animFrame}`);
        } else {
          br.sprite.setTexture('bldg_water_pump_idle');
        }
        const hasReady = b.buffer.length > 0;
        br.readyBadge.setVisible(hasReady);
        br.readyGlow.setVisible(hasReady);
        continue;
      }

      if (b.kind === 'sorter') {
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        br.sprite.setTexture(`bldg_sorter_${b.dir ?? 'right'}_${b.sorterToggle ? 1 : 0}`);
        continue;
      }

      if (b.kind === 'greenhouse') {
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        if (!b.buffer) b.buffer = [];
        const crop = GREENHOUSE_CROPS.find((c) => c.id === (b.cropId ?? 'berries')) ?? GREENHOUSE_CROPS[0];
        const dur = crop.growSec;
        const totalBuf = b.buffer.reduce((a, x) => a + x.qty, 0);
        if (powered) {
          b.extractElapsed = (b.extractElapsed ?? 0) + dt * pEff;
          if (b.extractElapsed >= dur) {
            b.extractElapsed -= dur;
            for (let k = 0; k < crop.yieldQty; k++) {
              if (!this.tryPushItemFromBuilding(b, crop.id)) {
                if (totalBuf + k < 24) {
                  const ex = b.buffer.find((x) => x.id === crop.id);
                  if (ex) ex.qty += 1;
                  else b.buffer.push({ id: crop.id, qty: 1 });
                }
              } else {
                this.beltDeliveredCount++;
              }
            }
          }
          if (b.buffer.length > 0 && this.tryPushItemFromBuilding(b, b.buffer[0].id)) {
            b.buffer[0].qty -= 1;
            if (b.buffer[0].qty <= 0) b.buffer.shift();
          }
          br.sprite.setTexture(`bldg_greenhouse_on_${animFrame}`);
        } else {
          br.sprite.setTexture('bldg_greenhouse_idle');
        }
        const hasReady = b.buffer.length > 0;
        br.readyBadge.setVisible(hasReady);
        br.readyGlow.setVisible(hasReady);
        continue;
      }

      if (b.kind === 'battery_bank') {
        const pct = this.powerCache.batteryCapacityKwh > 0
          ? this.storedEnergyKwh / this.powerCache.batteryCapacityKwh
          : 0;
        const lvl = pct >= 0.85 ? 3 : pct >= 0.45 ? 2 : pct >= 0.12 ? 1 : 0;
        br.sprite.setTexture(`bldg_battery_bank_${lvl}`);
        continue;
      }

      if (b.kind === 'generator') {
        const fueled = (b.fuelSec ?? 0) > 0;
        if (fueled) {
          b.fuelSec = Math.max(0, (b.fuelSec ?? 0) - dt);
          br.sprite.setTexture(`bldg_generator_on_${animFrame}`);
          br.smokeTimer -= dt;
          if (br.smokeTimer <= 0) {
            br.smokeTimer = 0.5 + Math.random() * 0.4;
            this.spawnSmokePuff(b.tx * TILE_SIZE + 23, b.ty * TILE_SIZE - 8, 0xbab7b0);
          }
          if (b.fuelSec === 0) lightChanged = true;
        } else {
          br.sprite.setTexture('bldg_generator_idle');
        }
        continue;
      }

      if (isBeltKind(b.kind)) {
        const dir = b.dir ?? 'right';
        const isFast = b.kind === 'fast_conveyor';
        br.sprite.setTexture(
          isFast ? `bldg_fast_conveyor_${dir}_${fastBeltFrame}` : `bldg_conveyor_${dir}_${beltFrame}`
        );
        const speed = isFast ? FAST_BELT_SPEED : BELT_SPEED;
        const items = b.beltItems ?? [];
        const v = DIR_VEC[dir];
        const aliveIds = new Set<string>();

        for (let k = items.length - 1; k >= 0; k--) {
          const it = items[k];
          const maxProg = k < items.length - 1 ? items[k + 1].progress - 0.44 : 1.0;
          it.progress = Math.min(maxProg, it.progress + speed * dt);

          if (it.progress >= 0.99) {
            const front = this.findBuildingAtTile(b.tx + v.dx, b.ty + v.dy);
            if (front && this.tryAcceptIntoStation(front, it.resourceId)) {
              if (!isBeltKind(front.kind)) this.beltDeliveredCount++;
              items.splice(k, 1);
              continue;
            }
          }
          aliveIds.add(it.id);

          let spr = br.beltSprites.get(it.id);
          if (!spr) {
            spr = this.add
              .image(0, 0, `item_${it.resourceId}`)
              .setDisplaySize(14, 14)
              .setDepth(this.DEPTH_BELT_ITEM);
            br.beltSprites.set(it.id, spr);
          }
          const bx = b.tx * TILE_SIZE + 16;
          const by = b.ty * TILE_SIZE + 16;
          const off = (it.progress - 0.5) * TILE_SIZE;
          spr.setPosition(bx + v.dx * off, by + v.dy * off - 1);
        }

        br.beltSprites.forEach((spr, id) => {
          if (!aliveIds.has(id)) {
            spr.destroy();
            br.beltSprites.delete(id);
          }
        });
        continue;
      }

      if (b.kind === 'inserter') {
        const dir = b.dir ?? 'right';
        const v = DIR_VEC[dir];
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        if (powered) {
          b.inserterCooldown = Math.max(0, (b.inserterCooldown ?? 0) - dt * pEff);
          if (b.inserterCooldown <= 0) {
            const back = this.findBuildingAtTile(b.tx - v.dx, b.ty - v.dy);
            const front = this.findBuildingAtTile(b.tx + v.dx, b.ty + v.dy);
            if (back && front) {
              const pulled = this.pullOneFromBuilding(back);
              if (pulled) {
                if (this.tryAcceptIntoStation(front, pulled)) {
                  if (!isBeltKind(front.kind)) this.beltDeliveredCount++;
                  b.inserterCooldown = 1.1;
                  b.inserterSwing = 1;
                } else {
                  if (isStorageKind(back.kind)) this.tryAcceptIntoStation(back, pulled);
                  else if (isBeltKind(back.kind)) this.pushOntoBelt(back, pulled, 0.85);
                  else if (back.buffer) {
                    const ex = back.buffer.find((x) => x.id === pulled);
                    if (ex) ex.qty += 1;
                    else back.buffer.push({ id: pulled, qty: 1 });
                  }
                  b.inserterCooldown = 0.5;
                }
              }
            }
          }
        }
        const swinging = (b.inserterCooldown ?? 0) > 0.65;
        br.sprite.setTexture(`bldg_inserter_${dir}_${swinging ? 1 : 0}`);
        continue;
      }

      if (b.kind === 'quarry') {
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        if (!b.buffer) b.buffer = [];
        const totalBuf = b.buffer.reduce((a, x) => a + x.qty, 0);
        const dur = b.extractDuration ?? 4.0;
        if (powered) {
          b.extractElapsed = (b.extractElapsed ?? 0) + dt * pEff;
          if (b.extractElapsed >= dur) {
            b.extractElapsed -= dur;
            const tile = this.getTile(b.tx, b.ty);
            const highGround = tile && (tile.biome === 'alpine' || tile.biome === 'rocky_foothills');
            const roll = Math.random();
            const picked: ResourceId = highGround
              ? roll < 0.25 ? 'stone' : roll < 0.5 ? 'iron' : roll < 0.65 ? 'copper' : roll < 0.77 ? 'silver' : roll < 0.89 ? 'quartz' : roll < 0.96 ? 'crystal' : 'gemstone'
              : roll < 0.38 ? 'stone' : roll < 0.6 ? 'iron' : roll < 0.82 ? 'copper' : roll < 0.91 ? 'quartz' : roll < 0.96 ? 'silver' : roll < 0.99 ? 'crystal' : 'gemstone';
            if (!this.tryPushItemFromBuilding(b, picked)) {
              if (totalBuf < 24) {
                const ex = b.buffer.find((x) => x.id === picked);
                if (ex) ex.qty += 1;
                else b.buffer.push({ id: picked, qty: 1 });
              }
            } else {
              this.beltDeliveredCount++;
            }
          }
          if (b.buffer.length > 0 && this.tryPushItemFromBuilding(b, b.buffer[0].id)) {
            b.buffer[0].qty -= 1;
            if (b.buffer[0].qty <= 0) b.buffer.shift();
          }
          br.sprite.setTexture(`bldg_quarry_on_${animFrame}`);
          br.smokeTimer -= dt;
          if (br.smokeTimer <= 0) {
            br.smokeTimer = 0.85;
            this.spawnSmokePuff(b.tx * TILE_SIZE + 32, b.ty * TILE_SIZE + 38, 0x99a6ad);
          }
        } else {
          br.sprite.setTexture('bldg_quarry_idle');
        }
        const hasReady = b.buffer.length > 0;
        br.readyBadge.setVisible(hasReady);
        br.readyGlow.setVisible(hasReady);
        continue;
      }

      if (b.kind === 'auto_miner' || b.kind === 'auto_harvester') {
        const powered = pEff > 0;
        br.noPowerBadge.setVisible(!powered);
        if (!b.buffer) b.buffer = [];
        const totalBuf = b.buffer.reduce((a, x) => a + x.qty, 0);

        if (powered && b.extractResourceId && b.extractDuration) {
          b.extractElapsed = (b.extractElapsed ?? 0) + dt * pEff;
          if (b.extractElapsed >= b.extractDuration) {
            b.extractElapsed -= b.extractDuration;
            if (!this.tryPushItemFromBuilding(b, b.extractResourceId)) {
              if (totalBuf < 20) {
                const ex = b.buffer.find((x) => x.id === b.extractResourceId);
                if (ex) ex.qty += 1;
                else b.buffer.push({ id: b.extractResourceId, qty: 1 });
              }
            } else {
              this.beltDeliveredCount++;
            }
          }
          if (b.buffer.length > 0 && this.tryPushItemFromBuilding(b, b.buffer[0].id)) {
            b.buffer[0].qty -= 1;
            if (b.buffer[0].qty <= 0) b.buffer.shift();
          }
          br.sprite.setTexture(
            b.kind === 'auto_miner' ? `bldg_auto_miner_${animFrame}` : `bldg_auto_harvester_${animFrame}`
          );
          if (b.kind === 'auto_miner') {
            br.smokeTimer -= dt;
            if (br.smokeTimer <= 0) {
              br.smokeTimer = 1.0;
              this.spawnSmokePuff(b.tx * TILE_SIZE + 16, b.ty * TILE_SIZE + 16, 0x9fa39c);
            }
          }
        } else {
          br.sprite.setTexture(b.kind === 'auto_miner' ? 'bldg_auto_miner_0' : 'bldg_auto_harvester_0');
        }

        const hasReady = b.buffer.length > 0;
        br.readyBadge.setVisible(hasReady);
        br.readyGlow.setVisible(hasReady);
        if (hasReady) {
          const pulse = 0.5 + 0.5 * Math.sin(this.swayTimer * 5);
          br.readyBadge.y = b.ty * TILE_SIZE - 6 - pulse * 3;
          br.readyGlow.y = br.readyBadge.y;
          br.readyGlow.setAlpha(0.2 + pulse * 0.25);
        }
        continue;
      }

      const needsPower = b.kind === 'electric_furnace' || b.kind === 'assembler';
      const powered = !needsPower || pEff > 0;
      br.noPowerBadge.setVisible(needsPower && !powered);

      if (b.processing) {
        const proc = b.processing;
        const wasActive = proc.queued > 0 && powered;
        if (wasActive) {
          const rate = b.kind === 'electric_furnace' ? 2.0 * pEff : b.kind === 'assembler' ? pEff : stationBoost;
          proc.elapsed += dt * rate;
          if (proc.elapsed >= proc.duration) {
            proc.elapsed -= proc.duration;
            proc.queued -= 1;
            const recipe = getRecipeById(proc.recipeId);
            if (recipe) {
              for (const out of recipe.outputs) {
                for (let q = 0; q < out.qty; q++) {
                  if (!this.tryPushItemFromBuilding(b, out.id)) {
                    const existing = proc.readyOutputs.find((x) => x.id === out.id);
                    if (existing) existing.qty += 1;
                    else proc.readyOutputs.push({ id: out.id, qty: 1 });
                  }
                }
              }
            }
            if (proc.queued === 0) {
              proc.elapsed = 0;
              if (isSmelterKind(b.kind)) lightChanged = true;
            }
          }
        }

        if (proc.readyOutputs.length > 0) {
          const out = proc.readyOutputs[0];
          if (this.tryPushItemFromBuilding(b, out.id)) {
            out.qty -= 1;
            if (out.qty <= 0) proc.readyOutputs.shift();
          }
        }

        if (b.kind === 'furnace') {
          br.sprite.setTexture(proc.queued > 0 ? `bldg_furnace_on_${animFrame}` : 'bldg_furnace_idle');
          if (wasActive) {
            br.smokeTimer -= dt;
            if (br.smokeTimer <= 0) {
              br.smokeTimer = 0.55 + Math.random() * 0.4;
              this.spawnSmokePuff(b.tx * TILE_SIZE + 16, b.ty * TILE_SIZE - 4, 0xc9c6bf);
            }
          }
        } else if (b.kind === 'electric_furnace') {
          br.sprite.setTexture(wasActive ? `bldg_electric_furnace_on_${animFrame}` : 'bldg_electric_furnace_idle');
        } else if (b.kind === 'sawmill') {
          br.sprite.setTexture(proc.queued > 0 ? `bldg_sawmill_${animFrame}` : 'bldg_sawmill_0');
        } else if (b.kind === 'assembler') {
          br.sprite.setTexture(wasActive ? `bldg_assembler_on_${animFrame}` : 'bldg_assembler_idle');
        }

        const hasReady = proc.readyOutputs.length > 0;
        br.readyBadge.setVisible(hasReady);
        br.readyGlow.setVisible(hasReady);
        if (hasReady) {
          const pulse = 0.5 + 0.5 * Math.sin(this.swayTimer * 5);
          br.readyBadge.y = b.ty * TILE_SIZE - 6 - pulse * 3;
          br.readyGlow.y = br.readyBadge.y;
          br.readyGlow.setAlpha(0.2 + pulse * 0.25);
        }
      } else {
        if (b.kind === 'furnace') br.sprite.setTexture('bldg_furnace_idle');
        else if (b.kind === 'electric_furnace') br.sprite.setTexture('bldg_electric_furnace_idle');
        else if (b.kind === 'assembler') br.sprite.setTexture('bldg_assembler_idle');
        br.readyBadge.setVisible(false);
        br.readyGlow.setVisible(false);
      }
    }

    if (lightChanged) this.updateFogAroundPlayer();
  }

  private spawnSmokePuff(x: number, y: number, color: number): void {
    const rect = this.add.rectangle(x + (Math.random() - 0.5) * 4, y, 4, 4, color, 0.42)
      .setDepth(this.DEPTH_FX - 3);
    this.smokePuffs.push({
      rect,
      vx: 4 + Math.random() * 6,
      vy: -14 - Math.random() * 8,
      life: 0,
      maxLife: 1.5 + Math.random() * 0.6,
    });
  }

  private updateSmokePuffs(dt: number): void {
    for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
      const sp = this.smokePuffs[i];
      sp.life += dt;
      sp.rect.x += sp.vx * dt;
      sp.rect.y += sp.vy * dt;
      const u = sp.life / sp.maxLife;
      sp.rect.setScale(1 + u * 1.15);
      sp.rect.setAlpha(Math.max(0, (1 - u) * 0.36));
      if (sp.life >= sp.maxLife) {
        sp.rect.destroy();
        this.smokePuffs.splice(i, 1);
      }
    }
  }

  private updatePlayerMovement(dt: number): void {
    if (this.player.state !== 'walking' || this.player.path.length === 0) {
      if (this.player.state === 'walking') {
        this.player.state = 'idle';
        this.playerSprite.setTexture(this.playerTexKey(0));
      }
      return;
    }

    const pTile = this.worldToTile(this.player.x, this.player.y);
    const onPath = this.findBuildingAtTile(pTile.tx, pTile.ty)?.kind === 'wood_path';
    const tonicBoost = this.tonicRemainingSec > 0 ? 1.4 : 1.0;
    const vehicleBoost = this.ridingVehicle && (this.tools.vehicleTier ?? 0) > 0 ? 1.75 : 1.0;
    const speed = PLAYER_SPEED * (onPath ? 1.18 : 1.0) * tonicBoost * vehicleBoost;

    const next = this.player.path[0];
    const targetX = next.tx * TILE_SIZE + TILE_SIZE / 2;
    const targetY = next.ty * TILE_SIZE + TILE_SIZE / 2;
    const dx = targetX - this.player.x;
    const dy = targetY - this.player.y;
    const dist = Math.hypot(dx, dy);

    this.faceToward(targetX, targetY);

    if (dist <= speed * dt + 1) {
      this.player.x = targetX;
      this.player.y = targetY;
      this.player.path.shift();
      this.onPlayerEnteredTile(next.tx, next.ty);

      if (this.player.path.length === 0) {
        const node = this.getActiveTargetNode();
        if (node && node.charges > 0 && this.canReachAdjacent(next.tx, next.ty, node.tx, node.ty)) {
          this.startGatheringNode(node);
        } else {
          this.player.state = 'idle';
          if (node && node.charges > 0) {
            this.callbacks.onToast('Blocked or across river — build a Plank Path bridge');
          }
        }
      }
    } else {
      this.player.x += (dx / dist) * speed * dt;
      this.player.y += (dy / dist) * speed * dt;
    }

    this.animTimer += dt;
    if (this.animTimer >= 0.17) {
      this.animTimer = 0;
      this.walkFrame = this.walkFrame === 0 ? 1 : 0;
    }
    this.playerSprite.setPosition(this.player.x, this.player.y);
    this.playerSprite.setDepth(this.worldDepth(this.player.y, 10));
    this.playerSprite.setTexture(this.playerTexKey(this.walkFrame));
  }

  private onPlayerEnteredTile(tx: number, ty: number): void {
    const discoveredFog = this.updateFogAroundPlayer();
    if (discoveredFog) this.recountExploredTiles();

    const tile = this.getTile(tx, ty);
    if (tile && !this.discoveredBiomes.has(tile.biome)) {
      const wasFirst = this.discoveredBiomes.size === 0;
      this.discoveredBiomes.add(tile.biome);
      if (!wasFirst) {
        this.audio.playDiscover();
        this.callbacks.onToast(`Discovered: ${BIOMES[tile.biome].name}`);
      }
    }

    for (const chunk of this.chunks.values()) {
      for (const lm of chunk.landmarks) {
        if (lm.discovered) continue;
        if (Math.hypot(tx - (lm.tx + lm.width / 2), ty - (lm.ty + lm.height / 2)) <= 4.5) {
          lm.discovered = true;
          this.audio.playDiscover();
          this.callbacks.onToast(`Discovered: ${lm.name}`);
          this.emitSnapshot();
        }
      }
    }
  }

  private updatePlayerGathering(dt: number): void {
    if (this.player.state !== 'gathering') {
      this.gatherBarBg.setVisible(false);
      this.gatherBarFill.setVisible(false);
      return;
    }
    const node = this.getActiveTargetNode();
    if (!node || node.charges <= 0) {
      this.stopGathering();
      this.player.state = 'idle';
      return;
    }

    const def = NODE_DEFS[node.kind];
    const prevTick = Math.floor(this.player.gatherElapsed / 0.45);
    this.player.gatherElapsed += dt;
    const curTick = Math.floor(this.player.gatherElapsed / 0.45);
    this.player.gatherProgress = Phaser.Math.Clamp(this.player.gatherElapsed / this.player.gatherDuration, 0, 1);

    const swingFrame = Math.floor(this.player.gatherElapsed * 6) % 2 === 0 ? 2 : 0;
    this.playerSprite.setTexture(`player_${this.player.facing}_${swingFrame}`);

    if (curTick > prevTick) {
      this.audio.playGatherHit(RESOURCES[def.resourceId].category);
      this.pulseNodeSprite(node);
    }

    const nx = node.tx * TILE_SIZE + TILE_SIZE / 2;
    const ny = node.ty * TILE_SIZE - 8;
    this.gatherBarBg.setPosition(nx, ny).setVisible(true);
    this.gatherBarFill.setPosition(nx - 14, ny).setSize(Math.max(2, 28 * this.player.gatherProgress), 3).setVisible(true);

    if (this.player.gatherElapsed >= this.player.gatherDuration) {
      this.completeGatherCycle(node);
    }
  }

  private completeGatherCycle(node: ResourceNode): void {
    const def = NODE_DEFS[node.kind];
    let qty = def.yieldMin + Math.floor(Math.random() * (def.yieldMax - def.yieldMin + 1));
    if (def.toolGroup === 'axe') qty += this.tools.axeTier >= 5 ? 3 : this.tools.axeTier >= 4 ? 2 : this.tools.axeTier >= 3 ? 1 : 0;
    if (def.toolGroup === 'pick') qty += this.tools.pickTier >= 5 ? 3 : this.tools.pickTier >= 4 ? 2 : this.tools.pickTier >= 3 ? 1 : 0;

    const res = this.inventory.add(def.resourceId, qty);
    if (res.added === 0) {
      this.callbacks.onToast('Backpack is full');
      this.stopGathering();
      this.player.state = 'idle';
      this.emitSnapshot();
      return;
    }

    this.totalGathered[def.resourceId] = (this.totalGathered[def.resourceId] || 0) + res.added;
    this.audio.playPickup();
    this.spawnFloatingText(
      node.tx * TILE_SIZE + TILE_SIZE / 2,
      node.ty * TILE_SIZE - 10,
      `+${res.added} ${RESOURCES[def.resourceId].name}`,
      RESOURCES[def.resourceId].color
    );

    if (def.bonusResource && Math.random() < def.bonusResource.chance) {
      const bRes = this.inventory.add(def.bonusResource.id, def.bonusResource.amount);
      if (bRes.added > 0) {
        this.totalGathered[def.bonusResource.id] = (this.totalGathered[def.bonusResource.id] || 0) + bRes.added;
        this.spawnFloatingText(
          node.tx * TILE_SIZE + TILE_SIZE / 2 + 6,
          node.ty * TILE_SIZE - 26,
          `+${bRes.added} ${RESOURCES[def.bonusResource.id].name}`,
          '#f0d38c'
        );
      }
    }

    if (node.kind !== 'water_edge') {
      node.charges = Math.max(0, node.charges - 1);
      if (node.charges === 0) {
        node.depletedAt = this.gameSeconds;
        this.refreshNodeSprite(node);
        this.stopGathering();
        this.player.state = 'idle';
        this.emitSnapshot();
        return;
      }
    }

    if (this.inventory.isFullFor(def.resourceId)) {
      this.callbacks.onToast('Backpack is full');
      this.stopGathering();
      this.player.state = 'idle';
    } else {
      this.player.gatherElapsed = 0;
      this.player.gatherProgress = 0;
      this.player.gatherDuration = this.effectiveGatherDuration(node.kind);
    }
    this.emitSnapshot();
  }

  private pulseNodeSprite(node: ResourceNode): void {
    const { cx, cy } = tileToChunk(node.tx, node.ty);
    const cr = this.chunkRenders.get(chunkKey(cx, cy));
    const spr = cr?.nodeSprites.get(node.id);
    if (!spr) return;
    this.tweens.killTweensOf(spr);
    spr.setScale(1);
    this.tweens.add({ targets: spr, scaleX: 1.07, scaleY: 0.94, duration: 75, yoyo: true, ease: 'Quad.easeOut' });
  }

  private updateRegeneration(): void {
    const regenMult = this.weather === 'rain' ? 0.5 : 1.0;
    for (const chunk of this.chunks.values()) {
      for (let i = 0; i < chunk.nodes.length; i++) {
        const node = chunk.nodes[i];
        if (node.charges > 0 || node.depletedAt === null) continue;
        const def = NODE_DEFS[node.kind];
        if (!def.regenerates) continue;
        if (this.gameSeconds >= node.depletedAt + def.regenSec * regenMult) {
          node.charges = node.maxCharges;
          node.depletedAt = null;
          this.refreshNodeSprite(node);
        }
      }
    }
  }

  private updateMoveMarker(dt: number): void {
    if (this.moveMarkerLife <= 0) return;
    this.moveMarkerLife -= dt;
    this.moveMarker.clear();
    if (this.moveMarkerLife > 0) {
      const t = 1 - this.moveMarkerLife / 0.48;
      this.moveMarker.lineStyle(2, 0xf0ebe0, Math.max(0, (1 - t) * 0.85));
      this.moveMarker.strokeCircle(this.moveMarkerPos.x, this.moveMarkerPos.y, 4 + t * 14);
    }
  }

  private spawnFloatingText(x: number, y: number, label: string, color: string): void {
    const txt = this.add.text(x, y, label, {
      fontSize: '12px',
      fontFamily: 'ui-sans-serif, system-ui, sans-serif',
      fontStyle: 'bold',
      color,
      stroke: '#0d1411',
      strokeThickness: 3,
    })
      .setOrigin(0.5, 0.5)
      .setDepth(this.DEPTH_FX + 5);
    this.floatingTexts.push({ text: txt, vy: -28, life: 0, maxLife: 1.05 });
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life += dt;
      ft.text.y += ft.vy * dt;
      ft.text.setAlpha(Math.max(0, 1 - ft.life / ft.maxLife));
      if (ft.life >= ft.maxLife) {
        ft.text.destroy();
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private updateWaterShimmer(): void {
    if (this.waterFrameTimer < 0.42) return;
    this.waterFrameTimer = 0;
    const tick = Math.floor(this.swayTimer * 2.2);
    this.chunkRenders.forEach((cr) => {
      for (let i = 0; i < cr.waterTiles.length; i++) {
        const wt = cr.waterTiles[i];
        const v = (((tick + wt.tx + wt.ty) % 4) + 4) % 4;
        wt.sprite.setTexture(wt.deep ? `tile_water_deep_${v}` : `tile_water_shallow_${v}`);
      }
    });
  }

  private updateTreeSway(): void {
    const t = this.swayTimer;
    this.chunkRenders.forEach((cr) => {
      const chunk = this.chunks.get(chunkKey(cr.cx, cr.cy));
      if (!chunk) return;
      for (let i = 0; i < chunk.nodes.length; i++) {
        const n = chunk.nodes[i];
        if (n.kind !== 'pine_tree' || n.charges <= 0) continue;
        const spr = cr.nodeSprites.get(n.id);
        if (spr) spr.setAngle(Math.sin(t * 1.15 + n.tx * 0.7 + n.ty * 0.5) * 1.35);
      }
    });
  }

  private updateWeather(dt: number): void {
    this.weatherTimerSec -= dt;
    if (this.weatherTimerSec <= 0) {
      const pTile = this.worldToTile(this.player.x, this.player.y);
      const tile = this.getTile(pTile.tx, pTile.ty);
      const r = Math.random();
      if (r < 0.44) this.weather = 'clear';
      else if (r < 0.68) this.weather = 'overcast';
      else if (r < 0.88 && tile?.biome !== 'alpine') this.weather = 'rain';
      else this.weather = 'snow';
      this.weatherTimerSec = 105 + Math.random() * 60;
      this.callbacks.onToast(`Weather shift: ${WEATHER_LABELS[this.weather]}`);
    }

    this.weatherGfx.clear();
    if (this.weather !== 'rain' && this.weather !== 'snow') return;
    const w = this.scale.width;
    const h = this.scale.height;

    if (this.weather === 'rain') {
      this.weatherGfx.lineStyle(1, 0x9fc5d8, 0.36);
      for (let i = 0; i < this.weatherDrops.length; i++) {
        const d = this.weatherDrops[i];
        d.y += dt * d.speed * 1.4;
        d.x -= dt * d.speed * 0.22;
        if (d.y > 1.05) { d.y = -0.05; d.x = Math.random() * 1.15; }
        if (d.x < -0.05) d.x += 1.1;
        const sx = d.x * w;
        const sy = d.y * h;
        this.weatherGfx.lineBetween(sx, sy, sx - 3, sy + d.len);
      }
    } else {
      this.weatherGfx.fillStyle(0xe8f1f5, 0.58);
      for (let i = 0; i < 42; i++) {
        const d = this.weatherDrops[i];
        d.y += dt * d.speed * 0.16;
        d.x += Math.sin(this.swayTimer * 0.9 + i) * dt * 0.035;
        if (d.y > 1.05) { d.y = -0.05; d.x = Math.random(); }
        if (d.x < -0.05) d.x += 1.1;
        if (d.x > 1.05) d.x -= 1.1;
        const sz = i % 3 === 0 ? 3 : 2;
        this.weatherGfx.fillRect(Math.round(d.x * w), Math.round(d.y * h), sz, sz);
      }
    }
  }

  private updateAmbientLighting(_dt: number): void {
    const pTile = this.worldToTile(this.player.x, this.player.y);
    if (isCaveCoord(pTile.tx, pTile.ty)) {
      this.ambientOverlay.setFillStyle(0x161224, 0.34);
      return;
    }
    const phase = (this.gameSeconds % DAY_LENGTH_SEC) / DAY_LENGTH_SEC;
    let color = 0x162436;
    let alpha = 0;
    if (phase < 0.14) {
      alpha = (1 - phase / 0.14) * 0.18;
      color = 0x243448;
    } else if (phase > 0.74 && phase < 0.88) {
      color = 0x472a18;
      alpha = ((phase - 0.74) / 0.14) * 0.16;
    } else if (phase >= 0.88) {
      color = 0x121d2d;
      alpha = 0.16 + ((phase - 0.88) / 0.12) * 0.16;
    }
    if (this.weather === 'rain') {
      alpha = Math.min(0.42, alpha + 0.11);
      color = 0x1d2b36;
    } else if (this.weather === 'overcast') {
      alpha = Math.min(0.36, alpha + 0.06);
    } else if (this.weather === 'snow') {
      alpha = Math.min(0.32, alpha + 0.05);
      color = 0x2c3c47;
    }
    this.ambientOverlay.setFillStyle(color, alpha);
  }

  private spawnDustMotes(): void {
    for (let i = 0; i < 20; i++) {
      const rect = this.add.rectangle(
        (Math.random() - 0.5) * 900,
        (Math.random() - 0.5) * 600,
        2,
        2,
        0xf5ebd0,
        0.25
      ).setDepth(this.DEPTH_FX - 10);
      this.dustMotes.push({
        graphic: rect,
        vx: 5 + Math.random() * 10,
        vy: -2 + Math.random() * 5,
        baseAlpha: 0.12 + Math.random() * 0.22,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private updateDustMotes(dt: number): void {
    const mid = this.cameras.main.midPoint;
    for (let i = 0; i < this.dustMotes.length; i++) {
      const m = this.dustMotes[i];
      m.graphic.x += m.vx * dt;
      m.graphic.y += (m.vy + Math.sin(this.swayTimer * 0.8 + m.phase) * 4) * dt;
      m.graphic.setAlpha(m.baseAlpha * (0.65 + 0.35 * Math.sin(this.swayTimer * 1.4 + m.phase)));
      if (m.graphic.x > mid.x + 420) m.graphic.x = mid.x - 420;
      if (m.graphic.x < mid.x - 420) m.graphic.x = mid.x + 420;
      if (m.graphic.y > mid.y + 300) m.graphic.y = mid.y - 300;
      if (m.graphic.y < mid.y - 300) m.graphic.y = mid.y + 300;
    }
  }

  private spawnWildlife(): void {
    const deerSpots = [[-220, 180], [-300, -90], [95, -240]];
    deerSpots.forEach(([x, y]) => {
      const sprite = this.add.image(x, y, 'wildlife_deer').setOrigin(0.5, 0.8);
      sprite.setDepth(this.worldDepth(y, 5));
      this.wildlife.push({ kind: 'deer', sprite, x, y, vx: 0, vy: 0, timer: 2 + Math.random() * 4, fleeing: false });
    });
    for (let i = 0; i < 3; i++) {
      const x = -280 + i * 240;
      const y = -180 + (i % 2) * 260;
      const sprite = this.add.image(x, y, 'wildlife_bird_0').setDepth(this.DEPTH_FX - 2).setAlpha(0.8);
      this.wildlife.push({
        kind: 'bird',
        sprite,
        x,
        y,
        vx: 24 + Math.random() * 14,
        vy: -8 + Math.random() * 16,
        timer: Math.random() * 2,
        fleeing: false,
      });
    }
  }

  private updateWildlife(dt: number): void {
    const birdFrame = Math.floor(this.swayTimer * 5.2) % 2;
    for (let i = 0; i < this.wildlife.length; i++) {
      const w = this.wildlife[i];
      if (w.kind === 'bird') {
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        w.sprite.setPosition(w.x, w.y).setTexture(`wildlife_bird_${birdFrame}`);
        const mid = this.cameras.main.midPoint;
        if (w.x > mid.x + 560) {
          w.x = mid.x - 560;
          w.y = mid.y + (Math.random() - 0.5) * 420;
        }
        continue;
      }
      const dx = w.x - this.player.x;
      const dy = w.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 110 && this.mode === 'playing') {
        w.fleeing = true;
        w.vx = (dx / Math.max(dist, 1)) * 58;
        w.vy = (dy / Math.max(dist, 1)) * 58;
        w.timer = 1.6;
      } else {
        w.timer -= dt;
        if (w.timer <= 0) {
          w.fleeing = false;
          if (Math.random() < 0.55) {
            w.vx = 0;
            w.vy = 0;
            w.timer = 2.5 + Math.random() * 3.5;
          } else {
            const ang = Math.random() * Math.PI * 2;
            w.vx = Math.cos(ang) * 18;
            w.vy = Math.sin(ang) * 18;
            w.timer = 1.4 + Math.random() * 2;
          }
        }
      }
      const nx = w.x + w.vx * dt;
      const ny = w.y + w.vy * dt;
      const nt = this.worldToTile(nx, ny);
      if (this.isTileWalkable(nt.tx, nt.ty)) {
        w.x = nx;
        w.y = ny;
      } else {
        w.vx *= -0.5;
        w.vy *= -0.5;
      }
      if (Math.abs(w.vx) > 2) w.sprite.setFlipX(w.vx < 0);
      w.sprite.setPosition(w.x, w.y).setDepth(this.worldDepth(w.y, 5));
      w.sprite.setVisible(this.getFogStateAtTile(nt.tx, nt.ty) === 2 || this.mode === 'title');
    }
  }

  // ---- CHUNKS, FOG & WORLD LOOKUPS ----

  private ensureChunksAround(centerTx: number, centerTy: number): void {
    const centerCx = Math.floor(centerTx / CHUNK_SIZE);
    const centerCy = Math.floor(centerTy / CHUNK_SIZE);
    for (let dy = -LOAD_RADIUS; dy <= LOAD_RADIUS; dy++) {
      for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
        const cx = centerCx + dx;
        const cy = centerCy + dy;
        const key = chunkKey(cx, cy);
        if (!this.chunks.has(key)) {
          const chunk = this.worldGen.generateChunk(cx, cy);
          this.applySavedPatch(chunk);
          this.chunks.set(key, chunk);
        }
        if (!this.chunkRenders.has(key)) this.buildChunkRender(this.chunks.get(key)!);
      }
    }
  }

  private unloadFarChunks(camTx: number, camTy: number, playerTx: number, playerTy: number): void {
    const camCx = Math.floor(camTx / CHUNK_SIZE);
    const camCy = Math.floor(camTy / CHUNK_SIZE);
    const pCx = Math.floor(playerTx / CHUNK_SIZE);
    const pCy = Math.floor(playerTy / CHUNK_SIZE);
    for (const [key, cr] of this.chunkRenders.entries()) {
      if (
        Math.max(Math.abs(cr.cx - camCx), Math.abs(cr.cy - camCy)) > UNLOAD_RADIUS &&
        Math.max(Math.abs(cr.cx - pCx), Math.abs(cr.cy - pCy)) > UNLOAD_RADIUS
      ) {
        this.destroyChunkRender(cr);
        this.chunkRenders.delete(key);
      }
    }
  }

  private applySavedPatch(chunk: ChunkData): void {
    const patch = this.savedPatches.get(chunkKey(chunk.cx, chunk.cy));
    if (!patch) return;
    if (Array.isArray(patch.fog) && patch.fog.length === chunk.fog.length) {
      for (let i = 0; i < chunk.fog.length; i++) chunk.fog[i] = patch.fog[i] > 0 ? 1 : 0;
    }
    if (patch.nodeStates) {
      for (const n of chunk.nodes) {
        const st = patch.nodeStates[n.id];
        if (st) {
          n.charges = st.charges;
          n.depletedAt = st.depletedAt;
        }
      }
    }
    if (Array.isArray(patch.discoveredLandmarks)) {
      const set = new Set(patch.discoveredLandmarks);
      for (const lm of chunk.landmarks) {
        if (set.has(lm.id)) lm.discovered = true;
      }
    }
  }

  private buildChunkRender(chunk: ChunkData): void {
    const container = this.add.container(0, 0).setDepth(this.DEPTH_TERRAIN);
    const waterTiles: ChunkRender['waterTiles'] = [];
    const nodeSprites = new Map<string, Phaser.GameObjects.Image>();
    const landmarkSprites = new Map<string, Phaser.GameObjects.Image>();
    const startTx = chunk.cx * CHUNK_SIZE;
    const startTy = chunk.cy * CHUNK_SIZE;

    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const tx = startTx + lx;
        const ty = startTy + ly;
        const tile = chunk.tiles[ly * CHUNK_SIZE + lx];
        const spr = this.add.image(tx * TILE_SIZE, ty * TILE_SIZE, `tile_${tile.terrain}_${tile.variant}`).setOrigin(0, 0);
        container.add(spr);
        if (tile.terrain === 'water_shallow' || tile.terrain === 'water_deep') {
          waterTiles.push({ sprite: spr, tx, ty, deep: tile.terrain === 'water_deep' });
        }
      }
    }

    for (const node of chunk.nodes) {
      const isTall = node.kind === 'pine_tree';
      const spr = this.add
        .image(
          node.tx * TILE_SIZE + TILE_SIZE / 2,
          node.ty * TILE_SIZE + (isTall ? TILE_SIZE - 2 : TILE_SIZE - 3),
          this.nodeTextureKey(node)
        )
        .setOrigin(0.5, isTall ? 0.92 : 0.85)
        .setDepth(this.worldDepth(node.ty * TILE_SIZE + TILE_SIZE));
      if (node.charges <= 0 && !NODE_DEFS[node.kind].regenerates && !this.isRubbleNode(node.kind)) spr.setAlpha(0.25);
      nodeSprites.set(node.id, spr);
    }

    for (const lm of chunk.landmarks) {
      const texKey = `landmark_${lm.kind}`;
      if (!this.textures.exists(texKey)) continue;
      landmarkSprites.set(
        lm.id,
        this.add
          .image(lm.tx * TILE_SIZE, (lm.ty + lm.height) * TILE_SIZE + 4, texKey)
          .setOrigin(0, 1)
          .setDepth(this.worldDepth((lm.ty + lm.height) * TILE_SIZE))
      );
    }

    const fogCanvas = document.createElement('canvas');
    fogCanvas.width = CHUNK_SIZE;
    fogCanvas.height = CHUNK_SIZE;
    const fogCtx = fogCanvas.getContext('2d')!;
    const fogTexKey = `fog_${chunk.cx}_${chunk.cy}`;
    if (this.textures.exists(fogTexKey)) this.textures.remove(fogTexKey);
    this.textures.addCanvas(fogTexKey, fogCanvas);

    const fogImage = this.add
      .image(startTx * TILE_SIZE, startTy * TILE_SIZE, fogTexKey)
      .setOrigin(0, 0)
      .setDisplaySize(CHUNK_SIZE * TILE_SIZE, CHUNK_SIZE * TILE_SIZE)
      .setDepth(this.DEPTH_FOG);

    const cr: ChunkRender = {
      cx: chunk.cx,
      cy: chunk.cy,
      container,
      waterTiles,
      nodeSprites,
      landmarkSprites,
      fogCanvas,
      fogCtx,
      fogTexKey,
      fogImage,
      fogDirty: true,
    };
    this.chunkRenders.set(chunkKey(chunk.cx, chunk.cy), cr);
    this.paintChunkFog(chunk, cr);
  }

  private isRubbleNode(kind: ResourceNode['kind']): boolean {
    return (
      kind === 'stone_boulder' ||
      kind === 'copper_vein' ||
      kind === 'iron_vein' ||
      kind === 'silver_outcrop' ||
      kind === 'quartz_cluster' ||
      kind === 'crystal_spire'
    );
  }

  private destroyChunkRender(cr: ChunkRender): void {
    cr.container.destroy(true);
    cr.nodeSprites.forEach((s) => s.destroy());
    cr.landmarkSprites.forEach((s) => s.destroy());
    cr.fogImage.destroy();
    if (this.textures.exists(cr.fogTexKey)) this.textures.remove(cr.fogTexKey);
  }

  private nodeTextureKey(node: ResourceNode): string {
    if (node.charges <= 0) {
      if (node.kind === 'pine_tree' || node.kind === 'resin_stump') return 'node_stump';
      if (node.kind === 'berry_bush') return 'node_berry_bush_empty';
      if (this.isRubbleNode(node.kind)) return 'node_rubble';
    }
    if (node.kind === 'pine_tree') return `node_pine_tree_${((node.variant % 3) + 3) % 3}`;
    return `node_${node.kind}`;
  }

  private refreshNodeSprite(node: ResourceNode): void {
    const { cx, cy } = tileToChunk(node.tx, node.ty);
    const spr = this.chunkRenders.get(chunkKey(cx, cy))?.nodeSprites.get(node.id);
    if (!spr) return;
    spr.setTexture(this.nodeTextureKey(node));
    spr.setAngle(0);
    spr.setAlpha(
      node.charges <= 0 && !NODE_DEFS[node.kind].regenerates && !this.isRubbleNode(node.kind) ? 0.25 : 1
    );
  }

  private updateFogAroundPlayer(): boolean {
    const pt = this.worldToTile(this.player.x, this.player.y);
    const extraLights: Array<{ tx: number; ty: number; radius: number }> = [];
    for (const b of this.buildings) {
      const def = BUILDINGS[b.kind];
      if (!def.lightRadius) continue;
      if (isSmelterKind(b.kind) && !(b.processing && b.processing.queued > 0)) continue;
      if (b.kind === 'generator' && (b.fuelSec ?? 0) <= 0) continue;
      if ((b.kind === 'beacon' || b.kind === 'summit_relay') && this.powerCache.efficiency <= 0) continue;
      extraLights.push({ tx: b.tx, ty: b.ty, radius: def.lightRadius });
    }
    const discovered = this.fog.update(
      pt.tx,
      pt.ty,
      PLAYER_VISION_RADIUS,
      (cx, cy) => this.chunks.get(chunkKey(cx, cy)),
      extraLights
    );
    this.chunkRenders.forEach((cr) => {
      cr.fogDirty = true;
    });
    this.flushDirtyFogTextures();
    return discovered;
  }

  private flushDirtyFogTextures(): void {
    this.chunkRenders.forEach((cr, key) => {
      if (!cr.fogDirty) return;
      const chunk = this.chunks.get(key);
      if (chunk) {
        this.paintChunkFog(chunk, cr);
        cr.fogDirty = false;
      }
    });
  }

  private paintChunkFog(chunk: ChunkData, cr: ChunkRender): void {
    const ctx = cr.fogCtx;
    ctx.clearRect(0, 0, CHUNK_SIZE, CHUNK_SIZE);
    for (let ly = 0; ly < CHUNK_SIZE; ly++) {
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const st = chunk.fog[ly * CHUNK_SIZE + lx];
        if (st === 0) {
          ctx.fillStyle = 'rgba(11, 16, 14, 1)';
          ctx.fillRect(lx, ly, 1, 1);
        } else if (st === 1) {
          ctx.fillStyle = 'rgba(11, 16, 14, 0.50)';
          ctx.fillRect(lx, ly, 1, 1);
        }
      }
    }
    const tex = this.textures.get(cr.fogTexKey);
    if (tex && 'refresh' in tex && typeof tex.refresh === 'function') tex.refresh();
  }

  private recountExploredTiles(): void {
    let count = 0;
    this.chunks.forEach((chunk) => {
      for (let i = 0; i < chunk.fog.length; i++) if (chunk.fog[i] > 0) count++;
    });
    this.exploredTileCount = count;
  }

  private getFogStateAtTile(tx: number, ty: number): number {
    const { cx, cy, lx, ly } = tileToChunk(tx, ty);
    const chunk = this.chunks.get(chunkKey(cx, cy));
    return chunk ? chunk.fog[ly * CHUNK_SIZE + lx] : 0;
  }

  private worldToTile(wx: number, wy: number): { tx: number; ty: number } {
    return { tx: Math.floor(wx / TILE_SIZE), ty: Math.floor(wy / TILE_SIZE) };
  }

  private getTile(tx: number, ty: number): TileData | null {
    const { cx, cy, lx, ly } = tileToChunk(tx, ty);
    const chunk = this.chunks.get(chunkKey(cx, cy));
    return chunk ? chunk.tiles[ly * CHUNK_SIZE + lx] : null;
  }

  private findNodeAtTile(tx: number, ty: number): ResourceNode | null {
    const { cx, cy } = tileToChunk(tx, ty);
    const chunk = this.chunks.get(chunkKey(cx, cy));
    return chunk?.nodes.find((n) => n.tx === tx && n.ty === ty) ?? null;
  }

  private findLandmarkAtTile(tx: number, ty: number): Landmark | null {
    for (const chunk of this.chunks.values()) {
      for (const lm of chunk.landmarks) {
        if (tx >= lm.tx && tx < lm.tx + lm.width && ty >= lm.ty && ty < lm.ty + lm.height) return lm;
      }
    }
    return null;
  }

  private findBuildingAtTile(tx: number, ty: number): PlacedBuilding | null {
    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i];
      if (tx >= b.tx && tx < b.tx + b.width && ty >= b.ty && ty < b.ty + b.height) return b;
    }
    return null;
  }

  private clampCameraToMapBounds(): void {
    const cam = this.cameras.main;
    const pTile = this.worldToTile(this.player.x, this.player.y);
    if (isCaveCoord(pTile.tx, pTile.ty)) {
      const minX = (CAVE_CENTER_TX - 34) * TILE_SIZE;
      const maxX = (CAVE_CENTER_TX + 34) * TILE_SIZE;
      const minY = (CAVE_CENTER_TY - 34) * TILE_SIZE;
      const maxY = (CAVE_CENTER_TY + 34) * TILE_SIZE;
      const cx = Phaser.Math.Clamp(cam.midPoint.x, minX, maxX);
      const cy = Phaser.Math.Clamp(cam.midPoint.y, minY, maxY);
      if (cx !== cam.midPoint.x || cy !== cam.midPoint.y) cam.centerOn(cx, cy);
      return;
    }
    const maxPx = (SURFACE_BOUND + 8) * TILE_SIZE;
    const cx = Phaser.Math.Clamp(cam.midPoint.x, -maxPx, maxPx);
    const cy = Phaser.Math.Clamp(cam.midPoint.y, -maxPx, maxPx);
    if (cx !== cam.midPoint.x || cy !== cam.midPoint.y) cam.centerOn(cx, cy);
  }

  private isTileWalkable(tx: number, ty: number): boolean {
    if (!isCaveCoord(tx, ty) && !isInsideSurfaceBounds(tx, ty)) return false;
    const tile = this.getTile(tx, ty);
    if (!tile) return false;
    const b = this.findBuildingAtTile(tx, ty);
    if (b) {
      if (BUILDINGS[b.kind].solid) return false;
      if (b.kind === 'wood_path') return true;
    }
    if (!tile.walkable) return false;
    const node = this.findNodeAtTile(tx, ty);
    if (node && node.charges > 0 && NODE_DEFS[node.kind].solid) return false;
    if (this.findLandmarkAtTile(tx, ty)) return false;
    return true;
  }

  // ---- MINIMAP & WORLD MAP ----

  getPlayerTile(): { tx: number; ty: number; inCave: boolean } {
    const pt = this.worldToTile(this.player.x, this.player.y);
    return { tx: pt.tx, ty: pt.ty, inCave: isCaveCoord(pt.tx, pt.ty) };
  }

  drawMinimap(
    canvas: HTMLCanvasElement,
    fullWorld: boolean,
    view?: { offsetX?: number; offsetY?: number; radiusTiles?: number }
  ): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0b100e';
    ctx.fillRect(0, 0, w, h);

    const pTile = this.worldToTile(this.player.x, this.player.y);
    const inCave = isCaveCoord(pTile.tx, pTile.ty);
    const radiusTiles = fullWorld ? Math.max(20, Math.min(110, Math.round(view?.radiusTiles ?? 48))) : 26;
    const centerX = pTile.tx + (fullWorld ? Math.round(view?.offsetX ?? 0) : 0);
    const centerY = pTile.ty + (fullWorld ? Math.round(view?.offsetY ?? 0) : 0);
    const cellW = w / (radiusTiles * 2);
    const cellH = h / (radiusTiles * 2);

    for (let dy = -radiusTiles; dy < radiusTiles; dy++) {
      for (let dx = -radiusTiles; dx < radiusTiles; dx++) {
        const tx = centerX + dx;
        const ty = centerY + dy;
        const fog = this.getFogStateAtTile(tx, ty);
        if (fog === 0) continue;
        const tile = this.getTile(tx, ty);
        if (!tile) continue;
        let col = BIOMES[tile.biome].minimapColor;
        if (!inCave && !isInsideSurfaceBounds(tx, ty)) col = '#2a3033';
        else if (tile.terrain === 'water_deep') col = '#2e5770';
        else if (tile.terrain === 'water_shallow') col = '#4c7e98';
        else if (tile.terrain === 'cave_wall') col = '#1c1a24';
        else if (tile.terrain === 'cave_water') col = '#2e6880';
        else if (tile.terrain === 'cave_floor') col = '#4f4863';
        else if (tile.terrain === 'dirt') col = '#8c6f4e';
        else if (tile.terrain === 'snow_stone') col = '#c2cacb';

        ctx.fillStyle = col;
        ctx.fillRect(
          Math.floor((dx + radiusTiles) * cellW),
          Math.floor((dy + radiusTiles) * cellH),
          Math.ceil(cellW),
          Math.ceil(cellH)
        );
        if (fog === 1) {
          ctx.fillStyle = 'rgba(11, 16, 14, 0.36)';
          ctx.fillRect(
            Math.floor((dx + radiusTiles) * cellW),
            Math.floor((dy + radiusTiles) * cellH),
            Math.ceil(cellW),
            Math.ceil(cellH)
          );
        }
      }
    }

    if (!inCave) {
      const bx0 = (-SURFACE_BOUND - centerX + radiusTiles) * cellW;
      const by0 = (-SURFACE_BOUND - centerY + radiusTiles) * cellH;
      const bx1 = (SURFACE_BOUND + 1 - centerX + radiusTiles) * cellW;
      const by1 = (SURFACE_BOUND + 1 - centerY + radiusTiles) * cellH;
      ctx.strokeStyle = 'rgba(212, 163, 89, 0.45)';
      ctx.lineWidth = fullWorld ? 1.5 : 1;
      ctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    }

    this.chunks.forEach((chunk) => {
      for (const lm of chunk.landmarks) {
        if (!lm.discovered) continue;
        const lx = (lm.tx + lm.width / 2 - centerX + radiusTiles) * cellW;
        const ly = (lm.ty + lm.height / 2 - centerY + radiusTiles) * cellH;
        if (lx < 0 || ly < 0 || lx > w || ly > h) continue;
        ctx.fillStyle = lm.kind === 'abandoned_cabin' ? '#d4a359' : '#c9c0b1';
        ctx.fillRect(lx - 3, ly - 3, 6, 6);
      }
    });

    for (const b of this.buildings) {
      if (b.kind === 'wood_path') continue;
      const bx = (b.tx + b.width / 2 - centerX + radiusTiles) * cellW;
      const by = (b.ty + b.height / 2 - centerY + radiusTiles) * cellH;
      if (bx < 0 || by < 0 || bx > w || by > h) continue;
      ctx.fillStyle =
        b.kind === 'summit_relay'
          ? '#fff3a1'
          : b.kind === 'beacon'
            ? '#f2c977'
            : b.kind === 'fast_conveyor'
              ? '#9bd0e8'
              : b.kind === 'conveyor'
                ? '#a89f8d'
                : b.kind === 'battery_bank'
                  ? '#7be69c'
                  : b.kind === 'water_wheel' || b.kind === 'solar_panel' || b.kind === 'generator' || b.kind === 'wind_turbine'
                    ? '#7cb5c9'
                    : b.kind === 'campfire'
                      ? '#f09a35'
                      : b.kind === 'electric_furnace' || b.kind === 'assembler' || b.kind === 'quarry' || b.kind === 'drone_pad'
                        ? '#79d0f2'
                        : b.kind === 'greenhouse'
                          ? '#6bb864'
                          : b.kind === 'trading_post'
                            ? '#e6b85c'
                            : b.kind === 'furnace'
                              ? '#e07a47'
                              : b.kind === 'silo'
                                ? '#c49660'
                                : '#85c991';
      const sz = isBeltKind(b.kind) ? 3 : b.kind === 'summit_relay' ? 8 : b.kind === 'beacon' || b.kind === 'quarry' || b.kind === 'drone_pad' || b.kind === 'greenhouse' || b.kind === 'trading_post' ? 6 : 5;
      ctx.fillRect(bx - sz / 2, by - sz / 2, sz, sz);
    }

    const rawPx = (pTile.tx - centerX + radiusTiles) * cellW;
    const rawPy = (pTile.ty - centerY + radiusTiles) * cellH;
    const px = Phaser.Math.Clamp(rawPx, 7, w - 7);
    const py = Phaser.Math.Clamp(rawPy, 7, h - 7);
    ctx.fillStyle = '#0d1411';
    ctx.beginPath();
    ctx.arc(px, py, fullWorld ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c977';
    ctx.beginPath();
    ctx.arc(px, py, fullWorld ? 3.8 : 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // ---- SAVE / SERIALIZE ----

  private buildSaveData(): SaveDataV1 {
    const patches: SavedChunkPatch[] = [];
    this.chunks.forEach((chunk, key) => {
      let anyExplored = false;
      const fogArr = new Array<number>(chunk.fog.length);
      for (let i = 0; i < chunk.fog.length; i++) {
        fogArr[i] = chunk.fog[i] > 0 ? 1 : 0;
        if (chunk.fog[i] > 0) anyExplored = true;
      }
      const nodeStates: Record<string, { charges: number; depletedAt: number | null }> = {};
      for (const n of chunk.nodes) {
        if (n.charges !== n.maxCharges || n.depletedAt !== null) {
          nodeStates[n.id] = { charges: n.charges, depletedAt: n.depletedAt };
        }
      }
      const discoveredLandmarks = chunk.landmarks.filter((l) => l.discovered).map((l) => l.id);
      if (anyExplored || Object.keys(nodeStates).length > 0 || discoveredLandmarks.length > 0) {
        patches.push({ key, fog: fogArr, nodeStates, discoveredLandmarks });
      }
    });

    return {
      version: 7,
      savedAt: Date.now(),
      seed: this.seedString,
      gameSeconds: this.gameSeconds,
      player: { x: Math.round(this.player.x), y: Math.round(this.player.y), facing: this.player.facing },
      inventory: this.inventory.serialize(),
      backpackSlots: this.inventory.capacity,
      totalGathered: { ...this.totalGathered },
      discoveredBiomes: Array.from(this.discoveredBiomes),
      chunks: patches,
      tools: { ...this.tools },
      buildings: this.buildings.map((b) => ({
        ...b,
        storage: b.storage ? b.storage.map((s) => ({ ...s })) : undefined,
        beltItems: b.beltItems ? b.beltItems.map((it) => ({ ...it })) : undefined,
        buffer: b.buffer ? b.buffer.map((bf) => ({ ...bf })) : undefined,
        processing: b.processing
          ? { ...b.processing, readyOutputs: b.processing.readyOutputs.map((o) => ({ ...o })) }
          : null,
      })),
      totalCrafted: this.totalCrafted,
      beltDeliveredCount: this.beltDeliveredCount,
      tonicRemainingSec: this.tonicRemainingSec > 0 ? this.tonicRemainingSec : undefined,
      weather: this.weather,
      weatherTimerSec: this.weatherTimerSec,
      storedEnergyKwh: this.storedEnergyKwh > 0 ? this.storedEnergyKwh : undefined,
      credits: this.credits > 0 ? this.credits : undefined,
      tradeContracts: this.tradeContracts.map((c) => ({ ...c })),
      contractsCompleted: this.contractsCompleted > 0 ? this.contractsCompleted : undefined,
      ridingVehicle: this.ridingVehicle || undefined,
      caveReturnTile: this.caveReturnTile ?? undefined,
    };
  }

  async saveNow(silent = false): Promise<boolean> {
    const ok = await saveGame(this.buildSaveData());
    if (!silent) this.callbacks.onToast(ok ? 'Game saved' : 'Could not save progress');
    return ok;
  }

  // ---- SNAPSHOT ----

  getSnapshot(): HudSnapshot {
    const pt = this.worldToTile(this.player.x, this.player.y);
    const tile = this.getTile(pt.tx, pt.ty);
    const biomeName = tile ? BIOMES[tile.biome].name : 'Starting Valley';

    const dayNumber = Math.floor(this.gameSeconds / DAY_LENGTH_SEC) + 1;
    const dayPhase = (this.gameSeconds % DAY_LENGTH_SEC) / DAY_LENGTH_SEC;
    const totalMinutes = Math.floor(dayPhase * 24 * 60);
    const hr24 = Math.floor(totalMinutes / 60) % 24;
    const min = totalMinutes % 60;
    const ampm = hr24 >= 12 ? 'PM' : 'AM';
    const hr12 = hr24 % 12 === 0 ? 12 : hr24 % 12;
    const timeLabel = `${hr12}:${String(min).padStart(2, '0')} ${ampm}`;

    const selectedBuilding = this.player.targetBuildingId
      ? this.buildings.find((b) => b.id === this.player.targetBuildingId) ?? null
      : null;

    let selectedTarget: TargetInfo | null = null;
    if (selectedBuilding) {
      const def = BUILDINGS[selectedBuilding.kind];
      const procReady = selectedBuilding.processing?.readyOutputs.reduce((acc, o) => acc + o.qty, 0) ?? 0;
      const bufReady = isExtractorKind(selectedBuilding.kind)
        ? selectedBuilding.buffer?.reduce((acc, o) => acc + o.qty, 0) ?? 0
        : 0;
      const readyCount = procReady + bufReady;
      const queued = selectedBuilding.processing?.queued ?? 0;

      let subtitle = def.station ? 'Placed Station' : 'Camp Structure';
      let progress = 0;
      let isGathering = false;

      if (selectedBuilding.kind === 'drone_pad') {
        subtitle = selectedBuilding.droneStatus || (this.powerCache.efficiency <= 0 ? 'No Power' : 'Standby');
      } else if (selectedBuilding.kind === 'greenhouse') {
        const crop = GREENHOUSE_CROPS.find((c) => c.id === (selectedBuilding.cropId ?? 'berries')) ?? GREENHOUSE_CROPS[0];
        subtitle =
          this.powerCache.efficiency <= 0
            ? `No Power · ${RESOURCES[crop.id].name}`
            : `Growing ${RESOURCES[crop.id].name}`;
        progress = crop.growSec ? (selectedBuilding.extractElapsed ?? 0) / crop.growSec : 0;
        isGathering = this.powerCache.efficiency > 0;
      } else if (selectedBuilding.kind === 'trading_post') {
        subtitle = `${this.credits} Credits · ${this.tradeContracts.length} open orders`;
      } else if (selectedBuilding.kind === 'quarry') {
        subtitle =
          this.powerCache.efficiency <= 0
            ? 'No Power · Bedrock Drill Paused'
            : `Deep Core Mining (${Math.round(this.powerCache.efficiency * 100)}%)`;
        progress = selectedBuilding.extractDuration
          ? (selectedBuilding.extractElapsed ?? 0) / selectedBuilding.extractDuration
          : 0;
        isGathering = this.powerCache.efficiency > 0;
      } else if (selectedBuilding.kind === 'auto_miner' || selectedBuilding.kind === 'auto_harvester') {
        const resName = selectedBuilding.extractResourceId ? RESOURCES[selectedBuilding.extractResourceId].name : 'Resource';
        subtitle =
          this.powerCache.efficiency <= 0
            ? `No Power · ${resName}`
            : `Extracting ${resName} (${Math.round(this.powerCache.efficiency * 100)}%)`;
        progress = selectedBuilding.extractDuration
          ? (selectedBuilding.extractElapsed ?? 0) / selectedBuilding.extractDuration
          : 0;
        isGathering = this.powerCache.efficiency > 0;
      } else if (selectedBuilding.kind === 'generator') {
        const f = Math.ceil(selectedBuilding.fuelSec ?? 0);
        subtitle = f > 0 ? `Generating +18 kW · ${f}s fuel` : 'Empty — add Charcoal or Wood';
      } else if (selectedBuilding.kind === 'water_wheel') {
        subtitle = this.weather === 'rain' ? 'Rain Boost · +16 kW' : 'Hydro Power · +12 kW';
      } else if (selectedBuilding.kind === 'battery_bank') {
        const pct = this.powerCache.batteryCapacityKwh > 0
          ? Math.round((this.storedEnergyKwh / this.powerCache.batteryCapacityKwh) * 100)
          : 0;
        subtitle = `${pct}% charged · ${this.storedEnergyKwh.toFixed(1)}/${this.powerCache.batteryCapacityKwh} kWh`;
      } else if (selectedBuilding.kind === 'solar_panel') {
        const isDay = dayPhase >= 0.10 && dayPhase <= 0.78;
        const mult = this.weather === 'rain' ? 0.45 : this.weather === 'snow' ? 0.6 : this.weather === 'overcast' ? 0.7 : 1.0;
        const kw = isDay ? Math.max(2, Math.round(8 * mult)) : 3;
        subtitle = isDay ? `${WEATHER_LABELS[this.weather]} · +${kw} kW` : 'Twilight · +3 kW';
      } else if (selectedBuilding.kind === 'wind_turbine') {
        const tile = this.getTile(selectedBuilding.tx, selectedBuilding.ty);
        const ridge = tile && (tile.biome === 'rocky_foothills' || tile.biome === 'alpine');
        const mult = this.weather === 'snow' ? 1.45 : this.weather === 'rain' ? 1.35 : this.weather === 'overcast' ? 1.25 : 1.0;
        const kw = Math.round((ridge ? 22 : 15) * mult);
        subtitle = ridge ? `Ridge Bonus · +${kw} kW` : `Wind Power · +${kw} kW`;
      } else if (selectedBuilding.kind === 'beacon' || selectedBuilding.kind === 'summit_relay') {
        subtitle =
          this.powerCache.efficiency <= 0
            ? 'No Power · Offline'
            : selectedBuilding.kind === 'summit_relay'
              ? 'Summit Online · Full Signal Hub'
              : 'Signal Online · Fast Travel Anchor';
      } else if (isBeltKind(selectedBuilding.kind)) {
        const label = selectedBuilding.kind === 'fast_conveyor' ? 'Express · ' : '';
        subtitle = `${label}Facing ${selectedBuilding.dir ?? 'right'} · ${selectedBuilding.beltItems?.length ?? 0} on belt`;
      } else if (selectedBuilding.kind === 'water_pump') {
        subtitle =
          this.powerCache.efficiency <= 0
            ? 'No Power · Intake Paused'
            : `Pumping Freshwater (${Math.round(this.powerCache.efficiency * 100)}%)`;
        progress = selectedBuilding.extractDuration
          ? (selectedBuilding.extractElapsed ?? 0) / selectedBuilding.extractDuration
          : 0;
        isGathering = this.powerCache.efficiency > 0;
      } else if (selectedBuilding.kind === 'sorter') {
        const fName = selectedBuilding.filterResourceId ? RESOURCES[selectedBuilding.filterResourceId].name : 'Any';
        subtitle = `Filter: ${fName} → ${selectedBuilding.dir ?? 'right'}`;
      } else if (selectedBuilding.kind === 'inserter') {
        subtitle =
          this.powerCache.efficiency <= 0
            ? `No Power · Facing ${selectedBuilding.dir ?? 'right'}`
            : `Active · Facing ${selectedBuilding.dir ?? 'right'}`;
      } else if (queued > 0 && selectedBuilding.processing) {
        const noPwr = (selectedBuilding.kind === 'electric_furnace' || selectedBuilding.kind === 'assembler') && this.powerCache.efficiency <= 0;
        subtitle = noPwr ? `No Power (${queued} queued)` : `Working (${queued} left)`;
        progress = selectedBuilding.processing.elapsed / selectedBuilding.processing.duration;
        isGathering = !noPwr;
      } else if (readyCount > 0) {
        subtitle = `${readyCount} ready to collect`;
      } else if (isStorageKind(selectedBuilding.kind)) {
        subtitle = `${selectedBuilding.storage?.length ?? 0}/${def.storageSlots ?? 16} slots used`;
      }

      selectedTarget = {
        kind: 'building',
        id: selectedBuilding.id,
        name: def.name,
        subtitle,
        description: def.description,
        gatherProgress: progress,
        isGathering,
        canGather: false,
        buildingKind: selectedBuilding.kind,
        buildingStation: def.station,
        readyOutputCount: readyCount,
        rotatable: def.rotatable,
        dir: selectedBuilding.dir,
      };
    } else if (this.selectedLandmark) {
      selectedTarget = {
        kind: 'landmark',
        id: this.selectedLandmark.id,
        name: this.selectedLandmark.name,
        subtitle:
          this.selectedLandmark.kind === 'cave_entrance'
            ? 'Underground Cavern Access'
            : this.selectedLandmark.kind === 'cave_exit'
              ? 'Return to Daylight'
              : this.selectedLandmark.discovered
                ? 'Discovered Landmark'
                : 'Unexplored Structure',
        description: this.selectedLandmark.description,
        gatherProgress: 0,
        isGathering: false,
        canGather: false,
        landmarkKind: this.selectedLandmark.kind,
      };
    } else {
      const node = this.getActiveTargetNode();
      if (node) {
        const def = NODE_DEFS[node.kind];
        const regenRemainingSec =
          node.charges <= 0 && def.regenerates && node.depletedAt !== null
            ? Math.max(0, Math.ceil(node.depletedAt + def.regenSec - this.gameSeconds))
            : undefined;
        selectedTarget = {
          kind: node.kind === 'water_edge' ? 'water' : 'node',
          id: node.id,
          name: def.name,
          subtitle: node.charges <= 0 ? (def.regenerates ? 'Regrowing' : 'Depleted') : def.biomeNote,
          iconResourceId: def.resourceId,
          charges: node.kind === 'water_edge' ? undefined : node.charges,
          maxCharges: node.kind === 'water_edge' ? undefined : node.maxCharges,
          regenRemainingSec,
          gatherProgress: this.player.state === 'gathering' ? this.player.gatherProgress : 0,
          isGathering: this.player.state === 'gathering',
          canGather: node.charges > 0,
        };
      }
    }

    const cabinFound = Array.from(this.chunks.values()).some((c) =>
      c.landmarks.some((l) => l.kind === 'abandoned_cabin' && l.discovered)
    );
    const woodG = this.totalGathered.wood || 0;
    const stoneG = this.totalGathered.stone || 0;
    const floraG = (this.totalGathered.berries || 0) + (this.totalGathered.herbs || 0);
    const phase1Done = woodG >= 10 && stoneG >= 5 && floraG >= 3 && cabinFound && this.exploredTileCount >= 220;

    const hasWorkbench = this.hasWorkbenchBuilt();
    const hasFurnace = this.buildings.some((b) => b.kind === 'furnace');
    const hasCrate = this.buildings.some((b) => b.kind === 'storage_crate');
    const hasTool = this.tools.axeTier > 0 || this.tools.pickTier > 0;
    const copperIngots = this.totalGathered.copper_ingot || 0;
    const hasSawmill = this.buildings.some((b) => b.kind === 'sawmill');
    const phase2Done = hasTool && hasWorkbench && hasCrate && hasFurnace && copperIngots >= 1 && hasSawmill;

    const hasPowerGen = this.buildings.some(
      (b) => b.kind === 'water_wheel' || b.kind === 'solar_panel' || b.kind === 'generator' || b.kind === 'wind_turbine'
    );
    const hasExtractor = this.buildings.some((b) => b.kind === 'auto_miner' || b.kind === 'auto_harvester');
    const beltCount = this.buildings.filter((b) => isBeltKind(b.kind)).length;
    const circuitCount = this.totalGathered.circuit || 0;
    const phase3Done = hasPowerGen && hasExtractor && beltCount >= 5 && this.beltDeliveredCount >= 10 && circuitCount >= 1;

    const hasWind = this.buildings.some((b) => b.kind === 'wind_turbine');
    const hasAdvMachine = this.buildings.some((b) => b.kind === 'assembler' || b.kind === 'electric_furnace');
    const steelCount = this.totalGathered.steel_ingot || 0;
    const hasBeacon = this.buildings.some((b) => b.kind === 'beacon');
    const processorCount = this.totalGathered.processor || 0;
    const phase4Done = hasWind && hasAdvMachine && steelCount >= 1 && hasBeacon && processorCount >= 1;

    const alloyCount = this.totalGathered.alpine_alloy || 0;
    const hasQuarry = this.buildings.some((b) => b.kind === 'quarry');
    const hasBatteryBank = this.buildings.some((b) => b.kind === 'battery_bank');
    const hasCrystalTool = this.tools.axeTier >= 5 || this.tools.pickTier >= 5;
    const summitActive = this.buildings.some((b) => b.kind === 'summit_relay') && this.powerCache.efficiency > 0;
    const phase5Done = alloyCount >= 1 && hasQuarry && hasBatteryBank && hasCrystalTool && summitActive;

    const hasTradingPost = this.buildings.some((b) => b.kind === 'trading_post');
    const hasGreenhouse = this.buildings.some((b) => b.kind === 'greenhouse');
    const hasDronePad = this.buildings.some((b) => b.kind === 'drone_pad');
    const phase6Done = hasTradingPost && hasGreenhouse && hasDronePad && this.contractsCompleted >= 2 && this.credits >= 250;

    const phase1Objectives: ObjectiveItem[] = [
      { id: 'wood', label: 'Gather wood', progress: `${Math.min(woodG, 10)}/10`, done: woodG >= 10 },
      { id: 'stone', label: 'Mine granite stone', progress: `${Math.min(stoneG, 5)}/5`, done: stoneG >= 5 },
      { id: 'flora', label: 'Forage berries or herbs', progress: `${Math.min(floraG, 3)}/3`, done: floraG >= 3 },
      { id: 'cabin', label: 'Find the old cabin', progress: cabinFound ? 'Found' : 'NW', done: cabinFound },
      { id: 'explore', label: 'Chart the valley', progress: `${Math.min(this.exploredTileCount, 220)}/220`, done: this.exploredTileCount >= 220 },
    ];

    const phase2Objectives: ObjectiveItem[] = [
      { id: 'tool', label: 'Craft a tool', progress: hasTool ? 'Done' : '0/1', done: hasTool },
      { id: 'wb', label: 'Build a Workbench', progress: hasWorkbench ? 'Done' : '0/1', done: hasWorkbench },
      { id: 'crate', label: 'Place a Storage Crate', progress: hasCrate ? 'Done' : '0/1', done: hasCrate },
      { id: 'furnace', label: 'Build a Stone Furnace', progress: hasFurnace ? 'Done' : '0/1', done: hasFurnace },
      { id: 'smelt', label: 'Smelt Copper Ingot', progress: `${Math.min(copperIngots, 1)}/1`, done: copperIngots >= 1 },
      { id: 'sawmill', label: 'Build a Sawmill', progress: hasSawmill ? 'Done' : '0/1', done: hasSawmill },
    ];

    const phase3Objectives: ObjectiveItem[] = [
      { id: 'pwr', label: 'Build a power source', progress: hasPowerGen ? 'Done' : '0/1', done: hasPowerGen },
      { id: 'ext', label: 'Place Miner or Harvester', progress: hasExtractor ? 'Done' : '0/1', done: hasExtractor },
      { id: 'belts', label: 'Lay 5 Conveyor Belts', progress: `${Math.min(beltCount, 5)}/5`, done: beltCount >= 5 },
      { id: 'deliv', label: 'Automate 10 deliveries', progress: `${Math.min(this.beltDeliveredCount, 10)}/10`, done: this.beltDeliveredCount >= 10 },
      { id: 'circ', label: 'Craft a Circuit Board', progress: `${Math.min(circuitCount, 1)}/1`, done: circuitCount >= 1 },
    ];

    const phase4Objectives: ObjectiveItem[] = [
      { id: 'wind', label: 'Build a Wind Turbine', progress: hasWind ? 'Done' : '0/1', done: hasWind },
      { id: 'adv', label: 'Electric Furnace / Assembler', progress: hasAdvMachine ? 'Done' : '0/1', done: hasAdvMachine },
      { id: 'steel', label: 'Smelt Steel Ingot', progress: `${Math.min(steelCount, 1)}/1`, done: steelCount >= 1 },
      { id: 'beacon', label: 'Raise a Radio Beacon', progress: hasBeacon ? 'Done' : '0/1', done: hasBeacon },
      { id: 'core', label: 'Craft a Control Core', progress: `${Math.min(processorCount, 1)}/1`, done: processorCount >= 1 },
    ];

    const phase5Objectives: ObjectiveItem[] = [
      { id: 'alloy', label: 'Smelt Alpine Alloy', progress: `${Math.min(alloyCount, 1)}/1`, done: alloyCount >= 1 },
      { id: 'bank', label: 'Place a Capacitor Bank', progress: hasBatteryBank ? 'Done' : '0/1', done: hasBatteryBank },
      { id: 'quarry', label: 'Build a Deep Quarry', progress: hasQuarry ? 'Done' : '0/1', done: hasQuarry },
      { id: 'ctool', label: 'Forge a Crystal tool', progress: hasCrystalTool ? 'Done' : '0/1', done: hasCrystalTool },
      { id: 'summit', label: 'Power a Summit Relay', progress: summitActive ? 'Online' : '0/1', done: summitActive },
    ];

    const phase6Objectives: ObjectiveItem[] = [
      { id: 'trade', label: 'Build a Trading Post', progress: hasTradingPost ? 'Done' : '0/1', done: hasTradingPost },
      { id: 'gh', label: 'Build Alpine Greenhouse', progress: hasGreenhouse ? 'Done' : '0/1', done: hasGreenhouse },
      { id: 'drone', label: 'Launch a Drone Pad', progress: hasDronePad ? 'Done' : '0/1', done: hasDronePad },
      { id: 'ct', label: 'Complete 2 Contracts', progress: `${Math.min(this.contractsCompleted, 2)}/2`, done: this.contractsCompleted >= 2 },
      { id: 'cr', label: 'Hold 250 Credits', progress: `${Math.min(this.credits, 250)}/250`, done: this.credits >= 250 },
    ];

    const phaseTitle = phase6Done
      ? 'Backcountry Legend'
      : phase5Done
        ? 'Outpost Network'
        : phase4Done
          ? 'Summit Relay'
          : phase3Done
            ? 'Alpine Expedition'
            : phase2Done
              ? 'Automation Network'
              : phase1Done
                ? 'Outpost Foundations'
                : 'First Steps';

    const objectives = phase5Done
      ? phase6Objectives
      : phase4Done
        ? phase5Objectives
        : phase3Done
          ? phase4Objectives
          : phase2Done
            ? phase3Objectives
            : phase1Done
              ? phase2Objectives
              : [...phase1Objectives.slice(0, 3), ...phase2Objectives.slice(0, 2)];

    return {
      mode: this.mode,
      seed: this.seedString,
      gameSeconds: this.gameSeconds,
      dayNumber,
      timeLabel,
      biomeName,
      wood: this.inventory.count('wood'),
      stone: this.inventory.count('stone'),
      berries: this.inventory.count('berries'),
      copper: this.inventory.count('copper'),
      usedSlots: this.inventory.getUsedSlots(),
      capacity: this.inventory.capacity,
      inventory: this.inventory.serialize(),
      selectedTarget,
      objectives,
      exploredTiles: this.exploredTileCount,
      muted: this.audio.muted,
      volume: this.audio.volume,
      playerTile: pt,
      tools: { ...this.tools },
      hasWorkbench,
      totalCrafted: this.totalCrafted,
      buildModeKind: this.buildModeKind,
      buildModeDir: this.buildModeDir,
      buildPreviewTile: this.buildPreviewTile,
      buildPreviewValid: this.buildPreviewValid,
      buildings: this.buildings.map((b) => ({
        ...b,
        storage: b.storage ? b.storage.map((s) => ({ ...s })) : undefined,
        beltItems: b.beltItems ? b.beltItems.map((it) => ({ ...it })) : undefined,
        buffer: b.buffer ? b.buffer.map((bf) => ({ ...bf })) : undefined,
        processing: b.processing
          ? { ...b.processing, readyOutputs: b.processing.readyOutputs.map((o) => ({ ...o })) }
          : null,
      })),
      selectedBuilding: selectedBuilding
        ? {
            ...selectedBuilding,
            storage: selectedBuilding.storage ? selectedBuilding.storage.map((s) => ({ ...s })) : undefined,
            beltItems: selectedBuilding.beltItems ? selectedBuilding.beltItems.map((it) => ({ ...it })) : undefined,
            buffer: selectedBuilding.buffer ? selectedBuilding.buffer.map((bf) => ({ ...bf })) : undefined,
            processing: selectedBuilding.processing
              ? {
                  ...selectedBuilding.processing,
                  readyOutputs: selectedBuilding.processing.readyOutputs.map((o) => ({ ...o })),
                }
              : null,
          }
        : null,
      phaseTitle,
      power: { ...this.powerCache },
      beltDeliveredCount: this.beltDeliveredCount,
      devMode: this.devMode,
      tonicRemainingSec: this.tonicRemainingSec,
      weather: this.weather,
      weatherLabel: WEATHER_LABELS[this.weather],
      summitActive,
      credits: this.credits,
      tradeContracts: this.tradeContracts.map((c) => ({ ...c })),
      contractsCompleted: this.contractsCompleted,
      ridingVehicle: this.ridingVehicle,
      inCave: isCaveCoord(pt.tx, pt.ty),
    };
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshot(this.getSnapshot());
  }
}

export { hashCoords };
