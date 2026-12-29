import { getTileDef, WALL_DEFINITIONS } from '../data/registries/TileRegistry';
import { TileId, WallId } from '../data/types/world';

const TILE_PX = 16;
const VARIANTS = 4;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

function hashPx(seed: number, x: number, y: number): number {
  let h = (seed * 374761393 + x * 668265263 + y * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function shadeRgb(base: [number, number, number], delta: number): [number, number, number] {
  return [
    clampByte(base[0] + delta),
    clampByte(base[1] + delta),
    clampByte(base[2] + delta),
  ];
}

/**
 * Procedural 16-bit pixel-art texture atlas storing 4 deterministic 16x16 RGBA variants
 * per TileId and WallId in packed Uint32 pixels (ABGR on little-endian) for ultra-fast
 * single-pass chunk canvas blitting.
 */
export class TileAtlas {
  private readonly tileVariants: Uint32Array[][] = [];
  private readonly wallVariants: Uint32Array[][] = [];
  private readonly littleEndian: boolean;

  constructor() {
    const testBuf = new ArrayBuffer(4);
    new Uint32Array(testBuf)[0] = 0x11223344;
    this.littleEndian = new Uint8Array(testBuf)[0] === 0x44;
    this.buildAllTiles();
    this.buildAllWalls();
  }

  packRgba(r: number, g: number, b: number, a = 255): number {
    if (this.littleEndian) {
      return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
    }
    return ((r & 255) << 24) | ((g & 255) << 16) | ((b & 255) << 8) | (a & 255);
  }

  getTilePixels(tileId: TileId, variant: number): Uint32Array {
    const arr = this.tileVariants[tileId] ?? this.tileVariants[TileId.Air];
    return arr[variant & 3];
  }

  getWallPixels(wallId: WallId, variant: number): Uint32Array {
    const arr = this.wallVariants[wallId] ?? this.wallVariants[WallId.None];
    return arr[variant & 3];
  }

  private buildAllTiles(): void {
    for (let id = 0; id <= TileId.Bedrock; id++) {
      const list: Uint32Array[] = [];
      for (let v = 0; v < VARIANTS; v++) {
        list.push(this.generateTileVariant(id as TileId, v));
      }
      this.tileVariants[id] = list;
    }
  }

  private buildAllWalls(): void {
    for (let id = 0; id <= WallId.AbyssWall; id++) {
      const list: Uint32Array[] = [];
      for (let v = 0; v < VARIANTS; v++) {
        list.push(this.generateWallVariant(id as WallId, v));
      }
      this.wallVariants[id] = list;
    }
  }

  private generateTileVariant(tileId: TileId, variant: number): Uint32Array {
    const out = new Uint32Array(TILE_PX * TILE_PX);
    if (tileId === TileId.Air) return out;

    const def = getTileDef(tileId);
    const baseRgb = hexToRgb(def.mapColorHex);
    const seed = tileId * 97 + variant * 53 + 11;

    const setPx = (x: number, y: number, rgb: [number, number, number], a = 255): void => {
      if (x < 0 || y < 0 || x >= TILE_PX || y >= TILE_PX) return;
      out[y * TILE_PX + x] = this.packRgba(rgb[0], rgb[1], rgb[2], a);
    };

    // Base textured stone/soil fill
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const n = hashPx(seed, x, y);
        const strata = ((y + variant) % 4 === 0 ? -7 : 0) + ((x + y * 2 + variant) % 7 === 0 ? 6 : 0);
        const jitter = Math.floor((n - 0.5) * 18) + strata;
        let rgb = shadeRgb(baseRgb, jitter);
        let alpha = 255;

        if (tileId === TileId.Water) {
          const wave = Math.sin((x + variant * 4) * 0.65) * 12;
          rgb = shadeRgb(baseRgb, Math.floor(wave + (y < 3 ? 28 : -y * 1.4)));
          alpha = y < 2 ? 210 : 182;
        } else if (tileId === TileId.Lava) {
          const pulse = hashPx(seed + 19, Math.floor(x / 2), Math.floor(y / 2));
          rgb =
            pulse > 0.72
              ? [254, 240, 138]
              : pulse > 0.42
                ? [251, 146, 60]
                : [194, 65, 12];
          alpha = 242;
        } else if (tileId === TileId.Ice) {
          const shine = (x + y + variant * 3) % 8 === 0 ? 34 : 0;
          rgb = shadeRgb(baseRgb, shine + Math.floor((n - 0.5) * 14));
          alpha = 225;
        }

        setPx(x, y, rgb, alpha);
      }
    }

    // Specialized 16-bit surface & geological details
    if (tileId === TileId.OrganicTurf) {
      // Top verdant moss-grass rim + blade tufts over rich soil
      for (let x = 0; x < TILE_PX; x++) {
        const bladeDepth = 3 + ((x * 5 + variant) % 3);
        for (let y = 0; y < TILE_PX; y++) {
          if (y < bladeDepth) {
            const bright = y === 0 ? 22 : y === bladeDepth - 1 ? -18 : 4;
            setPx(x, y, shadeRgb([62, 152, 86], bright + (x % 2 === 0 ? 8 : -6)));
          } else {
            const n = hashPx(seed + 7, x, y);
            setPx(x, y, shadeRgb([112, 74, 48], Math.floor((n - 0.5) * 20)));
          }
        }
      }
    } else if (tileId === TileId.Dirt || tileId === TileId.Mud) {
      // Pebbles and clod clusters
      for (let i = 0; i < 6; i++) {
        const px = Math.floor(hashPx(seed + i * 3, i, 1) * 13) + 1;
        const py = Math.floor(hashPx(seed + i * 5, 2, i) * 13) + 1;
        setPx(px, py, shadeRgb(baseRgb, -22));
        setPx(px + 1, py, shadeRgb(baseRgb, 16));
      }
    } else if (tileId === TileId.Stone || tileId === TileId.Deepstone || tileId === TileId.AbyssSlate) {
      // Fractured geological brick-like slate seams
      const seamY = 4 + (variant % 3) * 3;
      for (let x = 0; x < TILE_PX; x++) {
        if ((x + variant * 3) % 9 !== 0) {
          setPx(x, seamY, shadeRgb(baseRgb, -22));
          setPx(x, seamY + 1, shadeRgb(baseRgb, 10));
        }
      }
      const seamX = 5 + variant * 2;
      for (let y = 0; y < seamY; y++) {
        setPx(seamX, y, shadeRgb(baseRgb, -20));
      }
    } else if (tileId === TileId.MossStone) {
      // Moss patches clinging to limestone crevices
      for (let x = 0; x < TILE_PX; x++) {
        for (let y = 0; y < 5; y++) {
          if (hashPx(seed + 31, x, y) > 0.32 - y * 0.04) {
            setPx(x, y, shadeRgb([78, 138, 82], y === 0 ? 18 : -6));
          }
        }
      }
    } else if (tileId === TileId.FungalSoil) {
      // Bioluminescent violet hyphae threads
      for (let x = 1; x < TILE_PX - 1; x++) {
        const y = 2 + ((x + variant) % 3);
        setPx(x, y, [72, 210, 195]);
        if (x % 4 === 0) setPx(x, y + 1, [167, 139, 250]);
      }
    } else if (tileId === TileId.FungalStem) {
      for (let y = 0; y < TILE_PX; y++) {
        for (let x = 0; x < TILE_PX; x++) {
          const rib = x % 4 === 0 ? -18 : x % 4 === 2 ? 14 : 0;
          const border = x === 0 || x === 15 ? -28 : 0;
          setPx(x, y, shadeRgb(baseRgb, rib + border));
        }
      }
    } else if (tileId === TileId.FungalCap) {
      // Glowing cyan-teal mushroom cap with luminous spots
      for (let y = 0; y < TILE_PX; y++) {
        for (let x = 0; x < TILE_PX; x++) {
          const rim = y < 2 ? 24 : y > 13 ? -28 : 0;
          setPx(x, y, shadeRgb([22, 163, 154], rim));
        }
      }
      const spots = [
        [3 + (variant % 2), 4],
        [10, 5 + (variant % 2)],
        [6, 10],
      ];
      for (const [sx, sy] of spots) {
        setPx(sx, sy, [165, 243, 252]);
        setPx(sx + 1, sy, [103, 232, 249]);
        setPx(sx, sy + 1, [103, 232, 249]);
      }
    } else if (tileId === TileId.WoodRoot) {
      // Fibrous bark ridges
      for (let y = 0; y < TILE_PX; y++) {
        for (let x = 0; x < TILE_PX; x++) {
          const grain = (x + Math.floor(y / 3) + variant) % 3 === 0 ? -18 : 10;
          setPx(x, y, shadeRgb(baseRgb, grain));
        }
      }
    } else if (tileId === TileId.RuinBrick || tileId === TileId.AncientStone) {
      // Carved subterranean ashlar masonry blocks with mortar joints
      for (let x = 0; x < TILE_PX; x++) {
        setPx(x, 0, shadeRgb(baseRgb, -28));
        setPx(x, 8, shadeRgb(baseRgb, -28));
        setPx(x, 1, shadeRgb(baseRgb, 16));
        setPx(x, 9, shadeRgb(baseRgb, 14));
      }
      for (let y = 0; y < 8; y++) {
        setPx(0, y, shadeRgb(baseRgb, -26));
      }
      for (let y = 8; y < 16; y++) {
        setPx(8, y, shadeRgb(baseRgb, -26));
      }
      if (tileId === TileId.AncientStone) {
        // Subtle amber/gold carved circuit rune inlay
        for (let i = 4; i <= 11; i++) {
          setPx(i, 4, [217, 165, 70]);
        }
        setPx(5, 12, [217, 165, 70]);
        setPx(10, 12, [217, 165, 70]);
      }
    } else if (tileId === TileId.Obsidian) {
      // Diagonal glassy highlights
      for (let i = 2; i < 12; i++) {
        setPx(i, (i + variant * 2) % 14 + 1, [126, 92, 184]);
      }
    } else if (tileId === TileId.Bedrock) {
      // Unbreakable mantle bands
      for (let y = 0; y < TILE_PX; y++) {
        for (let x = 0; x < TILE_PX; x++) {
          const band = (x + y * 2 + variant) % 5 === 0 ? 18 : -10;
          setPx(x, y, shadeRgb([18, 22, 30], band));
        }
      }
    } else if (def.category === 'ore') {
      // Render host stone backdrop + distinct crystalline/metallic ore nuggets
      const hostRgb: [number, number, number] =
        tileId === TileId.TitaniumOre ? [48, 54, 70] : tileId === TileId.GoldOre || tileId === TileId.SilverOre ? [68, 76, 94] : [92, 102, 118];
      for (let y = 0; y < TILE_PX; y++) {
        for (let x = 0; x < TILE_PX; x++) {
          const n = hashPx(seed + 13, x, y);
          setPx(x, y, shadeRgb(hostRgb, Math.floor((n - 0.5) * 18)));
        }
      }
      const nuggets = [
        [3 + (variant % 2), 3],
        [10 - (variant % 2), 4],
        [5, 9 + (variant % 2)],
        [11, 11],
      ];
      for (const [nx, ny] of nuggets) {
        setPx(nx, ny, shadeRgb(baseRgb, 36));
        setPx(nx + 1, ny, baseRgb);
        setPx(nx, ny + 1, baseRgb);
        setPx(nx + 1, ny + 1, shadeRgb(baseRgb, -24));
      }
    } else if (def.category === 'crystal' && tileId !== TileId.Ice) {
      // Dark matrix + bright faceted glowing crystal clusters
      for (let y = 0; y < TILE_PX; y++) {
        for (let x = 0; x < TILE_PX; x++) {
          const n = hashPx(seed + 41, x, y);
          setPx(x, y, shadeRgb([36, 42, 62], Math.floor((n - 0.5) * 14)));
        }
      }
      const shards = [
        [4, 2, 4, 11],
        [9, 4, 4, 9],
      ];
      for (const [sx, sy, sw, sh] of shards) {
        const ox = (sx + variant) % 10 + 1;
        for (let dy = 0; dy < sh; dy++) {
          for (let dx = 0; dx < sw; dx++) {
            const lum = dx === 0 || dy === 0 ? 52 : dx === sw - 1 ? -28 : 10;
            setPx(ox + dx, sy + dy, shadeRgb(baseRgb, lum));
          }
        }
      }
    }

    return out;
  }

  private generateWallVariant(wallId: WallId, variant: number): Uint32Array {
    const out = new Uint32Array(TILE_PX * TILE_PX);
    if (wallId === WallId.None) return out;

    const def = WALL_DEFINITIONS[wallId] ?? WALL_DEFINITIONS[WallId.StoneWall];
    const baseRgb = hexToRgb(def.colorHex);
    const seed = wallId * 131 + variant * 43 + 7;

    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const n = hashPx(seed, x, y);
        let delta = Math.floor((n - 0.5) * 14) - 8;
        if (wallId === WallId.RuinWall && (y % 8 === 0 || (x + (y >= 8 ? 8 : 0)) % 16 === 0)) {
          delta -= 16;
        } else if ((y + variant * 2) % 6 === 0 && x % 5 !== 0) {
          delta -= 10;
        }
        const rgb = shadeRgb(baseRgb, delta);
        out[y * TILE_PX + x] = this.packRgba(rgb[0], rgb[1], rgb[2], 255);
      }
    }

    return out;
  }
}
