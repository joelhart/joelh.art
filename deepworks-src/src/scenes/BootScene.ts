import Phaser from 'phaser';
import type { GameManager } from '../game/GameManager';
import { Logger } from '../utils/Logger';

export class BootScene extends Phaser.Scene {
  private readonly app: GameManager;

  constructor(app: GameManager) {
    super({ key: 'BootScene' });
    this.app = app;
  }

  create(): void {
    try {
      this.app.setState('BOOT');
      this.app.rendering.inspectGameRenderer(this.game);
      if (this.game.canvas) {
        this.app.input.attachCanvas(this.game.canvas);
      }
      this.scene.start('PreloadScene');
    } catch (err) {
      Logger.error('BootScene', 'Failed during boot sequence', err);
      this.app.reportError('BootScene', 'Failed to initialize graphics context.');
    }
  }
}
