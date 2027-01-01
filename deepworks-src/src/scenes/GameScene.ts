import Phaser from 'phaser';
import { TEXTURE_KEYS } from '../../assets/sprites/PixelAssetFactory';
import type { PlacedWorldObject } from '../building/PlacedObjectManager';
import {
  PlacementController,
  type PlacementActivationSource,
  type PlacementInspection,
  type PlacementMode,
} from '../building/PlacementController';
import { getBiomeDef } from '../data/registries/BiomeRegistry';
import { getBuildingDef, getRotatedFootprint } from '../data/registries/BuildingRegistry';
import { getItemDef } from '../data/registries/ItemRegistry';
import { getTileDef, getTileMiningSpec, WALL_DEFINITIONS } from '../data/registries/TileRegistry';
import type { RotationDegrees } from '../data/types/building';
import type {
  DiscoveryLandmark,
  ExcavationPreviewSummary,
  ExplorationEffectModifiers,
  ExplorationUpgradeId,
  InteractionMode,
  ZoomTierId,
} from '../data/types/exploration';
import {
  dirToVec,
  rotationToDir,
  type BeltDragPreview,
  type BlueprintPlacementPreview,
} from '../data/types/logistics';
import {
  getFluidDef,
  isPipeBuildingId,
  type PipeDragPreview,
} from '../data/types/fluids';
import {
  isCableBuildingId,
  type CableDragPreview,
} from '../data/types/power';
import type { PlayerSaveSnapshot } from '../data/types/save';
import { TileId } from '../data/types/world';
import type { GameManager } from '../game/GameManager';
import type { GestureEventPayload } from '../input/TouchControls';
import { getNetworkColorHex } from '../logistics/FactoryAnalytics';
import { isBeltBuildingId } from '../logistics/TransportInterface';
import { MACHINE_STATE_LABELS } from '../machines/MachineInstance';
import { getPowerNetworkColorHex } from '../power/PowerManager';
import { Player, type CollectedResourceEntry } from '../player/Player';
import { ChunkRenderer } from '../rendering/ChunkRenderer';
import { getBuildingTextureKey } from '../rendering/PixelBuildingSprites';
import { RENDER_LAYERS } from '../rendering/RenderingManager';
import { ResourceDepositManager } from '../world/ResourceDepositManager';
import type { UnsubscribeFn } from './sceneTypes';

export interface GameSceneLaunchData {
  playerSnapshot?: PlayerSaveSnapshot;
}

export type InspectedTarget =
  | { kind: 'object'; objectId: string }
  | { kind: 'landmark'; landmarkId: string }
  | { kind: 'tile'; tx: number; ty: number }
  | null;

export interface WorldHudDiagnostics {
  worldName: string;
  seed: number;
  biomeName: string;
  biomeBadgeColor: string;
  depthTiles: number;
  interactionMode: InteractionMode;
  zoom: number;
  zoomTier: ZoomTierId;
  selectedHotbarIndex: number;
  inventoryUsedSlots: number;
  inventoryCapacity: number;
  inventoryRevision: number;
  collectedResources: CollectedResourceEntry[];
  totalResources: number;
  explorationModifiers: ExplorationEffectModifiers;
  unlockedUpgradeCount: number;
  excavationQueueCount: number;
  excavationPreview: ExcavationPreviewSummary | null;
  discoveredLandmarkCount: number;
  totalLandmarkCount: number;
  discoveredSectorCount: number;
  surveyedSectorCount: number;
  interactionPrompt: string | null;
  placementMode: PlacementMode;
  placementBuildingId: string | null;
  placementBuildingName: string | null;
  placementFootprint: string | null;
  placementRotation: RotationDegrees;
  placementRotatable: boolean;
  placementValid: boolean;
  placementCanAfford: boolean;
  placementStatusText: string | null;
  placementTargetTx: number;
  placementTargetTy: number;
  focusX: number;
  focusY: number;
  probeTileX: number;
  probeTileY: number;
  probeTileName: string;
  probeWallName: string;
  probeBiomeName: string;
  probeChunkCoord: string;
  loadedChunks: number;
  visibleChunks: number;
  queuedChunks: number;
  modifiedChunks: number;
  avgGenMs: number;
  avgRenderMs: number;
  unlimitedResourcesEnabled: boolean;
  activeMachineCount: number;
  inspectedTarget: InspectedTarget;
  logisticsOverlayEnabled: boolean;
  utilityOverlayEnabled: boolean;
  hazardOverlayEnabled: boolean;
  activeHazardAlerts: number;
  criticalHazardAlerts: number;
  threatCreatureCount: number;
  beltDragPreview: BeltDragPreview | null;
  cableDragPreview: CableDragPreview | null;
  pipeDragPreview: PipeDragPreview | null;
  blueprintPreview: BlueprintPlacementPreview | null;
  activeBlueprintName: string | null;
  blockedBeltCount: number;
  itemsInTransit: number;
  activeResearchPct?: number;
  activeResearchName?: string | null;
  unreadResearchCount?: number;
}

interface ChipParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: number;
}

interface AmbientMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  size: number;
  color: number;
  phase: number;
}

interface ScanWaveEffect {
  x: number;
  y: number;
  maxRadiusPx: number;
  age: number;
  duration: number;
  color: number;
}

interface FloatingNotice {
  text: Phaser.GameObjects.Text;
  vy: number;
  life: number;
}

interface PlacedVisualEntry {
  sprite: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Image;
  buildingId: string;
  baseIntensity: number;
  baseScale: number;
  flicker: boolean;
  isMachine: boolean;
  damaged: boolean;
}

export class GameScene extends Phaser.Scene {
  private readonly app: GameManager;
  readonly placement = new PlacementController();

  /**
   * Operational resource & hotbar inventory container (NO character sprite, NO physics, NO reach limit).
   */
  private playerModel: Player | null = null;
  private chunkRenderer: ChunkRenderer | null = null;

  private backdropGfx: Phaser.GameObjects.Graphics | null = null;
  private fogGfx: Phaser.GameObjects.Graphics | null = null;
  private creatureGfx: Phaser.GameObjects.Graphics | null = null;
  private beltItemGfx: Phaser.GameObjects.Graphics | null = null;
  private ambientGfx: Phaser.GameObjects.Graphics | null = null;
  private landmarkGfx: Phaser.GameObjects.Graphics | null = null;
  private logisticsOverlayGfx: Phaser.GameObjects.Graphics | null = null;
  private utilityOverlayGfx: Phaser.GameObjects.Graphics | null = null;
  private hazardOverlayGfx: Phaser.GameObjects.Graphics | null = null;
  private excavationGfx: Phaser.GameObjects.Graphics | null = null;
  private scanWaveGfx: Phaser.GameObjects.Graphics | null = null;
  private previewGfx: Phaser.GameObjects.Graphics | null = null;
  private previewSprite: Phaser.GameObjects.Image | null = null;
  private targetGfx: Phaser.GameObjects.Graphics | null = null;
  private particleGfx: Phaser.GameObjects.Graphics | null = null;
  private lightingOverlay: Phaser.GameObjects.Graphics | null = null;
  private beaconSprite: Phaser.GameObjects.Image | null = null;
  private beaconGlow: Phaser.GameObjects.Image | null = null;

  private readonly placedSprites = new Map<string, PlacedVisualEntry>();
  private readonly particles: ChipParticle[] = [];
  private readonly ambientMotes: AmbientMote[] = [];
  private readonly scanWaves: ScanWaveEffect[] = [];
  private readonly floatingNotices: FloatingNotice[] = [];

  private interactionMode: InteractionMode = 'select';
  private inspectedTarget: InspectedTarget = null;
  private dragBoxStartTile: { tx: number; ty: number } | null = null;
  private dragBoxEndTile: { tx: number; ty: number } | null = null;
  private pendingExcavationPreview: ExcavationPreviewSummary | null = null;
  private isDraggingPan = false;

  private logisticsOverlayEnabled = false;
  private utilityOverlayEnabled = false;
  private hazardOverlayEnabled = false;
  private pendingBeltDragPreview: BeltDragPreview | null = null;
  private dragBeltStartTile: { tx: number; ty: number } | null = null;
  private dragBeltEndTile: { tx: number; ty: number } | null = null;
  private pendingCableDragPreview: CableDragPreview | null = null;
  private dragCableStartTile: { tx: number; ty: number } | null = null;
  private dragCableEndTile: { tx: number; ty: number } | null = null;
  private pendingPipeDragPreview: PipeDragPreview | null = null;
  private dragPipeStartTile: { tx: number; ty: number } | null = null;
  private dragPipeEndTile: { tx: number; ty: number } | null = null;
  private activeBlueprintId: string | null = null;
  private blueprintRotation: RotationDegrees = 0;
  private pendingBlueprintPreview: BlueprintPlacementPreview | null = null;
  private bpCaptureStart: { tx: number; ty: number } | null = null;
  private bpCaptureEnd: { tx: number; ty: number } | null = null;

  private lastProbeTile = { tx: 0, ty: 0 };
  private simulationTick = 0;
  private autosaveAccumSec = 0;
  private machineRefreshAccumSec = 0;
  private machineParticleAccumSec = 0;
  private fogRefreshAccumSec = 0;
  private hudRefreshAccumSec = 1;
  private lastAmbientBiomeId = -1;
  private lastFogVersion = -1;
  private lastFogCamKey = '';
  private statusBannerTimer = 0;
  private statusBannerText: string | null = null;
  private lastBackdropDepthBucket = -1;
  private inventoryRevision = 1;
  private worldPropsDirty = true;
  private unbindAction: UnsubscribeFn | null = null;
  private keyDownHandler: ((ev: KeyboardEvent) => void) | null = null;
  private visibilityHandler: (() => void) | null = null;
  private pageHideHandler: (() => void) | null = null;

  constructor(app: GameManager) {
    super({ key: 'GameScene' });
    this.app = app;
  }

