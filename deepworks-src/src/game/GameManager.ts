import Phaser from 'phaser';
import { AudioFoundation } from '../../assets/audio/AudioFoundation';
import { CameraController } from '../camera/CameraController';
import type { GameStateId } from '../data/types/common';
import type { RotationDegrees } from '../data/types/building';
import type { ExplorationUpgradeId, InteractionMode, ZoomTierId } from '../data/types/exploration';
import type { FactoryStatsSnapshot, LogisticsNodeConfig } from '../data/types/logistics';
import type { FluidNodeConfig, FluidStatsSnapshot } from '../data/types/fluids';
import type { PowerNodeConfig, PowerStatsSnapshot } from '../data/types/power';
import { getItemDef } from '../data/registries/ItemRegistry';
import type { PlayerSaveSnapshot } from '../data/types/save';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '../data/types/settings';
import type { WorldId } from '../data/types/world';
import { InputManager } from '../input/InputManager';
import { Player } from '../player/Player';
import {
  DEFAULT_DEV_OVERLAY_OPTIONS,
  type DevOverlayOptions,
} from '../rendering/ChunkRenderer';
import { RenderingManager } from '../rendering/RenderingManager';
import { BootScene } from '../scenes/BootScene';
import { GameScene, type GameSceneLaunchData } from '../scenes/GameScene';
import { MainMenuScene } from '../scenes/MainMenuScene';
import { PreloadScene } from '../scenes/PreloadScene';
import { SaveManager } from '../storage/SaveManager';
import { EventSystem } from '../systems/EventSystem';
import { TimeSystem } from '../systems/TimeSystem';
import { UIManager } from '../ui/UIManager';
import { Logger } from '../utils/Logger';
import type { PlacedWorldObject } from '../building/PlacedObjectManager';
import type { PlacementActivationSource, PlacementMode } from '../building/PlacementController';
import { WorldManager, type CreateWorldParams } from '../world/WorldManager';
import { createPhaserGameConfig } from './GameConfig';

export type DevToolsToolMode = 'probe' | 'remove' | 'place-stone' | 'place-lumina' | 'place-water';

export class GameManager {
  readonly events = new EventSystem();
  readonly time = new TimeSystem(60, 0.05);
  readonly input = new InputManager(this.events);
  readonly camera = new CameraController(this.events, DEFAULT_USER_SETTINGS.defaultZoom);
  readonly world = new WorldManager();
  readonly rendering = new RenderingManager();
  readonly saveManager = new SaveManager();
  readonly audio = new AudioFoundation();
  readonly ui: UIManager;

  private readonly hostRoot: HTMLElement;
  private readonly canvasHost: HTMLElement;
  private game: Phaser.Game | null = null;
  private state: GameStateId = 'BOOT';
  private settings: UserSettings = { ...DEFAULT_USER_SETTINGS };
  private devOverlays: DevOverlayOptions = { ...DEFAULT_DEV_OVERLAY_OPTIONS };
  private devToolMode: DevToolsToolMode = 'probe';

  constructor(hostRoot: HTMLElement, canvasHost: HTMLElement, uiRoot: HTMLElement) {
    this.hostRoot = hostRoot;
    this.canvasHost = canvasHost;
    this.ui = new UIManager(this, hostRoot, uiRoot);
  }

  start(): void {
    if (this.game) return;
    try {
      const config = createPhaserGameConfig(this.canvasHost, this.settings.rendererPreference);
      this.game = new Phaser.Game(config);
      this.game.scene.add('BootScene', new BootScene(this), true);
      this.game.scene.add('PreloadScene', new PreloadScene(this), false);
      this.game.scene.add('MainMenuScene', new MainMenuScene(this), false);
      this.game.scene.add('GameScene', new GameScene(this), false);
      Logger.info('GameManager', 'Phaser 3 instance started');
    } catch (err) {
      Logger.error('GameManager', 'Unable to start Phaser 3 game instance', err);
      this.reportError('GameManager', 'Unable to start 2D graphics engine.');
    }
  }

