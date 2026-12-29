import Phaser from 'phaser';
import { TITLE_PARALLAX_LAYERS } from '../../assets/backgrounds/AtmosphereTextures';
import { TEXTURE_KEYS } from '../../assets/sprites/PixelAssetFactory';
import { getDefaultAtmosphere } from '../data/registries/BiomeAtmosphereRegistry';
import type { GameManager } from '../game/GameManager';
import { RENDER_LAYERS } from '../rendering/RenderingManager';

interface EmberMote {
  sprite: Phaser.GameObjects.Image;
  baseX: number;
  speedY: number;
  phase: number;
}

export class MainMenuScene extends Phaser.Scene {
  private readonly app: GameManager;
  private backdropGfx: Phaser.GameObjects.Graphics | null = null;
  private parallaxGfx: Phaser.GameObjects.Graphics | null = null;
  private explorerProp: Phaser.GameObjects.Sprite | null = null;
  private gearProps: Phaser.GameObjects.Sprite[] = [];
  private embers: EmberMote[] = [];
  private elapsed = 0;

  constructor(app: GameManager) {
    super({ key: 'MainMenuScene' });
    this.app = app;
  }

  create(): void {
    this.app.setState('MAIN_MENU');
    this.app.rendering.configurePixelCamera(this.cameras.main);

    this.backdropGfx = this.add.graphics().setDepth(RENDER_LAYERS.BACKGROUND_SKY).setScrollFactor(0);
    this.parallaxGfx = this.add.graphics().setDepth(RENDER_LAYERS.PARALLAX_MID).setScrollFactor(0);

    this.spawnAtmosphericProps();
    this.redrawBackdrop();

    this.scale.on('resize', this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const reducedMotion = this.app.getSettings().reducedMotion;
    if (!reducedMotion) {
      this.elapsed += dt;
    }

    this.drawParallaxStrata();
    this.updateEmbers(dt, reducedMotion);
  }

  private spawnAtmosphericProps(): void {
    const w = this.scale.width;
    const h = this.scale.height;

    // Subtle animated gantry gears & explorer silhouette on the subterranean ledge
    this.gearProps = [];
    for (let i = 0; i < 3; i++) {
      const gear = this.add
        .sprite(0, 0, TEXTURE_KEYS.MACHINERY_TILE_SHEET, 0)
        .setDepth(RENDER_LAYERS.MACHINERY)
        .setScale(2)
        .setAlpha(0.75);
      gear.play('dw_gear_spin');
      this.gearProps.push(gear);
    }

    this.explorerProp = this.add
      .sprite(w * 0.72, h * 0.74, TEXTURE_KEYS.EXPLORER_SHEET, 0)
      .setOrigin(0.5, 1)
      .setScale(2)
      .setDepth(RENDER_LAYERS.PLAYER);
    this.explorerProp.play('dw_explorer_walk');

    this.embers = [];
    for (let i = 0; i < 24; i++) {
      const x = Math.random() * w;
      const y = h * (0.25 + Math.random() * 0.7);
      const sprite = this.add
        .image(x, y, TEXTURE_KEYS.PIXEL_EMBER)
        .setScale(i % 3 === 0 ? 2 : 1)
        .setDepth(RENDER_LAYERS.PARTICLES)
        .setAlpha(0.45);
      this.embers.push({
        sprite,
        baseX: x,
        speedY: 10 + Math.random() * 14,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.positionProps();
  }

  private redrawBackdrop(): void {
    if (!this.backdropGfx) return;
    const w = this.scale.width;
    const h = this.scale.height;
    const preset = getDefaultAtmosphere();

    this.backdropGfx.clear();
    this.backdropGfx.fillGradientStyle(
      preset.skyTopHex,
      preset.skyTopHex,
      preset.skyBottomHex,
      preset.skyBottomHex,
      1
    );
    this.backdropGfx.fillRect(0, 0, w, h);

    // Subtle warm subterranean shaft glow
    const glowX = w > 760 ? w * 0.72 : w * 0.5;
    const glowY = h * 0.62;
    this.backdropGfx.fillStyle(preset.ambientGlowHex, 0.06);
    this.backdropGfx.fillCircle(glowX, glowY, Math.min(w, h) * 0.36);
    this.backdropGfx.fillStyle(preset.ambientGlowHex, 0.05);
    this.backdropGfx.fillCircle(glowX, glowY, Math.min(w, h) * 0.19);
  }

  private drawParallaxStrata(): void {
    if (!this.parallaxGfx) return;
    const w = this.scale.width;
    const h = this.scale.height;
    const g = this.parallaxGfx;
    g.clear();

    const drift = this.elapsed * 8;
    for (const layer of TITLE_PARALLAX_LAYERS) {
      g.fillStyle(layer.colorHex, 1);
      g.beginPath();
      g.moveTo(0, h);
      const step = 24;
      for (let x = 0; x <= w + step; x += step) {
        const sampleX = x + drift * layer.depthFactor;
        const ridge =
          Math.sin(sampleX * layer.frequency) * layer.amplitude +
          Math.cos(sampleX * layer.frequency * 2.1 + 1.1) * (layer.amplitude * 0.35);
        g.lineTo(x, h * layer.baseYRatio + ridge);
      }
      g.lineTo(w + step, h);
      g.closePath();
      g.fillPath();

      if (layer.includePillarSilhouettes) {
        g.fillStyle(0x0f151f, 0.9);
        const spacing = 180;
        const offset = (drift * 0.25) % spacing;
        for (let px = -spacing; px < w + spacing; px += spacing) {
          g.fillRect(Math.floor(px - offset), 0, 18, Math.floor(h * 0.72));
        }
      }
    }

    // Industrial platform ledge beneath the explorer silhouette
    const ledgeX = Math.floor(w > 760 ? w * 0.62 : w * 0.5 - 90);
    const ledgeY = Math.floor(h * 0.74);
    g.fillStyle(0x232d3d, 1);
    g.fillRect(ledgeX, ledgeY, 220, 10);
    g.fillStyle(0x161d29, 1);
    g.fillRect(ledgeX + 18, ledgeY + 10, 12, h - ledgeY);
    g.fillRect(ledgeX + 186, ledgeY + 10, 12, h - ledgeY);
  }

  private positionProps(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const baseX = w > 760 ? w * 0.73 : w * 0.5;
    const ledgeY = Math.floor(h * 0.74);

    if (this.explorerProp) {
      this.explorerProp.setPosition(Math.round(baseX), ledgeY);
    }
    this.gearProps.forEach((gear, index) => {
      gear.setPosition(Math.round(baseX - 68 + index * 32), ledgeY + 26);
    });
  }

  private updateEmbers(dt: number, reducedMotion: boolean): void {
    const w = this.scale.width;
    const h = this.scale.height;
    for (const ember of this.embers) {
      if (!reducedMotion) {
        ember.sprite.y -= ember.speedY * dt;
        ember.sprite.x = ember.baseX + Math.sin(this.elapsed * 1.4 + ember.phase) * 14;
        if (ember.sprite.y < h * 0.15) {
          ember.sprite.y = h * 0.92;
          ember.baseX = Math.random() * w;
        }
      }
      ember.sprite.setAlpha(0.28 + 0.25 * Math.sin(this.elapsed * 2.2 + ember.phase));
    }
  }

  private handleResize(): void {
    this.redrawBackdrop();
    this.positionProps();
  }

  private handleShutdown(): void {
    this.scale.off('resize', this.handleResize, this);
    this.gearProps = [];
    this.embers = [];
    this.explorerProp = null;
  }
}
