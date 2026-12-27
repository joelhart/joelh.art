import { getItemDef } from '../data/items';
import { TILE_SIZE, TileId, WallId } from '../types/world';
import { hash2D } from '../world/prng';

const VARIANTS = 4;

export interface ArtAtlas {
  tileSheet: HTMLCanvasElement;
  wallSheet: HTMLCanvasElement;
  crackSheet: HTMLCanvasElement;
  playerSheet: HTMLCanvasElement;
}

let cachedAtlas: ArtAtlas | null = null;
const iconUrlCache = new Map<string, string>();

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, w = 1, h = 1): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function fillNoisyTile(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  palette: string[],
  seed: number,
): void {
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const n = hash2D(seed, x + ox * 7, y + oy * 13);
      const idx = Math.min(palette.length - 1, Math.floor(n * palette.length));
      px(ctx, ox + x, oy + y, palette[idx]);
    }
  }
}

function drawOreFlecks(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  basePalette: string[],
  oreColors: string[],
  seed: number,
): void {
  fillNoisyTile(ctx, ox, oy, basePalette, seed);
  for (let i = 0; i < 6; i++) {
    const fx = 2 + Math.floor(hash2D(seed + i * 17, ox, oy) * 11);
    const fy = 2 + Math.floor(hash2D(seed + i * 31, oy, ox) * 11);
    px(ctx, ox + fx, oy + fy, oreColors[0], 2, 2);
    px(ctx, ox + fx + 1, oy + fy, oreColors[1], 1, 1);
  }
}