  async initializePersistentSystems(): Promise<void> {
    await this.saveManager.initialize();
    this.settings = await this.saveManager.loadUserSettings();
    this.camera.setZoom(this.settings.defaultZoom, true);
    this.audio.setConfig(
      this.settings.masterVolume,
      this.settings.muted,
      this.settings.sfxVolume,
      this.settings.ambientVolume,
      this.settings.musicVolume
    );
    this.events.emit('settings:updated', this.settings);
  }

  getState(): GameStateId {
    return this.state;
  }

  setState(next: GameStateId): void {
    if (this.state === next) return;
    const previous = this.state;
    this.state = next;
    this.events.emit('app:state-changed', { previous, current: next });
  }

  getSettings(): UserSettings {
    return this.settings;
  }

  async updateSettings(next: UserSettings): Promise<void> {
    this.settings = { ...next };
    this.audio.setConfig(
      this.settings.masterVolume,
      this.settings.muted,
      this.settings.sfxVolume,
      this.settings.ambientVolume,
      this.settings.musicVolume
    );
    if (!this.settings.developerToolsEnabled) {
      this.devOverlays = { ...DEFAULT_DEV_OVERLAY_OPTIONS };
      this.devToolMode = 'probe';
    }
    this.events.emit('settings:updated', this.settings);
    await this.saveManager.saveUserSettings(this.settings);
  }

  getDevOverlays(): DevOverlayOptions {
    return this.settings.developerToolsEnabled ? this.devOverlays : DEFAULT_DEV_OVERLAY_OPTIONS;
  }

  setDevOverlays(patch: Partial<DevOverlayOptions>): void {
    this.devOverlays = { ...this.devOverlays, ...patch };
  }

  getDevToolMode(): DevToolsToolMode {
    return this.settings.developerToolsEnabled ? this.devToolMode : 'probe';
  }

  setDevToolMode(mode: DevToolsToolMode): void {
    this.devToolMode = mode;
  }

  isUnlimitedResourcesEnabled(): boolean {
    return Boolean(
      this.settings.unlimitedResourcesUnlocked && this.settings.unlimitedResourcesEnabled
    );
  }

  async unlockUnlimitedResources(password: string): Promise<boolean> {
    if (password.trim() !== 'vibe') {
      return false;
    }
    await this.updateSettings({
      ...this.settings,
      unlimitedResourcesUnlocked: true,
      unlimitedResourcesEnabled: true,
    });
    return true;
  }

  async toggleUnlimitedResources(enabled?: boolean): Promise<boolean> {
    if (!this.settings.unlimitedResourcesUnlocked) {
      return false;
    }
    const nextEnabled =
      typeof enabled === 'boolean' ? enabled : !this.settings.unlimitedResourcesEnabled;
    await this.updateSettings({
      ...this.settings,
      unlimitedResourcesEnabled: nextEnabled,
    });
    return nextEnabled;
  }

  grantTestItem(
    itemId: string,
    quantity = 10
  ): { ok: boolean; added: number; message: string } {
    if (!this.isUnlimitedResourcesEnabled()) {
      return {
        ok: false,
        added: 0,
        message: 'Unlock Unlimited Resources in Settings first.',
      };
    }
    const player = this.getActivePlayer();
    if (!player) {
      return {
        ok: false,
        added: 0,
        message: 'Enter a world to grant items.',
      };
    }
    const cleanQty = Math.max(1, Math.floor(quantity));
    const res = player.inventory.addItem(itemId, cleanQty);
    const added = res.added;
    const itemName = getItemDef(itemId).name;
    if (added > 0) {
      this.notifyInventoryChanged();
      return {
        ok: true,
        added,
        message: `Granted +${added} ${itemName} (Dev).`,
      };
    }
    return {
      ok: false,
      added: 0,
      message: `Inventory full — could not add ${itemName}.`,
    };
  }

