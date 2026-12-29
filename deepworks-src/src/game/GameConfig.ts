import Phaser from 'phaser';
import type { RendererPreference } from '../data/types/settings';

export function resolvePhaserRendererType(pref: RendererPreference): number {
  if (pref === 'webgl') return Phaser.WEBGL;
  if (pref === 'canvas') return Phaser.CANVAS;
  return Phaser.AUTO;
}

export function createPhaserGameConfig(
  parent: HTMLElement,
  rendererPreference: RendererPreference
): Phaser.Types.Core.GameConfig {
  const width = Math.max(1, parent.clientWidth || window.innerWidth || 1280);
  const height = Math.max(1, parent.clientHeight || window.innerHeight || 720);

  return {
    type: resolvePhaserRendererType(rendererPreference),
    parent,
    width,
    height,
    backgroundColor: '#0c0f14',
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    render: {
      pixelArt: true,
      antialias: false,
      roundPixels: true,
      transparent: false,
    },
    input: {
      windowEvents: false,
      activePointers: 4,
    },
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.NO_CENTER,
    },
    scene: [],
  };
}