function buildTileSheet(): HTMLCanvasElement {
  // Columns: TileId (0..17), Rows: Variants (0..3)
  const cols = 18;
  const [canvas, ctx] = makeCanvas(cols * TILE_SIZE, VARIANTS * TILE_SIZE);

  for (let v = 0; v < VARIANTS; v++) {
    const oy = v * TILE_SIZE;
    const s = 100 + v * 97;

    // 1: Grass
    {
      const ox = TileId.Grass * TILE_SIZE;
      fillNoisyTile(ctx, ox, oy, ['#6b4730', '#7a543b', '#875e43', '#5c3c28'], s + 1);
      px(ctx, ox, oy, '#398952', 16, 4);
      px(ctx, ox, oy, '#52b86d', 16, 2);
      for (let x = 0; x < 16; x++) {
        if (hash2D(s + 19, x, v) > 0.45) {
          px(ctx, ox + x, oy + 4, '#398952', 1, 1 + Math.floor(hash2D(s + 23, x, v) * 2));
        }
        if (hash2D(s + 29, x, v) > 0.6) {
          px(ctx, ox + x, oy, '#76db87', 1, 1);
        }
      }
    }

    // 2: Dirt
    fillNoisyTile(ctx, TileId.Dirt * TILE_SIZE, oy, ['#6c4932', '#7a543b', '#885f44', '#5c3d29'], s + 2);

    // 3: Stone
    {
      const ox = TileId.Stone * TILE_SIZE;
      fillNoisyTile(ctx, ox, oy, ['#5a6270', '#697282', '#778192', '#4f5764'], s + 3);
      px(ctx, ox + 2, oy + 4 + (v % 3), '#474f5c', 5, 1);
      px(ctx, ox + 8, oy + 10 - (v % 2), '#838ea1', 5, 1);
    }

    // 4: DeepSlate
    {
      const ox = TileId.DeepSlate * TILE_SIZE;
      fillNoisyTile(ctx, ox, oy, ['#343b48', '#3f4756', '#4a5364', '#2b313d'], s + 4);
      px(ctx, ox + 1, oy + 3 + (v % 4), '#252a34', 7, 1);
      px(ctx, ox + 7, oy + 11, '#556073', 6, 1);
    }

    // 5: Clay
    fillNoisyTile(ctx, TileId.Clay * TILE_SIZE, oy, ['#8d5947', '#9c6652', '#ab7460', '#7e4d3c'], s + 5);

    // 6: CoalOre
    drawOreFlecks(ctx, TileId.CoalOre * TILE_SIZE, oy, ['#5a6270', '#697282', '#4f5764'], ['#1b1e26', '#3d4454'], s + 6);

    // 7: CopperOre
    drawOreFlecks(ctx, TileId.CopperOre * TILE_SIZE, oy, ['#5a6270', '#697282', '#4f5764'], ['#c96f3b', '#f2aa74'], s + 7);

    // 8: IronOre
    drawOreFlecks(ctx, TileId.IronOre * TILE_SIZE, oy, ['#464e5e', '#566073', '#3b4250'], ['#9ba8bc', '#e0eaf7'], s + 8);

    // 9: LuminaCrystal
    {
      const ox = TileId.LuminaCrystal * TILE_SIZE;
      fillNoisyTile(ctx, ox, oy, ['#2d3442', '#394152', '#242936'], s + 9);
      px(ctx, ox + 4, oy + 3, '#17b8a8', 3, 9);
      px(ctx, ox + 5, oy + 2, '#5cf7e4', 2, 7);
      px(ctx, ox + 9, oy + 6, '#23d9c6', 3, 7);
      px(ctx, ox + 10, oy + 7, '#b5fff6', 1, 3);
    }

    // 10: TreeTrunk
    {
      const ox = TileId.TreeTrunk * TILE_SIZE;
      px(ctx, ox + 4, oy, '#583922', 8, 16);
      px(ctx, ox + 5, oy, '#754d30', 5, 16);
      px(ctx, ox + 7, oy, '#8d603e', 2, 16);
      px(ctx, ox + 6, oy + 3 + v * 2, '#472c18', 1, 4);
      px(ctx, ox + 9, oy + 8 - v, '#472c18', 1, 3);
    }

    // 11: TreeLeaves
    {
      const ox = TileId.TreeLeaves * TILE_SIZE;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const d = Math.hypot(x - 7.5, y - 7.5);
          if (d < 7.8 && hash2D(s + 11, x, y) > 0.14) {
            const c = y < 6 ? '#3da160' : y < 11 ? '#2d7a4d' : '#205c39';
            px(ctx, ox + x, oy + y, c);
          }
        }
      }
    }

    // 12: WoodPlank
    {
      const ox = TileId.WoodPlank * TILE_SIZE;
      px(ctx, ox, oy, '#8c5f38', 16, 16);
      for (let row = 0; row < 4; row++) {
        const py = oy + row * 4;
        px(ctx, ox, py, '#a87549', 16, 3);
        px(ctx, ox, py + 3, '#634124', 16, 1);
        const joint = (row * 7 + 4) % 14;
        px(ctx, ox + joint, py, '#634124', 1, 4);
      }
    }

    // 13: StoneBrick
    {
      const ox = TileId.StoneBrick * TILE_SIZE;
      px(ctx, ox, oy, '#596170', 16, 16);
      px(ctx, ox, oy, '#7f899a', 7, 7);
      px(ctx, ox + 8, oy, '#8c96a8', 7, 7);
      px(ctx, ox, oy + 8, '#8892a3', 4, 7);
      px(ctx, ox + 5, oy + 8, '#778191', 10, 7);
      px(ctx, ox, oy, '#9ea8ba', 7, 1);
      px(ctx, ox + 8, oy, '#a9b3c4', 7, 1);
    }

    // 14: WoodPlatform
    {
      const ox = TileId.WoodPlatform * TILE_SIZE;
      px(ctx, ox, oy, '#c79563', 16, 2);
      px(ctx, ox, oy + 2, '#996a3f', 16, 3);
      px(ctx, ox + 1, oy + 5, '#664325', 2, 3);
      px(ctx, ox + 13, oy + 5, '#664325', 2, 3);
    }

    // 15: Torch
    {
      const ox = TileId.Torch * TILE_SIZE;
      px(ctx, ox + 7, oy + 6, '#7a5233', 2, 10);
      px(ctx, ox + 6, oy + 3, '#ff8b2b', 4, 4);
      px(ctx, ox + 7, oy + 2 + (v % 2), '#ffd257', 2, 4);
      px(ctx, ox + 7, oy + 4, '#fff7cc', 2, 2);
    }

    // 16: Campfire
    {
      const ox = TileId.Campfire * TILE_SIZE;
      px(ctx, ox + 2, oy + 12, '#697282', 3, 4);
      px(ctx, ox + 6, oy + 12, '#7a5233', 4, 4);
      px(ctx, ox + 11, oy + 12, '#697282', 3, 4);
      px(ctx, ox + 4, oy + 7, '#ff6d2b', 8, 6);
      px(ctx, ox + 5, oy + 5 + (v % 2), '#ffc247', 6, 6);
      px(ctx, ox + 7, oy + 7, '#fff4ba', 2, 4);
    }

    // 17: Bedrock
    fillNoisyTile(ctx, TileId.Bedrock * TILE_SIZE, oy, ['#151821', '#1d222e', '#262d3d'], s + 17);
  }

  return canvas;
}