  create(launchData?: GameSceneLaunchData): void {
    this.app.setState('WORLD_EXPLORE');
    this.app.rendering.configurePixelCamera(this.cameras.main);
    this.placement.cancelMode();
    this.particles.length = 0;
    this.scanWaves.length = 0;
    this.ambientMotes.length = 0;
    this.interactionMode = 'select';
    this.inspectedTarget = null;
    this.dragBoxStartTile = null;
    this.dragBoxEndTile = null;
    this.pendingExcavationPreview = null;
    this.pendingBeltDragPreview = null;
    this.dragBeltStartTile = null;
    this.dragBeltEndTile = null;
    this.pendingCableDragPreview = null;
    this.dragCableStartTile = null;
    this.dragCableEndTile = null;
    this.pendingPipeDragPreview = null;
    this.dragPipeStartTile = null;
    this.dragPipeEndTile = null;
    this.activeBlueprintId = null;
    this.blueprintRotation = 0;
    this.pendingBlueprintPreview = null;
    this.bpCaptureStart = null;
    this.bpCaptureEnd = null;
    this.inventoryRevision = 1;
    this.worldPropsDirty = true;
    this.lastFogVersion = -1;
    this.lastFogCamKey = '';

    const worldSize = this.app.world.getWorldPixelSize();
    const defaultSpawn = this.app.world.getSpawnPosition();
    const beaconPos = this.app.world.getOutpostBeaconPosition();

    this.playerModel = new Player(defaultSpawn.x, defaultSpawn.y);
    this.playerModel.setRespawnPoint(beaconPos.x, beaconPos.y);
    if (launchData?.playerSnapshot) {
      this.playerModel.loadSnapshot(launchData.playerSnapshot);
    } else {
      this.playerModel.seedStarterLoadout();
    }

    // Consume pending camera state from Save v7 (or default centered on Abandoned Outpost)
    const pendingCam = this.app.world.consumePendingCameraState();
    const startFocusX = pendingCam?.focusX ?? defaultSpawn.x;
    const startFocusY = pendingCam?.focusY ?? defaultSpawn.y - 24;
    const startZoom = pendingCam?.zoom ?? 1.75;

    // Pre-generate outpost neighborhood chunks immediately
    this.app.world.stepSimulation(
      startFocusX,
      startFocusY,
      0,
      0,
      3,
      2,
      this.app.saveManager
    );

    // Ensure starter outpost fog is revealed even on older migrated worlds
    if (this.app.world.fogOfWar.countDiscoveredCells() === 0) {
      this.app.world.revealInitialOutpostFog();
    }

    this.backdropGfx = this.add.graphics().setDepth(RENDER_LAYERS.BACKGROUND_SKY).setScrollFactor(0);
    this.lastBackdropDepthBucket = -1;
    this.app.rendering.updateDepthBackdrop(
      this.backdropGfx,
      this.scale.width,
      this.scale.height,
      startFocusY / Math.max(1, worldSize.heightPx)
    );

    this.chunkRenderer = new ChunkRenderer(this);
    this.chunkRenderer.syncVisibleChunks(
      this.app.world,
      startFocusX,
      startFocusY,
      this.app.getDevOverlays(),
      24
    );

    // Outpost beacon marker in the shelter
    this.beaconSprite = this.add
      .image(beaconPos.x, beaconPos.y, TEXTURE_KEYS.OUTPOST_BEACON)
      .setOrigin(0.5, 1)
      .setDepth(RENDER_LAYERS.MACHINERY);
    this.beaconGlow = this.add
      .image(beaconPos.x, beaconPos.y - 22, TEXTURE_KEYS.HEADLAMP_GLOW)
      .setDepth(RENDER_LAYERS.LIGHTING_OVERLAY - 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x38bdf8)
      .setScale(1.35)
      .setAlpha(0.75);

    this.syncWorldProps();

    this.ambientGfx = this.add.graphics().setDepth(RENDER_LAYERS.PARTICLES - 1);
    this.creatureGfx = this.add.graphics().setDepth(RENDER_LAYERS.MACHINERY + 1);
    this.beltItemGfx = this.add.graphics().setDepth(RENDER_LAYERS.MACHINERY + 2);
    this.fogGfx = this.add.graphics().setDepth(RENDER_LAYERS.LIGHTING_OVERLAY + 1);
    this.landmarkGfx = this.add.graphics().setDepth(RENDER_LAYERS.LIGHTING_OVERLAY + 2);
    this.logisticsOverlayGfx = this.add.graphics().setDepth(RENDER_LAYERS.WORLD_CURSOR - 3);
    this.utilityOverlayGfx = this.add.graphics().setDepth(RENDER_LAYERS.WORLD_CURSOR - 2.5);
    this.hazardOverlayGfx = this.add.graphics().setDepth(RENDER_LAYERS.WORLD_CURSOR - 2.2);
    this.excavationGfx = this.add.graphics().setDepth(RENDER_LAYERS.WORLD_CURSOR - 2);
    this.scanWaveGfx = this.add.graphics().setDepth(RENDER_LAYERS.WORLD_CURSOR - 1);
    this.particleGfx = this.add.graphics().setDepth(RENDER_LAYERS.PARTICLES);
    this.previewGfx = this.add.graphics().setDepth(RENDER_LAYERS.WORLD_CURSOR);
    this.previewSprite = this.add
      .image(0, 0, 'dw_bldg_torch')
      .setDepth(RENDER_LAYERS.WORLD_CURSOR - 1)
      .setVisible(false);
    this.targetGfx = this.add.graphics().setDepth(RENDER_LAYERS.WORLD_CURSOR + 1);
    this.lightingOverlay = this.app.rendering.prepareLightingOverlay(
      this,
      this.scale.width,
      this.scale.height
    );

    // Seed gentle subterranean dust / spore motes around outpost
    for (let i = 0; i < 36; i++) {
      this.ambientMotes.push({
        x: startFocusX + (Math.random() - 0.5) * 480,
        y: startFocusY + (Math.random() - 0.5) * 280,
        vx: (Math.random() - 0.5) * 8,
        vy: 4 + Math.random() * 6,
        alpha: 0.16 + Math.random() * 0.25,
        size: Math.random() < 0.7 ? 1 : 2,
        color: Math.random() < 0.5 ? 0xfde68a : 0x67e8f9,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.app.camera.attach(this.cameras.main, worldSize);
    this.app.camera.setZoom(startZoom, false);
    this.app.camera.setFocusImmediate(startFocusX, startFocusY);

    this.app.input.bindCamera(
      this.app.camera,
      (delta, sx, sy) => {
        if (typeof sx === 'number' && typeof sy === 'number') {
          this.app.camera.zoomAtScreenPoint(this.app.camera.getZoom() + delta, sx, sy);
        } else {
          this.app.camera.adjustZoom(delta);
        }
      },
      (ratio, sx, sy) => {
        if (typeof sx === 'number' && typeof sy === 'number') {
          this.app.camera.zoomAtScreenPoint(this.app.camera.getCurrentZoom() * ratio, sx, sy);
        } else {
          this.app.camera.multiplyZoom(ratio);
        }
      }
    );

    this.app.input.setWorldGestureHandlers({
      onDragStart: (payload, button) => this.handleWorldDragStart(payload, button),
      onDragMove: (payload, button) => this.handleWorldDragMove(payload, button),
      onDragEnd: (payload, button, wasTap) => this.handleWorldDragEnd(payload, button, wasTap),
    });

    this.app.world.research.onTechCompleted = (tech) => {
      this.showStatusBanner(`Research complete: ${tech.name}`, 4.5);
      this.app.audio.playResearchComplete();
      this.app.ui.refreshBuildingModalIfOpen();
      this.hudRefreshAccumSec = 1;
    };
    this.app.world.research.onMilestoneAchieved = (title) => {
      this.showStatusBanner(`Milestone reached: ${title}`, 5.0);
      this.app.audio.playMilestone();
      this.hudRefreshAccumSec = 1;
    };

    // Autosave safely when mobile/desktop players switch tabs or background the app
    this.visibilityHandler = () => {
      if (document.visibilityState === 'hidden') {
        this.app.audio.stopAmbient();
        void this.saveNow();
      }
    };
    this.pageHideHandler = () => {
      this.app.audio.stopAmbient();
      void this.saveNow();
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
    window.addEventListener('pagehide', this.pageHideHandler);

    this.unbindAction = this.app.events.on('input:action-triggered', ({ action }) => {
      if (action === 'zoom-in') {
        this.app.camera.adjustZoom(0.25);
      } else if (action === 'zoom-out') {
        this.app.camera.adjustZoom(-0.25);
      } else if (action === 'mode-select') {
        this.setInteractionMode('select');
      } else if (action === 'mode-excavate') {
        this.setInteractionMode('excavate');
      } else if (action === 'mode-scan') {
        this.setInteractionMode('scan');
      } else if (action === 'recenter-outpost') {
        this.recenterOnOutpost();
      } else if (action === 'rotate-placement') {
        this.rotatePlacement();
      } else if (action === 'dismantle-mode') {
        this.toggleDismantleMode();
      } else if (action === 'toggle-inventory') {
        this.app.ui.toggleInventoryModal('inventory');
      } else if (action === 'toggle-crafting') {
        this.app.ui.toggleInventoryModal('crafting');
      } else if (action === 'toggle-building') {
        this.app.ui.toggleBuildingModal();
      } else if (action === 'toggle-tech') {
        this.app.ui.toggleTechModal();
      } else if (action === 'toggle-map') {
        this.app.ui.toggleMapDrawer();
      } else if (action === 'toggle-factory') {
        this.app.ui.toggleFactoryModal();
      } else if (action === 'toggle-blueprints') {
        this.app.ui.toggleBlueprintModal();
      } else if (action === 'toggle-logistics-overlay') {
        this.toggleLogisticsOverlay();
      } else if (action === 'toggle-utilities') {
        this.app.ui.toggleUtilitiesModal();
      } else if (action === 'toggle-utility-overlay') {
        this.toggleUtilityOverlay();
      } else if (action === 'toggle-environment') {
        this.app.ui.toggleEnvironmentModal();
      } else if (action === 'toggle-hazard-overlay') {
        this.toggleHazardOverlay();
      } else if (action === 'pause-menu') {
        if (this.pendingPipeDragPreview) {
          this.cancelPendingPipeDrag();
        } else if (this.pendingCableDragPreview) {
          this.cancelPendingCableDrag();
        } else if (this.pendingBeltDragPreview) {
          this.cancelPendingBeltDrag();
        } else if (this.interactionMode === 'blueprint_capture' || this.interactionMode === 'blueprint_place') {
          this.cancelBlueprintMode();
        } else if (this.pendingExcavationPreview) {
          this.cancelPendingExcavationPreview();
        } else if (this.app.ui.isModalOpen()) {
          this.app.ui.closeAllModals();
        } else if (this.interactionMode !== 'select' || this.placement.getMode() !== 'none') {
          this.setInteractionMode('select');
        } else if (this.inspectedTarget) {
          this.clearInspectedTarget();
        } else {
          void this.app.saveAndReturnToMainMenu();
        }
      }
    });

    this.keyDownHandler = (ev: KeyboardEvent) => {
      const target = ev.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (ev.key === 'F9' && this.app.getSettings().developerToolsEnabled) {
        this.app.ui.toggleDevInspector();
      } else if (/^[1-9]$/.test(ev.key) && !this.app.ui.isModalOpen()) {
        this.selectHotbarSlot(parseInt(ev.key, 10) - 1);
      }
    };
    window.addEventListener('keydown', this.keyDownHandler);

    this.showStatusBanner(
      'Abandoned Outpost · Drag to pan, pinch/scroll to zoom, tap structures to inspect',
      3.5
    );

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  // === Public API for GameManager & UI ===

  getPlayer(): Player | null {
    return this.playerModel;
  }

  getInteractionMode(): InteractionMode {
    return this.interactionMode;
  }

  getInspectedTarget(): InspectedTarget {
    return this.inspectedTarget;
  }

  clearInspectedTarget(): void {
    this.inspectedTarget = null;
    this.app.ui.refreshContextualInspector();
  }

  setInteractionMode(mode: InteractionMode): void {
    if (mode !== 'excavate') {
      this.dragBoxStartTile = null;
      this.dragBoxEndTile = null;
      this.pendingExcavationPreview = null;
    }
    if (mode !== 'place') {
      this.dragBeltStartTile = null;
      this.dragBeltEndTile = null;
      this.pendingBeltDragPreview = null;
      this.dragCableStartTile = null;
      this.dragCableEndTile = null;
      this.pendingCableDragPreview = null;
      this.dragPipeStartTile = null;
      this.dragPipeEndTile = null;
      this.pendingPipeDragPreview = null;
    }
    if (mode !== 'blueprint_capture') {
      this.bpCaptureStart = null;
      this.bpCaptureEnd = null;
    }
    if (mode !== 'blueprint_place') {
      this.activeBlueprintId = null;
      this.pendingBlueprintPreview = null;
    }
    if (
      mode === 'select' ||
      mode === 'excavate' ||
      mode === 'scan' ||
      mode === 'blueprint_capture' ||
      mode === 'blueprint_place'
    ) {
      this.placement.cancelMode();
    } else if (mode === 'dismantle') {
      this.placement.enterDismantleMode();
    }
    this.interactionMode = mode;
    this.app.audio.playUiClick();

    const hints: Record<InteractionMode, string> = {
      select: 'Select Mode · Tap structures or terrain to inspect · Drag to pan',
      excavate: 'Excavate Mode · Tap block or drag rectangle to queue excavation orders',
      scan: 'Survey Scanner · Tap anywhere to pulse geological scanner through fog',
      place: 'Build Mode · Drag cables/pipes/belts or drag to pan · Rotate (R) · Confirm',
      dismantle: 'Dismantle Mode · Tap structure to recover · Drag to pan view',
      blueprint_capture: 'Blueprint Capture · Drag a rectangle across structures to save a layout',
      blueprint_place: 'Blueprint Place · Tap target tile, Rotate (R), then Confirm build',
    };
    this.showStatusBanner(hints[mode], 2.2);
    this.app.ui.refreshContextualInspector();
  }

  getNearbyStorageObject(): PlacedWorldObject | null {
    const storages = this.app.world.placedObjects.getStorageObjects();
    return storages[0] ?? null;
  }

  getNearbyMachineObject(): PlacedWorldObject | null {
    const all = this.app.world.placedObjects.getAllObjects();
    return all.find((o) => Boolean(getBuildingDef(o.buildingId)?.rules.machineType)) ?? null;
  }

  markInventoryStateDirty(): void {
    this.playerModel?.syncEquipmentState();
    this.inventoryRevision++;
    this.worldPropsDirty = true;
    this.app.ui.refreshInventoryModalIfOpen();
    this.app.ui.refreshBuildingModalIfOpen();
    this.app.ui.refreshTechModalIfOpen();
    this.app.ui.refreshContextualInspector();
  }

  selectHotbarSlot(index: number): void {
    if (!this.playerModel) return;
    this.playerModel.setHotbarIndex(index);
    const stack = this.playerModel.getSelectedHotbarStack();
    const def = stack ? getItemDef(stack.itemId) : null;
    if (def?.placeable && def.placeableBuildingId) {
      this.startBuildingPlacement(def.placeableBuildingId, 'hotbar');
    } else {
      this.placement.cancelMode();
      if (this.interactionMode === 'place') {
        this.interactionMode = 'select';
      }
    }
    this.markInventoryStateDirty();
    this.app.audio.playUiClick();
  }

  setSelectedTool(toolId: string): void {
    if (!this.playerModel) return;
    this.playerModel.selectToolOnHotbarOrActive(toolId);
    if (toolId === 'survey_scanner') {
      this.setInteractionMode('scan');
    } else {
      this.setInteractionMode('excavate');
    }
    this.markInventoryStateDirty();
  }

  startBuildingPlacement(buildingId: string, source: PlacementActivationSource = 'menu'): boolean {
    if (!this.placement.enterPlaceMode(buildingId, source)) return false;
    this.interactionMode = 'place';
    this.pendingExcavationPreview = null;
    this.dragBoxStartTile = null;
    this.dragBoxEndTile = null;
    const focus = this.app.camera.getFocus();
    const tilePx = this.app.world.getConfig().tileSizePx;
    this.placement.setAnchorFromCursorTile(Math.floor(focus.x / tilePx), Math.floor(focus.y / tilePx));
    const def = getBuildingDef(buildingId);
    if (def && source === 'menu') {
      this.app.ui.closeBuildingModal();
      this.app.ui.closeInventoryModal();
      this.app.audio.playUiClick();
      this.showStatusBanner(`Build Preview: ${def.name} · Tap to position, R Rotate, Confirm`, 2.6);
    }
    return true;
  }

  toggleDismantleMode(): void {
    if (this.interactionMode === 'dismantle') {
      this.setInteractionMode('select');
    } else {
      this.placement.enterDismantleMode();
      this.interactionMode = 'dismantle';
      this.app.audio.playUiClick();
      this.showStatusBanner('Dismantle Mode · Tap any placed structure to dismantle', 2.4);
    }
  }

  rotatePlacement(): void {
    if (this.interactionMode === 'blueprint_place') {
      this.rotateActiveBlueprint();
      return;
    }
    if (this.placement.getMode() !== 'place') return;
    const def = getBuildingDef(this.placement.getSelectedBuildingId() ?? '');
    if (!def?.rules.rotatable) {
      this.showStatusBanner(`${def?.name ?? 'Structure'} cannot be rotated`, 1.2);
      return;
    }
    const next = this.placement.rotate();
    this.app.audio.playUiClick();
    this.showStatusBanner(`Rotated ${def.name} (${next}°)`, 1.2);
  }

  cancelPlacementMode(): void {
    this.placement.cancelMode();
    this.pendingBeltDragPreview = null;
    this.dragBeltStartTile = null;
    this.dragBeltEndTile = null;
    this.pendingCableDragPreview = null;
    this.dragCableStartTile = null;
    this.dragCableEndTile = null;
    this.pendingPipeDragPreview = null;
    this.dragPipeStartTile = null;
    this.dragPipeEndTile = null;
    if (this.interactionMode === 'place' || this.interactionMode === 'dismantle') {
      this.interactionMode = 'select';
    }
    this.app.audio.playUiClick();
    this.showStatusBanner('Placement cancelled', 1.2);
  }

  inspectWorldObject(objectId: string): void {
    const obj = this.app.world.placedObjects.getObjectById(objectId);
    if (!obj) return;
    this.inspectedTarget = { kind: 'object', objectId: obj.id };
    this.app.ui.refreshContextualInspector();
  }

  rotateWorldObject(objectId: string): boolean {
    const obj = this.app.world.placedObjects.getObjectById(objectId);
    if (!obj) return false;
    const def = getBuildingDef(obj.buildingId);
    if (!def?.rules.rotatable) return false;
    obj.rotation = (((obj.rotation + 90) % 360) as RotationDegrees);
    this.app.world.logistics.syncObjectRotated(obj);
    this.app.world.power.syncObjectRotated(obj);
    this.app.world.fluids.syncObjectRotated(obj);
    this.worldPropsDirty = true;
    this.app.audio.playUiClick();
    this.app.ui.refreshContextualInspector();
    return true;
  }

  upgradeLogisticsBelt(objectId: string): { ok: boolean; newBuildingId?: string; reason?: string } {
    if (!this.playerModel) return { ok: false, reason: 'World not active.' };
    const res = this.app.world.logistics.upgradeBelt(
      this.app.world,
      objectId,
      this.playerModel.inventory,
      this.app.isUnlimitedResourcesEnabled()
    );
    if (res.ok) {
      this.worldPropsDirty = true;
      this.markInventoryStateDirty();
      this.app.audio.playUiConfirm();
      this.showStatusBanner('Belt upgraded in place!', 1.8);
    } else if (res.reason) {
      this.showStatusBanner(res.reason, 2.0);
    }
    return res;
  }

  toggleLogisticsOverlay(): boolean {
    this.logisticsOverlayEnabled = !this.logisticsOverlayEnabled;
    this.app.audio.playUiClick();
    this.showStatusBanner(
      this.logisticsOverlayEnabled
        ? 'Logistics Network Overlay: ON'
        : 'Logistics Network Overlay: OFF',
      1.6
    );
    return this.logisticsOverlayEnabled;
  }

  isLogisticsOverlayEnabled(): boolean {
    return this.logisticsOverlayEnabled;
  }

  upgradePowerPole(objectId: string): { ok: boolean; newBuildingId?: string; reason?: string } {
    if (!this.playerModel) return { ok: false, reason: 'World not active.' };
    const res = this.app.world.power.upgradePole(
      this.app.world,
      objectId,
      this.playerModel.inventory,
      this.app.isUnlimitedResourcesEnabled()
    );
    if (res.ok) {
      this.worldPropsDirty = true;
      this.markInventoryStateDirty();
      this.app.audio.playUiConfirm();
      this.showStatusBanner('Power Pole upgraded to High-Voltage!', 1.9);
    } else if (res.reason) {
      this.showStatusBanner(res.reason, 2.0);
    }
    return res;
  }

  toggleUtilityOverlay(): boolean {
    this.utilityOverlayEnabled = !this.utilityOverlayEnabled;
    this.app.audio.playUiClick();
    this.showStatusBanner(
      this.utilityOverlayEnabled
        ? 'Power & Fluid Overlay: ON'
        : 'Power & Fluid Overlay: OFF',
      1.6
    );
    return this.utilityOverlayEnabled;
  }

  isUtilityOverlayEnabled(): boolean {
    return this.utilityOverlayEnabled;
  }

  toggleHazardOverlay(): boolean {
    this.hazardOverlayEnabled = !this.hazardOverlayEnabled;
    this.app.audio.playUiClick();
    this.showStatusBanner(
      this.hazardOverlayEnabled
        ? 'Environmental Hazard Overlay: ON'
        : 'Environmental Hazard Overlay: OFF',
      1.6
    );
    return this.hazardOverlayEnabled;
  }

  isHazardOverlayEnabled(): boolean {
    return this.hazardOverlayEnabled;
  }

  getPlayerInventoryCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    if (!this.playerModel) return counts;
    const inv = this.playerModel.inventory;
    for (let i = 0; i < inv.getCapacity(); i++) {
      const s = inv.getSlot(i);
      if (!s) continue;
      counts[s.itemId] = (counts[s.itemId] ?? 0) + s.quantity;
    }
    return counts;
  }

  startBlueprintCaptureMode(): void {
    this.app.ui.closeAllModals();
    this.setInteractionMode('blueprint_capture');
  }

  startBlueprintPlacementMode(blueprintId: string): void {
    const bp = this.app.world.blueprints.getById(blueprintId);
    if (!bp) return;
    this.app.ui.closeAllModals();
    this.setInteractionMode('blueprint_place');
    this.activeBlueprintId = blueprintId;
    this.blueprintRotation = 0;
    const focus = this.app.camera.getFocus();
    const tilePx = this.app.world.getConfig().tileSizePx;
    const tx = Math.floor(focus.x / tilePx);
    const ty = Math.floor(focus.y / tilePx);
    this.placement.setAnchorFromCursorTile(tx, ty);
    this.refreshBlueprintPreview(tx, ty);
    this.showStatusBanner(`Placing blueprint: ${bp.name} · Tap tile, Rotate (R), Confirm`, 2.6);
  }

  rotateActiveBlueprint(): RotationDegrees {
    this.blueprintRotation = (((this.blueprintRotation + 90) % 360) as RotationDegrees);
    const anchor = this.placement.getAnchor();
    this.refreshBlueprintPreview(anchor.tx, anchor.ty);
    this.app.audio.playUiClick();
    return this.blueprintRotation;
  }

  private refreshBlueprintPreview(anchorTx: number, anchorTy: number): void {
    if (!this.activeBlueprintId || !this.playerModel) {
      this.pendingBlueprintPreview = null;
      return;
    }
    this.pendingBlueprintPreview = this.app.world.blueprints.previewPlacement(
      this.activeBlueprintId,
      anchorTx,
      anchorTy,
      this.blueprintRotation,
      this.app.world,
      this.playerModel.inventory,
      this.app.isUnlimitedResourcesEnabled()
    );
  }

  confirmPendingBeltDrag(): { ok: boolean; message: string } {
    if (!this.pendingBeltDragPreview || !this.playerModel) {
      return { ok: false, message: 'No belt path selected.' };
    }
    const res = this.app.world.logistics.constructBeltDragRun(
      this.pendingBeltDragPreview,
      this.app.world,
      this.playerModel.inventory,
      this.app.isUnlimitedResourcesEnabled()
    );
    this.pendingBeltDragPreview = null;
    this.dragBeltStartTile = null;
    this.dragBeltEndTile = null;
    if (res.ok) {
      this.worldPropsDirty = true;
      this.markInventoryStateDirty();
      this.app.audio.playUiConfirm();
      const msg =
        res.skippedCount > 0
          ? `Built ${res.placedCount} belt(s) (${res.skippedCount} skipped)`
          : `Built ${res.placedCount} belt(s)`;
      this.showStatusBanner(msg, 2.0);
      return { ok: true, message: msg };
    }
    const reason = res.reason ?? 'Could not build conveyor run.';
    this.showStatusBanner(reason, 2.2);
    return { ok: false, message: reason };
  }

  cancelPendingBeltDrag(): void {
    this.pendingBeltDragPreview = null;
    this.dragBeltStartTile = null;
    this.dragBeltEndTile = null;
    this.app.audio.playUiClick();
  }

  confirmPendingCableDrag(): { ok: boolean; message: string } {
    if (!this.pendingCableDragPreview || !this.playerModel) {
      return { ok: false, message: 'No cable path selected.' };
    }
    const res = this.app.world.power.constructCableDragRun(
      this.pendingCableDragPreview,
      this.app.world,
      this.playerModel.inventory,
      this.app.isUnlimitedResourcesEnabled()
    );
    this.pendingCableDragPreview = null;
    this.dragCableStartTile = null;
    this.dragCableEndTile = null;
    if (res.ok) {
      this.worldPropsDirty = true;
      this.markInventoryStateDirty();
      this.app.audio.playUiConfirm();
      const msg =
        res.skippedCount > 0
          ? `Built ${res.placedCount} cable(s) (${res.skippedCount} skipped)`
          : `Built ${res.placedCount} cable(s)`;
      this.showStatusBanner(msg, 2.0);
      return { ok: true, message: msg };
    }
    const reason = res.reason ?? 'Could not build cable run.';
    this.showStatusBanner(reason, 2.2);
    return { ok: false, message: reason };
  }

  cancelPendingCableDrag(): void {
    this.pendingCableDragPreview = null;
    this.dragCableStartTile = null;
    this.dragCableEndTile = null;
    this.app.audio.playUiClick();
  }

  confirmPendingPipeDrag(): { ok: boolean; message: string } {
    if (!this.pendingPipeDragPreview || !this.playerModel) {
      return { ok: false, message: 'No pipe path selected.' };
    }
    const res = this.app.world.fluids.constructPipeDragRun(
      this.pendingPipeDragPreview,
      this.app.world,
      this.playerModel.inventory,
      this.app.isUnlimitedResourcesEnabled()
    );
    this.pendingPipeDragPreview = null;
    this.dragPipeStartTile = null;
    this.dragPipeEndTile = null;
    if (res.ok) {
      this.worldPropsDirty = true;
      this.markInventoryStateDirty();
      this.app.audio.playUiConfirm();
      const msg =
        res.skippedCount > 0
          ? `Built ${res.placedCount} pipe(s) (${res.skippedCount} skipped)`
          : `Built ${res.placedCount} pipe(s)`;
      this.showStatusBanner(msg, 2.0);
      return { ok: true, message: msg };
    }
    const reason = res.reason ?? 'Could not build pipe run.';
    this.showStatusBanner(reason, 2.2);
    return { ok: false, message: reason };
  }

  cancelPendingPipeDrag(): void {
    this.pendingPipeDragPreview = null;
    this.dragPipeStartTile = null;
    this.dragPipeEndTile = null;
    this.app.audio.playUiClick();
  }

  confirmBlueprintPlacement(): { ok: boolean; message: string } {
    if (!this.activeBlueprintId || !this.playerModel) {
      return { ok: false, message: 'No blueprint selected.' };
    }
    const anchor = this.placement.getAnchor();
    const res = this.app.world.blueprints.constructBlueprint(
      this.activeBlueprintId,
      anchor.tx,
      anchor.ty,
      this.blueprintRotation,
      this.app.world,
      this.playerModel.inventory,
      this.app.isUnlimitedResourcesEnabled()
    );
    if (res.ok) {
      this.worldPropsDirty = true;
      this.markInventoryStateDirty();
      this.app.audio.playUiConfirm();
      const msg =
        res.skippedCount > 0
          ? `Built ${res.placedCount} structure(s) (${res.skippedCount} skipped)`
          : `Blueprint built (${res.placedCount} structures)`;
      this.showStatusBanner(msg, 2.2);
      this.refreshBlueprintPreview(anchor.tx, anchor.ty);
      return { ok: true, message: msg };
    }
    const reason = res.reason ?? 'Cannot place blueprint here.';
    this.showStatusBanner(reason, 2.2);
    return { ok: false, message: reason };
  }

  cancelBlueprintMode(): void {
    this.activeBlueprintId = null;
    this.pendingBlueprintPreview = null;
    this.bpCaptureStart = null;
    this.bpCaptureEnd = null;
    this.setInteractionMode('select');
  }

  confirmPendingExcavationPreview(): { ok: boolean; message: string } {
    const prev = this.pendingExcavationPreview;
    if (!prev) return { ok: false, message: 'No excavation area selected.' };
    const mods = this.app.world.getExplorationModifiers();
    const res = this.app.world.excavationQueue.queueRect(
      prev.minTx,
      prev.minTy,
      prev.maxTx,
      prev.maxTy,
      this.app.world,
      mods,
      this.simulationTick
    );
    this.pendingExcavationPreview = null;
    this.dragBoxStartTile = null;
    this.dragBoxEndTile = null;
    if (res.queuedCount > 0) {
      this.app.audio.playUiConfirm();
      const msg = `Queued ${res.queuedCount} block(s) for excavation`;
      this.showStatusBanner(msg, 2.0);
      return { ok: true, message: msg };
    }
    const reason = res.reason ?? 'No valid blocks in selection.';
    this.showStatusBanner(reason, 2.0);
    return { ok: false, message: reason };
  }

  cancelPendingExcavationPreview(): void {
    this.pendingExcavationPreview = null;
    this.dragBoxStartTile = null;
    this.dragBoxEndTile = null;
    this.app.audio.playUiClick();
  }

  clearAllExcavationOrders(): void {
    const count = this.app.world.excavationQueue.getActiveCount();
    this.app.world.excavationQueue.clear();
    this.pendingExcavationPreview = null;
    this.app.audio.playUiClick();
    if (count > 0) {
      this.showStatusBanner(`Cancelled ${count} excavation order(s)`, 1.8);
    }
  }

  queueSingleTileExcavation(tx: number, ty: number): { ok: boolean; message: string } {
    const mods = this.app.world.getExplorationModifiers();
    const res = this.app.world.excavationQueue.queueTile(tx, ty, this.app.world, mods, this.simulationTick);
    if (res.queuedCount > 0) {
      this.app.audio.playUiConfirm();
      this.showStatusBanner(`Queued ${getTileDef(this.app.world.getTile(tx, ty)).name}`, 1.4);
      return { ok: true, message: 'Queued excavation' };
    }
    const reason = res.reason ?? 'Cannot excavate tile.';
    this.showStatusBanner(reason, 1.8);
    return { ok: false, message: reason };
  }

  cancelTileExcavation(tx: number, ty: number): void {
    if (this.app.world.excavationQueue.cancelAt(tx, ty)) {
      this.app.audio.playUiClick();
      this.showStatusBanner('Excavation order cancelled', 1.2);
    }
  }

  triggerScanPulseAtTile(tx: number, ty: number): void {
    const tilePx = this.app.world.getConfig().tileSizePx;
    const res = this.app.world.performScanPulse(tx, ty);
    if (res.blockedByDepth) {
      this.app.audio.playUiClick();
      this.showStatusBanner(
        'Too deep for current scanner — research Deep Survey Equipment',
        2.5
      );
      return;
    }

    this.scanWaves.push({
      x: tx * tilePx + 8,
      y: ty * tilePx + 8,
      maxRadiusPx: res.radiusTiles * tilePx,
      age: 0,
      duration: 1.05,
      color: 0x38bdf8,
    });
    this.app.audio.playScanPulse();

    // Check if scan pulse surveyed a creature nearby
    const scannedCreature = this.app.world.creatureManager.findCreatureNear(
      tx * tilePx + 8,
      ty * tilePx + 8,
      Math.max(24, res.radiusTiles * tilePx * 0.65)
    );
    let creatureNote = '';
    if (scannedCreature) {
      const scanRes = this.app.world.creatureManager.scanCreature(scannedCreature.id);
      if (scanRes) {
        const label = scanRes.creature.family.replace(/_/g, ' ');
        creatureNote = scanRes.newlyDiscovered
          ? `New specimen logged: ${label}`
          : `Specimen scanned: ${label}`;
      }
    }

    if (res.newLandmarks.length > 0) {
      const names = res.newLandmarks.map((l) => l.name).join(', ');
      this.app.audio.playDiscovery();
      this.spawnFloatingNotice(tx * tilePx + 8, ty * tilePx - 8, `Discovered: ${names}`, '#67e8f9');
      this.showStatusBanner(`Discovered: ${names}`, 3.0);
    } else if (creatureNote) {
      this.app.audio.playDiscovery();
      this.spawnFloatingNotice(tx * tilePx + 8, ty * tilePx - 8, creatureNote, '#facc15');
      this.showStatusBanner(creatureNote, 2.5);
    } else if (res.revealedSectors > 0) {
      this.showStatusBanner(`Survey complete · Mapped ${res.revealedSectors} sector(s)`, 1.9);
    } else {
      this.showStatusBanner('Sector already mapped by geological survey', 1.5);
    }
    this.hudRefreshAccumSec = 1;
    this.lastFogVersion = -1;
  }

  unlockTechUpgrade(id: ExplorationUpgradeId): { ok: boolean; reason?: string } {
    if (!this.playerModel) return { ok: false, reason: 'World not active.' };
    const res = this.app.world.unlockUpgrade(
      id,
      this.playerModel.inventory,
      this.app.isUnlimitedResourcesEnabled()
    );
    if (res.ok) {
      this.app.audio.playUiConfirm();
      this.showStatusBanner('Operational upgrade researched!', 2.2);
      this.markInventoryStateDirty();
    }
    return res;
  }

  confirmActivePlacementOrDismantle(): { ok: boolean; message?: string } {
    if (!this.playerModel) return { ok: false, message: 'No active world.' };
    const tilePx = this.app.world.getConfig().tileSizePx;

    if (this.placement.getMode() === 'dismantle') {
      const target = this.placement.getAnchor();
      const res = this.placement.tryDismantleAt(target.tx, target.ty, this.app.world, this.playerModel);
      if (res.ok && res.def) {
        this.app.audio.playDismantle();
        this.spawnFloatingNotice(
          target.tx * tilePx + 8,
          target.ty * tilePx,
          `Dismantled ${res.def.name}`,
          '#fbbf24'
        );
        this.showStatusBanner(`Recovered materials from ${res.def.name}`, 1.8);
        this.worldPropsDirty = true;
        this.markInventoryStateDirty();
        this.hudRefreshAccumSec = 1;
        if (this.inspectedTarget?.kind === 'object') this.inspectedTarget = null;
        return { ok: true, message: `Dismantled ${res.def.name}` };
      }
      this.showStatusBanner(res.reason ?? 'No placed structure here.', 1.6);
      return { ok: false, message: res.reason };
    }

    if (this.placement.getMode() === 'place') {
      const res = this.placement.tryConfirmPlacement(
        this.app.world,
        this.playerModel,
        this.app.isUnlimitedResourcesEnabled()
      );
      if (res.ok && res.object && res.def) {
        this.app.audio.playBuildPlace();
        this.worldPropsDirty = true;
        this.markInventoryStateDirty();
        this.hudRefreshAccumSec = 1;
        this.app.world.fogOfWar.revealCircle(
          res.object.tx,
          res.object.ty,
          6,
          10,
          this.app.world.getConfig().widthTiles,
          this.app.world.getConfig().heightTiles
        );

        const fp = getRotatedFootprint(res.def, res.object.rotation);
        const cx = (res.object.tx + fp.width * 0.5) * tilePx;
        const cy = res.object.ty * tilePx;
        this.spawnFloatingNotice(cx, cy, `${res.def.name} Built`, '#34d399');
        this.showStatusBanner(`Built ${res.def.name} · Tap anytime to inspect or configure`, 2.0);
        return { ok: true, message: `Built ${res.def.name}` };
      }
      this.showStatusBanner(res.reason ?? 'Cannot place here.', 1.6);
      return { ok: false, message: res.reason };
    }

    return { ok: false, message: 'No active placement mode.' };
  }

  dismantleWorldObject(objectId: string): { ok: boolean; message?: string } {
    if (!this.playerModel) return { ok: false, message: 'No active world.' };
    const obj = this.app.world.placedObjects.getObjectById(objectId);
    if (!obj) return { ok: false, message: 'Structure not found.' };
    const rem = this.placement.tryDismantleAt(obj.tx, obj.ty, this.app.world, this.playerModel);
    if (rem.ok && rem.def) {
      this.app.audio.playPickup();
      this.showStatusBanner(`Dismantled ${rem.def.name}`, 1.6);
      this.worldPropsDirty = true;
      this.inspectedTarget = null;
      this.markInventoryStateDirty();
      return { ok: true, message: `Dismantled ${rem.def.name}` };
    }
    this.showStatusBanner(rem.reason ?? 'Cannot dismantle structure.', 1.6);
    return { ok: false, message: rem.reason };
  }

  useSlotItem(slotIndex: number, targetTx?: number, targetTy?: number): { ok: boolean; message?: string } {
    if (!this.playerModel) return { ok: false, message: 'No active world.' };
    const stack = this.playerModel.inventory.getSlot(slotIndex);
    if (!stack) return { ok: false, message: 'Slot is empty.' };
    const def = getItemDef(stack.itemId);

    if (def.placeable && def.placeableBuildingId) {
      this.playerModel.setHotbarIndex(slotIndex);
      this.startBuildingPlacement(def.placeableBuildingId, 'hotbar');
      if (typeof targetTx === 'number' && typeof targetTy === 'number') {
        this.placement.setAnchorFromCursorTile(targetTx, targetTy);
        return this.confirmActivePlacementOrDismantle();
      }
      return { ok: true, message: `Previewing ${def.name}` };
    }
    return { ok: false, message: `${def.name} cannot be deployed directly.` };
  }

  dropSlotItem(_slotIndex: number, _quantity = 1): { ok: boolean; message?: string } {
    return { ok: false, message: 'Ground drops retired — use Storage Crates to store items.' };
  }

  respawnAtOutpost(): void {
    this.recenterOnOutpost();
  }

  recenterOnOutpost(): void {
    const spawn = this.app.world.getSpawnPosition();
    this.app.camera.smoothFocusTo(spawn.x, spawn.y - 24);
    this.app.audio.playUiClick();
    this.showStatusBanner('Centered on Abandoned Mining Outpost', 1.4);
  }

  focusWorldPosition(worldX: number, worldY: number, immediate = false): void {
    const worldSize = this.app.world.getWorldPixelSize();
    const x = Math.max(16, Math.min(worldSize.widthPx - 16, worldX));
    const y = Math.max(16, Math.min(worldSize.heightPx - 16, worldY));
    if (immediate) {
      this.app.camera.setFocusImmediate(x, y);
    } else {
      this.app.camera.smoothFocusTo(x, y);
    }
  }

  toggleCameraFollow(): boolean {
    return false;
  }

  isCameraFollowing(): boolean {
    return false;
  }

  jumpToSurface(): void {
    this.recenterOnOutpost();
  }

  jumpToDepthRatio(ratio: number): void {
    const worldSize = this.app.world.getWorldPixelSize();
    const clamped = Math.max(0.05, Math.min(0.95, ratio));
    const focus = this.app.camera.getFocus();
    this.focusWorldPosition(focus.x || worldSize.widthPx * 0.5, Math.floor(worldSize.heightPx * clamped), true);
  }

  async saveNow(): Promise<boolean> {
    if (!this.playerModel) return false;
    const focus = this.app.camera.getFocus();
    return this.app.world.saveWorldState(
      this.app.saveManager,
      this.playerModel.toSnapshot(),
      this.simulationTick,
      [],
      {
        focusX: Math.round(focus.x),
        focusY: Math.round(focus.y),
        zoom: this.app.camera.getZoom(),
      }
    );
  }

  // === Gesture Handling ===

  private handleWorldDragStart(payload: GestureEventPayload, button: number): void {
    this.isDraggingPan = false;
    const tilePx = this.app.world.getConfig().tileSizePx;
    const worldPt = this.app.camera.screenToWorld(payload.currentX, payload.currentY);
    const tx = Math.floor(worldPt.x / tilePx);
    const ty = Math.floor(worldPt.y / tilePx);

    const forcePan = button === 1 || button === 2 || this.app.input.getKeyboardAdapter().isSpaceHeld();
    if (forcePan || this.interactionMode === 'select' || this.interactionMode === 'scan') {
      this.isDraggingPan = true;
      return;
    }

    if (button === 0 && this.interactionMode === 'excavate') {
      this.dragBoxStartTile = { tx, ty };
      this.dragBoxEndTile = { tx, ty };
    } else if (button === 0 && this.interactionMode === 'place') {
      const selectedId = this.placement.getSelectedBuildingId() ?? '';
      if (isBeltBuildingId(selectedId)) {
        this.dragBeltStartTile = { tx, ty };
        this.dragBeltEndTile = { tx, ty };
        this.pendingBeltDragPreview = null;
      } else if (isCableBuildingId(selectedId)) {
        this.dragCableStartTile = { tx, ty };
        this.dragCableEndTile = { tx, ty };
        this.pendingCableDragPreview = null;
      } else if (isPipeBuildingId(selectedId)) {
        this.dragPipeStartTile = { tx, ty };
        this.dragPipeEndTile = { tx, ty };
        this.pendingPipeDragPreview = null;
      } else {
        // Non-drag building placement: allow smooth left-drag panning while placing
        this.isDraggingPan = true;
      }
    } else if (button === 0 && this.interactionMode === 'dismantle') {
      // Allow smooth left-drag panning while in dismantle mode (tap still dismantles)
      this.isDraggingPan = true;
    } else if (button === 0 && this.interactionMode === 'blueprint_capture') {
      this.bpCaptureStart = { tx, ty };
      this.bpCaptureEnd = { tx, ty };
    }
  }

  private handleWorldDragMove(payload: GestureEventPayload, button: number): void {
    const forcePan = button === 1 || button === 2 || this.app.input.getKeyboardAdapter().isSpaceHeld();
    if (forcePan || this.isDraggingPan) {
      this.app.camera.panByScreenDelta(payload.deltaX, payload.deltaY);
      return;
    }

    const tilePx = this.app.world.getConfig().tileSizePx;
    const worldPt = this.app.camera.screenToWorld(payload.currentX, payload.currentY);
    const tx = Math.floor(worldPt.x / tilePx);
    const ty = Math.floor(worldPt.y / tilePx);

    if (this.interactionMode === 'excavate' && this.dragBoxStartTile) {
      this.dragBoxEndTile = { tx, ty };
    } else if (this.interactionMode === 'place' && this.dragBeltStartTile) {
      this.dragBeltEndTile = { tx, ty };
    } else if (this.interactionMode === 'place' && this.dragCableStartTile) {
      this.dragCableEndTile = { tx, ty };
    } else if (this.interactionMode === 'place' && this.dragPipeStartTile) {
      this.dragPipeEndTile = { tx, ty };
    } else if (this.interactionMode === 'blueprint_capture' && this.bpCaptureStart) {
      this.bpCaptureEnd = { tx, ty };
    } else if (this.interactionMode === 'blueprint_place') {
      this.placement.setAnchorFromCursorTile(tx, ty);
      this.refreshBlueprintPreview(tx, ty);
    } else if (this.interactionMode === 'place') {
      this.placement.setAnchorFromCursorTile(tx, ty);
    } else if (this.interactionMode === 'dismantle') {
      this.placement.setTargetTile(tx, ty);
    }
  }

  private handleWorldDragEnd(payload: GestureEventPayload, button: number, wasTap: boolean): void {
    const tilePx = this.app.world.getConfig().tileSizePx;
    const worldPt = this.app.camera.screenToWorld(payload.currentX, payload.currentY);
    const tx = Math.floor(worldPt.x / tilePx);
    const ty = Math.floor(worldPt.y / tilePx);
    this.isDraggingPan = false;

    // Right-click contextual action
    if (button === 2 && wasTap) {
      if (this.pendingPipeDragPreview) {
        this.cancelPendingPipeDrag();
        return;
      }
      if (this.pendingCableDragPreview) {
        this.cancelPendingCableDrag();
        return;
      }
      if (this.pendingBeltDragPreview) {
        this.cancelPendingBeltDrag();
        return;
      }
      if (this.interactionMode === 'blueprint_capture' || this.interactionMode === 'blueprint_place') {
        this.cancelBlueprintMode();
        return;
      }
      if (this.pendingExcavationPreview) {
        this.cancelPendingExcavationPreview();
        return;
      }
      if (this.interactionMode === 'excavate') {
        this.cancelTileExcavation(tx, ty);
        return;
      }
      if (this.placement.getMode() !== 'none') {
        this.cancelPlacementMode();
        return;
      }
      this.selectInspectAtTile(tx, ty);
      return;
    }

    if (button !== 0) return;

    // Dev Tools quick edit mode override
    const devMode = this.app.getDevToolMode();
    if (wasTap && devMode !== 'probe' && this.app.getSettings().developerToolsEnabled) {
      if (this.app.world.inBounds(tx, ty)) {
        if (devMode === 'remove') this.app.world.removeBlock(tx, ty);
        else if (devMode === 'place-stone') this.app.world.setBlock(tx, ty, TileId.Stone);
        else if (devMode === 'place-lumina') this.app.world.setBlock(tx, ty, TileId.LuminaCrystal);
        else if (devMode === 'place-water') this.app.world.setBlock(tx, ty, TileId.Water);
        this.app.audio.playUiConfirm();
      }
      return;
    }

    if (this.interactionMode === 'excavate' && this.dragBoxStartTile) {
      const start = this.dragBoxStartTile;
      const end = this.dragBoxEndTile ?? { tx, ty };
      this.dragBoxStartTile = null;
      this.dragBoxEndTile = null;
      if (wasTap || (start.tx === end.tx && start.ty === end.ty)) {
        // Quick tap toggles single-tile excavation order immediately
        if (this.app.world.excavationQueue.getOrderAt(tx, ty)) {
          this.cancelTileExcavation(tx, ty);
        } else {
          this.queueSingleTileExcavation(tx, ty);
        }
      } else {
        // Area drag opens confirmation preview bar so players never accidentally delete huge regions
        const mods = this.app.world.getExplorationModifiers();
        this.pendingExcavationPreview = this.app.world.excavationQueue.previewRect(
          start.tx,
          start.ty,
          end.tx,
          end.ty,
          this.app.world,
          mods
        );
        this.app.audio.playUiClick();
      }
      return;
    }

    if (this.interactionMode === 'blueprint_capture' && this.bpCaptureStart) {
      const s = this.bpCaptureStart;
      const e = this.bpCaptureEnd ?? { tx, ty };
      this.bpCaptureStart = null;
      this.bpCaptureEnd = null;
      const count = this.app.world.blueprints.getAll().length + 1;
      const res = this.app.world.blueprints.captureArea(
        this.app.world,
        s.tx,
        s.ty,
        e.tx,
        e.ty,
        `Layout #${count}`
      );
      if (res.ok && res.blueprint) {
        this.app.audio.playUiConfirm();
        this.showStatusBanner(
          `Saved blueprint "${res.blueprint.name}" (${res.blueprint.entries.length} structures)`,
          2.6
        );
        this.setInteractionMode('select');
        this.app.ui.openBlueprintModal();
      } else {
        this.showStatusBanner(res.reason ?? 'No structures found to capture.', 2.2);
      }
      return;
    }

    if (this.interactionMode === 'place' && this.dragBeltStartTile && this.playerModel) {
      const s = this.dragBeltStartTile;
      const e = this.dragBeltEndTile ?? { tx, ty };
      this.dragBeltStartTile = null;
      this.dragBeltEndTile = null;
      if (!wasTap && (s.tx !== e.tx || s.ty !== e.ty)) {
        const bId = this.placement.getSelectedBuildingId() ?? 'conveyor_belt';
        this.pendingBeltDragPreview = this.app.world.logistics.computeBeltDragPreview(
          bId,
          s.tx,
          s.ty,
          e.tx,
          e.ty,
          this.app.world,
          this.playerModel.inventory,
          this.app.isUnlimitedResourcesEnabled()
        );
        this.app.audio.playUiClick();
        return;
      }
    }

    if (this.interactionMode === 'place' && this.dragCableStartTile && this.playerModel) {
      const s = this.dragCableStartTile;
      const e = this.dragCableEndTile ?? { tx, ty };
      this.dragCableStartTile = null;
      this.dragCableEndTile = null;
      if (!wasTap && (s.tx !== e.tx || s.ty !== e.ty)) {
        this.pendingCableDragPreview = this.app.world.power.computeCableDragPreview(
          s.tx,
          s.ty,
          e.tx,
          e.ty,
          this.app.world,
          this.playerModel.inventory,
          this.app.isUnlimitedResourcesEnabled()
        );
        this.app.audio.playUiClick();
        return;
      }
    }

    if (this.interactionMode === 'place' && this.dragPipeStartTile && this.playerModel) {
      const s = this.dragPipeStartTile;
      const e = this.dragPipeEndTile ?? { tx, ty };
      this.dragPipeStartTile = null;
      this.dragPipeEndTile = null;
      if (!wasTap && (s.tx !== e.tx || s.ty !== e.ty)) {
        this.pendingPipeDragPreview = this.app.world.fluids.computePipeDragPreview(
          s.tx,
          s.ty,
          e.tx,
          e.ty,
          this.app.world,
          this.playerModel.inventory,
          this.app.isUnlimitedResourcesEnabled()
        );
        this.app.audio.playUiClick();
        return;
      }
    }

    if (!wasTap) return;

    if (this.interactionMode === 'scan') {
      this.triggerScanPulseAtTile(tx, ty);
      return;
    }

    if (this.interactionMode === 'blueprint_place') {
      this.placement.setAnchorFromCursorTile(tx, ty);
      this.refreshBlueprintPreview(tx, ty);
      if (payload.source === 'keyboard-mouse') {
        this.confirmBlueprintPlacement();
      }
      return;
    }

    if (this.interactionMode === 'place') {
      this.placement.setAnchorFromCursorTile(tx, ty);
      if (payload.source === 'keyboard-mouse') {
        this.confirmActivePlacementOrDismantle();
      }
      return;
    }

    if (this.interactionMode === 'dismantle') {
      this.placement.setTargetTile(tx, ty);
      if (payload.source === 'keyboard-mouse') {
        this.confirmActivePlacementOrDismantle();
      }
      return;
    }

    // Default Select Mode tap
    this.selectInspectAtTile(tx, ty);
  }

  private selectInspectAtTile(tx: number, ty: number): void {
    const obj = this.app.world.placedObjects.getObjectAtTile(tx, ty);
    if (obj) {
      this.inspectedTarget = { kind: 'object', objectId: obj.id };
      this.app.audio.playUiClick();
      this.app.ui.refreshContextualInspector();
      return;
    }

    const landmark = this.app.world.discoveryManager.findLandmarkAtTile(tx, ty, true);
    if (landmark) {
      this.app.world.discoveryManager.markInspected(landmark.id);
      this.inspectedTarget = { kind: 'landmark', landmarkId: landmark.id };
      this.app.audio.playUiClick();
      this.app.ui.refreshContextualInspector();
      return;
    }

    if (this.app.world.inBounds(tx, ty)) {
      this.inspectedTarget = { kind: 'tile', tx, ty };
      this.app.audio.playUiClick();
      this.app.ui.refreshContextualInspector();
    }
  }

  // === Main Frame Loop ===

  update(time: number, delta: number): void {
    if (!this.playerModel) return;
    const input = this.app.input.sampleSnapshot();
    const worldSize = this.app.world.getWorldPixelSize();
    const tilePx = this.app.world.getConfig().tileSizePx;

    const dt = this.app.time.advance(delta, (fixedDt, tick) => {
      this.simulationTick = tick;

      // Optional WASD / Arrow camera pan (NO character movement!)
      if (Math.abs(input.movement.horizontal) > 0.05 || Math.abs(input.movement.vertical) > 0.05) {
        const panSpeed = (340 / Math.max(0.45, Math.min(2, this.app.camera.getCurrentZoom()))) * fixedDt;
        this.app.camera.panByWorldDelta(
          input.movement.horizontal * panSpeed,
          input.movement.vertical * panSpeed
        );
      }

      const cursorTx = Math.floor(input.pointer.worldX / tilePx);
      const cursorTy = Math.floor(input.pointer.worldY / tilePx);
      this.lastProbeTile = { tx: cursorTx, ty: cursorTy };

      if (
        this.interactionMode === 'place' &&
        input.lastUsedSource === 'keyboard-mouse' &&
        !input.pointer.isOverUi
      ) {
        this.placement.setAnchorFromCursorTile(cursorTx, cursorTy);
      } else if (
        this.interactionMode === 'blueprint_place' &&
        input.lastUsedSource === 'keyboard-mouse' &&
        !input.pointer.isOverUi
      ) {
        const anchor = this.placement.getAnchor();
        if (anchor.tx !== cursorTx || anchor.ty !== cursorTy) {
          this.placement.setAnchorFromCursorTile(cursorTx, cursorTy);
          this.refreshBlueprintPreview(cursorTx, cursorTy);
        }
      } else if (
        this.interactionMode === 'dismantle' &&
        input.lastUsedSource === 'keyboard-mouse' &&
        !input.pointer.isOverUi
      ) {
        this.placement.setTargetTile(cursorTx, cursorTy);
      }

      // Advance queued excavation orders & collect directly into operational inventory
      const mods = this.app.world.getExplorationModifiers();
      const finished = this.app.world.excavationQueue.step(fixedDt, this.app.world, mods);
      for (const ev of finished) {
        this.app.audio.playBlockBreak();
        const colorNum = parseInt(ev.colorHex.replace('#', ''), 16);
        this.spawnChipBurst(ev.worldX, ev.worldY, colorNum, 7);

        // Detach unsupported lights/switches
        const detached = this.app.world.placedObjects.detachUnsupportedAround(
          ev.tx,
          ev.ty,
          this.app.world
        );
        if (detached.length > 0) {
          this.worldPropsDirty = true;
          for (const d of detached) {
            for (const rec of d.recovery) {
              this.playerModel!.inventory.addItem(rec.itemId, rec.quantity);
            }
          }
        }

        if (ev.dropResourceKey) {
          const addRes = this.playerModel!.inventory.addItem(ev.dropResourceKey, 1);
          if (addRes.added > 0) {
            this.spawnFloatingNotice(ev.worldX, ev.worldY - 6, `+${addRes.added} ${ev.dropLabel}`, '#fbbf24');
            this.inventoryRevision++;
          } else {
            this.showStatusBanner('Inventory full — transfer items to Storage Crate', 2.0);
          }
        }
        this.lastFogVersion = -1;
      }

      // Dynamic chunk streaming radii scaled smoothly to camera zoom tier
      const z = this.app.camera.getCurrentZoom();
      const renderRadius = z < 0.7 ? 4 : z < 1.15 ? 3 : 2;
      const loadRadius = renderRadius + 1;
      const camFocus = this.app.camera.getFocus();
      this.app.world.stepSimulation(
        camFocus.x,
        camFocus.y,
        tick,
        fixedDt,
        loadRadius,
        renderRadius,
        this.app.saveManager
      );
    });

    this.app.camera.update(dt);
    const camFocus = this.app.camera.getFocus();

    this.chunkRenderer?.syncVisibleChunks(
      this.app.world,
      camFocus.x,
      camFocus.y,
      this.app.getDevOverlays(),
      this.app.camera.getCurrentZoom() < 0.9 ? 8 : 5.5
    );

    if (this.app.world.machineManager.consumeVisualDirty()) {
      this.worldPropsDirty = true;
    }

    if (this.worldPropsDirty) {
      this.syncWorldProps();
      this.worldPropsDirty = false;
    }

    // Subtle working machine particles & beacon glow
    this.machineParticleAccumSec += dt;
    if (this.machineParticleAccumSec >= 0.24) {
      this.machineParticleAccumSec = 0;
      for (const machine of this.app.world.machineManager.getAllMachines()) {
        if (machine.state !== 'working') continue;
        const fp = machine.getFootprint();
        const mx = (machine.tx + fp.width * 0.5) * tilePx;
        const my = machine.ty * tilePx + 2;
        if (Math.hypot(mx - camFocus.x, my - camFocus.y) > 480) continue;
        if (this.particles.length > 90) this.particles.shift();
        const color =
          machine.machineType === 'smelter_furnace'
            ? 0xf97316
            : machine.machineType === 'fluid_pump'
              ? 0x38bdf8
              : 0xcbd5e1;
        this.particles.push({
          x: mx + (Math.random() - 0.5) * (fp.width * tilePx * 0.4),
          y: my,
          vx: (Math.random() - 0.5) * 12,
          vy: -16 - Math.random() * 18,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.3,
          color,
        });
      }
    }

    const depthRatio = camFocus.y / Math.max(1, worldSize.heightPx);
    const depthBucket = Math.round(depthRatio * 40);
    if (this.backdropGfx && depthBucket !== this.lastBackdropDepthBucket) {
      this.lastBackdropDepthBucket = depthBucket;
      this.app.rendering.updateDepthBackdrop(
        this.backdropGfx,
        this.scale.width,
        this.scale.height,
        depthRatio
      );
    }

    if (this.beaconGlow) {
      this.beaconGlow.setAlpha(0.55 + Math.sin(time * 0.004) * 0.16);
    }

    const viewRect = this.app.camera.getVisibleWorldRect();
    const glowPad = 96;
    const reducedMotion = this.app.getSettings().reducedMotion;

    let lIdx = 0;
    for (const [id, entry] of this.placedSprites.entries()) {
      if (entry.glow) {
        const gx = entry.glow.x;
        const gy = entry.glow.y;
        // Viewport-cull off-screen glow updates
        if (
          gx < viewRect.left - glowPad ||
          gx > viewRect.right + glowPad ||
          gy < viewRect.top - glowPad ||
          gy > viewRect.bottom + glowPad
        ) {
          lIdx++;
          continue;
        }
        const activeMult = entry.isMachine
          ? this.app.world.placedObjects.getObjectById(id)?.state.active
            ? 1
            : 0.2
          : 1;
        if (entry.flicker && !reducedMotion) {
          const flicker = Math.sin(time * 0.009 + lIdx * 1.7) * 0.08 * activeMult;
          entry.glow.setAlpha(entry.baseIntensity * activeMult + flicker);
          entry.glow.setScale(entry.baseScale + flicker * 0.35);
        } else {
          entry.glow.setAlpha(entry.baseIntensity * activeMult);
          entry.glow.setScale(entry.baseScale);
        }
        lIdx++;
      }
    }

    // Update Fog of War overlay cleanly when fog or camera viewport shifts
    this.fogRefreshAccumSec += dt;
    const camKey = `${Math.floor(viewRect.left / 64)}:${Math.floor(viewRect.top / 64)}:${Math.round(this.app.camera.getCurrentZoom() * 4)}`;
    const fogVer = this.app.world.fogOfWar.getVersion();
    if (fogVer !== this.lastFogVersion || camKey !== this.lastFogCamKey || this.fogRefreshAccumSec >= 0.35) {
      this.fogRefreshAccumSec = 0;
      this.lastFogVersion = fogVer;
      this.lastFogCamKey = camKey;
      this.renderFogOfWar(viewRect, tilePx);
    }

    // Smoothly tune ambient biome resonance when camera crosses into a new biome
    const camBiome = this.app.world.getBiome(
      Math.floor(camFocus.x / tilePx),
      Math.floor(camFocus.y / tilePx)
    );
    if (camBiome !== this.lastAmbientBiomeId) {
      this.lastAmbientBiomeId = camBiome;
      this.app.audio.updateAmbientBiome(camBiome);
    }

    if (!reducedMotion) {
      this.renderAmbientMotes(dt, camFocus.x, camFocus.y);
    }
    this.renderAmbientCreatures(time, viewRect);
    this.renderBeltItems(viewRect, tilePx);
    this.renderLandmarkMarkers(time);
    this.renderLogisticsNetworkOverlay(viewRect, tilePx, time);
    this.renderUtilityOverlay(viewRect, tilePx, time);
    this.renderHazardOverlay(viewRect, tilePx, time);
    this.renderExcavationOverlay(tilePx);
    this.renderScanWaves(dt);

    const inspection = this.placement.inspectPlacement(
      this.app.world,
      this.playerModel,
      this.app.isUnlimitedResourcesEnabled()
    );
    this.renderPlacementOverlay(inspection, tilePx);
    this.renderDragAndBlueprintOverlays(tilePx);
    this.renderTargetReticle(tilePx);
    this.updateAndRenderParticles(dt);
    this.updateFloatingNotices(dt);

    // Refresh live MachinePanel progress, Factory analytics, & Utilities modal
    this.machineRefreshAccumSec += dt;
    if (this.machineRefreshAccumSec >= 0.16) {
      this.machineRefreshAccumSec = 0;
      this.app.ui.refreshMachineModalIfOpen();
      this.app.ui.tickFactoryModalLive(0.16);
      this.app.ui.tickUtilitiesModalLive(0.16);
      this.app.ui.tickEnvironmentModalLive(0.16);
      this.app.ui.tickResearchModalLive(0.16);
    }

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer = Math.max(0, this.statusBannerTimer - dt);
      if (this.statusBannerTimer === 0) {
        this.statusBannerText = null;
        this.hudRefreshAccumSec = 1;
      }
    }

    // Periodic autosave
    this.autosaveAccumSec += dt;
    if (this.autosaveAccumSec >= 20) {
      this.autosaveAccumSec = 0;
      if (
        this.app.world.getChunkManager().getModifiedChunkKeys().length > 0 ||
        this.inventoryRevision > 1 ||
        this.app.world.excavationQueue.getActiveCount() > 0 ||
        this.app.world.logistics.getAllNodes().some((n) => n.items.length > 0) ||
        this.app.world.power.getAllNodes().length > 0 ||
        this.app.world.fluids.getAllNodes().some((n) => n.amount > 0) ||
        this.app.world.blueprints.getAll().length > 0 ||
        this.app.world.research.getQueue().length > 0 ||
        this.app.world.research.getHistory().length > 0
      ) {
        void this.saveNow();
      }
    }

    // Throttle HUD diagnostics & DOM patching to ~10 Hz (cuts mobile GC/layout thrash)
    this.hudRefreshAccumSec += dt;
    if (this.hudRefreshAccumSec >= 0.1) {
      this.hudRefreshAccumSec = 0;
      this.app.ui.updateHud(
        this.buildHudDiagnostics(camFocus.x, camFocus.y, inspection),
        input.pointer.worldX,
        input.pointer.worldY
      );
    }
  }

  // === Rendering Helpers ===

  private renderFogOfWar(viewRect: ReturnType<GameScene['app']['camera']['getVisibleWorldRect']>, tilePx: number): void {
    if (!this.fogGfx) return;
    this.fogGfx.clear();
    if (this.app.getDevOverlays().fullBright) return;

    const fog = this.app.world.fogOfWar;
    const cellTiles = fog.getCellSizeTiles();
    const cellPx = cellTiles * tilePx;
    const cfg = this.app.world.getConfig();

    const startCellX = Math.max(0, Math.floor((viewRect.left - cellPx) / cellPx));
    const endCellX = Math.min(Math.ceil(cfg.widthTiles / cellTiles) - 1, Math.ceil((viewRect.right + cellPx) / cellPx));
    const startCellY = Math.max(0, Math.floor((viewRect.top - cellPx) / cellPx));
    const endCellY = Math.min(Math.ceil(cfg.heightTiles / cellTiles) - 1, Math.ceil((viewRect.bottom + cellPx) / cellPx));

    for (let cy = startCellY; cy <= endCellY; cy++) {
      const wy = cy * cellPx;
      const sampleTy = cy * cellTiles + 1;
      for (let cx = startCellX; cx <= endCellX; cx++) {
        const sampleTx = cx * cellTiles + 1;
        const vis = fog.getVisibilityAtTile(sampleTx, sampleTy);
        if (vis === 2) continue;
        if (vis === 1) {
          this.fogGfx.fillStyle(0x0b1220, 0.34);
          this.fogGfx.fillRect(cx * cellPx, wy, cellPx, cellPx);
        } else {
          this.fogGfx.fillStyle(0x05070b, 0.88);
          this.fogGfx.fillRect(cx * cellPx, wy, cellPx, cellPx);
        }
      }
    }
  }

  private renderAmbientMotes(dt: number, focusX: number, focusY: number): void {
    if (!this.ambientGfx) return;
    this.ambientGfx.clear();
    if (this.app.getSettings().reducedMotion) return;

    for (const m of this.ambientMotes) {
      m.phase += dt * 1.5;
      m.x += (m.vx + Math.sin(m.phase) * 4) * dt;
      m.y += m.vy * dt;
      if (m.x < focusX - 280) m.x = focusX + 280;
      if (m.x > focusX + 280) m.x = focusX - 280;
      if (m.y > focusY + 180) m.y = focusY - 180;
      if (m.y < focusY - 180) m.y = focusY + 180;

      const tx = Math.floor(m.x / 16);
      const ty = Math.floor(m.y / 16);
      if (this.app.world.fogOfWar.getVisibilityAtTile(tx, ty) < 1) continue;
      this.ambientGfx.fillStyle(m.color, m.alpha * (0.65 + Math.sin(m.phase) * 0.35));
      this.ambientGfx.fillRect(Math.round(m.x), Math.round(m.y), m.size, m.size);
    }
  }

  private renderAmbientCreatures(
    timeMs: number,
    viewRect: ReturnType<GameScene['app']['camera']['getVisibleWorldRect']>
  ): void {
    if (!this.creatureGfx) return;
    this.creatureGfx.clear();
    const g = this.creatureGfx;
    const pad = 40;
    for (const c of this.app.world.creatureManager.getAll()) {
      // Viewport-cull off-screen creatures
      if (
        c.x < viewRect.left - pad ||
        c.x > viewRect.right + pad ||
        c.y < viewRect.top - pad ||
        c.y > viewRect.bottom + pad
      ) {
        continue;
      }
      const tx = Math.floor(c.x / 16);
      const ty = Math.floor(c.y / 16);
      if (!this.app.world.fogOfWar.isDiscovered(tx, ty)) continue;
      const bodyColor = parseInt(c.colorHex.replace('#', ''), 16) || 0xfef08a;
      const glowColor = parseInt(c.glowHex.replace('#', ''), 16) || 0xfbbf24;
      const pulse = 0.22 + Math.sin(timeMs * 0.005 + c.id) * 0.08;
      const rx = Math.round(c.x);
      const ry = Math.round(c.y);

      if (c.family === 'abyssal_drifter') {
        g.fillStyle(glowColor, pulse * 1.1);
        g.fillCircle(rx, ry, 11);
        g.fillStyle(bodyColor, 0.9);
        g.fillRect(rx - 5, ry - 3, 10, 6);
        g.fillRect(rx - 7 * c.facing, ry - 1, 3, 2);
      } else if (c.family === 'territorial_stalker') {
        g.fillStyle(glowColor, pulse * 0.9);
        g.fillCircle(rx, ry, 9);
        g.fillStyle(bodyColor, 0.95);
        g.fillRect(rx - 4, ry - 3, 8, 5);
        g.fillRect(rx + c.facing * 4, ry - 2, 2, 2);
        g.fillRect(rx - 3, ry + 2, 2, 2);
        g.fillRect(rx + 1, ry + 2, 2, 2);
      } else if (c.family === 'ancient_warden') {
        g.lineStyle(1, glowColor, 0.5 + pulse);
        g.strokeCircle(rx, ry, 8);
        g.fillStyle(bodyColor, 0.95);
        g.fillRect(rx - 3, ry - 3, 6, 6);
        g.fillStyle(0xffffff, 0.9);
        g.fillRect(rx - 1, ry - 1, 2, 2);
      } else if (c.family === 'fungal_strider') {
        g.fillStyle(glowColor, pulse);
        g.fillCircle(rx, ry, 7);
        g.fillStyle(bodyColor, 0.95);
        g.fillRect(rx - 3, ry - 4, 6, 3);
        g.fillRect(rx - 1, ry - 1, 2, 5);
      } else if (c.family === 'aquatic_glider') {
        g.fillStyle(glowColor, pulse);
        g.fillCircle(rx, ry, 8);
        g.fillStyle(bodyColor, 0.9);
        g.fillRect(rx - 4, ry - 1, 8, 3);
        g.fillRect(rx - c.facing * 5, ry, 2, 2);
      } else if (c.family === 'magma_mite') {
        g.fillStyle(glowColor, pulse * 1.25);
        g.fillCircle(rx, ry, 8);
        g.fillStyle(bodyColor, 0.95);
        g.fillRect(rx - 2, ry - 2, 5, 4);
      } else {
        // glow_mite & cavern_crawler
        g.fillStyle(glowColor, pulse);
        g.fillCircle(rx, ry, 7);
        g.fillStyle(bodyColor, 0.95);
        g.fillRect(rx - 2, ry - 2, 4, 3);
        g.fillRect(rx + c.facing * 2, ry - 1, 1, 1);
      }

      if (c.state === 'repelled') {
        g.lineStyle(1, 0xf59e0b, 0.75);
        g.strokeCircle(rx, ry, 6);
      } else if (c.state === 'stalking_prey' || c.state === 'investigating_noise') {
        g.fillStyle(0xf43f5e, 0.9);
        g.fillRect(rx - 1, ry - 7, 2, 2);
      }
    }
  }

  private renderHazardOverlay(
    viewRect: ReturnType<GameScene['app']['camera']['getVisibleWorldRect']>,
    tilePx: number,
    timeMs: number
  ): void {
    if (!this.hazardOverlayGfx) return;
    const g = this.hazardOverlayGfx;
    g.clear();

    const pulse = 0.58 + Math.sin(timeMs * 0.0065) * 0.3;
    const beaconPulse = 0.45 + Math.sin(timeMs * 0.008) * 0.45;
    const pad = tilePx * 2;
    const fog = this.app.world.fogOfWar;
    const env = this.app.world.environment;
    const overlayOn = this.hazardOverlayEnabled;

    // Track drawn beacon positions so wide caverns show clean, readable red signals without clutter
    const beaconCoords: Array<{ x: number; y: number }> = [];

    for (const c of env.getAllCells()) {
      const px = c.tx * tilePx;
      const py = c.ty * tilePx;
      if (
        px + tilePx < viewRect.left - pad ||
        px > viewRect.right + pad ||
        py + tilePx < viewRect.top - pad ||
        py > viewRect.bottom + pad
      ) {
        continue;
      }

      if (overlayOn) {
        if (c.gasPpm > 60) {
          const a = Math.min(0.45, (c.gasPpm / 500) * 0.45);
          g.fillStyle(c.gasPpm > 250 ? 0xf59e0b : 0x84cc16, a);
          g.fillRect(px, py, tilePx, tilePx);
        }
        if (c.sporeDensity > 0.15) {
          g.fillStyle(0xa855f7, Math.min(0.38, c.sporeDensity * 0.45));
          g.fillRect(px + 2, py + 2, tilePx - 4, tilePx - 4);
        }
        if (c.waterDepth > 0.1) {
          const wh = Math.max(2, Math.round(tilePx * Math.min(1, c.waterDepth)));
          g.fillStyle(0x06b6d4, 0.42);
          g.fillRect(px, py + tilePx - wh, tilePx, wh);
        }
        if (c.temperatureC > 75) {
          g.lineStyle(1, 0xf97316, pulse * 0.85);
          g.strokeRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
        } else if (c.temperatureC < -5) {
          g.lineStyle(1, 0x38bdf8, 0.5);
          g.strokeRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
        }
      }

      // Always visualize unstable roofs with a clear red warning signal on discovered tiles
      if (c.structuralStress > 0.4 && (overlayOn || fog.getVisibilityAtTile(c.tx, c.ty) > 0)) {
        const isCritical = c.structuralStress > 0.8;
        const alphaBase = Math.min(0.95, 0.55 + c.structuralStress * 0.4);
        const barAlpha = alphaBase * pulse;

        // Soft top-down red hazard wash (stronger when full hazard overlay is toggled on)
        const washAlpha = (overlayOn ? 0.28 : 0.16) * (0.65 + c.structuralStress * 0.35) * pulse;
        g.fillStyle(0xef4444, washAlpha);
        g.fillRect(px, py, tilePx, Math.round(tilePx * (overlayOn ? 0.85 : 0.55)));

        // Crisp pulsing red ceiling bar
        g.lineStyle(isCritical ? 2.4 : 1.8, isCritical ? 0xff2e54 : 0xf43f5e, barAlpha);
        g.beginPath();
        g.moveTo(px + 1, py + 2);
        g.lineTo(px + tilePx - 1, py + 2);
        g.strokePath();

        // Downward red fracture/pressure chevron ticks
        g.lineStyle(1.1, 0xfb7185, barAlpha * 0.9);
        const midX = px + tilePx * 0.5;
        g.beginPath();
        g.moveTo(midX - 3, py + 3);
        g.lineTo(midX, py + 6);
        g.lineTo(midX + 3, py + 3);
        g.strokePath();

        if (overlayOn) {
          g.lineStyle(1, 0xf43f5e, barAlpha * 0.55);
          g.strokeRect(px + 0.5, py + 0.5, tilePx - 1, tilePx - 1);
        }

        // Queue spaced pulsing beacon markers for easy discovery when panning or zoomed out
        if (isCritical || overlayOn) {
          const minSpacing = tilePx * (isCritical ? 3.5 : 5);
          const tooClose = beaconCoords.some(
            (b) => Math.hypot(b.x - midX, b.y - (py + 2)) < minSpacing
          );
          if (!tooClose) {
            beaconCoords.push({ x: midX, y: py + 2 });
            // Expanding red signal ring
            const ringR = 5 + ((timeMs * 0.012) % 9);
            const ringA = Math.max(0, 1 - (ringR - 5) / 9) * (isCritical ? 0.85 : 0.55);
            g.lineStyle(1.2, 0xff2e54, ringA);
            g.strokeCircle(midX, py + 3, ringR);

            // Solid red warning triangle badge with dark outline + pale "!"
            const triY = py + 1;
            g.fillStyle(0x0b0f16, 0.9);
            g.fillTriangle(midX, triY - 7, midX - 6, triY + 4, midX + 6, triY + 4);
            g.fillStyle(isCritical ? 0xff2e54 : 0xf43f5e, 0.8 + beaconPulse * 0.2);
            g.fillTriangle(midX, triY - 5.5, midX - 4.5, triY + 3, midX + 4.5, triY + 3);
            g.fillStyle(0xffffff, 0.95);
            g.fillRect(midX - 0.75, triY - 3, 1.5, 3.5);
            g.fillRect(midX - 0.75, triY + 1.2, 1.5, 1.2);
          }
        }
      }
    }

    if (!overlayOn) return;

    // Draw defensive coverage rings when hazard overlay is active
    for (const obj of this.app.world.placedObjects.getAllObjects()) {
      const cx = obj.tx * tilePx + 8;
      const cy = obj.ty * tilePx + 8;
      if (obj.buildingId === 'acoustic_deterrent') {
        g.lineStyle(1, 0xf59e0b, 0.35);
        g.strokeCircle(cx, cy + 8, 12 * tilePx);
      } else if (obj.buildingId === 'air_scrubber') {
        g.lineStyle(1, 0x34d399, 0.4);
        g.strokeCircle(cx, cy, 4 * tilePx);
      } else if (obj.buildingId === 'ventilation_fan') {
        g.lineStyle(1, 0x22d3ee, 0.32);
        g.strokeCircle(cx, cy, 3 * tilePx);
      } else if (obj.buildingId === 'hazard_sensor') {
        g.lineStyle(1, 0xf43f5e, 0.45);
        g.strokeCircle(cx, cy, 2.5 * tilePx);
      }
    }
  }

  private renderLandmarkMarkers(timeMs: number): void {
    if (!this.landmarkGfx) return;
    this.landmarkGfx.clear();
    const tilePx = this.app.world.getConfig().tileSizePx;
    const pulse = 0.5 + Math.sin(timeMs * 0.004) * 0.28;
    for (const lm of this.app.world.discoveryManager.getDiscovered()) {
      const px = lm.tx * tilePx + 8;
      const py = lm.ty * tilePx + 8;
      const color = parseInt(lm.accentHex.replace('#', ''), 16) || 0x38bdf8;
      this.landmarkGfx.lineStyle(1, color, pulse * 0.85);
      this.landmarkGfx.strokeCircle(px, py, lm.kind === 'outpost_base' ? 14 : 11);
      this.landmarkGfx.fillStyle(color, 0.85);
      this.landmarkGfx.fillRect(px - 2, py - 2, 4, 4);
    }
  }

  private renderBeltItems(
    viewRect: ReturnType<GameScene['app']['camera']['getVisibleWorldRect']>,
    tilePx: number
  ): void {
    if (!this.beltItemGfx) return;
    this.beltItemGfx.clear();

    const pad = tilePx * 2;
    for (const node of this.app.world.logistics.getAllNodes()) {
      if (node.items.length === 0) continue;
      if (node.kind === 'underground_entry') continue;
      const basePx = node.tx * tilePx;
      const basePy = node.ty * tilePx;
      if (
        basePx + tilePx < viewRect.left - pad ||
        basePx > viewRect.right + pad ||
        basePy + tilePx < viewRect.top - pad ||
        basePy > viewRect.bottom + pad
      ) {
        continue;
      }

      const cx = basePx + tilePx * 0.5;
      const cy = basePy + tilePx * 0.5;
      const outVec = dirToVec(node.dir);
      const inVec = node.curveShape === 'straight' ? { dx: -outVec.dx, dy: -outVec.dy } : dirToVec(node.dir);
      const startX = node.curveShape === 'straight' ? cx + inVec.dx * (tilePx * 0.45) : cx;
      const startY = node.curveShape === 'straight' ? cy + inVec.dy * (tilePx * 0.45) : cy;
      const endX = cx + outVec.dx * (tilePx * 0.45);
      const endY = cy + outVec.dy * (tilePx * 0.45);

      for (const item of node.items) {
        const def = getItemDef(item.itemId);
        const ix = Math.round(startX + (endX - startX) * item.progress);
        const iy = Math.round(startY + (endY - startY) * item.progress);
        const mainColor = parseInt(def.colorHex.replace('#', ''), 16) || 0x94a3b8;
        const accentColor = parseInt((def.accentHex ?? '#fef08a').replace('#', ''), 16) || 0xfef08a;

        // Crisp dark outline + item tile + highlight pixel
        this.beltItemGfx.fillStyle(0x0b0f16, 0.92);
        this.beltItemGfx.fillRect(ix - 3, iy - 3, 6, 6);
        this.beltItemGfx.fillStyle(mainColor, 1);
        this.beltItemGfx.fillRect(ix - 2, iy - 2, 4, 4);
        this.beltItemGfx.fillStyle(accentColor, 0.95);
        this.beltItemGfx.fillRect(ix - 1, iy - 1, 2, 2);
      }
    }
  }

  private renderLogisticsNetworkOverlay(
    viewRect: ReturnType<GameScene['app']['camera']['getVisibleWorldRect']>,
    tilePx: number,
    timeMs: number
  ): void {
    if (!this.logisticsOverlayGfx) return;
    this.logisticsOverlayGfx.clear();
    if (!this.logisticsOverlayEnabled) return;

    const pad = tilePx * 4;
    const pulse = 0.55 + Math.sin(timeMs * 0.006) * 0.25;

    for (const node of this.app.world.logistics.getAllNodes()) {
      const px = node.tx * tilePx;
      const py = node.ty * tilePx;
      const wPx = node.width * tilePx;
      const hPx = node.height * tilePx;
      const inView =
        px + wPx >= viewRect.left - pad &&
        px <= viewRect.right + pad &&
        py + hPx >= viewRect.top - pad &&
        py <= viewRect.bottom + pad;

      const netColor = parseInt(getNetworkColorHex(node.networkId).replace('#', ''), 16) || 0x64748b;

      // Dashed line for paired underground belt links
      if (node.kind === 'underground_entry' && node.pairedObjectId) {
        const exitNode = this.app.world.logistics.getNode(node.pairedObjectId);
        if (exitNode) {
          const sx = px + tilePx * 0.5;
          const sy = py + tilePx * 0.5;
          const ex = exitNode.tx * tilePx + tilePx * 0.5;
          const ey = exitNode.ty * tilePx + tilePx * 0.5;
          const dist = Math.hypot(ex - sx, ey - sy);
          const steps = Math.max(2, Math.floor(dist / 6));
          this.logisticsOverlayGfx.lineStyle(1.5, netColor, 0.85);
          for (let i = 0; i < steps; i += 2) {
            const t0 = i / steps;
            const t1 = Math.min(1, (i + 1) / steps);
            this.logisticsOverlayGfx.beginPath();
            this.logisticsOverlayGfx.moveTo(sx + (ex - sx) * t0, sy + (ey - sy) * t0);
            this.logisticsOverlayGfx.lineTo(sx + (ex - sx) * t1, sy + (ey - sy) * t1);
            this.logisticsOverlayGfx.strokePath();
          }
        }
      }

      if (!inView) continue;

      // Network membership outline
      this.logisticsOverlayGfx.lineStyle(1.2, netColor, node.networkId > 0 ? 0.82 : 0.45);
      this.logisticsOverlayGfx.strokeRect(px + 1, py + 1, wPx - 2, hPx - 2);

      const cx = px + wPx * 0.5;
      const cy = py + hPx * 0.5;
      const v = dirToVec(node.dir);

      if (node.kind === 'machine_port' || node.kind === 'storage_port') {
        const portColor = node.kind === 'machine_port' ? 0x38bdf8 : 0x34d399;
        this.logisticsOverlayGfx.fillStyle(portColor, 0.72);
        this.logisticsOverlayGfx.fillCircle(cx, cy, 2.5);
      } else {
        // Flow direction arrow
        this.logisticsOverlayGfx.lineStyle(1.5, 0xfef08a, 0.88);
        this.logisticsOverlayGfx.beginPath();
        this.logisticsOverlayGfx.moveTo(cx - v.dx * 3, cy - v.dy * 3);
        this.logisticsOverlayGfx.lineTo(cx + v.dx * 4, cy + v.dy * 4);
        this.logisticsOverlayGfx.strokePath();
      }

      // Blocked warning ring
      if (node.blocked) {
        this.logisticsOverlayGfx.lineStyle(2, 0xf43f5e, pulse);
        this.logisticsOverlayGfx.strokeCircle(cx, cy, Math.max(wPx, hPx) * 0.48);
      } else if (node.networkId === 0) {
        // Disconnected marker dot
        this.logisticsOverlayGfx.fillStyle(0xfbbf24, 0.85);
        this.logisticsOverlayGfx.fillRect(px + wPx - 4, py + 1, 3, 3);
      }
    }
  }

  private renderUtilityOverlay(
    viewRect: ReturnType<GameScene['app']['camera']['getVisibleWorldRect']>,
    tilePx: number,
    timeMs: number
  ): void {
    if (!this.utilityOverlayGfx) return;
    this.utilityOverlayGfx.clear();
    if (!this.utilityOverlayEnabled) return;

    const pad = tilePx * 6;
    const pulse = 0.55 + Math.sin(timeMs * 0.007) * 0.28;

    // 1. Power wires & cable links
    for (const edge of this.app.world.power.getEdges()) {
      const a = this.app.world.power.getNode(edge.fromId);
      const b = this.app.world.power.getNode(edge.toId);
      if (!a || !b) continue;
      const ax = (a.tx + a.width * 0.5) * tilePx;
      const ay = (a.ty + a.height * 0.5) * tilePx;
      const bx = (b.tx + b.width * 0.5) * tilePx;
      const by = (b.ty + b.height * 0.5) * tilePx;
      const color = parseInt(getPowerNetworkColorHex(edge.networkId).replace('#', ''), 16) || 0x38bdf8;
      this.utilityOverlayGfx.lineStyle(edge.kind === 'pole_wire' ? 1.8 : 1.3, color, edge.kind === 'pole_wire' ? 0.85 : 0.72);
      this.utilityOverlayGfx.beginPath();
      this.utilityOverlayGfx.moveTo(ax, ay);
      this.utilityOverlayGfx.lineTo(bx, by);
      this.utilityOverlayGfx.strokePath();
    }

    // 2. Power nodes (pole range rings, generator glow, battery bars, shortage badges)
    for (const node of this.app.world.power.getAllNodes()) {
      const px = node.tx * tilePx;
      const py = node.ty * tilePx;
      const wPx = node.width * tilePx;
      const hPx = node.height * tilePx;
      if (
        px + wPx < viewRect.left - pad ||
        px > viewRect.right + pad ||
        py + hPx < viewRect.top - pad ||
        py > viewRect.bottom + pad
      ) {
        continue;
      }
      const cx = px + wPx * 0.5;
      const cy = py + hPx * 0.5;
      const netColor = parseInt(getPowerNetworkColorHex(node.networkId).replace('#', ''), 16) || 0x64748b;

      if (node.kind === 'pole' || node.kind === 'pole_hv') {
        this.utilityOverlayGfx.lineStyle(1, netColor, 0.25);
        this.utilityOverlayGfx.strokeCircle(cx, cy, node.config.connectionRangeOverride * tilePx);
        this.utilityOverlayGfx.fillStyle(netColor, 0.9);
        this.utilityOverlayGfx.fillCircle(cx, cy, 3);
      } else if (node.kind === 'battery') {
        const ratio = node.batteryCapacityWh > 0 ? node.batteryChargeWh / node.batteryCapacityWh : 0;
        this.utilityOverlayGfx.fillStyle(0x0b0f16, 0.85);
        this.utilityOverlayGfx.fillRect(px + 2, py + hPx - 5, wPx - 4, 4);
        this.utilityOverlayGfx.fillStyle(ratio > 0.25 ? 0x34d399 : 0xf43f5e, 0.95);
        this.utilityOverlayGfx.fillRect(px + 2, py + hPx - 5, Math.round((wPx - 4) * ratio), 4);
      } else if (
        node.kind === 'generator_basic' ||
        node.kind === 'generator_steam' ||
        node.kind === 'generator_geothermal'
      ) {
        const genColor = node.currentOutputWatts > 0 ? 0xfacc15 : 0xf43f5e;
        this.utilityOverlayGfx.lineStyle(1.6, genColor, pulse);
        this.utilityOverlayGfx.strokeRect(px + 1, py + 1, wPx - 2, hPx - 2);
      } else if (node.kind === 'consumer' && node.currentDemandWatts > 0 && node.satisfaction < 0.95) {
        this.utilityOverlayGfx.lineStyle(2, node.satisfaction < 0.05 ? 0xf43f5e : 0xfbbf24, pulse);
        this.utilityOverlayGfx.strokeCircle(cx, cy, Math.max(wPx, hPx) * 0.48);
      }
    }

    // 3. Fluid pipes, tanks, valves & flow pulse
    const flowPhase = (timeMs * 0.004) % 1;
    for (const fNode of this.app.world.fluids.getAllNodes()) {
      const px = fNode.tx * tilePx;
      const py = fNode.ty * tilePx;
      const wPx = fNode.width * tilePx;
      const hPx = fNode.height * tilePx;
      if (
        px + wPx < viewRect.left - pad ||
        px > viewRect.right + pad ||
        py + hPx < viewRect.top - pad ||
        py > viewRect.bottom + pad
      ) {
        continue;
      }
      const fHex = fNode.fluidId ? getFluidDef(fNode.fluidId).colorHex : '#64748b';
      const color = parseInt(fHex.replace('#', ''), 16) || 0x64748b;
      const fillAlpha = fNode.fluidId ? 0.35 + fNode.pressure * 0.4 : 0.16;

      this.utilityOverlayGfx.fillStyle(color, fillAlpha);
      this.utilityOverlayGfx.fillRect(px + 2, py + 2, wPx - 4, hPx - 4);
      this.utilityOverlayGfx.lineStyle(1.2, fNode.blocked ? 0xf43f5e : color, fNode.blocked ? pulse : 0.85);
      this.utilityOverlayGfx.strokeRect(px + 1, py + 1, wPx - 2, hPx - 2);

      if (fNode.kind === 'tank') {
        const barH = Math.max(1, Math.round((hPx - 6) * fNode.pressure));
        this.utilityOverlayGfx.fillStyle(color, 0.95);
        this.utilityOverlayGfx.fillRect(px + wPx - 6, py + hPx - 3 - barH, 4, barH);
      } else if (fNode.flowRatePerSec > 0.2) {
        const cx = px + wPx * 0.5 + (flowPhase - 0.5) * 6;
        const cy = py + hPx * 0.5;
        this.utilityOverlayGfx.fillStyle(0xffffff, 0.8);
        this.utilityOverlayGfx.fillCircle(cx, cy, 1.8);
      }
    }
  }

  private renderDragAndBlueprintOverlays(tilePx: number): void {
    if (!this.previewGfx) return;

    // Live conveyor drag preview while dragging
    if (this.dragBeltStartTile && this.dragBeltEndTile && this.playerModel) {
      const bId = this.placement.getSelectedBuildingId() ?? 'conveyor_belt';
      const live = this.app.world.logistics.computeBeltDragPreview(
        bId,
        this.dragBeltStartTile.tx,
        this.dragBeltStartTile.ty,
        this.dragBeltEndTile.tx,
        this.dragBeltEndTile.ty,
        this.app.world,
        this.playerModel.inventory,
        this.app.isUnlimitedResourcesEnabled()
      );
      this.drawBeltDragSegments(live, tilePx);
    } else if (this.pendingBeltDragPreview) {
      this.drawBeltDragSegments(this.pendingBeltDragPreview, tilePx);
    }

    // Live electrical cable drag preview
    if (this.dragCableStartTile && this.dragCableEndTile && this.playerModel) {
      const liveCable = this.app.world.power.computeCableDragPreview(
        this.dragCableStartTile.tx,
        this.dragCableStartTile.ty,
        this.dragCableEndTile.tx,
        this.dragCableEndTile.ty,
        this.app.world,
        this.playerModel.inventory,
        this.app.isUnlimitedResourcesEnabled()
      );
      this.drawLinearUtilitySegments(liveCable.segments, tilePx, 0x38bdf8);
    } else if (this.pendingCableDragPreview) {
      this.drawLinearUtilitySegments(this.pendingCableDragPreview.segments, tilePx, 0x38bdf8);
    }

    // Live fluid pipe drag preview
    if (this.dragPipeStartTile && this.dragPipeEndTile && this.playerModel) {
      const livePipe = this.app.world.fluids.computePipeDragPreview(
        this.dragPipeStartTile.tx,
        this.dragPipeStartTile.ty,
        this.dragPipeEndTile.tx,
        this.dragPipeEndTile.ty,
        this.app.world,
        this.playerModel.inventory,
        this.app.isUnlimitedResourcesEnabled()
      );
      this.drawLinearUtilitySegments(livePipe.segments, tilePx, 0x22d3ee);
    } else if (this.pendingPipeDragPreview) {
      this.drawLinearUtilitySegments(this.pendingPipeDragPreview.segments, tilePx, 0x22d3ee);
    }

    // Blueprint capture box
    if (this.bpCaptureStart && this.bpCaptureEnd) {
      const minTx = Math.min(this.bpCaptureStart.tx, this.bpCaptureEnd.tx);
      const maxTx = Math.max(this.bpCaptureStart.tx, this.bpCaptureEnd.tx);
      const minTy = Math.min(this.bpCaptureStart.ty, this.bpCaptureEnd.ty);
      const maxTy = Math.max(this.bpCaptureStart.ty, this.bpCaptureEnd.ty);
      const rx = minTx * tilePx;
      const ry = minTy * tilePx;
      const rw = (maxTx - minTx + 1) * tilePx;
      const rh = (maxTy - minTy + 1) * tilePx;
      this.previewGfx.fillStyle(0x38bdf8, 0.16);
      this.previewGfx.fillRect(rx, ry, rw, rh);
      this.previewGfx.lineStyle(2, 0x38bdf8, 0.95);
      this.previewGfx.strokeRect(rx, ry, rw, rh);
    }

    // Blueprint placement ghost preview
    if (this.interactionMode === 'blueprint_place' && this.pendingBlueprintPreview) {
      for (const entry of this.pendingBlueprintPreview.resolvedEntries) {
        const def = getBuildingDef(entry.buildingId);
        const fp = def ? getRotatedFootprint(def, entry.rotation) : { width: 1, height: 1 };
        const color = entry.valid ? 0x38bdf8 : 0xf43f5e;
        this.previewGfx.fillStyle(color, 0.22);
        this.previewGfx.fillRect(entry.tx * tilePx, entry.ty * tilePx, fp.width * tilePx, fp.height * tilePx);
        this.previewGfx.lineStyle(1.5, color, 0.9);
        this.previewGfx.strokeRect(entry.tx * tilePx, entry.ty * tilePx, fp.width * tilePx, fp.height * tilePx);
      }
    }
  }

  private drawBeltDragSegments(preview: BeltDragPreview, tilePx: number): void {
    if (!this.previewGfx) return;
    for (const seg of preview.segments) {
      const color = seg.valid ? 0x10b981 : 0xf43f5e;
      const px = seg.tx * tilePx;
      const py = seg.ty * tilePx;
      this.previewGfx.fillStyle(color, 0.24);
      this.previewGfx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
      this.previewGfx.lineStyle(1.5, color, 0.9);
      this.previewGfx.strokeRect(px + 1, py + 1, tilePx - 2, tilePx - 2);

      const v = dirToVec(rotationToDir(seg.rotation));
      const cx = px + tilePx * 0.5;
      const cy = py + tilePx * 0.5;
      this.previewGfx.lineStyle(1.5, 0xffffff, 0.9);
      this.previewGfx.beginPath();
      this.previewGfx.moveTo(cx - v.dx * 3, cy - v.dy * 3);
      this.previewGfx.lineTo(cx + v.dx * 4, cy + v.dy * 4);
      this.previewGfx.strokePath();
    }
  }

  private drawLinearUtilitySegments(
    segments: ReadonlyArray<{ tx: number; ty: number; valid: boolean }>,
    tilePx: number,
    validColor: number
  ): void {
    if (!this.previewGfx) return;
    for (const seg of segments) {
      const color = seg.valid ? validColor : 0xf43f5e;
      const px = seg.tx * tilePx;
      const py = seg.ty * tilePx;
      this.previewGfx.fillStyle(color, 0.28);
      this.previewGfx.fillRect(px + 2, py + 2, tilePx - 4, tilePx - 4);
      this.previewGfx.lineStyle(1.5, color, 0.92);
      this.previewGfx.strokeRect(px + 2, py + 2, tilePx - 4, tilePx - 4);
    }
  }

  private renderExcavationOverlay(tilePx: number): void {
    if (!this.excavationGfx) return;
    this.excavationGfx.clear();

    // Queued excavation order boxes & progress bars
    for (const order of this.app.world.excavationQueue.getAll()) {
      const px = order.tx * tilePx;
      const py = order.ty * tilePx;
      const blocked = Boolean(order.blockedReason);
      const stroke = blocked ? 0xf43f5e : 0xf59e0b;
      this.excavationGfx.fillStyle(stroke, order.progress > 0 ? 0.24 : 0.14);
      this.excavationGfx.fillRect(px + 1, py + 1, tilePx - 2, tilePx - 2);
      this.excavationGfx.lineStyle(1, stroke, 0.85);
      this.excavationGfx.strokeRect(px + 1, py + 1, tilePx - 2, tilePx - 2);

      if (order.progress > 0) {
        this.excavationGfx.fillStyle(0x0c0f14, 0.8);
        this.excavationGfx.fillRect(px + 2, py + tilePx - 4, tilePx - 4, 3);
        this.excavationGfx.fillStyle(0xfbbf24, 0.98);
        this.excavationGfx.fillRect(px + 2, py + tilePx - 4, Math.round((tilePx - 4) * order.progress), 3);
      }
    }

    // Active drag-selection or pending confirmation rectangle
    const rect = this.dragBoxStartTile && this.dragBoxEndTile
      ? {
          minTx: Math.min(this.dragBoxStartTile.tx, this.dragBoxEndTile.tx),
          maxTx: Math.max(this.dragBoxStartTile.tx, this.dragBoxEndTile.tx),
          minTy: Math.min(this.dragBoxStartTile.ty, this.dragBoxEndTile.ty),
          maxTy: Math.max(this.dragBoxStartTile.ty, this.dragBoxEndTile.ty),
        }
      : this.pendingExcavationPreview;

    if (rect) {
      const rx = rect.minTx * tilePx;
      const ry = rect.minTy * tilePx;
      const rw = (rect.maxTx - rect.minTx + 1) * tilePx;
      const rh = (rect.maxTy - rect.minTy + 1) * tilePx;
      this.excavationGfx.fillStyle(0xf59e0b, 0.16);
      this.excavationGfx.fillRect(rx, ry, rw, rh);
      this.excavationGfx.lineStyle(2, 0xfbbf24, 0.95);
      this.excavationGfx.strokeRect(rx, ry, rw, rh);
    }
  }

  private renderScanWaves(dt: number): void {
    if (!this.scanWaveGfx) return;
    this.scanWaveGfx.clear();
    for (let i = this.scanWaves.length - 1; i >= 0; i--) {
      const w = this.scanWaves[i];
      w.age += dt;
      if (w.age >= w.duration) {
        this.scanWaves.splice(i, 1);
        continue;
      }
      const p = w.age / w.duration;
      const radius = w.maxRadiusPx * p;
      this.scanWaveGfx.lineStyle(2, w.color, (1 - p) * 0.9);
      this.scanWaveGfx.strokeCircle(w.x, w.y, radius);
      this.scanWaveGfx.lineStyle(1, 0x67e8f9, (1 - p) * 0.4);
      this.scanWaveGfx.strokeCircle(w.x, w.y, radius * 0.68);
    }
  }

  private syncWorldProps(): void {
    const tilePx = this.app.world.getConfig().tileSizePx;
    const allObjs = this.app.world.placedObjects.getAllObjects();
    const activeIds = new Set(allObjs.map((o) => o.id));

    for (const [id, entry] of this.placedSprites.entries()) {
      if (!activeIds.has(id)) {
        entry.sprite.destroy();
        entry.glow?.destroy();
        this.placedSprites.delete(id);
      }
    }

    for (const obj of allObjs) {
      const def = getBuildingDef(obj.buildingId);
      if (!def) continue;
      const fp = getRotatedFootprint(def, obj.rotation);
      const centerX = (obj.tx + fp.width * 0.5) * tilePx;
      const centerY = (obj.ty + fp.height * 0.5) * tilePx;
      const texKey = getBuildingTextureKey(obj.buildingId, obj.state);

      const depth =
        def.rules.blocksPlayerCollision && !(def.rules.isToggleableDoor && obj.state.open)
          ? RENDER_LAYERS.MACHINERY
          : RENDER_LAYERS.MACHINERY - 2;

      let existing = this.placedSprites.get(obj.id);
      if (!existing) {
        const sprite = this.add
          .image(centerX, centerY, texKey)
          .setOrigin(0.5, 0.5)
          .setAngle(obj.rotation)
          .setDepth(depth);
        if (obj.state.damaged) {
          sprite.setTint(0x94a3b8);
        }

        let glow: Phaser.GameObjects.Image | undefined;
        let baseIntensity = 0;
        let baseScale = 1;
        let flicker = false;
        if (def.rules.emitsLight) {
          baseIntensity = def.rules.emitsLight.intensity;
          baseScale = def.rules.emitsLight.radiusPx / 96;
          flicker = Boolean(def.rules.emitsLight.flicker);
          glow = this.add
            .image(centerX, centerY, TEXTURE_KEYS.HEADLAMP_GLOW)
            .setDepth(RENDER_LAYERS.LIGHTING_OVERLAY - 1)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setTint(def.rules.emitsLight.tintHex)
            .setScale(baseScale)
            .setAlpha(baseIntensity);
        }

        existing = {
          sprite,
          glow,
          buildingId: obj.buildingId,
          baseIntensity,
          baseScale,
          flicker,
          isMachine: Boolean(def.rules.machineType),
          damaged: Boolean(obj.state.damaged),
        };
        this.placedSprites.set(obj.id, existing);
      } else {
        existing.sprite
          .setTexture(texKey)
          .setPosition(centerX, centerY)
          .setAngle(obj.rotation)
          .setDepth(depth);
        existing.glow?.setPosition(centerX, centerY);
      }
    }
  }

  private renderPlacementOverlay(inspection: PlacementInspection | null, tilePx: number): void {
    if (!this.previewGfx || !this.previewSprite) return;
    this.previewGfx.clear();

    const mode = this.placement.getMode();
    if (mode === 'none') {
      this.previewSprite.setVisible(false);
      return;
    }

    if (mode === 'place' && inspection) {
      const { def, anchorTx, anchorTy, rotation, validation, affordability } = inspection;
      const ok = validation.valid && affordability.canAfford;
      const color = ok ? 0x10b981 : 0xf43f5e;
      const minX = anchorTx * tilePx;
      const minY = anchorTy * tilePx;
      const widthPx = validation.footprint.width * tilePx;
      const heightPx = validation.footprint.height * tilePx;

      this.previewSprite
        .setTexture(getBuildingTextureKey(def.id))
        .setPosition(minX + widthPx * 0.5, minY + heightPx * 0.5)
        .setAngle(rotation)
        .setTint(ok ? 0x6ee7b7 : 0xfda4af)
        .setAlpha(0.62)
        .setVisible(true);

      for (const cell of validation.occupiedTiles) {
        this.previewGfx.fillStyle(color, 0.16);
        this.previewGfx.fillRect(cell.tx * tilePx, cell.ty * tilePx, tilePx, tilePx);
        this.previewGfx.lineStyle(1, color, 0.45);
        this.previewGfx.strokeRect(cell.tx * tilePx, cell.ty * tilePx, tilePx, tilePx);
      }
      this.previewGfx.lineStyle(2, color, 0.95);
      this.previewGfx.strokeRect(minX, minY, widthPx, heightPx);
      return;
    }

    if (mode === 'dismantle') {
      this.previewSprite.setVisible(false);
      const anchor = this.placement.getAnchor();
      const check = this.placement.inspectDismantleTarget(anchor.tx, anchor.ty, this.app.world, null);
      if (check.target) {
        const def = getBuildingDef(check.target.buildingId);
        const fp = def ? getRotatedFootprint(def, check.target.rotation) : { width: 1, height: 1 };
        const color = check.canDismantle ? 0xf59e0b : 0xf43f5e;
        this.previewGfx.fillStyle(color, 0.22);
        this.previewGfx.fillRect(check.target.tx * tilePx, check.target.ty * tilePx, fp.width * tilePx, fp.height * tilePx);
        this.previewGfx.lineStyle(2, color, 0.95);
        this.previewGfx.strokeRect(check.target.tx * tilePx, check.target.ty * tilePx, fp.width * tilePx, fp.height * tilePx);
      } else {
        this.previewGfx.lineStyle(1, 0xf59e0b, 0.7);
        this.previewGfx.strokeRect(anchor.tx * tilePx, anchor.ty * tilePx, tilePx, tilePx);
      }
    }
  }

  private renderTargetReticle(tilePx: number): void {
    if (!this.targetGfx) return;
    this.targetGfx.clear();
    if (this.placement.getMode() !== 'none') return;

    // Highlight inspected object or tile
    if (this.inspectedTarget?.kind === 'object') {
      const obj = this.app.world.placedObjects.getObjectById(this.inspectedTarget.objectId);
      if (obj) {
        const def = getBuildingDef(obj.buildingId);
        const fp = def ? getRotatedFootprint(def, obj.rotation) : { width: 1, height: 1 };
        this.targetGfx.lineStyle(2, 0x38bdf8, 0.95);
        this.targetGfx.strokeRect(obj.tx * tilePx, obj.ty * tilePx, fp.width * tilePx, fp.height * tilePx);
      }
    } else if (this.inspectedTarget?.kind === 'tile') {
      this.targetGfx.lineStyle(1, 0x38bdf8, 0.85);
      this.targetGfx.strokeRect(this.inspectedTarget.tx * tilePx, this.inspectedTarget.ty * tilePx, tilePx, tilePx);
    }

    // Subtle cursor preview frame for Excavate or Scan mode
    if (this.interactionMode === 'excavate' || this.interactionMode === 'scan') {
      const tx = this.lastProbeTile.tx;
      const ty = this.lastProbeTile.ty;
      if (this.app.world.inBounds(tx, ty)) {
        const color = this.interactionMode === 'scan' ? 0x38bdf8 : 0xf59e0b;
        this.targetGfx.lineStyle(1, color, 0.65);
        this.targetGfx.strokeRect(tx * tilePx, ty * tilePx, tilePx, tilePx);
        if (this.interactionMode === 'scan') {
          const rPx = this.app.world.getExplorationModifiers().scanRadiusTiles * tilePx;
          this.targetGfx.lineStyle(1, 0x38bdf8, 0.25);
          this.targetGfx.strokeCircle(tx * tilePx + 8, ty * tilePx + 8, rPx);
        }
      }
    }
  }

  private spawnChipBurst(worldX: number, worldY: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) this.particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 26 + Math.random() * 64;
      this.particles.push({
        x: worldX,
        y: worldY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        life: 0,
        maxLife: 0.25 + Math.random() * 0.2,
        color: Number.isFinite(color) ? color : 0x94a3b8,
      });
    }
  }

  private updateAndRenderParticles(dt: number): void {
    if (!this.particleGfx) return;
    this.particleGfx.clear();
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += 320 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const alpha = 1 - p.life / p.maxLife;
      this.particleGfx.fillStyle(p.color, alpha);
      this.particleGfx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
    }
  }