  private buildInitialPlayerSnapshot(): PlayerSaveSnapshot {
    const spawn = this.world.getSpawnPosition();
    const beacon = this.world.getOutpostBeaconPosition();
    const starter = new Player(spawn.x, spawn.y);
    starter.setRespawnPoint(beacon.x, beacon.y);
    starter.seedStarterLoadout();
    return starter.toSnapshot();
  }

  async createAndEnterWorld(params: Omit<CreateWorldParams, 'id'>): Promise<void> {
    if (!this.game) return;
    const id = this.saveManager.generateWorldId();
    this.world.createNewWorld({
      id,
      name: params.name,
      seed: params.seed,
      sizePreset: params.sizePreset,
    });
    const initialSnapshot = this.buildInitialPlayerSnapshot();
    await this.world.saveWorldState(this.saveManager, initialSnapshot, 0, []);
    this.launchGameScene({
      playerSnapshot: initialSnapshot,
    });
  }

  async loadAndEnterWorld(worldId: WorldId): Promise<boolean> {
    if (!this.game) return false;
    const envRes = await this.saveManager.loadWorldEnvelope(worldId);
    if (!envRes.ok || !envRes.data) {
      Logger.warn('GameManager', 'Failed to load world envelope', envRes.error);
      return false;
    }

    const blobsRes = await this.saveManager.loadAllWorldChunkBlobs(worldId);
    const blobs = blobsRes.ok && blobsRes.data ? blobsRes.data : [];
    this.world.loadFromSaveEnvelope(envRes.data, blobs);

    this.launchGameScene({
      playerSnapshot: envRes.data.playerSnapshot,
    });
    return true;
  }

  async enterQuickExplore(): Promise<void> {
    const existing = await this.saveManager.listWorlds();
    if (existing.ok && existing.data && existing.data.length > 0) {
      const ok = await this.loadAndEnterWorld(existing.data[0].id);
      if (ok) return;
    }
    await this.createAndEnterWorld({
      name: 'Frontier Expedition',
      seed: 482713,
      sizePreset: 'standard',
    });
  }

  async regenerateDevSeed(newSeed: number): Promise<void> {
    if (!this.game || !this.settings.developerToolsEnabled) return;
    const cfg = this.world.getConfig();
    this.world.createNewWorld({
      id: cfg.id,
      name: cfg.name,
      seed: newSeed,
      sizePreset: cfg.sizePreset,
    });
    const snapshot = this.buildInitialPlayerSnapshot();
    await this.world.saveWorldState(this.saveManager, snapshot, 0, []);
    this.game.scene.stop('GameScene');
    this.game.scene.start('GameScene', { playerSnapshot: snapshot } satisfies GameSceneLaunchData);
  }

  getActivePlayer(): Player | null {
    return this.getActiveGameScene()?.getPlayer() ?? null;
  }

  getNearbyStorageObject(): PlacedWorldObject | null {
    return this.getActiveGameScene()?.getNearbyStorageObject() ?? null;
  }

  getNearbyMachineObject(): PlacedWorldObject | null {
    return this.getActiveGameScene()?.getNearbyMachineObject() ?? null;
  }

  getPlacementMode(): PlacementMode {
    return this.getActiveGameScene()?.placement.getMode() ?? 'none';
  }

  getPlacementActivationSource(): PlacementActivationSource {
    return this.getActiveGameScene()?.placement.getActivationSource() ?? 'none';
  }

  startBuildingPlacement(buildingId: string, source: PlacementActivationSource = 'menu'): boolean {
    const scene = this.getActiveGameScene();
    return scene ? scene.startBuildingPlacement(buildingId, source) : false;
  }

  toggleDismantleMode(): void {
    this.getActiveGameScene()?.toggleDismantleMode();
  }

