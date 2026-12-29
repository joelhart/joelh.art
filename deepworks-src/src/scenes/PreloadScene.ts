import Phaser from 'phaser';
import { registerFoundationPixelTextures, TEXTURE_KEYS } from '../../assets/sprites/PixelAssetFactory';
import { registerBuildingPixelTextures } from '../rendering/PixelBuildingSprites';
import type { GameManager } from '../game/GameManager';
import { Logger } from '../utils/Logger';

export class PreloadScene extends Phaser.Scene {
  private readonly app: GameManager;

  constructor(app: GameManager) {
    super({ key: 'PreloadScene' });
    this.app = app;
  }

  create(): void {
    this.app.setState('PRELOAD');

    void this.runPreloadPipeline();
  }

  private async runPreloadPipeline(): Promise<void> {
    try {
      registerFoundationPixelTextures(this);
      registerBuildingPixelTextures(this);
      this.registerFoundationAnimations();

      await this.app.initializePersistentSystems();

      if (this.scene.isActive('PreloadScene')) {
        this.scene.start('MainMenuScene');
      }
    } catch (err) {
      Logger.error('PreloadScene', 'Asset or storage initialization failed', err);
      this.app.reportError('PreloadScene', 'Failed to load Deepworks foundation assets.');
    }
  }

  private registerFoundationAnimations(): void {
    if (!this.anims.exists('dw_explorer_walk')) {
      this.anims.create({
        key: 'dw_explorer_walk',
        frames: this.anims.generateFrameNumbers(TEXTURE_KEYS.EXPLORER_SHEET, { start: 0, end: 3 }),
        frameRate: 6,
        repeat: -1,
      });
    }
    if (!this.anims.exists('dw_gear_spin')) {
      this.anims.create({
        key: 'dw_gear_spin',
        frames: this.anims.generateFrameNumbers(TEXTURE_KEYS.MACHINERY_TILE_SHEET, { start: 0, end: 3 }),
        frameRate: 5,
        repeat: -1,
      });
    }
  }
}
