import Phaser from 'phaser';
import { Logger } from '../utils/Logger';

export const RENDER_LAYERS = {
  BACKGROUND_SKY: -100,
  PARALLAX_FAR: -60,
  PARALLAX_MID: -40,
  PARALLAX_NEAR: -20,
  WALLS: 0,
  TERRAIN: 10,
  MACHINERY: 20,
  PLAYER: 30,
  PARTICLES: 40,
  LIGHTING_OVERLAY: 50,
  WORLD_CURSOR: 60,
} as const;

export interface RenderCapabilities {
  backend: 'WebGL' | 'Canvas' | 'Headless';
  pixelArt: boolean;
  roundPixels: boolean;
  antialias: boolean;
  maxTextureSize: number | null;
}

export class RenderingManager {
  private capabilities: RenderCapabilities = {
    backend: 'Headless',
    pixelArt: true,
    roundPixels: true,
    antialias: false,
    maxTextureSize: null,
  };

  inspectGameRenderer(game: Phaser.Game): RenderCapabilities {
    const renderer = game.renderer;
    let backend: RenderCapabilities['backend'] = 'Headless';
    let maxTextureSize: number | null = null;

    if (renderer) {
      if (renderer.type === Phaser.WEBGL) {
        backend = 'WebGL';
        const glRenderer = renderer as Phaser.Renderer.WebGL.WebGLRenderer;
        maxTextureSize = glRenderer.getMaxTextureSize?.() ?? null;
      } else if (renderer.type === Phaser.CANVAS) {
        backend = 'Canvas';
      }
    }

    this.capabilities = {
      backend,
      pixelArt: Boolean(game.config.pixelArt),
      roundPixels: Boolean(game.config.roundPixels),
      antialias: Boolean(game.config.antialias),
      maxTextureSize,
    };

    Logger.info(
      'RenderingManager',
      `Initialized ${backend} renderer`,
      `pixelArt=${this.capabilities.pixelArt}, maxTex=${maxTextureSize ?? 'n/a'}`
    );

    return this.capabilities;
  }

  getCapabilities(): RenderCapabilities {
    return this.capabilities;
  }

  configurePixelCamera(camera: Phaser.Cameras.Scene2D.Camera): void {
    camera.roundPixels = true;
    camera.setBackgroundColor(0x0c0f14);
  }

  /**
   * Atmospheric sky-to-subterranean background gradient synced to camera depth.
   */
  updateDepthBackdrop(
    gfx: Phaser.GameObjects.Graphics,
    width: number,
    height: number,
    depthRatio: number
  ): void {
    gfx.clear();
    const clamped = Math.max(0, Math.min(1, depthRatio));
    // Surface twilight slate-blue transitioning smoothly to deep cavern basalt
    const r = Math.round(22 - clamped * 14);
    const g = Math.round(32 - clamped * 21);
    const b = Math.round(52 - clamped * 34);
    const color = (r << 16) | (g << 8) | b;
    gfx.fillStyle(color, 1);
    gfx.fillRect(0, 0, width, height);
  }

  /**
   * Subtle atmospheric vignette overlay over terrain.
   */
  prepareLightingOverlay(scene: Phaser.Scene, width: number, height: number): Phaser.GameObjects.Graphics {
    const gfx = scene.add.graphics();
    gfx.setDepth(RENDER_LAYERS.LIGHTING_OVERLAY);
    gfx.setScrollFactor(0);
    gfx.fillStyle(0x06080d, 0.08);
    gfx.fillRect(0, 0, width, height);
    return gfx;
  }
}