  private spawnFloatingNotice(worldX: number, worldY: number, label: string, color: string): void {
    const text = this.add
      .text(Math.round(worldX), Math.round(worldY), label, {
        fontFamily: 'monospace',
        fontSize: '10px',
        color,
        stroke: '#090d14',
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(RENDER_LAYERS.WORLD_CURSOR + 2);
    this.floatingNotices.push({ text, vy: -20, life: 1.05 });
  }

  private updateFloatingNotices(dt: number): void {
    for (let i = this.floatingNotices.length - 1; i >= 0; i--) {
      const n = this.floatingNotices[i];
      n.life -= dt;
      n.text.y += n.vy * dt;
      n.text.setAlpha(Math.max(0, Math.min(1, n.life * 1.4)));
      if (n.life <= 0) {
        n.text.destroy();
        this.floatingNotices.splice(i, 1);
      }
    }
  }

  private showStatusBanner(msg: string, durationSec: number): void {
    this.statusBannerText = msg;
    this.statusBannerTimer = durationSec;
  }

  private buildHudDiagnostics(
    focusX: number,
    focusY: number,
    inspection: PlacementInspection | null
  ): WorldHudDiagnostics {
    const p = this.playerModel!;
    const cfg = this.app.world.getConfig();
    const cm = this.app.world.getChunkManager();
    const cmMetrics = cm.getMetrics(this.app.world.getVisibleChunks().length);
    const renderMetrics = this.chunkRenderer?.getMetrics();

    const ftx = Math.max(0, Math.min(cfg.widthTiles - 1, Math.floor(focusX / cfg.tileSizePx)));
    const fty = Math.max(0, Math.min(cfg.heightTiles - 1, Math.floor(focusY / cfg.tileSizePx)));
    const surfaceTy = this.app.world.getSurfaceHeight(ftx);
    const activeBiome = getBiomeDef(this.app.world.getBiome(ftx, fty));

    const pMode = this.placement.getMode();
    let placementStatusText: string | null = null;
    if (pMode === 'place' && inspection) {
      if (!inspection.validation.valid) {
        placementStatusText = inspection.validation.reason;
      } else if (!inspection.affordability.canAfford) {
        placementStatusText = 'Missing required materials';
      } else if (inspection.affordability.method === 'unlimited') {
        placementStatusText = 'Ready (Unlimited Testing Mode)';
      } else if (inspection.affordability.method === 'item') {
        placementStatusText = `Ready (×${inspection.affordability.itemCount} in inventory)`;
      } else {
        placementStatusText = 'Ready (builds from inventory materials)';
      }
    } else if (pMode === 'dismantle') {
      const a = this.placement.getAnchor();
      const dCheck = this.placement.inspectDismantleTarget(a.tx, a.ty, this.app.world, null);
      placementStatusText = dCheck.reason ?? 'Tap any placed structure to dismantle';
    }

    const probex = Math.max(0, Math.min(cfg.widthTiles - 1, this.lastProbeTile.tx));
    const probey = Math.max(0, Math.min(cfg.heightTiles - 1, this.lastProbeTile.ty));
    const probeTileDef = getTileDef(this.app.world.getTile(probex, probey));
    const probeWallDef = WALL_DEFINITIONS[this.app.world.getWall(probex, probey)];
    const probeBiomeDef = getBiomeDef(this.app.world.getBiome(probex, probey));
    const probeChunk = cm.worldTileToChunkCoord(probex, probey);
    const allLm = this.app.world.discoveryManager.getAll();
    const discoveredLm = allLm.filter((l: DiscoveryLandmark) => l.discovered).length;

    return {
      worldName: cfg.name,
      seed: cfg.seed,
      biomeName: activeBiome.name,
      biomeBadgeColor: activeBiome.badgeColorCss,
      depthTiles: fty - surfaceTy,
      interactionMode: this.interactionMode,
      zoom: this.app.camera.getZoom(),
      zoomTier: this.app.camera.getZoomTier(),
      selectedHotbarIndex: p.selectedHotbarIndex,
      inventoryUsedSlots: p.inventory.getUsedSlotCount(),
      inventoryCapacity: p.inventory.getCapacity(),
      inventoryRevision: this.inventoryRevision,
      collectedResources: p.getCollectedResourceList(),
      totalResources: p.getTotalResourceCount(),
      explorationModifiers: this.app.world.getExplorationModifiers(),
      unlockedUpgradeCount: this.app.world.getUnlockedUpgrades().size,
      excavationQueueCount: this.app.world.excavationQueue.getActiveCount(),
      excavationPreview: this.pendingExcavationPreview,
      discoveredLandmarkCount: discoveredLm,
      totalLandmarkCount: allLm.length,
      discoveredSectorCount: this.app.world.fogOfWar.countDiscoveredCells(),
      surveyedSectorCount: this.app.world.fogOfWar.countSurveyedCells(),
      interactionPrompt: this.statusBannerText,
      placementMode: pMode,
      placementBuildingId: inspection?.def.id ?? null,
      placementBuildingName: inspection?.def.name ?? null,
      placementFootprint: inspection
        ? `${inspection.validation.footprint.width}×${inspection.validation.footprint.height}`
        : null,
      placementRotation: this.placement.getRotation(),
      placementRotatable: Boolean(inspection?.def.rules.rotatable),
      placementValid: Boolean(inspection?.validation.valid),
      placementCanAfford: Boolean(inspection?.affordability.canAfford),
      placementStatusText,
      placementTargetTx: this.placement.getAnchor().tx,
      placementTargetTy: this.placement.getAnchor().ty,
      focusX: Math.round(focusX),
      focusY: Math.round(focusY),
      probeTileX: probex,
      probeTileY: probey,
      probeTileName: probeTileDef.name,
      probeWallName: probeWallDef.name,
      probeBiomeName: probeBiomeDef.name,
      probeChunkCoord: `${probeChunk.cx}, ${probeChunk.cy}`,
      loadedChunks: cmMetrics.loadedChunks,
      visibleChunks: cmMetrics.visibleChunks,
      queuedChunks: cmMetrics.queuedChunks,
      modifiedChunks: cmMetrics.modifiedChunkCount,
      avgGenMs: cmMetrics.avgGenMs,
      avgRenderMs: renderMetrics?.avgRenderMs ?? 0,
      unlimitedResourcesEnabled: this.app.isUnlimitedResourcesEnabled(),
      activeMachineCount: this.app.world.machineManager.getActiveMachineCount(),
      inspectedTarget: this.inspectedTarget,
      logisticsOverlayEnabled: this.logisticsOverlayEnabled,
      utilityOverlayEnabled: this.utilityOverlayEnabled,
      hazardOverlayEnabled: this.hazardOverlayEnabled,
      activeHazardAlerts: this.app.world.environment.getUnacknowledgedAlertCount(),
      criticalHazardAlerts: this.app.world.environment.getSummary(this.app.world).criticalAlerts,
      threatCreatureCount: this.app.world.creatureManager.getThreatCount(),
      beltDragPreview: this.pendingBeltDragPreview,
      cableDragPreview: this.pendingCableDragPreview,
      pipeDragPreview: this.pendingPipeDragPreview,
      blueprintPreview: this.pendingBlueprintPreview,
      activeBlueprintName: this.activeBlueprintId
        ? (this.app.world.blueprints.getById(this.activeBlueprintId)?.name ?? null)
        : null,
      blockedBeltCount: this.app.world.logistics.getAllNodes().filter((n) => n.blocked).length,
      itemsInTransit: this.app.world.logistics
        .getAllNodes()
        .reduce((sum, n) => sum + n.items.length, 0),
      activeResearchPct: (() => {
        const active = this.app.world.research.getActiveEntry();
        return active && active.totalSec > 0
          ? Math.min(100, Math.round((active.progressSec / active.totalSec) * 100))
          : undefined;
      })(),
      activeResearchName: (() => {
        const active = this.app.world.research.getActiveEntry();
        return active ? active.techId : null;
      })(),
      unreadResearchCount: this.app.world.research.getUnreadNotificationCount(),
    };
  }

  getTileInspectionSummary(tx: number, ty: number) {
    const tileId = this.app.world.getTileCollisionSafe(tx, ty);
    const def = getTileDef(tileId);
    const spec = getTileMiningSpec(tileId);
    const discovered = this.app.world.fogOfWar.isDiscovered(tx, ty);
    const surveyed = this.app.world.fogOfWar.isSurveyed(tx, ty);
    const queued = Boolean(this.app.world.excavationQueue.getOrderAt(tx, ty));
    const biome = getBiomeDef(this.app.world.getBiome(tx, ty));
    const deposit = ResourceDepositManager.isExtractableTile(tileId)
      ? this.app.world.depositManager.getOrInitDeposit(this.app.world, tx, ty, tileId)
      : null;
    const mods = this.app.world.getExplorationModifiers();
    return {
      tx,
      ty,
      tileId,
      name: discovered ? def.name : 'Unexplored Sector',
      biomeName: discovered ? biome.name : 'Unknown Strata',
      discovered,
      surveyed,
      destructible: def.destructible,
      hardnessSec: spec.hardnessSec,
      requiredTier: spec.requiredToolTier,
      canExcavateTier: mods.excavationTier >= spec.requiredToolTier,
      queued,
      remainingDepositUnits: deposit?.remainingUnits ?? null,
    };
  }

  // Helper used by MachinePanel or BuildingPanel
  getMachineLabel(objectId: string): string | null {
    const obj = this.app.world.placedObjects.getObjectById(objectId);
    if (!obj) return null;
    const inst = this.app.world.machineManager.getMachine(objectId);
    if (!inst) return obj.label;
    return `${obj.label} [${MACHINE_STATE_LABELS[inst.state]}]`;
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    const focus = this.app.camera.getFocus();
    if (this.backdropGfx) {
      const worldSize = this.app.world.getWorldPixelSize();
      this.app.rendering.updateDepthBackdrop(
        this.backdropGfx,
        gameSize.width,
        gameSize.height,
        focus.y / Math.max(1, worldSize.heightPx)
      );
    }
    if (this.lightingOverlay) {
      this.lightingOverlay.clear();
      this.lightingOverlay.fillStyle(0x06080d, 0.06);
      this.lightingOverlay.fillRect(0, 0, gameSize.width, gameSize.height);
    }
    this.lastFogVersion = -1;
  }

  private handleShutdown(): void {
    this.scale.off('resize', this.handleResize, this);
    this.app.input.setWorldGestureHandlers(null);
    this.app.world.research.onTechCompleted = undefined;
    this.app.world.research.onMilestoneAchieved = undefined;
    this.app.audio.stopAmbient();
    this.lastAmbientBiomeId = -1;
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.pageHideHandler) {
      window.removeEventListener('pagehide', this.pageHideHandler);
      this.pageHideHandler = null;
    }
    if (this.keyDownHandler) {
      window.removeEventListener('keydown', this.keyDownHandler);
      this.keyDownHandler = null;
    }
    this.unbindAction?.();
    this.unbindAction = null;
    this.placement.cancelMode();
    this.app.camera.detach();
    this.chunkRenderer?.destroy();
    this.chunkRenderer = null;
    this.beaconSprite?.destroy();
    this.beaconSprite = null;
    this.beaconGlow?.destroy();
    this.beaconGlow = null;
    this.previewSprite?.destroy();
    this.previewSprite = null;
    for (const entry of this.placedSprites.values()) {
      entry.sprite.destroy();
      entry.glow?.destroy();
    }
    this.placedSprites.clear();
    for (const n of this.floatingNotices) n.text.destroy();
    this.floatingNotices.length = 0;
    this.particles.length = 0;
    this.ambientMotes.length = 0;
    this.scanWaves.length = 0;
    this.backdropGfx = null;
    this.fogGfx = null;
    this.creatureGfx = null;
    this.beltItemGfx = null;
    this.ambientGfx = null;
    this.landmarkGfx = null;
    this.logisticsOverlayGfx = null;
    this.utilityOverlayGfx = null;
    this.hazardOverlayGfx = null;
    this.excavationGfx = null;
    this.scanWaveGfx = null;
    this.previewGfx = null;
    this.targetGfx = null;
    this.particleGfx = null;
    this.lightingOverlay = null;
  }
}