function buildWallSheet(): HTMLCanvasElement {
  const cols = 6;
  const [canvas, ctx] = makeCanvas(cols * TILE_SIZE, TILE_SIZE);

  fillNoisyTile(ctx, WallId.DirtWall * TILE_SIZE, 0, ['#3d291e', '#473124', '#332219'], 501);
  fillNoisyTile(ctx, WallId.StoneWall * TILE_SIZE, 0, ['#333945', '#3c4352', '#2b303a'], 502);
  fillNoisyTile(ctx, WallId.DeepSlateWall * TILE_SIZE, 0, ['#202530', '#272d3a', '#191d26'], 503);

  // WoodWall
  {
    const ox = WallId.WoodWall * TILE_SIZE;
    px(ctx, ox, 0, '#4f3521', 16, 16);
    for (let x = 0; x < 16; x += 4) {
      px(ctx, ox + x, 0, '#5e4028', 3, 16);
      px(ctx, ox + x + 3, 0, '#3b2617', 1, 16);
    }
  }

  // BrickWall
  {
    const ox = WallId.BrickWall * TILE_SIZE;
    px(ctx, ox, 0, '#343b47', 16, 16);
    px(ctx, ox, 0, '#464f5e', 7, 7);
    px(ctx, ox + 8, 0, '#4d5666', 7, 7);
    px(ctx, ox, 8, '#464f5e', 4, 7);
    px(ctx, ox + 5, 8, '#4b5463', 10, 7);
  }

  return canvas;
}

function buildCrackSheet(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(4 * TILE_SIZE, TILE_SIZE);
  for (let stage = 0; stage < 4; stage++) {
    const ox = stage * TILE_SIZE;
    ctx.strokeStyle = 'rgba(12, 16, 24, 0.78)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ox + 8, 8);
    ctx.lineTo(ox + 4, 4);
    if (stage >= 1) {
      ctx.moveTo(ox + 8, 8);
      ctx.lineTo(ox + 13, 6);
      ctx.moveTo(ox + 8, 8);
      ctx.lineTo(ox + 6, 13);
    }
    if (stage >= 2) {
      ctx.moveTo(ox + 4, 4);
      ctx.lineTo(ox + 2, 7);
      ctx.moveTo(ox + 13, 6);
      ctx.lineTo(ox + 14, 12);
    }
    if (stage >= 3) {
      ctx.moveTo(ox + 6, 13);
      ctx.lineTo(ox + 11, 14);
      ctx.moveTo(ox + 5, 2);
      ctx.lineTo(ox + 10, 2);
    }
    ctx.stroke();
  }
  return canvas;
}

