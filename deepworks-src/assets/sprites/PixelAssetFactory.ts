import type Phaser from 'phaser';

export const TEXTURE_KEYS = {
  EXPLORER_SHEET: 'dw_explorer_sheet',
  EXPLORER_BODY_SHEET: 'dw_explorer_body_sheet',
  EXPLORER_HELMET: 'dw_explorer_helmet',
  EXPLORER_PACK: 'dw_explorer_pack',
  TOOL_PICKAXE: 'dw_tool_pickaxe',
  OUTPOST_BEACON: 'dw_outpost_beacon',
  STORAGE_CRATE: 'dw_storage_crate',
  WALL_TORCH: 'dw_wall_torch',
  HEADLAMP_GLOW: 'dw_headlamp_glow',
  MACHINERY_TILE_SHEET: 'dw_machinery_tile_sheet',
  PIXEL_EMBER: 'dw_pixel_ember',
  PIXEL_GRID_TILE: 'dw_pixel_grid_tile',
} as const;

function createOffscreenCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to obtain 2D context for pixel asset generation.');
  }
  ctx.imageSmoothingEnabled = false;
  return [canvas, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, w = 1, h = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/**
 * Generates modular 16-bit pixel-art sheets for the explorer (body, helmet, backpack, pickaxe),
 * outpost respawn beacon, headlamp glow halo, and title menu props.
 */
export function registerFoundationPixelTextures(scene: Phaser.Scene): void {
  // Legacy combined explorer sheet (kept for title menu silhouette prop)
  if (!scene.textures.exists(TEXTURE_KEYS.EXPLORER_SHEET)) {
    const [canvas, ctx] = createOffscreenCanvas(96, 32);
    for (let frame = 0; frame < 4; frame++) {
      const ox = frame * 24;
      const bob = frame % 2 === 1 ? 1 : 0;
      px(ctx, ox + 5, 13 + bob, '#5a3d28', 4, 9);
      px(ctx, ox + 5, 13 + bob, '#8c5f3b', 3, 2);
      const legOffset = frame === 1 ? -1 : frame === 3 ? 1 : 0;
      px(ctx, ox + 9 + legOffset, 22, '#283548', 3, 7);
      px(ctx, ox + 13 - legOffset, 22, '#1f2938', 3, 7);
      px(ctx, ox + 9 + legOffset, 28, '#4e3626', 3, 2);
      px(ctx, ox + 13 - legOffset, 28, '#3f2b1e', 3, 2);
      px(ctx, ox + 8, 12 + bob, '#345e78', 8, 10);
      px(ctx, ox + 9, 12 + bob, '#4b82a3', 6, 4);
      px(ctx, ox + 8, 19 + bob, '#5c3c24', 8, 2);
      px(ctx, ox + 11, 19 + bob, '#e59524', 2, 2);
      px(ctx, ox + 7, 5 + bob, '#c97e2c', 10, 7);
      px(ctx, ox + 8, 4 + bob, '#e59524', 8, 2);
      px(ctx, ox + 11, 7 + bob, '#0f172a', 5, 3);
      px(ctx, ox + 12, 8 + bob, '#38bdf8', 4, 1);
    }
    const tex = scene.textures.addCanvas(TEXTURE_KEYS.EXPLORER_SHEET, canvas);
    if (tex) {
      for (let i = 0; i < 4; i++) tex.add(i, 0, i * 24, 0, 24, 32);
    }
  }

  // Modular playable explorer body sheet (6 frames of 20x28: 0=idle, 1-4=walk, 5=airborne)
  if (!scene.textures.exists(TEXTURE_KEYS.EXPLORER_BODY_SHEET)) {
    const [canvas, ctx] = createOffscreenCanvas(120, 28);
    for (let f = 0; f < 6; f++) {
      const ox = f * 20;
      const bob = f === 2 || f === 4 ? 1 : f === 5 ? -1 : 0;
      const legA = f === 1 ? -2 : f === 3 ? 2 : f === 5 ? -1 : 0;
      const legB = -legA;

      // Reinforced trousers + heavy work boots
      px(ctx, ox + 6 + legA, 18, '#283548', 3, 7);
      px(ctx, ox + 11 + legB, 18, '#1f2938', 3, 7);
      px(ctx, ox + 6 + legA, 25, '#593b25', 4, 3);
      px(ctx, ox + 11 + legB, 25, '#462e1d', 4, 3);
      // Protective knee pads
      px(ctx, ox + 6 + legA, 21, '#64748b', 3, 2);
      px(ctx, ox + 11 + legB, 21, '#475569', 3, 2);

      // Practical industrial exploration coat + belt buckle
      px(ctx, ox + 6, 9 + bob, '#335c75', 8, 9);
      px(ctx, ox + 7, 9 + bob, '#4b82a3', 6, 4);
      px(ctx, ox + 6, 16 + bob, '#5c3c24', 8, 2);
      px(ctx, ox + 9, 16 + bob, '#e59524', 2, 2);

      // Neck / head base (helmet overlays top cleanly)
      px(ctx, ox + 7, 4 + bob, '#d6a37a', 6, 5);
      // Arm
      const armY = f === 5 ? 8 : 10 + bob;
      px(ctx, ox + 12, armY, '#3f6e8a', 3, 6);
      px(ctx, ox + 12, armY + 5, '#4a3525', 3, 2);
    }
    const tex = scene.textures.addCanvas(TEXTURE_KEYS.EXPLORER_BODY_SHEET, canvas);
    if (tex) {
      for (let i = 0; i < 6; i++) tex.add(i, 0, i * 20, 0, 20, 28);
    }
  }

  // Modular Mining Helmet + Headlamp (14x10)
  if (!scene.textures.exists(TEXTURE_KEYS.EXPLORER_HELMET)) {
    const [canvas, ctx] = createOffscreenCanvas(14, 10);
    px(ctx, 2, 1, '#d9822b', 10, 6);
    px(ctx, 3, 0, '#f5b041', 8, 2);
    px(ctx, 1, 6, '#b36219', 12, 2);
    // Headlamp housing & glowing lens on front right
    px(ctx, 10, 2, '#334155', 4, 4);
    px(ctx, 12, 3, '#fef08a', 2, 2);
    // Goggle strap
    px(ctx, 2, 4, '#1e293b', 8, 2);
    scene.textures.addCanvas(TEXTURE_KEYS.EXPLORER_HELMET, canvas);
  }

  // Modular Expedition Backpack (8x12)
  if (!scene.textures.exists(TEXTURE_KEYS.EXPLORER_PACK)) {
    const [canvas, ctx] = createOffscreenCanvas(8, 12);
    px(ctx, 1, 1, '#61412a', 6, 10);
    px(ctx, 2, 2, '#8c5f3b', 4, 4);
    px(ctx, 0, 2, '#475569', 2, 7);
    px(ctx, 2, 7, '#d97706', 4, 1);
    scene.textures.addCanvas(TEXTURE_KEYS.EXPLORER_PACK, canvas);
  }

  // Modular Starter Pickaxe (14x14, pivot at handle bottom-left)
  if (!scene.textures.exists(TEXTURE_KEYS.TOOL_PICKAXE)) {
    const [canvas, ctx] = createOffscreenCanvas(14, 14);
    // Oak handle diagonal
    for (let i = 1; i <= 10; i++) {
      px(ctx, i, 13 - i, '#7c4d2b', 2, 2);
    }
    // Iron pick head
    px(ctx, 6, 1, '#94a3b8', 5, 2);
    px(ctx, 9, 2, '#cbd5e1', 3, 2);
    px(ctx, 11, 4, '#64748b', 2, 4);
    px(ctx, 12, 7, '#475569', 1, 2);
    scene.textures.addCanvas(TEXTURE_KEYS.TOOL_PICKAXE, canvas);
  }

  // Outpost Respawn Beacon (20x32)
  if (!scene.textures.exists(TEXTURE_KEYS.OUTPOST_BEACON)) {
    const [canvas, ctx] = createOffscreenCanvas(20, 32);
    px(ctx, 2, 26, '#334155', 16, 6);
    px(ctx, 4, 22, '#475569', 12, 4);
    px(ctx, 7, 10, '#64748b', 6, 12);
    px(ctx, 8, 12, '#1e293b', 4, 8);
    // Glowing cyan/amber beacon core
    px(ctx, 6, 3, '#0ea5e9', 8, 7);
    px(ctx, 7, 4, '#67e8f9', 6, 5);
    px(ctx, 9, 5, '#ecfeff', 2, 3);
    px(ctx, 9, 0, '#94a3b8', 2, 3);
    scene.textures.addCanvas(TEXTURE_KEYS.OUTPOST_BEACON, canvas);
  }

  // Soft radial headlamp illumination halo (192x192)
  if (!scene.textures.exists(TEXTURE_KEYS.HEADLAMP_GLOW)) {
    const [canvas, ctx] = createOffscreenCanvas(192, 192);
    const grad = ctx.createRadialGradient(96, 96, 8, 96, 96, 94);
    grad.addColorStop(0, 'rgba(255, 240, 190, 0.34)');
    grad.addColorStop(0.45, 'rgba(251, 191, 36, 0.14)');
    grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 192, 192);
    scene.textures.addCanvas(TEXTURE_KEYS.HEADLAMP_GLOW, canvas);
  }

  if (!scene.textures.exists(TEXTURE_KEYS.MACHINERY_TILE_SHEET)) {
    const [canvas, ctx] = createOffscreenCanvas(64, 16);
    for (let f = 0; f < 4; f++) {
      const ox = f * 16;
      px(ctx, ox, 0, '#273142', 16, 16);
      px(ctx, ox + 1, 1, '#1a202c', 14, 14);
      px(ctx, ox + 3, 3, '#3b485e', 10, 10);
      px(ctx, ox + 6, 6, '#e59524', 4, 4);
      const notchOffsets = [
        [7, 4],
        [10, 7],
        [7, 10],
        [4, 7],
      ];
      const [nx, ny] = notchOffsets[f];
      px(ctx, ox + nx, ny, '#fbbf24', 2, 2);
    }
    const tex = scene.textures.addCanvas(TEXTURE_KEYS.MACHINERY_TILE_SHEET, canvas);
    if (tex) {
      for (let i = 0; i < 4; i++) tex.add(i, 0, i * 16, 0, 16, 16);
    }
  }

  if (!scene.textures.exists(TEXTURE_KEYS.PIXEL_EMBER)) {
    const [canvas, ctx] = createOffscreenCanvas(4, 4);
    px(ctx, 1, 1, '#e59524', 2, 2);
    px(ctx, 0, 1, '#b45309', 1, 2);
    px(ctx, 3, 1, '#b45309', 1, 2);
    px(ctx, 1, 0, '#fbbf24', 2, 1);
    scene.textures.addCanvas(TEXTURE_KEYS.PIXEL_EMBER, canvas);
  }

  if (!scene.textures.exists(TEXTURE_KEYS.PIXEL_GRID_TILE)) {
    const [canvas, ctx] = createOffscreenCanvas(16, 16);
    px(ctx, 0, 0, '#141a24', 16, 16);
    px(ctx, 0, 0, '#1f2836', 16, 1);
    px(ctx, 0, 0, '#1f2836', 1, 16);
    px(ctx, 7, 7, '#273244', 2, 2);
    scene.textures.addCanvas(TEXTURE_KEYS.PIXEL_GRID_TILE, canvas);
  }

  // Storage Crate (16x16 world tile prop)
  if (!scene.textures.exists(TEXTURE_KEYS.STORAGE_CRATE)) {
    const [canvas, ctx] = createOffscreenCanvas(16, 16);
    px(ctx, 1, 1, '#3b2416', 14, 14);
    px(ctx, 2, 2, '#7b502f', 12, 12);
    px(ctx, 3, 3, '#96653d', 10, 10);
    // Corner iron braces & central clasp
    px(ctx, 1, 1, '#64748b', 3, 3);
    px(ctx, 12, 1, '#64748b', 3, 3);
    px(ctx, 1, 12, '#64748b', 3, 3);
    px(ctx, 12, 12, '#64748b', 3, 3);
    px(ctx, 2, 7, '#475569', 12, 2);
    px(ctx, 7, 6, '#f59e0b', 2, 4);
    scene.textures.addCanvas(TEXTURE_KEYS.STORAGE_CRATE, canvas);
  }

  // Wall/Floor Mining Torch (8x14)
  if (!scene.textures.exists(TEXTURE_KEYS.WALL_TORCH)) {
    const [canvas, ctx] = createOffscreenCanvas(8, 14);
    px(ctx, 3, 6, '#6d4425', 2, 8);
    px(ctx, 2, 5, '#475569', 4, 2);
    px(ctx, 2, 2, '#f97316', 4, 3);
    px(ctx, 3, 1, '#fbbf24', 2, 3);
    px(ctx, 3, 0, '#fef08a', 2, 1);
    scene.textures.addCanvas(TEXTURE_KEYS.WALL_TORCH, canvas);
  }
}
