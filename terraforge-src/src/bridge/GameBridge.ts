import * as Phaser from 'phaser';
import { WORLD_SIZE_PRESETS } from '../data/presets';
import { GameSimulation, HOTBAR_SIZE } from '../engine/GameSimulation';
import { SandboxScene } from '../phaser/SandboxScene';
import { SaveRepository } from '../storage/SaveRepository';
import { CreateWorldOptions, HudSnapshot, SavedWorldBundle, TouchActionMode } from '../types/bridge';
import { WorldConfig } from '../types/world';

type SnapshotListener = (snapshot: HudSnapshot) => void;

export interface VirtualTouchInput {
  left: boolean;
  right: boolean;
  down: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
}

export class GameBridge {
  public readonly simulation: GameSimulation;
  public virtualInput: VirtualTouchInput = {
    left: false,
    right: false,
    down: false,
    jumpHeld: false,
    jumpPressed: false,
  };

  private game: Phaser.Game | null = null;
  private listeners: Set<SnapshotListener> = new Set();
  private modalOpen = false;
  private touchEnabled = false;
  private saveStatus: HudSnapshot['saveStatus'] = 'idle';
  private activeTargetLabel: string | null = null;
  private actionHint: string | null = null;
  private actionHintTimer: number | null = null;
  private autosaveTimer: number | null = null;

  constructor(simulation: GameSimulation) {
    this.simulation = simulation;
    if (typeof window !== 'undefined') {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches;
      this.touchEnabled = Boolean(coarse || 'ontouchstart' in window && window.innerWidth <= 900);
    }
  }

  public static createNew(options: CreateWorldOptions): GameBridge {
    const preset = WORLD_SIZE_PRESETS[options.size];
    const now = Date.now();
    const config: WorldConfig = {
      id: `world_${now}_${Math.floor(Math.random() * 10000)}`,
      name: options.name.trim() || 'New Frontier',
      seed: Number.isFinite(options.seed) ? Math.floor(options.seed) : Math.floor(Math.random() * 999999),
      size: options.size,
      difficulty: options.difficulty,
      widthTiles: preset.widthTiles,
      heightTiles: preset.heightTiles,
      createdAt: now,
      updatedAt: now,
    };
    return new GameBridge(new GameSimulation(config));
  }

  public static fromSave(bundle: SavedWorldBundle): GameBridge {
    return new GameBridge(new GameSimulation(bundle.config, bundle));
  }

