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
import { getTileDef, WALL_DEFINITIONS } from '../data/registries/TileRegistry';
import type { RotationDegrees } from '../data/types/building';
import type { InputSource } from '../data/types/input';
import type { PlayerSaveSnapshot } from '../data/types/save';
import { TileId } from '../data/types/world';
import type { GameManager } from '../game/GameManager';
import type { EquipmentModifiers } from '../inventory/EquipmentManager';
import { Player, type CollectedResourceEntry, type PlayerAnimState } from '../player/Player';
import { PlayerController } from '../player/PlayerController';
import { PlayerVisualRig } from '../player/PlayerVisualRig';
import { ChunkRenderer } from '../rendering/ChunkRenderer';
import { getBuildingTextureKey } from '../rendering/PixelBuildingSprites';
import { RENDER_LAYERS } from '../rendering/RenderingManager';
import { DropManager } from '../world/DropManager';
import { MiningSystem } from '../world/MiningSystem';
import type { UnsubscribeFn } from './sceneTypes';

export interface GameSceneLaunchData {
  playerSnapshot?: PlayerSaveSnapshot;
}

export interface WorldHudDiagnostics {
  worldName: string;
  seed: number;
  biomeName: string;
  biomeBadgeColor: string;
  depthTiles: number;
  health: number;
  maxHealth: number;
  selectedToolId: string;
  selectedToolName: string;
  selectedHotbarIndex: number;
  inventoryUsedSlots: number;
  inventoryCapacity: number;
  nearbyCrateId: string | null;
  nearbyCrateLabel: string | null;
  nearbyInteractableLabel: string | null;
  activeModifiers: EquipmentModifiers;
  inventoryRevision: number;
  animState: PlayerAnimState;
  collectedResources: CollectedResourceEntry[];
  totalResources: number;
  interactionPrompt: string | null;
  miningFeedback: string | null;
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
  playerX: number;
  playerY: number;
  probeTileX: number;
  probeTileY: number;
  probeTileName: string;
  probeWallName: string;
  probeBiomeName: string;
  probeChunkCoord: string;
  zoom: number;
  loadedChunks: number;
  visibleChunks: number;
  queuedChunks: number;
  modifiedChunks: number;
  avgGenMs: number;
  avgRenderMs: number;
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
}

export class GameScene extends Phaser.Scene {
  private readonly app: GameManager;
  readonly placement = new PlacementController();

  private playerModel: Player | null = null;
  private playerController: PlayerController | null = null;
  private playerRig: PlayerVisualRig | null = null;
  private chunkRenderer: ChunkRenderer | null = null;
  private readonly miningSystem = new MiningSystem();
  private readonly dropManager = new DropManager();

  private backdropGfx: Phaser.GameObjects.Graphics | null = null;
  private targetGfx: Phaser.GameObjects.Graphics | null = null;
  private previewGfx: Phaser.GameObjects.Graphics | null = null;
  private previewSprite: Phaser.GameObjects.Image | null = null;
  private dropGfx: Phaser.GameObjects.Graphics | null = null;
  private particleGfx: Phaser.GameObjects.Graphics | null = null;
  private lightingOverlay: Phaser.GameObjects.Graphics | null = null;
  private beaconSprite: Phaser.GameObjects.Image | null = null;
  private beaconGlow: Phaser.GameObjects.Image | null = null;

  private readonly placedSprites = new Map<string, PlacedVisualEntry>();
  private readonly particles: ChipParticle[] = [];
  private readonly floatingNotices: FloatingNotice[] = [];

  private followCamera = true;
  private lastProbeTile = { tx: 0, ty: 0 };
  private simulationTick = 0;
  private autosaveAccumSec = 0;
  private miningChipAccum = 0;
  private inventoryFullBannerCooldown = 0;
  private statusBannerTimer = 0;
  private statusBannerText: string | null = null;
  private lastBackdropDepthBucket = -1;
  private inventoryRevision = 1;
  private worldPropsDirty = true;
  private unbindAction: UnsubscribeFn | null = null;
  private keyDownHandler: ((ev: KeyboardEvent) => void) | null = null;

  constructor(app: GameManager) {
    super({ key: 'GameScene' });
    this.app = app;
  }

