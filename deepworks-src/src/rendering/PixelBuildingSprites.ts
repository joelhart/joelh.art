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
  if (buildingId === 'sealed_door' && state?.open) {
    return 'dw_bldg_sealed_door_open';
  }
  if (buildingId === 'emergency_relay' && state?.active === false) {
    return 'dw_bldg_emergency_relay_tripped';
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

  addCanvasTexture(scene, 'dw_bldg_mechanical_press', 32, 16, (ctx) => {
    px(ctx, 2, 11, '#1e293b', 28, 5);
    px(ctx, 3, 12, '#475569', 26, 3);
    px(ctx, 4, 1, '#334155', 24, 5);
    px(ctx, 6, 2, '#64748b', 20, 3);
    // Hydraulic pillars & piston ram
    px(ctx, 4, 6, '#64748b', 3, 5);
    px(ctx, 25, 6, '#64748b', 3, 5);
    px(ctx, 11, 6, '#f59e0b', 10, 4);
    px(ctx, 12, 9, '#cbd5e1', 8, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_industrial_smelter', 48, 32, (ctx) => {
    px(ctx, 2, 2, '#1e293b', 44, 30);
    px(ctx, 4, 4, '#334155', 40, 26);
    px(ctx, 6, 4, '#38bdf8', 36, 3);
    // Dual exhaust stacks & locked arc chamber
    px(ctx, 10, 0, '#475569', 6, 4);
    px(ctx, 32, 0, '#475569', 6, 4);
    px(ctx, 10, 12, '#0f172a', 28, 14);
    px(ctx, 14, 15, '#0284c7', 20, 8);
    px(ctx, 18, 17, '#7dd3fc', 12, 4);
    px(ctx, 4, 28, '#475569', 40, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_fabricator_unit', 48, 32, (ctx) => {
    px(ctx, 2, 3, '#1e1b4b', 44, 29);
    px(ctx, 4, 5, '#312e81', 40, 25);
    px(ctx, 4, 5, '#a78bfa', 40, 3);
    px(ctx, 8, 11, '#0f172a', 32, 14);
    px(ctx, 12, 14, '#7c3aed', 6, 8);
    px(ctx, 21, 13, '#38bdf8', 6, 10);
    px(ctx, 30, 14, '#7c3aed', 6, 8);
    px(ctx, 4, 28, '#6366f1', 40, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_conveyor_belt', 16, 16, (ctx) => {
    px(ctx, 0, 2, '#1e293b', 16, 12);
    px(ctx, 0, 4, '#334155', 16, 8);
    px(ctx, 0, 2, '#64748b', 16, 1);
    px(ctx, 0, 13, '#64748b', 16, 1);
    // Directional arrow chevrons pointing right (0 deg default)
    px(ctx, 2, 5, '#f59e0b', 2, 6);
    px(ctx, 4, 6, '#fbbf24', 1, 4);
    px(ctx, 8, 5, '#f59e0b', 2, 6);
    px(ctx, 10, 6, '#fbbf24', 1, 4);
    px(ctx, 13, 7, '#fde68a', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_fast_conveyor_belt', 16, 16, (ctx) => {
    px(ctx, 0, 2, '#0f172a', 16, 12);
    px(ctx, 0, 4, '#0c4a6e', 16, 8);
    px(ctx, 0, 2, '#0284c7', 16, 1);
    px(ctx, 0, 13, '#0284c7', 16, 1);
    px(ctx, 2, 5, '#38bdf8', 2, 6);
    px(ctx, 4, 6, '#7dd3fc', 1, 4);
    px(ctx, 8, 5, '#38bdf8', 2, 6);
    px(ctx, 10, 6, '#7dd3fc', 1, 4);
    px(ctx, 13, 7, '#e0f2fe', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_turbo_conveyor_belt', 16, 16, (ctx) => {
    px(ctx, 0, 2, '#0f172a', 16, 12);
    px(ctx, 0, 4, '#2e1065', 16, 8);
    px(ctx, 0, 2, '#7c3aed', 16, 1);
    px(ctx, 0, 13, '#7c3aed', 16, 1);
    px(ctx, 2, 5, '#a78bfa', 2, 6);
    px(ctx, 4, 6, '#ddd6fe', 1, 4);
    px(ctx, 8, 5, '#a78bfa', 2, 6);
    px(ctx, 10, 6, '#ddd6fe', 1, 4);
    px(ctx, 13, 7, '#f5f3ff', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_belt_splitter', 16, 16, (ctx) => {
    px(ctx, 1, 1, '#1e293b', 14, 14);
    px(ctx, 2, 2, '#334155', 12, 12);
    px(ctx, 0, 5, '#475569', 16, 6);
    px(ctx, 5, 0, '#475569', 6, 16);
    // Amber splitting diamond & arrows
    px(ctx, 6, 5, '#fbbf24', 4, 6);
    px(ctx, 11, 6, '#fbbf24', 3, 4);
    px(ctx, 7, 1, '#fbbf24', 2, 3);
    px(ctx, 7, 12, '#fbbf24', 2, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_belt_merger', 16, 16, (ctx) => {
    px(ctx, 1, 1, '#1e293b', 14, 14);
    px(ctx, 2, 2, '#334155', 12, 12);
    px(ctx, 0, 5, '#475569', 16, 6);
    px(ctx, 5, 0, '#475569', 6, 16);
    // Emerald converging funnel
    px(ctx, 6, 6, '#34d399', 6, 4);
    px(ctx, 12, 5, '#6ee7b7', 2, 6);
    px(ctx, 2, 6, '#10b981', 3, 4);
    px(ctx, 7, 2, '#10b981', 2, 3);
    px(ctx, 7, 11, '#10b981', 2, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_underground_belt_entry', 16, 16, (ctx) => {
    px(ctx, 0, 2, '#1e293b', 16, 12);
    px(ctx, 0, 4, '#334155', 8, 8);
    px(ctx, 8, 2, '#0f172a', 8, 12);
    px(ctx, 7, 1, '#38bdf8', 3, 14);
    px(ctx, 2, 6, '#38bdf8', 4, 4);
    px(ctx, 10, 5, '#0284c7', 4, 6);
  });

  addCanvasTexture(scene, 'dw_bldg_underground_belt_exit', 16, 16, (ctx) => {
    px(ctx, 0, 2, '#1e293b', 16, 12);
    px(ctx, 0, 2, '#0f172a', 8, 12);
    px(ctx, 8, 4, '#334155', 8, 8);
    px(ctx, 6, 1, '#22d3ee', 3, 14);
    px(ctx, 10, 6, '#22d3ee', 4, 4);
    px(ctx, 2, 5, '#0891b2', 4, 6);
  });

  addCanvasTexture(scene, 'dw_bldg_belt_loader', 16, 16, (ctx) => {
    px(ctx, 1, 2, '#0f172a', 14, 12);
    px(ctx, 2, 3, '#1e3a5f', 12, 10);
    px(ctx, 0, 5, '#334155', 8, 6);
    // Green piston pushing into right side
    px(ctx, 5, 5, '#10b981', 7, 6);
    px(ctx, 12, 4, '#6ee7b7', 3, 8);
    px(ctx, 2, 7, '#34d399', 3, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_belt_unloader', 16, 16, (ctx) => {
    px(ctx, 1, 2, '#0f172a', 14, 12);
    px(ctx, 2, 3, '#451a03', 12, 10);
    px(ctx, 8, 5, '#334155', 8, 6);
    // Orange scoop pulling onto right belt
    px(ctx, 1, 4, '#fb923c', 3, 8);
    px(ctx, 4, 5, '#f97316', 7, 6);
    px(ctx, 11, 7, '#fdba74', 3, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_filter_sorter', 16, 16, (ctx) => {
    px(ctx, 1, 1, '#1e1b4b', 14, 14);
    px(ctx, 2, 2, '#312e81', 12, 12);
    px(ctx, 0, 5, '#475569', 16, 6);
    px(ctx, 5, 0, '#475569', 6, 16);
    // Violet filter prism & gold selector pin
    px(ctx, 5, 5, '#c084fc', 6, 6);
    px(ctx, 7, 7, '#fbbf24', 2, 2);
    px(ctx, 12, 6, '#e879f9', 3, 4);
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

  // === POWER & ELECTRICITY (PHASE 8) ===
  addCanvasTexture(scene, 'dw_bldg_basic_generator', 32, 32, (ctx) => {
    px(ctx, 2, 4, '#1e293b', 28, 26);
    px(ctx, 4, 6, '#334155', 24, 22);
    px(ctx, 5, 2, '#475569', 6, 4);
    px(ctx, 6, 12, '#0f172a', 10, 12);
    px(ctx, 8, 14, '#f59e0b', 6, 8);
    px(ctx, 9, 16, '#fef08a', 4, 4);
    px(ctx, 19, 10, '#475569', 7, 14);
    px(ctx, 20, 12, '#fbbf24', 5, 2);
    px(ctx, 20, 16, '#fbbf24', 5, 2);
    px(ctx, 20, 20, '#fbbf24', 5, 2);
    px(ctx, 2, 28, '#0f172a', 28, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_geothermal_generator', 32, 32, (ctx) => {
    px(ctx, 2, 4, '#451a03', 28, 26);
    px(ctx, 4, 6, '#7c2d12', 24, 22);
    px(ctx, 8, 2, '#57534e', 16, 4);
    px(ctx, 6, 10, '#0f172a', 20, 14);
    px(ctx, 8, 12, '#ea580c', 16, 10);
    px(ctx, 10, 14, '#fb923c', 12, 6);
    px(ctx, 12, 15, '#fde047', 8, 4);
    px(ctx, 2, 28, '#1c1917', 28, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_electrical_cable', 16, 16, (ctx) => {
    px(ctx, 0, 6, '#0f172a', 16, 4);
    px(ctx, 6, 0, '#0f172a', 4, 16);
    px(ctx, 0, 7, '#fbbf24', 16, 2);
    px(ctx, 7, 0, '#fbbf24', 2, 16);
    px(ctx, 5, 5, '#334155', 6, 6);
    px(ctx, 6, 6, '#f59e0b', 4, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_power_pole', 16, 16, (ctx) => {
    px(ctx, 7, 2, '#475569', 2, 14);
    px(ctx, 2, 4, '#64748b', 12, 2);
    px(ctx, 2, 2, '#fde047', 2, 3);
    px(ctx, 12, 2, '#fde047', 2, 3);
    px(ctx, 7, 1, '#38bdf8', 2, 2);
    px(ctx, 5, 13, '#334155', 6, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_hv_power_pole', 16, 16, (ctx) => {
    px(ctx, 6, 1, '#334155', 4, 15);
    px(ctx, 1, 3, '#475569', 14, 2);
    px(ctx, 3, 7, '#475569', 10, 2);
    px(ctx, 1, 1, '#38bdf8', 2, 3);
    px(ctx, 13, 1, '#38bdf8', 2, 3);
    px(ctx, 7, 0, '#7dd3fc', 2, 2);
    px(ctx, 4, 13, '#1e293b', 8, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_power_transformer', 16, 16, (ctx) => {
    px(ctx, 2, 3, '#0f172a', 12, 12);
    px(ctx, 3, 4, '#1e3a5f', 10, 10);
    px(ctx, 4, 1, '#60a5fa', 2, 3);
    px(ctx, 10, 1, '#60a5fa', 2, 3);
    px(ctx, 5, 6, '#38bdf8', 2, 6);
    px(ctx, 9, 6, '#38bdf8', 2, 6);
    px(ctx, 7, 8, '#fde047', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_battery_unit', 16, 32, (ctx) => {
    px(ctx, 2, 2, '#0f172a', 12, 28);
    px(ctx, 3, 4, '#134e4a', 10, 24);
    px(ctx, 5, 0, '#64748b', 6, 3);
    px(ctx, 5, 7, '#34d399', 6, 4);
    px(ctx, 5, 13, '#34d399', 6, 4);
    px(ctx, 5, 19, '#10b981', 6, 4);
    px(ctx, 4, 25, '#0f766e', 8, 2);
  });

  // === FLUIDS & PIPING (PHASE 8) ===
  addCanvasTexture(scene, 'dw_bldg_fluid_pipe', 16, 16, (ctx) => {
    px(ctx, 0, 4, '#1e293b', 16, 8);
    px(ctx, 0, 5, '#475569', 16, 6);
    px(ctx, 0, 6, '#64748b', 16, 2);
    px(ctx, 0, 10, '#334155', 16, 1);
    px(ctx, 1, 4, '#94a3b8', 2, 8);
    px(ctx, 13, 4, '#94a3b8', 2, 8);
  });

  addCanvasTexture(scene, 'dw_bldg_fluid_junction', 16, 16, (ctx) => {
    px(ctx, 0, 4, '#1e293b', 16, 8);
    px(ctx, 4, 0, '#1e293b', 8, 16);
    px(ctx, 0, 5, '#475569', 16, 6);
    px(ctx, 5, 0, '#475569', 6, 16);
    px(ctx, 4, 4, '#334155', 8, 8);
    px(ctx, 6, 6, '#38bdf8', 4, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_inline_pump', 16, 16, (ctx) => {
    px(ctx, 0, 4, '#334155', 16, 8);
    px(ctx, 3, 2, '#0c4a6e', 10, 12);
    px(ctx, 4, 3, '#0369a1', 8, 10);
    px(ctx, 6, 5, '#fbbf24', 5, 6);
    px(ctx, 11, 6, '#fde047', 2, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_fluid_tank', 32, 32, (ctx) => {
    px(ctx, 2, 3, '#0f172a', 28, 27);
    px(ctx, 4, 5, '#1e293b', 24, 23);
    px(ctx, 6, 7, '#0c4a6e', 20, 19);
    px(ctx, 6, 15, '#0284c7', 20, 11);
    px(ctx, 6, 14, '#7dd3fc', 20, 2);
    px(ctx, 3, 12, '#475569', 26, 2);
    px(ctx, 3, 22, '#475569', 26, 2);
    px(ctx, 12, 1, '#64748b', 8, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_fluid_valve', 16, 16, (ctx) => {
    px(ctx, 0, 4, '#334155', 16, 8);
    px(ctx, 4, 4, '#1e293b', 8, 8);
    px(ctx, 7, 1, '#94a3b8', 2, 5);
    px(ctx, 3, 1, '#f43f5e', 10, 2);
    px(ctx, 5, 6, '#fb7185', 6, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_fluid_filter', 16, 16, (ctx) => {
    px(ctx, 0, 4, '#334155', 16, 8);
    px(ctx, 3, 2, '#1e1b4b', 10, 12);
    px(ctx, 4, 3, '#312e81', 8, 10);
    px(ctx, 6, 5, '#c084fc', 4, 6);
    px(ctx, 5, 7, '#e879f9', 6, 2);
  });

  // === ADVANCED MACHINES (PHASE 8) ===
  addCanvasTexture(scene, 'dw_bldg_water_extractor', 16, 32, (ctx) => {
    px(ctx, 2, 2, '#0c4a6e', 12, 28);
    px(ctx, 3, 4, '#0284c7', 10, 24);
    px(ctx, 5, 6, '#bae6fd', 6, 6);
    px(ctx, 5, 16, '#0369a1', 6, 8);
    px(ctx, 12, 10, '#64748b', 4, 6);
    px(ctx, 1, 28, '#0f172a', 14, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_oil_pump', 32, 32, (ctx) => {
    px(ctx, 2, 26, '#1c1917', 28, 6);
    px(ctx, 6, 14, '#292524', 8, 14);
    px(ctx, 18, 10, '#44403c', 6, 18);
    px(ctx, 4, 8, '#d97706', 24, 4);
    px(ctx, 4, 4, '#f59e0b', 6, 8);
    px(ctx, 22, 12, '#78716c', 2, 14);
    px(ctx, 10, 22, '#0f172a', 6, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_steam_boiler', 32, 32, (ctx) => {
    px(ctx, 2, 4, '#1e293b', 28, 26);
    px(ctx, 4, 6, '#334155', 24, 22);
    px(ctx, 6, 16, '#0f172a', 12, 10);
    px(ctx, 8, 18, '#f97316', 8, 6);
    px(ctx, 9, 20, '#fef08a', 6, 3);
    px(ctx, 6, 8, '#0284c7', 12, 6);
    px(ctx, 20, 2, '#94a3b8', 6, 14);
    px(ctx, 21, 0, '#e2e8f0', 4, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_refinery', 48, 32, (ctx) => {
    px(ctx, 2, 24, '#0f172a', 44, 8);
    px(ctx, 4, 6, '#334155', 12, 20);
    px(ctx, 18, 2, '#475569', 12, 24);
    px(ctx, 32, 10, '#334155', 12, 16);
    px(ctx, 6, 10, '#d97706', 8, 12);
    px(ctx, 20, 6, '#fbbf24', 8, 16);
    px(ctx, 34, 14, '#9333ea', 8, 8);
    px(ctx, 16, 14, '#94a3b8', 2, 4);
    px(ctx, 30, 18, '#94a3b8', 2, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_chemical_processor', 32, 32, (ctx) => {
    px(ctx, 2, 6, '#1e1b4b', 28, 24);
    px(ctx, 4, 8, '#3b0764', 24, 20);
    px(ctx, 6, 10, '#9333ea', 8, 14);
    px(ctx, 8, 12, '#e879f9', 4, 8);
    px(ctx, 18, 10, '#0284c7', 8, 14);
    px(ctx, 20, 12, '#7dd3fc', 4, 8);
    px(ctx, 12, 2, '#64748b', 8, 5);
  });

  addCanvasTexture(scene, 'dw_bldg_advanced_furnace', 32, 32, (ctx) => {
    px(ctx, 2, 4, '#0f172a', 28, 26);
    px(ctx, 4, 6, '#1e293b', 24, 22);
    px(ctx, 6, 10, '#334155', 20, 16);
    px(ctx, 8, 12, '#ea580c', 16, 12);
    px(ctx, 11, 14, '#fef08a', 10, 8);
    px(ctx, 4, 2, '#38bdf8', 4, 4);
    px(ctx, 24, 2, '#38bdf8', 4, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_industrial_assembler', 48, 32, (ctx) => {
    px(ctx, 2, 4, '#0f172a', 44, 26);
    px(ctx, 4, 6, '#1e293b', 40, 22);
    px(ctx, 6, 18, '#334155', 36, 6);
    px(ctx, 10, 8, '#22d3ee', 6, 10);
    px(ctx, 22, 8, '#38bdf8', 6, 10);
    px(ctx, 34, 8, '#a78bfa', 6, 10);
    px(ctx, 6, 6, '#0284c7', 36, 2);
  });

  // === PHASE 10: DEFENSE & ENVIRONMENTAL INFRASTRUCTURE ===
  addCanvasTexture(scene, 'dw_bldg_reinforced_wall', 16, 16, (ctx) => {
    px(ctx, 0, 0, '#1e293b', 16, 16);
    px(ctx, 1, 1, '#334155', 14, 14);
    px(ctx, 2, 2, '#475569', 12, 12);
    // Steel cross bracing
    px(ctx, 2, 2, '#94a3b8', 12, 2);
    px(ctx, 2, 12, '#64748b', 12, 2);
    px(ctx, 7, 2, '#cbd5e1', 2, 12);
    // Corner bolts
    px(ctx, 2, 2, '#f59e0b', 1, 1);
    px(ctx, 13, 2, '#f59e0b', 1, 1);
    px(ctx, 2, 13, '#f59e0b', 1, 1);
    px(ctx, 13, 13, '#f59e0b', 1, 1);
  });

  addCanvasTexture(scene, 'dw_bldg_sealed_door', 16, 32, (ctx) => {
    px(ctx, 1, 0, '#0f172a', 14, 32);
    px(ctx, 2, 1, '#334155', 12, 30);
    px(ctx, 3, 2, '#475569', 10, 28);
    // Gasket seal & hazard bar
    px(ctx, 2, 14, '#38bdf8', 12, 3);
    px(ctx, 4, 15, '#e0f2fe', 8, 1);
    px(ctx, 6, 4, '#f59e0b', 4, 2);
    px(ctx, 6, 26, '#f59e0b', 4, 2);
    px(ctx, 10, 18, '#ef4444', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_sealed_door_open', 16, 32, (ctx) => {
    px(ctx, 1, 0, '#0f172a', 14, 4);
    px(ctx, 1, 0, '#334155', 2, 32);
    px(ctx, 13, 0, '#334155', 2, 32);
    px(ctx, 3, 1, '#34d399', 10, 2);
    px(ctx, 2, 28, '#475569', 12, 4);
  });

  addCanvasTexture(scene, 'dw_bldg_ventilation_fan', 16, 16, (ctx) => {
    px(ctx, 1, 1, '#1e293b', 14, 14);
    px(ctx, 2, 2, '#334155', 12, 12);
    px(ctx, 4, 4, '#0f172a', 8, 8);
    // Fan blades
    px(ctx, 7, 3, '#22d3ee', 2, 10);
    px(ctx, 3, 7, '#22d3ee', 10, 2);
    px(ctx, 6, 6, '#e2e8f0', 4, 4);
    px(ctx, 7, 7, '#0284c7', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_air_scrubber', 16, 16, (ctx) => {
    px(ctx, 2, 2, '#0f172a', 12, 14);
    px(ctx, 3, 3, '#1e293b', 10, 12);
    // Filter canister
    px(ctx, 4, 5, '#059669', 8, 7);
    px(ctx, 5, 6, '#34d399', 6, 2);
    px(ctx, 5, 9, '#6ee7b7', 6, 2);
    // Intake grille
    px(ctx, 4, 1, '#64748b', 8, 2);
    px(ctx, 7, 13, '#38bdf8', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_drainage_pump', 16, 16, (ctx) => {
    px(ctx, 2, 4, '#0c4a6e', 12, 12);
    px(ctx, 3, 5, '#0369a1', 10, 10);
    px(ctx, 5, 7, '#38bdf8', 6, 5);
    px(ctx, 6, 8, '#e0f2fe', 4, 2);
    // Discharge riser pipe
    px(ctx, 6, 0, '#64748b', 4, 5);
    px(ctx, 5, 0, '#94a3b8', 6, 2);
    px(ctx, 2, 13, '#1e293b', 12, 3);
  });

  addCanvasTexture(scene, 'dw_bldg_acoustic_deterrent', 16, 32, (ctx) => {
    px(ctx, 4, 26, '#1e293b', 8, 6);
    px(ctx, 6, 10, '#3f3f46', 4, 17);
    px(ctx, 5, 6, '#52525b', 6, 5);
    // Emitter rings
    px(ctx, 3, 2, '#f59e0b', 10, 4);
    px(ctx, 5, 3, '#fef08a', 6, 2);
    px(ctx, 2, 8, '#f59e0b', 2, 2);
    px(ctx, 12, 8, '#f59e0b', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_hazard_sensor', 16, 16, (ctx) => {
    px(ctx, 4, 5, '#0f172a', 8, 9);
    px(ctx, 5, 6, '#1e293b', 6, 7);
    px(ctx, 7, 1, '#94a3b8', 2, 5);
    // Active beacon LED
    px(ctx, 6, 7, '#f43f5e', 4, 4);
    px(ctx, 7, 8, '#fecdd3', 2, 2);
    px(ctx, 5, 13, '#475569', 6, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_emergency_relay', 16, 16, (ctx) => {
    px(ctx, 2, 2, '#450a0a', 12, 12);
    px(ctx, 3, 3, '#7f1d1d', 10, 10);
    px(ctx, 5, 5, '#34d399', 6, 6);
    px(ctx, 6, 6, '#a7f3d0', 4, 2);
    px(ctx, 3, 2, '#f59e0b', 10, 1);
  });

  addCanvasTexture(scene, 'dw_bldg_emergency_relay_tripped', 16, 16, (ctx) => {
    px(ctx, 2, 2, '#1e1b4b', 12, 12);
    px(ctx, 3, 3, '#450a0a', 10, 10);
    px(ctx, 5, 5, '#f43f5e', 6, 6);
    px(ctx, 6, 8, '#fecdd3', 4, 2);
    px(ctx, 3, 2, '#ef4444', 10, 1);
  });

  // === PHASE 11: RESEARCH LABS, CIRCUIT LOGIC & ANCIENT CORE ===
  addCanvasTexture(scene, 'dw_bldg_research_station', 32, 32, (ctx) => {
    px(ctx, 2, 18, '#334155', 28, 14);
    px(ctx, 3, 19, '#1e3a5f', 26, 10);
    px(ctx, 1, 14, '#475569', 30, 5);
    px(ctx, 2, 15, '#64748b', 28, 2);
    // Monitor & oscilloscope
    px(ctx, 5, 4, '#0f172a', 12, 10);
    px(ctx, 6, 5, '#0284c7', 10, 8);
    px(ctx, 7, 8, '#7dd3fc', 8, 1);
    px(ctx, 8, 6, '#e0f2fe', 2, 4);
    px(ctx, 11, 7, '#38bdf8', 2, 3);
    // Sample flasks
    px(ctx, 21, 9, '#34d399', 4, 5);
    px(ctx, 22, 6, '#94a3b8', 2, 3);
    px(ctx, 26, 10, '#fbbf24', 3, 4);
    px(ctx, 2, 29, '#0ea5e9', 28, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_automated_lab', 32, 32, (ctx) => {
    px(ctx, 1, 10, '#1e1b4b', 30, 22);
    px(ctx, 3, 12, '#312e81', 26, 18);
    // Glass dome top
    px(ctx, 5, 4, '#4338ca', 22, 8);
    px(ctx, 7, 2, '#6366f1', 18, 4);
    px(ctx, 8, 5, '#a5b4fc', 16, 4);
    // Core centrifuge
    px(ctx, 11, 14, '#0f172a', 10, 12);
    px(ctx, 13, 16, '#818cf8', 6, 8);
    px(ctx, 14, 17, '#e0e7ff', 4, 2);
    // Side arms
    px(ctx, 4, 18, '#38bdf8', 5, 2);
    px(ctx, 23, 18, '#38bdf8', 5, 2);
    px(ctx, 3, 29, '#818cf8', 26, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_ancient_chamber', 48, 32, (ctx) => {
    px(ctx, 2, 12, '#042f2e', 44, 20);
    px(ctx, 4, 14, '#134e4a', 40, 16);
    // Precursor stepped monolith arch
    px(ctx, 6, 4, '#115e59', 36, 10);
    px(ctx, 12, 1, '#0f766e', 24, 5);
    // Glowing harmonic core
    px(ctx, 18, 9, '#0f172a', 12, 16);
    px(ctx, 20, 11, '#2dd4bf', 8, 12);
    px(ctx, 22, 13, '#ccfbf1', 4, 8);
    // Side glyphs
    px(ctx, 8, 17, '#5eead4', 4, 2);
    px(ctx, 8, 22, '#2dd4bf', 4, 2);
    px(ctx, 36, 17, '#5eead4', 4, 2);
    px(ctx, 36, 22, '#2dd4bf', 4, 2);
    px(ctx, 2, 30, '#5eead4', 44, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_circuit_relay', 16, 16, (ctx) => {
    px(ctx, 2, 2, '#0f172a', 12, 12);
    px(ctx, 3, 3, '#1e293b', 10, 10);
    px(ctx, 4, 4, '#06b6d4', 8, 2);
    px(ctx, 4, 8, '#22d3ee', 2, 4);
    px(ctx, 7, 7, '#a5f3fc', 2, 5);
    px(ctx, 10, 8, '#38bdf8', 2, 4);
    px(ctx, 1, 7, '#94a3b8', 2, 2);
    px(ctx, 13, 7, '#94a3b8', 2, 2);
  });

  addCanvasTexture(scene, 'dw_bldg_ancient_relay', 32, 32, (ctx) => {
    px(ctx, 3, 24, '#042f2e', 26, 8);
    px(ctx, 5, 20, '#115e59', 22, 6);
    // Pylons
    px(ctx, 5, 6, '#0f766e', 5, 16);
    px(ctx, 22, 6, '#0f766e', 5, 16);
    // Floating harmonic sphere
    px(ctx, 11, 5, '#0d9488', 10, 12);
    px(ctx, 13, 7, '#2dd4bf', 6, 8);
    px(ctx, 14, 9, '#ccfbf1', 4, 4);
    px(ctx, 4, 29, '#5eead4', 24, 2);
  });
}
