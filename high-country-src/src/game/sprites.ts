import Phaser from 'phaser';
import type { ResourceId, TerrainId } from './types';

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

function addCanvasTex(scene: Phaser.Scene, key: string, canvas: HTMLCanvasElement): void {
  if (scene.textures.exists(key)) return;
  scene.textures.addCanvas(key, canvas);
}

// Deterministic tiny speck hash for pixel texture grain
function speck(x: number, y: number, s: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

export function buildAllSprites(scene: Phaser.Scene): Record<ResourceId, string> {
  // 1. TERRAIN TILES (32x32, 4 subtle variants each where natural)
  const terrains: Array<{
    id: TerrainId;
    base: string;
    shades: string[];
    extra?: (ctx: CanvasRenderingContext2D, v: number) => void;
  }> = [
    {
      id: 'grass',
      base: '#4e6c44',
      shades: ['#46623d', '#58784c', '#415b38'],
      extra: (c, v) => {
        for (let i = 0; i < 6; i++) {
          const x = 3 + Math.floor(speck(i, 1, v) * 26);
          const y = 4 + Math.floor(speck(i, 2, v) * 24);
          px(c, x, y, 2, 1, '#3b5232');
          px(c, x, y - 2, 1, 2, '#678956');
        }
      },
    },
    {
      id: 'meadow_flower',
      base: '#547348',
      shades: ['#49663e', '#5d7e50'],
      extra: (c, v) => {
        const flowerCols = ['#d9b45a', '#e8e0cf', '#7b8fbf', '#c68a5e'];
        for (let i = 0; i < 4; i++) {
          const x = 4 + Math.floor(speck(i, 5, v) * 24);
          const y = 5 + Math.floor(speck(i, 6, v) * 22);
          px(c, x, y + 1, 1, 2, '#3d5833');
          px(c, x - 1, y, 3, 2, flowerCols[(i + v) % flowerCols.length]);
          px(c, x, y, 1, 1, '#f4ebd4');
        }
      },
    },
    {
      id: 'pine_floor',
      base: '#334d37',
      shades: ['#2c4330', '#3a573e', '#4f4634'],
      extra: (c, v) => {
        for (let i = 0; i < 7; i++) {
          const x = 2 + Math.floor(speck(i, 9, v) * 26);
          const y = 2 + Math.floor(speck(i, 10, v) * 26);
          px(c, x, y, 3, 1, i % 3 === 0 ? '#5c4b34' : '#263a29');
        }
      },
    },
    {
      id: 'dirt',
      base: '#796045',
      shades: ['#6b543b', '#876d50', '#5e4a35'],
      extra: (c, v) => {
        for (let i = 0; i < 5; i++) {
          const x = 3 + Math.floor(speck(i, 14, v) * 25);
          const y = 3 + Math.floor(speck(i, 15, v) * 25);
          px(c, x, y, 2, 2, '#8f7758');
        }
      },
    },
    {
      id: 'rocky',
      base: '#666963',
      shades: ['#5a5d58', '#737670', '#51544f'],
      extra: (c, v) => {
        for (let i = 0; i < 4; i++) {
          const x = 2 + Math.floor(speck(i, 18, v) * 22);
          const y = 3 + Math.floor(speck(i, 19, v) * 22);
          px(c, x, y, 4, 2, '#7d807a');
          px(c, x, y + 2, 4, 1, '#474a45');
        }
      },
    },
    {
      id: 'alpine_stone',
      base: '#7e8382',
      shades: ['#717676', '#8d9290', '#636867'],
      extra: (c, v) => {
        const x = 4 + Math.floor(speck(3, 21, v) * 18);
        const y = 4 + Math.floor(speck(4, 22, v) * 18);
        px(c, x, y, 6, 1, '#585d5c');
        px(c, x + 2, y + 1, 5, 1, '#9aa09f');
      },
    },
    {
      id: 'snow_stone',
      base: '#b8c1c2',
      shades: ['#9ea9ac', '#ccd4d5', '#879194'],
      extra: (c, v) => {
        for (let i = 0; i < 3; i++) {
          const x = 3 + Math.floor(speck(i, 24, v) * 22);
          const y = 3 + Math.floor(speck(i, 25, v) * 22);
          px(c, x, y, 5, 3, '#dde3e3');
        }
      },
    },
    {
      id: 'sand',
      base: '#b6a37c',
      shades: ['#a8946e', '#c5b38d', '#988662'],
    },
    {
      id: 'clay_shore',
      base: '#8c644d',
      shades: ['#7e5842', '#9b725a', '#6e4c39'],
    },
    {
      id: 'water_shallow',
      base: '#4c7e98',
      shades: ['#44728b', '#5a8ea9'],
      extra: (c, v) => {
        const shift = (v * 5) % 20;
        px(c, 4 + shift, 8, 8, 2, '#7db2cc');
        px(c, 2 + ((shift + 11) % 18), 20, 7, 1, '#8ec2da');
      },
    },
    {
      id: 'water_deep',
      base: '#2e5770',
      shades: ['#274c63', '#366480'],
      extra: (c, v) => {
        const shift = (v * 6) % 20;
        px(c, 3 + shift, 12, 9, 2, '#4a7f9c');
        px(c, 5 + ((shift + 9) % 16), 24, 6, 1, '#5d95b3');
      },
    },
    {
      id: 'cave_floor',
      base: '#3a3842',
      shades: ['#312f38', '#45434f', '#2b2931'],
      extra: (c, v) => {
        if (v === 1) {
          px(c, 8, 12, 4, 2, '#504c5c');
          px(c, 22, 22, 3, 2, '#544e61');
        } else if (v === 2) {
          px(c, 12, 18, 2, 2, '#625e78');
        }
      },
    },
    {
      id: 'cave_wall',
      base: '#1f1d24',
      shades: ['#16141a', '#292630', '#312c38'],
      extra: (c, v) => {
        px(c, 2, 2, 28, 10, '#2e2b36');
        px(c, 4, 4, 20, 4, '#3d3847');
        if (v === 0 || v === 3) {
          px(c, 10 + v * 2, 18, 3, 4, '#6aa8c2'); // faint mineral glint
        }
      },
    },
    {
      id: 'cave_water',
      base: '#24465c',
      shades: ['#1d394b', '#2e5975'],
      extra: (c, v) => {
        const shift = (v * 5) % 18;
        px(c, 4 + shift, 10, 8, 2, '#4e9bb5');
        px(c, 3 + ((shift + 10) % 16), 22, 6, 1, '#6ec4d9');
      },
    },
  ];

  for (const t of terrains) {
    for (let v = 0; v < 4; v++) {
      const { canvas, ctx } = makeCanvas(32, 32);
      px(ctx, 0, 0, 32, 32, t.base);
      for (let py = 0; py < 32; py += 2) {
        for (let pxx = 0; pxx < 32; pxx += 2) {
          const n = speck(pxx, py, v * 17 + t.id.length * 13);
          if (n > 0.72) {
            px(ctx, pxx, py, 2, 2, t.shades[Math.floor(n * t.shades.length * 3) % t.shades.length]);
          }
        }
      }
      if (t.extra) t.extra(ctx, v);
      addCanvasTex(scene, `tile_${t.id}_${v}`, canvas);
    }
  }

  // 2. PINE TREES (36x52 pixel art layered Idaho conifer + stump depleted state)
  for (let v = 0; v < 3; v++) {
    const { canvas, ctx } = makeCanvas(36, 52);
    const trunkCol = v === 1 ? '#573c26' : '#4a3320';
    const d1 = v === 2 ? '#1a3022' : '#1b3324';
    const d2 = v === 2 ? '#264631' : '#294c34';
    const d3 = v === 2 ? '#366041' : '#3a6646';
    const hi = v === 2 ? '#4d7a56' : '#538259';

    // Ground contact shadow
    px(ctx, 7, 44, 22, 6, 'rgba(0,0,0,0.28)');
    // Trunk
    px(ctx, 15, 36, 6, 11, trunkCol);
    px(ctx, 19, 36, 2, 11, '#332214');
    px(ctx, 16, 36, 2, 10, '#6e4d31');
    // Lower boughs
    px(ctx, 4, 30, 28, 8, d1);
    px(ctx, 6, 27, 24, 9, d2);
    px(ctx, 8, 25, 20, 6, d3);
    px(ctx, 10, 26, 7, 2, hi);
    px(ctx, 20, 28, 6, 2, hi);
    // Mid boughs
    px(ctx, 7, 20, 22, 7, d1);
    px(ctx, 9, 17, 18, 8, d2);
    px(ctx, 11, 15, 14, 6, d3);
    px(ctx, 12, 16, 6, 2, hi);
    // Upper crown
    px(ctx, 11, 10, 14, 7, d1);
    px(ctx, 13, 6, 10, 8, d2);
    px(ctx, 15, 3, 6, 6, d3);
    px(ctx, 16, 1, 4, 3, hi);
    px(ctx, 17, 0, 2, 2, '#69996d');
    // Natural jagged tips
    px(ctx, 3, 33, 3, 3, d1);
    px(ctx, 30, 32, 3, 3, d1);
    px(ctx, 6, 22, 2, 3, d1);
    px(ctx, 28, 21, 2, 3, d1);
    addCanvasTex(scene, `node_pine_tree_${v}`, canvas);
  }

  // Stump (depleted pine / resin stump)
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 8, 22, 16, 6, 'rgba(0,0,0,0.26)');
    px(ctx, 10, 17, 12, 8, '#5a3d26');
    px(ctx, 11, 14, 10, 4, '#a68255');
    px(ctx, 13, 15, 6, 2, '#c29e6c');
    px(ctx, 9, 22, 3, 3, '#4a311e');
    px(ctx, 20, 22, 3, 3, '#4a311e');
    addCanvasTex(scene, 'node_stump', canvas);

    // Pitch stump with glowing amber resin bead
    const { canvas: rc, ctx: rctx } = makeCanvas(32, 32);
    rctx.drawImage(canvas, 0, 0);
    px(rctx, 13, 14, 4, 3, '#d99838');
    px(rctx, 14, 13, 2, 2, '#f0bf65');
    px(rctx, 18, 17, 2, 3, '#c98229');
    addCanvasTex(scene, 'node_resin_stump', rc);
  }

  // Fallen dead pine timber
  {
    const { canvas, ctx } = makeCanvas(34, 32);
    px(ctx, 3, 20, 28, 6, 'rgba(0,0,0,0.24)');
    px(ctx, 4, 16, 24, 7, '#644830');
    px(ctx, 5, 14, 22, 3, '#826143');
    px(ctx, 26, 15, 4, 7, '#a88358');
    px(ctx, 11, 11, 2, 4, '#5a3e28');
    px(ctx, 17, 15, 4, 2, '#4f6e44'); // moss tuft
    addCanvasTex(scene, 'node_dead_pine', canvas);
  }

  // 3. BOULDERS & MINERAL DEPOSITS
  function makeBoulder(base: string, light: string, dark: string, vein?: string, veinHi?: string): HTMLCanvasElement {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 4, 22, 24, 6, 'rgba(0,0,0,0.26)');
    px(ctx, 6, 12, 20, 14, dark);
    px(ctx, 5, 15, 22, 9, base);
    px(ctx, 8, 9, 16, 12, base);
    px(ctx, 9, 10, 11, 5, light);
    px(ctx, 11, 8, 7, 3, light);
    px(ctx, 18, 17, 7, 6, dark);
    if (vein) {
      px(ctx, 9, 14, 4, 3, vein);
      px(ctx, 16, 12, 5, 3, vein);
      px(ctx, 13, 18, 5, 3, vein);
      if (veinHi) {
        px(ctx, 10, 14, 2, 1, veinHi);
        px(ctx, 17, 12, 2, 1, veinHi);
        px(ctx, 14, 18, 2, 1, veinHi);
      }
    }
    return canvas;
  }

  addCanvasTex(scene, 'node_stone_boulder', makeBoulder('#7d817b', '#a2a7a0', '#4f534e'));
  addCanvasTex(scene, 'node_copper_vein', makeBoulder('#6e716c', '#92968f', '#474944', '#bf6c3d', '#e8a26d'));
  addCanvasTex(scene, 'node_iron_vein', makeBoulder('#636769', '#858a8c', '#3c4042', '#4c5e6b', '#8aa3b5'));
  addCanvasTex(scene, 'node_silver_outcrop', makeBoulder('#6e7476', '#91979a', '#464b4e', '#c9d2d8', '#f2f6f8'));
  addCanvasTex(scene, 'node_quartz_cluster', makeBoulder('#6e7472', '#959b99', '#4a4f4d', '#d8e3e0', '#ffffff'));

  // Alpine crystal spire
  {
    const { canvas, ctx } = makeCanvas(32, 36);
    px(ctx, 7, 27, 18, 5, 'rgba(0,0,0,0.28)');
    px(ctx, 8, 21, 16, 8, '#555b5c');
    // Left shard
    px(ctx, 9, 13, 4, 11, '#5596ad');
    px(ctx, 10, 11, 2, 9, '#93d1e3');
    // Main center spire
    px(ctx, 13, 6, 6, 18, '#5fa5bd');
    px(ctx, 14, 3, 4, 17, '#a5e1f2');
    px(ctx, 15, 2, 2, 6, '#e9fbff');
    // Right shard
    px(ctx, 19, 15, 4, 9, '#4c8296');
    px(ctx, 20, 13, 2, 6, '#8ac6d9');
    addCanvasTex(scene, 'node_crystal_spire', canvas);
  }

  // Depleted rubble
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 7, 20, 6, 4, '#6e726c');
    px(ctx, 15, 22, 8, 4, '#5a5e58');
    px(ctx, 12, 18, 5, 3, '#888c86');
    px(ctx, 21, 19, 4, 3, '#6e726c');
    addCanvasTex(scene, 'node_rubble', canvas);
  }

  // Clay bank & Sand patch
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 4, 11, 24, 13, '#7b4f3a');
    px(ctx, 6, 9, 20, 12, '#9d6a4f');
    px(ctx, 9, 10, 10, 5, '#b98265');
    px(ctx, 14, 17, 9, 4, '#6d4431');
    addCanvasTex(scene, 'node_clay_bank', canvas);

    const { canvas: sc, ctx: sctx } = makeCanvas(32, 32);
    px(sctx, 4, 12, 24, 12, '#a89469');
    px(sctx, 6, 10, 20, 11, '#cbb98e');
    px(sctx, 10, 12, 9, 4, '#dfd0aa');
    addCanvasTex(scene, 'node_sand_patch', sc);
  }

  // 4. ORGANIC PLANTS (full & harvested states)
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 6, 22, 20, 5, 'rgba(0,0,0,0.22)');
    px(ctx, 7, 13, 18, 12, '#284a2d');
    px(ctx, 9, 10, 14, 11, '#3b6a3e');
    px(ctx, 11, 11, 8, 5, '#4f8551');
    // Huckleberries
    px(ctx, 10, 15, 3, 3, '#6c2d45');
    px(ctx, 11, 15, 1, 1, '#a85272');
    px(ctx, 18, 13, 3, 3, '#6c2d45');
    px(ctx, 19, 13, 1, 1, '#a85272');
    px(ctx, 15, 19, 3, 3, '#6c2d45');
    px(ctx, 16, 19, 1, 1, '#a85272');
    addCanvasTex(scene, 'node_berry_bush', canvas);

    const { canvas: bc, ctx: bctx } = makeCanvas(32, 32);
    px(bctx, 6, 22, 20, 5, 'rgba(0,0,0,0.18)');
    px(bctx, 7, 14, 18, 10, '#284a2d');
    px(bctx, 9, 12, 14, 9, '#3a623c');
    addCanvasTex(scene, 'node_berry_bush_empty', bc);
  }

  // Herbs
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 10, 16, 2, 10, '#446d3d');
    px(ctx, 16, 12, 2, 14, '#568549');
    px(ctx, 21, 17, 2, 9, '#446d3d');
    px(ctx, 8, 14, 5, 3, '#72a362');
    px(ctx, 14, 10, 6, 3, '#88b874');
    px(ctx, 19, 15, 5, 3, '#72a362');
    px(ctx, 15, 9, 3, 2, '#d8e3c1');
    addCanvasTex(scene, 'node_herb_patch', canvas);
  }

  // Wildflowers
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    const cols = ['#d9a94e', '#7c92c9', '#ede4ce'];
    const pos = [[9, 13], [16, 10], [22, 15], [13, 19]];
    pos.forEach(([x, y], i) => {
      px(ctx, x + 1, y + 3, 2, 7, '#3f6939');
      px(ctx, x - 1, y, 6, 4, cols[i % cols.length]);
      px(ctx, x + 1, y + 1, 2, 2, '#f5ecd7');
    });
    addCanvasTex(scene, 'node_flower_clump', canvas);
  }

  // River reeds (fiber)
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    for (let i = 0; i < 6; i++) {
      const x = 6 + i * 4;
      const h = 14 + (i % 2) * 5;
      px(ctx, x, 27 - h, 2, h, i % 2 === 0 ? '#7c8a47' : '#9aa15a');
      if (i % 2 === 1) px(ctx, x - 1, 27 - h - 2, 4, 4, '#6b4f32'); // cattail
    }
    addCanvasTex(scene, 'node_fiber_reeds', canvas);
  }

  // 5. LANDMARKS
  // Abandoned wooden cabin (96x76 -> 3x2+ tiles)
  {
    const { canvas, ctx } = makeCanvas(96, 80);
    // Ground shadow
    px(ctx, 6, 62, 86, 14, 'rgba(0,0,0,0.32)');
    // Porch deck
    px(ctx, 14, 58, 68, 12, '#694a30');
    px(ctx, 14, 60, 68, 2, '#7d5a3b');
    px(ctx, 14, 65, 68, 2, '#543a24');
    // Log walls
    px(ctx, 14, 34, 68, 26, '#6e4d31');
    for (let y = 36; y < 59; y += 5) {
      px(ctx, 12, y, 72, 2, '#523721');
      px(ctx, 14, y + 2, 68, 1, '#855f3d');
    }
    // Door
    px(ctx, 41, 41, 14, 19, '#3a2616');
    px(ctx, 43, 43, 10, 17, '#4f351e');
    px(ctx, 50, 50, 2, 2, '#c9a359');
    // Windows (soft amber dusty glass)
    px(ctx, 22, 43, 11, 10, '#2e2217');
    px(ctx, 24, 45, 7, 6, '#5f6f75');
    px(ctx, 27, 45, 1, 6, '#2e2217');
    px(ctx, 63, 43, 11, 10, '#2e2217');
    px(ctx, 65, 45, 7, 6, '#7a684a');
    px(ctx, 68, 45, 1, 6, '#2e2217');
    // Stone chimney
    px(ctx, 70, 8, 12, 28, '#6e726c');
    px(ctx, 72, 8, 4, 26, '#8b9089');
    px(ctx, 69, 6, 14, 3, '#4e524d');
    // Weathered shake roof
    px(ctx, 8, 26, 80, 12, '#3d332d');
    px(ctx, 12, 19, 72, 9, '#4c3f37');
    px(ctx, 18, 12, 60, 9, '#594a40');
    px(ctx, 14, 11, 68, 3, '#6d5c50');
    // Moss patches on roof
    px(ctx, 22, 21, 9, 4, '#445e3c');
    px(ctx, 52, 26, 11, 4, '#3d5736');
    px(ctx, 28, 16, 6, 3, '#4d6a44');
    addCanvasTex(scene, 'landmark_abandoned_cabin', canvas);
  }

  // Collapsed Mine Entrance (64x64)
  {
    const { canvas, ctx } = makeCanvas(64, 64);
    px(ctx, 4, 44, 56, 12, 'rgba(0,0,0,0.3)');
    px(ctx, 6, 12, 52, 38, '#5f635e');
    px(ctx, 10, 6, 44, 14, '#777c76');
    px(ctx, 14, 18, 36, 32, '#1b1d1b');
    // Heavy timber frame
    px(ctx, 14, 16, 36, 5, '#6e4e32');
    px(ctx, 14, 16, 6, 34, '#6e4e32');
    px(ctx, 44, 16, 6, 34, '#543b25');
    // Rubble mound
    px(ctx, 20, 42, 24, 10, '#6e726c');
    px(ctx, 24, 39, 10, 5, '#8c918b');
    px(ctx, 32, 43, 8, 5, '#bf6c3d'); // copper gleam
    // Mine rail stubs
    px(ctx, 25, 50, 2, 10, '#787e84');
    px(ctx, 37, 50, 2, 10, '#787e84');
    px(ctx, 22, 52, 20, 2, '#5e432a');
    px(ctx, 22, 57, 20, 2, '#5e432a');
    addCanvasTex(scene, 'landmark_old_mine', canvas);
  }

  // Sawtooth Cavern Entrance (64x64)
  {
    const { canvas, ctx } = makeCanvas(64, 64);
    px(ctx, 4, 48, 56, 10, 'rgba(0,0,0,0.34)');
    // Arching granite cliff
    px(ctx, 4, 14, 56, 40, '#4f4e57');
    px(ctx, 10, 6, 44, 14, '#63626e');
    px(ctx, 16, 4, 32, 6, '#767582');
    // Dark tunnel opening
    px(ctx, 16, 20, 32, 34, '#111017');
    px(ctx, 20, 16, 24, 6, '#1a1824');
    // Warm timber arch + glowing hanging lantern
    px(ctx, 14, 18, 5, 36, '#69472a');
    px(ctx, 45, 18, 5, 36, '#52361f');
    px(ctx, 14, 16, 36, 5, '#7a5433');
    px(ctx, 30, 21, 4, 4, '#2e241b');
    px(ctx, 30, 25, 4, 5, '#ffd773');
    px(ctx, 28, 24, 8, 7, 'rgba(255, 210, 110, 0.25)');
    // Glowing cyan crystal peek
    px(ctx, 21, 42, 4, 8, '#6fd0e8');
    px(ctx, 22, 40, 2, 3, '#b5f1ff');
    px(ctx, 40, 44, 4, 7, '#a58be3');
    addCanvasTex(scene, 'landmark_cave_entrance', canvas);
  }

  // Cave Exit Rope Ladder (32x40)
  {
    const { canvas, ctx } = makeCanvas(32, 40);
    // Shaft of soft daylight from above
    px(ctx, 8, 0, 16, 32, 'rgba(232, 244, 247, 0.16)');
    px(ctx, 10, 24, 12, 10, 'rgba(232, 244, 247, 0.20)');
    // Rope sides
    px(ctx, 10, 0, 2, 34, '#b88e58');
    px(ctx, 20, 0, 2, 34, '#b88e58');
    // Wooden rungs
    for (let ry = 4; ry <= 30; ry += 6) {
      px(ctx, 10, ry, 12, 2, '#d1a76f');
      px(ctx, 11, ry, 10, 1, '#e6c592');
    }
    // Base pebbles
    px(ctx, 6, 33, 20, 5, '#4c4959');
    addCanvasTex(scene, 'landmark_cave_exit', canvas);
  }

  // 6. WILDERNESS EXPLORER CHARACTER (24x32, 4 directions x 2 walk frames + gather swing)
  const dirs: Array<'down' | 'up' | 'left' | 'right'> = ['down', 'up', 'left', 'right'];
  for (const dir of dirs) {
    for (let f = 0; f < 3; f++) {
      // f=0 idle, f=1 walk step, f=2 gather swing
      const { canvas, ctx } = makeCanvas(24, 32);
      const bob = f === 1 ? -1 : 0;
      const step = f === 1 ? 2 : 0;

      // Shadow
      px(ctx, 5, 26, 14, 4, 'rgba(0,0,0,0.32)');
      // Boots
      px(ctx, 7, 24 + (dir === 'left' || dir === 'right' ? 0 : step * 0.5), 4, 4, '#3e2918');
      px(ctx, 13, 24 - (dir === 'left' || dir === 'right' ? 0 : step * 0.5), 4, 4, '#3e2918');
      // Pants (khaki-brown)
      px(ctx, 7, 19 + bob, 10, 6, '#594e3f');
      px(ctx, 11, 21 + bob, 2, 4, '#3f362b');
      // Backpack (visible especially from back & sides)
      if (dir === 'up') {
        px(ctx, 6, 11 + bob, 12, 10, '#8f6339');
        px(ctx, 7, 12 + bob, 10, 3, '#b58450');
        px(ctx, 8, 17 + bob, 8, 2, '#694726');
      } else if (dir === 'left') {
        px(ctx, 14, 12 + bob, 5, 8, '#8f6339');
        px(ctx, 15, 13 + bob, 3, 2, '#b58450');
      } else if (dir === 'right') {
        px(ctx, 5, 12 + bob, 5, 8, '#8f6339');
        px(ctx, 6, 13 + bob, 3, 2, '#b58450');
      }
      // Outdoor jacket (warm forest/ochre)
      px(ctx, 6, 12 + bob, 12, 8, '#3f6949');
      px(ctx, 8, 12 + bob, 8, 7, '#4f8058');
      if (dir === 'down') {
        px(ctx, 11, 13 + bob, 2, 7, '#d4a359'); // zipper / scarf accent
      }
      // Head
      px(ctx, 7, 5 + bob, 10, 7, '#d9b18c');
      if (dir === 'down') {
        px(ctx, 9, 8 + bob, 2, 2, '#241e18');
        px(ctx, 13, 8 + bob, 2, 2, '#241e18');
      } else if (dir === 'left') {
        px(ctx, 8, 8 + bob, 2, 2, '#241e18');
      } else if (dir === 'right') {
        px(ctx, 14, 8 + bob, 2, 2, '#241e18');
      }
      // Wide-brim ranger/explorer hat
      px(ctx, 4, 4 + bob, 16, 2, '#6e4e2e');
      px(ctx, 7, 1 + bob, 10, 4, '#87623d');
      px(ctx, 7, 3 + bob, 10, 1, '#c9974c'); // hat band

      // Gathering hatchet/pick swing on frame 2
      if (f === 2) {
        if (dir === 'left') {
          px(ctx, 1, 11, 5, 2, '#7d5634');
          px(ctx, 0, 8, 3, 5, '#cfd6d8');
        } else {
          px(ctx, 18, 11, 5, 2, '#7d5634');
          px(ctx, 21, 8, 3, 5, '#cfd6d8');
        }
      }
      addCanvasTex(scene, `player_${dir}_${f}`, canvas);
    }
  }

  // 7. AMBIENT WILDLIFE (Deer & Mountain Bird)
  {
    const { canvas, ctx } = makeCanvas(24, 20);
    px(ctx, 4, 15, 16, 3, 'rgba(0,0,0,0.22)');
    px(ctx, 6, 11, 2, 6, '#6e4b30');
    px(ctx, 14, 11, 2, 6, '#6e4b30');
    px(ctx, 5, 7, 12, 6, '#9c6e46');
    px(ctx, 7, 8, 7, 3, '#b58459');
    px(ctx, 16, 4, 4, 5, '#9c6e46');
    px(ctx, 19, 4, 3, 3, '#b58459');
    px(ctx, 17, 1, 1, 3, '#d4c3a3'); // antler
    px(ctx, 19, 2, 1, 2, '#d4c3a3');
    px(ctx, 4, 8, 2, 2, '#e8e0cf'); // white tail
    addCanvasTex(scene, 'wildlife_deer', canvas);

    const { canvas: bc, ctx: bctx } = makeCanvas(12, 8);
    px(bctx, 1, 2, 3, 2, '#cbd5d6');
    px(bctx, 4, 3, 4, 2, '#70848a');
    px(bctx, 8, 2, 3, 2, '#cbd5d6');
    addCanvasTex(scene, 'wildlife_bird_0', bc);

    const { canvas: bc2, ctx: bctx2 } = makeCanvas(12, 8);
    px(bctx2, 1, 5, 3, 2, '#cbd5d6');
    px(bctx2, 4, 3, 4, 2, '#70848a');
    px(bctx2, 8, 5, 3, 2, '#cbd5d6');
    addCanvasTex(scene, 'wildlife_bird_1', bc2);
  }

  // 8. CRISP 16x16 PIXEL ITEM ICONS (Data URLs reused across DOM & live Phaser textures on Conveyor Belts)
  const iconUrls = {} as Record<ResourceId, string>;
  const makeIcon = (id: ResourceId, draw: (c: CanvasRenderingContext2D) => void): string => {
    const { canvas, ctx } = makeCanvas(16, 16);
    draw(ctx);
    addCanvasTex(scene, `item_${id}`, canvas);
    return canvas.toDataURL('image/png');
  };

  iconUrls.wood = makeIcon('wood', (c) => {
    px(c, 2, 6, 12, 6, '#6e4a2d');
    px(c, 3, 5, 10, 2, '#996a43');
    px(c, 11, 6, 3, 6, '#c29c6a');
    px(c, 12, 8, 1, 2, '#785130');
  });
  iconUrls.fiber = makeIcon('fiber', (c) => {
    px(c, 4, 10, 8, 3, '#9aa15a');
    px(c, 3, 6, 2, 6, '#7c8a47');
    px(c, 7, 3, 2, 9, '#b5bd72');
    px(c, 11, 5, 2, 7, '#7c8a47');
  });
  iconUrls.resin = makeIcon('resin', (c) => {
    px(c, 6, 3, 4, 3, '#f0c164');
    px(c, 4, 6, 8, 6, '#c98229');
    px(c, 5, 6, 4, 4, '#ebad4b');
    px(c, 6, 12, 4, 2, '#9e621c');
  });
  iconUrls.stone = makeIcon('stone', (c) => {
    px(c, 3, 6, 10, 7, '#585c57');
    px(c, 4, 4, 8, 6, '#888d86');
    px(c, 5, 5, 4, 3, '#b2b7af');
  });
  iconUrls.clay = makeIcon('clay', (c) => {
    px(c, 3, 7, 10, 6, '#7a4d37');
    px(c, 4, 5, 8, 5, '#a87053');
    px(c, 5, 6, 4, 2, '#c48a6b');
  });
  iconUrls.sand = makeIcon('sand', (c) => {
    px(c, 2, 9, 12, 4, '#9c8963');
    px(c, 4, 6, 8, 5, '#c7b58d');
    px(c, 6, 4, 4, 4, '#e0d1ad');
  });
  iconUrls.copper = makeIcon('copper', (c) => {
    px(c, 3, 5, 10, 8, '#5a5d58');
    px(c, 5, 4, 6, 4, '#bf6c3d');
    px(c, 4, 7, 5, 4, '#d98952');
    px(c, 9, 8, 3, 3, '#528770');
  });
  iconUrls.iron = makeIcon('iron', (c) => {
    px(c, 3, 5, 10, 8, '#464a4d');
    px(c, 4, 4, 8, 6, '#6d757a');
    px(c, 5, 5, 5, 3, '#9aa6ad');
  });
  iconUrls.silver = makeIcon('silver', (c) => {
    px(c, 3, 5, 10, 8, '#6f797d');
    px(c, 4, 4, 8, 6, '#b7c3c9');
    px(c, 5, 5, 4, 3, '#eef4f7');
  });
  iconUrls.quartz = makeIcon('quartz', (c) => {
    px(c, 6, 2, 4, 11, '#b8c9c7');
    px(c, 7, 2, 2, 9, '#f2faf8');
    px(c, 3, 7, 3, 6, '#9cb0ae');
    px(c, 10, 8, 3, 5, '#9cb0ae');
  });
  iconUrls.crystal = makeIcon('crystal', (c) => {
    px(c, 6, 1, 4, 13, '#55a0ba');
    px(c, 7, 1, 2, 10, '#c0f0ff');
    px(c, 3, 7, 3, 6, '#3e7a91');
    px(c, 10, 6, 3, 7, '#75c4de');
  });
  iconUrls.gemstone = makeIcon('gemstone', (c) => {
    px(c, 5, 3, 6, 10, '#7d3455');
    px(c, 3, 6, 10, 4, '#a84772');
    px(c, 5, 5, 4, 3, '#df82aa');
    px(c, 6, 5, 2, 1, '#ffd9e8');
  });
  iconUrls.herbs = makeIcon('herbs', (c) => {
    px(c, 7, 5, 2, 9, '#487340');
    px(c, 4, 6, 4, 3, '#6da360');
    px(c, 9, 4, 4, 3, '#82b874');
    px(c, 5, 10, 3, 2, '#6da360');
  });
  iconUrls.berries = makeIcon('berries', (c) => {
    px(c, 5, 4, 6, 3, '#487340');
    px(c, 4, 7, 4, 4, '#7a2b46');
    px(c, 8, 7, 4, 4, '#943556');
    px(c, 6, 10, 4, 4, '#68223a');
    px(c, 5, 8, 1, 1, '#d67898');
    px(c, 9, 8, 1, 1, '#d67898');
  });
  iconUrls.flowers = makeIcon('flowers', (c) => {
    px(c, 7, 8, 2, 6, '#487340');
    px(c, 5, 3, 6, 6, '#d9a94e');
    px(c, 7, 5, 2, 2, '#f7efd7');
  });
  iconUrls.water = makeIcon('water', (c) => {
    px(c, 7, 2, 2, 3, '#8fd1ed');
    px(c, 5, 5, 6, 3, '#589fc2');
    px(c, 4, 8, 8, 4, '#3e7fa3');
    px(c, 5, 12, 6, 2, '#2d6382');
    px(c, 6, 6, 2, 2, '#c8eeff');
  });

  // Phase 2 processed material icons
  iconUrls.planks = makeIcon('planks', (c) => {
    px(c, 2, 4, 12, 4, '#b88852');
    px(c, 2, 4, 12, 1, '#d6ab74');
    px(c, 2, 8, 12, 1, '#78522d');
    px(c, 2, 9, 12, 4, '#a67846');
    px(c, 2, 9, 12, 1, '#c99b63');
    px(c, 4, 6, 2, 1, '#855a30');
    px(c, 10, 11, 2, 1, '#754e28');
  });
  iconUrls.rope = makeIcon('rope', (c) => {
    px(c, 4, 4, 8, 2, '#c9ba83');
    px(c, 3, 6, 2, 5, '#b0a06b');
    px(c, 11, 6, 2, 5, '#b0a06b');
    px(c, 4, 10, 8, 2, '#9e8e5c');
    px(c, 5, 7, 6, 2, '#d8c996');
    px(c, 6, 5, 2, 1, '#e8dbb0');
  });
  iconUrls.brick = makeIcon('brick', (c) => {
    px(c, 2, 5, 12, 7, '#854935');
    px(c, 2, 5, 12, 5, '#ab6249');
    px(c, 3, 5, 10, 2, '#c77c61');
    px(c, 7, 7, 2, 2, '#91503b');
  });
  iconUrls.charcoal = makeIcon('charcoal', (c) => {
    px(c, 3, 6, 10, 7, '#292927');
    px(c, 4, 4, 8, 6, '#3d3e3a');
    px(c, 5, 5, 4, 3, '#5c5e58');
    px(c, 10, 7, 2, 2, '#694732');
  });
  iconUrls.copper_ingot = makeIcon('copper_ingot', (c) => {
    px(c, 2, 7, 12, 5, '#964e26');
    px(c, 4, 5, 8, 4, '#d17b43');
    px(c, 5, 5, 6, 2, '#f0a771');
    px(c, 3, 7, 10, 2, '#bf6a35');
  });
  iconUrls.iron_ingot = makeIcon('iron_ingot', (c) => {
    px(c, 2, 7, 12, 5, '#4b5359');
    px(c, 4, 5, 8, 4, '#88949c');
    px(c, 5, 5, 6, 2, '#c4d0d6');
    px(c, 3, 7, 10, 2, '#6e7a82');
  });
  iconUrls.silver_ingot = makeIcon('silver_ingot', (c) => {
    px(c, 2, 7, 12, 5, '#7c888f');
    px(c, 4, 5, 8, 4, '#c9d4db');
    px(c, 5, 5, 6, 2, '#f5fbff');
    px(c, 3, 7, 10, 2, '#aebbc2');
  });
  iconUrls.glass = makeIcon('glass', (c) => {
    px(c, 3, 3, 10, 10, '#6a98a8');
    px(c, 4, 4, 8, 8, '#a7d6e3');
    px(c, 5, 5, 2, 6, '#e3f9ff');
    px(c, 7, 5, 2, 2, '#ffffff');
    px(c, 10, 9, 2, 2, '#86b9c9');
  });

  // Phase 3 automation component icons
  iconUrls.copper_wire = makeIcon('copper_wire', (c) => {
    px(c, 3, 4, 10, 2, '#6e4b30');
    px(c, 3, 11, 10, 2, '#6e4b30');
    px(c, 4, 6, 8, 5, '#c46a34');
    px(c, 5, 6, 6, 2, '#f0a268');
    px(c, 5, 9, 6, 1, '#e0894c');
  });
  iconUrls.iron_gear = makeIcon('iron_gear', (c) => {
    px(c, 6, 2, 4, 12, '#7d8890');
    px(c, 2, 6, 12, 4, '#7d8890');
    px(c, 4, 4, 8, 8, '#9aa6ad');
    px(c, 5, 4, 6, 2, '#d2dce0');
    px(c, 6, 6, 4, 4, '#242b2e');
  });
  iconUrls.circuit = makeIcon('circuit', (c) => {
    px(c, 2, 3, 12, 10, '#2c593d');
    px(c, 3, 4, 10, 8, '#3f7a55');
    px(c, 4, 5, 4, 3, '#e6b267');
    px(c, 9, 6, 3, 4, '#2b302e');
    px(c, 4, 9, 5, 1, '#9be0ad');
    px(c, 6, 8, 1, 2, '#9be0ad');
  });

  // Phase 4 alpine tech & provisions icons
  iconUrls.steel_ingot = makeIcon('steel_ingot', (c) => {
    px(c, 2, 7, 12, 5, '#475259');
    px(c, 3, 5, 10, 4, '#6d7c87');
    px(c, 4, 5, 8, 2, '#b2c2cc');
    px(c, 5, 8, 6, 1, '#8ea0ab');
  });
  iconUrls.battery = makeIcon('battery', (c) => {
    px(c, 6, 2, 4, 2, '#b5c2c9');
    px(c, 4, 4, 8, 10, '#3a4a54');
    px(c, 5, 5, 6, 8, '#4e91ad');
    px(c, 6, 6, 4, 2, '#9be1f7');
    px(c, 6, 9, 4, 3, '#2d5c73');
    px(c, 7, 6, 2, 5, '#e6f8ff');
  });
  iconUrls.processor = makeIcon('processor', (c) => {
    px(c, 2, 2, 12, 12, '#3d2c3e');
    px(c, 3, 3, 10, 10, '#6e4564');
    px(c, 5, 5, 6, 6, '#9bd0e8');
    px(c, 6, 6, 4, 4, '#243036');
    px(c, 7, 7, 2, 2, '#e6bc74');
    px(c, 1, 5, 2, 1, '#d98a54');
    px(c, 1, 9, 2, 1, '#d98a54');
    px(c, 13, 5, 2, 1, '#d98a54');
    px(c, 13, 9, 2, 1, '#d98a54');
  });
  iconUrls.field_tonic = makeIcon('field_tonic', (c) => {
    px(c, 6, 2, 4, 2, '#a37c52');
    px(c, 5, 4, 6, 2, '#d1e4eb');
    px(c, 4, 6, 8, 8, '#b8d7e3');
    px(c, 5, 8, 6, 5, '#b83c53');
    px(c, 6, 8, 4, 2, '#eb788d');
    px(c, 6, 11, 2, 1, '#ffccd5');
  });
  iconUrls.alpine_alloy = makeIcon('alpine_alloy', (c) => {
    px(c, 2, 7, 12, 6, '#394f5c');
    px(c, 3, 5, 10, 6, '#6594ab');
    px(c, 4, 4, 8, 4, '#9bd4eb');
    px(c, 5, 4, 5, 2, '#dff4fc');
    px(c, 10, 7, 2, 2, '#d4e9f5');
  });

  // 9. PHASE 2 BUILDING SPRITES
  // Campfire (2 animated frames, 32x32)
  for (let f = 0; f < 2; f++) {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 5, 19, 22, 9, 'rgba(0,0,0,0.28)');
    // Stone ring
    const stones = [[8, 17], [14, 15], [20, 17], [7, 22], [12, 24], [18, 24], [22, 22]];
    stones.forEach(([sx, sy]) => {
      px(ctx, sx, sy, 4, 3, '#6e736e');
      px(ctx, sx, sy, 3, 1, '#9ca19b');
    });
    // Crossed logs
    px(ctx, 10, 19, 12, 3, '#5c3c24');
    px(ctx, 11, 17, 10, 3, '#734c2e');
    // Flame
    px(ctx, 11, 12 + f, 10, 8 - f, '#d96926');
    px(ctx, 12, 9 - f, 8, 10 + f, '#f09a35');
    px(ctx, 14, 12 - f, 4, 6, '#f7df79');
    if (f === 1) {
      px(ctx, 18, 5, 2, 2, '#f7bc4d');
      px(ctx, 12, 6, 1, 2, '#f09a35');
    } else {
      px(ctx, 15, 6, 2, 2, '#f7df79');
    }
    addCanvasTex(scene, `bldg_campfire_${f}`, canvas);
  }

  // Workbench (32x36)
  {
    const { canvas, ctx } = makeCanvas(32, 36);
    px(ctx, 3, 27, 26, 6, 'rgba(0,0,0,0.28)');
    // Legs
    px(ctx, 5, 19, 4, 11, '#543923');
    px(ctx, 23, 19, 4, 11, '#47301d');
    // Lower shelf
    px(ctx, 7, 24, 18, 3, '#6e4c30');
    // Tabletop
    px(ctx, 2, 12, 28, 9, '#946a42');
    px(ctx, 2, 12, 28, 3, '#b88a58');
    px(ctx, 2, 19, 28, 2, '#69472b');
    // Blueprint paper
    px(ctx, 15, 13, 10, 6, '#d9d0b8');
    px(ctx, 16, 14, 8, 4, '#567896');
    px(ctx, 18, 15, 4, 1, '#e6eef5');
    // Small saw/hammer on bench
    px(ctx, 6, 13, 6, 2, '#5c3c24');
    px(ctx, 5, 12, 2, 4, '#c4cdd1');
    addCanvasTex(scene, 'bldg_workbench', canvas);
  }

  // Storage Crate (32x32)
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 4, 24, 24, 6, 'rgba(0,0,0,0.28)');
    px(ctx, 5, 11, 22, 17, '#6e492b');
    px(ctx, 5, 11, 22, 6, '#9e6f45');
    px(ctx, 5, 10, 22, 2, '#bd8b59');
    // Horizontal plank seams
    px(ctx, 5, 17, 22, 2, '#4a301b');
    px(ctx, 5, 22, 22, 1, '#543821');
    // Iron corner straps & clasp
    px(ctx, 5, 11, 3, 17, '#585f63');
    px(ctx, 24, 11, 3, 17, '#585f63');
    px(ctx, 14, 16, 4, 5, '#d4a359');
    px(ctx, 15, 17, 2, 2, '#523b18');
    addCanvasTex(scene, 'bldg_storage_crate', canvas);
  }

  // Stone Furnace (idle + 2 active glowing frames, 32x42)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(32, 42);
    px(ctx, 3, 33, 26, 6, 'rgba(0,0,0,0.32)');
    // Chimney
    px(ctx, 10, 2, 12, 14, '#5a5e59');
    px(ctx, 12, 2, 4, 13, '#7b8079');
    px(ctx, 9, 1, 14, 3, '#464a45');
    // Masonry dome body
    px(ctx, 4, 14, 24, 22, '#5d615c');
    px(ctx, 6, 12, 20, 22, '#737871');
    px(ctx, 7, 13, 12, 6, '#8f948c');
    // Brick seam accents
    px(ctx, 5, 20, 22, 1, '#474a45');
    px(ctx, 5, 27, 22, 1, '#474a45');
    px(ctx, 12, 14, 1, 6, '#474a45');
    // Arch firebox
    px(ctx, 10, 24, 12, 11, '#26211e');
    px(ctx, 11, 22, 10, 3, '#26211e');
    if (state > 0) {
      px(ctx, 11, 26, 10, 8, state === 1 ? '#c95322' : '#e06726');
      px(ctx, 12, 27, 8, 6, state === 1 ? '#f09a35' : '#f7ba48');
      px(ctx, 14, 29, 4, 4, '#fff09e');
      // Subtle warm glow on front rim
      px(ctx, 9, 34, 14, 2, 'rgba(240, 154, 53, 0.35)');
    } else {
      px(ctx, 12, 30, 8, 4, '#3d3935');
    }
    addCanvasTex(scene, state === 0 ? 'bldg_furnace_idle' : `bldg_furnace_on_${state - 1}`, canvas);
  }

  // Plank Path (walkable boardwalk, 32x32)
  {
    const { canvas, ctx } = makeCanvas(32, 32);
    px(ctx, 0, 0, 32, 32, 'rgba(42, 30, 19, 0.32)');
    for (let y = 2; y < 30; y += 7) {
      px(ctx, 1, y, 30, 6, y % 14 === 2 ? '#8f653d' : '#855d37');
      px(ctx, 1, y, 30, 1, '#b58759');
      px(ctx, 1, y + 5, 30, 1, '#5e4025');
      // tiny nail dots
      px(ctx, 4, y + 2, 1, 1, '#3d3b38');
      px(ctx, 27, y + 2, 1, 1, '#3d3b38');
    }
    addCanvasTex(scene, 'bldg_wood_path', canvas);
  }

  // Lantern Post (32x48)
  {
    const { canvas, ctx } = makeCanvas(32, 48);
    px(ctx, 9, 39, 14, 5, 'rgba(0,0,0,0.28)');
    // Warm glow halo
    px(ctx, 12, 8, 18, 18, 'rgba(247, 198, 94, 0.14)');
    // Post
    px(ctx, 13, 8, 5, 34, '#593d26');
    px(ctx, 14, 8, 2, 34, '#7d5738');
    // Cross arm
    px(ctx, 13, 8, 13, 3, '#593d26');
    px(ctx, 13, 8, 13, 1, '#855f3e');
    // Lantern housing + bright glass
    px(ctx, 21, 11, 2, 3, '#3c4042');
    px(ctx, 19, 14, 6, 8, '#3c4042');
    px(ctx, 20, 15, 4, 6, '#f7d170');
    px(ctx, 21, 16, 2, 3, '#fff7cc');
    px(ctx, 19, 22, 6, 2, '#2d3133');
    addCanvasTex(scene, 'bldg_lantern_post', canvas);
  }

  // Sawmill (2x1 = 64x44, 2 animated blade frames)
  for (let f = 0; f < 2; f++) {
    const { canvas, ctx } = makeCanvas(64, 44);
    px(ctx, 3, 35, 58, 7, 'rgba(0,0,0,0.3)');
    // Timber deck base
    px(ctx, 4, 20, 56, 18, '#69472b');
    px(ctx, 4, 18, 56, 6, '#9c7046');
    px(ctx, 4, 18, 56, 2, '#bf8f5e');
    // Copper drive box
    px(ctx, 8, 10, 16, 16, '#875132');
    px(ctx, 9, 11, 14, 6, '#b86c3e');
    px(ctx, 11, 14, 4, 4, f === 0 ? '#d9a35f' : '#855432');
    // Raw log feeding left to right
    px(ctx, 22, 19, 20, 6, '#5c3c24');
    px(ctx, 22, 19, 20, 2, '#7d5536');
    // Spinning steel saw blade
    px(ctx, 31, 6, 8, 18, '#8d99a1');
    px(ctx, 32, 7, 6, 16, '#c8d4db');
    px(ctx, 34, 13, 2, 4, '#474f54');
    if (f === 0) {
      px(ctx, 30, 10, 2, 2, '#eef5f7');
      px(ctx, 38, 18, 2, 2, '#eef5f7');
    } else {
      px(ctx, 30, 18, 2, 2, '#eef5f7');
      px(ctx, 38, 10, 2, 2, '#eef5f7');
    }
    // Stacked output planks
    px(ctx, 45, 21, 13, 3, '#c49660');
    px(ctx, 46, 17, 12, 3, '#d6ab74');
    px(ctx, 45, 25, 13, 3, '#a67846');
    addCanvasTex(scene, `bldg_sawmill_${f}`, canvas);
  }

  // 10. PHASE 3 AUTOMATION & POWER SPRITES
  // Conveyor belts (4 dirs x 4 scrolling frames, 32x32)
  const beltDirs: Array<'up' | 'right' | 'down' | 'left'> = ['up', 'right', 'down', 'left'];
  for (const dir of beltDirs) {
    for (let f = 0; f < 4; f++) {
      const { canvas, ctx } = makeCanvas(32, 32);
      const off = f * 2;
      if (dir === 'right' || dir === 'left') {
        const s = dir === 'right' ? off : (8 - off) % 8;
        // Side rails
        px(ctx, 0, 3, 32, 3, '#5c4128');
        px(ctx, 0, 26, 32, 3, '#5c4128');
        px(ctx, 0, 3, 32, 1, '#8c6540');
        px(ctx, 0, 28, 32, 1, '#3b2919');
        // Dark canvas track
        px(ctx, 0, 6, 32, 20, '#363b38');
        // Moving slats
        for (let x = s - 8; x < 34; x += 8) {
          px(ctx, x, 7, 3, 18, '#535954');
          px(ctx, x + 1, 7, 1, 18, '#6a706b');
        }
        // Subtle directional chevron
        const ax = dir === 'right' ? 13 : 17;
        const step = dir === 'right' ? 1 : -1;
        px(ctx, ax, 11, 2, 2, '#d4a359');
        px(ctx, ax + step * 2, 13, 2, 2, '#d4a359');
        px(ctx, ax + step * 4, 15, 2, 2, '#e6bc74');
        px(ctx, ax + step * 2, 17, 2, 2, '#d4a359');
        px(ctx, ax, 19, 2, 2, '#d4a359');
      } else {
        const s = dir === 'down' ? off : (8 - off) % 8;
        px(ctx, 3, 0, 3, 32, '#5c4128');
        px(ctx, 26, 0, 3, 32, '#5c4128');
        px(ctx, 3, 0, 1, 32, '#8c6540');
        px(ctx, 28, 0, 1, 32, '#3b2919');
        px(ctx, 6, 0, 20, 32, '#363b38');
        for (let y = s - 8; y < 34; y += 8) {
          px(ctx, 7, y, 18, 3, '#535954');
          px(ctx, 7, y + 1, 18, 1, '#6a706b');
        }
        const ay = dir === 'down' ? 13 : 17;
        const step = dir === 'down' ? 1 : -1;
        px(ctx, 11, ay, 2, 2, '#d4a359');
        px(ctx, 13, ay + step * 2, 2, 2, '#d4a359');
        px(ctx, 15, ay + step * 4, 2, 2, '#e6bc74');
        px(ctx, 17, ay + step * 2, 2, 2, '#d4a359');
        px(ctx, 19, ay, 2, 2, '#d4a359');
      }
      addCanvasTex(scene, `bldg_conveyor_${dir}_${f}`, canvas);
    }
  }

  // Auto Loader / Inserter (4 dirs x 2 arm positions, 32x32)
  for (const dir of beltDirs) {
    for (let f = 0; f < 2; f++) {
      const { canvas, ctx } = makeCanvas(32, 32);
      px(ctx, 7, 22, 18, 6, 'rgba(0,0,0,0.28)');
      // Base pedestal
      px(ctx, 8, 14, 16, 12, '#4f5659');
      px(ctx, 9, 13, 14, 5, '#768085');
      // Copper turret hub
      px(ctx, 11, 10, 10, 8, '#a65c32');
      px(ctx, 12, 9, 8, 4, '#d98a54');
      // Directional arm reach
      const fwd = f === 0 ? -7 : 7;
      const dx = dir === 'right' ? fwd : dir === 'left' ? -fwd : 0;
      const dy = dir === 'down' ? fwd : dir === 'up' ? -fwd : 0;
      const hx = 14 + dx;
      const hy = 11 + dy;
      px(ctx, Math.min(14, hx) + 1, Math.min(11, hy) + 1, Math.abs(dx) + 3, Math.abs(dy) + 3, '#c9d4db');
      px(ctx, hx, hy, 5, 5, '#e6bc74');
      px(ctx, hx + 1, hy + 1, 3, 3, '#543b18');
      // Tiny front direction dot
      const fx = dir === 'right' ? 25 : dir === 'left' ? 5 : 15;
      const fy = dir === 'down' ? 24 : dir === 'up' ? 4 : 15;
      px(ctx, fx, fy, 3, 3, '#9be0ad');
      addCanvasTex(scene, `bldg_inserter_${dir}_${f}`, canvas);
    }
  }

  // Auto Miner (32x42, 2 drill frames)
  for (let f = 0; f < 2; f++) {
    const { canvas, ctx } = makeCanvas(32, 42);
    px(ctx, 3, 33, 26, 7, 'rgba(0,0,0,0.32)');
    // Iron tripod frame
    px(ctx, 4, 14, 5, 22, '#545c61');
    px(ctx, 23, 14, 5, 22, '#474f54');
    px(ctx, 6, 10, 20, 8, '#6e777d');
    px(ctx, 8, 9, 16, 4, '#9aa6ad');
    // Copper motor housing
    px(ctx, 10, 4, 12, 9, '#a65c32');
    px(ctx, 11, 3, 10, 4, '#db8c56');
    // Animated drill auger
    const drop = f === 1 ? 3 : 0;
    px(ctx, 13, 17 + drop, 6, 12, '#8b979e');
    px(ctx, 14, 17 + drop, 2, 11, '#dbe4e8');
    px(ctx, 13, 20 + drop, 6, 2, '#434a4f');
    px(ctx, 13, 24 + drop, 6, 2, '#434a4f');
    px(ctx, 15, 28 + drop, 2, 5, '#cfd8dd');
    // Status lamp
    px(ctx, 19, 11, 3, 2, f === 0 ? '#7bc988' : '#e6bc74');
    addCanvasTex(scene, `bldg_auto_miner_${f}`, canvas);
  }

  // Auto Harvester (32x38, 2 shear frames)
  for (let f = 0; f < 2; f++) {
    const { canvas, ctx } = makeCanvas(32, 38);
    px(ctx, 4, 29, 24, 6, 'rgba(0,0,0,0.28)');
    // Timber body
    px(ctx, 6, 16, 20, 16, '#755336');
    px(ctx, 7, 14, 18, 5, '#a1764c');
    // Copper gear casing
    px(ctx, 11, 9, 10, 8, '#b56a3e');
    px(ctx, 13, 11, 6, 4, '#ebad78');
    // Moving harvester arm
    const shift = f === 0 ? -3 : 3;
    px(ctx, 14 + shift, 4, 4, 10, '#cfd8dd');
    px(ctx, 12 + shift, 2, 8, 3, '#8c99a1');
    // Leaf hopper tray
    px(ctx, 8, 23, 16, 4, '#3e6b4f');
    px(ctx, 10, 22, 12, 2, '#629c72');
    addCanvasTex(scene, `bldg_auto_harvester_${f}`, canvas);
  }

  // Waterwheel (32x40, 3 rotating paddle frames)
  for (let f = 0; f < 3; f++) {
    const { canvas, ctx } = makeCanvas(32, 40);
    px(ctx, 4, 31, 24, 6, 'rgba(0,0,0,0.26)');
    // Stone pier posts
    px(ctx, 4, 16, 6, 19, '#666b66');
    px(ctx, 22, 16, 6, 19, '#575c57');
    // Wheel frame
    px(ctx, 9, 6, 14, 26, '#5c3f26');
    px(ctx, 11, 8, 10, 22, '#7d5636');
    // Copper axle
    px(ctx, 6, 18, 20, 4, '#b86c3e');
    px(ctx, 13, 16, 6, 8, '#d9985f');
    // Animated paddles
    const py = f * 3;
    px(ctx, 8, 9 + py, 16, 2, '#a87d50');
    px(ctx, 8, 20 + ((py + 4) % 9), 16, 2, '#a87d50');
    // Snowmelt splash foam at base
    px(ctx, 6 + f * 2, 33, 6, 3, '#9bd3ed');
    px(ctx, 18 - f, 32, 7, 3, '#d6f2ff');
    addCanvasTex(scene, `bldg_water_wheel_${f}`, canvas);
  }

  // Solar Array (32x34)
  {
    const { canvas, ctx } = makeCanvas(32, 34);
    px(ctx, 4, 25, 24, 6, 'rgba(0,0,0,0.26)');
    // Iron stand
    px(ctx, 13, 18, 6, 12, '#4d5459');
    px(ctx, 9, 27, 14, 3, '#687178');
    // Angled blue-slate glass panel
    px(ctx, 2, 5, 28, 16, '#39464f');
    px(ctx, 4, 7, 24, 12, '#284c66');
    px(ctx, 5, 8, 10, 4, '#4780a8');
    px(ctx, 16, 8, 11, 4, '#3a6c8f');
    px(ctx, 5, 13, 10, 5, '#3a6c8f');
    px(ctx, 16, 13, 11, 5, '#2f5978');
    // Sunlit glare line
    px(ctx, 6, 8, 4, 2, '#b0e2fa');
    // Copper frame corner rivets
    px(ctx, 3, 6, 2, 2, '#d98a54');
    px(ctx, 27, 6, 2, 2, '#d98a54');
    addCanvasTex(scene, 'bldg_solar_panel', canvas);
  }

  // Steam Generator (32x44, idle + 2 active frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(32, 44);
    px(ctx, 2, 35, 28, 6, 'rgba(0,0,0,0.32)');
    // Exhaust pipe
    px(ctx, 20, 2, 7, 15, '#464d52');
    px(ctx, 21, 2, 2, 14, '#707980');
    px(ctx, 19, 1, 9, 3, '#33383b');
    // Brick base + boiler drum
    px(ctx, 3, 24, 26, 14, '#874c39');
    px(ctx, 4, 24, 24, 4, '#a6624a');
    px(ctx, 4, 12, 24, 14, '#50595e');
    px(ctx, 6, 11, 20, 6, '#7a878f');
    // Copper flywheel / valve
    px(ctx, 6, 15, 6, 8, '#c97c46');
    px(ctx, 8, 17, 2, 4, state === 2 ? '#ffe099' : '#6e4022');
    // Firebox glow
    px(ctx, 13, 28, 10, 8, '#26211e');
    if (state > 0) {
      px(ctx, 14, 29, 8, 6, state === 1 ? '#d96926' : '#f09a35');
      px(ctx, 15, 31, 6, 3, '#ffe896');
    }
    addCanvasTex(scene, state === 0 ? 'bldg_generator_idle' : `bldg_generator_on_${state - 1}`, canvas);
  }

  // 10. PHASE 4 ADVANCED AUTOMATION, LOGISTICS & RIDGE POWER SPRITES
  // Express Belt (4 dirs x 4 frames, brushed steel rails + bright amber chevrons)
  for (const dir of beltDirs) {
    for (let f = 0; f < 4; f++) {
      const { canvas, ctx } = makeCanvas(32, 32);
      const off = f * 2;
      if (dir === 'right' || dir === 'left') {
        const s = dir === 'right' ? off : (8 - off) % 8;
        px(ctx, 0, 3, 32, 3, '#546169');
        px(ctx, 0, 26, 32, 3, '#546169');
        px(ctx, 0, 3, 32, 1, '#9fb0ba');
        px(ctx, 0, 28, 32, 1, '#2b3338');
        px(ctx, 0, 6, 32, 20, '#2a3338');
        for (let x = s - 8; x < 34; x += 8) {
          px(ctx, x, 7, 3, 18, '#4a5a63');
          px(ctx, x + 1, 7, 1, 18, '#7d98a6');
        }
        const step = dir === 'right' ? 1 : -1;
        const ax1 = dir === 'right' ? 9 : 21;
        const ax2 = dir === 'right' ? 17 : 13;
        [ax1, ax2].forEach((ax) => {
          px(ctx, ax, 11, 2, 2, '#7cd1f0');
          px(ctx, ax + step * 2, 13, 2, 2, '#e6bc74');
          px(ctx, ax + step * 4, 15, 2, 2, '#fff0b8');
          px(ctx, ax + step * 2, 17, 2, 2, '#e6bc74');
          px(ctx, ax, 19, 2, 2, '#7cd1f0');
        });
      } else {
        const s = dir === 'down' ? off : (8 - off) % 8;
        px(ctx, 3, 0, 3, 32, '#546169');
        px(ctx, 26, 0, 3, 32, '#546169');
        px(ctx, 3, 0, 1, 32, '#9fb0ba');
        px(ctx, 28, 0, 1, 32, '#2b3338');
        px(ctx, 6, 0, 20, 32, '#2a3338');
        for (let y = s - 8; y < 34; y += 8) {
          px(ctx, 7, y, 18, 3, '#4a5a63');
          px(ctx, 7, y + 1, 18, 1, '#7d98a6');
        }
        const step = dir === 'down' ? 1 : -1;
        const ay1 = dir === 'down' ? 9 : 21;
        const ay2 = dir === 'down' ? 17 : 13;
        [ay1, ay2].forEach((ay) => {
          px(ctx, 11, ay, 2, 2, '#7cd1f0');
          px(ctx, 13, ay + step * 2, 2, 2, '#e6bc74');
          px(ctx, 15, ay + step * 4, 2, 2, '#fff0b8');
          px(ctx, 17, ay + step * 2, 2, 2, '#e6bc74');
          px(ctx, 19, ay, 2, 2, '#7cd1f0');
        });
      }
      addCanvasTex(scene, `bldg_fast_conveyor_${dir}_${f}`, canvas);
    }
  }

  // Electric Furnace (32x42, idle + 2 induction glow frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(32, 42);
    px(ctx, 3, 33, 26, 7, 'rgba(0,0,0,0.34)');
    // Steel body
    px(ctx, 4, 12, 24, 24, '#4d5861');
    px(ctx, 5, 10, 22, 5, '#8999a3');
    px(ctx, 7, 7, 18, 4, '#606d75');
    // Induction top coil vents
    px(ctx, 8, 15, 16, 3, state > 0 ? '#68b8db' : '#313a40');
    px(ctx, 9, 16, 14, 1, state === 2 ? '#d6f5ff' : state === 1 ? '#8fdcff' : '#404b52');
    // Furnace window
    px(ctx, 9, 21, 14, 10, '#20262b');
    if (state > 0) {
      px(ctx, 10, 22, 12, 8, state === 1 ? '#2e6f99' : '#e6a049');
      px(ctx, 12, 24, 8, 5, state === 1 ? '#79d0f2' : '#ffe896');
    }
    // Copper side busbars
    px(ctx, 2, 18, 3, 12, '#b86c3e');
    px(ctx, 27, 18, 3, 12, '#b86c3e');
    addCanvasTex(scene, state === 0 ? 'bldg_electric_furnace_idle' : `bldg_electric_furnace_on_${state - 1}`, canvas);
  }

  // Auto Assembler (64x44, 2-tile wide, idle + 2 active press frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(64, 44);
    px(ctx, 4, 34, 56, 8, 'rgba(0,0,0,0.34)');
    // Heavy steel foundation
    px(ctx, 4, 22, 56, 16, '#485259');
    px(ctx, 6, 18, 52, 8, '#6e7c85');
    px(ctx, 6, 16, 52, 3, '#9cb0bd');
    // Twin gantry arches
    px(ctx, 8, 4, 8, 22, '#53616b');
    px(ctx, 48, 4, 8, 22, '#53616b');
    px(ctx, 8, 4, 48, 5, '#7e909c');
    px(ctx, 10, 4, 44, 2, '#bdd0db');
    // Work bay deck
    px(ctx, 18, 20, 28, 12, '#283036');
    px(ctx, 20, 24, 24, 4, state > 0 ? '#3f7a55' : '#3a4247');
    // Animated stamping head
    const drop = state === 2 ? 5 : state === 1 ? 2 : 0;
    px(ctx, 26, 9 + drop, 12, 8, '#b86c3e');
    px(ctx, 28, 11 + drop, 8, 4, '#ebad78');
    // Control screen & status lamp
    px(ctx, 9, 13, 6, 4, state > 0 ? '#79d0f2' : '#30404a');
    px(ctx, 50, 12, 4, 3, state === 2 ? '#e6bc74' : state === 1 ? '#7bc988' : '#58646b');
    // Gear wheel accents
    px(ctx, 18, 10, 5, 5, '#c9d4db');
    px(ctx, 41, 10, 5, 5, '#c9d4db');
    addCanvasTex(scene, state === 0 ? 'bldg_assembler_idle' : `bldg_assembler_on_${state - 1}`, canvas);
  }

  // Supply Silo (32x46)
  {
    const { canvas, ctx } = makeCanvas(32, 46);
    px(ctx, 3, 37, 26, 7, 'rgba(0,0,0,0.34)');
    // Domed steel roof
    px(ctx, 6, 6, 20, 6, '#6e7c85');
    px(ctx, 8, 3, 16, 4, '#9eb0ba');
    px(ctx, 12, 1, 8, 3, '#c8d7e0');
    // Tall reinforced cedar-and-steel cylinder
    px(ctx, 4, 11, 24, 29, '#7a583a');
    px(ctx, 5, 11, 5, 29, '#99704c');
    px(ctx, 23, 11, 5, 29, '#573d26');
    // Steel tension bands
    px(ctx, 3, 13, 26, 3, '#546169');
    px(ctx, 3, 23, 26, 3, '#546169');
    px(ctx, 3, 33, 26, 3, '#546169');
    // Loading hatch door
    px(ctx, 11, 27, 10, 13, '#3b4347');
    px(ctx, 13, 29, 6, 9, '#5e6b73');
    px(ctx, 18, 33, 1, 2, '#e6bc74');
    addCanvasTex(scene, 'bldg_silo', canvas);
  }

  // Radio Beacon (32x56, idle + 2 strobe pulse frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(32, 56);
    px(ctx, 5, 47, 22, 7, 'rgba(0,0,0,0.30)');
    // Concrete footing
    px(ctx, 7, 41, 18, 9, '#6a706e');
    px(ctx, 8, 40, 16, 3, '#9ba3a0');
    // Lattice steel mast
    px(ctx, 10, 19, 3, 23, '#72808a');
    px(ctx, 19, 19, 3, 23, '#546069');
    px(ctx, 12, 10, 8, 32, 'rgba(130,148,160,0.45)');
    for (let y = 14; y <= 38; y += 6) {
      px(ctx, 11, y, 10, 2, '#9cb0bd');
    }
    // Cross dish / antenna bars
    px(ctx, 7, 16, 18, 2, '#c8d7e0');
    px(ctx, 15, 4, 2, 14, '#dde8ed');
    // Pulsing amber beacon strobe
    if (state === 2) {
      px(ctx, 10, 1, 12, 8, 'rgba(240, 174, 72, 0.35)');
      px(ctx, 13, 2, 6, 6, '#f2c977');
      px(ctx, 14, 3, 4, 4, '#fff8d1');
    } else if (state === 1) {
      px(ctx, 12, 2, 8, 6, 'rgba(212, 163, 89, 0.45)');
      px(ctx, 14, 3, 4, 4, '#e6bc74');
    } else {
      px(ctx, 14, 3, 4, 4, '#6e4c2a');
    }
    // Blue telemetry panel at base
    px(ctx, 13, 43, 6, 4, state > 0 ? '#79d0f2' : '#31444f');
    addCanvasTex(scene, state === 0 ? 'bldg_beacon_idle' : `bldg_beacon_on_${state - 1}`, canvas);
  }

  // Wind Turbine (32x58, 3 spinning rotor frames)
  for (let f = 0; f < 3; f++) {
    const { canvas, ctx } = makeCanvas(32, 58);
    px(ctx, 7, 49, 18, 6, 'rgba(0,0,0,0.28)');
    // Base & tapering tower mast
    px(ctx, 10, 46, 12, 5, '#6b7578');
    px(ctx, 13, 18, 6, 30, '#cbd6db');
    px(ctx, 14, 18, 2, 30, '#ecf3f5');
    px(ctx, 17, 18, 2, 30, '#96a5ad');
    // Rotor hub
    px(ctx, 13, 15, 6, 6, '#505c63');
    px(ctx, 14, 16, 4, 4, '#e6bc74');
    // 3 spinning blades (rotated across 3 crisp silhouettes)
    const cx = 16;
    const cy = 18;
    const angles = [f * ((Math.PI * 2) / 9), f * ((Math.PI * 2) / 9) + (Math.PI * 2) / 3, f * ((Math.PI * 2) / 9) + (Math.PI * 4) / 3];
    for (const a of angles) {
      for (let r = 3; r <= 14; r += 1) {
        const bx = Math.round(cx + Math.cos(a) * r);
        const by = Math.round(cy + Math.sin(a) * r);
        px(ctx, bx - 1, by - 1, 2, 2, r > 11 ? '#d4a359' : '#f0f5f7');
      }
    }
    addCanvasTex(scene, `bldg_wind_turbine_${f}`, canvas);
  }

  // Deep Quarry (64x68, 2x2 tiles, idle + 2 active drilling frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(64, 68);
    px(ctx, 4, 56, 56, 10, 'rgba(0,0,0,0.34)');
    // Timber & stone retaining deck
    px(ctx, 4, 34, 56, 26, '#595e5b');
    px(ctx, 6, 36, 52, 22, '#737874');
    // Dark quarry pit opening
    px(ctx, 14, 40, 36, 14, '#1b1d1c');
    px(ctx, 16, 42, 32, 10, '#2a2d2c');
    px(ctx, 18, 48, 28, 4, '#3e4240');
    // Corner steel derrick legs
    px(ctx, 8, 12, 5, 46, '#48565e');
    px(ctx, 51, 12, 5, 46, '#48565e');
    px(ctx, 9, 12, 2, 46, '#7b8e99');
    px(ctx, 52, 12, 2, 46, '#7b8e99');
    // Cross-bracing
    px(ctx, 8, 10, 48, 6, '#586973');
    px(ctx, 8, 10, 48, 2, '#8fd0eb');
    px(ctx, 12, 24, 40, 3, '#4e5d66');
    // Top motor housing
    px(ctx, 20, 4, 24, 10, '#3a464d');
    px(ctx, 22, 5, 20, 6, '#5a6e78');
    px(ctx, 28, 6, 8, 4, state === 0 ? '#31444f' : state === 1 ? '#79d0f2' : '#f2c977');
    // Drilling shaft & rotary bit
    const dy = state === 2 ? 4 : state === 1 ? 1 : 0;
    px(ctx, 29, 14, 6, 30 + dy, '#9ab0bd');
    px(ctx, 30, 14, 2, 30 + dy, '#e4eff5');
    px(ctx, 25, 42 + dy, 14, 5, '#6b7882');
    px(ctx, 27, 47 + dy, 10, 4, '#9bd0e8');
    if (state > 0) {
      // Mineral sparks / dust chips
      px(ctx, state === 1 ? 20 : 40, 45, 3, 2, '#f2c977');
      px(ctx, state === 1 ? 42 : 22, 47, 2, 2, '#9bd4eb');
    }
    // Side ore hopper chute
    px(ctx, 48, 38, 12, 12, '#69533d');
    px(ctx, 50, 40, 8, 6, '#8f623d');
    px(ctx, 52, 42, 4, 3, '#a8afb5');
    addCanvasTex(scene, state === 0 ? 'bldg_quarry_idle' : `bldg_quarry_on_${state - 1}`, canvas);
  }

  // Capacitor Bank (32x42, 4 charge-level frames)
  for (let lvl = 0; lvl < 4; lvl++) {
    const { canvas, ctx } = makeCanvas(32, 42);
    px(ctx, 4, 33, 24, 7, 'rgba(0,0,0,0.30)');
    // Heavy base casing
    px(ctx, 5, 10, 22, 26, '#36434a');
    px(ctx, 6, 11, 20, 24, '#4e5f69');
    px(ctx, 7, 11, 18, 3, '#8da4b0');
    // Copper terminal caps
    px(ctx, 9, 6, 4, 5, '#bf7348');
    px(ctx, 19, 6, 4, 5, '#bf7348');
    px(ctx, 10, 5, 2, 2, '#e6b27e');
    px(ctx, 20, 5, 2, 2, '#e6b27e');
    // Charge bar window
    px(ctx, 10, 16, 12, 15, '#192226');
    for (let bar = 0; bar < 3; bar++) {
      const lit = lvl > bar;
      const col = lvl === 3 ? '#7be69c' : '#6cc9e8';
      px(ctx, 12, 27 - bar * 4, 8, 3, lit ? col : '#263338');
    }
    addCanvasTex(scene, `bldg_battery_bank_${lvl}`, canvas);
  }

  // Summit Relay (64x82, 2x2 monumental tower, idle + 2 active frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(64, 82);
    px(ctx, 4, 68, 56, 11, 'rgba(0,0,0,0.36)');
    // Concrete & alloy deck
    px(ctx, 6, 52, 52, 20, '#5a6366');
    px(ctx, 8, 54, 48, 16, '#7a878c');
    px(ctx, 10, 54, 44, 3, '#c9dae0');
    // Main control shed
    px(ctx, 12, 42, 40, 16, '#394852');
    px(ctx, 14, 44, 36, 12, '#4d616e');
    // Glowing console windows
    px(ctx, 18, 47, 10, 5, state > 0 ? '#79d0f2' : '#222d33');
    px(ctx, 36, 47, 10, 5, state > 0 ? '#f2c977' : '#222d33');
    // Tall steel lattice spire
    px(ctx, 22, 16, 4, 30, '#96aab5');
    px(ctx, 38, 16, 4, 30, '#96aab5');
    px(ctx, 26, 20, 12, 3, '#6f818c');
    px(ctx, 26, 30, 12, 3, '#6f818c');
    px(ctx, 26, 38, 12, 3, '#6f818c');
    px(ctx, 29, 6, 6, 38, '#cbd8de');
    px(ctx, 30, 6, 2, 38, '#f0f7fa');
    // Parabolic relay dishes
    px(ctx, 12, 18, 12, 8, '#dce8ed');
    px(ctx, 14, 20, 8, 4, '#65818f');
    px(ctx, 40, 22, 12, 8, '#dce8ed');
    px(ctx, 42, 24, 8, 4, '#65818f');
    // Summit halo & beacon bulb
    if (state === 2) {
      px(ctx, 18, 0, 28, 16, 'rgba(121, 208, 242, 0.28)');
      px(ctx, 22, 2, 20, 12, 'rgba(242, 201, 119, 0.40)');
      px(ctx, 27, 4, 10, 8, '#fff8d1');
      px(ctx, 29, 5, 6, 6, '#79d0f2');
    } else if (state === 1) {
      px(ctx, 24, 2, 16, 12, 'rgba(121, 208, 242, 0.35)');
      px(ctx, 28, 4, 8, 8, '#e6bc74');
    } else {
      px(ctx, 28, 4, 8, 8, '#4a5559');
    }
    addCanvasTex(scene, state === 0 ? 'bldg_summit_relay_idle' : `bldg_summit_relay_on_${state - 1}`, canvas);
  }

  // Drone Pad (64x64, 2x2 tiles, idle + 2 active frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(64, 64);
    px(ctx, 4, 52, 56, 10, 'rgba(0,0,0,0.32)');
    // Heavy steel-concrete deck
    px(ctx, 4, 14, 56, 44, '#4e595e');
    px(ctx, 6, 16, 52, 40, '#68757a');
    px(ctx, 6, 16, 52, 3, '#98abb3');
    // Dark landing circle
    px(ctx, 16, 22, 32, 28, '#2d373b');
    px(ctx, 18, 20, 28, 32, '#2d373b');
    // Painted amber H marking
    px(ctx, 23, 27, 4, 18, state === 2 ? '#ffe599' : '#d4a359');
    px(ctx, 37, 27, 4, 18, state === 2 ? '#ffe599' : '#d4a359');
    px(ctx, 27, 34, 10, 4, state === 2 ? '#ffe599' : '#d4a359');
    // Corner pad lights
    const lCol = state === 0 ? '#31444f' : state === 1 ? '#6cc9e8' : '#7be69c';
    px(ctx, 8, 19, 4, 4, lCol);
    px(ctx, 52, 19, 4, 4, lCol);
    px(ctx, 8, 49, 4, 4, lCol);
    px(ctx, 52, 49, 4, 4, lCol);
    // Small telemetry mast
    px(ctx, 50, 6, 4, 14, '#8fa3ad');
    px(ctx, 49, 4, 6, 4, state > 0 ? '#79d0f2' : '#435157');
    addCanvasTex(scene, state === 0 ? 'bldg_drone_pad_idle' : `bldg_drone_pad_on_${state - 1}`, canvas);
  }

  // Flying Cargo Drone unit (20x20, 2 rotor frames)
  for (let f = 0; f < 2; f++) {
    const { canvas, ctx } = makeCanvas(20, 20);
    // Diagonal arms
    px(ctx, 4, 5, 12, 2, '#5c6e78');
    px(ctx, 4, 13, 12, 2, '#5c6e78');
    // Body chassis
    px(ctx, 7, 7, 6, 6, '#dce8ed');
    px(ctx, 8, 8, 4, 4, '#4e636e');
    px(ctx, 9, 9, 2, 2, f === 0 ? '#79d0f2' : '#ffe082');
    // 4 spinning rotors
    const rCol = f === 0 ? 'rgba(235, 245, 250, 0.85)' : 'rgba(170, 215, 232, 0.65)';
    px(ctx, 1, 3, 6, 2, rCol);
    px(ctx, 13, 3, 6, 2, rCol);
    px(ctx, 1, 13, 6, 2, rCol);
    px(ctx, 13, 13, 6, 2, rCol);
    px(ctx, 3, 2, 2, 3, '#2d373b');
    px(ctx, 15, 2, 2, 3, '#2d373b');
    px(ctx, 3, 12, 2, 3, '#2d373b');
    px(ctx, 15, 12, 2, 3, '#2d373b');
    addCanvasTex(scene, `drone_unit_${f}`, canvas);
  }

  // Alpine Greenhouse (64x66, 2x2 tiles, idle + 2 warm growing frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(64, 66);
    px(ctx, 4, 55, 56, 9, 'rgba(0,0,0,0.30)');
    // Timber stone foundation
    px(ctx, 6, 40, 52, 20, '#6e6a61');
    px(ctx, 6, 40, 52, 4, '#9c7853');
    // Glass dome interior
    const glow = state === 0 ? '#314f59' : state === 1 ? '#5b8a78' : '#73ab8b';
    px(ctx, 8, 18, 48, 24, glow);
    px(ctx, 12, 10, 40, 10, state > 0 ? '#89c4d1' : '#4a6b75');
    px(ctx, 18, 6, 28, 6, state > 0 ? '#bfe6ed' : '#658894');
    // Inside lush garden beds
    px(ctx, 12, 30, 16, 10, '#4f3827');
    px(ctx, 36, 30, 16, 10, '#4f3827');
    px(ctx, 13, 26, 14, 7, state > 0 ? '#6bb864' : '#457042');
    px(ctx, 37, 26, 14, 7, state > 0 ? '#6bb864' : '#457042');
    // Tiny berries / blossoms
    if (state > 0) {
      px(ctx, 16, 27, 2, 2, state === 2 ? '#e3647a' : '#f2c977');
      px(ctx, 22, 28, 2, 2, '#f2c977');
      px(ctx, 40, 27, 2, 2, '#a389e0');
      px(ctx, 46, 28, 2, 2, '#e3647a');
    }
    // Crisp glass ribs & doorway
    px(ctx, 8, 18, 3, 26, '#cbdbe0');
    px(ctx, 22, 10, 2, 32, '#d8e7eb');
    px(ctx, 40, 10, 2, 32, '#d8e7eb');
    px(ctx, 53, 18, 3, 26, '#cbdbe0');
    px(ctx, 27, 42, 10, 18, '#543c26');
    px(ctx, 29, 44, 6, 10, state > 0 ? '#d9f0f5' : '#3a4a4f');
    // Highlight diagonal sheen
    px(ctx, 14, 14, 5, 2, 'rgba(255,255,255,0.45)');
    px(ctx, 43, 14, 5, 2, 'rgba(255,255,255,0.40)');
    addCanvasTex(scene, state === 0 ? 'bldg_greenhouse_idle' : `bldg_greenhouse_on_${state - 1}`, canvas);
  }

  // Trading Post (64x70, 2x2 tiles)
  {
    const { canvas, ctx } = makeCanvas(64, 70);
    px(ctx, 4, 59, 56, 9, 'rgba(0,0,0,0.34)');
    // Deck porch
    px(ctx, 4, 50, 56, 14, '#7d5736');
    px(ctx, 6, 52, 52, 10, '#9c714a');
    // Main log cabin walls
    px(ctx, 8, 24, 48, 30, '#6e492c');
    px(ctx, 10, 26, 44, 26, '#875c38');
    // Pitched shingle roof
    px(ctx, 4, 14, 56, 12, '#3d4a45');
    px(ctx, 8, 8, 48, 8, '#4d5e57');
    px(ctx, 14, 4, 36, 6, '#60736b');
    // Striped canvas awning over counter
    for (let i = 0; i < 6; i++) {
      px(ctx, 10 + i * 7, 32, 7, 6, i % 2 === 0 ? '#b84c44' : '#ede4d1');
    }
    // Counter window & warm lantern glow
    px(ctx, 12, 38, 24, 12, '#2d2118');
    px(ctx, 14, 40, 20, 6, '#f2c977');
    px(ctx, 12, 48, 26, 4, '#b88b58');
    // Double door
    px(ctx, 42, 38, 10, 16, '#4d331d');
    px(ctx, 49, 46, 2, 2, '#f2c977');
    // Gold coin emblem signboard
    px(ctx, 18, 20, 28, 10, '#422c1a');
    px(ctx, 20, 22, 24, 6, '#b88c48');
    px(ctx, 29, 23, 6, 4, '#fff2b2');
    // Porch cargo crates
    px(ctx, 6, 52, 8, 7, '#a87d4f');
    px(ctx, 50, 51, 8, 8, '#a87d4f');
    px(ctx, 51, 52, 6, 2, '#d4a359');
    addCanvasTex(scene, 'bldg_trading_post', canvas);
  }

  // Trail Rover Vehicle (32x30, 4 directions x 2 drive frames)
  const rDirs: Array<'down' | 'up' | 'left' | 'right'> = ['down', 'up', 'left', 'right'];
  for (const dir of rDirs) {
    for (let f = 0; f < 2; f++) {
      const { canvas, ctx } = makeCanvas(32, 30);
      const bob = f === 1 ? -1 : 0;
      px(ctx, 4, 24, 24, 5, 'rgba(0,0,0,0.34)');
      if (dir === 'left' || dir === 'right') {
        const flip = dir === 'left';
        // Knobby tires
        px(ctx, 5, 19, 7, 7, '#1d2124');
        px(ctx, 20, 19, 7, 7, '#1d2124');
        px(ctx, 7, 21, 3, 3, '#6b757d');
        px(ctx, 22, 21, 3, 3, '#6b757d');
        // Chassis & cargo rack
        px(ctx, 4, 13 + bob, 24, 8, '#3f5a69');
        px(ctx, 5, 12 + bob, 22, 3, '#d49a42');
        // Cargo crate in back
        px(ctx, flip ? 18 : 6, 8 + bob, 8, 5, '#8c6239');
        // Explorer driver seat & hat
        px(ctx, flip ? 10 : 14, 4 + bob, 8, 7, '#4f8058');
        px(ctx, flip ? 11 : 15, 1 + bob, 6, 4, '#87623d');
        // Headlight glow
        px(ctx, flip ? 3 : 27, 14 + bob, 2, 3, '#fff1a8');
      } else {
        // Front / Back view
        px(ctx, 4, 19, 5, 7, '#1d2124');
        px(ctx, 23, 19, 5, 7, '#1d2124');
        px(ctx, 7, 12 + bob, 18, 10, '#3f5a69');
        px(ctx, 8, 11 + bob, 16, 3, '#d49a42');
        if (dir === 'down') {
          px(ctx, 8, 15 + bob, 3, 3, '#fff1a8');
          px(ctx, 21, 15 + bob, 3, 3, '#fff1a8');
          px(ctx, 11, 5 + bob, 10, 7, '#4f8058');
          px(ctx, 10, 2 + bob, 12, 4, '#87623d');
        } else {
          px(ctx, 10, 9 + bob, 12, 7, '#8c6239');
          px(ctx, 11, 4 + bob, 10, 5, '#87623d');
          px(ctx, 8, 16 + bob, 3, 2, '#d9534f');
          px(ctx, 21, 16 + bob, 3, 2, '#d9534f');
        }
      }
      addCanvasTex(scene, `rover_${dir}_${f}`, canvas);
    }
  }

  // Water Pump (32x34, idle + 2 pumping frames)
  for (let state = 0; state < 3; state++) {
    const { canvas, ctx } = makeCanvas(32, 34);
    px(ctx, 4, 27, 24, 5, 'rgba(0,0,0,0.32)');
    // Concrete pad
    px(ctx, 4, 22, 24, 9, '#6e7375');
    px(ctx, 5, 22, 22, 2, '#8f9699');
    // Blue steel intake body
    px(ctx, 7, 10, 18, 14, '#356c8a');
    px(ctx, 9, 12, 14, 10, '#4688ab');
    // Brass pipe collar
    px(ctx, 12, 6, 8, 6, '#c79a46');
    px(ctx, 22, 15, 7, 4, '#98a6ad');
    // Piston animation
    const py = state === 2 ? 4 : state === 1 ? 6 : 7;
    px(ctx, 14, py, 4, 4, '#dce8ed');
    // Glowing water gauge window
    px(ctx, 12, 14, 8, 6, '#1b3545');
    px(ctx, 13, 15, 6, 4, state === 0 ? '#3a667d' : state === 1 ? '#64c2de' : '#94e3f7');
    addCanvasTex(scene, state === 0 ? 'bldg_water_pump_idle' : `bldg_water_pump_on_${state - 1}`, canvas);
  }

  // Filter Sorter (32x32, 4 directions x 2 active frames)
  const sDirs: Array<'up' | 'right' | 'down' | 'left'> = ['up', 'right', 'down', 'left'];
  for (const dir of sDirs) {
    for (let f = 0; f < 2; f++) {
      const { canvas, ctx } = makeCanvas(32, 32);
      px(ctx, 2, 2, 28, 28, '#364147');
      px(ctx, 4, 4, 24, 24, '#4e5d66');
      // Brass/steel sorting frame
      px(ctx, 2, 2, 28, 3, '#c79a46');
      px(ctx, 2, 27, 28, 3, '#96702d');
      // Direction chevrons for main forward (cyan) & side bypass (amber)
      const cMain = f === 0 ? '#79d0f2' : '#b8eeff';
      const cSide = '#f2c977';
      if (dir === 'right') {
        px(ctx, 19, 13, 7, 6, cMain);
        px(ctx, 13, 20, 6, 6, cSide);
      } else if (dir === 'left') {
        px(ctx, 6, 13, 7, 6, cMain);
        px(ctx, 13, 6, 6, 6, cSide);
      } else if (dir === 'down') {
        px(ctx, 13, 19, 6, 7, cMain);
        px(ctx, 6, 13, 6, 6, cSide);
      } else {
        px(ctx, 13, 6, 6, 7, cMain);
        px(ctx, 20, 13, 6, 6, cSide);
      }
      // Center chip window
      px(ctx, 11, 11, 10, 10, '#1e262b');
      px(ctx, 13, 13, 6, 6, f === 0 ? '#6aa887' : '#8ed1ab');
      addCanvasTex(scene, `bldg_sorter_${dir}_${f}`, canvas);
    }
  }

  return iconUrls;
}