  rotatePlacement(): void {
    this.getActiveGameScene()?.rotatePlacement();
  }

  confirmPlacementOrDismantle(): { ok: boolean; message?: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.confirmActivePlacementOrDismantle() : { ok: false, message: 'World not active.' };
  }

  cancelPlacementMode(): void {
    this.getActiveGameScene()?.cancelPlacementMode();
  }

  selectHotbarSlot(index: number): void {
    this.getActiveGameScene()?.selectHotbarSlot(index);
  }

  cycleHotbarSlot(delta: number): void {
    const p = this.getActivePlayer();
    if (!p) return;
    this.selectHotbarSlot(p.selectedHotbarIndex + delta);
  }

  useSlotItem(slotIndex: number): { ok: boolean; message?: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.useSlotItem(slotIndex) : { ok: false, message: 'World not active.' };
  }

  dropSlotItem(slotIndex: number, quantity = 1): { ok: boolean; message?: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.dropSlotItem(slotIndex, quantity) : { ok: false, message: 'World not active.' };
  }

  dismantleWorldObject(objectId: string): { ok: boolean; message?: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.dismantleWorldObject(objectId) : { ok: false, message: 'World not active.' };
  }

  notifyInventoryChanged(): void {
    const scene = this.getActiveGameScene();
    scene?.markInventoryStateDirty();
  }

  setSelectedTool(toolId: string): void {
    const scene = this.getActiveGameScene();
    scene?.setSelectedTool(toolId);
  }

  getInteractionMode(): InteractionMode {
    return this.getActiveGameScene()?.getInteractionMode() ?? 'select';
  }

  setInteractionMode(mode: InteractionMode): void {
    this.getActiveGameScene()?.setInteractionMode(mode);
  }

  setZoomTier(tier: ZoomTierId): void {
    this.camera.setZoomTier(tier);
  }

  recenterOnOutpost(): void {
    this.getActiveGameScene()?.recenterOnOutpost();
  }

  focusWorldPosition(worldX: number, worldY: number, immediate = false): void {
    this.getActiveGameScene()?.focusWorldPosition(worldX, worldY, immediate);
  }

  confirmPendingExcavationPreview(): { ok: boolean; message: string } {
    const scene = this.getActiveGameScene();
    return scene
      ? scene.confirmPendingExcavationPreview()
      : { ok: false, message: 'World not active.' };
  }

  cancelPendingExcavationPreview(): void {
    this.getActiveGameScene()?.cancelPendingExcavationPreview();
  }

  clearAllExcavationOrders(): void {
    this.getActiveGameScene()?.clearAllExcavationOrders();
  }

  queueSingleTileExcavation(tx: number, ty: number): { ok: boolean; message: string } {
    const scene = this.getActiveGameScene();
    return scene
      ? scene.queueSingleTileExcavation(tx, ty)
      : { ok: false, message: 'World not active.' };
  }

  cancelTileExcavation(tx: number, ty: number): void {
    this.getActiveGameScene()?.cancelTileExcavation(tx, ty);
  }

  triggerScanPulseAtTile(tx: number, ty: number): void {
    this.getActiveGameScene()?.triggerScanPulseAtTile(tx, ty);
  }

  unlockTechUpgrade(id: ExplorationUpgradeId): { ok: boolean; reason?: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.unlockTechUpgrade(id) : { ok: false, reason: 'World not active.' };
  }

  getInspectedTarget() {
    return this.getActiveGameScene()?.getInspectedTarget() ?? null;
  }

  clearInspectedTarget(): void {
    this.getActiveGameScene()?.clearInspectedTarget();
  }

  getTileInspectionSummary(tx: number, ty: number) {
    return this.getActiveGameScene()?.getTileInspectionSummary(tx, ty) ?? null;
  }

  renameWorldObject(objectId: string, nextLabel: string): boolean {
    const ok = this.world.placedObjects.renameObject(objectId, nextLabel);
    if (ok) {
      this.notifyInventoryChanged();
    }
    return ok;
  }