function drawExplorerFrame(
  ctx: CanvasRenderingContext2D,
  ox: number,
  pose: 'idle0' | 'idle1' | 'walk0' | 'walk1' | 'walk2' | 'walk3' | 'jump' | 'fall' | 'swing0' | 'swing1',
): void {
  // Frame size: 24x32, feet rest at y = 30
  const bob = pose === 'idle1' || pose === 'walk1' || pose === 'walk3' ? 1 : 0;
  const bodyY = 8 + bob;

  // Backpack
  px(ctx, ox + 5, bodyY + 5, '#784e2e', 4, 8);
  px(ctx, ox + 5, bodyY + 5, '#9e6c42', 3, 2);

  // Legs
  if (pose === 'walk0' || pose === 'walk2') {
    px(ctx, ox + 8, 22, '#2a354a', 3, 7);
    px(ctx, ox + 13, 22, '#1f2838', 3, 6);
    px(ctx, ox + 8, 28, '#4a3222', 4, 2);
    px(ctx, ox + 13, 27, '#3b2619', 4, 2);
  } else if (pose === 'walk1' || pose === 'walk3') {
    px(ctx, ox + 10, 22, '#2a354a', 4, 7);
    px(ctx, ox + 10, 28, '#4a3222', 5, 2);
  } else if (pose === 'jump') {
    px(ctx, ox + 8, 21, '#2a354a', 3, 6);
    px(ctx, ox + 13, 22, '#1f2838', 3, 5);
    px(ctx, ox + 8, 26, '#4a3222', 4, 2);
    px(ctx, ox + 13, 26, '#3b2619', 4, 2);
  } else if (pose === 'fall') {
    px(ctx, ox + 8, 22, '#2a354a', 3, 7);
    px(ctx, ox + 13, 21, '#1f2838', 3, 6);
    px(ctx, ox + 8, 28, '#4a3222', 4, 2);
    px(ctx, ox + 13, 26, '#3b2619', 4, 2);
  } else {
    px(ctx, ox + 8, 22, '#2a354a', 3, 7);
    px(ctx, ox + 13, 22, '#222b3d', 3, 7);
    px(ctx, ox + 8, 28, '#4a3222', 4, 2);
    px(ctx, ox + 13, 28, '#3b2619', 4, 2);
  }

  // Torso tunic & cloak
  px(ctx, ox + 8, bodyY + 5, '#3b6d8c', 8, 9);
  px(ctx, ox + 8, bodyY + 5, '#528eb3', 6, 3);
  px(ctx, ox + 8, bodyY + 12, '#5c3c26', 8, 2); // belt
  px(ctx, ox + 12, bodyY + 12, '#eab308', 2, 2); // buckle

  // Scarf / collar
  px(ctx, ox + 7, bodyY + 4, '#c7523a', 10, 2);

  // Helmet / Hood & glowing Starbound-style visor
  px(ctx, ox + 7, bodyY - 2, '#d8e2ef', 10, 7);
  px(ctx, ox + 8, bodyY - 3, '#f1f5f9', 8, 2);
  px(ctx, ox + 12, bodyY, '#142338', 5, 3);
  px(ctx, ox + 13, bodyY + 1, '#4df2e2', 4, 1);

  // Front arm & swing tool
  if (pose === 'swing0') {
    px(ctx, ox + 11, bodyY + 4, '#528eb3', 5, 3);
    px(ctx, ox + 15, bodyY + 1, '#e8c29d', 2, 3);
    // Raised pickaxe
    px(ctx, ox + 15, bodyY - 5, '#9e6c42', 2, 7);
    px(ctx, ox + 12, bodyY - 6, '#b8c4d4', 7, 2);
  } else if (pose === 'swing1') {
    px(ctx, ox + 13, bodyY + 7, '#528eb3', 5, 3);
    px(ctx, ox + 17, bodyY + 8, '#e8c29d', 2, 2);
    // Forward strike pickaxe
    px(ctx, ox + 18, bodyY + 7, '#9e6c42', 5, 2);
    px(ctx, ox + 21, bodyY + 5, '#b8c4d4', 2, 6);
  } else if (pose === 'jump') {
    px(ctx, ox + 11, bodyY + 4, '#528eb3', 3, 5);
    px(ctx, ox + 12, bodyY + 3, '#e8c29d', 2, 2);
  } else {
    px(ctx, ox + 11, bodyY + 6, '#528eb3', 3, 6);
    px(ctx, ox + 12, bodyY + 12, '#e8c29d', 2, 2);
  }
}

