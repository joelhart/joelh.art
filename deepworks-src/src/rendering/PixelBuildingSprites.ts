import type Phaser from 'phaser';
import type { PlacedObjectState } from '../data/types/building';

function mkCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Unable to acquire 2D canvas context for building textures.');
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, w = 1, h = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function addCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): void {
  if (scene.textures.exists(key)) return;
  const [canvas, ctx] = mkCanvas(w, h);
  draw(ctx);
  scene.textures.addCanvas(key, canvas);
}

export function getBuildingTextureKey(buildingId: string, state?: PlacedObjectState): string {
  if (buildingId === 'industrial_door' && state?.open) {
    return 'dw_bldg_industrial_door_open';
  }
  if (buildingId === 'control_switch' && state?.active) {
    return 'dw_bldg_control_switch_on';
  }
  return `dw_bldg_${buildingId}`;
}

/**
 * Generates crisp pixel-art world sprites for every Phase 5 placeable structure,
 * sized cleanly to the tile footprint (16px per tile) with metallic/structural silhouettes
 * visually distinct from natural rock strata.
 */
export function registerBuildingPixelTextures(scene: Phaser.Scene): void {
  // === TERRAIN STRUCTURES ===
  addCanvasTexture(scene, 'dw_bldg_timber_wall', 16, 16, (ctx) => {
    px(ctx, 0, 0, '#5a3820', 16, 16);
    px(ctx, 1, 1, '#855331', 14, 14);
    px(ctx, 2, 2, '#9e673e', 12, 3);
    px(ctx, 0, 7, '#3b2416', 16, 2);
    px(ctx, 7, 1, '#3b2416', 2, 6);
    px(ctx, 3, 9, '#3b2416', 2, 6);
    px(ctx, 11, 9, '#3b2416', 2, 6);
    px(ctx, 2, 2, '#cbd5e1', 1, 1);
    px(ctx, 13, 2, '#cbd5e1', 1, 1);
  });

  addCanvasTexture(scene, 'dw_bldg_stone_wall_block', 16, 16, (ctx) => {
    px(ctx, 0, 0, '#475569', 16, 16);
    px(ctx, 1, 1, '#64748b', 14, 14);
    px(ctx, 1, 7, '#1e293b', 14, 1);
    px(ctx, 7, 1, '#1e293b', 1, 6);
    px(ctx, 4, 8, '#1e293b', 1, 7);
    px(ctx, 11, 8, '#1e293b', 1, 7);
    px(ctx, 2, 2, '#94a3b8', 4, 1);
    px(ctx, 9, 2, '#94a3b8', 4, 1);
    px(ctx, 6, 9, '#94a3b8', 4, 1);
  });

  addCanvasTexture(scene, 'dw_bldg_timber_platform', 16, 16, (ctx) => {
    px(ctx, 0, 0, '#5a3820', 16, 5);
    px(ctx, 0, 1, '#9a6439', 16, 2);
    px(ctx, 0, 0, '#d97706', 16, 1);
    px(ctx, 2, 5, '#4e311c', 2, 4);
    px(ctx, 12, 5, '#4e311c', 2, 4);
    px(ctx, 1, 2, '#cbd5e1', 1, 1);
    px(ctx, 14, 2, '#cbd5e1', 1, 1);
  });

  addCanvasTexture(scene, 'dw_bldg_iron_bridge', 32, 16, (ctx) => {
    px(ctx, 0, 0, '#1e293b', 32, 6);
    px(ctx, 0, 1, '#475569', 32, 4);
    px(ctx, 1, 0, '#94a3b8', 30, 1);
    // Riveted trusses beneath deck
    px(ctx, 2, 6, '#334155', 2, 6);
    px(ctx, 15, 6, '#334155', 2, 6);
    px(ctx, 28, 6, '#334155', 2, 6);
    px(ctx, 4, 8, '#64748b', 24, 1);
    // Caution stripes on outer edges
    px(ctx, 2, 2, '#f59e0b', 3, 2);
    px(ctx, 27, 2, '#f59e0b', 3, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_iron_ladder', 16, 16, (ctx) => {
    px(ctx, 2, 0, '#334155', 3, 16);
    px(ctx, 11, 0, '#334155', 3, 16);
    px(ctx, 3, 0, '#64748b', 1, 16);
    px(ctx, 12, 0, '#64748b', 1, 16);
    px(ctx, 4, 2, '#d97706', 8, 2);
    px(ctx, 4, 7, '#f59e0b', 8, 2);
    px(ctx, 4, 12, '#d97706', 8, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_support_pillar', 16, 32, (ctx) => {
    px(ctx, 2, 0, '#334155', 12, 3);
    px(ctx, 2, 29, '#334155', 12, 3);
    px(ctx, 4, 3, '#475569', 8, 26);
    px(ctx, 6, 3, '#1e293b', 4, 26);
    px(ctx, 5, 6, '#f59e0b', 6, 2);
    px(ctx, 5, 16, '#f59e0b', 6, 2);
    px(ctx, 5, 24, '#f59e0b', 6, 2);
  });

  // === LIGHTING ===
  addCanvasTexture(scene, 'dw_bldg_torch', 16, 16, (ctx) => {
    px(ctx, 7, 7, '#6d4425', 2, 8);
    px(ctx, 6, 6, '#475569', 4, 2);
    px(ctx, 6, 3, '#f97316', 4, 3);
    px(ctx, 7, 2, '#fbbf24', 2, 3);
    px(ctx, 7, 1, '#fef08a', 2, 1);
  });

  addCanvasTexture(scene, 'dw_bldg_wall_lamp', 16, 16, (ctx) => {
    px(ctx, 3, 4, '#7c2d12', 3, 8);
    px(ctx, 6, 6, '#b45328', 7, 5);
    px(ctx, 7, 7, '#fef08a', 5, 3);
    px(ctx, 8, 8, '#ffffff', 3, 1);
  });

  addCanvasTexture(scene, 'dw_bldg_industrial_floodlight', 16, 16, (ctx) => {
    px(ctx, 5, 1, '#334155', 6, 3);
    px(ctx, 2, 4, '#475569', 12, 7);
    px(ctx, 3, 5, '#bae6fd', 10, 5);
    px(ctx, 5, 6, '#ffffff', 6, 3);
    px(ctx, 6, 11, '#1e293b', 4, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_lumina_lantern', 16, 16, (ctx) => {
    px(ctx, 6, 2, '#475569', 4, 2);
    px(ctx, 5, 4, '#0e7490', 6, 9);
    px(ctx, 6, 5, '#22d3ee', 4, 7);
    px(ctx, 7, 6, '#ecfeff', 2, 4);
    px(ctx, 5, 13, '#334155', 6, 2);
  });

  // === STORAGE ===
  addCanvasTexture(scene, 'dw_bldg_storage_crate', 16, 16, (ctx) => {
    px(ctx, 1, 1, '#3b2416', 14, 14);
    px(ctx, 2, 2, '#7b502f', 12, 12);
    px(ctx, 3, 3, '#96653d', 10, 10);
    px(ctx, 1, 1, '#64748b', 3, 3);
    px(ctx, 12, 1, '#64748b', 3, 3);
    px(ctx, 1, 12, '#64748b', 3, 3);
    px(ctx, 12, 12, '#64748b', 3, 3);
    px(ctx, 2, 7, '#475569', 12, 2);
    px(ctx, 7, 6, '#f59e0b', 2, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_industrial_locker', 16, 32, (ctx) => {
    px(ctx, 2, 1, '#1e293b', 12, 30);
    px(ctx, 3, 2, '#475569', 10, 28);
    px(ctx, 4, 3, '#64748b', 8, 2);
    // Louver vents
    px(ctx, 5, 7, '#0f172a', 6, 1);
    px(ctx, 5, 9, '#0f172a', 6, 1);
    px(ctx, 5, 11, '#0f172a', 6, 1);
    // Center seam & latch handle
    px(ctx, 4, 16, '#1e293b', 8, 1);
    px(ctx, 10, 13, '#f59e0b', 2, 6);
    px(ctx, 3, 28, '#334155', 10, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_bulk_silo', 32, 16, (ctx) => {
    px(ctx, 1, 2, '#1e293b', 30, 11);
    px(ctx, 2, 3, '#334155', 28, 9);
    px(ctx, 3, 4, '#475569', 26, 3);
    px(ctx, 4, 2, '#f59e0b', 24, 1);
    // Support feet & hazard stripes
    px(ctx, 3, 13, '#475569', 4, 3);
    px(ctx, 25, 13, '#475569', 4, 3);
    px(ctx, 12, 8, '#fbbf24', 8, 3);
    px(ctx, 14, 9, '#0f172a', 4, 1);
  });

  // === UTILITY & DECOR ===
  addCanvasTexture(scene, 'dw_bldg_industrial_door', 16, 32, (ctx) => {
    px(ctx, 2, 0, '#1e293b', 12, 32);
    px(ctx, 3, 1, '#475569', 10, 30);
    px(ctx, 4, 3, '#64748b', 8, 10);
    px(ctx, 5, 5, '#0ea5e9', 6, 5);
    px(ctx, 4, 16, '#334155', 8, 13);
    px(ctx, 10, 17, '#fbbf24', 2, 4);
    px(ctx, 4, 28, '#f59e0b', 8, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_industrial_door_open', 16, 32, (ctx) => {
    px(ctx, 2, 0, '#1e293b', 12, 3);
    px(ctx, 2, 0, '#334155', 3, 32);
    px(ctx, 11, 0, '#334155', 3, 32);
    px(ctx, 5, 3, '#0284c7', 1, 28);
    px(ctx, 10, 3, '#0284c7', 1, 28);
    px(ctx, 5, 1, '#10b981', 6, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_control_switch', 16, 16, (ctx) => {
    px(ctx, 4, 6, '#1e293b', 8, 8);
    px(ctx, 5, 7, '#334155', 6, 6);
    px(ctx, 7, 3, '#cbd5e1', 2, 6);
    px(ctx, 5, 2, '#f43f5e', 4, 2);
    px(ctx, 7, 10, '#64748b', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_control_switch_on', 16, 16, (ctx) => {
    px(ctx, 4, 6, '#1e293b', 8, 8);
    px(ctx, 5, 7, '#334155', 6, 6);
    px(ctx, 7, 3, '#cbd5e1', 2, 6);
    px(ctx, 9, 2, '#10b981', 4, 2);
    px(ctx, 7, 10, '#34d399', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_waystone_sign', 16, 16, (ctx) => {
    px(ctx, 7, 8, '#4e311c', 2, 8);
    px(ctx, 2, 2, '#6d4425', 12, 7);
    px(ctx, 3, 3, '#96653d', 10, 5);
    px(ctx, 4, 4, '#e2e8f0', 8, 1);
    px(ctx, 4, 6, '#cbd5e1', 6, 1);
  });

  // === MACHINERY CHASSIS (PHASE 6 READY) ===
  addCanvasTexture(scene, 'dw_bldg_drill_rig', 32, 32, (ctx) => {
    px(ctx, 3, 2, '#334155', 26, 4);
    px(ctx, 4, 6, '#b45309', 24, 14);
    px(ctx, 6, 8, '#d97706', 20, 8);
    px(ctx, 10, 10, '#fbbf24', 12, 4);
    // Legs
    px(ctx, 3, 18, '#475569', 4, 14);
    px(ctx, 25, 18, '#475569', 4, 14);
    // Drill bit cone
    px(ctx, 10, 20, '#64748b', 12, 4);
    px(ctx, 12, 24, '#94a3b8', 8, 4);
    px(ctx, 14, 28, '#e2e8f0', 4, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_smelter_furnace', 32, 32, (ctx) => {
    px(ctx, 10, 0, '#334155', 12, 6);
    px(ctx, 3, 5, '#475569', 26, 27);
    px(ctx, 5, 7, '#64748b', 22, 23);
    px(ctx, 4, 14, '#1e293b', 24, 2);
    // Glowing hearth
    px(ctx, 9, 18, '#0f172a', 14, 12);
    px(ctx, 11, 20, '#ea580c', 10, 9);
    px(ctx, 13, 22, '#fbbf24', 6, 6);
    px(ctx, 4, 29, '#f59e0b', 24, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_ore_crusher', 32, 16, (ctx) => {
    px(ctx, 2, 3, '#1e293b', 28, 13);
    px(ctx, 3, 4, '#475569', 26, 10);
    px(ctx, 6, 0, '#334155', 20, 4);
    // Twin crusher flywheels
    px(ctx, 6, 6, '#94a3b8', 6, 6);
    px(ctx, 8, 8, '#f59e0b', 2, 2);
    px(ctx, 20, 6, '#94a3b8', 6, 6);
    px(ctx, 22, 8, '#f59e0b', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_fluid_pump', 16, 32, (ctx) => {
    px(ctx, 3, 2, '#0369a1', 10, 26);
    px(ctx, 1, 7, '#0ea5e9', 14, 6);
    px(ctx, 4, 9, '#e0f2fe', 8, 2);
    px(ctx, 2, 27, '#334155', 12, 5);
    px(ctx, 5, 16, '#38bdf8', 6, 10);
  });

  addCanvasTexture(scene, 'dw_bldg_steam_generator', 32, 32, (ctx) => {
    px(ctx, 6, 0, '#475569', 5, 7);
    px(ctx, 2, 6, '#1e293b', 28, 26);
    px(ctx, 4, 8, '#334155', 24, 22);
    px(ctx, 18, 10, '#d97706', 8, 10);
    px(ctx, 20, 12, '#fbbf24', 4, 6);
    // Turbine wheel
    px(ctx, 6, 12, '#94a3b8', 9, 9);
    px(ctx, 8, 14, '#f59e0b', 5, 5);
    px(ctx, 4, 28, '#f59e0b', 24, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_assembler_unit', 48, 32, (ctx) => {
    px(ctx, 2, 3, '#1e293b', 44, 29);
    px(ctx, 4, 5, '#334155', 40, 25);
    px(ctx, 4, 5, '#0ea5e9', 40, 3);
    // Gantry arms & fabrication bay
    px(ctx, 8, 10, '#0f172a', 32, 14);
    px(ctx, 12, 12, '#fbbf24', 6, 8);
    px(ctx, 21, 11, '#38bdf8', 6, 10);
    px(ctx, 30, 12, '#fbbf24', 6, 8);
    px(ctx, 4, 28, '#f59e0b', 40, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_conveyor_belt', 16, 16, (ctx) => {
    px(ctx, 0, 9, '#1e293b', 16, 7);
    px(ctx, 0, 10, '#475569', 16, 4);
    // Directional chevron rollers pointing right (0 deg default)
    px(ctx, 2, 10, '#f59e0b', 2, 3);
    px(ctx, 7, 10, '#fbbf24', 3, 3);
    px(ctx, 12, 10, '#f59e0b', 2, 3);
    px(ctx, 1, 14, '#64748b', 3, 2);
    px(ctx, 12, 14, '#64748b', 3, 2);
  });

  // === DECORATIONS ===
  addCanvasTexture(scene, 'dw_bldg_explorer_bench', 32, 16, (ctx) => {
    px(ctx, 1, 5, '#7b502f', 30, 4);
    px(ctx, 1, 4, '#a87046', 30, 1);
    px(ctx, 3, 9, '#334155', 3, 7);
    px(ctx, 26, 9, '#334155', 3, 7);
    px(ctx, 6, 11, '#475569', 20, 2);
    // Tools on top
    px(ctx, 6, 2, '#94a3b8', 6, 2);
    px(ctx, 20, 1, '#38bdf8', 5, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_supply_barrel', 16, 16, (ctx) => {
    px(ctx, 3, 1, '#1e293b', 10, 14);
    px(ctx, 4, 2, '#334155', 8, 12);
    px(ctx, 3, 5, '#ea580c', 10, 2);
    px(ctx, 3, 10, '#ea580c', 10, 2);
    px(ctx, 5, 2, '#64748b', 2, 12);
  });
}