  create(launchData?: GameSceneLaunchData): void {
    this.app.setState('WORLD_EXPLORE');
    this.app.rendering.configurePixelCamera(this.cameras.main);
    this.dropManager.clear();
    this.miningSystem.resetProgress();
    this.placement.cancelMode();
    this.particles.length = 0;
    this.inventoryRevision = 1;
    this.worldPropsDirty = true;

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
    this.playerController = new PlayerController(this.playerModel);

    // Pre-generate outpost & spawn neighborhood chunks immediately before placing sprites
    this.app.world.stepSimulation(
      this.playerModel.position.x,
      this.playerModel.position.y,
      0,
      0,
      3,
      2,
      this.app.saveManager
    );

    // Hydrate persisted world drops if returning from a saved world
    this.dropManager.hydrateDrops(this.app.world.consumePendingLoadedDrops());

    this.backdropGfx = this.add.graphics().setDepth(RENDER_LAYERS.BACKGROUND_SKY).setScrollFactor(0);
    this.lastBackdropDepthBucket = -1;
    this.app.rendering.updateDepthBackdrop(
      this.backdropGfx,
      this.scale.width,
      this.scale.height,
      this.playerModel.position.y / Math.max(1, worldSize.heightPx)
    );

    this.chunkRenderer = new ChunkRenderer(this);
    this.chunkRenderer.syncVisibleChunks(
      this.app.world,
      this.playerModel.position.x,
      this.playerModel.position.y,
      this.app.getDevOverlays(),
      24
    );

    // Outpost Respawn Beacon object in the Upper Caverns starting shelter
    this.beaconSprite = this.add
      .image(beaconPos.x, beaconPos.y, TEXTURE_KEYS.OUTPOST_BEACON)
      .setOrigin(0.5, 1)
      .setDepth(RENDER_LAYERS.MACHINERY);
    this.beaconGlow = this.add
      .image(beaconPos.x, beaconPos.y - 22, TEXTURE_KEYS.HEADLAMP_GLOW)
      .setDepth(RENDER_LAYERS.LIGHTING_OVERLAY - 1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x38bdf8)
      .setScale(1.1)
      .setAlpha(0.7);

    this.syncWorldProps();

    this.playerRig = new PlayerVisualRig(
      this,
      this.playerModel.position.x,
      this.playerModel.position.y
    );

    this.dropGfx = this.add.graphics().setDepth(RENDER_LAYERS.MACHINERY + 2);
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

    this.app.camera.attach(this.cameras.main, worldSize);
    this.app.camera.setFollowTarget(this.playerModel.position, true);
    this.followCamera = true;

    this.app.input.bindCamera(
      this.app.camera,
      (delta) => this.app.camera.adjustZoom(delta),
      (ratio) => this.app.camera.multiplyZoom(ratio)
    );

    this.unbindAction = this.app.events.on('input:action-triggered', ({ action, source }) => {
      if (action === 'zoom-in') {
        this.app.camera.adjustZoom(0.25);
      } else if (action === 'zoom-out') {
        this.app.camera.adjustZoom(-0.25);
      } else if (action === 'jump') {
        if (this.followCamera && this.playerModel && this.playerModel.coyoteTimer > 0) {
          this.app.audio.playJump();
        }
      } else if (action === 'interact') {
        this.handleContextInteract();
      } else if (action === 'primary-action') {
        this.handlePrimaryClick(source);
      } else if (action === 'secondary-action') {
        this.handleSecondaryClickAction();
      } else if (action === 'rotate-placement') {
        this.rotatePlacement();
      } else if (action === 'dismantle-mode') {
        this.toggleDismantleMode();
      } else if (action === 'drop-item') {
        if (this.playerModel) {
          this.dropSlotItem(this.playerModel.selectedHotbarIndex, 1);
        }
      } else if (action === 'toggle-inventory') {
        this.app.ui.toggleInventoryModal('inventory');
      } else if (action === 'toggle-crafting') {
        this.app.ui.toggleInventoryModal('crafting');
      } else if (action === 'toggle-building') {
        this.app.ui.toggleBuildingModal();
      } else if (action === 'toggle-map') {
        this.app.ui.toggleMapDrawer();
      } else if (action === 'pause-menu') {
        if (this.app.ui.isModalOpen()) {
          this.app.ui.closeAllModals();
        } else if (this.placement.getMode() !== 'none') {
          this.cancelPlacementMode();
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

    // Sync initial hotbar slot (in case slot 0 is a placeable or tool)
    this.syncPlacementFromSelectedHotbar();

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  getPlayer(): Player | null {
    return this.playerModel;
  }

  getNearbyStorageObject(): PlacedWorldObject | null {
    if (!this.playerModel) return null;
    const tilePx = this.app.world.getConfig().tileSizePx;
    return this.app.world.placedObjects.findNearestStorageObject(
      this.playerModel.position.x,
      this.playerModel.position.y - 8,
      tilePx,
      62
    );
  }

  getNearbyInteractableObject(): PlacedWorldObject | null {
    if (!this.playerModel) return null;
    const tilePx = this.app.world.getConfig().tileSizePx;
    return this.app.world.placedObjects.findNearestInteractable(
      this.playerModel.position.x,
      this.playerModel.position.y - 8,
      tilePx,
      62
    );
  }

  markInventoryStateDirty(): void {
    this.playerModel?.syncEquipmentState();
    this.inventoryRevision++;
    this.worldPropsDirty = true;
    this.app.ui.refreshInventoryModalIfOpen();
    this.app.ui.refreshBuildingModalIfOpen();
  }

  private syncPlacementFromSelectedHotbar(): void {
    if (!this.playerModel) return;
    const stack = this.playerModel.getSelectedHotbarStack();
    const def = stack ? getItemDef(stack.itemId) : null;
    if (def?.placeable && def.placeableBuildingId) {
      this.startBuildingPlacement(def.placeableBuildingId, 'hotbar');
    } else if (this.placement.getMode() !== 'none') {
      this.placement.cancelMode();
    }
  }

  selectHotbarSlot(index: number): void {
    if (!this.playerModel) return;
    this.playerModel.setHotbarIndex(index);
    this.miningSystem.resetProgress();
    this.syncPlacementFromSelectedHotbar();
    this.markInventoryStateDirty();
    this.app.audio.playUiClick();
  }

  setSelectedTool(toolId: string): void {
    if (!this.playerModel) return;
    this.playerModel.selectToolOnHotbarOrActive(toolId);
    this.miningSystem.resetProgress();
    this.placement.cancelMode();
    this.markInventoryStateDirty();
    this.app.audio.playUiClick();
  }

  startBuildingPlacement(buildingId: string, source: PlacementActivationSource = 'menu'): boolean {
    if (!this.placement.enterPlaceMode(buildingId, source)) return false;
    this.miningSystem.resetProgress();
    if (this.playerModel) {
      const tilePx = this.app.world.getConfig().tileSizePx;
      const baseTx = Math.floor(this.playerModel.position.x / tilePx);
      const baseTy = Math.floor((this.playerModel.position.y - 2) / tilePx);
      this.placement.setAnchorFromCursorTile(baseTx + this.playerModel.facing * 2, baseTy);
    }
    const def = getBuildingDef(buildingId);
    if (def && source === 'menu') {
      this.app.ui.closeBuildingModal();
      this.app.ui.closeInventoryModal();
      this.app.audio.playUiClick();
      this.showStatusBanner(
        `Build Preview: ${def.name} · Tap/Point to aim, R Rotate, Place to confirm`,
        2.6
      );
    }
    return true;
  }

  toggleDismantleMode(): void {
    this.miningSystem.resetProgress();
    this.placement.enterDismantleMode();
    if (this.placement.getMode() === 'dismantle' && this.playerModel) {
      const tilePx = this.app.world.getConfig().tileSizePx;
      const baseTx = Math.floor(this.playerModel.position.x / tilePx);
      const baseTy = Math.floor((this.playerModel.position.y - 2) / tilePx);
      this.placement.setTargetTile(baseTx + this.playerModel.facing, baseTy);
      this.showStatusBanner('Dismantle Mode · Select any placed object to recover materials', 2.4);
    } else {
      this.showStatusBanner('Exited Dismantle Mode', 1.2);
    }
    this.app.audio.playUiClick();
  }

  rotatePlacement(): void {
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
    if (this.placement.getMode() === 'none') return;
    this.placement.cancelMode();
    this.app.audio.playUiClick();
    this.showStatusBanner('Placement cancelled', 1.2);
  }

  confirmActivePlacementOrDismantle(): { ok: boolean; message?: string } {
    if (!this.playerModel) return { ok: false, message: 'No active explorer.' };
    const tilePx = this.app.world.getConfig().tileSizePx;

    if (this.placement.getMode() === 'dismantle') {
      const target = this.placement.getAnchor();
      const res = this.placement.tryDismantleAt(
        target.tx,
        target.ty,
        this.app.world,
        this.playerModel,
        this.dropManager
      );
      if (res.ok && res.def) {
        this.playerController?.triggerInteractAnim(0.24);
        this.app.audio.playBlockBreak();
        this.spawnFloatingNotice(
          target.tx * tilePx + 8,
          target.ty * tilePx,
          `Dismantled ${res.def.name}`,
          '#fbbf24'
        );
        this.showStatusBanner(`Recovered materials from ${res.def.name}`, 1.8);
        this.worldPropsDirty = true;
        this.markInventoryStateDirty();
        return { ok: true, message: `Dismantled ${res.def.name}` };
      }
      this.showStatusBanner(res.reason ?? 'No placed structure here.', 1.6);
      return { ok: false, message: res.reason };
    }

    if (this.placement.getMode() === 'place') {
      const res = this.placement.tryConfirmPlacement(this.app.world, this.playerModel);
      if (res.ok && res.object && res.def) {
        this.playerController?.triggerInteractAnim(0.24);
        this.app.audio.playUiConfirm();
        this.worldPropsDirty = true;
        this.markInventoryStateDirty();

        const fp = getRotatedFootprint(res.def, res.object.rotation);
        const cx = (res.object.tx + fp.width * 0.5) * tilePx;
        const cy = res.object.ty * tilePx;
        this.spawnFloatingNotice(cx, cy, `${res.def.name} Built`, '#34d399');

        if (res.object.container) {
          this.showStatusBanner(`${res.object.label} built · Press E or Use to open`, 2.0);
        } else if (res.def.rules.isToggleableDoor) {
          this.showStatusBanner(`${res.def.name} built · Press E or Use to open/close`, 2.0);
        }
        return { ok: true, message: `Built ${res.def.name}` };
      }
      this.showStatusBanner(res.reason ?? 'Cannot place here.', 1.6);
      return { ok: false, message: res.reason };
    }

    return { ok: false, message: 'No active placement mode.' };
  }

  dismantleWorldObject(objectId: string): { ok: boolean; message?: string } {
    if (!this.playerModel) return { ok: false, message: 'No active explorer.' };
    const obj = this.app.world.placedObjects.getObjectById(objectId);
    if (!obj) return { ok: false, message: 'Structure not found.' };
    this.placement.setTargetTile(obj.tx, obj.ty);
    const res = this.placement.tryDismantleAt(
      obj.tx,
      obj.ty,
      this.app.world,
      this.playerModel,
      this.dropManager
    );
    if (res.ok && res.def) {
      this.app.audio.playPickup();
      this.showStatusBanner(`Dismantled ${res.def.name}`, 1.6);
      this.worldPropsDirty = true;
      this.markInventoryStateDirty();
      return { ok: true, message: `Dismantled ${res.def.name}` };
    }
    this.showStatusBanner(res.reason ?? 'Cannot dismantle structure.', 1.6);
    return { ok: false, message: res.reason };
  }

  useSlotItem(slotIndex: number, targetTx?: number, targetTy?: number): { ok: boolean; message?: string } {
    if (!this.playerModel) return { ok: false, message: 'No active explorer.' };
    const stack = this.playerModel.inventory.getSlot(slotIndex);
    if (!stack) return { ok: false, message: 'Slot is empty.' };

    const def = getItemDef(stack.itemId);
    if (def.consumable && typeof def.healAmount === 'number') {
      const res = this.playerModel.consumeSlotItem(slotIndex);
      if (res.ok) {
        this.playerController?.triggerInteractAnim(0.28);
        this.app.audio.playUiConfirm();
        this.spawnFloatingNotice(
          this.playerModel.position.x,
          this.playerModel.position.y - 30,
          `+${res.healed} HP`,
          '#34d399'
        );
        this.showStatusBanner(`Used ${res.itemName} (+${res.healed} HP)`, 1.8);
        this.markInventoryStateDirty();
        return { ok: true, message: `Restored +${res.healed} HP` };
      }
      this.showStatusBanner(res.reason ?? 'Cannot consume right now', 1.4);
      return { ok: false, message: res.reason };
    }

    if (def.placeable && def.placeableBuildingId) {
      this.playerModel.setHotbarIndex(slotIndex);
      this.startBuildingPlacement(def.placeableBuildingId, 'hotbar');
      if (typeof targetTx === 'number' && typeof targetTy === 'number') {
        this.placement.setAnchorFromCursorTile(targetTx, targetTy);
        return this.confirmActivePlacementOrDismantle();
      }
      return { ok: true, message: `Previewing ${def.name}` };
    }

    if (def.equippableSlot) {
      const res = this.playerModel.equipment.equipFromInventory(this.playerModel.inventory, slotIndex);
      if (res.ok) {
        this.app.audio.playUiConfirm();
        this.showStatusBanner(`Equipped ${def.name}`, 1.6);
        this.markInventoryStateDirty();
        return { ok: true, message: `Equipped ${def.name}` };
      }
      this.showStatusBanner(res.reason ?? 'Cannot equip item', 1.5);
      return { ok: false, message: res.reason };
    }

    return { ok: false, message: `${def.name} cannot be used directly.` };
  }

  dropSlotItem(slotIndex: number, quantity = 1): { ok: boolean; message?: string } {
    if (!this.playerModel) return { ok: false, message: 'No active explorer.' };
    const stack = this.playerModel.inventory.getSlot(slotIndex);
    if (!stack) return { ok: false, message: 'Empty slot.' };

    const removed = this.playerModel.inventory.removeFromSlot(slotIndex, quantity);
    if (!removed) return { ok: false, message: 'Nothing to drop.' };

    this.dropManager.dropFromPlayer(this.playerModel, removed.itemId, removed.quantity);
    this.playerController?.triggerInteractAnim(0.2);
    this.app.audio.playUiClick();
    const def = getItemDef(removed.itemId);
    this.showStatusBanner(`Dropped ${removed.quantity}× ${def.name}`, 1.4);
    this.markInventoryStateDirty();
    return { ok: true };
  }

  respawnAtOutpost(): void {
    if (!this.playerModel) return;
    this.playerModel.respawnAtBase();
    this.showStatusBanner('Returned to Outpost Beacon (Inventory Retained)', 2.4);
    this.app.audio.playUiConfirm();
  }

  toggleCameraFollow(): boolean {
    this.followCamera = !this.followCamera;
    if (this.followCamera && this.playerModel) {
      this.app.camera.setFollowTarget(this.playerModel.position, false);
    } else {
      this.app.camera.setFollowTarget(null);
    }
    return this.followCamera;
  }

  isCameraFollowing(): boolean {
    return this.followCamera;
  }

  jumpToSurface(): void {
    const spawn = this.app.world.getSpawnPosition();
    this.teleportFocus(spawn.x, spawn.y);
  }

  jumpToDepthRatio(ratio: number): void {
    const worldSize = this.app.world.getWorldPixelSize();
    const clamped = Math.max(0.05, Math.min(0.95, ratio));
    const focus = this.app.camera.getFocus();
    const x = Math.max(64, Math.min(worldSize.widthPx - 64, focus.x || worldSize.widthPx * 0.5));
    const y = Math.floor(worldSize.heightPx * clamped);
    this.teleportFocus(x, y);
  }

  async saveNow(): Promise<boolean> {
    if (!this.playerModel) return false;
    return this.app.world.saveWorldState(
      this.app.saveManager,
      this.playerModel.toSnapshot(),
      this.simulationTick,
      this.dropManager.serializeDrops()
    );
  }

  update(time: number, delta: number): void {
    if (!this.playerModel || !this.playerController) return;
    const input = this.app.input.sampleSnapshot();
    const worldSize = this.app.world.getWorldPixelSize();
    const tilePx = this.app.world.getConfig().tileSizePx;

    let latestMiningStatus = this.miningSystem.inspectTarget(
      this.playerModel,
      this.app.world,
      this.lastProbeTile.tx,
      this.lastProbeTile.ty
    );

    const dt = this.app.time.advance(delta, (fixedDt, tick) => {
      this.simulationTick = tick;

      if (this.followCamera) {
        const res = this.playerController!.updatePhysics(input, fixedDt, this.app.world);
        if (res.respawned) {
          this.showStatusBanner('Respawned at Outpost Beacon · Inventory Retained', 2.6);
        }
      } else if (Math.abs(input.movement.horizontal) > 0.05 || Math.abs(input.movement.vertical) > 0.05) {
        const speed = 340 * fixedDt;
        this.app.camera.panByWorldDelta(
          input.movement.horizontal * speed,
          input.movement.vertical * speed
        );
      }

      // Resolve cursor tile (mouse cursor on desktop; touch tap/drag on canvas or auto-aim for virtual Mine button)
      const devMode = this.app.getDevToolMode();
      let targetTx = Math.floor(input.pointer.worldX / tilePx);
      let targetTy = Math.floor(input.pointer.worldY / tilePx);
      const pMode = this.placement.getMode();

      if (pMode !== 'none') {
        if (input.lastUsedSource === 'keyboard-mouse' && !input.pointer.isOverUi) {
          if (pMode === 'place') {
            this.placement.setAnchorFromCursorTile(targetTx, targetTy);
          } else {
            this.placement.setTargetTile(targetTx, targetTy);
          }
        } else if (
          input.lastUsedSource === 'touch' &&
          input.pointer.primaryDown &&
          !input.pointer.isOverUi
        ) {
          if (pMode === 'place') {
            this.placement.setAnchorFromCursorTile(targetTx, targetTy);
          } else {
            this.placement.setTargetTile(targetTx, targetTy);
          }
        }
      } else if (input.virtualMineHeld) {
        const auto = this.miningSystem.resolveAutoAimTile(
          this.playerModel!,
          this.app.world,
          input.movement.horizontal,
          input.movement.vertical
        );
        targetTx = auto.tx;
        targetTy = auto.ty;
      }

      this.lastProbeTile = { tx: targetTx, ty: targetTy };

      const miningHeld =
        pMode === 'none' &&
        devMode === 'probe' &&
        ((input.pointer.primaryDown && !input.pointer.isOverUi) || input.virtualMineHeld);

      const { status, minedEvent } = this.miningSystem.stepMining(
        this.playerModel!,
        this.app.world,
        targetTx,
        targetTy,
        miningHeld,
        fixedDt
      );
      latestMiningStatus = status;

      if (status.state === 'mining') {
        this.playerController!.triggerMiningSwing(0.14);
        this.miningChipAccum += fixedDt;
        if (this.miningChipAccum >= 0.14) {
          this.miningChipAccum = 0;
          this.app.audio.playMineChip();
          const defColor = parseInt(getTileDef(status.tileId).mapColorHex.replace('#', ''), 16);
          this.spawnChipBurst(targetTx * tilePx + 8, targetTy * tilePx + 8, defColor, 3);
        }
      } else {
        this.miningChipAccum = 0;
      }

      if (minedEvent) {
        this.app.audio.playBlockBreak();
        const colorNum = parseInt(minedEvent.colorHex.replace('#', ''), 16);
        this.spawnChipBurst(minedEvent.worldX, minedEvent.worldY, colorNum, 8);

        // Detach unsupported lighting/switches adjacent to broken block
        const detached = this.app.world.placedObjects.detachUnsupportedAround(
          minedEvent.tx,
          minedEvent.ty,
          this.app.world
        );
        if (detached.length > 0) {
          this.worldPropsDirty = true;
          for (const d of detached) {
            for (const rec of d.recovery) {
              const itemDef = getItemDef(rec.itemId);
              this.dropManager.spawnDrop(
                rec.itemId,
                itemDef.name,
                itemDef.colorHex,
                d.object.tx * tilePx + 8,
                d.object.ty * tilePx + 8,
                rec.quantity
              );
            }
          }
        }

        if (minedEvent.dropResourceKey) {
          this.dropManager.spawnDrop(
            minedEvent.dropResourceKey,
            minedEvent.dropLabel,
            minedEvent.colorHex,
            minedEvent.worldX,
            minedEvent.worldY,
            1
          );
        }
      } else if (
        miningHeld &&
        (status.state === 'locked' || status.state === 'indestructible' || status.state === 'out-of-range')
      ) {
        if (status.reason) {
          this.showStatusBanner(status.reason, 1.2);
        }
      }

      // Update active dropped items & magnetic collection with overflow protection
      this.inventoryFullBannerCooldown = Math.max(0, this.inventoryFullBannerCooldown - fixedDt);
      const dropRes = this.dropManager.update(fixedDt, this.app.world, this.playerModel!);
      if (dropRes.collected.length > 0) {
        for (const pickup of dropRes.collected) {
          this.app.audio.playPickup();
          this.spawnFloatingNotice(
            pickup.worldX,
            pickup.worldY - 8,
            `+${pickup.quantityAdded} ${pickup.label}`,
            '#fbbf24'
          );
        }
        this.inventoryRevision++;
      }
      if (dropRes.inventoryFullBlocked && this.inventoryFullBannerCooldown <= 0) {
        this.inventoryFullBannerCooldown = 2.5;
        this.showStatusBanner('Inventory full — dropped item remains on ground', 2.0);
      }

      const camFocus = this.app.camera.getFocus();
      this.app.world.stepSimulation(
        camFocus.x,
        camFocus.y,
        tick,
        fixedDt,
        3,
        2,
        this.app.saveManager
      );
    });

    if (!this.followCamera && (Math.abs(input.panDelta.x) > 0 || Math.abs(input.panDelta.y) > 0)) {
      this.app.camera.panByScreenDelta(input.panDelta.x, input.panDelta.y);
    }

    this.app.camera.update(dt);
    const camFocus = this.app.camera.getFocus();

    this.chunkRenderer?.syncVisibleChunks(
      this.app.world,
      camFocus.x,
      camFocus.y,
      this.app.getDevOverlays(),
      5.5
    );

    if (this.worldPropsDirty) {
      this.syncWorldProps();
      this.worldPropsDirty = false;
    }

    // Depth-reactive sky-to-cavern backdrop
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

    // Visual rig, headlamp glow, beacon & placed lighting glows, drops, particles, preview ghost
    this.playerRig?.update(this.playerModel, dt, input.pointer.worldX, input.pointer.worldY);
    if (this.beaconGlow) {
      this.beaconGlow.setAlpha(0.55 + Math.sin(time * 0.004) * 0.16);
    }
    let lIdx = 0;
    for (const entry of this.placedSprites.values()) {
      if (entry.glow) {
        if (entry.flicker) {
          const flicker = Math.sin(time * 0.009 + lIdx * 1.7) * 0.09;
          entry.glow.setAlpha(entry.baseIntensity + flicker);
          entry.glow.setScale(entry.baseScale + flicker * 0.35);
        } else {
          entry.glow.setAlpha(entry.baseIntensity);
          entry.glow.setScale(entry.baseScale);
        }
        lIdx++;
      }
    }

    const inspection = this.placement.inspectPlacement(this.app.world, this.playerModel);
    this.renderPlacementOverlay(inspection, tilePx);
    this.renderDrops(time);
    this.updateAndRenderParticles(dt);
    this.renderTargetReticle(latestMiningStatus, tilePx);
    this.updateFloatingNotices(dt);

    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer = Math.max(0, this.statusBannerTimer - dt);
      if (this.statusBannerTimer === 0) this.statusBannerText = null;
    }

    // Periodic autosave if world or inventory changed
    this.autosaveAccumSec += dt;
    if (this.autosaveAccumSec >= 20) {
      this.autosaveAccumSec = 0;
      if (
        this.app.world.getChunkManager().getModifiedChunkKeys().length > 0 ||
        this.inventoryRevision > 1 ||
        this.app.world.placedObjects.getAllObjects().length > 1
      ) {
        void this.saveNow();
      }
    }

    this.app.ui.updateHud(
      this.buildHudDiagnostics(camFocus.x, camFocus.y, latestMiningStatus.reason ?? null, inspection),
      input.pointer.worldX,
      input.pointer.worldY
    );
  }

  private interactWithWorldObject(obj: PlacedWorldObject): void {
    const res = this.app.world.placedObjects.toggleObjectInteraction(obj.id);
    if (!res) return;

    this.playerController?.triggerInteractAnim(0.24);
    this.app.audio.playUiClick();

    if (res.kind === 'storage') {
      this.app.ui.openStorageCrateModal(obj.id);
      return;
    }

    if (res.kind === 'door' || res.kind === 'switch') {
      this.worldPropsDirty = true;
      this.showStatusBanner(res.message, 1.5);
      const tilePx = this.app.world.getConfig().tileSizePx;
      this.spawnFloatingNotice(obj.tx * tilePx + 8, obj.ty * tilePx, res.message, '#38bdf8');
    }
  }

  private handleContextInteract(): void {
    if (!this.playerModel) return;

    // 1. Prioritize nearby doors, switches, or storage containers
    const nearbyInteractable = this.getNearbyInteractableObject();
    if (nearbyInteractable) {
      this.interactWithWorldObject(nearbyInteractable);
      return;
    }

    // 2. Check Outpost Respawn Beacon
    const beaconPos = this.app.world.getOutpostBeaconPosition();
    const dist = Math.hypot(
      this.playerModel.position.x - beaconPos.x,
      this.playerModel.position.y - beaconPos.y
    );
    if (dist <= 48) {
      this.playerController?.triggerInteractAnim(0.32);
      this.playerModel.setRespawnPoint(beaconPos.x, beaconPos.y);
      this.playerModel.health = this.playerModel.maxHealth;
      this.app.audio.playUiConfirm();
      this.spawnFloatingNotice(beaconPos.x, beaconPos.y - 36, 'Outpost Beacon Synced', '#67e8f9');
      this.showStatusBanner('Respawn Point Synchronized · Health Restored', 2.2);
      void this.saveNow();
      return;
    }

    // 3. If in place mode, pressing Use confirms placement; otherwise if holding consumable, use it
    if (this.placement.getMode() !== 'none') {
      this.confirmActivePlacementOrDismantle();
      return;
    }

    const activeStack = this.playerModel.getSelectedHotbarStack();
    if (activeStack) {
      const def = getItemDef(activeStack.itemId);
      if (def.consumable || def.placeable) {
        this.useSlotItem(this.playerModel.selectedHotbarIndex);
        return;
      }
    }

    this.showStatusBanner('Stand near a Storage Container, Door, Switch, or Outpost Beacon', 1.8);
  }

  private handlePrimaryClick(source: InputSource): void {
    const devMode = this.app.getDevToolMode();
    if (devMode !== 'probe' && this.app.getSettings().developerToolsEnabled) {
      const snap = this.app.input.sampleSnapshot();
      const tileSize = this.app.world.getConfig().tileSizePx;
      const tx = Math.floor(snap.pointer.worldX / tileSize);
      const ty = Math.floor(snap.pointer.worldY / tileSize);
      if (!this.app.world.inBounds(tx, ty)) return;
      if (devMode === 'remove') {
        if (this.app.world.removeBlock(tx, ty)) this.app.audio.playBlockBreak();
      } else if (devMode === 'place-stone') {
        if (this.app.world.setBlock(tx, ty, TileId.Stone)) this.app.audio.playUiConfirm();
      } else if (devMode === 'place-lumina') {
        if (this.app.world.setBlock(tx, ty, TileId.LuminaCrystal)) this.app.audio.playUiConfirm();
      } else if (devMode === 'place-water') {
        if (this.app.world.setBlock(tx, ty, TileId.Water)) this.app.audio.playUiConfirm();
      }
      return;
    }

    const mode = this.placement.getMode();
    if (mode !== 'none') {
      // Desktop mouse click confirms immediately; Touch positions ghost preview smoothly & confirms via button
      if (source === 'keyboard-mouse') {
        const snap = this.app.input.sampleSnapshot();
        const tileSize = this.app.world.getConfig().tileSizePx;
        const tx = Math.floor(snap.pointer.worldX / tileSize);
        const ty = Math.floor(snap.pointer.worldY / tileSize);
        if (mode === 'place') {
          this.placement.setAnchorFromCursorTile(tx, ty);
        } else {
          this.placement.setTargetTile(tx, ty);
        }
        this.confirmActivePlacementOrDismantle();
      }
    }
  }

  private handleSecondaryClickAction(): void {
    if (!this.playerModel) return;

    // Right-click exits placement or dismantle mode cleanly
    if (this.placement.getMode() !== 'none') {
      this.cancelPlacementMode();
      return;
    }

    const snap = this.app.input.sampleSnapshot();
    const tileSize = this.app.world.getConfig().tileSizePx;
    const tx = Math.floor(snap.pointer.worldX / tileSize);
    const ty = Math.floor(snap.pointer.worldY / tileSize);

    // Clicking on a Storage Container, Door, or Switch within reach interacts with it
    const clickedObj = this.app.world.placedObjects.getObjectAtTile(tx, ty);
    if (clickedObj) {
      const nearest = this.app.world.placedObjects.findNearestObject(
        this.playerModel.position.x,
        this.playerModel.position.y - 8,
        tileSize,
        74,
        (c) => c.id === clickedObj.id
      );
      if (nearest) {
        this.interactWithWorldObject(clickedObj);
        return;
      }
      this.showStatusBanner(`Move closer to interact with ${clickedObj.label}`, 1.4);
      return;
    }

    // Active hotbar consumable executes on Right-Click
    const active = this.playerModel.getSelectedHotbarStack();
    if (active) {
      const def = getItemDef(active.itemId);
      if (def.consumable) {
        this.useSlotItem(this.playerModel.selectedHotbarIndex, tx, ty);
        return;
      }
    }

    if (!this.app.world.inBounds(tx, ty)) return;
    const def = getTileDef(this.app.world.getTile(tx, ty));
    const biome = getBiomeDef(this.app.world.getBiome(tx, ty));
    this.showStatusBanner(`${def.name} (${biome.name})`, 1.8);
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
    if (!this.previewGfx || !this.previewSprite || !this.playerModel) return;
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

      // Translucent ghost sprite
      this.previewSprite
        .setTexture(getBuildingTextureKey(def.id))
        .setPosition(minX + widthPx * 0.5, minY + heightPx * 0.5)
        .setAngle(rotation)
        .setTint(ok ? 0x6ee7b7 : 0xfda4af)
        .setAlpha(0.62)
        .setVisible(true);

      // Footprint tile grid cells + outer boundary frame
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
      const check = this.placement.inspectDismantleTarget(
        anchor.tx,
        anchor.ty,
        this.app.world,
        this.playerModel
      );
      if (check.target) {
        const def = getBuildingDef(check.target.buildingId);
        const fp = def ? getRotatedFootprint(def, check.target.rotation) : { width: 1, height: 1 };
        const rx = check.target.tx * tilePx;
        const ry = check.target.ty * tilePx;
        const rw = fp.width * tilePx;
        const rh = fp.height * tilePx;
        const color = check.canDismantle ? 0xf59e0b : 0xf43f5e;
        this.previewGfx.fillStyle(color, 0.22);
        this.previewGfx.fillRect(rx, ry, rw, rh);
        this.previewGfx.lineStyle(2, color, 0.95);
        this.previewGfx.strokeRect(rx, ry, rw, rh);
      } else {
        this.previewGfx.lineStyle(1, 0xf59e0b, 0.7);
        this.previewGfx.strokeRect(anchor.tx * tilePx, anchor.ty * tilePx, tilePx, tilePx);
      }
    }
  }

  private teleportFocus(worldX: number, worldY: number): void {
    if (!this.playerModel) return;
    const worldSize = this.app.world.getWorldPixelSize();
    const x = Math.max(16, Math.min(worldSize.widthPx - 16, worldX));
    const y = Math.max(16, Math.min(worldSize.heightPx - 16, worldY));
    this.playerController?.setPosition(x, y, this.playerModel.facing);
    if (this.followCamera) {
      this.app.camera.setFollowTarget(this.playerModel.position, true);
    } else {
      this.app.camera.setFocusImmediate(x, y);
    }
    this.app.world.stepSimulation(x, y, this.simulationTick, 0, 3, 2, this.app.saveManager);
  }

  private renderDrops(timeMs: number): void {
    if (!this.dropGfx) return;
    this.dropGfx.clear();
    for (const drop of this.dropManager.getDrops()) {
      const bobY = Math.sin(timeMs * 0.006 + drop.id) * 1.5;
      const color = parseInt(drop.colorHex.replace('#', ''), 16) || 0xf59e0b;
      const dx = Math.round(drop.x - 4);
      const dy = Math.round(drop.y - 4 + bobY);
      this.dropGfx.fillStyle(0x090d14, 0.9);
      this.dropGfx.fillRect(dx - 1, dy - 1, 10, 10);
      this.dropGfx.fillStyle(color, 1);
      this.dropGfx.fillRect(dx, dy, 8, 8);
      this.dropGfx.fillStyle(0xffffff, 0.45);
      this.dropGfx.fillRect(dx + 1, dy + 1, 3, 2);
    }
  }

  private spawnChipBurst(worldX: number, worldY: number, color: number, count: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 90) this.particles.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 28 + Math.random() * 68;
      this.particles.push({
        x: worldX,
        y: worldY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 35,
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

  private renderTargetReticle(
    status: ReturnType<MiningSystem['inspectTarget']>,
    tilePx: number
  ): void {
    if (!this.targetGfx) return;
    this.targetGfx.clear();
    if (this.placement.getMode() !== 'none') return;
    if (status.state === 'air') return;

    const px = status.tx * tilePx;
    const py = status.ty * tilePx;
    const stroke =
      status.state === 'mining' || status.state === 'ready'
        ? 0xf59e0b
        : status.state === 'locked' || status.state === 'indestructible'
          ? 0xf43f5e
          : 0x64748b;

    this.targetGfx.lineStyle(1, stroke, 0.92);
    this.targetGfx.strokeRect(px, py, tilePx, tilePx);

    if (status.state === 'mining' && status.progress > 0) {
      this.targetGfx.fillStyle(0x0c0f14, 0.72);
      this.targetGfx.fillRect(px + 2, py + tilePx - 4, tilePx - 4, 3);
      this.targetGfx.fillStyle(0xfbbf24, 0.95);
      this.targetGfx.fillRect(px + 2, py + tilePx - 4, Math.round((tilePx - 4) * status.progress), 3);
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
    this.floatingNotices.push({ text, vy: -22, life: 0.95 });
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
    passiveMiningReason: string | null,
    inspection: PlacementInspection | null
  ): WorldHudDiagnostics {
    const p = this.playerModel!;
    const cfg = this.app.world.getConfig();
    const cm = this.app.world.getChunkManager();
    const cmMetrics = cm.getMetrics(this.app.world.getVisibleChunks().length);
    const renderMetrics = this.chunkRenderer?.getMetrics();

    const ptx = Math.max(0, Math.min(cfg.widthTiles - 1, Math.floor(p.position.x / cfg.tileSizePx)));
    const pty = Math.max(0, Math.min(cfg.heightTiles - 1, Math.floor(p.position.y / cfg.tileSizePx)));
    const surfaceTy = this.app.world.getSurfaceHeight(ptx);
    const activeBiome = getBiomeDef(this.app.world.getBiome(ptx, pty));

    const nearbyCrate = this.getNearbyStorageObject();
    const nearbyInteractable = this.getNearbyInteractableObject();
    const beaconPos = this.app.world.getOutpostBeaconPosition();
    const nearBeacon = Math.hypot(p.position.x - beaconPos.x, p.position.y - beaconPos.y) <= 48;

    const heldStack = p.getSelectedHotbarStack();
    const heldDef = heldStack ? getItemDef(heldStack.itemId) : null;

    const pMode = this.placement.getMode();
    let placementStatusText: string | null = null;
    if (pMode === 'place' && inspection) {
      if (!inspection.validation.valid) {
        placementStatusText = inspection.validation.reason;
      } else if (!inspection.affordability.canAfford) {
        placementStatusText = 'Missing required materials';
      } else if (inspection.affordability.method === 'item') {
        placementStatusText = `Ready (×${inspection.affordability.itemCount} in inventory)`;
      } else {
        placementStatusText = 'Ready (builds from inventory materials)';
      }
    } else if (pMode === 'dismantle') {
      const a = this.placement.getAnchor();
      const dCheck = this.placement.inspectDismantleTarget(a.tx, a.ty, this.app.world, p);
      placementStatusText = dCheck.reason ?? 'Aim at any placed structure to dismantle';
    }

    let interactionPrompt: string | null = this.statusBannerText;
    if (!interactionPrompt && pMode === 'none') {
      if (nearbyInteractable) {
        const iDef = getBuildingDef(nearbyInteractable.buildingId);
        if (nearbyInteractable.container) {
          interactionPrompt = `Press E or tap Use · Open ${nearbyInteractable.label}`;
        } else if (iDef?.rules.isToggleableDoor) {
          interactionPrompt = `Press E or tap Use · ${nearbyInteractable.state.open ? 'Close' : 'Open'} ${nearbyInteractable.label}`;
        } else if (iDef?.rules.isSwitch) {
          interactionPrompt = `Press E or tap Use · Flip ${nearbyInteractable.label}`;
        }
      } else if (nearBeacon) {
        interactionPrompt = 'Press E or tap Use · Outpost Beacon (Set Respawn & Restore)';
      } else if (heldDef && heldDef.consumable) {
        interactionPrompt = `Right-Click, E, or tap Use · Consume ${heldDef.name}`;
      }
    }

    const probex = Math.max(0, Math.min(cfg.widthTiles - 1, this.lastProbeTile.tx));
    const probey = Math.max(0, Math.min(cfg.heightTiles - 1, this.lastProbeTile.ty));
    const probeTileDef = getTileDef(this.app.world.getTile(probex, probey));
    const probeWallDef = WALL_DEFINITIONS[this.app.world.getWall(probex, probey)];
    const probeBiomeDef = getBiomeDef(this.app.world.getBiome(probex, probey));
    const probeChunk = cm.worldTileToChunkCoord(probex, probey);
    const spec = p.getEffectiveMiningSpec();
    const mods = p.getEffectiveModifiers();

    void focusX;
    void focusY;

    return {
      worldName: cfg.name,
      seed: cfg.seed,
      biomeName: activeBiome.name,
      biomeBadgeColor: activeBiome.badgeColorCss,
      depthTiles: pty - surfaceTy,
      health: p.health,
      maxHealth: p.maxHealth,
      selectedToolId: spec.toolId,
      selectedToolName: spec.toolName,
      selectedHotbarIndex: p.selectedHotbarIndex,
      inventoryUsedSlots: p.inventory.getUsedSlotCount(),
      inventoryCapacity: p.inventory.getCapacity(),
      nearbyCrateId: nearbyCrate?.id ?? null,
      nearbyCrateLabel: nearbyCrate?.label ?? null,
      nearbyInteractableLabel: nearbyInteractable?.label ?? null,
      activeModifiers: mods,
      inventoryRevision: this.inventoryRevision,
      animState: p.animationState,
      collectedResources: p.getCollectedResourceList(),
      totalResources: p.getTotalResourceCount(),
      interactionPrompt,
      miningFeedback: passiveMiningReason,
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
      playerX: Math.round(p.position.x),
      playerY: Math.round(p.position.y),
      probeTileX: probex,
      probeTileY: probey,
      probeTileName: probeTileDef.name,
      probeWallName: probeWallDef.name,
      probeBiomeName: probeBiomeDef.name,
      probeChunkCoord: `${probeChunk.cx}, ${probeChunk.cy}`,
      zoom: this.app.camera.getZoom(),
      loadedChunks: cmMetrics.loadedChunks,
      visibleChunks: cmMetrics.visibleChunks,
      queuedChunks: cmMetrics.queuedChunks,
      modifiedChunks: cmMetrics.modifiedChunkCount,
      avgGenMs: cmMetrics.avgGenMs,
      avgRenderMs: renderMetrics?.avgRenderMs ?? 0,
    };
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    if (this.backdropGfx && this.playerModel) {
      const worldSize = this.app.world.getWorldPixelSize();
      this.app.rendering.updateDepthBackdrop(
        this.backdropGfx,
        gameSize.width,
        gameSize.height,
        this.playerModel.position.y / Math.max(1, worldSize.heightPx)
      );
    }
    if (this.lightingOverlay) {
      this.lightingOverlay.clear();
      this.lightingOverlay.fillStyle(0x06080d, 0.08);
      this.lightingOverlay.fillRect(0, 0, gameSize.width, gameSize.height);
    }
  }

  private handleShutdown(): void {
    this.scale.off('resize', this.handleResize, this);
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
    this.playerRig?.destroy();
    this.playerRig = null;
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
    this.dropManager.clear();
    this.backdropGfx = null;
    this.previewGfx = null;
    this.targetGfx = null;
    this.dropGfx = null;
    this.particleGfx = null;
    this.lightingOverlay = null;
  }
}