function buildPlayerSheet(): HTMLCanvasElement {
  const poses: Parameters<typeof drawExplorerFrame>[2][] = [
    'idle0',
    'idle1',
    'walk0',
    'walk1',
    'walk2',
    'walk3',
    'jump',
    'fall',
    'swing0',
    'swing1',
  ];
  const [canvas, ctx] = makeCanvas(poses.length * 24, 32);
  poses.forEach((pose, idx) => {
    drawExplorerFrame(ctx, idx * 24, pose);
  });
  return canvas;
}

export function getArtAtlas(): ArtAtlas {
  if (!cachedAtlas) {
    cachedAtlas = {
      tileSheet: buildTileSheet(),
      wallSheet: buildWallSheet(),
      crackSheet: buildCrackSheet(),
      playerSheet: buildPlayerSheet(),
    };
  }
  return cachedAtlas;
}

export function getItemIconDataUrl(itemId: string): string {
  const cached = iconUrlCache.get(itemId);
  if (cached) return cached;

  const atlas = getArtAtlas();
  const def = getItemDef(itemId);
  const [canvas, ctx] = makeCanvas(16, 16);

  if (!def) return '';

  if (def.placesTile !== undefined) {
    const sx = def.placesTile * TILE_SIZE;
    ctx.drawImage(atlas.tileSheet, sx, 0, TILE_SIZE, TILE_SIZE, 0, 0, 16, 16);
  } else if (def.placesWall !== undefined) {
    const sx = def.placesWall * TILE_SIZE;
    ctx.drawImage(atlas.wallSheet, sx + 2, 2, 12, 12, 2, 2, 12, 12);
    ctx.strokeStyle = def.accentColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(2.5, 2.5, 11, 11);
  } else if (def.category === 'tool') {
    // Crisp pickaxe sprite
    for (let i = 0; i < 10; i++) {
      px(ctx, 3 + i, 12 - i, '#8c5c34', 2, 2);
    }
    px(ctx, 6, 2, def.accentColor, 6, 2);
    px(ctx, 11, 3, def.iconColor, 3, 5);
    px(ctx, 4, 3, def.iconColor, 3, 2);
    px(ctx, 12, 8, def.accentColor, 2, 2);
  } else if (itemId === 'wood') {
    px(ctx, 3, 4, '#6b4528', 10, 8);
    px(ctx, 4, 5, '#8c5f38', 8, 6);
    px(ctx, 2, 6, '#c79767', 3, 4);
  } else if (itemId === 'coal') {
    px(ctx, 4, 4, '#1b1f29', 8, 8);
    px(ctx, 5, 3, '#2d3445', 5, 6);
    px(ctx, 6, 5, '#4b556b', 2, 2);
  } else if (itemId === 'copper_ore' || itemId === 'iron_ore') {
    px(ctx, 4, 4, '#545c6b', 8, 8);
    px(ctx, 5, 5, def.iconColor, 5, 5);
    px(ctx, 7, 5, def.accentColor, 3, 2);
    px(ctx, 5, 9, def.accentColor, 2, 2);
  } else if (itemId === 'lumina_shard') {
    px(ctx, 6, 2, def.iconColor, 4, 12);
    px(ctx, 4, 5, def.iconColor, 8, 6);
    px(ctx, 7, 4, def.accentColor, 2, 6);
  }

  const url = canvas.toDataURL();
  iconUrlCache.set(itemId, url);
  return url;
}