  toggleWorldObjectState(objectId: string) {
    const res = this.world.placedObjects.toggleObjectInteraction(objectId);
    if (res) {
      this.notifyInventoryChanged();
    }
    return res;
  }

  inspectWorldObject(objectId: string): void {
    this.getActiveGameScene()?.inspectWorldObject(objectId);
  }

  rotateWorldObject(objectId: string): boolean {
    const scene = this.getActiveGameScene();
    return scene ? scene.rotateWorldObject(objectId) : false;
  }

  updateLogisticsConfig(objectId: string, patch: Partial<LogisticsNodeConfig>): boolean {
    const ok = this.world.logistics.updateConfig(objectId, patch);
    if (ok) {
      this.ui.refreshContextualInspector();
    }
    return ok;
  }

  upgradeLogisticsBelt(objectId: string): { ok: boolean; newBuildingId?: string; reason?: string } {
    const scene = this.getActiveGameScene();
    return scene
      ? scene.upgradeLogisticsBelt(objectId)
      : { ok: false, reason: 'World not active.' };
  }

  toggleLogisticsOverlay(): boolean {
    const scene = this.getActiveGameScene();
    return scene ? scene.toggleLogisticsOverlay() : false;
  }

  isLogisticsOverlayEnabled(): boolean {
    return this.getActiveGameScene()?.isLogisticsOverlayEnabled() ?? false;
  }

  getFactoryStats(): FactoryStatsSnapshot {
    const scene = this.getActiveGameScene();
    const pInv = scene?.getPlayerInventoryCounts();
    return this.world.logistics.getFactoryStats(this.world, pInv);
  }

  startBlueprintCaptureMode(): void {
    this.getActiveGameScene()?.startBlueprintCaptureMode();
  }

  startBlueprintPlacementMode(blueprintId: string): void {
    this.getActiveGameScene()?.startBlueprintPlacementMode(blueprintId);
  }

  rotateActiveBlueprint(): RotationDegrees {
    return this.getActiveGameScene()?.rotateActiveBlueprint() ?? 0;
  }

  confirmPendingBeltDrag(): { ok: boolean; message: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.confirmPendingBeltDrag() : { ok: false, message: 'World not active.' };
  }

  cancelPendingBeltDrag(): void {
    this.getActiveGameScene()?.cancelPendingBeltDrag();
  }

  confirmPendingCableDrag(): { ok: boolean; message: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.confirmPendingCableDrag() : { ok: false, message: 'World not active.' };
  }

  cancelPendingCableDrag(): void {
    this.getActiveGameScene()?.cancelPendingCableDrag();
  }

  confirmPendingPipeDrag(): { ok: boolean; message: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.confirmPendingPipeDrag() : { ok: false, message: 'World not active.' };
  }

  cancelPendingPipeDrag(): void {
    this.getActiveGameScene()?.cancelPendingPipeDrag();
  }

  updatePowerConfig(objectId: string, patch: Partial<PowerNodeConfig>): boolean {
    const ok = this.world.power.updateConfig(objectId, patch);
    if (ok) {
      this.ui.refreshContextualInspector();
    }
    return ok;
  }

  insertGeneratorFuel(
    objectId: string,
    itemId: string,
    qty = 8
  ): { ok: boolean; added: number; message: string } {
    const player = this.getActivePlayer();
    if (!player) return { ok: false, added: 0, message: 'World not active.' };
    const available = player.inventory.countItem(itemId);
    if (available <= 0) return { ok: false, added: 0, message: 'No matching fuel in bag.' };
    const res = this.world.power.insertGeneratorFuel(objectId, itemId, Math.min(available, qty));
    if (res.added > 0) {
      player.inventory.removeItem(itemId, res.added);
      this.audio.playUiConfirm();
      this.notifyInventoryChanged();
      return { ok: true, added: res.added, message: `Loaded ${res.added}× ${getItemDef(itemId).name}` };
    }
    return { ok: false, added: 0, message: res.reason ?? 'Fuel slot full.' };
  }

