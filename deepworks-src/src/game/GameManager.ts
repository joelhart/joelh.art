import Phaser from 'phaser';
import { AudioFoundation } from '../../assets/audio/AudioFoundation';
import { CameraController } from '../camera/CameraController';
import type { GameStateId } from '../data/types/common';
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
    this.audio.setConfig(this.settings.masterVolume, this.settings.muted);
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
    this.audio.setConfig(this.settings.masterVolume, this.settings.muted);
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