  public mount(container: HTMLElement): void {
    if (this.game) return;
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: container.clientWidth || window.innerWidth,
      height: container.clientHeight || window.innerHeight,
      backgroundColor: '#0b101b',
      pixelArt: true,
      antialias: false,
      roundPixels: true,
      input: {
        windowEvents: false,
        activePointers: 3,
      },
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.NO_CENTER,
      },
      scene: [SandboxScene],
    });
    this.game.scene.start('SandboxScene', { bridge: this });

    this.autosaveTimer = window.setInterval(() => {
      void this.saveNow();
    }, 20000);
  }

  public destroy(): void {
    if (this.autosaveTimer !== null) {
      window.clearInterval(this.autosaveTimer);
      this.autosaveTimer = null;
    }
    if (this.actionHintTimer !== null) {
      window.clearTimeout(this.actionHintTimer);
      this.actionHintTimer = null;
    }
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
    this.listeners.clear();
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): HudSnapshot {
    const sim = this.simulation;
    return {
      worldName: sim.world.config.name,
      worldSeed: sim.world.config.seed,
      hp: sim.player.hp,
      maxHp: sim.player.maxHp,
      depthMeters: sim.getDepthMeters(),
      zoneLabel: sim.getZoneLabel(),
      timeOfDay: sim.timeOfDay,
      dayCount: sim.dayCount,
      timeLabel: sim.getTimeLabel(),
      selectedHotbarIndex: sim.player.selectedHotbarIndex,
      inventory: sim.player.inventory.map((s) => (s ? { ...s } : null)),
      cameraZoom: sim.cameraZoom,
      touchEnabled: this.touchEnabled,
      touchMode: sim.touchMode,
      muted: sim.audio.muted,
      lastSavedAt: sim.lastSavedAt,
      saveStatus: this.saveStatus,
      activeTargetLabel: this.activeTargetLabel,
      actionHint: this.actionHint,
    };
  }

  public emitSnapshot(_immediate: boolean): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public setUiModalOpen(open: boolean): void {
    this.modalOpen = open;
  }

  public isUiModalOpen(): boolean {
    return this.modalOpen;
  }

  public enableTouchMode(): void {
    if (!this.touchEnabled) {
      this.touchEnabled = true;
      this.emitSnapshot(true);
    }
  }

  public toggleTouchControls(): void {
    this.touchEnabled = !this.touchEnabled;
    this.emitSnapshot(true);
  }

  public setTouchActionMode(mode: TouchActionMode): void {
    this.simulation.touchMode = mode;
    this.emitSnapshot(true);
  }

  public setVirtualDirectional(patch: Partial<VirtualTouchInput>): void {
    this.virtualInput = { ...this.virtualInput, ...patch };
  }

  public triggerVirtualJump(): void {
    this.virtualInput.jumpPressed = true;
    this.virtualInput.jumpHeld = true;
  }

  public releaseVirtualJump(): void {
    this.virtualInput.jumpHeld = false;
  }

  public consumeVirtualJumpEdge(): void {
    this.virtualInput.jumpPressed = false;
  }

  public selectHotbar(index: number): void {
    if (index < 0 || index >= HOTBAR_SIZE) return;
    this.simulation.player.selectedHotbarIndex = index;
    this.emitSnapshot(true);
  }

  public swapSlots(a: number, b: number): void {
    this.simulation.swapSlots(a, b);
    this.emitSnapshot(true);
  }

  public sortBackpack(): void {
    this.simulation.sortBackpack();
    this.emitSnapshot(true);
  }

  public craftRecipe(recipeId: string): void {
    if (this.simulation.craft(recipeId)) {
      this.emitSnapshot(true);
    }
  }

  public adjustZoom(delta: number): void {
    this.setZoom(this.simulation.cameraZoom + delta);
  }

  public setZoom(zoom: number): void {
    this.simulation.cameraZoom = Math.max(1.5, Math.min(4.0, Math.round(zoom * 100) / 100));
    this.emitSnapshot(true);
  }

  public toggleMute(): void {
    this.simulation.audio.muted = !this.simulation.audio.muted;
    this.emitSnapshot(true);
  }

  public respawnPlayer(): void {
    this.simulation.respawnPlayer();
    this.emitSnapshot(true);
  }

  public setActiveTargetLabel(label: string | null): void {
    this.activeTargetLabel = label;
  }

  public setActionHint(hint: string | null): void {
    if (this.actionHintTimer !== null) {
      window.clearTimeout(this.actionHintTimer);
      this.actionHintTimer = null;
    }
    this.actionHint = hint;
    if (hint) {
      this.actionHintTimer = window.setTimeout(() => {
        this.actionHint = null;
        this.actionHintTimer = null;
        this.emitSnapshot(true);
      }, 1800);
    }
    this.emitSnapshot(true);
  }

  public async saveNow(): Promise<void> {
    if (this.saveStatus === 'saving') return;
    this.saveStatus = 'saving';
    this.emitSnapshot(true);
    try {
      const bundle = this.simulation.exportSaveBundle();
      await SaveRepository.saveWorld(bundle);
      this.saveStatus = 'saved';
    } catch {
      this.saveStatus = 'error';
    }
    this.emitSnapshot(true);
  }

  public exportWorldJson(): string {
    const bundle = this.simulation.exportSaveBundle();
    return JSON.stringify(bundle, null, 2);
  }
}