  upgradePowerPole(objectId: string): { ok: boolean; newBuildingId?: string; reason?: string } {
    const scene = this.getActiveGameScene();
    return scene
      ? scene.upgradePowerPole(objectId)
      : { ok: false, reason: 'World not active.' };
  }

  updateFluidConfig(objectId: string, patch: Partial<FluidNodeConfig>): boolean {
    const ok = this.world.fluids.updateConfig(objectId, patch);
    if (ok) {
      this.ui.refreshContextualInspector();
    }
    return ok;
  }

  toggleUtilityOverlay(): boolean {
    const scene = this.getActiveGameScene();
    return scene ? scene.toggleUtilityOverlay() : false;
  }

  isUtilityOverlayEnabled(): boolean {
    return this.getActiveGameScene()?.isUtilityOverlayEnabled() ?? false;
  }

  toggleHazardOverlay(): boolean {
    const scene = this.getActiveGameScene();
    return scene ? scene.toggleHazardOverlay() : false;
  }

  isHazardOverlayEnabled(): boolean {
    return this.getActiveGameScene()?.isHazardOverlayEnabled() ?? false;
  }

  getPowerStats(): PowerStatsSnapshot {
    return this.world.power.getStats();
  }

  getFluidStats(): FluidStatsSnapshot {
    return this.world.fluids.getStats();
  }

  confirmBlueprintPlacement(): { ok: boolean; message: string } {
    const scene = this.getActiveGameScene();
    return scene ? scene.confirmBlueprintPlacement() : { ok: false, message: 'World not active.' };
  }

  cancelBlueprintMode(): void {
    this.getActiveGameScene()?.cancelBlueprintMode();
  }

  respawnPlayerAtOutpost(): void {
    const scene = this.getActiveGameScene();
    scene?.respawnAtOutpost();
  }

  async saveActiveWorld(): Promise<boolean> {
    const scene = this.getActiveGameScene();
    if (scene) {
      return scene.saveNow();
    }
    return false;
  }

  async saveAndReturnToMainMenu(): Promise<void> {
    await this.saveActiveWorld();
    this.returnToMainMenu();
  }

  returnToMainMenu(): void {
    if (!this.game) return;
    this.ui.closeAllModals();
    this.game.scene.stop('GameScene');
    this.game.scene.start('MainMenuScene');
  }

  toggleCameraFollow(): boolean {
    const scene = this.getActiveGameScene();
    return scene ? scene.toggleCameraFollow() : true;
  }

  isCameraFollowing(): boolean {
    const scene = this.getActiveGameScene();
    return scene ? scene.isCameraFollowing() : true;
  }

  jumpToSurface(): void {
    const scene = this.getActiveGameScene();
    scene?.jumpToSurface();
  }

  jumpToDepthRatio(ratio: number): void {
    const scene = this.getActiveGameScene();
    scene?.jumpToDepthRatio(ratio);
  }

  reportError(scope: string, message: string): void {
    this.setState('ERROR');
    this.events.emit('app:error', { scope, message });
    this.ui.showErrorBanner(message);
  }

  destroy(): void {
    this.input.detach();
    this.ui.destroy();
    this.events.clear();
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
    this.hostRoot.removeAttribute('data-viewport-profile');
  }

  private getActiveGameScene(): GameScene | null {
    if (!this.game) return null;
    const scene = this.game.scene.getScene('GameScene') as GameScene | null;
    if (scene && this.game.scene.isActive('GameScene')) {
      return scene;
    }
    return null;
  }

  private launchGameScene(data: GameSceneLaunchData): void {
    if (!this.game) return;
    this.game.scene.stop('MainMenuScene');
    this.game.scene.start('GameScene', data);
  }
}
